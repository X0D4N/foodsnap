"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  API_MODE,
  SUPABASE_ANON_KEY,
  SUPABASE_URL,
  liveConfigError,
} from "@/lib/config";
import { setAccessTokenProvider } from "@/lib/api/http";
import { clearUserScopedState } from "@/lib/user-state";

export type SessionStatus = "loading" | "signed-out" | "signed-in";

export interface AuthValue {
  status: SessionStatus;
  userId: string | null;
  email: string | null;
  configError: string | null;
  /** Live: Supabase magic-link email. Mock: sets the demo user. Never accepts a password. */
  signInWithEmail: (
    email: string,
  ) => Promise<{ ok: true } | { ok: false; message: string }>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthValue | null>(null);

const MOCK_USER_KEY = "foodsnap.mockUser";
const MOCK_TOKEN = "mock-access-token";

let supabaseClient: SupabaseClient | null = null;
async function getSupabase(): Promise<SupabaseClient> {
  if (!supabaseClient) {
    // Imported lazily so mock builds and tests never load the Supabase client.
    const { createClient } = await import("@supabase/supabase-js");
    supabaseClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    });
  }
  return supabaseClient;
}

function readMockUser(): string | null {
  try {
    return window.sessionStorage.getItem(MOCK_USER_KEY);
  } catch {
    return null;
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<SessionStatus>("loading");
  const [userId, setUserId] = useState<string | null>(null);
  const [email, setEmail] = useState<string | null>(null);
  // Build-time configuration: derived, not state.
  const configError = liveConfigError();
  const lastUser = useRef<string | null>(null);

  const applyUser = useCallback((id: string | null, mail: string | null) => {
    // Clear user-scoped state whenever the account changes, not only on explicit sign-out.
    if (lastUser.current && lastUser.current !== id) clearUserScopedState();
    lastUser.current = id;
    setUserId(id);
    setEmail(mail);
    setStatus(id ? "signed-in" : "signed-out");
  }, []);

  useEffect(() => {
    if (API_MODE === "mock") {
      setAccessTokenProvider(async () => (readMockUser() ? MOCK_TOKEN : null));
      const mail = readMockUser();
      // Reads browser storage (an external system) once on mount; state is set from that read.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      applyUser(mail ? "mock-user" : null, mail);
      return;
    }

    if (configError) {
      setStatus("signed-out");
      return;
    }

    let unsubscribe: (() => void) | undefined;
    let cancelled = false;
    getSupabase().then(async (client) => {
      if (cancelled) return;
      setAccessTokenProvider(async () => {
        const { data } = await client.auth.getSession();
        return data.session?.access_token ?? null;
      });
      const { data } = await client.auth.getSession();
      applyUser(
        data.session?.user.id ?? null,
        data.session?.user.email ?? null,
      );
      const listener = client.auth.onAuthStateChange((_event, session) => {
        applyUser(session?.user.id ?? null, session?.user.email ?? null);
      });
      unsubscribe = () => listener.data.subscription.unsubscribe();
    });
    return () => {
      cancelled = true;
      unsubscribe?.();
    };
  }, [applyUser, configError]);

  const signInWithEmail = useCallback(
    async (address: string) => {
      const trimmed = address.trim();
      if (API_MODE === "mock") {
        try {
          window.sessionStorage.setItem(
            MOCK_USER_KEY,
            trimmed || "demo@example.test",
          );
        } catch {
          return {
            ok: false as const,
            message:
              "Browser storage is blocked, so demo sign-in cannot be saved.",
          };
        }
        applyUser("mock-user", trimmed || "demo@example.test");
        return { ok: true as const };
      }
      if (liveConfigError())
        return { ok: false as const, message: liveConfigError() ?? "" };
      const client = await getSupabase();
      const { error } = await client.auth.signInWithOtp({
        email: trimmed,
        options: { emailRedirectTo: `${window.location.origin}/` },
      });
      if (error)
        return {
          ok: false as const,
          message:
            "We could not send the sign-in link. Check the address and try again.",
        };
      return { ok: true as const };
    },
    [applyUser],
  );

  const signOut = useCallback(async () => {
    if (API_MODE === "mock") {
      try {
        window.sessionStorage.removeItem(MOCK_USER_KEY);
      } catch {
        // Nothing to remove.
      }
    } else if (!liveConfigError()) {
      const client = await getSupabase();
      await client.auth.signOut();
    }
    clearUserScopedState();
    lastUser.current = null;
    setUserId(null);
    setEmail(null);
    setStatus("signed-out");
  }, []);

  const value = useMemo<AuthValue>(
    () => ({ status, userId, email, configError, signInWithEmail, signOut }),
    [status, userId, email, configError, signInWithEmail, signOut],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error("useAuth must be used inside AuthProvider");
  return value;
}
