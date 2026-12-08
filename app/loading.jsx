import { Spinner } from "../components/ui/Primitives";

export default function Loading() {
  return (
    <section
      className="route-loading-panel"
      aria-live="polite"
      aria-busy="true"
      aria-label="Loading page"
    >
      <Spinner label="Loading your CV workspace" />
      <div className="route-loading-copy">
        <h1>Preparing your workspace</h1>
        <p>We’re loading your CV details and saved progress.</p>
      </div>
    </section>
  );
}