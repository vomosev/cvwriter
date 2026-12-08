import DashboardView from "../../components/dashboard/DashboardView";

export const metadata = {
  title: "Your CVs | CV Writer",
  description:
    "Manage, duplicate, update, and download your saved CVs from your personal CV library.",
};

export default function DashboardPage() {
  return (
    <section className="page-section" aria-labelledby="dashboard-heading">
      <header className="page-header">
        <p className="eyebrow">Your CV library</p>
        <h1 id="dashboard-heading">Manage your CVs</h1>
        <p>
          Continue editing a draft, tailor a version for a new role, or review
          the CVs saved to your account.
        </p>
      </header>

      <DashboardView />
    </section>
  );
}