'use strict';

const path = require('path');
const crypto = require('crypto');
const CvService = require('./cvService');

const MAX_INPUT_BYTES = 12 * 1024 * 1024;
const MAX_EXTRACTED_CHARS = 250000;
const MAX_ARCHIVE_UNCOMPRESSED_BYTES = 30 * 1024 * 1024;
const MAX_JSON_DEPTH = 20;

const SUPPORTED_FORMATS = new Set(['pdf', 'doc', 'docx', 'odt', 'rtf', 'txt', 'json']);

const MIME_FORMATS = {
  'application/pdf': 'pdf',
  'application/msword': 'doc',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx',
  'application/vnd.oasis.opendocument.text': 'odt',
  'application/rtf': 'rtf',
  'text/rtf': 'rtf',
  'text/plain': 'txt',
  'application/json': 'json',
  'text/json': 'json'
};

const SECTION_ALIASES = {
  summary: [
    'summary',
    'professional summary',
    'profile',
    'professional profile',
    'personal profile',
    'career profile',
    'objective',
    'career objective',
    'about me'
  ],
  experience: [
    'experience',
    'work experience',
    'professional experience',
    'employment',
    'employment history',
    'work history',
    'career history'
  ],
  education: [
    'education',
    'education and qualifications',
    'academic background',
    'academic history',
    'qualifications'
  ],
  skills: [
    'skills',
    'key skills',
    'core skills',
    'core competencies',
    'competencies',
    'technical skills',
    'areas of expertise'
  ],
  projects: [
    'projects',
    'selected projects',
    'key projects',
    'personal projects',
    'professional projects'
  ],
  certifications: [
    'certifications',
    'certificates',
    'licences',
    'licenses',
    'professional certifications',
    'training'
  ],
  languages: ['languages', 'language skills'],
  links: ['links', 'professional links', 'online profiles'],
  references: ['references', 'referees'],
  awards: ['awards', 'honours', 'honors', 'achievements']
};

const MONTH_PATTERN =
  '(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';
const DATE_TOKEN_PATTERN = `(?:${MONTH_PATTERN}\\s+)?(?:19|20)\\d{2}`;
const DATE_RANGE_REGEX = new RegExp(
  `(${DATE_TOKEN_PATTERN})\\s*(?:-|–|—|to|until)\\s*(present|current|now|${DATE_TOKEN_PATTERN})`,
  'i'
);
const YEAR_RANGE_REGEX = /\b((?:19|20)\d{2})\s*(?:-|–|—|to|until)\s*(present|current|now|(?:19|20)\d{2})\b/i;
const SINGLE_DATE_REGEX = new RegExp(`\\b(${DATE_TOKEN_PATTERN})\\b`, 'i');

function createDocumentError(message, code = 'UNSUPPORTED_DOCUMENT', status = 422, cause) {
  const error = new Error(message);
  error.name = 'DocumentError';
  error.code = code;
  error.status = status;
  error.statusCode = status;
  if (cause) error.cause = cause;
  return error;
}

function assertBuffer(buffer) {
  if (!Buffer.isBuffer(buffer)) {
    throw createDocumentError('The uploaded document could not be read.', 'VALIDATION_ERROR', 400);
  }
  if (buffer.length === 0) {
    throw createDocumentError('The uploaded document is empty.', 'VALIDATION_ERROR', 400);
  }
  if (buffer.length > MAX_INPUT_BYTES) {
    throw createDocumentError(
      `The uploaded document exceeds the ${Math.floor(MAX_INPUT_BYTES / 1024 / 1024)} MB processing limit.`,
      'LIMIT_FILE_SIZE',
      413
    );
  }
}

function extensionFromName(filename = '') {
  return path.extname(String(filename)).slice(1).toLowerCase();
}

function startsWithBytes(buffer, bytes) {
  if (buffer.length < bytes.length) return false;
  return bytes.every((byte, index) => buffer[index] === byte);
}

function firstNonWhitespace(buffer, limit = 128) {
  return buffer.subarray(0, Math.min(buffer.length, limit)).toString('utf8').trimStart();
}

function looksLikeText(buffer) {
  const sample = buffer.subarray(0, Math.min(buffer.length, 8192));
  if (sample.includes(0)) return false;

  let suspicious = 0;
  for (const byte of sample) {
    if (byte < 9 || (byte > 13 && byte < 32)) suspicious += 1;
  }
  return suspicious / Math.max(sample.length, 1) < 0.02;
}

function inspectZipType(buffer) {
  let AdmZip;
  try {
    AdmZip = require('adm-zip');
  } catch (error) {
    throw createDocumentError(
      'ZIP-based document support is not available on this server.',
      'DOCUMENT_PARSER_UNAVAILABLE',
      503,
      error
    );
  }

  let archive;
  try {
    archive = new AdmZip(buffer);
  } catch (error) {
    throw createDocumentError(
      'The document archive is malformed or password protected.',
      'MALFORMED_DOCUMENT',
      422,
      error
    );
  }

  const entries = archive.getEntries();
  let totalSize = 0;

  for (const entry of entries) {
    const size = Number(entry.header && entry.header.size) || 0;
    totalSize += size;
    if (totalSize > MAX_ARCHIVE_UNCOMPRESSED_BYTES) {
      throw createDocumentError(
        'The document expands beyond the safe processing limit.',
        'DOCUMENT_TOO_LARGE',
        413
      );
    }
  }

  const names = new Set(entries.map((entry) => entry.entryName));
  if (names.has('word/document.xml') && names.has('[Content_Types].xml')) {
    return { format: 'docx', archive, entries };
  }

  if (names.has('content.xml')) {
    const mimeEntry = entries.find((entry) => entry.entryName === 'mimetype');
    let mime = '';
    if (mimeEntry) {
      try {
        mime = mimeEntry.getData().toString('utf8').trim();
      } catch (error) {
        throw createDocumentError(
          'The OpenDocument archive could not be read.',
          'MALFORMED_DOCUMENT',
          422,
          error
        );
      }
    }
    if (!mime || mime === 'application/vnd.oasis.opendocument.text') {
      return { format: 'odt', archive, entries };
    }
  }

  throw createDocumentError(
    'The ZIP archive is not a supported DOCX or ODT document.',
    'UNSUPPORTED_DOCUMENT',
    415
  );
}

function detectFormat(buffer, options = {}) {
  assertBuffer(buffer);

  const filenameExtension = extensionFromName(options.filename || options.originalname);
  const mime = String(options.mimeType || options.mimetype || '').toLowerCase().split(';')[0].trim();
  const declaredFormat = SUPPORTED_FORMATS.has(filenameExtension)
    ? filenameExtension
    : MIME_FORMATS[mime];

  let detectedFormat;

  if (startsWithBytes(buffer, [0x25, 0x50, 0x44, 0x46, 0x2d])) {
    detectedFormat = 'pdf';
  } else if (startsWithBytes(buffer, [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1])) {
    detectedFormat = 'doc';
  } else if (
    startsWithBytes(buffer, [0x50, 0x4b, 0x03, 0x04]) ||
    startsWithBytes(buffer, [0x50, 0x4b, 0x05, 0x06]) ||
    startsWithBytes(buffer, [0x50, 0x4b, 0x07, 0x08])
  ) {
    detectedFormat = inspectZipType(buffer).format;
  } else {
    const beginning = firstNonWhitespace(buffer);
    if (/^\{\\rtf[0-9]*/i.test(beginning)) {
      detectedFormat = 'rtf';
    } else if (
      declaredFormat === 'json' ||
      (/^[{[]/.test(beginning) && looksLikeText(buffer))
    ) {
      try {
        JSON.parse(stripByteOrderMark(buffer.toString('utf8')));
        detectedFormat = 'json';
      } catch {
        if (declaredFormat === 'json') {
          throw createDocumentError(
            'The JSON document is malformed. Check commas, quotes, and closing brackets.',
            'MALFORMED_DOCUMENT',
            422
          );
        }
      }
    }

    if (!detectedFormat && looksLikeText(buffer)) {
      detectedFormat = 'txt';
    }
  }

  if (!detectedFormat) {
    throw createDocumentError(
      'The file signature does not match a supported document format.',
      'UNSUPPORTED_DOCUMENT',
      415
    );
  }

  if (
    declaredFormat &&
    declaredFormat !== detectedFormat &&
    !(declaredFormat === 'txt' && detectedFormat === 'json')
  ) {
    throw createDocumentError(
      `The file contents are ${detectedFormat.toUpperCase()}, but the filename or content type indicates ${declaredFormat.toUpperCase()}.`,
      'DOCUMENT_TYPE_MISMATCH',
      415
    );
  }

  return detectedFormat;
}

function stripByteOrderMark(value) {
  return String(value || '').replace(/^\uFEFF/, '');
}

function decodeXmlEntities(value) {
  return String(value || '')
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#([0-9]+);/g, (_, number) => String.fromCodePoint(parseInt(number, 10)))
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&apos;/gi, "'");
}

function normalizeWhitespace(value) {
  return stripByteOrderMark(value)
    .replace(/\r\n?/g, '\n')
    .replace(/\u0000/g, '')
    .replace(/[\u00a0\u2007\u202f]/g, ' ')
    .replace(/[\u200b-\u200d\u2060\uFEFF]/g, '')
    .replace(/[ \t]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function boundText(value, warnings) {
  const normalized = normalizeWhitespace(value);
  if (normalized.length <= MAX_EXTRACTED_CHARS) return normalized;

  warnings.push(
    `Only the first ${MAX_EXTRACTED_CHARS.toLocaleString('en-US')} characters were processed because the document is unusually long.`
  );
  return normalized.slice(0, MAX_EXTRACTED_CHARS).trim();
}

async function extractPdf(buffer) {
  if (buffer.includes(Buffer.from('/Encrypt'))) {
    throw createDocumentError(
      'Password-protected or encrypted PDFs cannot be imported. Remove the password and try again.',
      'ENCRYPTED_DOCUMENT',
      422
    );
  }

  let parser;
  try {
    parser = require('pdf-parse');
    parser = parser.default || parser;
  } catch (error) {
    throw createDocumentError(
      'PDF import is temporarily unavailable.',
      'DOCUMENT_PARSER_UNAVAILABLE',
      503,
      error
    );
  }

  try {
    const result = await parser(buffer, { max: 0 });
    return result && result.text ? result.text : '';
  } catch (error) {
    const message = String(error && error.message).toLowerCase();
    if (message.includes('password') || message.includes('encrypted')) {
      throw createDocumentError(
        'Password-protected or encrypted PDFs cannot be imported. Remove the password and try again.',
        'ENCRYPTED_DOCUMENT',
        422,
        error
      );
    }
    throw createDocumentError(
      'The PDF is damaged, malformed, or contains no readable text.',
      'MALFORMED_DOCUMENT',
      422,
      error
    );
  }
}

async function extractDocx(buffer) {
  inspectZipType(buffer);

  let mammoth;
  try {
    mammoth = require('mammoth');
  } catch (error) {
    throw createDocumentError(
      'DOCX import is temporarily unavailable.',
      'DOCUMENT_PARSER_UNAVAILABLE',
      503,
      error
    );
  }

  try {
    const result = await mammoth.extractRawText({ buffer });
    return {
      text: result.value || '',
      messages: Array.isArray(result.messages) ? result.messages : []
    };
  } catch (error) {
    const message = String(error && error.message).toLowerCase();
    if (message.includes('password') || message.includes('encrypted')) {
      throw createDocumentError(
        'Password-protected DOCX files cannot be imported. Save an unprotected copy and try again.',
        'ENCRYPTED_DOCUMENT',
        422,
        error
      );
    }
    throw createDocumentError(
      'The DOCX file is damaged or malformed.',
      'MALFORMED_DOCUMENT',
      422,
      error
    );
  }
}

async function extractDoc(buffer) {
  let WordExtractor;
  try {
    WordExtractor = require('word-extractor');
  } catch (error) {
    throw createDocumentError(
      'Legacy Word import is temporarily unavailable.',
      'DOCUMENT_PARSER_UNAVAILABLE',
      503,
      error
    );
  }

  try {
    const extractor = new WordExtractor();
    const document = await extractor.extract(buffer);
    return [
      document.getBody && document.getBody(),
      document.getFootnotes && document.getFootnotes(),
      document.getHeaders && document.getHeaders(),
      document.getFooters && document.getFooters()
    ]
      .filter(Boolean)
      .join('\n');
  } catch (error) {
    const message = String(error && error.message).toLowerCase();
    if (message.includes('password') || message.includes('encrypted')) {
      throw createDocumentError(
        'Password-protected Word files cannot be imported. Save an unprotected copy and try again.',
        'ENCRYPTED_DOCUMENT',
        422,
        error
      );
    }
    throw createDocumentError(
      'The legacy Word document is damaged, encrypted, or malformed. Saving it as DOCX may help.',
      'MALFORMED_DOCUMENT',
      422,
      error
    );
  }
}

function extractOdt(buffer) {
  const inspection = inspectZipType(buffer);
  const contentEntry = inspection.entries.find((entry) => entry.entryName === 'content.xml');

  if (!contentEntry) {
    throw createDocumentError(
      'The ODT file does not contain readable document content.',
      'MALFORMED_DOCUMENT',
      422
    );
  }

  let xml;
  try {
    xml = contentEntry.getData().toString('utf8');
  } catch (error) {
    throw createDocumentError(
      'The ODT file is encrypted or malformed.',
      'ENCRYPTED_DOCUMENT',
      422,
      error
    );
  }

  if (/manifest:encryption-data|<office:binary-data/i.test(xml)) {
    throw createDocumentError(
      'Encrypted ODT files cannot be imported. Save an unprotected copy and try again.',
      'ENCRYPTED_DOCUMENT',
      422
    );
  }

  return decodeXmlEntities(
    xml
      .replace(/<text:tab\b[^>]*\/?>/gi, '\t')
      .replace(/<text:line-break\b[^>]*\/?>/gi, '\n')
      .replace(/<text:s\b[^>]*text:c="(\d+)"[^>]*\/?>/gi, (_, count) =>
        ' '.repeat(Math.min(Number(count) || 1, 20))
      )
      .replace(/<\/(?:text:p|text:h|text:list-item|table:table-row)>/gi, '\n')
      .replace(/<[^>]+>/g, '')
  );
}

function extractRtf(buffer) {
  const source = buffer.toString('latin1');
  if (!/^\s*\{\\rtf[0-9]*/i.test(source)) {
    throw createDocumentError('The RTF document is malformed.', 'MALFORMED_DOCUMENT', 422);
  }
  if (/\\password|\\encryp/i.test(source)) {
    throw createDocumentError(
      'Encrypted RTF files cannot be imported. Save an unprotected copy and try again.',
      'ENCRYPTED_DOCUMENT',
      422
    );
  }

  let output = '';
  let index = 0;
  let depth = 0;
  const ignoredDepths = [];
  const ignoredDestinations = new Set([
    'fonttbl',
    'colortbl',
    'stylesheet',
    'info',
    'pict',
    'object',
    'filetbl',
    'listtable',
    'listoverridetable',
    'generator',
    'xmlnstbl',
    'datastore',
    'themedata'
  ]);

  while (index < source.length) {
    const character = source[index];

    if (character === '{') {
      depth += 1;
      index += 1;
      continue;
    }

    if (character === '}') {
      if (ignoredDepths.length && ignoredDepths[ignoredDepths.length - 1] >= depth) {
        ignoredDepths.pop();
      }
      depth = Math.max(0, depth - 1);
      index += 1;
      continue;
    }

    const ignored = ignoredDepths.length > 0;
    if (character !== '\\') {
      if (!ignored && character !== '\r' && character !== '\n') output += character;
      index += 1;
      continue;
    }

    index += 1;
    const escaped = source[index];

    if (escaped === '\\' || escaped === '{' || escaped === '}') {
      if (!ignored) output += escaped;
      index += 1;
      continue;
    }

    if (escaped === "'") {
      const hex = source.slice(index + 1, index + 3);
      if (!ignored && /^[0-9a-f]{2}$/i.test(hex)) {
        output += Buffer.from([parseInt(hex, 16)]).toString('latin1');
      }
      index += 3;
      continue;
    }

    if (escaped === '*') {
      ignoredDepths.push(depth);
      index += 1;
      continue;
    }

    const controlMatch = source.slice(index).match(/^([a-z]+)(-?\d+)? ?/i);
    if (!controlMatch) {
      if (!ignored && escaped === '~') output += ' ';
      index += 1;
      continue;
    }

    const word = controlMatch[1].toLowerCase();
    const argument = controlMatch[2];
    index += controlMatch[0].length;

    if (ignoredDestinations.has(word)) {
      ignoredDepths.push(depth);
      continue;
    }
    if (ignoredDepths.length) continue;

    if (word === 'par' || word === 'line' || word === 'row') output += '\n';
    else if (word === 'tab' || word === 'cell') output += '\t';
    else if (word === 'emdash') output += '—';
    else if (word === 'endash') output += '–';
    else if (word === 'bullet') output += '•';
    else if (word === 'lquote' || word === 'rquote') output += "'";
    else if (word === 'ldblquote' || word === 'rdblquote') output += '"';
    else if (word === 'u' && argument !== undefined) {
      let code = Number(argument);
      if (code < 0) code += 65536;
      output += String.fromCharCode(code);
      if (source[index] === '?') index += 1;
    }
  }

  if (depth !== 0) {
    throw createDocumentError(
      'The RTF document has an invalid structure.',
      'MALFORMED_DOCUMENT',
      422
    );
  }

  return output;
}

function assertJsonDepth(value, depth = 0, seen = new WeakSet()) {
  if (depth > MAX_JSON_DEPTH) {
    throw createDocumentError(
      'The JSON document is nested too deeply to process safely.',
      'MALFORMED_DOCUMENT',
      422
    );
  }
  if (!value || typeof value !== 'object') return;
  if (seen.has(value)) {
    throw createDocumentError('The JSON document contains invalid cyclic data.', 'MALFORMED_DOCUMENT', 422);
  }

  seen.add(value);
  for (const child of Object.values(value)) assertJsonDepth(child, depth + 1, seen);
  seen.delete(value);
}

function jsonToText(value, key = '') {
  if (value === null || value === undefined) return '';
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    return key ? `${key}: ${String(value)}` : String(value);
  }
  if (Array.isArray(value)) {
    return value.map((item) => jsonToText(item, key)).filter(Boolean).join('\n');
  }
  if (typeof value === 'object') {
    return Object.entries(value)
      .map(([childKey, child]) => jsonToText(child, humanizeKey(childKey)))
      .filter(Boolean)
      .join('\n');
  }
  return '';
}

function humanizeKey(value) {
  return String(value)
    .replace(/[_-]+/g, ' ')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function extractJson(buffer) {
  let parsed;
  try {
    parsed = JSON.parse(stripByteOrderMark(buffer.toString('utf8')));
  } catch (error) {
    throw createDocumentError(
      'The JSON document is malformed. Check commas, quotes, and closing brackets.',
      'MALFORMED_DOCUMENT',
      422,
      error
    );
  }

  assertJsonDepth(parsed);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw createDocumentError(
      'The JSON document must contain a CV object.',
      'MALFORMED_DOCUMENT',
      422
    );
  }

  const candidate =
    parsed.cv && typeof parsed.cv === 'object'
      ? parsed.cv
      : parsed.content && typeof parsed.content === 'object'
        ? parsed.content
        : parsed;

  return { parsed: candidate, text: jsonToText(candidate) };
}

function cleanLine(value) {
  return String(value || '')
    .replace(/^[\s•●▪◦‣⁃*-]+/, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function headingKey(line) {
  const normalized = cleanLine(line)
    .replace(/[:|]+$/, '')
    .toLowerCase();

  if (normalized.length > 45) return null;

  for (const [key, aliases] of Object.entries(SECTION_ALIASES)) {
    if (aliases.includes(normalized)) return key;
  }
  return null;
}

function splitSections(text) {
  const sections = { header: [] };
  let current = 'header';

  for (const rawLine of text.split('\n')) {
    const line = rawLine.trim();
    if (!line) {
      if (sections[current] && sections[current].length) sections[current].push('');
      continue;
    }

    const key = headingKey(line);
    if (key) {
      current = key;
      if (!sections[current]) sections[current] = [];
      continue;
    }

    if (!sections[current]) sections[current] = [];
    sections[current].push(line);
  }

  return sections;
}

function findEmail(text) {
  const match = String(text).match(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/i);
  return match ? match[0].toLowerCase() : '';
}

function findPhone(text) {
  const matches = String(text).match(/(?:\+?\d[\d ().-]{6,}\d)/g) || [];
  const candidate = matches.find((value) => value.replace(/\D/g, '').length >= 7);
  return candidate ? candidate.trim() : '';
}

function findUrl(text, predicate) {
  const matches =
    String(text).match(
      /\b(?:https?:\/\/|www\.)[^\s<>()]+|\b(?:linkedin\.com\/in\/|github\.com\/)[^\s<>()]+/gi
    ) || [];
  const candidate = matches.find((url) => !predicate || predicate(url));
  if (!candidate) return '';
  const cleaned = candidate.replace(/[.,;:]+$/, '');
  return /^https?:\/\//i.test(cleaned) ? cleaned : `https://${cleaned}`;
}

function likelyName(lines) {
  for (const value of lines.slice(0, 6)) {
    const line = cleanLine(value);
    if (
      line.length >= 3 &&
      line.length <= 70 &&
      !findEmail(line) &&
      !findPhone(line) &&
      !/https?:|www\.|linkedin|github/i.test(line) &&
      !DATE_RANGE_REGEX.test(line) &&
      !headingKey(line) &&
      /^[\p{L}'’.-]+(?:\s+[\p{L}'’.-]+){1,4}$/u.test(line)
    ) {
      return line;
    }
  }
  return '';
}

function likelyHeadline(lines, name) {
  for (const value of lines.slice(0, 10)) {
    const line = cleanLine(value);
    if (
      line &&
      line !== name &&
      line.length <= 120 &&
      !findEmail(line) &&
      !findPhone(line) &&
      !/https?:|www\.|linkedin|github/i.test(line) &&
      !DATE_RANGE_REGEX.test(line)
    ) {
      return line;
    }
  }
  return '';
}

function likelyLocation(lines, excluded) {
  for (const value of lines.slice(0, 12)) {
    const line = cleanLine(value);
    if (
      line &&
      !excluded.includes(line) &&
      line.length <= 100 &&
      !findEmail(line) &&
      !findPhone(line) &&
      !/https?:|www\.|linkedin|github/i.test(line) &&
      /,|\b(?:remote|united kingdom|uk|united states|usa|canada|australia|ireland)\b/i.test(line)
    ) {
      return line;
    }
  }
  return '';
}

function extractDateRange(value) {
  const match = String(value).match(DATE_RANGE_REGEX) || String(value).match(YEAR_RANGE_REGEX);
  if (!match) {
    const single = String(value).match(SINGLE_DATE_REGEX);
    return single
      ? { startDate: single[1], endDate: '', current: false, matched: single[0] }
      : null;
  }

  return {
    startDate: match[1],
    endDate: /present|current|now/i.test(match[2]) ? '' : match[2],
    current: /present|current|now/i.test(match[2]),
    matched: match[0]
  };
}

function stableId(prefix, values) {
  return `${prefix}_${crypto
    .createHash('sha256')
    .update(values.filter(Boolean).join('|'))
    .digest('hex')
    .slice(0, 12)}`;
}

function splitEntryBlocks(lines) {
  const meaningful = lines.map((line) => line.trim()).filter((line, index, all) => line || all[index - 1]);
  const blocks = [];
  let current = [];

  for (const line of meaningful) {
    if (!line) {
      if (current.length) {
        blocks.push(current);
        current = [];
      }
      continue;
    }

    const hasDate = Boolean(extractDateRange(line));
    const currentHasDate = current.some((item) => extractDateRange(item));
    if (hasDate && currentHasDate && current.length >= 2) {
      blocks.push(current);
      current = [line];
    } else {
      current.push(line);
    }
  }

  if (current.length) blocks.push(current);

  if (blocks.length <= 1) {
    const rebuilt = [];
    let block = [];
    for (const line of meaningful.filter(Boolean)) {
      const hasDate = Boolean(extractDateRange(line));
      if (hasDate && block.some((item) => extractDateRange(item))) {
        rebuilt.push(block);
        block = [line];
      } else {
        block.push(line);
      }
    }
    if (block.length) rebuilt.push(block);
    return rebuilt;
  }

  return blocks;
}

function parseExperience(lines) {
  return splitEntryBlocks(lines)
    .map((block) => {
      const dateIndex = block.findIndex((line) => extractDateRange(line));
      const dateRange = dateIndex >= 0 ? extractDateRange(block[dateIndex]) : null;
      const headings = block
        .slice(0, Math.max(dateIndex + 1, 2))
        .map((line) => cleanLine(dateRange ? line.replace(dateRange.matched, '') : line))
        .filter(Boolean);
      const roleCompany = headings[0] || '';
      let role = '';
      let company = '';

      const separator = roleCompany.match(/\s+(?:at|@|\||—|–|-)\s+/i);
      if (separator) {
        const parts = roleCompany.split(separator[0]).map(cleanLine);
        role = parts[0] || '';
        company = parts.slice(1).join(' ') || '';
      } else {
        role = roleCompany;
        company = headings[1] || '';
      }

      const detailStart = Math.max(dateIndex + 1, company ? 2 : 1);
      const highlights = block
        .slice(detailStart)
        .map(cleanLine)
        .filter((line) => line && line !== role && line !== company);

      if (!role && !company && !highlights.length) return null;

      return {
        id: stableId('experience', [role, company, dateRange && dateRange.startDate]),
        role,
        company,
        location: '',
        startDate: dateRange ? dateRange.startDate : '',
        endDate: dateRange ? dateRange.endDate : '',
        current: dateRange ? dateRange.current : false,
        highlights
      };
    })
    .filter(Boolean);
}

function parseEducation(lines) {
  return splitEntryBlocks(lines)
    .map((block) => {
      const dateLine = block.find((line) => extractDateRange(line));
      const dateRange = dateLine ? extractDateRange(dateLine) : null;
      const cleaned = block
        .map((line) => cleanLine(dateRange ? line.replace(dateRange.matched, '') : line))
        .filter(Boolean);
      const degreePattern =
        /\b(?:bachelor|master|doctor|phd|mba|bsc|ba|ma|msc|beng|meng|associate|diploma|certificate|degree|gcse|a-level)\b/i;
      const degreeIndex = cleaned.findIndex((line) => degreePattern.test(line));
      const degree = degreeIndex >= 0 ? cleaned[degreeIndex] : cleaned[0] || '';
      const institution =
        cleaned.find((line, index) => index !== degreeIndex && line !== degree) || '';

      if (!degree && !institution) return null;

      return {
        id: stableId('education', [degree, institution, dateRange && dateRange.startDate]),
        institution,
        degree,
        field: '',
        location: '',
        startDate: dateRange ? dateRange.startDate : '',
        endDate: dateRange ? dateRange.endDate : '',
        current: dateRange ? dateRange.current : false,
        details: cleaned.filter((line) => line !== degree && line !== institution).join(' ')
      };
    })
    .filter(Boolean);
}

function parseSkills(lines) {
  const values = [];
  for (const line of lines) {
    for (const skill of cleanLine(line).split(/\s*(?:,|;|\||•|·)\s*/)) {
      const cleaned = cleanLine(skill);
      if (cleaned && cleaned.length <= 80 && !values.some((item) => item.toLowerCase() === cleaned.toLowerCase())) {
        values.push(cleaned);
      }
    }
  }
  return values.slice(0, 100);
}

function parseSimpleEntries(lines, prefix) {
  return lines
    .map(cleanLine)
    .filter(Boolean)
    .map((name) => ({
      id: stableId(prefix, [name]),
      name,
      issuer: '',
      date: '',
      details: ''
    }));
}

function parseLanguages(lines) {
  return lines
    .flatMap((line) => cleanLine(line).split(/\s*(?:,|;|\||•)\s*/))
    .map(cleanLine)
    .filter(Boolean)
    .map((value) => {
      const parts = value.split(/\s*[-–—:]\s*/, 2);
      return {
        id: stableId('language', parts),
        language: parts[0] || '',
        proficiency: parts[1] || ''
      };
    });
}

function parseLinks(lines) {
  const links = [];
  for (const line of lines) {
    const url = findUrl(line);
    if (url) {
      links.push({
        id: stableId('link', [url]),
        label: /linkedin/i.test(url) ? 'LinkedIn' : /github/i.test(url) ? 'GitHub' : 'Portfolio',
        url
      });
    }
  }
  return links;
}

function parseProjects(lines) {
  return splitEntryBlocks(lines)
    .map((block) => {
      const name = cleanLine(block[0]);
      if (!name) return null;
      const url = findUrl(block.join(' '));
      return {
        id: stableId('project', [name, url]),
        name,
        role: '',
        url,
        startDate: '',
        endDate: '',
        highlights: block.slice(1).map(cleanLine).filter(Boolean)
      };
    })
    .filter(Boolean);
}

function buildCvFromText(text, warnings) {
  const sections = splitSections(text);
  const headerLines = (sections.header || []).filter(Boolean);
  const fullName = likelyName(headerLines);
  const headline = likelyHeadline(headerLines, fullName);
  const email = findEmail(headerLines.join('\n'));
  const phone = findPhone(headerLines.join('\n'));
  const linkedin = findUrl(headerLines.join('\n'), (url) => /linkedin/i.test(url));
  const website = findUrl(
    headerLines.join('\n'),
    (url) => !/linkedin/i.test(url)
  );
  const location = likelyLocation(headerLines, [fullName, headline, email, phone]);

  if (!fullName) warnings.push('We could not confidently identify your name. Add it in Contact details.');
  if (!email && !phone) {
    warnings.push('No email address or phone number was detected. Add current contact details before applying.');
  }
  if (!sections.summary) {
    warnings.push('No clearly labelled professional summary was found. Add a concise, role-specific summary.');
  }
  if (!sections.experience) {
    warnings.push('No clearly labelled work experience section was found. Review the imported section order.');
  }

  const cv = {
    contact: {
      fullName,
      email,
      phone,
      location,
      website,
      linkedin
    },
    headline,
    summary: (sections.summary || []).map(cleanLine).filter(Boolean).join(' '),
    experience: parseExperience(sections.experience || []),
    education: parseEducation(sections.education || []),
    projects: parseProjects(sections.projects || []),
    skills: parseSkills(sections.skills || []),
    certifications: parseSimpleEntries(sections.certifications || [], 'certification'),
    languages: parseLanguages(sections.languages || []),
    links: parseLinks(sections.links || [])
  };

  if (sections.references && sections.references.some((line) => cleanLine(line))) {
    warnings.push(
      'References were not imported because recruiters normally request them separately; keep them off the CV unless required.'
    );
  }
  if (sections.awards && sections.awards.some((line) => cleanLine(line))) {
    warnings.push('Awards were detected but may need to be added under Education, Projects, or Certifications.');
  }
  if (!cv.experience.length && sections.experience) {
    warnings.push('Work experience text was found, but job boundaries were unclear. Check roles, employers, and dates.');
  }
  if (!cv.education.length && sections.education) {
    warnings.push('Education text was found, but qualifications could not be separated reliably.');
  }

  return cv;
}

function pick(value, keys, fallback = '') {
  for (const key of keys) {
    if (value && value[key] !== undefined && value[key] !== null) return value[key];
  }
  return fallback;
}

function arrayValue(value) {
  return Array.isArray(value) ? value : value ? [value] : [];
}

function normalizeImportedJson(source, warnings) {
  const contactSource = pick(source, ['contact', 'personalDetails', 'personal', 'basics'], {});
  const nameValue = pick(contactSource, ['fullName', 'name'], pick(source, ['fullName', 'name'], ''));
  const locationValue = pick(contactSource, ['location', 'address'], '');
  const location =
    typeof locationValue === 'object'
      ? [
          pick(locationValue, ['city'], ''),
          pick(locationValue, ['region', 'state'], ''),
          pick(locationValue, ['country', 'countryCode'], '')
        ]
          .filter(Boolean)
          .join(', ')
      : String(locationValue || '');

  const mapExperience = (item, index) => ({
    id: String(item.id || stableId('experience', [item.role, item.position, item.company, String(index)])),
    role: String(pick(item, ['role', 'position', 'title'], '')),
    company: String(pick(item, ['company', 'employer', 'name'], '')),
    location: String(pick(item, ['location'], '')),
    startDate: String(pick(item, ['startDate', 'start', 'from'], '')),
    endDate: String(pick(item, ['endDate', 'end', 'to'], '')),
    current: Boolean(pick(item, ['current', 'isCurrent'], false)),
    highlights: arrayValue(pick(item, ['highlights', 'achievements', 'bullets'], []))
      .map((value) => cleanLine(typeof value === 'object' ? pick(value, ['text', 'description'], '') : value))
      .filter(Boolean)
  });

  const mapEducation = (item, index) => ({
    id: String(item.id || stableId('education', [item.institution, item.degree, String(index)])),
    institution: String(pick(item, ['institution', 'school', 'organization'], '')),
    degree: String(pick(item, ['degree', 'qualification', 'studyType'], '')),
    field: String(pick(item, ['field', 'area'], '')),
    location: String(pick(item, ['location'], '')),
    startDate: String(pick(item, ['startDate', 'start', 'from'], '')),
    endDate: String(pick(item, ['endDate', 'end', 'to'], '')),
    current: Boolean(pick(item, ['current', 'isCurrent'], false)),
    details: String(pick(item, ['details', 'description', 'score'], ''))
  });

  let skills = pick(source, ['skills', 'competencies'], []);
  skills = arrayValue(skills)
    .flatMap((skill) => {
      if (typeof skill === 'string') return skill.split(/\s*(?:,|;|\|)\s*/);
      return [
        pick(skill, ['name', 'skill'], ''),
        ...arrayValue(pick(skill, ['keywords'], []))
      ];
    })
    .map(cleanLine)
    .filter(Boolean);

  const cv = {
    contact: {
      fullName: String(nameValue || ''),
      email: String(pick(contactSource, ['email'], pick(source, ['email'], ''))),
      phone: String(pick(contactSource, ['phone', 'phoneNumber'], pick(source, ['phone'], ''))),
      location,
      website: String(pick(contactSource, ['website', 'url'], '')),
      linkedin: String(pick(contactSource, ['linkedin', 'linkedIn'], ''))
    },
    headline: String(pick(source, ['headline', 'targetRole', 'label', 'title'], '')),
    summary: String(pick(source, ['summary', 'profile', 'objective'], '')),
    experience: arrayValue(pick(source, ['experience', 'workExperience', 'employment', 'work'], [])).map(
      mapExperience
    ),
    education: arrayValue(pick(source, ['education', 'qualifications'], [])).map(mapEducation),
    projects: arrayValue(pick(source, ['projects'], [])).map((item, index) => ({
      id: String(item.id || stableId('project', [item.name, String(index)])),
      name: String(pick(item, ['name', 'title'], '')),
      role: String(pick(item, ['role'], '')),
      url: String(pick(item, ['url', 'website'], '')),
      startDate: String(pick(item, ['startDate', 'start'], '')),
      endDate: String(pick(item, ['endDate', 'end'], '')),
      highlights: arrayValue(pick(item, ['highlights', 'description'], []))
        .map(cleanLine)
        .filter(Boolean)
    })),
    skills,
    certifications: arrayValue(pick(source, ['certifications', 'certificates'], [])).map((item, index) => {
      const value = typeof item === 'string' ? { name: item } : item;
      return {
        id: String(value.id || stableId('certification', [value.name, String(index)])),
        name: String(pick(value, ['name', 'title'], '')),
        issuer: String(pick(value, ['issuer', 'organization'], '')),
        date: String(pick(value, ['date', 'issueDate'], '')),
        details: String(pick(value, ['details', 'description'], ''))
      };
    }),
    languages: arrayValue(pick(source, ['languages'], [])).map((item, index) => {
      const value = typeof item === 'string' ? { language: item } : item;
      return {
        id: String(value.id || stableId('language', [value.language, String(index)])),
        language: String(pick(value, ['language', 'name'], '')),
        proficiency: String(pick(value, ['proficiency', 'fluency', 'level'], ''))
      };
    }),
    links: arrayValue(pick(source, ['links', 'profiles'], [])).map((item, index) => {
      const value = typeof item === 'string' ? { url: item } : item;
      return {
        id: String(value.id || stableId('link', [value.url, String(index)])),
        label: String(pick(value, ['label', 'network', 'name'], '')),
        url: String(pick(value, ['url', 'website'], ''))
      };
    })
  };

  if (!cv.contact.fullName) warnings.push('The JSON did not include a recognizable full name.');
  if (!cv.summary) warnings.push('The JSON did not include a professional summary.');

  return cv;
}

function normalizeWithCvService(cv) {
  const normalizer =
    CvService.normalizeCvData ||
    CvService.normalizeCv ||
    CvService.normalizeContent ||
    CvService.normalizeCvContent ||
    CvService.canonicalizeCv;

  if (typeof normalizer !== 'function') return cv;

  try {
    const normalized = normalizer.call(CvService, cv);
    if (normalized && typeof normalized.then === 'function') return normalized;
    return normalized || cv;
  } catch (error) {
    if (error && (error.code || error.status || error.statusCode)) throw error;
    throw createDocumentError(
      'The imported CV contains values that could not be normalized safely.',
      'MALFORMED_DOCUMENT',
      422,
      error
    );
  }
}

async function extractText(buffer, options = {}) {
  const format = options.format || detectFormat(buffer, options);
  const warnings = [];
  let text = '';
  let parsedJson = null;

  switch (format) {
    case 'pdf':
      text = await extractPdf(buffer);
      break;
    case 'doc': {
      text = await extractDoc(buffer);
      break;
    }
    case 'docx': {
      const result = await extractDocx(buffer);
      text = result.text;
      for (const message of result.messages) {
        if (message && message.message && message.type !== 'info') {
          warnings.push(`Word import note: ${message.message}`);
        }
      }
      break;
    }
    case 'odt':
      text = extractOdt(buffer);
      break;
    case 'rtf':
      text = extractRtf(buffer);
      break;
    case 'txt':
      if (!looksLikeText(buffer)) {
        throw createDocumentError(
          'The text file contains binary data or an unsupported character encoding.',
          'MALFORMED_DOCUMENT',
          422
        );
      }
      text = buffer.toString('utf8');
      break;
    case 'json': {
      const result = extractJson(buffer);
      parsedJson = result.parsed;
      text = result.text;
      break;
    }
    default:
      throw createDocumentError('This document format is not supported.', 'UNSUPPORTED_DOCUMENT', 415);
  }

  text = boundText(text, warnings);

  if (!text && !parsedJson) {
    throw createDocumentError(
      format === 'pdf'
        ? 'No selectable text was found. The PDF may be image-only; run OCR and try again.'
        : 'No readable text was found in the document.',
      'EMPTY_DOCUMENT',
      422
    );
  }

  if (format === 'pdf' && text.length < 40) {
    warnings.push('Very little text was extracted. This may be a scanned PDF that requires OCR.');
  }

  return {
    format,
    detectedFormat: format,
    text,
    parsedJson,
    warnings
  };
}

async function extractAndStructure(buffer, options = {}) {
  const extraction = await extractText(buffer, options);
  const warnings = [...extraction.warnings];

  let cv;
  if (extraction.parsedJson) {
    cv = normalizeImportedJson(extraction.parsedJson, warnings);
  } else {
    cv = buildCvFromText(extraction.text, warnings);
  }

  cv = await normalizeWithCvService(cv);

  return {
    format: extraction.format,
    detectedFormat: extraction.detectedFormat,
    text: extraction.text,
    cv,
    content: cv,
    warnings: [...new Set(warnings.filter(Boolean))]
  };
}

module.exports = {
  MAX_INPUT_BYTES,
  MAX_EXTRACTED_CHARS,
  SUPPORTED_FORMATS,
  detectFormat,
  extractText,
  extractDocument: extractAndStructure,
  extractAndStructure,
  processDocument: extractAndStructure,
  structureCv: buildCvFromText,
  structureCvFromText: buildCvFromText,
  normalizeWhitespace,
  extractDateRange,
  createDocumentError
};