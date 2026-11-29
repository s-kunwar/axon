"use client";

import { useEffect, useRef, useState } from "react";

export function useWakeLock(isActive: boolean) {
  const [, setWakeLock] = useState<WakeLockSentinel | null>(null);
  const supported = typeof navigator !== "undefined" && "wakeLock" in navigator;
  const [isWakeLockActive, setIsWakeLockActive] = useState(false);
  const wakeLockRef = useRef<WakeLockSentinel | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function acquire() {
      if (!supported || !isActive || cancelled) return;
      try {
        const sentinel = await navigator.wakeLock.request("screen");
        if (cancelled) {
          await sentinel.release();
          return;
        }
        setWakeLock(sentinel);
        wakeLockRef.current = sentinel;
        setIsWakeLockActive(true);
        sentinel.addEventListener("release", () => setIsWakeLockActive(false), { once: true });
      } catch {
        setIsWakeLockActive(false);
      }
    }

    if (isActive) acquire();
    else if (wakeLockRef.current) {
      void wakeLockRef.current.release();
      wakeLockRef.current = null;
      setWakeLock(null);
      setIsWakeLockActive(false);
    }

    function onVisibilityChange() {
      if (document.visibilityState === "visible" && isActive) void acquire();
    }
    document.addEventListener("visibilitychange", onVisibilityChange);

    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [isActive, supported]);

  useEffect(() => () => {
    if (wakeLockRef.current) void wakeLockRef.current.release();
  }, []);

  return { isWakeLockSupported: supported, isWakeLockActive };
}
