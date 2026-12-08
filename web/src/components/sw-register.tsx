"use client";

import { useEffect } from "react";
import { SERVICE_WORKER_ENABLED } from "@/lib/config";

/**
 * Registers the static-asset service worker in production builds only. It caches the app shell
 * and offline page, never API responses, images or anything under /v1.
 */
export function ServiceWorkerRegistration() {
  useEffect(() => {
    if (!SERVICE_WORKER_ENABLED) return;
    if (!("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {
      // Registration can fail on http or in private modes. The app works without it.
    });
  }, []);
  return null;
}
