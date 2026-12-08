"use client";

import { useRef, useState } from "react";
import { api, describeApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth/session";
import { clearUserScopedState } from "@/lib/user-state";
import { Button, Card, Notice } from "@/components/ui/primitives";

type Phase =
  | { kind: "idle" }
  | { kind: "submitting" }
  | { kind: "accepted" } // requested; NOT complete. Never shown as finished.
  | { kind: "completed" }
  | { kind: "failed"; message: string };

/**
 * Deletes application data through DELETE /v1/me/data. It does not delete the sign-in account.
 * Completion is shown only when the server says "completed". A timer or a local clear never counts.
 */
export function DeleteDataPanel() {
  const { signOut } = useAuth();
  const [open, setOpen] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [phase, setPhase] = useState<Phase>({ kind: "idle" });
  const dialog = useRef<HTMLDialogElement>(null);
  const busy = useRef(false);

  function openDialog() {
    setConfirmed(false);
    setOpen(true);
    dialog.current?.showModal();
  }

  function closeDialog() {
    if (phase.kind === "submitting") return;
    // Native dialogs return focus to the element that opened them.
    dialog.current?.close();
    setOpen(false);
  }

  async function confirmDelete() {
    if (!confirmed || busy.current) return;
    busy.current = true;
    setPhase({ kind: "submitting" });
    try {
      const result = await api.deleteMyData();
      if (result.status === "completed") {
        clearUserScopedState();
        setPhase({ kind: "completed" });
      } else {
        setPhase({ kind: "accepted" });
      }
      dialog.current?.close();
      setOpen(false);
    } catch (err) {
      setPhase({
        kind: "failed",
        message: `${describeApiError(err)} Nothing has been confirmed as deleted. You can try again.`,
      });
      dialog.current?.close();
      setOpen(false);
    } finally {
      busy.current = false;
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <Card aria-labelledby="delete-scope">
        <h2 id="delete-scope" className="text-xl font-semibold">
          What gets deleted
        </h2>
        <ul className="mt-3 list-disc space-y-2 pl-5 text-base">
          <li>Your saved meals, daily totals and history.</li>
          <li>Your uploaded meal photos that are still stored.</li>
          <li>Your allergy, diet and training-consent settings.</li>
          <li>Corrections you have made to meal results.</li>
        </ul>
        <p className="mt-4 text-base text-muted">
          This deletes FoodSnap application data only. It does not delete your
          sign-in account. Some copies may remain briefly in backups until they
          expire under the team’s retention policy.
        </p>
        <p className="mt-2 text-base text-muted">
          Photo retention policy: not yet published in this build.
        </p>
      </Card>

      {phase.kind === "accepted" ? (
        <Notice tone="info" title="Deletion requested">
          <p>
            We have received your request. It is not finished yet, so we are not
            showing it as complete. Check back later; your data may still be
            visible until deletion completes.
          </p>
        </Notice>
      ) : null}
      {phase.kind === "completed" ? (
        <Notice tone="neutral" title="Your app data has been deleted">
          <p>
            Local copies in this browser were cleared. Your sign-in account
            still exists.
          </p>
          <div className="mt-3">
            <Button variant="secondary" onClick={() => void signOut()}>
              Sign out
            </Button>
          </div>
        </Notice>
      ) : null}
      {phase.kind === "failed" ? (
        <Notice tone="warning" title="Deletion did not complete">
          {phase.message}
        </Notice>
      ) : null}

      <div>
        <Button
          variant="danger"
          onClick={openDialog}
          disabled={phase.kind === "submitting" || phase.kind === "completed"}
        >
          Delete my data…
        </Button>
      </div>

      <dialog
        ref={dialog}
        aria-labelledby="delete-title"
        aria-describedby="delete-desc"
        className="m-auto w-[calc(100%-2rem)] max-w-lg rounded-2xl border border-line bg-surface p-0 text-ink shadow-xl"
        onCancel={(event) => {
          if (phase.kind === "submitting") event.preventDefault();
        }}
        onClose={() => setOpen(false)}
      >
        {open ? (
          <div className="flex flex-col gap-4 p-6">
            <h2 id="delete-title" className="text-xl font-semibold">
              Delete your FoodSnap data?
            </h2>
            <p id="delete-desc" className="text-base">
              This cannot be undone. It removes the data listed on this page
              from FoodSnap. It does not delete your sign-in account.
            </p>
            <label className="flex min-h-11 items-start gap-3 text-base">
              <input
                type="checkbox"
                className="mt-1 size-5 accent-warning-line"
                checked={confirmed}
                onChange={(event) => setConfirmed(event.target.checked)}
              />
              <span>
                I understand this permanently deletes my FoodSnap data.
              </span>
            </label>
            <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
              <Button
                variant="secondary"
                onClick={closeDialog}
                disabled={phase.kind === "submitting"}
              >
                Keep my data
              </Button>
              <Button
                variant="danger"
                onClick={() => void confirmDelete()}
                disabled={!confirmed || phase.kind === "submitting"}
                aria-disabled={!confirmed || phase.kind === "submitting"}
              >
                {phase.kind === "submitting"
                  ? "Requesting deletion…"
                  : "Delete my data"}
              </Button>
            </div>
          </div>
        ) : null}
      </dialog>
    </div>
  );
}
