'use client';

import { useEffect, useState, useRef, useCallback } from 'react';

interface UseIdleTimeoutOptions {
  enabled?: boolean;
  idleTimeoutMinutes?: number;
  warningSeconds?: number;
  onTimeout: () => void;
  onExtend?: () => void;
}

const LAST_ACTIVITY_STORAGE_KEY = 'irm_last_activity_at';

export function useIdleTimeout({
  enabled = true,
  idleTimeoutMinutes = 30,
  warningSeconds = 60,
  onTimeout,
  onExtend,
}: UseIdleTimeoutOptions) {
  const [isWarning, setIsWarning] = useState(false);
  const [secondsRemaining, setSecondsRemaining] = useState(warningSeconds);
  const lastActivityRef = useRef<number>(Date.now());
  const timedOutRef = useRef<boolean>(false);
  const onTimeoutRef = useRef(onTimeout);
  const onExtendRef = useRef(onExtend);

  useEffect(() => {
    onTimeoutRef.current = onTimeout;
  }, [onTimeout]);

  useEffect(() => {
    onExtendRef.current = onExtend;
  }, [onExtend]);

  const syncActivity = useCallback((ts: number) => {
    lastActivityRef.current = ts;
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem(LAST_ACTIVITY_STORAGE_KEY, String(ts));
      } catch {
        // Ignore storage quota issues
      }
    }
  }, []);

  const resetActivity = useCallback(() => {
    const now = Date.now();
    timedOutRef.current = false;
    syncActivity(now);
    setIsWarning(false);
    setSecondsRemaining(warningSeconds);
    if (onExtendRef.current) {
      onExtendRef.current();
    }
  }, [syncActivity, warningSeconds]);

  // Listen to user activity events (throttled at 1.5s) and cross-tab localStorage sync
  useEffect(() => {
    if (!enabled) return;

    const nowInit = Date.now();
    syncActivity(nowInit);
    timedOutRef.current = false;

    let lastRecorded = 0;
    const handleUserActivity = () => {
      const now = Date.now();
      if (now - lastRecorded > 1500) {
        lastRecorded = now;
        if (!isWarning && !timedOutRef.current) {
          syncActivity(now);
        }
      }
    };

    const handleStorageSync = (e: StorageEvent) => {
      if (e.key === LAST_ACTIVITY_STORAGE_KEY && e.newValue) {
        const parsed = Number(e.newValue);
        if (!Number.isNaN(parsed) && parsed > lastActivityRef.current) {
          lastActivityRef.current = parsed;
          if (isWarning) {
            setIsWarning(false);
            setSecondsRemaining(warningSeconds);
          }
        }
      }
    };

    const events = ['mousemove', 'mousedown', 'keydown', 'touchstart', 'scroll', 'click'];
    events.forEach((evt) => window.addEventListener(evt, handleUserActivity, { passive: true }));
    window.addEventListener('storage', handleStorageSync);

    return () => {
      events.forEach((evt) => window.removeEventListener(evt, handleUserActivity));
      window.removeEventListener('storage', handleStorageSync);
    };
  }, [enabled, isWarning, syncActivity, warningSeconds]);

  // Periodic 1-second check
  useEffect(() => {
    if (!enabled) {
      setIsWarning(false);
      return;
    }

    const safeIdleMinutes = Math.max(1, idleTimeoutMinutes);
    const idleTimeoutMs = safeIdleMinutes * 60 * 1000;
    const safeWarningMs = Math.min(Math.max(10, warningSeconds) * 1000, idleTimeoutMs - 1000);
    const warningThresholdMs = idleTimeoutMs - safeWarningMs;

    const intervalId = setInterval(() => {
      if (timedOutRef.current) return;

      // Also check cross-tab timestamp
      if (typeof window !== 'undefined') {
        const stored = Number(localStorage.getItem(LAST_ACTIVITY_STORAGE_KEY) || '0');
        if (stored > lastActivityRef.current) {
          lastActivityRef.current = stored;
        }
      }

      const elapsed = Date.now() - lastActivityRef.current;

      if (elapsed >= idleTimeoutMs) {
        timedOutRef.current = true;
        setIsWarning(false);
        clearInterval(intervalId);
        onTimeoutRef.current();
      } else if (elapsed >= warningThresholdMs) {
        setIsWarning(true);
        const rem = Math.max(1, Math.ceil((idleTimeoutMs - elapsed) / 1000));
        setSecondsRemaining(rem);
      } else if (isWarning) {
        setIsWarning(false);
      }
    }, 1000);

    return () => clearInterval(intervalId);
  }, [enabled, idleTimeoutMinutes, warningSeconds, isWarning]);

  return {
    isWarning,
    secondsRemaining,
    resetActivity,
  };
}
