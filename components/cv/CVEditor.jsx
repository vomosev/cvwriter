'use client';

import { useId, useMemo, useRef } from 'react';
import {
  Alert,
  Button,
  Card,
  Field,
  Input
} from '../ui/Primitives';
import { CloseIcon, EditIcon } from '../ui/Icons';
import HelpTip from '../help/HelpTip';
import * as cvModel from '../../src/lib/cvModel';

const EMPTY_ARRAY = [];

const SECTION_DEFAULTS = {
  experience: {
    role: '',
    company: '',
    location: '',
    startDate: '',
    endDate: '',
    current: false,
    description: '',
    highlights: []
  },
  education: {
    qualification: '',
    institution: '',
    location: '',
    startDate: '',
    endDate: '',
    details: ''
  },
  projects: {
    name: '',
    role: '',
    url: '',
    startDate: '',
    endDate: '',
    description: '',
    highlights: []
  },
  skills: '',
  certifications: {
    name: '',
    issuer: '',
    date: '',
    url: ''
  },
  languages: {
    name: '',
    proficiency: ''
  },
  links: {
    label: '',
    url: ''
  }
};

const SECTION_COPY = {
  experience: {
    title: 'Experience',
    hint: 'Lead with recent, relevant roles. Describe outcomes, scope and evidence rather than listing routine duties.',
    addLabel: 'Add experience'
  },
  education: {
    title: 'Education',
    hint: 'Include qualifications that support your target role. You can omit older school results when later qualifications are stronger.',
    addLabel: 'Add education'
  },
  projects: {
    title: 'Projects',
    hint: 'Use projects to demonstrate practical results, especially when changing careers or building early experience.',
    addLabel: 'Add project'
  },
  skills: {
    title: 'Skills',
    hint: 'Use recognisable skill names that match the role. Avoid ratings, progress bars and vague claims such as “hard-working”.',
    addLabel: 'Add skill'
  },
  certifications: {
    title: 'Certifications',
    hint: 'Include current, relevant professional certifications and the awarding organisation.',
    addLabel: 'Add certification'
  },
  languages: {
    title: 'Languages',
    hint: 'Use a clear proficiency description such as Native, Fluent, Professional working or Conversational.',
    addLabel: 'Add language'
  },
  links: {
    title: 'Professional links',
    hint: 'Add relevant profiles or portfolios. Check that every link is public and presents you professionally.',
    addLabel: 'Add link'
  }
};

function createStableId(section) {
  if (
    typeof globalThis !== 'undefined' &&
    globalThis.crypto &&
    typeof globalThis.crypto.randomUUID === 'function'
  ) {
    return `${section}-${globalThis.crypto.randomUUID()}`;
  }

  return `${section}-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function cloneDefault(section) {
  const template = SECTION_DEFAULTS[section];

  if (typeof template === 'string') {
    return template;
  }

  return {
    ...template,
    id: createStableId(section),
    ...(Array.isArray(template.highlights) ? { highlights: [] } : {})
  };
}

function normaliseTextList(value) {
  if (Array.isArray(value)) {
    return value.filter((item) => typeof item === 'string');
  }

  if (typeof value !== 'string') {
    return [];
  }

  return value
    .split(/\r?\n/)
    .map((item) => item.replace(/^[•*-]\s*/, '').trim())
    .filter(Boolean);
}

function textListValue(value) {
  return Array.isArray(value) ? value.join('\n') : value || '';
}

function isEmptyError(value) {
  return value === undefined || value === null || value === '' || value === false;
}

function errorMessage(value) {
  if (isEmptyError(value)) {
    return undefined;
  }

  if (Array.isArray(value)) {
    return value.filter(Boolean).join(' ');
  }

  if (typeof value === 'object') {
    if (typeof value.message === 'string') {
      return value.message;
    }
    return undefined;
  }

  return String(value);
}

function getNestedValue(object, path) {
  return path.split('.').reduce((current, part) => {
    if (current === null || current === undefined) {
      return undefined;
    }
    return current[part];
  }, object);
}

function sectionMetadata(section) {
  const metadata =
    cvModel.SECTION_METADATA ||
    cvModel.sectionMetadata ||
    cvModel.CV_SECTION_METADATA ||
    {};

  if (Array.isArray(metadata)) {
    return metadata.find((item) => item && item.id === section) || {};
  }

  return metadata[section] || {};
}

function SectionHeading({ section, title, hint }) {
  const metadata = sectionMetadata(section);
  const resolvedTitle = metadata.title || metadata.label || title;
  const resolvedHint = metadata.hint || metadata.description || hint;

  return (
    <div className="section-heading">
      <div className="section-heading__title">
        <h2>{resolvedTitle}</h2>
        <HelpTip label={`Help with ${resolvedTitle}`} content={resolvedHint} />
      </div>
      <p className="section-heading__description">{resolvedHint}</p>
    </div>
  );
}

function EntryHeader({ title, removeLabel, onRemove, disabled }) {
  return (
    <div className="editor-entry__header">
      <h3>{title}</h3>
      <Button
        type="button"
        variant="ghost"
        size="small"
        onClick={onRemove}
        disabled={disabled}
        aria-label={removeLabel}
      >
        <CloseIcon />
        <span>Remove</span>
      </Button>
    </div>
  );
}

function AddButton({ children, onClick, disabled }) {
  return (
    <Button
      type="button"
      variant="secondary"
      onClick={onClick}
      disabled={disabled}
    >
      <EditIcon />
      <span>{children}</span>
    </Button>
  );
}

export default function CVEditor({
  cv,
  value,
  onChange,
  onUpdate,
  errors = {},
  disabled = false
}) {
  const generatedId = useId().replace(/:/g, '');
  const data = value || cv || {};
  const emit = onChange || onUpdate;
  const contactKey = data.contact
    ? 'contact'
    : data.contactDetails
      ? 'contactDetails'
      : data.personalDetails
        ? 'personalDetails'
        : 'contact';
  const contact = data[contactKey] || {};
  const idsRef = useRef({});

  const arrays = useMemo(
    () => ({
      experience: Array.isArray(data.experience) ? data.experience : EMPTY_ARRAY,
      education: Array.isArray(data.education) ? data.education : EMPTY_ARRAY,
      projects: Array.isArray(data.projects) ? data.projects : EMPTY_ARRAY,
      skills: Array.isArray(data.skills) ? data.skills : EMPTY_ARRAY,
      certifications: Array.isArray(data.certifications)
        ? data.certifications
        : EMPTY_ARRAY,
      languages: Array.isArray(data.languages) ? data.languages : EMPTY_ARRAY,
      links: Array.isArray(data.links) ? data.links : EMPTY_ARRAY
    }),
    [
      data.experience,
      data.education,
      data.projects,
      data.skills,
      data.certifications,
      data.languages,
      data.links
    ]
  );

  function idsFor(section) {
    const items = arrays[section] || EMPTY_ARRAY;
    const current = idsRef.current[section] || [];

    while (current.length < items.length) {
      const item = items[current.length];
      current.push(
        item && typeof item === 'object' && item.id
          ? item.id
          : createStableId(section)
      );
    }

    if (current.length > items.length) {
      current.length = items.length;
    }

    idsRef.current[section] = current;
    return current;
  }

  function updateDocument(nextData) {
    if (typeof emit === 'function') {
      emit(nextData);
    }
  }

  function setTopLevel(field, nextValue) {
    updateDocument({
      ...data,
      [field]: nextValue
    });
  }

  function setContact(field, nextValue) {
    updateDocument({
      ...data,
      [contactKey]: {
        ...contact,
        [field]: nextValue
      }
    });
  }

  function setArray(section, nextItems) {
    updateDocument({
      ...data,
      [section]: nextItems
    });
  }

  function updateArrayItem(section, index, field, nextValue) {
    const nextItems = [...arrays[section]];
    const existing = nextItems[index];

    if (typeof existing === 'string') {
      nextItems[index] = nextValue;
    } else {
      nextItems[index] = {
        ...(existing || {}),
        [field]: nextValue
      };
    }

    setArray(section, nextItems);
  }

  function addArrayItem(section) {
    const nextItem = cloneDefault(section);
    const currentIds = idsFor(section);
    currentIds.push(
      nextItem && typeof nextItem === 'object' && nextItem.id
        ? nextItem.id
        : createStableId(section)
    );
    idsRef.current[section] = currentIds;
    setArray(section, [...arrays[section], nextItem]);
  }

  function removeArrayItem(section, index) {
    const currentIds = idsFor(section);
    currentIds.splice(index, 1);
    idsRef.current[section] = currentIds;
    setArray(
      section,
      arrays[section].filter((_, itemIndex) => itemIndex !== index)
    );
  }

  function fieldError(path, fallbackPath) {
    const direct = errorMessage(errors[path]);
    if (direct) {
      return direct;
    }

    const nested = errorMessage(getNestedValue(errors, path));
    if (nested) {
      return nested;
    }

    if (fallbackPath) {
      return (
        errorMessage(errors[fallbackPath]) ||
        errorMessage(getNestedValue(errors, fallbackPath))
      );
    }

    return undefined;
  }

  const summaryError =
    fieldError('summary') ||
    ((data.summary || '').length > 1200
      ? 'Keep the professional summary under 1,200 characters.'
      : undefined);

  const headlineError =
    fieldError('headline') ||
    ((data.headline || '').length > 160
      ? 'Keep the headline under 160 characters.'
      : undefined);

  const topLevelError =
    errorMessage(errors.form) ||
    errorMessage(errors.document) ||
    errorMessage(errors.general);

  return (
    <div className="cv-editor" aria-label="CV editor">
      {topLevelError ? (
        <Alert variant="danger" role="alert">
          {topLevelError}
        </Alert>
      ) : null}

      <Card className="editor-section">
        <SectionHeading
          section="contact"
          title="Contact details"
          hint="Use the details recruiters should use to contact you. A town or region is usually enough; a full street address is not required."
        />

        <div className="form-grid">
          <Field
            label="Full name"
            htmlFor={`${generatedId}-full-name`}
            error={fieldError(`${contactKey}.fullName`, 'contact.fullName')}
            required
          >
            <Input
              id={`${generatedId}-full-name`}
              name="fullName"
              autoComplete="name"
              value={contact.fullName || contact.name || ''}
              onChange={(event) => setContact('fullName', event.target.value)}
              disabled={disabled}
              required
            />
          </Field>

          <Field
            label="Email address"
            htmlFor={`${generatedId}-email`}
            hint="Use an address you check regularly."
            error={fieldError(`${contactKey}.email`, 'contact.email')}
            required
          >
            <Input
              id={`${generatedId}-email`}
              name="email"
              type="email"
              inputMode="email"
              autoComplete="email"
              value={contact.email || ''}
              onChange={(event) => setContact('email', event.target.value)}
              disabled={disabled}
              required
            />
          </Field>

          <Field
            label="Phone number"
            htmlFor={`${generatedId}-phone`}
            error={fieldError(`${contactKey}.phone`, 'contact.phone')}
          >
            <Input
              id={`${generatedId}-phone`}
              name="phone"
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              value={contact.phone || ''}
              onChange={(event) => setContact('phone', event.target.value)}
              disabled={disabled}
            />
          </Field>

          <Field
            label="Location"
            htmlFor={`${generatedId}-location`}
            hint="For example, Bristol, UK."
            error={fieldError(`${contactKey}.location`, 'contact.location')}
          >
            <Input
              id={`${generatedId}-location`}
              name="location"
              autoComplete="address-level2"
              value={contact.location || ''}
              onChange={(event) => setContact('location', event.target.value)}
              disabled={disabled}
            />
          </Field>
        </div>
      </Card>

      <Card className="editor-section">
        <SectionHeading
          section="profile"
          title="Professional profile"
          hint="Make your target clear, then summarise the experience, strengths and evidence that make you a strong candidate."
        />

        <div className="form-stack">
          <Field
            label="Professional headline"
            htmlFor={`${generatedId}-headline`}
            hint="For example: Product designer specialising in accessible financial services."
            error={headlineError}
          >
            <Input
              id={`${generatedId}-headline`}
              name="headline"
              value={data.headline || ''}
              onChange={(event) => setTopLevel('headline', event.target.value)}
              disabled={disabled}
              maxLength={160}
            />
          </Field>

          <Field
            label="Professional summary"
            htmlFor={`${generatedId}-summary`}
            hint="Aim for three to five concise lines. Focus on relevant experience, measurable value and your target."
            error={summaryError}
          >
            <Input
              as="textarea"
              id={`${generatedId}-summary`}
              name="summary"
              rows={6}
              value={data.summary || ''}
              onChange={(event) => setTopLevel('summary', event.target.value)}
              disabled={disabled}
              maxLength={1200}
            />
          </Field>
        </div>
      </Card>

      <Card className="editor-section">
        <SectionHeading
          section="experience"
          {...SECTION_COPY.experience}
        />

        <div className="editor-entry-list">
          {arrays.experience.length === 0 ? (
            <p className="editor-empty">
              No roles added yet. Add your most recent relevant role first.
            </p>
          ) : null}

          {arrays.experience.map((item, index) => {
            const entry = item || {};
            const prefix = `experience.${index}`;
            const inputPrefix = `${generatedId}-experience-${index}`;

            return (
              <div
                className="editor-entry"
                key={idsFor('experience')[index]}
              >
                <EntryHeader
                  title={entry.role || entry.company || `Role ${index + 1}`}
                  removeLabel={`Remove experience entry ${index + 1}`}
                  onRemove={() => removeArrayItem('experience', index)}
                  disabled={disabled}
                />

                <div className="form-grid">
                  <Field
                    label="Job title"
                    htmlFor={`${inputPrefix}-role`}
                    error={fieldError(`${prefix}.role`)}
                    required
                  >
                    <Input
                      id={`${inputPrefix}-role`}
                      value={entry.role || entry.title || ''}
                      onChange={(event) =>
                        updateArrayItem(
                          'experience',
                          index,
                          'role',
                          event.target.value
                        )
                      }
                      disabled={disabled}
                      required
                    />
                  </Field>

                  <Field
                    label="Employer"
                    htmlFor={`${inputPrefix}-company`}
                    error={fieldError(`${prefix}.company`)}
                    required
                  >
                    <Input
                      id={`${inputPrefix}-company`}
                      value={entry.company || entry.employer || ''}
                      onChange={(event) =>
                        updateArrayItem(
                          'experience',
                          index,
                          'company',
                          event.target.value
                        )
                      }
                      disabled={disabled}
                      required
                    />
                  </Field>

                  <Field
                    label="Location"
                    htmlFor={`${inputPrefix}-location`}
                    error={fieldError(`${prefix}.location`)}
                  >
                    <Input
                      id={`${inputPrefix}-location`}
                      value={entry.location || ''}
                      onChange={(event) =>
                        updateArrayItem(
                          'experience',
                          index,
                          'location',
                          event.target.value
                        )
                      }
                      disabled={disabled}
                    />
                  </Field>

                  <Field
                    label="Start date"
                    htmlFor={`${inputPrefix}-start`}
                    error={fieldError(`${prefix}.startDate`)}
                  >
                    <Input
                      id={`${inputPrefix}-start`}
                      type="month"
                      value={entry.startDate || ''}
                      onChange={(event) =>
                        updateArrayItem(
                          'experience',
                          index,
                          'startDate',
                          event.target.value
                        )
                      }
                      disabled={disabled}
                    />
                  </Field>

                  <Field
                    label="End date"
                    htmlFor={`${inputPrefix}-end`}
                    error={fieldError(`${prefix}.endDate`)}
                  >
                    <Input
                      id={`${inputPrefix}-end`}
                      type="month"
                      value={entry.current ? '' : entry.endDate || ''}
                      onChange={(event) =>
                        updateArrayItem(
                          'experience',
                          index,
                          'endDate',
                          event.target.value
                        )
                      }
                      disabled={disabled || Boolean(entry.current)}
                    />
                  </Field>

                  <Field
                    label="Current role"
                    htmlFor={`${inputPrefix}-current`}
                    hint="Select this if you still work here."
                  >
                    <Input
                      id={`${inputPrefix}-current`}
                      type="checkbox"
                      checked={Boolean(entry.current)}
                      onChange={(event) => {
                        const nextItems = [...arrays.experience];
                        nextItems[index] = {
                          ...entry,
                          current: event.target.checked,
                          endDate: event.target.checked
                            ? ''
                            : entry.endDate || ''
                        };
                        setArray('experience', nextItems);
                      }}
                      disabled={disabled}
                    />
                  </Field>
                </div>

                <div className="form-stack">
                  <Field
                    label="Role overview"
                    htmlFor={`${inputPrefix}-description`}
                    hint="Briefly explain your remit, team, customers or scale."
                    error={fieldError(`${prefix}.description`)}
                  >
                    <Input
                      as="textarea"
                      id={`${inputPrefix}-description`}
                      rows={4}
                      value={entry.description || ''}
                      onChange={(event) =>
                        updateArrayItem(
                          'experience',
                          index,
                          'description',
                          event.target.value
                        )
                      }
                      disabled={disabled}
                    />
                  </Field>

                  <Field
                    label="Achievements"
                    htmlFor={`${inputPrefix}-highlights`}
                    hint="Put one achievement per line. Start with a strong verb and include a result where possible."
                    error={fieldError(`${prefix}.highlights`)}
                  >
                    <Input
                      as="textarea"
                      id={`${inputPrefix}-highlights`}
                      rows={6}
                      value={textListValue(
                        entry.highlights || entry.achievements
                      )}
                      onChange={(event) =>
                        updateArrayItem(
                          'experience',
                          index,
                          'highlights',
                          normaliseTextList(event.target.value)
                        )
                      }
                      disabled={disabled}
                    />
                  </Field>
                </div>
              </div>
            );
          })}
        </div>

        <AddButton
          onClick={() => addArrayItem('experience')}
          disabled={disabled}
        >
          {SECTION_COPY.experience.addLabel}
        </AddButton>
      </Card>

      <Card className="editor-section">
        <SectionHeading
          section="education"
          {...SECTION_COPY.education}
        />

        <div className="editor-entry-list">
          {arrays.education.length === 0 ? (
            <p className="editor-empty">No education entries added yet.</p>
          ) : null}

          {arrays.education.map((item, index) => {
            const entry = item || {};
            const prefix = `education.${index}`;
            const inputPrefix = `${generatedId}-education-${index}`;

            return (
              <div className="editor-entry" key={idsFor('education')[index]}>
                <EntryHeader
                  title={
                    entry.qualification ||
                    entry.degree ||
                    entry.institution ||
                    `Education ${index + 1}`
                  }
                  removeLabel={`Remove education entry ${index + 1}`}
                  onRemove={() => removeArrayItem('education', index)}
                  disabled={disabled}
                />

                <div className="form-grid">
                  <Field
                    label="Qualification"
                    htmlFor={`${inputPrefix}-qualification`}
                    error={fieldError(`${prefix}.qualification`)}
                    required
                  >
                    <Input
                      id={`${inputPrefix}-qualification`}
                      value={entry.qualification || entry.degree || ''}
                      onChange={(event) =>
                        updateArrayItem(
                          'education',
                          index,
                          'qualification',
                          event.target.value
                        )
                      }
                      disabled={disabled}
                      required
                    />
                  </Field>

                  <Field
                    label="Institution"
                    htmlFor={`${inputPrefix}-institution`}
                    error={fieldError(`${prefix}.institution`)}
                    required
                  >
                    <Input
                      id={`${inputPrefix}-institution`}
                      value={entry.institution || entry.school || ''}
                      onChange={(event) =>
                        updateArrayItem(
                          'education',
                          index,
                          'institution',
                          event.target.value
                        )
                      }
                      disabled={disabled}
                      required
                    />
                  </Field>

                  <Field
                    label="Location"
                    htmlFor={`${inputPrefix}-location`}
                    error={fieldError(`${prefix}.location`)}
                  >
                    <Input
                      id={`${inputPrefix}-location`}
                      value={entry.location || ''}
                      onChange={(event) =>
                        updateArrayItem(
                          'education',
                          index,
                          'location',
                          event.target.value
                        )
                      }
                      disabled={disabled}
                    />
                  </Field>

                  <Field
                    label="Start date"
                    htmlFor={`${inputPrefix}-start`}
                    error={fieldError(`${prefix}.startDate`)}
                  >
                    <Input
                      id={`${inputPrefix}-start`}
                      type="month"
                      value={entry.startDate || ''}
                      onChange={(event) =>
                        updateArrayItem(
                          'education',
                          index,
                          'startDate',
                          event.target.value
                        )
                      }
                      disabled={disabled}
                    />
                  </Field>

                  <Field
                    label="End date"
                    htmlFor={`${inputPrefix}-end`}
                    error={fieldError(`${prefix}.endDate`)}
                  >
                    <Input
                      id={`${inputPrefix}-end`}
                      type="month"
                      value={entry.endDate || ''}
                      onChange={(event) =>
                        updateArrayItem(
                          'education',
                          index,
                          'endDate',
                          event.target.value
                        )
                      }
                      disabled={disabled}
                    />
                  </Field>
                </div>

                <Field
                  label="Relevant details"
                  htmlFor={`${inputPrefix}-details`}
                  hint="Add a classification, relevant modules, dissertation topic or notable academic result only when useful."
                  error={fieldError(`${prefix}.details`)}
                >
                  <Input
                    as="textarea"
                    id={`${inputPrefix}-details`}
                    rows={4}
                    value={entry.details || entry.description || ''}
                    onChange={(event) =>
                      updateArrayItem(
                        'education',
                        index,
                        'details',
                        event.target.value
                      )
                    }
                    disabled={disabled}
                  />
                </Field>
              </div>
            );
          })}
        </div>

        <AddButton
          onClick={() => addArrayItem('education')}
          disabled={disabled}
        >
          {SECTION_COPY.education.addLabel}
        </AddButton>
      </Card>

      <Card className="editor-section">
        <SectionHeading section="projects" {...SECTION_COPY.projects} />

        <div className="editor-entry-list">
          {arrays.projects.length === 0 ? (
            <p className="editor-empty">No projects added yet.</p>
          ) : null}

          {arrays.projects.map((item, index) => {
            const entry = item || {};
            const prefix = `projects.${index}`;
            const inputPrefix = `${generatedId}-project-${index}`;

            return (
              <div className="editor-entry" key={idsFor('projects')[index]}>
                <EntryHeader
                  title={entry.name || `Project ${index + 1}`}
                  removeLabel={`Remove project ${index + 1}`}
                  onRemove={() => removeArrayItem('projects', index)}
                  disabled={disabled}
                />

                <div className="form-grid">
                  <Field
                    label="Project name"
                    htmlFor={`${inputPrefix}-name`}
                    error={fieldError(`${prefix}.name`)}
                    required
                  >
                    <Input
                      id={`${inputPrefix}-name`}
                      value={entry.name || ''}
                      onChange={(event) =>
                        updateArrayItem(
                          'projects',
                          index,
                          'name',
                          event.target.value
                        )
                      }
                      disabled={disabled}
                      required
                    />
                  </Field>

                  <Field
                    label="Your role"
                    htmlFor={`${inputPrefix}-role`}
                    error={fieldError(`${prefix}.role`)}
                  >
                    <Input
                      id={`${inputPrefix}-role`}
                      value={entry.role || ''}
                      onChange={(event) =>
                        updateArrayItem(
                          'projects',
                          index,
                          'role',
                          event.target.value
                        )
                      }
                      disabled={disabled}
                    />
                  </Field>

                  <Field
                    label="Project link"
                    htmlFor={`${inputPrefix}-url`}
                    error={fieldError(`${prefix}.url`)}
                  >
                    <Input
                      id={`${inputPrefix}-url`}
                      type="url"
                      inputMode="url"
                      value={entry.url || ''}
                      onChange={(event) =>
                        updateArrayItem(
                          'projects',
                          index,
                          'url',
                          event.target.value
                        )
                      }
                      disabled={disabled}
                      placeholder="https://"
                    />
                  </Field>

                  <Field
                    label="Start date"
                    htmlFor={`${inputPrefix}-start`}
                    error={fieldError(`${prefix}.startDate`)}
                  >
                    <Input
                      id={`${inputPrefix}-start`}
                      type="month"
                      value={entry.startDate || ''}
                      onChange={(event) =>
                        updateArrayItem(
                          'projects',
                          index,
                          'startDate',
                          event.target.value
                        )
                      }
                      disabled={disabled}
                    />
                  </Field>

                  <Field
                    label="End date"
                    htmlFor={`${inputPrefix}-end`}
                    error={fieldError(`${prefix}.endDate`)}
                  >
                    <Input
                      id={`${inputPrefix}-end`}
                      type="month"
                      value={entry.endDate || ''}
                      onChange={(event) =>
                        updateArrayItem(
                          'projects',
                          index,
                          'endDate',
                          event.target.value
                        )
                      }
                      disabled={disabled}
                    />
                  </Field>
                </div>

                <div className="form-stack">
                  <Field
                    label="Project overview"
                    htmlFor={`${inputPrefix}-description`}
                    error={fieldError(`${prefix}.description`)}
                  >
                    <Input
                      as="textarea"
                      id={`${inputPrefix}-description`}
                      rows={4}
                      value={entry.description || ''}
                      onChange={(event) =>
                        updateArrayItem(
                          'projects',
                          index,
                          'description',
                          event.target.value
                        )
                      }
                      disabled={disabled}
                    />
                  </Field>

                  <Field
                    label="Outcomes"
                    htmlFor={`${inputPrefix}-highlights`}
                    hint="Put one measurable result, contribution or technology per line."
                    error={fieldError(`${prefix}.highlights`)}
                  >
                    <Input
                      as="textarea"
                      id={`${inputPrefix}-highlights`}
                      rows={5}
                      value={textListValue(entry.highlights)}
                      onChange={(event) =>
                        updateArrayItem(
                          'projects',
                          index,
                          'highlights',
                          normaliseTextList(event.target.value)
                        )
                      }
                      disabled={disabled}
                    />
                  </Field>
                </div>
              </div>
            );
          })}
        </div>

        <AddButton
          onClick={() => addArrayItem('projects')}
          disabled={disabled}
        >
          {SECTION_COPY.projects.addLabel}
        </AddButton>
      </Card>

      <Card className="editor-section">
        <SectionHeading section="skills" {...SECTION_COPY.skills} />

        <div className="compact-entry-list">
          {arrays.skills.length === 0 ? (
            <p className="editor-empty">No skills added yet.</p>
          ) : null}

          {arrays.skills.map((skill, index) => {
            const skillValue =
              typeof skill === 'string'
                ? skill
                : skill.name || skill.label || '';
            const inputId = `${generatedId}-skill-${index}`;

            return (
              <div className="compact-entry" key={idsFor('skills')[index]}>
                <Field
                  label={`Skill ${index + 1}`}
                  htmlFor={inputId}
                  error={fieldError(`skills.${index}`)}
                >
                  <Input
                    id={inputId}
                    value={skillValue}
                    onChange={(event) => {
                      const nextItems = [...arrays.skills];
                      nextItems[index] =
                        typeof skill === 'string'
                          ? event.target.value
                          : { ...skill, name: event.target.value };
                      setArray('skills', nextItems);
                    }}
                    disabled={disabled}
                  />
                </Field>

                <Button
                  type="button"
                  variant="ghost"
                  size="small"
                  onClick={() => removeArrayItem('skills', index)}
                  disabled={disabled}
                  aria-label={`Remove skill ${skillValue || index + 1}`}
                >
                  <CloseIcon />
                  <span>Remove</span>
                </Button>
              </div>
            );
          })}
        </div>

        <AddButton onClick={() => addArrayItem('skills')} disabled={disabled}>
          {SECTION_COPY.skills.addLabel}
        </AddButton>
      </Card>

      <Card className="editor-section">
        <SectionHeading
          section="certifications"
          {...SECTION_COPY.certifications}
        />

        <div className="editor-entry-list">
          {arrays.certifications.length === 0 ? (
            <p className="editor-empty">No certifications added yet.</p>
          ) : null}

          {arrays.certifications.map((item, index) => {
            const entry = item || {};
            const prefix = `certifications.${index}`;
            const inputPrefix = `${generatedId}-certification-${index}`;

            return (
              <div
                className="editor-entry"
                key={idsFor('certifications')[index]}
              >
                <EntryHeader
                  title={entry.name || `Certification ${index + 1}`}
                  removeLabel={`Remove certification ${index + 1}`}
                  onRemove={() => removeArrayItem('certifications', index)}
                  disabled={disabled}
                />

                <div className="form-grid">
                  <Field
                    label="Certification"
                    htmlFor={`${inputPrefix}-name`}
                    error={fieldError(`${prefix}.name`)}
                    required
                  >
                    <Input
                      id={`${inputPrefix}-name`}
                      value={entry.name || ''}
                      onChange={(event) =>
                        updateArrayItem(
                          'certifications',
                          index,
                          'name',
                          event.target.value
                        )
                      }
                      disabled={disabled}
                      required
                    />
                  </Field>

                  <Field
                    label="Awarding organisation"
                    htmlFor={`${inputPrefix}-issuer`}
                    error={fieldError(`${prefix}.issuer`)}
                  >
                    <Input
                      id={`${inputPrefix}-issuer`}
                      value={entry.issuer || ''}
                      onChange={(event) =>
                        updateArrayItem(
                          'certifications',
                          index,
                          'issuer',
                          event.target.value
                        )
                      }
                      disabled={disabled}
                    />
                  </Field>

                  <Field
                    label="Awarded"
                    htmlFor={`${inputPrefix}-date`}
                    error={fieldError(`${prefix}.date`)}
                  >
                    <Input
                      id={`${inputPrefix}-date`}
                      type="month"
                      value={entry.date || ''}
                      onChange={(event) =>
                        updateArrayItem(
                          'certifications',
                          index,
                          'date',
                          event.target.value
                        )
                      }
                      disabled={disabled}
                    />
                  </Field>

                  <Field
                    label="Credential link"
                    htmlFor={`${inputPrefix}-url`}
                    error={fieldError(`${prefix}.url`)}
                  >
                    <Input
                      id={`${inputPrefix}-url`}
                      type="url"
                      inputMode="url"
                      value={entry.url || ''}
                      onChange={(event) =>
                        updateArrayItem(
                          'certifications',
                          index,
                          'url',
                          event.target.value
                        )
                      }
                      disabled={disabled}
                      placeholder="https://"
                    />
                  </Field>
                </div>
              </div>
            );
          })}
        </div>

        <AddButton
          onClick={() => addArrayItem('certifications')}
          disabled={disabled}
        >
          {SECTION_COPY.certifications.addLabel}
        </AddButton>
      </Card>

      <Card className="editor-section">
        <SectionHeading section="languages" {...SECTION_COPY.languages} />

        <div className="editor-entry-list">
          {arrays.languages.length === 0 ? (
            <p className="editor-empty">No languages added yet.</p>
          ) : null}

          {arrays.languages.map((item, index) => {
            const entry =
              typeof item === 'string' ? { name: item } : item || {};
            const prefix = `languages.${index}`;
            const inputPrefix = `${generatedId}-language-${index}`;

            return (
              <div className="editor-entry" key={idsFor('languages')[index]}>
                <EntryHeader
                  title={entry.name || `Language ${index + 1}`}
                  removeLabel={`Remove language ${index + 1}`}
                  onRemove={() => removeArrayItem('languages', index)}
                  disabled={disabled}
                />

                <div className="form-grid">
                  <Field
                    label="Language"
                    htmlFor={`${inputPrefix}-name`}
                    error={fieldError(`${prefix}.name`, prefix)}
                    required
                  >
                    <Input
                      id={`${inputPrefix}-name`}
                      value={entry.name || ''}
                      onChange={(event) => {
                        const nextItems = [...arrays.languages];
                        nextItems[index] =
                          typeof item === 'string'
                            ? event.target.value
                            : { ...entry, name: event.target.value };
                        setArray('languages', nextItems);
                      }}
                      disabled={disabled}
                      required
                    />
                  </Field>

                  <Field
                    label="Proficiency"
                    htmlFor={`${inputPrefix}-proficiency`}
                    error={fieldError(`${prefix}.proficiency`)}
                  >
                    <Input
                      id={`${inputPrefix}-proficiency`}
                      value={entry.proficiency || entry.level || ''}
                      onChange={(event) =>
                        updateArrayItem(
                          'languages',
                          index,
                          'proficiency',
                          event.target.value
                        )
                      }
                      disabled={disabled}
                      placeholder="Professional working"
                    />
                  </Field>
                </div>
              </div>
            );
          })}
        </div>

        <AddButton
          onClick={() => addArrayItem('languages')}
          disabled={disabled}
        >
          {SECTION_COPY.languages.addLabel}
        </AddButton>
      </Card>

      <Card className="editor-section">
        <SectionHeading section="links" {...SECTION_COPY.links} />

        <div className="editor-entry-list">
          {arrays.links.length === 0 ? (
            <p className="editor-empty">No professional links added yet.</p>
          ) : null}

          {arrays.links.map((item, index) => {
            const entry = item || {};
            const prefix = `links.${index}`;
            const inputPrefix = `${generatedId}-link-${index}`;

            return (
              <div className="editor-entry" key={idsFor('links')[index]}>
                <EntryHeader
                  title={entry.label || `Link ${index + 1}`}
                  removeLabel={`Remove professional link ${index + 1}`}
                  onRemove={() => removeArrayItem('links', index)}
                  disabled={disabled}
                />

                <div className="form-grid">
                  <Field
                    label="Link label"
                    htmlFor={`${inputPrefix}-label`}
                    hint="For example, LinkedIn, GitHub or Portfolio."
                    error={fieldError(`${prefix}.label`)}
                    required
                  >
                    <Input
                      id={`${inputPrefix}-label`}
                      value={entry.label || entry.name || ''}
                      onChange={(event) =>
                        updateArrayItem(
                          'links',
                          index,
                          'label',
                          event.target.value
                        )
                      }
                      disabled={disabled}
                      required
                    />
                  </Field>

                  <Field
                    label="Web address"
                    htmlFor={`${inputPrefix}-url`}
                    error={fieldError(`${prefix}.url`)}
                    required
                  >
                    <Input
                      id={`${inputPrefix}-url`}
                      type="url"
                      inputMode="url"
                      value={entry.url || ''}
                      onChange={(event) =>
                        updateArrayItem(
                          'links',
                          index,
                          'url',
                          event.target.value
                        )
                      }
                      disabled={disabled}
                      placeholder="https://"
                      required
                    />
                  </Field>
                </div>
              </div>
            );
          })}
        </div>

        <AddButton onClick={() => addArrayItem('links')} disabled={disabled}>
          {SECTION_COPY.links.addLabel}
        </AddButton>
      </Card>
    </div>
  );
}