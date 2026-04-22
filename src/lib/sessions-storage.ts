import type { FocusSession } from "./types";

const STORAGE_KEY = "focus-sessions-v1";

function parseSessions(raw: string | null): FocusSession[] {
  if (!raw) return [];
  try {
    const data = JSON.parse(raw) as unknown;
    if (!Array.isArray(data)) return [];
    return data.filter(isFocusSession).map(normalizeSession);
  } catch {
    return [];
  }
}

function isFocusSession(x: unknown): x is FocusSession {
  if (typeof x !== "object" || x === null) return false;
  const o = x as Record<string, unknown>;
  const hasFocused = o.focused === undefined || typeof o.focused === "boolean";
  const abandonedOk =
    o.abandonedSecondsRemaining === undefined ||
    typeof o.abandonedSecondsRemaining === "number";
  return (
    typeof o.id === "string" &&
    typeof o.savedAt === "string" &&
    typeof o.completedAt === "string" &&
    typeof o.durationMinutes === "number" &&
    typeof o.heading === "string" &&
    typeof o.description === "string" &&
    hasFocused &&
    abandonedOk
  );
}

function normalizeSession(s: FocusSession): FocusSession {
  return {
    ...s,
    focused: s.focused !== false,
    abandonedSecondsRemaining:
      s.focused === false ? s.abandonedSecondsRemaining : undefined,
  };
}

export function loadSessions(): FocusSession[] {
  if (typeof window === "undefined") return [];
  return parseSessions(window.localStorage.getItem(STORAGE_KEY)).sort(
    (a, b) =>
      new Date(b.completedAt).getTime() - new Date(a.completedAt).getTime()
  );
}

export function saveSessions(sessions: FocusSession[]): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(sessions));
}

export function appendSession(session: FocusSession): void {
  const next = [normalizeSession(session), ...loadSessions()];
  saveSessions(next);
}

export function deleteSessionById(id: string): void {
  saveSessions(loadSessions().filter((s) => s.id !== id));
}
