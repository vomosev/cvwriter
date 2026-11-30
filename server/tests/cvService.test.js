const { describe, it, expect, vi } = require('vitest');

vi.mock('../config/db.js', () => {
  const connection = {
    beginTransaction: vi.fn(),
    commit: vi.fn(),
    rollback: vi.fn(),
    execute: vi.fn(),
    query: vi.fn(),
    release: vi.fn()
  };

  const pool = {
    execute: vi.fn(),
    query: vi.fn(),
    getConnection: vi.fn(async () => connection)
  };

  return {
    default: pool,
    pool,
    checkDatabaseConnection: vi.fn(async () => true)
  };
});

const cvServiceModule = require('../services/cvService.js');
const documentServiceModule = require('../services/documentService.js');
const exportServiceModule = require('../services/exportService.js');

function flattenModule(moduleValue) {
  if (
    moduleValue &&
    moduleValue.default &&
    typeof moduleValue.default === 'object'
  ) {
    return { ...moduleValue.default, ...moduleValue };
  }

  return moduleValue;
}

const cvService = flattenModule(cvServiceModule);
const documentService = flattenModule(documentServiceModule);
const exportService = flattenModule(exportServiceModule);

function findFunction(target, names, label) {
  for (const name of names) {
    if (typeof target[name] === 'function') {
      return { name, fn: target[name].bind(target) };
    }
  }

  throw new Error(
    `${label} must export one of the following functions: ${names.join(', ')}`
  );
}

function canonicalFixture(overrides = {}) {
  return {
    contact: {
      fullName: '  Alex Morgan  ',
      email: ' ALEX.MORGAN@example.com ',
      phone: ' +44 7700 900123 ',
      location: ' London, UK ',
      website: ' https://alex.example.com ',
      linkedin: ' https://www.linkedin.com/in/alex-morgan '
    },
    headline: ' Senior Platform Engineer ',
    summary:
      '  Objective: Platform engineer with eight years of experience.\n\n Builds resilient services and improves delivery practices.  ',
    experience: [
      {
        id: 'experience-1',
        employer: 'Example Systems',
        role: 'Senior Platform Engineer',
        location: 'London, UK',
        startDate: '2021-01',
        endDate: '',
        current: true,
        description:
          'Led platform reliability improvements and reduced failed deployments.',
        highlights: [
          'Reduced failed deployments by 35%.',
          'Mentored six engineers.'
        ]
      }
    ],
    education: [
      {
        id: 'education-1',
        institution: 'Example University',
        qualification: 'BSc Computer Science',
        location: 'Manchester, UK',
        startDate: '2011-09',
        endDate: '2014-06',
        description: ''
      }
    ],
    projects: [
      {
        id: 'project-1',
        name: 'Deployment Safety',
        role: 'Technical Lead',
        url: 'https://alex.example.com/deployment-safety',
        description: 'Introduced automated deployment verification.'
      }
    ],
    skills: ['Node.js', 'MySQL', 'AWS', 'Node.js'],
    certifications: [
      {
        id: 'certification-1',
        name: 'AWS Certified Solutions Architect',
        issuer: 'Amazon Web Services',
        date: '2023-04'
      }
    ],
    languages: [
      {
        id: 'language-1',
        name: 'English',
        proficiency: 'Native'
      }
    ],
    links: [
      {
        id: 'link-1',
        label: 'Portfolio',
        url: 'https://alex.example.com'
      }
    ],
    ...overrides
  };
}

async function normalizeCv(input) {
  const { fn } = findFunction(
    cvService,
    [
      'normalizeCv',
      'normalizeCV',
      'normalizeCvContent',
      'normalizeContent',
      'normalizeCvData'
    ],
    'cvService'
  );

  return fn(input);
}

async function assertValidationRejected(input) {
  const { fn } = findFunction(
    cvService,
    [
      'validateCv',
      'validateCV',
      'validateCvContent',
      'validateContent',
      'validateCvData'
    ],
    'cvService'
  );

  try {
    const result = await fn(input);

    if (result === false) {
      return;
    }

    if (
      result &&
      typeof result === 'object' &&
      (result.valid === false ||
        result.isValid === false ||
        (Array.isArray(result.errors) && result.errors.length > 0))
    ) {
      return;
    }

    throw new Error('Validation unexpectedly accepted invalid CV input');
  } catch (error) {
    if (error.message === 'Validation unexpectedly accepted invalid CV input') {
      throw error;
    }

    expect(error).toBeInstanceOf(Error);
  }
}

function exportBuffer(result) {
  if (Buffer.isBuffer(result)) {
    return result;
  }

  if (typeof result === 'string') {
    return Buffer.from(result, 'utf8');
  }

  if (result && Buffer.isBuffer(result.buffer)) {
    return result.buffer;
  }

  if (result && typeof result.content === 'string') {
    return Buffer.from(result.content, 'utf8');
  }

  if (result && Buffer.isBuffer(result.content)) {
    return result.content;
  }

  throw new Error('Text export did not return a string or Buffer');
}

async function generateText(cv) {
  const directNames = [
    'generateText',
    'generateTxt',
    'generateTextExport',
    'createTextExport',
    'toText'
  ];

  for (const name of directNames) {
    if (typeof exportService[name] === 'function') {
      return exportBuffer(await exportService[name](cv));
    }
  }

  const { fn } = findFunction(
    exportService,
    ['generateExport', 'exportCv', 'generate'],
    'exportService'
  );

  return exportBuffer(await fn(cv, 'txt'));
}

function ownershipOutcome(result) {
  if (typeof result === 'boolean') {
    return result;
  }

  if (result === undefined || result === null) {
    return true;
  }

  if (typeof result === 'object') {
    if (typeof result.allowed === 'boolean') {
      return result.allowed;
    }

    if (typeof result.authorized === 'boolean') {
      return result.authorized;
    }

    if (typeof result.isOwner === 'boolean') {
      return result.isOwner;
    }
  }

  return Boolean(result);
}

async function checkOwnership(document, identity) {
  const { fn } = findFunction(
    cvService,
    [
      'canAccessDocument',
      'canAccessCv',
      'isDocumentOwner',
      'isCvOwner',
      'assertOwnership',
      'authorizeOwnership',
      'verifyOwnership'
    ],
    'cvService'
  );

  try {
    const result = await fn(document, identity);
    return ownershipOutcome(result);
  } catch {
    return false;
  }
}

async function processMalformedJson(buffer) {
  const file = {
    buffer,
    originalname: 'malformed.json',
    mimetype: 'application/json',
    size: buffer.length
  };

  const candidates = [
    ['processDocument', [file]],
    ['extractDocument', [file]],
    ['parseDocument', [file]],
    ['importDocument', [file]],
    ['extractAndStructureDocument', [file]],
    ['extractText', [buffer, 'json', 'application/json']],
    ['parseJson', [buffer]]
  ];

  for (const [name, args] of candidates) {
    if (typeof documentService[name] === 'function') {
      return documentService[name](...args);
    }
  }

  throw new Error(
    'documentService must export a supported document parsing function'
  );
}

describe('CV service canonical model', () => {
  it('normalizes canonical fields, arrays, whitespace, and duplicate skills', async () => {
    const normalized = await normalizeCv(canonicalFixture());

    expect(normalized).toBeTruthy();
    expect(normalized.contact).toBeTruthy();
    expect(normalized.contact.fullName).toBe('Alex Morgan');
    expect(normalized.contact.email).toBe('alex.morgan@example.com');
    expect(normalized.headline).toBe('Senior Platform Engineer');

    expect(Array.isArray(normalized.experience)).toBe(true);
    expect(Array.isArray(normalized.education)).toBe(true);
    expect(Array.isArray(normalized.projects)).toBe(true);
    expect(Array.isArray(normalized.skills)).toBe(true);
    expect(Array.isArray(normalized.certifications)).toBe(true);
    expect(Array.isArray(normalized.languages)).toBe(true);
    expect(Array.isArray(normalized.links)).toBe(true);

    const nodeSkills = normalized.skills.filter(
      (skill) =>
        String(typeof skill === 'string' ? skill : skill.name).toLowerCase() ===
        'node.js'
    );
    expect(nodeSkills).toHaveLength(1);
  });

  it('cleans a summary into readable standards-based prose', async () => {
    const normalized = await normalizeCv(
      canonicalFixture({
        summary:
          ' \n Objective:   Results-focused engineer.\n\n\nImproves reliability, delivery speed, and team capability. \t '
      })
    );

    expect(normalized.summary).toBe(normalized.summary.trim());
    expect(normalized.summary).not.toMatch(/\s{2,}/);
    expect(normalized.summary).not.toMatch(/^objective\s*:/i);
    expect(normalized.summary).toContain('Results-focused engineer.');
    expect(normalized.summary).toContain('Improves reliability');
  });

  it('rejects structurally invalid CV input', async () => {
    await assertValidationRejected({
      contact: 'not-an-object',
      experience: 'not-an-array',
      education: 42,
      skills: { unexpected: true }
    });
  });

  it('rejects oversized user-controlled CV input', async () => {
    const oversized = canonicalFixture({
      summary: 'A'.repeat(2 * 1024 * 1024)
    });

    await assertValidationRejected(oversized);
  });
});

describe('CV ownership decisions', () => {
  it('allows the matching account owner and denies another account', async () => {
    const document = {
      id: 21,
      owner_email: 'owner@example.com',
      ownerEmail: 'owner@example.com',
      account_email: 'owner@example.com',
      guest_session_id: null
    };

    const owner = {
      authenticated: true,
      email: 'owner@example.com',
      accountEmail: 'owner@example.com',
      user: { email: 'owner@example.com' }
    };

    const intruder = {
      authenticated: true,
      email: 'intruder@example.com',
      accountEmail: 'intruder@example.com',
      user: { email: 'intruder@example.com' }
    };

    expect(await checkOwnership(document, owner)).toBe(true);
    expect(await checkOwnership(document, intruder)).toBe(false);
  });

  it('allows only the guest session that owns an unclaimed draft', async () => {
    const document = {
      id: 22,
      owner_email: null,
      ownerEmail: null,
      guest_session_id: 'guest-session-17',
      guestSessionId: 'guest-session-17'
    };

    const ownerSession = {
      authenticated: false,
      id: 'guest-session-17',
      sessionId: 'guest-session-17',
      guestSessionId: 'guest-session-17'
    };

    const otherSession = {
      authenticated: false,
      id: 'guest-session-99',
      sessionId: 'guest-session-99',
      guestSessionId: 'guest-session-99'
    };

    expect(await checkOwnership(document, ownerSession)).toBe(true);
    expect(await checkOwnership(document, otherSession)).toBe(false);
  });
});

describe('ATS-friendly text export', () => {
  it('is deterministic and emits sections in the canonical order', async () => {
    const cv = await normalizeCv(canonicalFixture());
    const first = await generateText(cv);
    const second = await generateText(cv);

    expect(first.equals(second)).toBe(true);

    const text = first.toString('utf8');
    const headings = [
      'SUMMARY',
      'EXPERIENCE',
      'EDUCATION',
      'PROJECTS',
      'SKILLS',
      'CERTIFICATIONS',
      'LANGUAGES',
      'LINKS'
    ];

    let previousIndex = -1;

    for (const heading of headings) {
      const index = text.toUpperCase().indexOf(heading);
      expect(index, `Expected text export to contain ${heading}`).toBeGreaterThan(
        -1
      );
      expect(
        index,
        `Expected ${heading} to appear after the previous canonical section`
      ).toBeGreaterThan(previousIndex);
      previousIndex = index;
    }

    expect(text).toContain('Alex Morgan');
    expect(text).toContain('Senior Platform Engineer');
    expect(text).toContain('Reduced failed deployments by 35%.');
  });
});

describe('document import safety', () => {
  it('rejects malformed imported JSON rather than returning partial CV data', async () => {
    const malformed = Buffer.from(
      '{"contact":{"fullName":"Alex Morgan"},"experience":[',
      'utf8'
    );

    await expect(processMalformedJson(malformed)).rejects.toThrow();
  });

  it('rejects imported JSON with an invalid canonical structure', async () => {
    const malformedShape = Buffer.from(
      JSON.stringify({
        contact: 'invalid',
        experience: { employer: 'Unexpected object' },
        skills: 'Node.js'
      }),
      'utf8'
    );

    await expect(processMalformedJson(malformedShape)).rejects.toThrow();
  });
});