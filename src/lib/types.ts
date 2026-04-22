export type FocusSession = {
  id: string;
  /** When the session was saved (ISO 8601) */
  savedAt: string;
  /** Timer finished at this time, or you ended the session early at this time (ISO 8601) */
  completedAt: string;
  /** Planned block length in minutes */
  durationMinutes: number;
  heading: string;
  description: string;
  /**
   * false = session ended before the timer finished (“didn’t focus” log).
   * Older saved data without this field is treated as true.
   */
  focused: boolean;
  /** Seconds left when the session was abandoned (only when focused is false) */
  abandonedSecondsRemaining?: number;
};
