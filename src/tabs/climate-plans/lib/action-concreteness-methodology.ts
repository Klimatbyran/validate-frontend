import {
  ACTION_CONCRETENESS_METHOD_VERSION,
  IMPLIED_ONLY_BROADNESS_FACTOR,
  SLOT_WEIGHTS,
} from "./action-concreteness-score";

/** Methodology copy for the Website visuals v2 panel. */
export const ACTION_CONCRETENESS_METHODOLOGY = {
  title: "How we score Climate Plan Clarity",
  shortEn:
    "We assess how specifically each municipality defines measures for its activity shifts: who/what they target, when they apply and how they work. Measures are grouped by each distinct from → to shift (e.g. car → cycling, car → walking) and the most specific measure in each group is scored. The municipal score is the average of those best measures. Framework directness and an experimental combined trim are reported beside it for comparison. None of these numbers measure ambition, climate impact, or likelihood of delivery.",
  whatItMeasures: [
    "How specifically each activity shift is described, judged on its best measure (who / what / when / how).",
    "Whether matched climate-theme links are named in the action’s own words (framework directness), reported beside the primary score.",
    "How many unique actions and distinct activity shifts the extract contains.",
  ],
  whatItDoesNotMeasure: [
    "Whether the plan is ambitious enough.",
    "Whether actions will cut emissions enough, or at all.",
    "Whether a generic “municipality” actor is as good as a named department — binary fill cannot tell that yet.",
    "Whether more actions are better. Repeating vague actions for a shift neither raises nor lowers the score.",
    "PDF extraction quality itself — though extraction failures can make a concrete plan look incomplete.",
  ],
  readingWithOtherKpis:
    "Read the website views together. Targets say where the municipality wants to get to. Climate Plan Clarity answers “how specifically is each shift described?” Emissions coverage answers “how much of local emissions sit in sectors the plan addresses with specific shifts?” Climate Plan Actions is a volume count only. Prefer fewer, well-specified actions in the sectors that emit most over many underspecified lines.",
  weights: SLOT_WEIGHTS,
  impliedFactor: IMPLIED_ONLY_BROADNESS_FACTOR,
  version: ACTION_CONCRETENESS_METHOD_VERSION,
  steps: [
    {
      title: "1. Group actions by activity shift",
      body: "Each extracted action carries the shifts it aims for, written as from → to (e.g. car → cycling, oil → district heating). Every distinct from → to pair (case-insensitive) is its own group; an action can belong to several. Actions with no complete from → to (blank or “none” on either side) are not scored.",
    },
    {
      title: "2. Mark who / what / when / how as present or absent",
      body: "Each field is binary: filled if non-empty and not the placeholder “none”. Important honesty limit: a filled who can be a model paraphrase such as “municipality” even when the plan never named an owner.",
    },
    {
      title: "3. Score each action, requiring an identifiable what",
      body: "Per action: 100 × (0.35·what + 0.25·how + 0.20·who + 0.20·when). If what is empty, the action scores 0 even when who, when, or how are filled.",
    },
    {
      title: "4. Keep the most specific action per shift",
      body: "Within each group the highest-scoring action represents the shift (first in plan order on ties). The municipal figure is the unweighted mean across shifts, so restating the same idea several times does not move the score. Slot bars and the all-slots share are computed over those best actions.",
    },
    {
      title: "5. Report framework directness beside the primary",
      body: "Among actions whose catalogue match was judged explicit vs implied, we report the share that are explicit. This stays outside the primary score and is computed across all actions, not only the best per shift.",
    },
    {
      title: "6. Keep the old combined trim only as a comparison",
      body: "The experimental combined number applies a 0.85 trim to implied-only best actions. It is not the published primary.",
    },
  ],
  caveats: [
    "Extraction quality (OCR, lost table columns for responsibility or timing) can make specific actions look vague — the score can partly reflect document recovery, not only planning style.",
    "Who/what/when/how are model paraphrases, not verbatim quotes.",
    "Shift labels come from the extractor; near-synonyms (e.g. “car” vs “private car”) can split one shift into two groups.",
    "Companion action plans or budgets may hold responsibility and timing that never appear in the scored document.",
    "Clear wording ≠ effective action; vague wording ≠ unambitious plan. Differences of a few points are not meaningful rankings.",
    "Action count is volume, not quality. Do not rank municipalities by how many actions they list.",
  ],
  rejectedAlternatives: [
    "Averaging every action (v2.1) — long lists of repeated vague actions dragged the score down, and duplicates of a specific one pushed it up.",
    "Mean of the model’s intervention_score (1–7) — opaque and hard to reproduce.",
    "Keeping the implied-TEF trim inside the primary score — conflates implementation detail with catalogue match style.",
    "Weighting the specification score by emissions — mixes relevance with wording detail; emissions coverage stays a separate view.",
    "Treating action count as a quality KPI — rewards long lists over targeted, specified actions.",
  ],
} as const;

/** How to read the Website visuals v2 public views together. */
export const WEBSITE_V2_KPI_READING_GUIDE = {
  title: "How to read these figures together",
  shortEn:
    "Targets say where the municipality wants to get to. Emissions coverage and Climate Plan Clarity show how the plan’s actions support that. Specific actions in the sectors that emit most can matter more than a long list of vague ones.",
  points: [
    {
      label: "Targets",
      body: "Net zero: the year the plan says the municipality reaches net-zero or climate-neutral emissions. 2030: the plan’s % reduction for all emissions by 2030 and its base year. Sector-only targets are not shown; whole-area targets are preferred over ones for the municipality’s own operations. Direct targets lead; an enabling target (the municipality creates the conditions rather than reaching it directly) is shown beside it, or tagged when it is the only one.",
    },
    {
      label: "Emissions coverage",
      body: "Share of local emissions in sectors where the plan has at least 2 specific activity shifts. Shows where specific actions exist, not how much they will cut.",
    },
    {
      label: "Climate Plan Clarity",
      body: "How specifically the plan describes each activity shift it aims for (who / what / when / how), scored on the best action per shift. Not a measure of climate impact.",
    },
    {
      label: "Climate Plan Actions",
      body: "Unique climate actions in the plan after near-duplicates are merged. Volume only — more is not automatically better.",
    },
  ],
  coverageMethod: {
    title: "How emissions coverage is calculated",
    steps: [
      "Group local emissions into six sectors: SMHI territorial emissions for the latest year as transport, industry, agriculture & land use, buildings, energy and waste. International aviation and shipping is left out because municipalities cannot steer it. Work machinery and product use are left out because they cannot be reliably linked to one sector (typically around 12% of a municipality’s emissions). The chart shows that share for each municipality as “Not counted”.",
      "Find specific shifts: the same from → to shifts as Climate Plan Clarity. A shift is specific when at least one of its actions says what will actually be done (a concrete what), not only an intention — a deliberately lighter bar than Clarity, so coverage shows where the plan acts rather than how well it is worded. A shift linked to two sectors counts in both.",
      "Mark covered sectors: a sector is covered with at least 2 different specific shifts. A single specific shift is too thin to count as addressing a whole sector.",
      "Add up: the score is the share of six-sector emissions in covered sectors (0–100%). Without emissions data or sector-linked actions it shows as not enough data.",
    ],
    caveats: [
      "Coverage shows where specific actions exist, not how much they will cut or whether they will be delivered.",
      "Industry is included, even though large plants are often governed more by EU emissions trading than by the municipality.",
      "The 2-shift rule and the concrete-what bar are judgement calls; a sector with one specific shift counts as not covered.",
      "Sector links come from the classifier’s gate domain and catalogue matches (explicit and implied), so mis-tagged shifts can move a sector in or out.",
    ],
  },
} as const;

/** Activity-shift categories (Type Balance axes) with a short definition and examples. */
export const ACTIVITY_SHIFT_CATEGORY_GUIDE = {
  title: "Activity shift categories",
  lead: "Each action’s shifts are sorted into one of six categories from the Transition Element Framework. The catalogue shows these categories instead of the raw from → to wording.",
  categories: [
    {
      id: "Type Shift",
      definition:
        "The activity or technology itself is replaced by a lower-carbon one.",
      examples: ["Petrol car → electric car", "Gas boiler → heat pump"],
    },
    {
      id: "Resource Shift",
      definition:
        "The activity stays the same but runs on a lower-carbon fuel or input.",
      examples: [
        "Diesel → biogas in city buses",
        "Oil → wood chips in a heating plant",
      ],
    },
    {
      id: "Utilisation Shift",
      definition:
        "Less of the activity is needed, or it is shared, so it happens less often.",
      examples: [
        "Everyone driving alone → car-sharing",
        "Buying new → repair and reuse",
      ],
    },
    {
      id: "Work Efficiency Shift",
      definition: "Less work is needed to get the same result.",
      examples: [
        "Heating a poorly insulated building → a retrofitted building",
        "Scattered deliveries → coordinated freight routes",
      ],
    },
    {
      id: "Resource Efficiency Shift",
      definition: "Less of a resource is used for each unit of output.",
      examples: [
        "Old street lights → LED street lighting",
        "New building from virgin materials → same building with less concrete and steel",
      ],
    },
    {
      id: "Carbon Shift",
      definition:
        "Carbon is captured, stored or kept in place instead of released.",
      examples: [
        "Waste incineration → incineration with carbon capture and storage",
        "Draining wetlands → restoring them",
      ],
    },
  ],
} as const;
