import Link from "next/link";

export default function Footer() {
  const currentYear = new Date().getFullYear();

  return (
    <footer className="site-footer">
      <div className="container footer-layout">
        <div className="footer-grid">
          <section className="footer-brand" aria-labelledby="footer-brand-name">
            <Link className="footer-wordmark" href="/" aria-label="CV Writer home">
              <img
                className="footer-brand-mark"
                src="/brand-mark.svg"
                alt=""
                width="40"
                height="40"
              />
              <span id="footer-brand-name">CV Writer</span>
            </Link>
            <p className="footer-description">
              Create, improve, and tailor an ATS-friendly CV, then keep every
              version ready for your next opportunity.
            </p>
          </section>

          <nav className="footer-link-column" aria-label="CV tools">
            <h2 className="footer-heading">CV tools</h2>
            <ul className="footer-links">
              <li>
                <Link href="/">Create a CV</Link>
              </li>
              <li>
                <Link href="/dashboard">Your CVs</Link>
              </li>
            </ul>
          </nav>

          <nav className="footer-link-column" aria-label="Guidance">
            <h2 className="footer-heading">Guidance</h2>
            <ul className="footer-links">
              <li>
                <Link href="/help">Writing help</Link>
              </li>
              <li>
                <Link href="/help">Import guidance</Link>
              </li>
            </ul>
          </nav>

          <nav className="footer-link-column" aria-label="Account">
            <h2 className="footer-heading">Account</h2>
            <ul className="footer-links">
              <li>
                <Link href="/login">Sign in</Link>
              </li>
              <li>
                <Link href="/signup">Create account</Link>
              </li>
            </ul>
          </nav>
        </div>

        <div className="footer-bottom">
          <span>© {currentYear} CV Writer</span>
          <span>Your CV remains private to your session or account.</span>
        </div>
      </div>
    </footer>
  );
}