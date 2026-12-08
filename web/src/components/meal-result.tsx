"use client";

import { useMemo, useState } from "react";
import type { Measure, Meal, MealItem } from "@/lib/contract/schema";
import { formatMeasure, type MeasureView } from "@/lib/format";
import { matchLabel, safetyView, type SafetyView } from "@/lib/safety";
import { Badge, Card, Notice } from "@/components/ui/primitives";
import { PhotoOverlay, type OverlayItem } from "@/components/photo-overlay";
import { ItemCorrectionDialog } from "@/components/item-correction-dialog";
import { cn } from "@/lib/cn";

const STAGE_LABEL: Record<string, string> = {
  identify: "Identifying dishes",
  segment: "Outlines of each item",
  portion: "Portion estimate",
  match: "Nutrition database match",
  allergen: "Allergen check",
};

const STAGE_STATUS: Record<string, string> = {
  skipped: "did not run",
  fallback: "used a fallback",
  failed: "failed",
};

const STAGE_EFFECT: Record<string, string> = {
  segment:
    "The photo has no outlines. The item list and numbers are still shown.",
  portion:
    "Weights are the photo analysis estimates without the portion correction.",
  match: "Some items may not be matched to a database entry.",
  allergen: "Allergen warnings may be incomplete.",
};

interface Props {
  meal: Meal;
  onMealChange: (meal: Meal) => void;
}

/** Meal totals, safety, degraded stages, overlay and editable items. Values come only from the API. */
export function MealResult({ meal, onMealChange }: Props) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editing, setEditing] = useState<MealItem | null>(null);

  const safety = useMemo(() => safetyView(meal.safety), [meal.safety]);
  const degraded = meal.stages.filter((stage) => stage.status !== "ok");
  const overlayItems: OverlayItem[] = meal.items.map((item, index) => ({
    id: item.id,
    label: index + 1,
    name: item.name,
    mask: item.mask,
  }));
  const hasOverlay =
    meal.image?.url &&
    overlayItems.some((item) => item.mask && item.mask.points.length >= 3);

  return (
    <div className="flex flex-col gap-6" data-testid="meal-result">
      <Card aria-labelledby="totals-heading">
        <h2 id="totals-heading" className="text-xl font-semibold">
          Meal total
        </h2>
        <p className="mt-1 text-sm text-muted">
          Estimates from the photo, matched to food databases.
        </p>
        <dl className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-4">
          <Stat
            label="Energy"
            view={formatMeasure(meal.totals.kcal, "kcal")}
            testId="total-kcal"
          />
          <Stat
            label="Protein"
            view={formatMeasure(meal.totals.protein_g, "g")}
          />
          <Stat
            label="Carbohydrate"
            view={formatMeasure(meal.totals.carbs_g, "g")}
          />
          <Stat label="Fat" view={formatMeasure(meal.totals.fat_g, "g")} />
        </dl>
      </Card>

      {degraded.length > 0 ? (
        <Notice tone="caution" title="Some steps did not run in full">
          <ul className="mt-1 list-disc space-y-1 pl-5">
            {degraded.map((stage) => (
              <li key={stage.name}>
                {STAGE_LABEL[stage.name] ?? stage.name}:{" "}
                {STAGE_STATUS[stage.status] ?? stage.status}.{" "}
                {STAGE_EFFECT[stage.name] ?? ""}
              </li>
            ))}
          </ul>
        </Notice>
      ) : null}

      <SafetyPanel view={safety} />

      <Card aria-labelledby="photo-heading">
        <h2 id="photo-heading" className="text-xl font-semibold">
          Photo
        </h2>
        <div className="mt-4">
          {meal.image?.url ? (
            <PhotoOverlay
              url={meal.image.url}
              width={meal.image.width}
              height={meal.image.height}
              alt={`Your meal photo with ${meal.items.length} item${meal.items.length === 1 ? "" : "s"} listed below`}
              items={overlayItems}
              selectedId={selectedId}
              onSelect={setSelectedId}
            />
          ) : (
            <p className="text-base text-muted">
              The photo is not available for this result. The item list and
              numbers still apply.
            </p>
          )}
          {meal.image?.url && !hasOverlay ? (
            <p className="mt-3 text-sm text-muted">
              Outlines are not available for this photo. The item list below is
              complete.
            </p>
          ) : null}
        </div>
      </Card>

      <section aria-labelledby="items-heading" className="flex flex-col gap-3">
        <h2 id="items-heading" className="text-xl font-semibold">
          Items ({meal.items.length})
        </h2>
        {meal.items.length === 0 ? (
          <Notice tone="neutral" title="No food items were found">
            Try a clearer photo, or correct the result yourself once items are
            available.
          </Notice>
        ) : null}
        <ol className="flex flex-col gap-3">
          {meal.items.map((item, index) => (
            <ItemRow
              key={item.id}
              item={item}
              label={index + 1}
              selected={selectedId === item.id}
              onSelect={() => setSelectedId(item.id)}
              onEdit={() => setEditing(item)}
            />
          ))}
        </ol>
      </section>

      <ItemCorrectionDialog
        mealId={meal.id}
        item={editing}
        onClose={() => setEditing(null)}
        onSaved={(updated) => {
          onMealChange(updated);
          setEditing(null);
        }}
      />
    </div>
  );
}

function Stat({
  label,
  view,
  testId,
}: {
  label: string;
  view: MeasureView;
  testId?: string;
}) {
  return (
    <div className="rounded-xl bg-paper p-3">
      <dt className="text-sm text-muted">{label}</dt>
      <dd
        className="mt-1 text-2xl font-semibold tracking-tight"
        data-testid={testId}
      >
        {view.primary}
      </dd>
      <dd
        className={cn("mt-1 text-sm", view.range ? "text-muted" : "text-muted")}
      >
        {view.range ?? (view.available ? "No range supplied" : "")}
      </dd>
    </div>
  );
}

function SafetyPanel({ view }: { view: SafetyView }) {
  const tone =
    view.tone === "warning"
      ? "warning"
      : view.tone === "caution"
        ? "caution"
        : "neutral";
  return (
    <section
      aria-labelledby="safety-heading"
      data-testid="safety-panel"
      data-tone={view.tone}
    >
      <Notice tone={tone} labelledBy="safety-heading" title={undefined}>
        <h2 id="safety-heading" className="font-semibold">
          {view.title}
        </h2>
        <p className="mt-1">{view.body}</p>
        {view.matches.length > 0 ? (
          <ul className="mt-2 list-disc space-y-1 pl-5">
            {view.matches.map((match, index) => (
              <li key={`${match.item_id}-${match.key}-${index}`}>
                {matchLabel(match)}
              </li>
            ))}
          </ul>
        ) : null}
        <p className="mt-2 text-sm">
          Assistive warning only. Not medical advice and not a guarantee of
          safety.
        </p>
      </Notice>
    </section>
  );
}

function ItemRow({
  item,
  label,
  selected,
  onSelect,
  onEdit,
}: {
  item: MealItem;
  label: number;
  selected: boolean;
  onSelect: () => void;
  onEdit: () => void;
}) {
  const grams = formatMeasure(item.grams, "g");
  const kcal = formatMeasure(item.nutrition.kcal, "kcal");
  const protein = formatMeasure(item.nutrition.protein_g, "g");
  const carbs = formatMeasure(item.nutrition.carbs_g, "g");
  const fat = formatMeasure(item.nutrition.fat_g, "g");

  return (
    <li
      className={cn(
        "rounded-2xl border bg-surface p-4 shadow-sm",
        selected ? "border-ink ring-2 ring-ink/20" : "border-line",
      )}
      data-testid="meal-item"
      data-item-id={item.id}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <button
          type="button"
          aria-pressed={selected}
          onClick={onSelect}
          className="flex min-h-11 min-w-0 flex-1 items-start gap-3 text-left"
        >
          <span
            aria-hidden="true"
            className={cn(
              "flex size-7 shrink-0 items-center justify-center rounded-full border text-sm font-bold",
              selected
                ? "border-ink bg-ink text-white"
                : "border-ink bg-white text-ink",
            )}
          >
            {label}
          </span>
          <span className="min-w-0">
            <span className="block text-lg font-semibold">{item.name}</span>
            <span className="block text-sm text-muted">
              Estimated {grams.primary}
              {grams.range ? ` (${grams.range})` : ""}
            </span>
          </span>
        </button>
        <button
          type="button"
          onClick={onEdit}
          className="min-h-11 rounded-lg border border-line px-3 text-base font-medium hover:bg-accent-soft"
        >
          Correct<span className="sr-only"> {item.name}</span>
        </button>
      </div>

      <dl className="mt-3 grid grid-cols-2 gap-3 text-base sm:grid-cols-4">
        <Macro label="Energy" view={kcal} />
        <Macro label="Protein" view={protein} />
        <Macro label="Carbs" view={carbs} />
        <Macro label="Fat" view={fat} />
      </dl>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        {item.user_corrected ? (
          <Badge tone="accent">Corrected by you</Badge>
        ) : null}
        <MatchStatus item={item} />
        {item.classification_confidence ? (
          <Badge>
            Identification confidence: {item.classification_confidence}
          </Badge>
        ) : null}
      </div>

      {item.visible_ingredients.length > 0 ? (
        <p className="mt-3 text-base">
          <span className="font-semibold">Seen in the photo:</span>{" "}
          {item.visible_ingredients.join(", ")}
        </p>
      ) : null}
      {item.hidden_ingredients.length > 0 ? (
        <div className="mt-2 text-base">
          <p className="font-semibold">Possibly hidden (inferred, not seen):</p>
          <ul className="mt-1 list-disc pl-5 text-muted">
            {item.hidden_ingredients.map((hidden) => (
              <li key={hidden.name}>
                {hidden.name}{" "}
                <span className="text-sm">
                  (confidence: {hidden.confidence})
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </li>
  );
}

function Macro({ label, view }: { label: string; view: MeasureView }) {
  return (
    <div>
      <dt className="text-sm text-muted">{label}</dt>
      <dd className="font-medium">{view.primary}</dd>
      {view.range ? <dd className="text-sm text-muted">{view.range}</dd> : null}
    </div>
  );
}

function MatchStatus({ item }: { item: MealItem }) {
  if (item.match.status === "confident" && item.match.source) {
    return <Badge>Database match: {item.match.source.name}</Badge>;
  }
  if (item.match.status === "needs_confirmation") {
    return (
      <Badge tone="caution">
        Please confirm
        {item.match.source ? `: closest is ${item.match.source.name}` : ""}
      </Badge>
    );
  }
  return (
    <Badge tone="caution">
      No database match. Search to choose one with Correct.
    </Badge>
  );
}

export function measureIsMissing(measure: Measure | null | undefined): boolean {
  return !measure || measure.value === null;
}
