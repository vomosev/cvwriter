import { Card, EmptyState } from "../ui/Primitives";
import * as cvModel from "../../src/lib/cvModel";

const DEFAULT_SECTION_LABELS = {
  summary: "Professional summary",
  experience: "Experience",
  education: "Education",
  projects: "Projects",
  skills: "Skills",
  certifications: "Certifications",
  languages: "Languages",
  links: "Professional links",
};

const EMPTY_GUIDANCE = {
  summary:
    "Add a focused summary describing your experience, strengths, and target role.",
  experience:
    "Add recent roles, responsibilities, and measurable achievements.",
  education:
    "Add relevant qualifications, institutions, and completion dates.",
  projects:
    "Add selected projects that demonstrate relevant skills and outcomes.",
  skills:
    "Add role-specific tools, technical abilities, and professional strengths.",
  certifications:
    "Add current licences, certifications, or relevant professional training.",
  languages:
    "Add languages that may be useful to employers and your proficiency level.",
  links:
    "Add relevant portfolio, professional profile, or publication links.",
};

function hasText(value) {
  return typeof value === "string" && value.trim().length > 0;
}

function cleanText(value) {
  if (value === null || value === undefined) {
    return "";
  }

  return String(value).trim();
}

function asArray(value) {
  if (Array.isArray(value)) {
    return value;
  }

  if (hasText(value)) {
    return value
      .split(/\r?\n|,/)
      .map((item) => item.trim())
      .filter(Boolean);
  }

  return [];
}

function firstText(...values) {
  return values.find(hasText)?.trim() || "";
}

function getContact(cv) {
  return cv.contact || cv.contactDetails || cv.personalDetails || cv.profile || {};
}

function getSectionLabel(sectionKey) {
  const metadata =
    cvModel.SECTION_METADATA ||
    cvModel.sectionMetadata ||
    cvModel.CV_SECTION_METADATA ||
    {};

  if (Array.isArray(metadata)) {
    const section = metadata.find(
      (item) =>
        item?.id === sectionKey ||
        item?.key === sectionKey ||
        item?.name === sectionKey,
    );

    return section?.label || section?.title || DEFAULT_SECTION_LABELS[sectionKey];
  }

  const section = metadata[sectionKey];

  if (typeof section === "string") {
    return section;
  }

  return (
    section?.label ||
    section?.title ||
    DEFAULT_SECTION_LABELS[sectionKey] ||
    sectionKey
  );
}

function formatMonth(value) {
  if (!hasText(value)) {
    return "";
  }

  const rawValue = value.trim();
  const match = rawValue.match(/^(\d{4})-(\d{1,2})(?:-\d{1,2})?$/);

  if (!match) {
    return rawValue;
  }

  const year = Number(match[1]);
  const month = Number(match[2]);

  if (month < 1 || month > 12) {
    return rawValue;
  }

  return new Intl.DateTimeFormat("en", {
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(year, month - 1, 1)));
}

function formatDateRange(item) {
  const start = firstText(item.startDate, item.start, item.dateFrom);
  const end = firstText(item.endDate, item.end, item.dateTo);
  const current =
    item.current === true ||
    item.isCurrent === true ||
    item.present === true ||
    cleanText(end).toLowerCase() === "present";

  const modelFormatter =
    cvModel.formatDateRange || cvModel.formatCvDateRange || null;

  if (typeof modelFormatter === "function") {
    try {
      const formatted = modelFormatter(start, current ? "" : end, current);
      if (hasText(formatted)) {
        return formatted;
      }
    } catch {
      // Fall back to the predictable local formatter.
    }
  }

  const formattedStart = formatMonth(start);
  const formattedEnd = current ? "Present" : formatMonth(end);

  if (formattedStart && formattedEnd) {
    return `${formattedStart} – ${formattedEnd}`;
  }

  return formattedStart || formattedEnd;
}

function normalizeUrl(value) {
  if (!hasText(value)) {
    return "";
  }

  const url = value.trim();

  if (/^https?:\/\//i.test(url)) {
    return url;
  }

  if (/^(mailto:|tel:)/i.test(url)) {
    return url;
  }

  return `https://${url}`;
}

function displayUrl(value) {
  return cleanText(value).replace(/^https?:\/\//i, "").replace(/\/$/, "");
}

function getHighlights(item) {
  const source =
    item.highlights ||
    item.achievements ||
    item.bullets ||
    item.responsibilities ||
    [];

  const highlights = asArray(source)
    .map((entry) =>
      typeof entry === "string"
        ? entry.trim()
        : firstText(entry?.text, entry?.description, entry?.value),
    )
    .filter(Boolean);

  if (highlights.length > 0) {
    return highlights;
  }

  const description = firstText(item.description, item.details);

  return description
    ? description
        .split(/\r?\n/)
        .map((line) => line.replace(/^[•*-]\s*/, "").trim())
        .filter(Boolean)
    : [];
}

function PreviewSection({ sectionKey, children, isEmpty }) {
  return (
    <section
      className="cv-preview-section"
      aria-labelledby={`cv-preview-${sectionKey}`}
    >
      <h2 id={`cv-preview-${sectionKey}`}>
        {getSectionLabel(sectionKey)}
      </h2>
      {isEmpty ? (
        <p className="cv-preview-empty">{EMPTY_GUIDANCE[sectionKey]}</p>
      ) : (
        children
      )}
    </section>
  );
}

function ContactDetails({ contact }) {
  const email = firstText(contact.email, contact.emailAddress);
  const phone = firstText(contact.phone, contact.phoneNumber);
  const location = firstText(
    contact.location,
    contact.city,
    contact.address,
    contact.country,
  );
  const linkedIn = firstText(contact.linkedin, contact.linkedIn);
  const website = firstText(
    contact.website,
    contact.portfolio,
    contact.personalWebsite,
  );

  const details = [
    location && { label: location },
    email && { label: email, href: `mailto:${email}` },
    phone && { label: phone, href: `tel:${phone.replace(/\s+/g, "")}` },
    linkedIn && {
      label: displayUrl(linkedIn),
      href: normalizeUrl(linkedIn),
    },
    website && {
      label: displayUrl(website),
      href: normalizeUrl(website),
    },
  ].filter(Boolean);

  if (details.length === 0) {
    return (
      <p className="cv-preview-empty">
        Add an email address, phone number, and location so recruiters can
        contact you.
      </p>
    );
  }

  return (
    <address className="cv-preview-contact">
      <ul>
        {details.map((detail, index) => (
          <li className="user-content" key={`${detail.label}-${index}`}>
            {detail.href ? (
              <a
                href={detail.href}
                target={
                  detail.href.startsWith("http") ? "_blank" : undefined
                }
                rel={
                  detail.href.startsWith("http")
                    ? "noreferrer noopener"
                    : undefined
                }
              >
                {detail.label}
              </a>
            ) : (
              detail.label
            )}
          </li>
        ))}
      </ul>
    </address>
  );
}

function ExperienceSection({ items }) {
  return (
    <PreviewSection sectionKey="experience" isEmpty={items.length === 0}>
      <div className="cv-preview-entries">
        {items.map((item, index) => {
          const role = firstText(
            item.role,
            item.jobTitle,
            item.title,
            "Role title",
          );
          const company = firstText(
            item.company,
            item.employer,
            item.organisation,
            item.organization,
          );
          const location = firstText(item.location, item.city);
          const dates = formatDateRange(item);
          const highlights = getHighlights(item);

          return (
            <article
              className="cv-preview-entry"
              key={item.id || `${role}-${company}-${index}`}
            >
              <div className="cv-preview-entry-heading">
                <div className="user-content">
                  <h3>{role}</h3>
                  {(company || location) && (
                    <p className="cv-preview-entry-subtitle">
                      {[company, location].filter(Boolean).join(", ")}
                    </p>
                  )}
                </div>
                {dates && <p className="cv-preview-date">{dates}</p>}
              </div>
              {highlights.length > 0 ? (
                <ul className="cv-preview-highlights user-content">
                  {highlights.map((highlight, highlightIndex) => (
                    <li key={`${highlight}-${highlightIndex}`}>{highlight}</li>
                  ))}
                </ul>
              ) : (
                <p className="cv-preview-empty">
                  Add achievements and describe the impact of your work.
                </p>
              )}
            </article>
          );
        })}
      </div>
    </PreviewSection>
  );
}

function EducationSection({ items }) {
  return (
    <PreviewSection sectionKey="education" isEmpty={items.length === 0}>
      <div className="cv-preview-entries">
        {items.map((item, index) => {
          const qualification = firstText(
            item.qualification,
            item.degree,
            item.course,
            item.title,
            "Qualification",
          );
          const institution = firstText(
            item.institution,
            item.school,
            item.university,
          );
          const location = firstText(item.location, item.city);
          const dates = formatDateRange(item);
          const details = firstText(
            item.details,
            item.description,
            item.grade,
            item.result,
          );

          return (
            <article
              className="cv-preview-entry"
              key={item.id || `${qualification}-${institution}-${index}`}
            >
              <div className="cv-preview-entry-heading">
                <div className="user-content">
                  <h3>{qualification}</h3>
                  {(institution || location) && (
                    <p className="cv-preview-entry-subtitle">
                      {[institution, location].filter(Boolean).join(", ")}
                    </p>
                  )}
                </div>
                {dates && <p className="cv-preview-date">{dates}</p>}
              </div>
              {details && <p className="user-content">{details}</p>}
            </article>
          );
        })}
      </div>
    </PreviewSection>
  );
}

function ProjectsSection({ items }) {
  return (
    <PreviewSection sectionKey="projects" isEmpty={items.length === 0}>
      <div className="cv-preview-entries">
        {items.map((item, index) => {
          const name = firstText(item.name, item.title, "Project");
          const description = firstText(item.description, item.details);
          const url = firstText(item.url, item.link);
          const highlights = getHighlights(item);

          return (
            <article
              className="cv-preview-entry"
              key={item.id || `${name}-${index}`}
            >
              <div className="cv-preview-entry-heading">
                <div className="user-content">
                  <h3>{name}</h3>
                  {url && (
                    <p className="cv-preview-entry-subtitle">
                      <a
                        href={normalizeUrl(url)}
                        target="_blank"
                        rel="noreferrer noopener"
                      >
                        {displayUrl(url)}
                      </a>
                    </p>
                  )}
                </div>
                {formatDateRange(item) && (
                  <p className="cv-preview-date">{formatDateRange(item)}</p>
                )}
              </div>
              {description && <p className="user-content">{description}</p>}
              {highlights.length > 0 && (
                <ul className="cv-preview-highlights user-content">
                  {highlights.map((highlight, highlightIndex) => (
                    <li key={`${highlight}-${highlightIndex}`}>{highlight}</li>
                  ))}
                </ul>
              )}
            </article>
          );
        })}
      </div>
    </PreviewSection>
  );
}

function SkillsSection({ skills }) {
  const groups = asArray(skills)
    .map((skill, index) => {
      if (typeof skill === "string") {
        return { id: `${skill}-${index}`, name: "", items: [skill] };
      }

      const name = firstText(skill?.name, skill?.category, skill?.title);
      const items = asArray(
        skill?.items || skill?.skills || skill?.values || skill?.value,
      )
        .map((item) =>
          typeof item === "string"
            ? item.trim()
            : firstText(item?.name, item?.label, item?.value),
        )
        .filter(Boolean);

      return {
        id: skill?.id || `${name}-${index}`,
        name,
        items,
      };
    })
    .filter((group) => group.name || group.items.length > 0);

  return (
    <PreviewSection sectionKey="skills" isEmpty={groups.length === 0}>
      <div className="cv-preview-skill-groups">
        {groups.map((group) => (
          <div className="cv-preview-skill-group user-content" key={group.id}>
            {group.name && <h3>{group.name}</h3>}
            {group.items.length > 0 && <p>{group.items.join(", ")}</p>}
          </div>
        ))}
      </div>
    </PreviewSection>
  );
}

function CertificationsSection({ items }) {
  return (
    <PreviewSection sectionKey="certifications" isEmpty={items.length === 0}>
      <ul className="cv-preview-simple-list">
        {items.map((item, index) => {
          const certification =
            typeof item === "string"
              ? item
              : firstText(item.name, item.title, "Certification");
          const issuer =
            typeof item === "string"
              ? ""
              : firstText(item.issuer, item.organisation, item.organization);
          const date =
            typeof item === "string"
              ? ""
              : formatMonth(firstText(item.date, item.awardedDate, item.year));

          return (
            <li
              className="user-content"
              key={item.id || `${certification}-${index}`}
            >
              <strong>{certification}</strong>
              {[issuer, date].filter(Boolean).length > 0 && (
                <span> — {[issuer, date].filter(Boolean).join(", ")}</span>
              )}
            </li>
          );
        })}
      </ul>
    </PreviewSection>
  );
}

function LanguagesSection({ items }) {
  return (
    <PreviewSection sectionKey="languages" isEmpty={items.length === 0}>
      <ul className="cv-preview-inline-list">
        {items.map((item, index) => {
          const language =
            typeof item === "string"
              ? item
              : firstText(item.name, item.language, "Language");
          const proficiency =
            typeof item === "string"
              ? ""
              : firstText(item.proficiency, item.level);

          return (
            <li
              className="user-content"
              key={item.id || `${language}-${index}`}
            >
              <strong>{language}</strong>
              {proficiency && <span> — {proficiency}</span>}
            </li>
          );
        })}
      </ul>
    </PreviewSection>
  );
}

function LinksSection({ items }) {
  return (
    <PreviewSection sectionKey="links" isEmpty={items.length === 0}>
      <ul className="cv-preview-simple-list">
        {items.map((item, index) => {
          const url =
            typeof item === "string"
              ? item
              : firstText(item.url, item.href, item.link);
          const label =
            typeof item === "string"
              ? displayUrl(item)
              : firstText(item.label, item.name, item.title, displayUrl(url));

          if (!url) {
            return null;
          }

          return (
            <li className="user-content" key={item.id || `${url}-${index}`}>
              <a
                href={normalizeUrl(url)}
                target="_blank"
                rel="noreferrer noopener"
              >
                {label}
              </a>
            </li>
          );
        })}
      </ul>
    </PreviewSection>
  );
}

export default function CVPreview({ cv, className = "" }) {
  if (!cv || typeof cv !== "object") {
    return (
      <Card className={`cv-preview-card ${className}`.trim()}>
        <EmptyState
          title="Your CV preview will appear here"
          description="Add your details manually or import an existing document to build an ATS-friendly preview."
        />
      </Card>
    );
  }

  const contact = getContact(cv);
  const fullName = firstText(
    contact.fullName,
    contact.name,
    cv.fullName,
    cv.name,
  );
  const headline = firstText(
    cv.headline,
    cv.targetRole,
    contact.headline,
    contact.jobTitle,
  );
  const summary = firstText(
    cv.summary,
    cv.professionalSummary,
    cv.profileSummary,
  );
  const experience = asArray(
    cv.experience || cv.employment || cv.workExperience,
  );
  const education = asArray(cv.education);
  const projects = asArray(cv.projects);
  const skills = cv.skills || [];
  const certifications = asArray(
    cv.certifications || cv.certificates || cv.licenses,
  );
  const languages = asArray(cv.languages);
  const links = asArray(cv.links || cv.professionalLinks);

  return (
    <Card className={`cv-preview-card ${className}`.trim()}>
      <article className="cv-preview" aria-label="CV preview">
        <header className="cv-preview-header">
          <div className="user-content">
            <h1>{fullName || "Your name"}</h1>
            {headline ? (
              <p className="cv-preview-headline">{headline}</p>
            ) : (
              <p className="cv-preview-empty">
                Add a clear target role or professional headline.
              </p>
            )}
          </div>
          <ContactDetails contact={contact} />
        </header>

        <PreviewSection sectionKey="summary" isEmpty={!summary}>
          <p className="cv-preview-summary user-content">{summary}</p>
        </PreviewSection>

        <ExperienceSection items={experience} />
        <EducationSection items={education} />
        <SkillsSection skills={skills} />
        <ProjectsSection items={projects} />
        <CertificationsSection items={certifications} />
        <LanguagesSection items={languages} />
        <LinksSection items={links} />
      </article>
    </Card>
  );
}