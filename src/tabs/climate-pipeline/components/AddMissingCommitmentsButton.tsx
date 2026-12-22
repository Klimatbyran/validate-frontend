import { useState } from "react";
import { Loader2, ListPlus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/ui/button";
import { useAuth } from "@/hooks/useAuth";
import { getClimatePlansPipelineApiUrl } from "@/config/api-env";
import { authenticatedFetch } from "@/lib/api-helpers";

/** Starts the pipeline's add-on run for one plan: extract again, add only
 * the commitments the plan doesn't have yet, and run the rest of the
 * pipeline on those. Never deletes or renumbers anything, so existing
 * commitments, measures and reviews stay as they are.
 *
 * Needs a login (the endpoint checks the user token), so a logged-out
 * click goes to login first instead of failing. */
export function AddMissingCommitmentsButton({
  planId,
  title,
  isRunning,
  onStarted,
}: {
  planId: string;
  title: string;
  /** An add-on run for this plan is already going. */
  isRunning: boolean;
  onStarted: () => void;
}) {
  const { isAuthenticated, login } = useAuth();
  const [isStarting, setIsStarting] = useState(false);

  const handleClick = async () => {
    if (!isAuthenticated) {
      login();
      return;
    }
    const confirmed = window.confirm(
      `Add missing commitments to "${title}"?\n\n` +
        "The plan is extracted again and only commitments it doesn't have yet are added, then classified, grouped, scored and matched like the rest. " +
        "Nothing existing is deleted or changed.\n\n" +
        "This spends real API tokens: one extraction of the whole plan.",
    );
    if (!confirmed) return;
    setIsStarting(true);
    try {
      const res = await authenticatedFetch(
        `${getClimatePlansPipelineApiUrl()}/plans/${planId}/supplement-commitments`,
        { method: "POST" },
      );
      if (!res.ok) {
        const text = await res.text();
        throw new Error(text || `${res.status} ${res.statusText}`);
      }
      toast.success(`Started adding missing commitments for ${title}`);
      onStarted();
    } catch (err) {
      toast.error(
        `Could not start: ${err instanceof Error ? err.message : "unknown error"}`,
      );
    } finally {
      setIsStarting(false);
    }
  };

  const busy = isStarting || isRunning;
  return (
    <Button
      variant="outline"
      size="sm"
      onClick={() => void handleClick()}
      disabled={busy}
      className="h-7 px-2.5 text-xs shrink-0 w-auto min-w-0"
      title={
        isAuthenticated
          ? "Extract again and add only the commitments this plan doesn't have yet. Nothing existing is deleted."
          : "Log in to add missing commitments"
      }
    >
      {busy ? (
        <Loader2 className="w-3 h-3 mr-1.5 animate-spin" />
      ) : (
        <ListPlus className="w-3 h-3 mr-1.5" />
      )}
      {isRunning ? "Adding commitments…" : "Add missing commitments"}
    </Button>
  );
}
