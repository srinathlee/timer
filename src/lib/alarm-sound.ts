/**
 * Warms the audio graph after a user gesture so completion playback is more reliable.
 */
export function primeAudioContext(): void {
  if (typeof window === "undefined") return;
  const AC =
    window.AudioContext ||
    (
      window as unknown as {
        webkitAudioContext: typeof AudioContext;
      }
    ).webkitAudioContext;
  if (!AC) return;
  void getSharedContext(AC).resume();
}

let shared: AudioContext | null = null;

function getSharedContext(AC: typeof AudioContext): AudioContext {
  if (!shared || shared.state === "closed") {
    shared = new AC();
  }
  return shared;
}

function beep(ctx: AudioContext, when: number): void {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = "sine";
  osc.frequency.setValueAtTime(660, when);
  osc.frequency.exponentialRampToValueAtTime(440, when + 0.12);
  gain.gain.setValueAtTime(0.0001, when);
  gain.gain.exponentialRampToValueAtTime(0.11, when + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, when + 0.18);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(when);
  osc.stop(when + 0.2);
}

/**
 * Plays a gentle alarm for exactly five seconds (soft pulsing tones).
 */
export function playFiveSecondAlarm(): Promise<void> {
  return new Promise((resolve) => {
    if (typeof window === "undefined") {
      resolve();
      return;
    }
    const AC =
      window.AudioContext ||
      (
        window as unknown as {
          webkitAudioContext: typeof AudioContext;
        }
      ).webkitAudioContext;
    if (!AC) {
      window.setTimeout(resolve, 5000);
      return;
    }

    const ctx = getSharedContext(AC);
    void ctx.resume().then(() => {
      const t0 = ctx.currentTime;
      const step = 0.42;
      const count = Math.ceil(5 / step);
      for (let i = 0; i < count; i++) {
        beep(ctx, t0 + i * step);
      }
      window.setTimeout(resolve, 5000);
    });
  });
}
