import Link from "next/link";
import AuthForm from "../../components/auth/AuthForm";
import { Card } from "../../components/ui/Primitives";

export const metadata = {
  title: "Sign in | CV Writer",
  description:
    "Sign in to manage saved CV versions and download recruiter-ready PDF, DOCX, TXT, and JSON files.",
};

export default function LoginPage() {
  return (
    <section className="page-section" aria-labelledby="login-heading">
      <div className="auth-layout">
        <header className="page-header">
          <p className="eyebrow">Welcome back</p>
          <h1 id="login-heading">Sign in to your CV Writer account</h1>
          <p>
            Continue editing saved CVs, recover earlier versions, and download
            recruiter-ready files whenever you need them.
          </p>
        </header>

        <Card className="auth-card">
          <AuthForm mode="login" />
        </Card>

        <nav className="auth-links" aria-label="Sign-in alternatives">
          <p>
            New to CV Writer?{" "}
            <Link href="/signup">Create an account</Link>
          </p>
          <p>
            Want to draft first?{" "}
            <Link href="/">Create a CV without signing up</Link>
          </p>
        </nav>
      </div>
    </section>
  );
}