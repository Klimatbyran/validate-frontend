import { useMemo, useState } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";
import {
  useReviewedCommitments,
  type ReviewedCommitmentView,
  type ReviewedShiftView,
} from "../hooks/useShadowHandoff";

// The reviewed commitments of a shadow-TEF handoff run, side by side: the
// reviewers' final associations and shifts (which count from now on) and
// our AI's shifts (kept, no longer counted).

function ReviewerShift({ t, open }: { t: ReviewedShiftView; open: boolean }) {
  return (
    <div className="rounded-lg border border-gray-03 bg-gray-04/30 p-2.5 space-y-1.5">
      <div className="text-sm text-gray-01">
        {t.wholeCommitment ? (
          <span className="text-gray-02">Whole commitment</span>
        ) : (
          <>
            <span className="font-medium">{t.activity}</span>
            {t.change && <span className="text-gray-02"> — {t.change}</span>}
          </>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        {t.tes.length === 0 && (
          <span className="text-xs text-gray-02">no TE</span>
        )}
        {t.tes.map((te) => (
          <span
            key={te.code}
            title={te.exists ? undefined : "This TE is added in step 2"}
            className={`rounded-full border px-2 py-0.5 text-xs ${
              te.exists
                ? "border-green-03/50 text-gray-01"
                : "border-dashed border-orange-03/60 text-orange-03"
            }`}
          >
            {te.label ?? te.code}
            {!te.exists && " · step 2"}
          </span>
        ))}
        {t.operand && (
          <span className="text-xs text-gray-02">· {t.operand}</span>
        )}
      </div>
      {open && (
        <div className="space-y-0.5 text-xs text-gray-02">
          {t.status && <div>Strength: {t.status}</div>}
          {t.interpretations.map((x, j) => (
            <div key={`i${j}`}>Read as: {x}</div>
          ))}
          {t.tes.flatMap((te) =>
            te.notes.map((n, j) => (
              <div key={`${te.code}-${j}`}>
                Note on {te.code}: {n}
              </div>
            )),
          )}
        </div>
      )}
    </div>
  );
}

function ReviewedCard({ item }: { item: ReviewedCommitmentView }) {
  const [open, setOpen] = useState(false);
  const shifts = item.theirs.filter((t) => !t.wholeCommitment);
  const diff = item.ours.length - shifts.length;
  const tone =
    item.noSpecificTe || diff === 0
      ? "border-l-green-03"
      : diff < 0
        ? "border-l-orange-03"
        : "border-l-blue-03";
  // Shifts in an alternative group are shown together, the rest one by one.
  const grouped = new Set(item.alternativeGroups.flatMap((g) => g.entityIds));
  const single = item.theirs.filter(
    (t) => t.wholeCommitment || !t.entityId || !grouped.has(t.entityId),
  );
  return (
    <div
      className={`rounded-xl border border-gray-03 border-l-4 ${tone} bg-gray-04/20 p-4 space-y-3`}
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div className="text-sm font-medium text-gray-01">
          {item.municipality}
          <span className="ml-2 text-xs text-gray-02">{item.caseId}</span>
        </div>
        <span className="text-xs text-gray-02">
          {item.noSpecificTe
            ? "Reviewers: no specific TE"
            : diff === 0
              ? `Same split: ${item.ours.length} shifts`
              : diff < 0
                ? `They found ${-diff} more than our AI`
                : `Our AI has ${diff} more than they do`}
          {item.countedUnits != null &&
            item.countedUnits !== shifts.length &&
            !item.noSpecificTe &&
            ` · counts as ${item.countedUnits}`}
        </span>
      </div>
      <p className="line-clamp-2 text-sm text-gray-02" title={item.commitment}>
        “{item.commitment}”
      </p>
      <div className="grid gap-3 md:grid-cols-2">
        <div className="space-y-2">
          <div className="text-xs font-medium text-gray-02">
            The reviewers' shifts (count from now on)
          </div>
          {item.noSpecificTe && (
            <div className="rounded-lg border border-gray-03 p-2 text-sm text-gray-02">
              No specific TE for this commitment.
            </div>
          )}
          {item.alternativeGroups.map((g) => {
            const members = item.theirs.filter(
              (t) => t.entityId && g.entityIds.includes(t.entityId),
            );
            if (members.length === 0) return null;
            return (
              <div
                key={g.id}
                className="space-y-2 rounded-lg border border-dashed border-purple-03/60 p-2"
              >
                <div className="text-xs font-medium text-purple-03">
                  Alternatives · count once
                </div>
                {g.explanation && (
                  <div className="text-xs text-gray-02">{g.explanation}</div>
                )}
                {members.map((t, i) => (
                  <ReviewerShift
                    key={`${g.id}-${t.entityId}-${i}`}
                    t={t}
                    open={open}
                  />
                ))}
              </div>
            );
          })}
          {single.map((t, i) => (
            <ReviewerShift key={`${t.entityId}-${i}`} t={t} open={open} />
          ))}
          {item.unassociated.length > 0 && (
            <div className="rounded-lg bg-gray-03/15 p-2.5 space-y-1">
              <div className="text-xs font-medium text-gray-02">
                Not counted by the reviewers
              </div>
              {item.unassociated.map((u, i) => (
                <div key={i} className="text-xs text-gray-02">
                  {u.component && (
                    <span className="text-gray-01">{u.component}: </span>
                  )}
                  {u.reason}
                </div>
              ))}
            </div>
          )}
          {open && item.relationshipNotes.length > 0 && (
            <div className="space-y-0.5 text-xs text-gray-02">
              {item.relationshipNotes.map((n, i) => (
                <div key={i}>How they relate: {n}</div>
              ))}
            </div>
          )}
        </div>
        <div className="space-y-2">
          <div className="text-xs font-medium text-gray-02">
            Our AI shifts (kept, no longer counted)
          </div>
          {item.ours.length === 0 && (
            <div className="text-sm text-gray-02">
              {item.matchedBy === "contains"
                ? "The reviewed text is part of a longer commitment of ours. Our shifts there may come from a neighbouring sentence the reviewers never saw, so they are left as they are and not compared."
                : item.matchedBy === "notInExtraction"
                  ? "Our current extraction no longer has this commitment. The review is kept so it is not lost."
                  : "Our AI found no shifts here."}
            </div>
          )}
          {item.ours.map((o) => (
            <div
              key={o.id}
              className="rounded-lg border border-gray-03/60 p-2.5 space-y-1"
            >
              <div className="text-sm text-gray-02">
                {o.from} → {o.to}
              </div>
              <div className="flex flex-wrap gap-1.5 text-xs text-gray-02">
                {o.aiElement && (
                  <span className="rounded-full border border-gray-03 px-2 py-0.5">
                    AI element: {o.aiElement}
                  </span>
                )}
                {o.tes.map((te) => (
                  <span
                    key={te}
                    className="rounded-full border border-gray-03 px-2 py-0.5"
                  >
                    {te}
                  </span>
                ))}
                {!o.aiElement && o.tes.length === 0 && <span>no TE</span>}
              </div>
            </div>
          ))}
        </div>
      </div>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="inline-flex items-center gap-1 text-xs text-gray-02 hover:text-gray-01"
      >
        {open ? (
          <ChevronDown className="h-3.5 w-3.5" />
        ) : (
          <ChevronRight className="h-3.5 w-3.5" />
        )}
        The reviewers' reading (strength, interpretations, notes)
      </button>
    </div>
  );
}

const PAGE = 25;

export function ReviewedList({ runId }: { runId: string }) {
  const { items, isLoading, error } = useReviewedCommitments(runId);
  const [split, setSplit] = useState("all");
  const [search, setSearch] = useState("");
  const [limit, setLimit] = useState(PAGE);
  const counted = (i: ReviewedCommitmentView) =>
    i.theirs.filter((t) => !t.wholeCommitment).length;
  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((i) => {
      const d = i.ours.length - counted(i);
      const k = i.noSpecificTe
        ? "noTe"
        : d === 0
          ? "same"
          : d < 0
            ? "theyMore"
            : "oursMore";
      return (
        (split === "all" || split === k) &&
        (!q ||
          [
            i.municipality,
            i.commitment,
            ...i.theirs.map((t) => `${t.activity} ${t.change}`),
            ...i.ours.map((o) => o.to),
          ]
            .join(" ")
            .toLowerCase()
            .includes(q))
      );
    });
  }, [items, split, search]);
  const n = (k: string) =>
    items.filter((i) => {
      const d = i.ours.length - counted(i);
      return (
        (i.noSpecificTe
          ? "noTe"
          : d === 0
            ? "same"
            : d < 0
              ? "theyMore"
              : "oursMore") === k
      );
    }).length;
  const select =
    "h-9 rounded-md border border-gray-03 bg-gray-04/40 px-2 text-sm text-gray-01";
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <select
          id="reviewed-split"
          value={split}
          onChange={(e) => {
            setSplit(e.target.value);
            setLimit(PAGE);
          }}
          className={select}
        >
          <option value="all">All {items.length} commitments</option>
          <option value="same">Same split as our AI ({n("same")})</option>
          <option value="theyMore">
            They found more than our AI ({n("theyMore")})
          </option>
          <option value="oursMore">Our AI has more ({n("oursMore")})</option>
          <option value="noTe">No specific TE ({n("noTe")})</option>
        </select>
        <input
          id="reviewed-search"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setLimit(PAGE);
          }}
          placeholder="Search municipality, commitment or shift"
          className={`${select} min-w-64 flex-1`}
        />
        <span className="text-xs text-gray-02">{shown.length} shown</span>
      </div>
      <div className="flex flex-wrap gap-3 text-xs text-gray-02">
        <span>
          <span className="mr-1 inline-block h-2 w-2 rounded-full bg-green-03" />
          same split
        </span>
        <span>
          <span className="mr-1 inline-block h-2 w-2 rounded-full bg-orange-03" />
          they found more
        </span>
        <span>
          <span className="mr-1 inline-block h-2 w-2 rounded-full bg-blue-03" />
          our AI has more
        </span>
        <span>
          <span className="mr-1 inline-block h-2 w-2 rounded-full border border-dashed border-orange-03" />
          TE added in step 2
        </span>
        <span>
          <span className="mr-1 inline-block h-2 w-2 rounded-sm border border-dashed border-purple-03" />
          alternatives, count once
        </span>
      </div>
      {error && <p className="text-sm text-pink-03">{error}</p>}
      {isLoading && <p className="text-sm text-gray-02">Loading…</p>}
      {shown.slice(0, limit).map((i) => (
        <ReviewedCard key={i.caseId} item={i} />
      ))}
      {shown.length > limit && (
        <button
          type="button"
          onClick={() => setLimit((l) => l + PAGE)}
          className="w-full rounded-lg border border-gray-03 py-2 text-sm text-gray-01 hover:bg-gray-04/50"
        >
          Show {Math.min(PAGE, shown.length - limit)} more of{" "}
          {shown.length - limit}
        </button>
      )}
    </div>
  );
}
