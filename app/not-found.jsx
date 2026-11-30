"use client";

import { useRouter } from "next/navigation";
import { Button, EmptyState } from "../components/ui/Primitives";

export default function NotFound() {
  const router = useRouter();

  return (
    <section className="page-section" aria-label="Page not found">
      <EmptyState
        title="We couldn’t find that page or CV"
        description="The address may be incorrect, or the CV may have been removed. You can start a new CV or return to your saved documents."
        action={
          <>
            <Button type="button" onClick={() => router.push("/")}>
              Create a CV
            </Button>
            <Button
              type="button"
              variant="secondary"
              onClick={() => router.push("/dashboard")}
            >
              View dashboard
            </Button>
          </>
        }
      />
    </section>
  );
}