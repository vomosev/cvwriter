import Link from "next/link";
import { Card } from "../../components/ui/Primitives";

export const metadata = {
  title: "Help | CV Writer",
  description:
    "Practical guidance for creating, importing, improving, recovering, and exporting an ATS-friendly CV.",
};

export default function HelpPage() {
  return (
    <div className="page-stack">
      <header className="page-header">
        <p className="eyebrow">CV Writer guide</p>
        <h1>Create a clear, recruiter-ready CV</h1>
        <p>
          Use these practical notes while writing or importing your CV. You can
          create and preview a draft as a guest; signing up is only required
          when you are ready to download it.
        </p>
      </header>

      <nav className="help-nav" aria-label="Help topics">
        <a href="#manual-creation">Create manually</a>
        <a href="#importing">Import a document</a>
        <a href="#ats-writing">Write for ATS</a>
        <a href="#versions">Recover versions</a>
        <a href="#privacy">Privacy</a>
        <a href="#exports">Export formats</a>
      </nav>

      <div className="help-grid">
        <Card>
          <section id="manual-creation" className="prose-section">
            <h2>Create a CV manually</h2>
            <p>
              Start with the information recruiters need to assess your fit:
              contact details, a target headline, a focused summary, recent
              experience, education, and relevant skills. Complete one section
              at a time and use the preview to check the overall flow.
            </p>
            <ol>
              <li>
                Add a professional email address, phone number, and location.
                A town or city is usually enough; a full street address is not
                required.
              </li>
              <li>
                Match your headline to the role, such as “Customer Success
                Manager” rather than a broad label such as “Professional.”
              </li>
              <li>
                List experience in reverse chronological order, beginning with
                your most recent role.
              </li>
              <li>
                Add measurable outcomes and the tools or methods you used.
              </li>
            </ol>
            <blockquote>
              <p>
                Improved customer renewal rates from 78% to 89% by introducing
                quarterly account reviews and a risk-tracking workflow.
              </p>
            </blockquote>
            <p>
              This example is stronger than “Responsible for customer
              accounts” because it explains the action, scale, and result.
            </p>
          </section>
        </Card>

        <Card>
          <section id="importing" className="prose-section">
            <h2>Import an existing document</h2>
            <p>
              CV Writer accepts PDF, DOC, DOCX, ODT, RTF, TXT, and JSON files.
              The importer extracts usable text and reorganizes it into the
              standard CV sections. Formatting from the original document may
              not be preserved because the goal is to recover the content
              cleanly.
            </p>
            <ul>
              <li>
                Use a text-based document rather than a scanned image whenever
                possible.
              </li>
              <li>
                Remove passwords or encryption before uploading a protected
                file.
              </li>
              <li>
                Review names, dates, bullet points, and contact details after
                import.
              </li>
              <li>
                Check warnings for content that could not be confidently placed
                in a section.
              </li>
            </ul>
            <p>
              Importing never replaces your original file. The extracted
              information becomes a new editable draft.
            </p>
          </section>
        </Card>

        <Card>
          <section id="ats-writing" className="prose-section">
            <h2>Write for recruiters and ATS software</h2>
            <p>
              Applicant tracking systems work best with conventional headings,
              straightforward dates, and role-specific language. Use keywords
              naturally and only when they accurately describe your
              experience.
            </p>
            <h3>Prefer specific evidence</h3>
            <p>
              Begin achievement bullets with a clear action and include an
              outcome where one is available.
            </p>
            <blockquote>
              <p>
                Reduced monthly reporting time by 12 hours by automating
                spreadsheet validation with Python and SQL.
              </p>
            </blockquote>
            <h3>Keep the structure predictable</h3>
            <ul>
              <li>Use headings such as Experience, Education, and Skills.</li>
              <li>Write dates consistently, for example “May 2022–Present.”</li>
              <li>Spell out an abbreviation the first time you use it.</li>
              <li>
                Avoid keyword lists that are unsupported by your work history.
              </li>
              <li>
                Tailor the summary and strongest achievements to each vacancy.
              </li>
            </ul>
          </section>
        </Card>

        <Card>
          <section id="versions" className="prose-section">
            <h2>Save changes and recover versions</h2>
            <p>
              Save a named version before making substantial changes for a
              particular application. For example, keep “General product CV”
              and create “Senior Product Manager — Fintech” before tailoring
              the summary and achievements.
            </p>
            <p>
              Restoring an earlier version does not erase the version history.
              CV Writer creates a new current state from the selected snapshot,
              allowing you to return to later work if needed.
            </p>
            <ul>
              <li>Use clear version names tied to a role or company.</li>
              <li>Save a snapshot before removing or rewriting a section.</li>
              <li>Confirm the preview after restoring an older version.</li>
            </ul>
          </section>
        </Card>

        <Card>
          <section id="privacy" className="prose-section">
            <h2>Protect your personal information</h2>
            <p>
              Only include details needed for a job application. Avoid adding
              identity numbers, banking information, passwords, photographs of
              identification, or sensitive personal records.
            </p>
            <p>
              Imported files are processed to extract CV content; raw uploads
              are not retained as CV attachments. Guest drafts are associated
              with an opaque browser session. When you create an account, the
              current guest drafts can be attached to that account.
            </p>
            <p>
              Use a private device when possible, sign out on shared computers,
              and remove downloaded files from public or shared storage.
            </p>
          </section>
        </Card>

        <Card>
          <section id="exports" className="prose-section">
            <h2>Choose the right export format</h2>
            <p>
              You must sign up or sign in before downloading. Your editable
              draft remains available for preview before registration.
            </p>
            <dl className="format-list">
              <div>
                <dt>PDF</dt>
                <dd>
                  Best for sending a polished, fixed-layout CV when the vacancy
                  accepts PDF files.
                </dd>
              </div>
              <div>
                <dt>DOCX</dt>
                <dd>
                  Useful when a recruiter requests a Microsoft Word document or
                  expects to add notes.
                </dd>
              </div>
              <div>
                <dt>TXT</dt>
                <dd>
                  A plain-text version for application forms, accessibility
                  checks, and testing how an ATS reads the content.
                </dd>
              </div>
              <div>
                <dt>JSON</dt>
                <dd>
                  A structured backup that preserves CV data for compatible
                  systems or later re-import.
                </dd>
              </div>
            </dl>
            <p>
              If an employer does not specify a format, PDF is generally the
              safest presentation copy. Keep a DOCX copy available when an
              agency requests an editable file.
            </p>
          </section>
        </Card>
      </div>

      <section className="callout-panel" aria-labelledby="ready-heading">
        <div className="prose-section">
          <h2 id="ready-heading">Ready to work on your CV?</h2>
          <p>
            Start a new draft or return to your saved CV library. Field-level
            help is also available beside relevant editor controls.
          </p>
        </div>
        <div className="button-row">
          <Link className="button button--primary" href="/">
            Create a CV
          </Link>
          <Link className="button button--secondary" href="/dashboard">
            Open dashboard
          </Link>
        </div>
      </section>
    </div>
  );
}