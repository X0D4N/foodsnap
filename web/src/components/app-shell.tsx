"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSyncExternalStore, type ReactNode } from "react";
import { API_MODE } from "@/lib/config";
import { useAuth } from "@/lib/auth/session";
import { DISCLAIMER } from "@/lib/safety";
import {
  DEFAULT_SCENARIO,
  readScenario,
  subscribeScenario,
  writeScenario,
} from "@/lib/mock-scenario";
import { SCENARIOS } from "@/lib/fixtures/meals";
import {
  Button,
  ButtonLink,
  Card,
  Notice,
  Spinner,
} from "@/components/ui/primitives";
import { cn } from "@/lib/cn";

const NAV = [
  { href: "/", label: "Snap a meal" },
  { href: "/history", label: "History" },
  { href: "/profile", label: "Profile" },
  { href: "/privacy", label: "Privacy" },
];

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { status, email, signOut, configError } = useAuth();

  return (
    <div className="flex min-h-dvh flex-1 flex-col">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-surface focus:px-4 focus:py-2 focus:shadow"
      >
        Skip to main content
      </a>
      {API_MODE === "mock" ? <DemoBanner /> : null}
      <header className="border-b border-line bg-surface pt-[env(safe-area-inset-top)]">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <Link
            href="/"
            className="text-lg font-semibold tracking-tight text-primary-hover"
          >
            FoodSnap AI
          </Link>
          <nav aria-label="Main" className="flex flex-wrap items-center gap-1">
            {NAV.map((item) => {
              const current =
                item.href === "/"
                  ? pathname === "/"
                  : pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={current ? "page" : undefined}
                  className={cn(
                    "inline-flex min-h-11 items-center rounded-lg px-3 text-base",
                    current
                      ? "bg-accent-soft font-semibold text-primary-hover"
                      : "text-ink hover:bg-accent-soft",
                  )}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>
          <div className="flex items-center gap-2 text-sm text-muted">
            {status === "loading" ? <Spinner label="Checking sign-in" /> : null}
            {status === "signed-in" ? (
              <>
                <span
                  className="hidden max-w-[12rem] truncate sm:inline"
                  title={email ?? undefined}
                >
                  {email}
                </span>
                <Button variant="secondary" onClick={() => void signOut()}>
                  Sign out
                </Button>
              </>
            ) : null}
            {status === "signed-out" && !configError ? (
              <ButtonLink href="/sign-in" variant="primary">
                Sign in
              </ButtonLink>
            ) : null}
          </div>
        </div>
      </header>
      <main
        id="main"
        className="mx-auto w-full max-w-5xl flex-1 px-4 py-6 sm:px-6 sm:py-8 pb-[max(1.5rem,env(safe-area-inset-bottom))]"
      >
        {configError && status !== "loading" ? (
          <div className="mb-6">
            <Notice tone="warning" title="This build is not fully configured">
              {configError} Analysis and sign-in are unavailable until it is
              fixed.
            </Notice>
          </div>
        ) : null}
        {children}
      </main>
      <footer className="border-t border-line bg-surface">
        <p className="mx-auto max-w-5xl px-4 py-4 text-sm text-muted sm:px-6">
          {DISCLAIMER}
        </p>
      </footer>
    </div>
  );
}

/** Always-visible demo marker in mock builds. Results from mock mode must never look real. */
function DemoBanner() {
  const scenario = useSyncExternalStore(
    subscribeScenario,
    readScenario,
    () => DEFAULT_SCENARIO,
  );

  return (
    <div
      className="border-b border-caution-line bg-caution-bg px-4 py-2 text-sm text-caution-ink"
      data-testid="demo-banner"
    >
      <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-4 gap-y-2">
        <span className="font-semibold">Demo data (mock API)</span>
        <span>
          Results are synthetic and are not an analysis of your photo.
        </span>
        <label className="flex items-center gap-2">
          <span>Scenario</span>
          <select
            className="min-h-9 rounded-md border border-line bg-surface px-2 text-sm text-ink"
            value={scenario}
            onChange={(event) => writeScenario(event.target.value)}
          >
            {SCENARIOS.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
        </label>
      </div>
    </div>
  );
}

/** Route-level UI gate. It is not a security boundary: the backend verifies every request. */
export function RequireSession({ children }: { children: ReactNode }) {
  const { status, configError } = useAuth();
  if (status === "loading") {
    return (
      <div className="py-12">
        <Spinner label="Checking your sign-in" />
      </div>
    );
  }
  if (configError) {
    return (
      <Card>
        <p className="text-base">
          Sign-in is not available in this build, so this page cannot load your
          data.
        </p>
      </Card>
    );
  }
  if (status === "signed-out") {
    return (
      <Card aria-labelledby="sign-in-needed">
        <h2 id="sign-in-needed" className="text-xl font-semibold">
          Sign in to continue
        </h2>
        <p className="mt-2 text-base text-muted">
          Your meals, photos and allergy profile are private to your account.
        </p>
        <div className="mt-4">
          <ButtonLink href="/sign-in" variant="primary">
            Go to sign-in
          </ButtonLink>
        </div>
      </Card>
    );
  }
  return <>{children}</>;
}
