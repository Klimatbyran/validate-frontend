import { useCallback, useEffect, useState } from "react";
import { getClimatePlansPipelineApiUrl } from "@/config/api-env";
import { authenticatedFetch } from "@/lib/api-helpers";
import { garboAuthFetch } from "@/lib/garbo-auth-fetch";

/** One run of a shadow-TEF handoff import (pipeline: scripts/shadowHandoff/). */
export interface ShadowHandoffRun {
  runId: string;
  createdAt: string | null;
  /** Rows per kind: teAdded, move, wait, left, elementSuperseded. */
  counts: Record<string, number>;
  /** Rows per check status other than unchecked: ok, wrong. */
  checked: Record<string, number>;
}

export type ShadowHandoffKind =
  | "teAdded"
  | "replaced"
  | "move"
  | "wait"
  | "left"
  | "nextRound"
  | "elementSuperseded";

export type ShadowHandoffCheck = "unchecked" | "ok" | "wrong";

/** One logged change, with what a second person needs to judge it. */
export interface ShadowHandoffChange {
  id: string;
  kind: ShadowHandoffKind;
  /** Moves: single | consensus | elementReplacement | sameName. Left: ambiguous | noSpecificTe | weakEvidence. */
  rule: string | null;
  caseId: string | null;
  evidence: number | null;
  municipality: string | null;
  planId: string | null;
  commitment: string | null;
  shift: {
    id: string | null;
    activity: string;
    from: string;
    to: string;
    type: string;
  } | null;
  fromElement: {
    id: string;
    label: string | null;
    status: string | null;
  } | null;
  toTe: { code: string; label: string | null } | null;
  reviewedTes: { code: string; label: string | null }[];
  checkStatus: ShadowHandoffCheck;
  checkNote: string | null;
  checkedBy: string | null;
  checkedAt: string | null;
}

const api = () => getClimatePlansPipelineApiUrl();

export function useShadowHandoffRuns() {
  const [runs, setRuns] = useState<ShadowHandoffRun[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setIsLoading(true);
    try {
      const res = await garboAuthFetch(`${api()}/shadow-handoff/runs`);
      if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);
      setRuns((await res.json()) as ShadowHandoffRun[]);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load runs");
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  return { runs, isLoading, error, refresh };
}

export function useShadowHandoffChanges(runId: string | null) {
  const [changes, setChanges] = useState<ShadowHandoffChange[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!runId) {
      setChanges([]);
      return;
    }
    setIsLoading(true);
    try {
      const res = await garboAuthFetch(
        `${api()}/shadow-handoff/runs/${encodeURIComponent(runId)}/changes`,
      );
      if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);
      setChanges((await res.json()) as ShadowHandoffChange[]);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load changes");
    } finally {
      setIsLoading(false);
    }
  }, [runId]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  return { changes, setChanges, isLoading, error, refresh };
}

/** Records a second person's verdict on one row. Never changes the shift. */
export async function setShadowHandoffCheck(
  id: string,
  checkStatus: ShadowHandoffCheck,
  checkedBy: string | null,
  checkNote: string | null,
): Promise<
  Pick<
    ShadowHandoffChange,
    "id" | "checkStatus" | "checkNote" | "checkedBy" | "checkedAt"
  >
> {
  const res = await authenticatedFetch(
    `${api()}/shadow-handoff/changes/${encodeURIComponent(id)}/check`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ checkStatus, checkedBy, checkNote }),
    },
  );
  if (!res.ok) {
    const text = await res.text();
    throw new Error(text || `${res.status} ${res.statusText}`);
  }
  return (await res.json()) as Pick<
    ShadowHandoffChange,
    "id" | "checkStatus" | "checkNote" | "checkedBy" | "checkedAt"
  >;
}

/** One of the reviewers' shifts for a reviewed commitment. */
export interface ReviewedShiftView {
  entityId: string | null;
  /** Links to the commitment as a whole, not to one shift. */
  wholeCommitment: boolean;
  activity: string | null;
  change: string | null;
  operand: string | null;
  interpretations: string[];
  /** Commitment strength as the reviewers read it, e.g. "Possible: kan." */
  status: string | null;
  /** The alternative groups (see ReviewedCommitmentView) this shift is in. */
  alternativeGroupIds: string[];
  /** exists = false: the TE arrives in step 2. notes: the reviewers' notes on this link. */
  tes: {
    code: string;
    label: string | null;
    exists: boolean;
    notes: string[];
  }[];
}

/** One of our AI shifts in a reviewed commitment (kept, no longer counted). */
export interface OurShiftView {
  id: string;
  activity: string;
  from: string;
  to: string;
  type: string;
  aiElement: string | null;
  tes: string[];
}

/** Applications the reviewers say are alternatives or overlap: count once, never sum. */
export interface AlternativeGroupView {
  id: string;
  kind: string | null;
  explanation: string | null;
  entityIds: string[];
  tes: { code: string; label: string | null }[];
}

export interface ReviewedCommitmentView {
  /** How many things the commitment counts as, alternatives counted once. */
  countedUnits: number | null;
  alternativeGroups: AlternativeGroupView[];
  /** Free-text notes on how the reviewers' shifts relate. */
  relationshipNotes: string[];
  /** Parts of the commitment the reviewers deliberately gave no TE, and why. */
  unassociated: { component: string | null; reason: string | null }[];
  caseId: string;
  municipality: string;
  planId: string;
  commitment: string;
  noSpecificTe: boolean;
  theirs: ReviewedShiftView[];
  ours: OurShiftView[];
}

export function useReviewedCommitments(runId: string | null) {
  const [items, setItems] = useState<ReviewedCommitmentView[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!runId) {
      setItems([]);
      return;
    }
    let cancelled = false;
    setIsLoading(true);
    garboAuthFetch(
      `${api()}/shadow-handoff/runs/${encodeURIComponent(runId)}/reviewed`,
    )
      .then(async (res) => {
        if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);
        const data = (await res.json()) as ReviewedCommitmentView[];
        if (!cancelled) {
          setItems(data);
          setError(null);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled)
          setError(err instanceof Error ? err.message : "Failed to load");
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [runId]);
  return { items, isLoading, error };
}

/** One reviewed shadow TE and what the import run did to it. */
export interface ReviewedTeView {
  code: string;
  /** teAdded: new; teReworded: new wording; teAligned: same wording, scope and sector added. */
  kind: "teAdded" | "teReworded" | "teAligned";
  name: string;
  definition: string;
  scope: string | null;
  sectorId: string | null;
  sector: string | null;
  secondarySectorIds: string[];
  shiftType: string | null;
  previous: { name: string; description: string; sector: string | null } | null;
  /** AI shadow elements whose shifts sat in commitments the reviewers linked to this TE. */
  aiElements: {
    id: string;
    label: string;
    status: string | null;
    /** Of its reviewed commitments, how many have this TE. Equal = it stands for this TE. */
    commitments: number;
    reviewedTotal: number;
  }[];
  commitments: {
    caseId: string;
    municipality: string;
    shifts: {
      activity: string | null;
      change: string | null;
      alternative: boolean;
    }[];
  }[];
}

export function useReviewedTes(runId: string | null) {
  const [items, setItems] = useState<ReviewedTeView[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!runId) {
      setItems([]);
      return;
    }
    let cancelled = false;
    setIsLoading(true);
    garboAuthFetch(
      `${api()}/shadow-handoff/runs/${encodeURIComponent(runId)}/tes`,
    )
      .then(async (res) => {
        if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);
        const data = (await res.json()) as ReviewedTeView[];
        if (!cancelled) {
          setItems(data);
          setError(null);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled)
          setError(err instanceof Error ? err.message : "Failed to load");
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [runId]);
  return { items, isLoading, error };
}
