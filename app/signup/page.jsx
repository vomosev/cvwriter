import Link from "next/link";
import AuthForm from "../../components/auth/AuthForm";
import { Badge, Card } from "../../components/ui/Primitives";

export const metadata = {
  title: "Create an account | CV Writer",
  description:
    "Create your CV Writer account to claim your guest draft, save versions, and download recruiter-ready CV files.",
};

export default function SignupPage() {
  return (
    <section className="page-section" aria-labelledby="signup-heading">
      <div className="auth-layout">
        <div className="auth-intro">
          <Badge variant="accent">Free account</Badge>
          <h1 id="signup-heading">Keep your work and unlock downloads</h1>
          <p>
            Create an account to claim the CV you started as a guest. Your
            current draft will stay with you, ready to edit, version, and
            export.
          </p>

          <Card>
            <h2>What registration unlocks</h2>
            <ul>
              <li>Download your CV as PDF, DOCX, TXT, or JSON.</li>
              <li>Save tailored versions for different applications.</li>
              <li>Return later to update and reuse your CV.</li>
              <li>Keep your current guest draft without starting again.</li>
            </ul>
          </Card>
        </div>

        <div className="auth-panel">
          <Card>
            <h2>Create your account</h2>
            <p className="text-muted">
              Use an email address you can access and choose a strong, unique
              password.
            </p>
            <AuthForm mode="signup" />
            <p className="auth-alternative">
              Already have an account? <Link href="/login">Sign in</Link>
            </p>
          </Card>
        </div>
      </div>
    </section>
  );
}