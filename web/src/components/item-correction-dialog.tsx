"use client";

import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import { api, describeApiError } from "@/lib/api";
import type { FoodCandidate, Meal, MealItem } from "@/lib/contract/schema";
import { createLatestGuard } from "@/lib/latest";
import { parseGrams, validateItemName } from "@/lib/validation";
import { Button, Field, inputClass, Notice } from "@/components/ui/primitives";

interface Props {
  mealId: string;
  item: MealItem | null;
  onClose: () => void;
  onSaved: (meal: Meal) => void;
}

const SEARCH_DEBOUNCE_MS = 300;

/**
 * Native <dialog> gives focus trapping, Escape handling and focus return to the trigger.
 * The form is keyed by item, so each opening starts from the item's current values.
 * Saving sends only changed fields. The backend reruns matching, nutrition and allergens; this
 * component never calls a vision model and never computes nutrition itself.
 */
export function ItemCorrectionDialog({
  mealId,
  item,
  onClose,
  onSaved,
}: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  // Open or close the native dialog in step with the selected item. No state is set here.
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (item && !dialog.open) {
      dialog.showModal();
      dialog.querySelector<HTMLInputElement>("#correct-name")?.focus();
    } else if (!item && dialog.open) {
      dialog.close();
    }
  }, [item]);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="correct-item-title"
      className="m-auto w-[calc(100%-2rem)] max-w-lg rounded-2xl border border-line bg-surface p-0 text-ink shadow-xl"
      onClose={onClose}
    >
      {item ? (
        <CorrectionForm
          key={item.id}
          mealId={mealId}
          item={item}
          onClose={() => dialogRef.current?.close()}
          onSaved={onSaved}
        />
      ) : null}
    </dialog>
  );
}

function CorrectionForm({
  mealId,
  item,
  onClose,
  onSaved,
}: {
  mealId: string;
  item: MealItem;
  onClose: () => void;
  onSaved: (meal: Meal) => void;
}) {
  const saving = useRef(false);
  const searchGuard = useRef(createLatestGuard());

  const [name, setName] = useState(item.name);
  const [grams, setGrams] = useState(
    item.grams.value === null ? "" : String(item.grams.value),
  );
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<FoodCandidate[]>([]);
  const [searchState, setSearchState] = useState<
    "idle" | "loading" | "done" | "error"
  >("idle");
  const [saveError, setSaveError] = useState<string | null>(null);
  const [nameError, setNameError] = useState<string | null>(null);
  const [gramsError, setGramsError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [candidateNote, setCandidateNote] = useState<string | null>(null);

  const trimmedQuery = query.trim();
  const searchActive = trimmedQuery.length >= 2;
  // Short queries show nothing, without needing to clear state inside an effect.
  const visibleResults = searchActive ? results : [];
  const visibleSearchState = searchActive ? searchState : "idle";

  // Debounced food search. Each query gets a token; responses for older queries are ignored.
  useEffect(() => {
    const guard = searchGuard.current;
    if (!searchActive) {
      guard.invalidate();
      return;
    }
    const token = guard.next();
    const controller = new AbortController();
    const timer = setTimeout(() => {
      setSearchState("loading");
      api
        .searchFoods(trimmedQuery, controller.signal)
        .then((items) => {
          if (!guard.isCurrent(token)) return;
          setResults(items);
          setSearchState("done");
        })
        .catch(() => {
          if (!guard.isCurrent(token)) return;
          setSearchState("error");
        });
    }, SEARCH_DEBOUNCE_MS);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [trimmedQuery, searchActive]);

  useEffect(() => {
    const guard = searchGuard.current;
    return () => guard.invalidate();
  }, []);

  function pickCandidate(candidate: FoodCandidate) {
    setName(candidate.name);
    setNameError(null);
    setCandidateNote(
      `Name set to "${candidate.name}". Saving sends the name only; the backend re-matches it. Choosing a specific database entry is not supported yet.`,
    );
  }

  function moveFocus(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    const options = Array.from(
      event.currentTarget.querySelectorAll<HTMLButtonElement>(
        "button[data-option]",
      ),
    );
    if (options.length === 0) return;
    event.preventDefault();
    const index = options.indexOf(document.activeElement as HTMLButtonElement);
    const next =
      event.key === "ArrowDown"
        ? (index + 1) % options.length
        : index <= 0
          ? options.length - 1
          : index - 1;
    options[next]?.focus();
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving.current) return; // prevents duplicate saves
    const nameProblem = validateItemName(name);
    const gramsResult = parseGrams(grams);
    setNameError(nameProblem);
    setGramsError(gramsResult.ok ? null : gramsResult.message);
    if (nameProblem || !gramsResult.ok) return;

    const input: { name?: string; grams?: number } = {};
    if (name.trim() !== item.name) input.name = name.trim();
    if (item.grams.value === null || gramsResult.value !== item.grams.value)
      input.grams = gramsResult.value;
    if (Object.keys(input).length === 0) {
      onClose();
      return;
    }

    saving.current = true;
    setPending(true);
    setSaveError(null);
    try {
      const meal = await api.correctItem(mealId, item.id, input);
      onSaved(meal);
    } catch (err) {
      setSaveError(
        `${describeApiError(err)} Your changes are not saved yet; your edits are still here.`,
      );
    } finally {
      saving.current = false;
      setPending(false);
    }
  }

  return (
    <form onSubmit={save} className="flex flex-col gap-5 p-5 sm:p-6" noValidate>
      <h2 id="correct-item-title" className="text-xl font-semibold">
        Correct this item
      </h2>

      <Field
        id="correct-name"
        label="Food name"
        error={nameError}
        hint="For example: Chicken curry, or Paneer tikka."
      >
        <input
          id="correct-name"
          className={inputClass}
          value={name}
          aria-invalid={nameError ? true : undefined}
          aria-describedby={
            nameError ? "correct-name-error" : "correct-name-hint"
          }
          disabled={pending}
          autoComplete="off"
          onChange={(event) => {
            setName(event.target.value);
            setCandidateNote(null);
          }}
        />
      </Field>

      <Field
        id="correct-grams"
        label="Weight (grams)"
        error={gramsError}
        hint="Estimated by the photo analysis. Change it if you weighed the food."
      >
        <input
          id="correct-grams"
          className={inputClass}
          inputMode="decimal"
          value={grams}
          aria-invalid={gramsError ? true : undefined}
          aria-describedby={gramsError ? "correct-grams-error" : undefined}
          disabled={pending}
          onChange={(event) => setGrams(event.target.value)}
        />
      </Field>

      <div className="flex flex-col gap-2">
        <Field id="food-search" label="Search the food database">
          <input
            id="food-search"
            type="search"
            className={inputClass}
            value={query}
            placeholder="Type at least two letters"
            disabled={pending}
            autoComplete="off"
            onChange={(event) => setQuery(event.target.value)}
            aria-describedby="food-search-status"
          />
        </Field>
        <p id="food-search-status" role="status" className="text-sm text-muted">
          {visibleSearchState === "loading" ? "Searching…" : null}
          {visibleSearchState === "done" && visibleResults.length === 0
            ? "No matching foods found."
            : null}
          {visibleSearchState === "done" && visibleResults.length > 0
            ? `${visibleResults.length} matching foods. Use the arrow keys to move between them.`
            : null}
          {visibleSearchState === "error"
            ? "Search failed. Try typing again."
            : null}
        </p>
        {visibleResults.length > 0 ? (
          <div
            role="group"
            aria-label="Search results"
            className="flex max-h-56 flex-col gap-1 overflow-y-auto rounded-lg border border-line p-1"
            onKeyDown={moveFocus}
          >
            {visibleResults.map((candidate) => (
              <button
                key={candidate.id}
                type="button"
                data-option
                onClick={() => pickCandidate(candidate)}
                className="flex min-h-11 flex-col items-start rounded-md px-3 py-2 text-left hover:bg-accent-soft"
              >
                <span className="font-medium">{candidate.name}</span>
                <span className="text-sm text-muted">
                  {candidate.descriptor ? `${candidate.descriptor} · ` : ""}
                  {Math.round(candidate.kcal_per_100g)} kcal per 100 g ·{" "}
                  {candidate.dataset}
                </span>
              </button>
            ))}
          </div>
        ) : null}
        {candidateNote ? (
          <p className="text-sm text-muted">{candidateNote}</p>
        ) : null}
      </div>

      {saveError ? (
        <Notice tone="warning" title="Save failed">
          {saveError}
        </Notice>
      ) : null}

      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <Button variant="secondary" onClick={onClose} disabled={pending}>
          Cancel
        </Button>
        <Button type="submit" disabled={pending} aria-disabled={pending}>
          {pending ? "Saving…" : "Save correction"}
        </Button>
      </div>
    </form>
  );
}
