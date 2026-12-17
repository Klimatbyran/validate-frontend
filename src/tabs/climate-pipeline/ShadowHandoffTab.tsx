import { useMemo, useState } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";
import {
  useReviewedTes,
  useShadowHandoffChanges,
  useShadowHandoffRuns,
  type ReviewedTeView,
} from "./hooks/useShadowHandoff";
import { ReviewedList } from "./components/ReviewedCommitmentsList";

// What step 1 of the shadow-TEF handoff import did, centred on what the
// reviewers reviewed: their shadow TEs (added, reworded, or given scope and
// sector), the commitments they linked to them, and the AI shadow elements
// those replace. Everything the reviewers did not cover stays in the Shadow
// taxonomy list and is not shown here.

type Section = "tes" | "commitments" | "retired";

const KIND: Record<
  ReviewedTeView["kind"],
  { label: string; chip: string; bar: string; help: string }
> = {
  teAdded: {
    label: "New",
    chip: "bg-green-03/15 text-green-03 border-green-03/40",
    bar: "border-l-green-03",
    help: "Added to the taxonomy by this run.",
  },
  teReworded: {
    label: "Reworded",
    chip: "bg-blue-03/15 text-blue-03 border-blue-03/40",
    bar: "border-l-blue-03",
    help: "Already ours; the reviewers changed its name or definition. New version, the old one kept.",
  },
  teAligned: {
    label: "Scope and sector added",
    chip: "bg-gray-03/20 text-gray-02 border-gray-03",
    bar: "border-l-gray-03",
    help: "Already ours with the same wording; the reviewers' scope and sector were added as a new version.",
  },
};

const select =
  "h-9 rounded-md border border-gray-03 bg-gray-04/40 px-2 text-sm text-gray-01";

function TeCard({ te }: { te: ReviewedTeView }) {
  const [open, setOpen] = useState(false);
  const k = KIND[te.kind];
  const strong = te.aiElements.filter((e) => e.commitments === e.reviewedTotal);
  const weak = te.aiElements.filter((e) => e.commitments !== e.reviewedTotal);
  return (
    <div
      className={`rounded-xl border border-gray-03 border-l-4 ${k.bar} bg-gray-04/20 p-4 space-y-3`}
    >
      {/* 1. What the TE is, and what happened to it */}
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <div className="text-base font-medium text-gray-01">{te.name}</div>
          <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs">
            <span
              title={k.help}
              className={`rounded-full border px-2 py-0.5 font-medium ${k.chip}`}
            >
              {k.label}
            </span>
            {te.sector && (
              <span className="rounded-full border border-gray-03 px-2 py-0.5 text-gray-01">
                {te.sector}
              </span>
            )}
            {te.secondarySectorIds.map((s) => (
              <span
                key={s}
                title="Secondary sector: for navigation only, never an extra impact"
                className="rounded-full border border-dashed border-gray-03 px-2 py-0.5 text-gray-02"
              >
                also {s}
              </span>
            ))}
            {te.shiftType && (
              <span className="text-gray-02">· {te.shiftType}</span>
            )}
          </div>
        </div>
        <div className="text-right text-xs text-gray-02">
          <div className="text-lg font-medium text-gray-01">
            {te.commitments.length}
          </div>
          reviewed commitments
        </div>
      </div>

      {/* 2. The definition, and what it was before */}
      <div className="space-y-1 text-sm">
        <p className="text-gray-01">{te.definition}</p>
        {te.scope && <p className="text-xs text-gray-02">Scope: {te.scope}</p>}
        {te.previous && (
          <div className="rounded-lg bg-gray-03/15 p-2 text-xs text-gray-02">
            <span className="font-medium">Before: </span>
            {te.previous.name !== te.name && <span>{te.previous.name} — </span>}
            <span>{te.previous.description}</span>
            {te.previous.sector && te.previous.sector !== te.sector && (
              <span> (sector {te.previous.sector})</span>
            )}
          </div>
        )}
      </div>

      {/* 3. The AI shadow elements it stands for */}
      {te.aiElements.length > 0 && (
        <div className="space-y-1.5">
          <div className="text-xs font-medium text-gray-02">
            AI shadow elements on the same commitments
          </div>
          <div className="flex flex-wrap gap-1.5">
            {strong.map((e) => (
              <span
                key={e.id}
                title="Every reviewed commitment this AI element held got this TE: the element stands for it."
                className="rounded-full border border-green-03/50 bg-green-03/10 px-2 py-0.5 text-xs text-gray-01"
              >
                {e.label} · {e.commitments}/{e.reviewedTotal}
                {e.status === "superseded" ? " · retired" : " · still live"}
              </span>
            ))}
            {weak.map((e) => (
              <span
                key={e.id}
                title="Only some of this AI element's reviewed commitments got this TE; the element covered other things too."
                className="rounded-full border border-gray-03 px-2 py-0.5 text-xs text-gray-02"
              >
                {e.label} · {e.commitments}/{e.reviewedTotal}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* 4. Where the reviewers used it */}
      {te.commitments.length > 0 && (
        <div>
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
            Where the reviewers used it ({te.commitments.length})
          </button>
          {open && (
            <ul className="mt-1.5 space-y-1 text-xs text-gray-02">
              {te.commitments.map((c) => (
                <li key={c.caseId}>
                  <span className="text-gray-01">{c.municipality}</span> ·{" "}
                  {c.caseId}
                  {c.shifts.length > 0 && ": "}
                  {c.shifts
                    .map(
                      (s) =>
                        `${s.activity ?? ""}${s.change ? ` — ${s.change}` : ""}${s.alternative ? " (one of alternatives)" : ""}`,
                    )
                    .join("; ")}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

function TeList({ runId }: { runId: string }) {
  const { items, isLoading, error } = useReviewedTes(runId);
  const [kind, setKind] = useState("all");
  const [sector, setSector] = useState("all");
  const [search, setSearch] = useState("");
  const sectors = useMemo(
    () => [...new Set(items.map((t) => t.sector ?? "Unclassified"))].sort(),
    [items],
  );
  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter(
      (t) =>
        (kind === "all" || t.kind === kind) &&
        (sector === "all" || (t.sector ?? "Unclassified") === sector) &&
        (!q ||
          [t.name, t.definition, t.scope, ...t.aiElements.map((e) => e.label)]
            .join(" ")
            .toLowerCase()
            .includes(q)),
    );
  }, [items, kind, sector, search]);
  const bySector = useMemo(() => {
    const m = new Map<string, ReviewedTeView[]>();
    for (const t of shown) {
      const s = t.sector ?? "Unclassified";
      m.set(s, [...(m.get(s) ?? []), t]);
    }
    return [...m.entries()];
  }, [shown]);
  const n = (k: string) => items.filter((t) => t.kind === k).length;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <select
          id="te-kind"
          value={kind}
          onChange={(e) => setKind(e.target.value)}
          className={select}
        >
          <option value="all">All {items.length} reviewed TEs</option>
          <option value="teAdded">New ({n("teAdded")})</option>
          <option value="teReworded">Reworded ({n("teReworded")})</option>
          <option value="teAligned">
            Scope and sector added ({n("teAligned")})
          </option>
        </select>
        <select
          id="te-sector"
          value={sector}
          onChange={(e) => setSector(e.target.value)}
          className={select}
        >
          <option value="all">All sectors</option>
          {sectors.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
        <input
          id="te-search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search name, definition or AI element"
          className={`${select} min-w-64 flex-1`}
        />
        <span className="text-xs text-gray-02">{shown.length} shown</span>
      </div>
      {error && <p className="text-sm text-pink-03">{error}</p>}
      {isLoading && <p className="text-sm text-gray-02">Loading…</p>}
      {bySector.map(([s, tes]) => (
        <section key={s} className="space-y-3">
          <div className="flex items-baseline gap-2 border-b border-gray-03/60 pb-1.5">
            <h2 className="text-lg font-medium text-gray-01">{s}</h2>
            <span className="text-xs text-gray-02">
              {tes.length} reviewed TEs
            </span>
          </div>
          {tes.map((t) => (
            <TeCard key={t.code} te={t} />
          ))}
        </section>
      ))}
    </div>
  );
}

function RetiredList({ runId }: { runId: string }) {
  const { changes, isLoading, error } = useShadowHandoffChanges(runId);
  const [search, setSearch] = useState("");
  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return changes
      .filter((c) => c.kind === "elementSuperseded")
      .filter(
        (c) => !q || (c.fromElement?.label ?? "").toLowerCase().includes(q),
      )
      .sort((a, b) =>
        (a.fromElement?.label ?? "").localeCompare(b.fromElement?.label ?? ""),
      );
  }, [changes, search]);
  return (
    <div className="space-y-3">
      <input
        id="retired-search"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder="Search AI element"
        className={`${select} w-full`}
      />
      {error && <p className="text-sm text-pink-03">{error}</p>}
      {isLoading && <p className="text-sm text-gray-02">Loading…</p>}
      <div className="divide-y divide-gray-03/60 rounded-xl border border-gray-03">
        {rows.map((c) => (
          <div
            key={c.id}
            className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5"
          >
            <span className="text-sm text-gray-01">
              {c.fromElement?.label ?? c.fromElement?.id}
            </span>
            <span className="text-xs text-gray-02">
              {c.toTe
                ? `stands for ${c.toTe.label ?? c.toTe.code}`
                : "all its commitments were reviewed"}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function ShadowHandoffTab() {
  const {
    runs,
    isLoading: runsLoading,
    error: runsError,
  } = useShadowHandoffRuns();
  const [runId, setRunId] = useState<string | null>(null);
  const run = runs.find((r) => r.runId === runId) ?? runs[0] ?? null;
  const [section, setSection] = useState<Section>("tes");
  const c = run?.counts ?? {};

  const figures: {
    section: Section;
    value: number;
    label: string;
    sub: string;
  }[] = [
    {
      section: "tes",
      value: c.teAdded ?? 0,
      label: "new reviewed TEs",
      sub: "added to the taxonomy",
    },
    {
      section: "tes",
      value: (c.teReworded ?? 0) + (c.teAligned ?? 0),
      label: "reviewed TEs updated",
      sub: `${c.teReworded ?? 0} reworded, ${c.teAligned ?? 0} scope and sector added`,
    },
    {
      section: "commitments",
      value: c.replaced ?? 0,
      label: "of our AI shifts replaced",
      sub: "by the reviewers' associations; our rows are kept",
    },
    {
      section: "retired",
      value: c.elementSuperseded ?? 0,
      label: "AI shadow elements retired",
      sub: "all their commitments were reviewed",
    },
  ];
  const tabs: { id: Section; label: string }[] = [
    { id: "tes", label: "Reviewed TEs" },
    { id: "commitments", label: "Reviewed commitments" },
    { id: "retired", label: "Retired AI elements" },
  ];

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-medium text-gray-01">
          Shadow handoff · step 1
        </h1>
        <p className="max-w-3xl text-sm text-gray-02">
          What importing the reviewers' 9 December delivery did, limited to what
          they reviewed: their shadow TEs, the commitments they linked to them,
          and the AI shadow elements those replace. AI elements the review did
          not cover stay in the Shadow taxonomy list. No shift was moved and
          nothing here needs a decision.
        </p>
      </div>

      {runsError && <p className="text-sm text-pink-03">{runsError}</p>}
      {!runsLoading && runs.length === 0 && (
        <p className="text-sm text-gray-02">Step 1 has not been run yet.</p>
      )}
      {runs.length > 1 && (
        <select
          id="handoff-run"
          value={run?.runId ?? ""}
          onChange={(e) => setRunId(e.target.value)}
          className={select}
        >
          {runs.map((r) => (
            <option key={r.runId} value={r.runId}>
              {r.createdAt ? new Date(r.createdAt).toLocaleString() : r.runId}
            </option>
          ))}
        </select>
      )}

      {run && (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            {figures.map((f) => (
              <button
                key={f.label}
                type="button"
                onClick={() => setSection(f.section)}
                className={`rounded-xl border p-4 text-left transition-colors ${
                  section === f.section
                    ? "border-gray-01 bg-gray-03/30"
                    : "border-gray-03 hover:bg-gray-04/50"
                }`}
              >
                <div className="text-3xl font-medium text-gray-01">
                  {f.value}
                </div>
                <div className="text-sm text-gray-01">{f.label}</div>
                <div className="text-xs text-gray-02">{f.sub}</div>
              </button>
            ))}
          </div>

          <div className="flex flex-wrap gap-1 border-b border-gray-03">
            {tabs.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setSection(t.id)}
                className={`-mb-px border-b-2 px-3 py-2 text-sm ${
                  section === t.id
                    ? "border-gray-01 font-medium text-gray-01"
                    : "border-transparent text-gray-02 hover:text-gray-01"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {section === "tes" && <TeList runId={run.runId} />}
          {section === "commitments" && (
            <div className="space-y-3">
              <p className="max-w-3xl text-sm text-gray-02">
                For each commitment the reviewers looked at: their final TE
                associations and shifts (which count from now on) next to our
                AI's shifts (kept, no longer counted).
              </p>
              <ReviewedList runId={run.runId} />
            </div>
          )}
          {section === "retired" && (
            <div className="space-y-3">
              <p className="max-w-3xl text-sm text-gray-02">
                AI shadow elements whose commitments were all reviewed. Marked
                superseded: they stay in the database, but matching no longer
                reuses them and the Shadow taxonomy list hides them by default.
              </p>
              <RetiredList runId={run.runId} />
            </div>
          )}
        </>
      )}
    </div>
  );
}
