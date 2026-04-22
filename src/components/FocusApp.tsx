"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { playFiveSecondAlarm, primeAudioContext } from "@/lib/alarm-sound";
import {
  appendSession,
  deleteSessionById,
  loadSessions,
} from "@/lib/sessions-storage";
import type { FocusSession } from "@/lib/types";

type Tab = "timer" | "dashboard";

const PRESETS = [10, 60, 70] as const;

function formatClock(totalSeconds: number): string {
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

function formatWhen(iso: string): { date: string; time: string } {
  const d = new Date(iso);
  return {
    date: new Intl.DateTimeFormat(undefined, {
      weekday: "short",
      month: "short",
      day: "numeric",
      year: "numeric",
    }).format(d),
    time: new Intl.DateTimeFormat(undefined, {
      hour: "numeric",
      minute: "2-digit",
    }).format(d),
  };
}

function newId(): string {
  if (typeof crypto !== "undefined" && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

export function FocusApp() {
  const [tab, setTab] = useState<Tab>("timer");
  const [durationMinutes, setDurationMinutes] = useState(25);
  const [heading, setHeading] = useState("");
  const [phase, setPhase] = useState<"idle" | "running" | "alarm" | "reflect">(
    "idle"
  );
  const [remainingSeconds, setRemainingSeconds] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [description, setDescription] = useState("");
  const [abandonOpen, setAbandonOpen] = useState(false);
  const [abandonNote, setAbandonNote] = useState("");
  const completedAtRef = useRef<string | null>(null);
  const tickRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const endAtRef = useRef<number>(0);
  const [activeBlockMinutes, setActiveBlockMinutes] = useState(25);

  const [sessions, setSessions] = useState<FocusSession[]>(() =>
    loadSessions()
  );

  const refreshSessions = useCallback(() => {
    setSessions(loadSessions());
  }, []);

  const clearTick = useCallback(() => {
    if (tickRef.current) {
      clearInterval(tickRef.current);
      tickRef.current = null;
    }
  }, []);

  const beginTick = useCallback(() => {
    clearTick();
    tickRef.current = setInterval(() => {
      const left = Math.max(
        0,
        Math.ceil((endAtRef.current - Date.now()) / 1000)
      );
      setRemainingSeconds(left);
      if (left <= 0) {
        clearTick();
        setIsPaused(false);
        completedAtRef.current = new Date().toISOString();
        setPhase("alarm");
      }
    }, 250);
  }, [clearTick]);

  useEffect(() => {
    return () => clearTick();
  }, [clearTick]);

  const startTimer = () => {
    const mins = Math.min(24 * 60, Math.max(1, Math.round(durationMinutes)));
    setDurationMinutes(mins);
    setActiveBlockMinutes(mins);
    primeAudioContext();
    completedAtRef.current = null;
    const totalSec = mins * 60;
    endAtRef.current = Date.now() + totalSec * 1000;
    setRemainingSeconds(totalSec);
    setIsPaused(false);
    setPhase("running");
    beginTick();
  };

  const pauseTimer = () => {
    if (phase !== "running" || isPaused) return;
    clearTick();
    setIsPaused(true);
  };

  const resumeTimer = () => {
    if (phase !== "running" || !isPaused) return;
    endAtRef.current = Date.now() + remainingSeconds * 1000;
    setIsPaused(false);
    beginTick();
  };

  const openAbandonPrompt = () => {
    setAbandonNote("");
    setAbandonOpen(true);
  };

  const cancelAbandonPrompt = useCallback(() => {
    setAbandonOpen(false);
    setAbandonNote("");
  }, []);

  const confirmAbandonSession = () => {
    clearTick();
    const endedAt = new Date().toISOString();
    const secondsLeft = Math.max(0, remainingSeconds);
    const session: FocusSession = {
      id: newId(),
      savedAt: endedAt,
      completedAt: endedAt,
      durationMinutes: activeBlockMinutes,
      heading: heading.trim() || "Untitled session",
      description:
        abandonNote.trim() ||
        "Ended the session early; no extra details were added.",
      focused: false,
      abandonedSecondsRemaining: secondsLeft,
    };
    appendSession(session);
    refreshSessions();
    setAbandonOpen(false);
    setAbandonNote("");
    setPhase("idle");
    setIsPaused(false);
    setHeading("");
    setDescription("");
    setTab("dashboard");
  };

  useEffect(() => {
    if (!abandonOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") cancelAbandonPrompt();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [abandonOpen, cancelAbandonPrompt]);

  useEffect(() => {
    if (phase !== "alarm") return;

    let cancelled = false;
    (async () => {
      await playFiveSecondAlarm();
      if (!cancelled) {
        setPhase("reflect");
        setDescription("");
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [phase]);

  const saveReflection = () => {
    const completedAt = completedAtRef.current ?? new Date().toISOString();
    const session: FocusSession = {
      id: newId(),
      savedAt: new Date().toISOString(),
      completedAt,
      durationMinutes: activeBlockMinutes,
      heading: heading.trim() || "Untitled session",
      description: description.trim(),
      focused: true,
    };
    appendSession(session);
    refreshSessions();
    setPhase("idle");
    setHeading("");
    setDescription("");
    setTab("dashboard");
  };

  const onDelete = (id: string) => {
    if (!window.confirm("Remove this focus session from your dashboard?")) {
      return;
    }
    deleteSessionById(id);
    refreshSessions();
  };

  return (
    <div className="mx-auto flex min-h-full w-full max-w-3xl flex-col px-4 pb-16 pt-10 sm:px-6 sm:pt-14">
      <header className="mb-10 flex flex-col gap-6 border-b border-zinc-800 pb-8">
        <div>
          <p className="text-xs font-medium uppercase tracking-[0.2em] text-zinc-500">
            Personal focus
          </p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight text-zinc-50 sm:text-4xl">
            Timer &amp; dashboard
          </h1>
          <p className="mt-3 max-w-xl text-sm leading-relaxed text-zinc-400">
            Run a timed block, hear a short signal when it ends, then capture
            what you did. Everything stays on this device.
          </p>
        </div>

        <nav
          className="flex gap-1 rounded-xl bg-zinc-900/80 p-1 ring-1 ring-zinc-800"
          aria-label="Primary"
        >
          <button
            type="button"
            onClick={() => setTab("timer")}
            className={`flex-1 rounded-lg px-4 py-2.5 text-sm font-medium transition ${
              tab === "timer"
                ? "bg-zinc-100 text-zinc-950 shadow-sm"
                : "text-zinc-400 hover:text-zinc-200"
            }`}
          >
            Timer
          </button>
          <button
            type="button"
            onClick={() => setTab("dashboard")}
            className={`flex-1 rounded-lg px-4 py-2.5 text-sm font-medium transition ${
              tab === "dashboard"
                ? "bg-zinc-100 text-zinc-950 shadow-sm"
                : "text-zinc-400 hover:text-zinc-200"
            }`}
          >
            Dashboard
            {sessions.length > 0 ? (
              <span className="ml-2 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-zinc-800 px-1.5 text-[10px] font-semibold text-zinc-300">
                {sessions.length}
              </span>
            ) : null}
          </button>
        </nav>
      </header>

      {tab === "timer" ? (
        <section className="flex flex-col gap-8" aria-labelledby="timer-title">
          <h2 id="timer-title" className="sr-only">
            Focus timer
          </h2>

          {phase === "idle" && (
            <div className="space-y-8">
              <div className="rounded-2xl border border-zinc-800 bg-zinc-900/40 p-6 sm:p-8">
                <label className="block text-sm font-medium text-zinc-300">
                  Session title
                </label>
                <input
                  type="text"
                  value={heading}
                  onChange={(e) => setHeading(e.target.value)}
                  placeholder="e.g. Deep work on proposal"
                  className="mt-2 w-full rounded-xl border border-zinc-700 bg-zinc-950 px-4 py-3 text-base text-zinc-100 placeholder:text-zinc-600 outline-none ring-zinc-500/40 transition focus:border-zinc-500 focus:ring-2"
                />
              </div>

              <div className="rounded-2xl border border-zinc-800 bg-zinc-900/40 p-6 sm:p-8">
                <p className="text-sm font-medium text-zinc-300">Duration</p>
                <p className="mt-1 text-xs text-zinc-500">
                  Quick presets or set any length in minutes.
                </p>
                <div className="mt-4 flex flex-wrap gap-2">
                  {PRESETS.map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setDurationMinutes(m)}
                      className={`rounded-full border px-4 py-2 text-sm font-medium transition ${
                        durationMinutes === m
                          ? "border-zinc-100 bg-zinc-100 text-zinc-950"
                          : "border-zinc-700 text-zinc-300 hover:border-zinc-500 hover:text-zinc-50"
                      }`}
                    >
                      {m} min
                    </button>
                  ))}
                </div>
                <div className="mt-6 flex items-end gap-4">
                  <div className="flex-1">
                    <label
                      htmlFor="custom-minutes"
                      className="text-xs font-medium uppercase tracking-wider text-zinc-500"
                    >
                      Custom (minutes)
                    </label>
                    <input
                      id="custom-minutes"
                      type="number"
                      min={1}
                      max={24 * 60}
                      value={durationMinutes}
                      onChange={(e) =>
                        setDurationMinutes(Number(e.target.value) || 1)
                      }
                      className="mt-2 w-full rounded-xl border border-zinc-700 bg-zinc-950 px-4 py-3 text-base text-zinc-100 outline-none ring-zinc-500/40 transition focus:border-zinc-500 focus:ring-2"
                    />
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={startTimer}
                className="w-full rounded-2xl bg-zinc-100 py-4 text-center text-base font-semibold text-zinc-950 shadow-sm transition hover:bg-white active:scale-[0.99]"
              >
                Start focus
              </button>
            </div>
          )}

          {phase === "running" && (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-zinc-800 bg-gradient-to-b from-zinc-900/80 to-zinc-950 px-6 py-16 text-center">
              <p className="text-xs font-medium uppercase tracking-[0.25em] text-zinc-500">
                {isPaused ? "Paused" : "In progress"}
              </p>
              <p className="mt-4 line-clamp-2 max-w-md text-lg text-zinc-300">
                {heading.trim() || "Untitled session"}
              </p>
              <p
                className={`mt-10 font-mono text-6xl font-medium tabular-nums tracking-tight sm:text-7xl ${
                  isPaused ? "text-zinc-500" : "text-zinc-50"
                }`}
                aria-live="polite"
              >
                {formatClock(remainingSeconds)}
              </p>
              <p className="mt-4 text-sm text-zinc-500">
                {activeBlockMinutes} minute block
              </p>
              <div className="mt-10 flex w-full max-w-xs flex-col gap-3 sm:max-w-sm sm:flex-row sm:justify-center">
                <button
                  type="button"
                  onClick={isPaused ? resumeTimer : pauseTimer}
                  className="rounded-xl border border-zinc-600 bg-zinc-900/80 py-3 text-sm font-semibold text-zinc-100 transition hover:border-zinc-400 hover:bg-zinc-800"
                >
                  {isPaused ? "Resume" : "Pause"}
                </button>
                <button
                  type="button"
                  onClick={openAbandonPrompt}
                  className="rounded-xl border border-red-900/50 bg-red-950/30 py-3 text-sm font-semibold text-red-200/95 transition hover:border-red-800/70 hover:bg-red-950/50"
                >
                  Delete
                </button>
              </div>
            </div>
          )}

          {abandonOpen && phase === "running" ? (
            <div
              className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-4 sm:items-center"
              role="dialog"
              aria-modal="true"
              aria-labelledby="abandon-title"
            >
              <button
                type="button"
                className="absolute inset-0 cursor-default"
                aria-label="Close dialog"
                onClick={cancelAbandonPrompt}
              />
              <div className="relative z-10 w-full max-w-md rounded-2xl border border-red-900/40 bg-zinc-950 p-6 shadow-2xl sm:p-8">
                <h3
                  id="abandon-title"
                  className="text-lg font-semibold text-red-100"
                >
                  End this session early?
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-red-200/80">
                  This will be saved to your dashboard as{" "}
                  <span className="font-semibold text-red-100">
                    didn&apos;t focus
                  </span>
                  . What happened instead of staying on task?
                </p>
                <textarea
                  value={abandonNote}
                  onChange={(e) => setAbandonNote(e.target.value)}
                  rows={4}
                  placeholder="e.g. Got pulled into messages, felt tired, switched tasks…"
                  className="mt-4 w-full resize-y rounded-xl border border-red-900/35 bg-red-950/20 px-4 py-3 text-sm text-zinc-100 placeholder:text-red-300/35 outline-none ring-red-500/25 transition focus:border-red-800/60 focus:ring-2"
                />
                <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
                  <button
                    type="button"
                    onClick={cancelAbandonPrompt}
                    className="rounded-xl border border-zinc-700 px-5 py-3 text-sm font-medium text-zinc-300 transition hover:border-zinc-500 hover:text-zinc-50"
                  >
                    Keep focusing
                  </button>
                  <button
                    type="button"
                    onClick={confirmAbandonSession}
                    className="rounded-xl bg-red-600 px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-red-500"
                  >
                    Save to dashboard
                  </button>
                </div>
              </div>
            </div>
          ) : null}

          {phase === "alarm" && (
            <div
              className="flex flex-col items-center justify-center rounded-2xl border border-zinc-700 bg-zinc-900/60 px-6 py-20 text-center"
              role="status"
              aria-live="assertive"
            >
              <span className="relative flex h-16 w-16">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-zinc-400 opacity-25" />
                <span className="relative inline-flex h-16 w-16 items-center justify-center rounded-full bg-zinc-200 text-lg font-semibold text-zinc-900">
                  !
                </span>
              </span>
              <p className="mt-8 text-xl font-semibold text-zinc-50">
                Time is up
              </p>
              <p className="mt-2 max-w-sm text-sm text-zinc-400">
                Playing a five-second tone. Next, you can describe what you
                accomplished in this block.
              </p>
            </div>
          )}

          {phase === "reflect" && (
            <div className="space-y-6 rounded-2xl border border-zinc-800 bg-zinc-900/40 p-6 sm:p-8">
              <div>
                <p className="text-xs font-medium uppercase tracking-[0.2em] text-zinc-500">
                  Reflection
                </p>
                <h3 className="mt-2 text-xl font-semibold text-zinc-50">
                  What did you do in this time?
                </h3>
                <p className="mt-1 text-sm text-zinc-500">
                  Saved with date, clock time, and your original title.
                </p>
              </div>
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                rows={5}
                placeholder="Short notes on your progress, outcomes, or next steps…"
                className="w-full resize-y rounded-xl border border-zinc-700 bg-zinc-950 px-4 py-3 text-base text-zinc-100 placeholder:text-zinc-600 outline-none ring-zinc-500/40 transition focus:border-zinc-500 focus:ring-2"
              />
              <div className="flex flex-col gap-3 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={() => {
                    setPhase("idle");
                    setDescription("");
                  }}
                  className="rounded-xl border border-zinc-700 px-5 py-3 text-sm font-medium text-zinc-300 transition hover:border-zinc-500 hover:text-zinc-50"
                >
                  Skip saving
                </button>
                <button
                  type="button"
                  onClick={saveReflection}
                  className="rounded-xl bg-zinc-100 px-5 py-3 text-sm font-semibold text-zinc-950 transition hover:bg-white"
                >
                  Save to dashboard
                </button>
              </div>
            </div>
          )}
        </section>
      ) : (
        <Dashboard
          sessions={sessions}
          onDelete={onDelete}
          onEmptyCta={() => setTab("timer")}
        />
      )}
    </div>
  );
}

function Dashboard({
  sessions,
  onDelete,
  onEmptyCta,
}: {
  sessions: FocusSession[];
  onDelete: (id: string) => void;
  onEmptyCta: () => void;
}) {
  const [viewing, setViewing] = useState<FocusSession | null>(null);

  useEffect(() => {
    if (!viewing) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setViewing(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [viewing]);

  if (sessions.length === 0) {
    return (
      <section
        className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-zinc-800 bg-zinc-900/20 px-6 py-20 text-center"
        aria-labelledby="dash-empty"
      >
        <h2 id="dash-empty" className="text-lg font-semibold text-zinc-200">
          No sessions yet
        </h2>
        <p className="mt-2 max-w-sm text-sm text-zinc-500">
          Finish a timer, save a reflection, or end a session early—entries show
          up here as dated cards.
        </p>
        <button
          type="button"
          onClick={onEmptyCta}
          className="mt-8 rounded-full border border-zinc-600 px-5 py-2.5 text-sm font-medium text-zinc-200 transition hover:border-zinc-400 hover:text-white"
        >
          Go to timer
        </button>
      </section>
    );
  }

  return (
    <section className="space-y-6" aria-labelledby="dash-title">
      <div className="flex items-end justify-between gap-4">
        <div>
          <h2
            id="dash-title"
            className="text-lg font-semibold text-zinc-100 sm:text-xl"
          >
            Your focus log
          </h2>
          <p className="mt-1 text-sm text-zinc-500">
            Newest sessions first. Stored locally in your browser.
          </p>
        </div>
      </div>

      <ul className="grid gap-4 sm:grid-cols-2">
        {sessions.map((s) => {
          const when = formatWhen(s.completedAt);
          const missed = s.focused === false;
          return (
            <li
              key={s.id}
              className={`flex flex-col rounded-2xl border p-5 shadow-sm ring-1 ${
                missed
                  ? "border-red-900/45 bg-gradient-to-b from-red-950/35 to-zinc-950/90 ring-red-950/50"
                  : "border-zinc-800 bg-zinc-900/50 ring-zinc-800/60"
              }`}
            >
              {missed ? (
                <p className="inline-flex w-fit items-center rounded-full border border-red-900/50 bg-red-950/50 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide text-red-200">
                  Didn&apos;t focus
                </p>
              ) : null}
              <p
                className={`text-xs font-medium uppercase tracking-wider ${
                  missed ? "mt-3 text-red-200/70" : "text-zinc-500"
                }`}
              >
                {when.date}
              </p>
              <p
                className={`mt-1 text-sm ${
                  missed ? "text-red-100/80" : "text-zinc-400"
                }`}
              >
                {when.time}
              </p>
              <h3
                className={`mt-3 line-clamp-2 text-base font-semibold ${
                  missed ? "text-red-50" : "text-zinc-50"
                }`}
              >
                {s.heading}
              </h3>
              <p
                className={`mt-2 text-sm ${
                  missed ? "text-red-200/75" : "text-zinc-500"
                }`}
              >
                {missed
                  ? `${s.durationMinutes} min planned · stopped with ${formatClock(
                      s.abandonedSecondsRemaining ?? 0
                    )} left`
                  : `${s.durationMinutes} min focus`}
              </p>
              <div className="mt-5 flex gap-2">
                <button
                  type="button"
                  onClick={() => setViewing(s)}
                  className="flex-1 rounded-xl border border-zinc-700 bg-zinc-950/60 py-2.5 text-sm font-medium text-zinc-200 transition hover:border-zinc-500 hover:text-white"
                >
                  View
                </button>
                <button
                  type="button"
                  onClick={() => onDelete(s.id)}
                  className="rounded-xl border border-zinc-800 px-3 py-2.5 text-sm font-medium text-zinc-500 transition hover:border-zinc-600 hover:text-zinc-200"
                  aria-label={`Delete session ${s.heading}`}
                >
                  Delete
                </button>
              </div>
            </li>
          );
        })}
      </ul>

      {viewing ? (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-4 sm:items-center"
          role="dialog"
          aria-modal="true"
          aria-labelledby="session-dialog-title"
        >
          <button
            type="button"
            className="absolute inset-0 cursor-default"
            aria-label="Close dialog"
            onClick={() => setViewing(null)}
          />
          <div className="relative z-10 w-full max-w-lg rounded-2xl border border-zinc-700 bg-zinc-950 p-6 shadow-2xl sm:p-8">
            <button
              type="button"
              onClick={() => setViewing(null)}
              className="absolute right-4 top-4 rounded-lg p-2 text-zinc-500 transition hover:bg-zinc-900 hover:text-zinc-200"
              aria-label="Close"
            >
              <span aria-hidden>×</span>
            </button>
            <p className="text-xs font-medium uppercase tracking-[0.2em] text-zinc-500">
              Session detail
            </p>
            <h3
              id="session-dialog-title"
              className="mt-2 pr-10 text-xl font-semibold text-zinc-50"
            >
              {viewing.heading}
            </h3>
            {viewing.focused === false ? (
              <div className="mt-4 rounded-xl border border-red-900/45 bg-red-950/35 px-4 py-3 text-sm text-red-100">
                <p className="font-semibold text-red-50">Didn&apos;t focus</p>
                <p className="mt-1 text-xs leading-relaxed text-red-200/85">
                  This block was ended before the timer finished. Details you
                  entered are below.
                </p>
              </div>
            ) : null}
            <dl className="mt-6 space-y-4 text-sm">
              <div>
                <dt className="text-zinc-500">Date</dt>
                <dd className="mt-1 font-medium text-zinc-100">
                  {formatWhen(viewing.completedAt).date}
                </dd>
              </div>
              <div>
                <dt className="text-zinc-500">
                  {viewing.focused === false
                    ? "Time session ended"
                    : "Time completed"}
                </dt>
                <dd className="mt-1 font-medium text-zinc-100">
                  {formatWhen(viewing.completedAt).time}
                </dd>
              </div>
              <div>
                <dt className="text-zinc-500">Saved to log</dt>
                <dd className="mt-1 font-medium text-zinc-100">
                  {formatWhen(viewing.savedAt).date}{" "}
                  <span className="text-zinc-400">
                    {formatWhen(viewing.savedAt).time}
                  </span>
                </dd>
              </div>
              <div>
                <dt className="text-zinc-500">Planned focus length</dt>
                <dd className="mt-1 font-medium text-zinc-100">
                  {viewing.durationMinutes} minutes
                </dd>
              </div>
              {viewing.focused === false ? (
                <div>
                  <dt className="text-zinc-500">Time remaining when stopped</dt>
                  <dd className="mt-1 font-mono font-medium text-red-100/95">
                    {formatClock(viewing.abandonedSecondsRemaining ?? 0)}
                  </dd>
                </div>
              ) : null}
              <div>
                <dt className="text-zinc-500">
                  {viewing.focused === false
                    ? "What happened instead"
                    : "What you noted"}
                </dt>
                <dd
                  className={`mt-3 whitespace-pre-wrap rounded-xl border p-4 ${
                    viewing.focused === false
                      ? "border-red-900/40 bg-red-950/25 text-red-50/95"
                      : "border-zinc-800 bg-zinc-900/80 text-zinc-200"
                  }`}
                >
                  {viewing.description || (
                    <span
                      className={
                        viewing.focused === false
                          ? "text-red-300/60"
                          : "text-zinc-600"
                      }
                    >
                      No description saved.
                    </span>
                  )}
                </dd>
              </div>
            </dl>
            <button
              type="button"
              onClick={() => setViewing(null)}
              className="mt-8 w-full rounded-xl bg-zinc-100 py-3 text-sm font-semibold text-zinc-950 transition hover:bg-white"
            >
              Close
            </button>
          </div>
        </div>
      ) : null}
    </section>
  );
}
