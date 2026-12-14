export type BeepKind = "saved" | "duplicate" | "conflict" | "error";

let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const Ctx =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    audioCtx = new Ctx();
  }
  if (audioCtx.state === "suspended") {
    void audioCtx.resume();
  }
  return audioCtx;
}

/**
 * Synthesize a tiny offline scan confirmation tone using Web Audio API.
 * Safe no-op in headless/test environments without Web Audio.
 */
export function playScanBeep(kind: BeepKind): void {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    const freqByKind: Record<BeepKind, number> = {
      saved: 880,
      duplicate: 520,
      conflict: 440,
      error: 240,
    };

    osc.type = kind === "error" || kind === "conflict" ? "triangle" : "sine";
    osc.frequency.setValueAtTime(freqByKind[kind], now);
    if (kind === "saved") {
      osc.frequency.setValueAtTime(1174, now + 0.07);
    }

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.14, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.17);
  } catch {
    // Ignore audio failures silently
  }
}
