import CVWorkspace from "../components/cv/CVWorkspace";

export default function HomePage() {
  return (
    <div className="page-stack">
      <section className="hero" aria-labelledby="home-heading">
        <div className="hero__content">
          <p className="eyebrow">A clearer CV starts here</p>
          <h1 id="home-heading">
            Build a recruiter-ready CV without starting from scratch
          </h1>
          <p className="hero__lede">
            Create a focused CV step by step or import an existing document and
            turn it into a clean, ATS-friendly draft. You can review and edit
            everything before saving.
          </p>

          <ul className="feature-list" aria-label="CV Writer benefits">
            <li>Start without creating an account</li>
            <li>Improve every section with practical writing guidance</li>
            <li>Tailor and save versions for different opportunities</li>
            <li>Sign up only when you are ready to download</li>
          </ul>
        </div>
      </section>

      <section className="page-section" aria-labelledby="workspace-heading">
        <div className="section-heading">
          <p className="eyebrow">Create your draft</p>
          <h2 id="workspace-heading">How would you like to begin?</h2>
          <p>
            Enter your details manually for complete control, or import a PDF,
            Word document, OpenDocument file, RTF, text file, or an existing CV
            in JSON format.
          </p>
        </div>

        <CVWorkspace />
      </section>
    </div>
  );
}