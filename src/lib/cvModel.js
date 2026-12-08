const MAX_LOCAL_CV_BYTES = 1024 * 1024;
export const CV_LOCAL_STORAGE_KEY = "cvwriter:draft";
export const DRAFT_STORAGE_KEY = CV_LOCAL_STORAGE_KEY;

const SECTION_KEYS = Object.freeze([
  "experience",
  "education",
  "projects",
  "skills",
  "certifications",
  "languages",
  "links",
]);

const CONTACT_KEYS = Object.freeze([
  "fullName",
  "email",
  "phone",
  "location",
  "website",
  "linkedin",
]);

function deepFreeze(value) {
  if (!value || typeof value !== "object" || Object.isFrozen(value)) {
    return value;
  }

  Object.freeze(value);
  Object.values(value).forEach(deepFreeze);
  return value;
}

function safeString(value, maximum = 10000) {
  if (value === null || value === undefined) return "";
  return String(value).replace(/\u0000/g, "").slice(0, maximum);
}

function cleanSingleLine(value, maximum = 500) {
  return safeString(value, maximum)
    .replace(/[\r\n\t]+/g, " ")
    .replace(/\s{2,}/g, " ")
    .trim();
}

function cleanMultiline(value, maximum = 10000) {
  return safeString(value, maximum)
    .replace(/\r\n?/g, "\n")
    .replace(/[^\S\n]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function stringArray(value, maximumItems = 50, maximumLength = 500) {
  if (!Array.isArray(value)) return [];

  return value
    .slice(0, maximumItems)
    .map((item) => cleanSingleLine(item, maximumLength))
    .filter(Boolean);
}

function uniqueId(prefix = "item") {
  if (
    typeof globalThis !== "undefined" &&
    globalThis.crypto &&
    typeof globalThis.crypto.randomUUID === "function"
  ) {
    return `${prefix}-${globalThis.crypto.randomUUID()}`;
  }

  const random = Math.random().toString(36).slice(2, 10);
  return `${prefix}-${Date.now().toString(36)}-${random}`;
}

export const SECTION_METADATA = deepFreeze([
  {
    key: "contact",
    label: "Contact details",
    singular: "contact detail",
    description: "The essential information recruiters use to contact you.",
    hint: "Use a professional email address and include only links that support your application.",
    required: true,
  },
  {
    key: "headline",
    label: "Professional headline",
    singular: "headline",
    description: "A concise statement of your professional focus.",
    hint: "Name the role or speciality you want to be known for, not a generic objective.",
    required: false,
  },
  {
    key: "summary",
    label: "Professional summary",
    singular: "summary",
    description: "A short overview of your experience, strengths, and value.",
    hint: "Aim for two to four sentences with evidence, relevant keywords, and no first-person pronouns.",
    required: false,
  },
  {
    key: "experience",
    label: "Experience",
    singular: "role",
    description: "Employment, freelance work, placements, and other relevant experience.",
    hint: "Lead bullet points with strong verbs and include measurable results where possible.",
    required: false,
  },
  {
    key: "education",
    label: "Education",
    singular: "qualification",
    description: "Degrees, diplomas, training, and relevant academic achievements.",
    hint: "Use the official qualification name and omit old or irrelevant detail when space is limited.",
    required: false,
  },
  {
    key: "projects",
    label: "Projects",
    singular: "project",
    description: "Selected work that demonstrates relevant skills and outcomes.",
    hint: "Explain the problem, your contribution, the tools used, and the result.",
    required: false,
  },
  {
    key: "skills",
    label: "Skills",
    singular: "skill group",
    description: "Job-relevant technical, professional, and transferable skills.",
    hint: "Group related skills and prioritise terms used in the job description.",
    required: false,
  },
  {
    key: "certifications",
    label: "Certifications",
    singular: "certification",
    description: "Current professional certifications, licences, and credentials.",
    hint: "Include the issuer and date. Add an expiry date or credential ID only when useful.",
    required: false,
  },
  {
    key: "languages",
    label: "Languages",
    singular: "language",
    description: "Languages and an honest indication of proficiency.",
    hint: "Use clear levels such as Native, Fluent, Professional, Conversational, or Basic.",
    required: false,
  },
  {
    key: "links",
    label: "Additional links",
    singular: "link",
    description: "Portfolio, publication, code repository, or other relevant profile links.",
    hint: "Use descriptive labels and check that every link is public and current.",
    required: false,
  },
]);

export const SECTION_META = SECTION_METADATA;
export const CV_SECTION_ORDER = Object.freeze(
  SECTION_METADATA.map((section) => section.key),
);

export const EMPTY_CV = deepFreeze({
  contact: {
    fullName: "",
    email: "",
    phone: "",
    location: "",
    website: "",
    linkedin: "",
  },
  headline: "",
  summary: "",
  experience: [],
  education: [],
  projects: [],
  skills: [],
  certifications: [],
  languages: [],
  links: [],
});

export const emptyCV = EMPTY_CV;

export const ITEM_TEMPLATES = deepFreeze({
  experience: {
    id: "",
    role: "",
    company: "",
    location: "",
    startDate: "",
    endDate: "",
    current: false,
    summary: "",
    highlights: [],
  },
  education: {
    id: "",
    qualification: "",
    institution: "",
    location: "",
    startDate: "",
    endDate: "",
    current: false,
    details: "",
    highlights: [],
  },
  projects: {
    id: "",
    name: "",
    role: "",
    url: "",
    startDate: "",
    endDate: "",
    current: false,
    description: "",
    highlights: [],
    technologies: [],
  },
  skills: {
    id: "",
    name: "",
    items: [],
  },
  certifications: {
    id: "",
    name: "",
    issuer: "",
    issueDate: "",
    expiryDate: "",
    credentialId: "",
    url: "",
  },
  languages: {
    id: "",
    name: "",
    proficiency: "",
  },
  links: {
    id: "",
    label: "",
    url: "",
  },
});

export const STARTER_EXAMPLES = deepFreeze({
  headline: "Operations Coordinator | Process Improvement | Customer Experience",
  summary:
    "Detail-oriented operations professional with five years of experience improving service delivery and coordinating cross-functional teams. Reduced customer response times by 28% through clearer workflows and practical reporting.",
  experience: {
    role: "Operations Coordinator",
    company: "Northstar Services",
    location: "Manchester, UK",
    startDate: "2022-04",
    endDate: "",
    current: true,
    summary:
      "Coordinate day-to-day operations for a growing business services team.",
    highlights: [
      "Reduced average customer response time by 28% by redesigning triage and escalation workflows.",
      "Created weekly performance dashboards used by six team leads to identify service bottlenecks.",
      "Onboarded and coached 12 new colleagues while maintaining service-level targets.",
    ],
  },
  education: {
    qualification: "BA (Hons) Business Management",
    institution: "University of Leeds",
    location: "Leeds, UK",
    startDate: "2016-09",
    endDate: "2019-06",
    current: false,
    details: "Upper Second-Class Honours (2:1)",
    highlights: [],
  },
  projects: {
    name: "Customer request workflow redesign",
    role: "Project lead",
    url: "",
    startDate: "2023-01",
    endDate: "2023-04",
    current: false,
    description:
      "Mapped the customer request journey and introduced a shared triage process across support and operations.",
    highlights: [
      "Improved first-contact routing accuracy from 71% to 91%.",
      "Delivered the new process two weeks ahead of schedule.",
    ],
    technologies: ["Excel", "Power BI", "Microsoft Teams"],
  },
  skills: {
    name: "Operations",
    items: [
      "Process improvement",
      "Stakeholder coordination",
      "Performance reporting",
    ],
  },
  certifications: {
    name: "PRINCE2 Foundation",
    issuer: "PeopleCert",
    issueDate: "2024-02",
    expiryDate: "",
    credentialId: "",
    url: "",
  },
  languages: {
    name: "Spanish",
    proficiency: "Professional working proficiency",
  },
  links: {
    label: "Portfolio",
    url: "https://example.com/portfolio",
  },
});

export const REALISTIC_STARTER_EXAMPLES = STARTER_EXAMPLES;

export function createEmptyCV(overrides = {}) {
  return normalizeCV({
    ...EMPTY_CV,
    ...(isPlainObject(overrides) ? overrides : {}),
    contact: {
      ...EMPTY_CV.contact,
      ...(isPlainObject(overrides?.contact) ? overrides.contact : {}),
    },
  });
}

export function createSectionItem(section, values = {}) {
  if (!Object.prototype.hasOwnProperty.call(ITEM_TEMPLATES, section)) {
    throw new TypeError(`Unknown CV section: ${section}`);
  }

  const template = ITEM_TEMPLATES[section];
  const source = isPlainObject(values) ? values : {};
  return normalizeSectionItem(section, {
    ...template,
    ...source,
    id: cleanSingleLine(source.id, 150) || uniqueId(section),
  });
}

export function createStarterCV() {
  return normalizeCV({
    contact: {
      fullName: "Alex Morgan",
      email: "alex.morgan@example.com",
      phone: "+44 7700 900000",
      location: "Manchester, UK",
      website: "",
      linkedin: "https://www.linkedin.com/in/alex-morgan-example",
    },
    headline: STARTER_EXAMPLES.headline,
    summary: STARTER_EXAMPLES.summary,
    experience: [createSectionItem("experience", STARTER_EXAMPLES.experience)],
    education: [createSectionItem("education", STARTER_EXAMPLES.education)],
    projects: [createSectionItem("projects", STARTER_EXAMPLES.projects)],
    skills: [
      createSectionItem("skills", STARTER_EXAMPLES.skills),
      createSectionItem("skills", {
        name: "Tools",
        items: ["Microsoft 365", "Power BI", "Salesforce"],
      }),
    ],
    certifications: [
      createSectionItem(
        "certifications",
        STARTER_EXAMPLES.certifications,
      ),
    ],
    languages: [
      createSectionItem("languages", STARTER_EXAMPLES.languages),
    ],
    links: [],
  });
}

function isPlainObject(value) {
  if (!value || Object.prototype.toString.call(value) !== "[object Object]") {
    return false;
  }

  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function normalizeDate(value) {
  const text = cleanSingleLine(value, 20);
  if (!text) return "";

  const monthMatch = /^(\d{4})-(\d{2})(?:-\d{2})?$/.exec(text);
  if (monthMatch) {
    const month = Number(monthMatch[2]);
    return month >= 1 && month <= 12
      ? `${monthMatch[1]}-${monthMatch[2]}`
      : "";
  }

  const yearMatch = /^(\d{4})$/.exec(text);
  return yearMatch ? yearMatch[1] : "";
}

function normalizeSectionItem(section, input) {
  const source = isPlainObject(input) ? input : {};
  const id = cleanSingleLine(source.id, 150) || uniqueId(section);

  switch (section) {
    case "experience":
      return {
        id,
        role: cleanSingleLine(source.role, 300),
        company: cleanSingleLine(source.company, 300),
        location: cleanSingleLine(source.location, 300),
        startDate: normalizeDate(source.startDate),
        endDate: source.current ? "" : normalizeDate(source.endDate),
        current: Boolean(source.current),
        summary: cleanMultiline(source.summary, 3000),
        highlights: stringArray(source.highlights, 30, 1000),
      };

    case "education":
      return {
        id,
        qualification: cleanSingleLine(source.qualification, 300),
        institution: cleanSingleLine(source.institution, 300),
        location: cleanSingleLine(source.location, 300),
        startDate: normalizeDate(source.startDate),
        endDate: source.current ? "" : normalizeDate(source.endDate),
        current: Boolean(source.current),
        details: cleanMultiline(source.details, 3000),
        highlights: stringArray(source.highlights, 20, 1000),
      };

    case "projects":
      return {
        id,
        name: cleanSingleLine(source.name, 300),
        role: cleanSingleLine(source.role, 300),
        url: cleanSingleLine(source.url, 2000),
        startDate: normalizeDate(source.startDate),
        endDate: source.current ? "" : normalizeDate(source.endDate),
        current: Boolean(source.current),
        description: cleanMultiline(source.description, 4000),
        highlights: stringArray(source.highlights, 30, 1000),
        technologies: stringArray(source.technologies, 50, 150),
      };

    case "skills":
      return {
        id,
        name: cleanSingleLine(source.name, 200),
        items: stringArray(source.items, 100, 150),
      };

    case "certifications":
      return {
        id,
        name: cleanSingleLine(source.name, 300),
        issuer: cleanSingleLine(source.issuer, 300),
        issueDate: normalizeDate(source.issueDate),
        expiryDate: normalizeDate(source.expiryDate),
        credentialId: cleanSingleLine(source.credentialId, 300),
        url: cleanSingleLine(source.url, 2000),
      };

    case "languages":
      return {
        id,
        name: cleanSingleLine(source.name, 200),
        proficiency: cleanSingleLine(source.proficiency, 200),
      };

    case "links":
      return {
        id,
        label: cleanSingleLine(source.label, 200),
        url: cleanSingleLine(source.url, 2000),
      };

    default:
      throw new TypeError(`Unknown CV section: ${section}`);
  }
}

export function normalizeCV(input) {
  const source = isPlainObject(input) ? input : {};
  const sourceContact = isPlainObject(source.contact) ? source.contact : {};

  const cv = {
    contact: {},
    headline: cleanSingleLine(source.headline, 300),
    summary: cleanMultiline(source.summary, 5000),
    experience: [],
    education: [],
    projects: [],
    skills: [],
    certifications: [],
    languages: [],
    links: [],
  };

  CONTACT_KEYS.forEach((key) => {
    cv.contact[key] = cleanSingleLine(
      sourceContact[key],
      key === "website" || key === "linkedin" ? 2000 : 300,
    );
  });

  SECTION_KEYS.forEach((section) => {
    const items = Array.isArray(source[section])
      ? source[section].slice(0, 100)
      : [];
    cv[section] = items
      .filter(isPlainObject)
      .map((item) => normalizeSectionItem(section, item));
  });

  return cv;
}

export function updateCVField(cv, field, value) {
  if (field === "contact") {
    throw new TypeError("Use updateContactField to update contact details.");
  }

  if (!Object.prototype.hasOwnProperty.call(EMPTY_CV, field)) {
    throw new TypeError(`Unknown CV field: ${field}`);
  }

  return normalizeCV({
    ...normalizeCV(cv),
    [field]: value,
  });
}

export function updateContactField(cv, field, value) {
  if (!CONTACT_KEYS.includes(field)) {
    throw new TypeError(`Unknown contact field: ${field}`);
  }

  const current = normalizeCV(cv);
  return normalizeCV({
    ...current,
    contact: {
      ...current.contact,
      [field]: value,
    },
  });
}

export function addSectionItem(cv, section, values = {}) {
  assertListSection(section);
  const current = normalizeCV(cv);

  return {
    ...current,
    [section]: [...current[section], createSectionItem(section, values)],
  };
}

export function updateSectionItem(cv, section, itemId, changes) {
  assertListSection(section);
  const current = normalizeCV(cv);
  const cleanId = cleanSingleLine(itemId, 150);

  return {
    ...current,
    [section]: current[section].map((item) =>
      item.id === cleanId
        ? normalizeSectionItem(section, {
            ...item,
            ...(isPlainObject(changes) ? changes : {}),
            id: item.id,
          })
        : item,
    ),
  };
}

export function removeSectionItem(cv, section, itemId) {
  assertListSection(section);
  const current = normalizeCV(cv);
  const cleanId = cleanSingleLine(itemId, 150);

  return {
    ...current,
    [section]: current[section].filter((item) => item.id !== cleanId),
  };
}

export function moveSectionItem(cv, section, itemId, direction) {
  assertListSection(section);
  const current = normalizeCV(cv);
  const items = [...current[section]];
  const index = items.findIndex((item) => item.id === itemId);

  if (index < 0) return current;

  const target =
    typeof direction === "number"
      ? Math.max(0, Math.min(items.length - 1, index + direction))
      : Math.max(0, Math.min(items.length - 1, Number(direction)));

  if (!Number.isInteger(target) || target === index) return current;

  const [item] = items.splice(index, 1);
  items.splice(target, 0, item);

  return {
    ...current,
    [section]: items,
  };
}

export function replaceSection(cv, section, items) {
  assertListSection(section);
  const current = normalizeCV(cv);

  return normalizeCV({
    ...current,
    [section]: Array.isArray(items) ? items : [],
  });
}

function assertListSection(section) {
  if (!SECTION_KEYS.includes(section)) {
    throw new TypeError(`Unknown list section: ${section}`);
  }
}

function isValidEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/i.test(value);
}

function isValidUrl(value) {
  if (!value) return true;

  try {
    const parsed = new URL(value);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

function dateNumber(value) {
  const match = /^(\d{4})(?:-(\d{2}))?$/.exec(value || "");
  if (!match) return null;
  return Number(match[1]) * 12 + Number(match[2] || 1);
}

export function validateCV(input, options = {}) {
  const cv = normalizeCV(input);
  const errors = [];
  const warnings = [];
  const fieldErrors = {};

  const addError = (path, message) => {
    errors.push({ path, message });
    if (!fieldErrors[path]) fieldErrors[path] = message;
  };

  const addWarning = (path, message) => {
    warnings.push({ path, message });
  };

  if (!cv.contact.fullName) {
    addError("contact.fullName", "Enter your full name.");
  }

  if (cv.contact.email && !isValidEmail(cv.contact.email)) {
    addError("contact.email", "Enter a valid email address.");
  }

  if (cv.contact.website && !isValidUrl(cv.contact.website)) {
    addError("contact.website", "Enter a complete web address beginning with http:// or https://.");
  }

  if (cv.contact.linkedin && !isValidUrl(cv.contact.linkedin)) {
    addError("contact.linkedin", "Enter a complete LinkedIn web address.");
  }

  if (!cv.headline) {
    addWarning(
      "headline",
      "A focused professional headline helps recruiters understand your target role.",
    );
  }

  if (!cv.summary) {
    addWarning(
      "summary",
      "Add a short professional summary tailored to the role.",
    );
  } else if (cv.summary.length < 80) {
    addWarning(
      "summary",
      "Consider adding more evidence of your experience and value.",
    );
  }

  ["experience", "education", "projects"].forEach((section) => {
    cv[section].forEach((item, index) => {
      const prefix = `${section}.${index}`;
      const start = dateNumber(item.startDate);
      const end = dateNumber(item.endDate);

      if (start !== null && end !== null && end < start) {
        addError(
          `${prefix}.endDate`,
          "The end date must not be earlier than the start date.",
        );
      }

      if (section === "experience") {
        if (!item.role) addError(`${prefix}.role`, "Enter the role title.");
        if (!item.company) addError(`${prefix}.company`, "Enter the employer or organisation.");
        if (!item.summary && item.highlights.length === 0) {
          addWarning(
            `${prefix}.highlights`,
            "Add at least one achievement or responsibility.",
          );
        }
      }

      if (section === "education") {
        if (!item.qualification) {
          addError(`${prefix}.qualification`, "Enter the qualification.");
        }
        if (!item.institution) {
          addError(`${prefix}.institution`, "Enter the institution.");
        }
      }

      if (section === "projects") {
        if (!item.name) addError(`${prefix}.name`, "Enter the project name.");
        if (item.url && !isValidUrl(item.url)) {
          addError(`${prefix}.url`, "Enter a complete project web address.");
        }
      }
    });
  });

  cv.skills.forEach((item, index) => {
    if (!item.name && item.items.length > 0) {
      addWarning(
        `skills.${index}.name`,
        "Give this skill group a clear label.",
      );
    }
  });

  cv.certifications.forEach((item, index) => {
    if (!item.name) {
      addError(
        `certifications.${index}.name`,
        "Enter the certification name.",
      );
    }
    if (item.url && !isValidUrl(item.url)) {
      addError(
        `certifications.${index}.url`,
        "Enter a complete credential web address.",
      );
    }
  });

  cv.languages.forEach((item, index) => {
    if (!item.name) {
      addError(`languages.${index}.name`, "Enter the language.");
    }
  });

  cv.links.forEach((item, index) => {
    if (!item.label) {
      addError(`links.${index}.label`, "Enter a descriptive link label.");
    }
    if (!isValidUrl(item.url)) {
      addError(
        `links.${index}.url`,
        "Enter a complete web address beginning with http:// or https://.",
      );
    }
  });

  if (
    options.requireContact === true &&
    !cv.contact.email &&
    !cv.contact.phone
  ) {
    addError(
      "contact",
      "Add an email address or phone number so recruiters can contact you.",
    );
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    fieldErrors,
    cv,
  };
}

export const validateLocalCV = validateCV;

export function serializeCV(cv) {
  try {
    const serialized = JSON.stringify({
      version: 1,
      savedAt: new Date().toISOString(),
      cv: normalizeCV(cv),
    });

    if (byteLength(serialized) > MAX_LOCAL_CV_BYTES) {
      return null;
    }

    return serialized;
  } catch {
    return null;
  }
}

export function deserializeCV(serialized, fallback = EMPTY_CV) {
  if (typeof serialized !== "string" || !serialized.trim()) {
    return normalizeCV(fallback);
  }

  if (byteLength(serialized) > MAX_LOCAL_CV_BYTES) {
    return normalizeCV(fallback);
  }

  try {
    const parsed = JSON.parse(serialized);
    const candidate =
      isPlainObject(parsed) && isPlainObject(parsed.cv) ? parsed.cv : parsed;

    return isPlainObject(candidate)
      ? normalizeCV(candidate)
      : normalizeCV(fallback);
  } catch {
    return normalizeCV(fallback);
  }
}

export function saveCVToLocalStorage(
  cv,
  key = CV_LOCAL_STORAGE_KEY,
  storage,
) {
  const target = storage || getLocalStorage();
  if (!target) {
    return { ok: false, error: "Local storage is unavailable." };
  }

  const serialized = serializeCV(cv);
  if (!serialized) {
    return { ok: false, error: "The draft is too large to save locally." };
  }

  try {
    target.setItem(key, serialized);
    return { ok: true, savedAt: new Date().toISOString() };
  } catch {
    return {
      ok: false,
      error: "The draft could not be saved in this browser.",
    };
  }
}

export function loadCVFromLocalStorage(
  key = CV_LOCAL_STORAGE_KEY,
  storage,
) {
  const target = storage || getLocalStorage();
  if (!target) {
    return {
      ok: false,
      cv: createEmptyCV(),
      error: "Local storage is unavailable.",
    };
  }

  try {
    const value = target.getItem(key);
    if (!value) {
      return { ok: true, found: false, cv: createEmptyCV() };
    }

    return {
      ok: true,
      found: true,
      cv: deserializeCV(value),
    };
  } catch {
    return {
      ok: false,
      cv: createEmptyCV(),
      error: "The locally saved draft could not be read.",
    };
  }
}

export function removeCVFromLocalStorage(
  key = CV_LOCAL_STORAGE_KEY,
  storage,
) {
  const target = storage || getLocalStorage();
  if (!target) return false;

  try {
    target.removeItem(key);
    return true;
  } catch {
    return false;
  }
}

function getLocalStorage() {
  if (typeof window === "undefined") return null;

  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function byteLength(value) {
  if (
    typeof TextEncoder !== "undefined" &&
    typeof TextEncoder.prototype.encode === "function"
  ) {
    return new TextEncoder().encode(value).length;
  }

  return encodeURIComponent(value).replace(/%[0-9A-F]{2}|./gi, "x").length;
}

export function formatCVDate(value, options = {}) {
  const text = cleanSingleLine(value, 30);
  if (!text) return options.fallback || "";

  if (options.current === true) {
    return options.currentLabel || "Present";
  }

  const monthMatch = /^(\d{4})-(\d{2})(?:-\d{2})?$/.exec(text);
  if (monthMatch) {
    const year = Number(monthMatch[1]);
    const month = Number(monthMatch[2]);

    if (month >= 1 && month <= 12) {
      try {
        return new Intl.DateTimeFormat(options.locale || "en-GB", {
          month: options.short ? "short" : "long",
          year: "numeric",
          timeZone: "UTC",
        }).format(new Date(Date.UTC(year, month - 1, 1)));
      } catch {
        return `${monthMatch[2]}/${monthMatch[1]}`;
      }
    }
  }

  if (/^\d{4}$/.test(text)) return text;

  const parsed = new Date(text);
  if (!Number.isNaN(parsed.getTime())) {
    try {
      return new Intl.DateTimeFormat(options.locale || "en-GB", {
        month: options.short ? "short" : "long",
        year: "numeric",
      }).format(parsed);
    } catch {
      return text;
    }
  }

  return text;
}

export function formatDateRange(
  startDate,
  endDate,
  current = false,
  options = {},
) {
  const start = formatCVDate(startDate, options);
  const end = current
    ? options.currentLabel || "Present"
    : formatCVDate(endDate, options);

  if (start && end) return `${start} – ${end}`;
  if (start) return start;
  if (end) return end;
  return "";
}

export function formatSavedDate(value, locale = "en-GB") {
  if (!value) return "";

  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "";

  try {
    return new Intl.DateTimeFormat(locale, {
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }).format(date);
  } catch {
    return date.toISOString();
  }
}

export function hasCVContent(input) {
  const cv = normalizeCV(input);

  return Boolean(
    Object.values(cv.contact).some(Boolean) ||
      cv.headline ||
      cv.summary ||
      SECTION_KEYS.some((section) => cv[section].length > 0),
  );
}

export function getSectionMetadata(key) {
  return SECTION_METADATA.find((section) => section.key === key) || null;
}

export function cloneCV(cv) {
  return normalizeCV(cv);
}