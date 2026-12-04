"use client";

import { useEffect } from "react";
import { Button } from "@/components/ui/button";
import { ErrorState } from "@/components/ui/error-state";

/**
 * Unexpected failure in a signed-in page. The frame stays usable; only the content is replaced.
 * The message is generic: server error details never reach the browser.
 */
export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <ErrorState
      title="Something went wrong"
      description={error.digest ? `The page could not be loaded (reference ${error.digest}).` : "The page could not be loaded."}
      action={
        <Button type="button" variant="secondary" onClick={reset}>
          Try again
        </Button>
      }
    />
  );
}
