// Feedback for the checkout scanner: two short tones, a vibration on
// devices that support it, and a per-browser preference for sound.
//
// Everything here is best-effort. A blocked AudioContext or a browser
// without vibration must never get in the way of billing a customer.

const SOUND_KEY = "retailflow_scan_sound";

type AudioContextCtor = typeof AudioContext;

let context: AudioContext | null = null;

function audioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;

  const Ctor: AudioContextCtor | undefined =
    window.AudioContext ??
    (
      window as unknown as {
        webkitAudioContext?: AudioContextCtor;
      }
    ).webkitAudioContext;

  if (!Ctor) return null;

  if (!context) {
    context = new Ctor();
  }

  if (context.state === "suspended") {
    void context.resume();
  }

  return context;
}

export type ScanFeedbackKind = "success" | "error";

export function isScanSoundEnabled(): boolean {
  try {
    return window.localStorage.getItem(SOUND_KEY) !== "off";
  } catch {
    return true;
  }
}

export function setScanSoundEnabled(enabled: boolean): void {
  try {
    window.localStorage.setItem(SOUND_KEY, enabled ? "on" : "off");
  } catch {
    // Storage can be blocked. The toggle still works for this session.
  }
}

function tone(
  ctx: AudioContext,
  frequency: number,
  start: number,
  duration: number,
  type: OscillatorType,
  volume: number
): void {
  const oscillator = ctx.createOscillator();
  const gain = ctx.createGain();

  oscillator.type = type;
  oscillator.frequency.value = frequency;

  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(volume, start + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);

  oscillator.connect(gain);
  gain.connect(ctx.destination);

  oscillator.start(start);
  oscillator.stop(start + duration + 0.02);
}

export function playScanFeedback(kind: ScanFeedbackKind): void {
  try {
    if (kind === "error") {
      navigator.vibrate?.([60, 50, 60]);
    } else {
      navigator.vibrate?.(25);
    }
  } catch {
    // Vibration is optional everywhere.
  }

  if (!isScanSoundEnabled()) return;

  const ctx = audioContext();

  if (!ctx) return;

  const start = ctx.currentTime + 0.01;

  try {
    if (kind === "success") {
      // Two quick rising notes: "added", without being shrill.
      tone(ctx, 880, start, 0.08, "sine", 0.09);
      tone(ctx, 1320, start + 0.07, 0.1, "sine", 0.07);
    } else {
      tone(ctx, 220, start, 0.16, "square", 0.06);
      tone(ctx, 165, start + 0.14, 0.2, "square", 0.05);
    }
  } catch {
    // Some browsers throw when the context is not allowed to start.
  }
}
