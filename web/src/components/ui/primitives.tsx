import Link from "next/link";
import type { ButtonHTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/cn";

/**
 * Local primitives in the shadcn/ui style (variants plus Tailwind tokens). Kept in one file
 * so the team can later replace them with `npx shadcn add` output without touching feature code.
 */
type Variant = "primary" | "secondary" | "ghost" | "danger";

const VARIANT: Record<Variant, string> = {
  primary:
    "bg-primary text-primary-ink hover:bg-primary-hover disabled:bg-muted disabled:text-paper",
  secondary:
    "border border-line bg-surface text-ink hover:bg-accent-soft disabled:text-muted",
  ghost: "text-ink hover:bg-accent-soft",
  danger: "bg-warning-line text-white hover:bg-warning-ink disabled:opacity-60",
};

export function Button({
  variant = "primary",
  className,
  type = "button",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  return (
    <button
      type={type}
      className={cn(
        "inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-lg px-4 py-2 text-base font-medium transition-colors disabled:cursor-not-allowed",
        VARIANT[variant],
        className,
      )}
      {...props}
    />
  );
}

export function ButtonLink({
  href,
  children,
  variant = "secondary",
}: {
  href: string;
  children: ReactNode;
  variant?: Variant;
}) {
  return (
    <Link
      href={href}
      className={cn(
        "inline-flex min-h-11 items-center justify-center rounded-lg px-4 py-2 text-base font-medium",
        VARIANT[variant],
      )}
    >
      {children}
    </Link>
  );
}

export function Card({
  children,
  className,
  ...rest
}: {
  children: ReactNode;
  className?: string;
  "aria-labelledby"?: string;
}) {
  return (
    <section
      className={cn(
        "rounded-2xl border border-line bg-surface p-5 shadow-sm",
        className,
      )}
      {...rest}
    >
      {children}
    </section>
  );
}

export function PageTitle({
  children,
  description,
}: {
  children: ReactNode;
  description?: ReactNode;
}) {
  return (
    <header className="mb-6">
      <h1 className="text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
        {children}
      </h1>
      {description ? (
        <p className="mt-2 max-w-prose text-base text-muted">{description}</p>
      ) : null}
    </header>
  );
}

export function Field({
  id,
  label,
  hint,
  error,
  children,
}: {
  id: string;
  label: string;
  hint?: string;
  error?: string | null;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-base font-medium text-ink">
        {label}
      </label>
      {children}
      {hint ? (
        <p id={`${id}-hint`} className="text-sm text-muted">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p
          id={`${id}-error`}
          role="alert"
          className="text-sm font-medium text-warning-ink"
        >
          {error}
        </p>
      ) : null}
    </div>
  );
}

export const inputClass =
  "min-h-11 w-full rounded-lg border border-line bg-surface px-3 py-2 text-base text-ink placeholder:text-muted aria-[invalid=true]:border-warning-line";

export function Badge({
  children,
  tone = "neutral",
}: {
  children: ReactNode;
  tone?: "neutral" | "caution" | "warning" | "accent";
}) {
  const tones = {
    neutral: "bg-neutral-bg text-neutral-ink",
    caution: "bg-caution-bg text-caution-ink",
    warning: "bg-warning-bg text-warning-ink",
    accent: "bg-accent-soft text-primary-hover",
  } as const;
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2.5 py-0.5 text-sm font-medium",
        tones[tone],
      )}
    >
      {children}
    </span>
  );
}

/** Status message regions. role=alert interrupts; role=status is polite and used for saves/progress. */
export function Notice({
  tone,
  title,
  children,
  labelledBy,
}: {
  tone: "caution" | "warning" | "neutral" | "info";
  title?: string;
  children?: ReactNode;
  labelledBy?: string;
}) {
  const styles = {
    caution: "border-caution-line bg-caution-bg text-caution-ink",
    warning: "border-warning-line bg-warning-bg text-warning-ink",
    neutral: "border-line bg-neutral-bg text-neutral-ink",
    info: "border-line bg-accent-soft text-ink",
  } as const;
  return (
    <div
      role={tone === "warning" ? "alert" : "status"}
      aria-labelledby={labelledBy}
      className={cn("rounded-xl border-l-4 p-4", styles[tone])}
    >
      {title ? <p className="font-semibold">{title}</p> : null}
      {children ? (
        <div className={cn(title && "mt-1", "text-base")}>{children}</div>
      ) : null}
    </div>
  );
}

export function Spinner({ label }: { label: string }) {
  return (
    <span
      role="status"
      className="inline-flex items-center gap-2 text-base text-muted"
    >
      <span
        aria-hidden="true"
        className="size-4 animate-spin rounded-full border-2 border-line border-t-primary motion-reduce:animate-none"
      />
      {label}
    </span>
  );
}
