"use client";

import { useSyncExternalStore } from "react";

/** CSS media query eşleşmesi. Sunucuda ve ilk çizimde `false` döner. */
export function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const mql = window.matchMedia(query);
      mql.addEventListener("change", onChange);
      return () => mql.removeEventListener("change", onChange);
    },
    () => window.matchMedia(query).matches,
    () => false,
  );
}

/** Tailwind `md` kırılımının altı (768 px) */
export const MOBILE_QUERY = "(max-width: 767.98px)";
