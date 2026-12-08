"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { api, describeApiError, isApiError } from "@/lib/api";
import { ACCEPTED_IMAGE_TYPES, IMAGE_MAX_BYTES } from "@/lib/config";
import { createLatestGuard } from "@/lib/latest";
import { imageProblem, imageProblemMessage } from "@/lib/validation";
import {
  Button,
  ButtonLink,
  Card,
  Field,
  Notice,
} from "@/components/ui/primitives";

const ACCEPT = ACCEPTED_IMAGE_TYPES.join(",");

export function CaptureForm() {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);
  const submitting = useRef(false);
  const guard = useRef(createLatestGuard());

  const [file, setFile] = useState<File | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [error, setError] = useState<{
    message: string;
    sessionExpired: boolean;
  } | null>(null);
  const [pending, setPending] = useState(false);

  // One object URL per selected file; revoked when the file changes or the form unmounts.
  const previewUrl = useMemo(
    () => (file ? URL.createObjectURL(file) : null),
    [file],
  );
  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  useEffect(() => {
    const current = guard.current;
    return () => current.invalidate();
  }, []);

  function choose(candidate: File | undefined) {
    if (!candidate) return;
    setError(null);
    const issue = imageProblem(candidate);
    if (issue) {
      setProblem(imageProblemMessage(issue));
      setFile(null);
      return;
    }
    setProblem(null);
    setFile(candidate);
  }

  function clear() {
    setFile(null);
    setProblem(null);
    setError(null);
    if (inputRef.current) inputRef.current.value = "";
    if (cameraRef.current) cameraRef.current.value = "";
  }

  async function analyze(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!file || submitting.current) return; // one POST per user submission
    submitting.current = true;
    setPending(true);
    setError(null);
    const token = guard.current.next();
    try {
      const jobId = await api.analyze(file);
      if (!guard.current.isCurrent(token)) return;
      router.push(`/jobs/${encodeURIComponent(jobId)}`);
    } catch (err) {
      if (!guard.current.isCurrent(token)) return;
      if (isApiError(err) && err.kind === "aborted") return;
      setError({
        message: describeApiError(err),
        sessionExpired: isApiError(err) && err.kind === "unauthorized",
      });
    } finally {
      submitting.current = false;
      setPending(false);
    }
  }

  return (
    <Card aria-labelledby="capture-heading">
      <h2 id="capture-heading" className="text-xl font-semibold">
        Add a photo of your meal
      </h2>
      <p className="mt-2 text-base text-muted">
        Use a clear, top-down photo in good light. Accepted: JPEG, PNG or WebP,
        up to {IMAGE_MAX_BYTES / (1024 * 1024)} MB.
      </p>

      <form onSubmit={analyze} className="mt-5 flex flex-col gap-5" noValidate>
        <div className="flex flex-col gap-3 sm:flex-row">
          <Field id="meal-photo" label="Choose a photo">
            <input
              ref={inputRef}
              id="meal-photo"
              type="file"
              accept={ACCEPT}
              className="min-h-11 w-full rounded-lg border border-line bg-surface file:mr-3 file:min-h-11 file:rounded-md file:border-0 file:bg-accent-soft file:px-3 file:text-base file:font-medium file:text-ink"
              aria-describedby={problem ? "meal-photo-error" : undefined}
              aria-invalid={problem ? true : undefined}
              onChange={(event) => choose(event.target.files?.[0])}
            />
          </Field>
          <Field id="meal-camera" label="Or take a photo (on phones)">
            <input
              ref={cameraRef}
              id="meal-camera"
              type="file"
              accept="image/*"
              capture="environment"
              className="min-h-11 w-full rounded-lg border border-line bg-surface file:mr-3 file:min-h-11 file:rounded-md file:border-0 file:bg-accent-soft file:px-3 file:text-base file:font-medium file:text-ink"
              onChange={(event) => choose(event.target.files?.[0])}
            />
          </Field>
        </div>
        {problem ? (
          <p
            id="meal-photo-error"
            role="alert"
            className="font-medium text-warning-ink"
          >
            {problem}
          </p>
        ) : null}

        {previewUrl ? (
          <figure className="flex flex-col gap-2">
            {/* Blob preview of the user's own photo. Not sent anywhere until Analyze is pressed. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={previewUrl}
              alt="Preview of the meal photo you selected"
              className="max-h-80 w-full rounded-xl border border-line bg-neutral-bg object-contain"
              data-testid="photo-preview"
            />
            <figcaption className="text-sm text-muted">{file?.name}</figcaption>
          </figure>
        ) : (
          <p className="text-base text-muted">No photo selected yet.</p>
        )}

        {error ? (
          <Notice tone="warning" title="We could not start the analysis">
            <p>{error.message}</p>
            {error.sessionExpired ? (
              <p className="mt-2">
                <ButtonLink href="/sign-in">Sign in again</ButtonLink>
              </p>
            ) : (
              <p className="mt-2">
                Your photo is still selected. You can press Analyze again.
              </p>
            )}
          </Notice>
        ) : null}

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <Button
            type="submit"
            disabled={!file || pending}
            aria-disabled={!file || pending}
          >
            {pending ? "Sending photo…" : "Analyze meal"}
          </Button>
          {file ? (
            <Button variant="secondary" onClick={clear} disabled={pending}>
              Remove photo
            </Button>
          ) : null}
        </div>
      </form>
    </Card>
  );
}
