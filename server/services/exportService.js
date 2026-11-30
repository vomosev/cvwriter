'use strict';

const PDFDocument = require('pdfkit');
const {
  Document,
  Packer,
  Paragraph,
  TextRun,
  HeadingLevel,
  AlignmentType,
  BorderStyle,
} = require('docx');
const CvService = require('./cvService');

const SUPPORTED_FORMATS = Object.freeze(['pdf', 'docx', 'txt', 'json']);

const FORMAT_DETAILS = Object.freeze({
  pdf: {
    extension: 'pdf',
    contentType: 'application/pdf',
  },
  docx: {
    extension: 'docx',
    contentType:
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  },
  txt: {
    extension: 'txt',
    contentType: 'text/plain; charset=utf-8',
  },
  json: {
    extension: 'json',
    contentType: 'application/json; charset=utf-8',
  },
});

const SECTION_ORDER = Object.freeze([
  'summary',
  'experience',
  'education',
  'projects',
  'skills',
  'certifications',
  'languages',
  'links',
]);

const SECTION_TITLES = Object.freeze({
  summary: 'Professional Summary',
  experience: 'Experience',
  education: 'Education',
  projects: 'Projects',
  skills: 'Skills',
  certifications: 'Certifications',
  languages: 'Languages',
  links: 'Links',
});

function cleanString(value, maxLength = 10000) {
  if (value === null || value === undefined) return '';

  return String(value)
    .replace(/\r\n?/g, '\n')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/[ \t]{2,}/g, ' ')
    .trim()
    .slice(0, maxLength);
}

function cleanInline(value, maxLength = 1000) {
  return cleanString(value, maxLength).replace(/\s*\n+\s*/g, ' ').trim();
}

function firstValue(object, keys) {
  if (!object || typeof object !== 'object') return '';

  for (const key of keys) {
    if (object[key] !== null && object[key] !== undefined) {
      const value = cleanInline(object[key]);
      if (value) return value;
    }
  }

  return '';
}

function normalizeArray(value) {
  if (Array.isArray(value)) return value;
  if (value === null || value === undefined || value === '') return [];
  return [value];
}

function normalizeCv(cv) {
  const candidate = cv && typeof cv === 'object' ? cv : {};

  const normalizers = [
    CvService.normalizeCv,
    CvService.normalizeCV,
    CvService.normalizeCvData,
    CvService.normalizeContent,
  ].filter((normalizer) => typeof normalizer === 'function');

  for (const normalizer of normalizers) {
    try {
      const normalized = normalizer(candidate);
      if (normalized && typeof normalized === 'object') return normalized;
    } catch (error) {
      if (
        error &&
        (error.name === 'ValidationError' ||
          error.code === 'VALIDATION_ERROR' ||
          error.status === 400 ||
          error.statusCode === 400)
      ) {
        throw error;
      }
    }
  }

  return candidate;
}

function getContact(cv) {
  const contact =
    cv.contact && typeof cv.contact === 'object'
      ? cv.contact
      : cv.contactDetails && typeof cv.contactDetails === 'object'
        ? cv.contactDetails
        : cv.personalDetails && typeof cv.personalDetails === 'object'
          ? cv.personalDetails
          : {};

  return {
    fullName:
      firstValue(contact, ['fullName', 'name']) ||
      firstValue(cv, ['fullName', 'name']),
    email:
      firstValue(contact, ['email', 'emailAddress']) ||
      firstValue(cv, ['email', 'emailAddress']),
    phone:
      firstValue(contact, ['phone', 'phoneNumber', 'telephone']) ||
      firstValue(cv, ['phone', 'phoneNumber']),
    location:
      firstValue(contact, ['location', 'address', 'city']) ||
      firstValue(cv, ['location', 'address']),
    website:
      firstValue(contact, ['website', 'portfolio']) ||
      firstValue(cv, ['website', 'portfolio']),
    linkedin:
      firstValue(contact, ['linkedin', 'linkedIn', 'linkedinUrl']) ||
      firstValue(cv, ['linkedin', 'linkedIn', 'linkedinUrl']),
  };
}

function getHeadline(cv) {
  return firstValue(cv, ['headline', 'targetRole', 'jobTitle', 'title']);
}

function getSummary(cv) {
  return firstValue(cv, [
    'summary',
    'professionalSummary',
    'profile',
    'objective',
  ]);
}

function getCollection(cv, keys) {
  for (const key of keys) {
    if (Array.isArray(cv[key])) return cv[key];
  }
  return [];
}

function dateRange(item) {
  const start = firstValue(item, [
    'startDate',
    'dateFrom',
    'from',
    'startedAt',
    'start',
  ]);
  const current =
    item &&
    (item.current === true ||
      item.isCurrent === true ||
      String(item.current || '').toLowerCase() === 'true');
  const end = current
    ? 'Present'
    : firstValue(item, ['endDate', 'dateTo', 'to', 'endedAt', 'end']);

  if (start && end) return `${start} – ${end}`;
  return start || end;
}

function itemDescription(item) {
  if (!item || typeof item !== 'object') return cleanString(item);

  return firstValue(item, [
    'description',
    'summary',
    'details',
    'responsibilities',
    'achievement',
  ]);
}

function itemBullets(item) {
  if (!item || typeof item !== 'object') return [];

  const source =
    item.highlights ||
    item.achievements ||
    item.responsibilities ||
    item.bullets ||
    item.points ||
    [];

  return normalizeArray(source)
    .map((entry) => {
      if (entry && typeof entry === 'object') {
        return firstValue(entry, ['text', 'description', 'value', 'name']);
      }
      return cleanInline(entry);
    })
    .filter(Boolean);
}

function joinParts(parts, separator = ' | ') {
  return parts.map((part) => cleanInline(part)).filter(Boolean).join(separator);
}

function formatExperience(item) {
  const role = firstValue(item, [
    'role',
    'position',
    'jobTitle',
    'title',
  ]);
  const employer = firstValue(item, [
    'company',
    'employer',
    'organization',
    'organisation',
  ]);
  const location = firstValue(item, ['location', 'city']);
  const range = dateRange(item);

  return {
    heading: joinParts([role, employer], ' — '),
    detail: joinParts([location, range]),
    description: itemDescription(item),
    bullets: itemBullets(item),
  };
}

function formatEducation(item) {
  const qualification = firstValue(item, [
    'qualification',
    'degree',
    'course',
    'program',
    'title',
  ]);
  const institution = firstValue(item, [
    'institution',
    'school',
    'university',
    'college',
    'organization',
  ]);
  const location = firstValue(item, ['location', 'city']);
  const range = dateRange(item);
  const grade = firstValue(item, ['grade', 'result', 'classification']);

  return {
    heading: joinParts([qualification, institution], ' — '),
    detail: joinParts([location, range, grade]),
    description: itemDescription(item),
    bullets: itemBullets(item),
  };
}

function formatProject(item) {
  const name = firstValue(item, ['name', 'title', 'project']);
  const role = firstValue(item, ['role', 'position']);
  const range = dateRange(item);
  const url = firstValue(item, ['url', 'link', 'website']);

  return {
    heading: joinParts([name, role], ' — '),
    detail: joinParts([range, url]),
    description: itemDescription(item),
    bullets: itemBullets(item),
  };
}

function formatCertification(item) {
  if (!item || typeof item !== 'object') {
    return {
      heading: cleanInline(item),
      detail: '',
      description: '',
      bullets: [],
    };
  }

  const name = firstValue(item, [
    'name',
    'title',
    'certification',
    'qualification',
  ]);
  const issuer = firstValue(item, [
    'issuer',
    'organization',
    'organisation',
    'institution',
  ]);
  const date = firstValue(item, ['date', 'issuedDate', 'year']);
  const expiry = firstValue(item, ['expiryDate', 'expires']);
  const credential = firstValue(item, [
    'credentialId',
    'credential',
    'certificateNumber',
  ]);

  return {
    heading: joinParts([name, issuer], ' — '),
    detail: joinParts([
      date,
      expiry ? `Expires ${expiry}` : '',
      credential ? `Credential ${credential}` : '',
    ]),
    description: itemDescription(item),
    bullets: [],
  };
}

function formatLanguage(item) {
  if (!item || typeof item !== 'object') {
    return {
      heading: cleanInline(item),
      detail: '',
      description: '',
      bullets: [],
    };
  }

  return {
    heading: firstValue(item, ['language', 'name']),
    detail: firstValue(item, ['proficiency', 'level', 'fluency']),
    description: '',
    bullets: [],
  };
}

function formatLink(item) {
  if (!item || typeof item !== 'object') {
    return {
      heading: cleanInline(item),
      detail: '',
      description: '',
      bullets: [],
    };
  }

  const label = firstValue(item, ['label', 'name', 'type', 'title']);
  const url = firstValue(item, ['url', 'href', 'link', 'value']);

  return {
    heading: label || url,
    detail: label && url ? url : '',
    description: '',
    bullets: [],
  };
}

function skillText(skill) {
  if (!skill || typeof skill !== 'object') return cleanInline(skill);

  const category = firstValue(skill, ['category', 'group', 'name']);
  const values = normalizeArray(
    skill.skills || skill.items || skill.values || skill.keywords || skill.value
  )
    .map((value) =>
      value && typeof value === 'object'
        ? firstValue(value, ['name', 'value', 'text'])
        : cleanInline(value)
    )
    .filter(Boolean);

  if (values.length === 0) return category;
  return category ? `${category}: ${values.join(', ')}` : values.join(', ');
}

function buildModel(input) {
  const cv = normalizeCv(input);
  const contact = getContact(cv);

  const model = {
    contact,
    headline: getHeadline(cv),
    sections: [],
  };

  for (const sectionName of SECTION_ORDER) {
    if (sectionName === 'summary') {
      const summary = getSummary(cv);
      if (summary) {
        model.sections.push({
          key: sectionName,
          title: SECTION_TITLES[sectionName],
          prose: summary,
          items: [],
        });
      }
      continue;
    }

    if (sectionName === 'skills') {
      const skills = getCollection(cv, ['skills', 'coreSkills', 'competencies'])
        .map(skillText)
        .filter(Boolean);

      if (skills.length) {
        model.sections.push({
          key: sectionName,
          title: SECTION_TITLES[sectionName],
          prose: '',
          items: skills.map((text) => ({
            heading: text,
            detail: '',
            description: '',
            bullets: [],
          })),
        });
      }
      continue;
    }

    let source = [];
    let formatter;

    switch (sectionName) {
      case 'experience':
        source = getCollection(cv, [
          'experience',
          'workExperience',
          'employment',
        ]);
        formatter = formatExperience;
        break;
      case 'education':
        source = getCollection(cv, ['education', 'qualifications']);
        formatter = formatEducation;
        break;
      case 'projects':
        source = getCollection(cv, ['projects']);
        formatter = formatProject;
        break;
      case 'certifications':
        source = getCollection(cv, [
          'certifications',
          'certificates',
          'professionalQualifications',
        ]);
        formatter = formatCertification;
        break;
      case 'languages':
        source = getCollection(cv, ['languages']);
        formatter = formatLanguage;
        break;
      case 'links':
        source = getCollection(cv, ['links', 'profiles']);
        formatter = formatLink;
        break;
      default:
        source = [];
    }

    const items = source
      .map(formatter)
      .filter(
        (item) =>
          item.heading ||
          item.detail ||
          item.description ||
          item.bullets.length
      );

    if (items.length) {
      model.sections.push({
        key: sectionName,
        title: SECTION_TITLES[sectionName],
        prose: '',
        items,
      });
    }
  }

  return { cv, model };
}

function modelToText(model) {
  const lines = [];
  const { contact } = model;

  if (contact.fullName) lines.push(contact.fullName.toUpperCase());
  if (model.headline) lines.push(model.headline);

  const contactLine = joinParts([
    contact.email,
    contact.phone,
    contact.location,
  ]);
  if (contactLine) lines.push(contactLine);

  const webLine = joinParts([contact.website, contact.linkedin]);
  if (webLine) lines.push(webLine);

  for (const section of model.sections) {
    if (lines.length) lines.push('');
    lines.push(section.title.toUpperCase());

    if (section.prose) {
      lines.push(section.prose);
      continue;
    }

    for (const item of section.items) {
      if (item.heading) lines.push(item.heading);
      if (item.detail) lines.push(item.detail);
      if (item.description) lines.push(item.description);
      for (const bullet of item.bullets) {
        lines.push(`- ${bullet}`);
      }
      lines.push('');
    }

    while (lines[lines.length - 1] === '') lines.pop();
  }

  return `${lines.join('\n').trim()}\n`;
}

function createTextBuffer(cv) {
  const { model } = buildModel(cv);
  return Buffer.from(modelToText(model), 'utf8');
}

function createJsonBuffer(cv) {
  const { cv: normalized } = buildModel(cv);
  return Buffer.from(`${JSON.stringify(normalized, null, 2)}\n`, 'utf8');
}

function createPdfBuffer(cv) {
  const { model } = buildModel(cv);

  return new Promise((resolve, reject) => {
    const chunks = [];
    const document = new PDFDocument({
      size: 'A4',
      margins: {
        top: 48,
        right: 52,
        bottom: 48,
        left: 52,
      },
      bufferPages: true,
      autoFirstPage: true,
      info: {
        Title: cleanInline(
          model.contact.fullName
            ? `${model.contact.fullName} CV`
            : 'Curriculum Vitae',
          200
        ),
        Author: cleanInline(model.contact.fullName || 'CV Writer', 200),
        Subject: cleanInline(
          model.headline || 'Professional curriculum vitae',
          200
        ),
        Creator: 'CV Writer',
        Producer: 'CV Writer',
        Keywords: 'CV, resume, employment, skills, experience',
      },
    });

    document.on('data', (chunk) => chunks.push(chunk));
    document.on('error', reject);
    document.on('end', () => resolve(Buffer.concat(chunks)));

    const bodyWidth =
      document.page.width -
      document.page.margins.left -
      document.page.margins.right;

    const ensureSpace = (height) => {
      const bottom = document.page.height - document.page.margins.bottom;
      if (document.y + height > bottom) document.addPage();
    };

    if (model.contact.fullName) {
      document
        .font('Helvetica-Bold')
        .fontSize(20)
        .fillColor('#172033')
        .text(model.contact.fullName, {
          width: bodyWidth,
          align: 'left',
        });
    }

    if (model.headline) {
      document
        .moveDown(0.18)
        .font('Helvetica')
        .fontSize(11)
        .fillColor('#34445f')
        .text(model.headline, { width: bodyWidth });
    }

    const contactLine = joinParts([
      model.contact.email,
      model.contact.phone,
      model.contact.location,
    ]);
    const webLine = joinParts([
      model.contact.website,
      model.contact.linkedin,
    ]);

    if (contactLine || webLine) {
      document.moveDown(0.45).font('Helvetica').fontSize(9).fillColor('#30394a');
      if (contactLine) document.text(contactLine, { width: bodyWidth });
      if (webLine) document.text(webLine, { width: bodyWidth });
    }

    if (
      model.contact.fullName ||
      model.headline ||
      contactLine ||
      webLine
    ) {
      document.moveDown(0.65);
      document
        .strokeColor('#a8b2c2')
        .lineWidth(0.7)
        .moveTo(document.page.margins.left, document.y)
        .lineTo(document.page.width - document.page.margins.right, document.y)
        .stroke();
    }

    for (const section of model.sections) {
      ensureSpace(56);
      document.moveDown(0.8);
      document
        .font('Helvetica-Bold')
        .fontSize(11)
        .fillColor('#172033')
        .text(section.title.toUpperCase(), {
          width: bodyWidth,
          characterSpacing: 0.4,
        });
      document.moveDown(0.25);

      if (section.prose) {
        document
          .font('Helvetica')
          .fontSize(9.5)
          .fillColor('#202735')
          .text(section.prose, {
            width: bodyWidth,
            lineGap: 2,
            paragraphGap: 3,
          });
        continue;
      }

      for (const item of section.items) {
        ensureSpace(42);

        if (item.heading) {
          document
            .font('Helvetica-Bold')
            .fontSize(9.8)
            .fillColor('#202735')
            .text(item.heading, {
              width: bodyWidth,
              lineGap: 1,
            });
        }

        if (item.detail) {
          document
            .font('Helvetica-Oblique')
            .fontSize(8.8)
            .fillColor('#4a5568')
            .text(item.detail, {
              width: bodyWidth,
              lineGap: 1,
            });
        }

        if (item.description) {
          document
            .moveDown(0.18)
            .font('Helvetica')
            .fontSize(9.3)
            .fillColor('#202735')
            .text(item.description, {
              width: bodyWidth,
              lineGap: 2,
            });
        }

        for (const bullet of item.bullets) {
          ensureSpace(22);
          document
            .moveDown(0.12)
            .font('Helvetica')
            .fontSize(9.2)
            .fillColor('#202735')
            .text(`•  ${bullet}`, {
              width: bodyWidth - 12,
              indent: 10,
              lineGap: 1.5,
            });
        }

        document.moveDown(0.45);
      }
    }

    document.end();
  });
}

function docxText(text, options = {}) {
  return new TextRun({
    text: cleanString(text),
    font: 'Arial',
    size: options.size || 20,
    bold: Boolean(options.bold),
    italics: Boolean(options.italics),
    color: options.color || '202735',
  });
}

function createDocxParagraph(text, options = {}) {
  return new Paragraph({
    children: [docxText(text, options)],
    heading: options.heading,
    alignment: options.alignment || AlignmentType.LEFT,
    spacing: {
      before: options.before || 0,
      after: options.after === undefined ? 80 : options.after,
      line: options.line || 276,
    },
    keepNext: Boolean(options.keepNext),
    border: options.border,
    indent: options.indent,
  });
}

async function createDocxBuffer(cv) {
  const { model } = buildModel(cv);
  const children = [];

  if (model.contact.fullName) {
    children.push(
      createDocxParagraph(model.contact.fullName, {
        size: 36,
        bold: true,
        color: '172033',
        after: 60,
        keepNext: true,
      })
    );
  }

  if (model.headline) {
    children.push(
      createDocxParagraph(model.headline, {
        size: 23,
        color: '34445F',
        after: 80,
        keepNext: true,
      })
    );
  }

  const contactLine = joinParts([
    model.contact.email,
    model.contact.phone,
    model.contact.location,
  ]);
  const webLine = joinParts([model.contact.website, model.contact.linkedin]);

  if (contactLine) {
    children.push(
      createDocxParagraph(contactLine, {
        size: 18,
        color: '30394A',
        after: webLine ? 20 : 100,
        keepNext: Boolean(webLine),
      })
    );
  }

  if (webLine) {
    children.push(
      createDocxParagraph(webLine, {
        size: 18,
        color: '30394A',
        after: 100,
        border: {
          bottom: {
            color: 'A8B2C2',
            style: BorderStyle.SINGLE,
            size: 4,
            space: 8,
          },
        },
      })
    );
  }

  for (const section of model.sections) {
    children.push(
      createDocxParagraph(section.title.toUpperCase(), {
        heading: HeadingLevel.HEADING_1,
        size: 22,
        bold: true,
        color: '172033',
        before: 180,
        after: 80,
        keepNext: true,
      })
    );

    if (section.prose) {
      children.push(
        createDocxParagraph(section.prose, {
          size: 20,
          after: 100,
          line: 288,
        })
      );
      continue;
    }

    for (const item of section.items) {
      if (item.heading) {
        children.push(
          createDocxParagraph(item.heading, {
            heading: HeadingLevel.HEADING_2,
            size: 20,
            bold: true,
            before: 60,
            after: 30,
            keepNext: Boolean(
              item.detail || item.description || item.bullets.length
            ),
          })
        );
      }

      if (item.detail) {
        children.push(
          createDocxParagraph(item.detail, {
            size: 18,
            italics: true,
            color: '4A5568',
            after: 40,
            keepNext: Boolean(item.description || item.bullets.length),
          })
        );
      }

      if (item.description) {
        children.push(
          createDocxParagraph(item.description, {
            size: 20,
            after: item.bullets.length ? 40 : 100,
            line: 276,
          })
        );
      }

      for (let index = 0; index < item.bullets.length; index += 1) {
        children.push(
          new Paragraph({
            children: [docxText(item.bullets[index], { size: 20 })],
            bullet: {
              level: 0,
            },
            spacing: {
              after: index === item.bullets.length - 1 ? 100 : 35,
              line: 276,
            },
          })
        );
      }
    }
  }

  if (children.length === 0) {
    children.push(
      createDocxParagraph('Curriculum Vitae', {
        size: 32,
        bold: true,
      })
    );
  }

  const title = cleanInline(
    model.contact.fullName
      ? `${model.contact.fullName} CV`
      : 'Curriculum Vitae',
    200
  );

  const document = new Document({
    creator: cleanInline(model.contact.fullName || 'CV Writer', 200),
    title,
    subject: cleanInline(
      model.headline || 'Professional curriculum vitae',
      200
    ),
    description: 'ATS-friendly curriculum vitae generated by CV Writer',
    keywords: 'CV, resume, employment, skills, experience',
    sections: [
      {
        properties: {
          page: {
            margin: {
              top: 720,
              right: 780,
              bottom: 720,
              left: 780,
            },
          },
        },
        children,
      },
    ],
  });

  return Packer.toBuffer(document);
}

function normalizeFormat(format) {
  const value = cleanInline(format, 20).toLowerCase().replace(/^\./, '');
  if (!SUPPORTED_FORMATS.includes(value)) {
    const error = new Error(
      `Unsupported export format. Choose one of: ${SUPPORTED_FORMATS.join(
        ', '
      )}.`
    );
    error.name = 'ValidationError';
    error.code = 'UNSUPPORTED_EXPORT_FORMAT';
    error.status = 400;
    error.statusCode = 400;
    throw error;
  }
  return value;
}

async function generateBuffer(cv, format) {
  const normalizedFormat = normalizeFormat(format);

  switch (normalizedFormat) {
    case 'pdf':
      return createPdfBuffer(cv);
    case 'docx':
      return createDocxBuffer(cv);
    case 'txt':
      return createTextBuffer(cv);
    case 'json':
      return createJsonBuffer(cv);
    default:
      throw new Error('Unsupported export format.');
  }
}

async function generateExport(cv, format) {
  const normalizedFormat = normalizeFormat(format);
  const buffer = await generateBuffer(cv, normalizedFormat);

  return {
    buffer,
    format: normalizedFormat,
    extension: FORMAT_DETAILS[normalizedFormat].extension,
    contentType: FORMAT_DETAILS[normalizedFormat].contentType,
  };
}

module.exports = {
  SUPPORTED_FORMATS,
  FORMAT_DETAILS,
  SECTION_ORDER,
  generate: generateExport,
  generateExport,
  generateBuffer,
  createPdfBuffer,
  createDocxBuffer,
  createTextBuffer,
  createJsonBuffer,
  toPlainText(cv) {
    const { model } = buildModel(cv);
    return modelToText(model);
  },
};