'use client';

import { Button, Card, Alert } from '../components/ui/Primitives';

export default function Error({ reset }) {
  const navigateHome = () => {
    window.location.assign('/');
  };

  const navigateDashboard = () => {
    window.location.assign('/dashboard');
  };

  return (
    <section className="page-section" aria-labelledby="error-title">
      <Card>
        <div className="stack">
          <div>
            <h1 id="error-title">We couldn’t open this page</h1>
            <p>
              Your CV data has not been intentionally changed. Try loading the
              page again, or return to a safe starting point.
            </p>
          </div>

          <Alert variant="danger" title="Something went wrong">
            The page encountered an unexpected problem. Technical details have
            been hidden to protect your information.
          </Alert>

          <div className="button-row">
            <Button type="button" onClick={() => reset()}>
              Try again
            </Button>
            <Button type="button" variant="secondary" onClick={navigateHome}>
              Create a CV
            </Button>
            <Button type="button" variant="secondary" onClick={navigateDashboard}>
              View dashboard
            </Button>
          </div>
        </div>
      </Card>
    </section>
  );
}