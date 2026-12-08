"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { api, describeApiError } from "@/lib/api";
import {
  ALLERGEN_GROUPS,
  DIETS,
  type AllergenGroup,
  type Diet,
  type Profile,
  type ProfileInput,
} from "@/lib/contract/schema";
import { ALLERGEN_LABELS } from "@/lib/safety";
import { createLatestGuard } from "@/lib/latest";
import { Button, Card, Notice, Spinner } from "@/components/ui/primitives";
import { cn } from "@/lib/cn";

type LoadState = "loading" | "ready" | "error";
type SaveState =
  | { kind: "idle" }
  | { kind: "saving" }
  | { kind: "saved"; at: string }
  | { kind: "error"; message: string };

function sameInput(a: ProfileInput, b: ProfileInput): boolean {
  return (
    a.training_consent === b.training_consent &&
    a.allergies.length === b.allergies.length &&
    a.allergies.every((x) => b.allergies.includes(x)) &&
    a.diets.length === b.diets.length &&
    a.diets.every((x) => b.diets.includes(x))
  );
}

function toInput(profile: Profile): ProfileInput {
  return {
    allergies: profile.allergies,
    diets: profile.diets,
    training_consent: profile.training_consent,
  };
}

export function ProfileForm() {
  const [loadState, setLoadState] = useState<LoadState>("loading");
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saved, setSaved] = useState<ProfileInput | null>(null);
  const [draft, setDraft] = useState<ProfileInput>({
    allergies: [],
    diets: [],
    training_consent: false,
  });
  const [save, setSave] = useState<SaveState>({ kind: "idle" });
  const saving = useRef(false);
  const loadGuard = useRef(createLatestGuard());

  const dirty = useMemo(
    () => (saved ? !sameInput(saved, draft) : false),
    [saved, draft],
  );

  // Sets state only after the request settles. Callers set "loading" themselves when retrying.
  async function load() {
    const token = loadGuard.current.next();
    try {
      const profile = await api.getProfile();
      if (!loadGuard.current.isCurrent(token)) return;
      setSaved(toInput(profile));
      setDraft(toInput(profile)); // existing stored consent is shown as stored, never reset by a default
      setLoadState("ready");
    } catch (err) {
      if (!loadGuard.current.isCurrent(token)) return;
      setLoadError(describeApiError(err));
      setLoadState("error");
    }
  }

  function retryLoad() {
    setLoadState("loading");
    setLoadError(null);
    void load();
  }

  useEffect(() => {
    // Initial fetch. State is only set once the request settles, never synchronously here.
    // Retry is explicit via retryLoad.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
    const guard = loadGuard.current;
    return () => guard.invalidate();
  }, []);

  // Warn before leaving with unsaved changes.
  useEffect(() => {
    if (!dirty) return;
    const handler = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [dirty]);

  function toggle<T extends string>(list: T[], value: T): T[] {
    return list.includes(value)
      ? list.filter((item) => item !== value)
      : [...list, value];
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving.current) return;
    saving.current = true;
    setSave({ kind: "saving" });
    try {
      const response = await api.saveProfile(draft);
      setSaved(toInput(response));
      setDraft(toInput(response));
      setSave({
        kind: "saved",
        at: new Date().toLocaleTimeString([], {
          hour: "2-digit",
          minute: "2-digit",
        }),
      });
    } catch (err) {
      // Keep the draft so nothing the user typed is lost.
      setSave({
        kind: "error",
        message: `${describeApiError(err)} Your changes are still on this page.`,
      });
    } finally {
      saving.current = false;
    }
  }

  if (loadState === "loading") return <Spinner label="Loading your profile" />;

  if (loadState === "error") {
    return (
      <Notice tone="warning" title="We could not load your profile">
        <p>{loadError}</p>
        <div className="mt-3">
          <Button onClick={retryLoad}>Try again</Button>
        </div>
      </Notice>
    );
  }

  return (
    <form
      onSubmit={onSubmit}
      className="flex flex-col gap-6"
      aria-label="Allergy, diet and training settings"
      noValidate
    >
      <Card aria-labelledby="allergy-legend">
        <fieldset className="flex flex-col gap-3">
          <legend id="allergy-legend" className="text-xl font-semibold">
            Allergies
          </legend>
          <p className="text-base text-muted">
            Tick any allergen you need to be warned about. Photo analysis can
            miss allergens, so always check labels and ingredients yourself.
          </p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {ALLERGEN_GROUPS.map((group: AllergenGroup) => (
              <CheckOption
                key={group}
                id={`allergy-${group}`}
                label={ALLERGEN_LABELS[group] ?? group}
                checked={draft.allergies.includes(group)}
                onChange={() =>
                  setDraft((d) => ({
                    ...d,
                    allergies: toggle(d.allergies, group),
                  }))
                }
              />
            ))}
          </div>
        </fieldset>
      </Card>

      <Card aria-labelledby="diet-legend">
        <fieldset className="flex flex-col gap-3">
          <legend id="diet-legend" className="text-xl font-semibold">
            Diet
          </legend>
          <p className="text-base text-muted">
            Selecting a diet asks FoodSnap to flag items that may not fit it. A
            flag is a warning to check, not proof that a meal complies with your
            diet.
          </p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {DIETS.map((diet: Diet) => (
              <CheckOption
                key={diet}
                id={`diet-${diet}`}
                label={ALLERGEN_LABELS[diet] ?? diet}
                checked={draft.diets.includes(diet)}
                onChange={() =>
                  setDraft((d) => ({ ...d, diets: toggle(d.diets, diet) }))
                }
              />
            ))}
          </div>
        </fieldset>
      </Card>

      <Card aria-labelledby="consent-legend">
        <fieldset className="flex flex-col gap-3">
          <legend id="consent-legend" className="text-xl font-semibold">
            Training use of my corrections
          </legend>
          <CheckOption
            id="consent-training"
            label="Allow my corrections to be used to improve FoodSnap’s models"
            checked={draft.training_consent}
            onChange={() =>
              setDraft((d) => ({ ...d, training_consent: !d.training_consent }))
            }
          />
          <p className="text-base text-muted">
            This is separate from your account. It is off unless you turn it on.
            When you correct a meal, the correction is only kept for training if
            this is on. Turning it off does not stop you from correcting your
            own meals.
          </p>
        </fieldset>
      </Card>

      <div className="sticky bottom-0 -mx-4 border-t border-line bg-surface/95 px-4 py-3 backdrop-blur sm:mx-0 sm:rounded-2xl sm:border">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p
            role="status"
            className={cn(
              "text-base",
              dirty ? "font-medium text-caution-ink" : "text-muted",
            )}
          >
            {save.kind === "saving" ? "Saving…" : null}
            {save.kind === "saved" && !dirty ? `Saved at ${save.at}.` : null}
            {save.kind === "error" ? null : null}
            {save.kind !== "saving" && dirty
              ? "You have unsaved changes."
              : null}
            {save.kind === "idle" && !dirty ? "All changes saved." : null}
          </p>
          <div className="flex gap-3">
            <Button
              variant="secondary"
              disabled={!dirty || save.kind === "saving"}
              onClick={() => saved && setDraft(saved)}
            >
              Discard changes
            </Button>
            <Button
              type="submit"
              disabled={!dirty || save.kind === "saving"}
              aria-disabled={!dirty || save.kind === "saving"}
            >
              Save profile
            </Button>
          </div>
        </div>
        {save.kind === "error" ? (
          <div className="mt-3">
            <Notice tone="warning" title="Profile not saved">
              {save.message}
            </Notice>
          </div>
        ) : null}
      </div>
    </form>
  );
}

function CheckOption({
  id,
  label,
  checked,
  onChange,
}: {
  id: string;
  label: string;
  checked: boolean;
  onChange: () => void;
}) {
  return (
    <label
      htmlFor={id}
      className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border border-line bg-surface px-3 py-2 text-base has-[:checked]:border-primary has-[:checked]:bg-accent-soft"
    >
      <input
        id={id}
        type="checkbox"
        className="size-5 accent-primary"
        checked={checked}
        onChange={onChange}
      />
      <span>{label}</span>
    </label>
  );
}
