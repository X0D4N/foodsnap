"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { API_MODE } from "@/lib/config";
import { useAuth } from "@/lib/auth/session";
import {
  Button,
  Card,
  Field,
  inputClass,
  Notice,
} from "@/components/ui/primitives";

/** Email sign-in only (magic link). No password fields exist in this app. */
export function SignInForm() {
  const router = useRouter();
  const { signInWithEmail, configError, status } = useAuth();
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const trimmed = email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      setError("Enter a valid email address.");
      return;
    }
    setPending(true);
    setError(null);
    const result = await signInWithEmail(trimmed);
    setPending(false);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    if (API_MODE === "mock") {
      router.push("/");
      return;
    }
    setSentTo(trimmed);
  }

  if (status === "signed-in") {
    return (
      <Card>
        <p className="text-base">You are signed in.</p>
        <div className="mt-3">
          <Button onClick={() => router.push("/")}>Go to snap a meal</Button>
        </div>
      </Card>
    );
  }

  if (configError) {
    return (
      <Notice tone="warning" title="Sign-in is not available">
        {configError}
      </Notice>
    );
  }

  if (sentTo) {
    return (
      <Notice tone="info" title="Check your email">
        <p>
          We sent a sign-in link to{" "}
          <span className="font-medium">{sentTo}</span>. Open it on this device
          to continue. If it does not arrive, check your spam folder or try
          again.
        </p>
      </Notice>
    );
  }

  return (
    <Card aria-labelledby="sign-in-title">
      <h2 id="sign-in-title" className="text-xl font-semibold">
        Sign in with email
      </h2>
      <p className="mt-2 text-base text-muted">
        We will email you a sign-in link. There is no password to remember.
      </p>
      <form onSubmit={submit} className="mt-5 flex flex-col gap-4" noValidate>
        <Field id="sign-in-email" label="Email address" error={error}>
          <input
            id="sign-in-email"
            type="email"
            autoComplete="email"
            inputMode="email"
            className={inputClass}
            value={email}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? "sign-in-email-error" : undefined}
            onChange={(event) => setEmail(event.target.value)}
          />
        </Field>
        <div>
          <Button type="submit" disabled={pending} aria-disabled={pending}>
            {pending
              ? "Sending…"
              : API_MODE === "mock"
                ? "Continue as demo user"
                : "Email me a sign-in link"}
          </Button>
        </div>
      </form>
    </Card>
  );
}
