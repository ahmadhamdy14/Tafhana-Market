/**
 * Web Audio helper for Admin new-order alert sounds.
 * - Unlocks AudioContext on the admin's first user interaction (handles browser/iOS autoplay restrictions).
 * - Synthesizes a clear chime without needing external audio files or packages.
 * - Cleans up event listeners and closes AudioContext on logout/unmount.
 */

let audioCtx = null;
let isUnlocked = false;

function getAudioContextClass() {
  if (typeof window === "undefined") return null;
  return window.AudioContext || window.webkitAudioContext || null;
}

function getOrCreateAudioContext() {
  const AudioCtx = getAudioContextClass();
  if (!AudioCtx) return null;

  if (!audioCtx || audioCtx.state === "closed") {
    audioCtx = new AudioCtx();
    isUnlocked = audioCtx.state === "running";
  }

  return audioCtx;
}

function scheduleChimeNotes(ctx) {
  const now = ctx.currentTime;
  // Clear 3-note chime played twice so it is easy to notice
  const notes = [
    { freq: 880, start: 0, duration: 0.16 },      // A5
    { freq: 1174.66, start: 0.14, duration: 0.16 }, // D6
    { freq: 1567.98, start: 0.28, duration: 0.28 }, // G6
    { freq: 880, start: 0.62, duration: 0.16 },     // A5
    { freq: 1174.66, start: 0.76, duration: 0.16 }, // D6
    { freq: 1567.98, start: 0.90, duration: 0.32 }, // G6
  ];

  for (const note of notes) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = "triangle";
    osc.frequency.setValueAtTime(note.freq, now + note.start);

    gain.gain.setValueAtTime(0.0001, now + note.start);
    gain.gain.exponentialRampToValueAtTime(0.35, now + note.start + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + note.start + note.duration);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now + note.start);
    osc.stop(now + note.start + note.duration + 0.02);
  }
}

/**
 * Attach one-time interaction listeners to unlock audio after the admin's first gesture.
 * Returns a cleanup function that removes listeners and closes the AudioContext.
 */
export function initAdminOrderAlertAudio() {
  if (typeof window === "undefined") return () => {};

  const events = ["pointerdown", "keydown", "touchstart", "click"];

  const removeUnlockListeners = () => {
    for (const evt of events) {
      window.removeEventListener(evt, handleFirstInteraction, true);
    }
  };

  const handleFirstInteraction = async () => {
    try {
      const ctx = getOrCreateAudioContext();
      if (!ctx) {
        removeUnlockListeners();
        return;
      }

      if (ctx.state === "suspended") {
        await ctx.resume();
      }

      // Play a silent 1-sample buffer to satisfy strict iOS Safari/WebKit audio unlock
      if (!isUnlocked && ctx.state === "running") {
        const buffer = ctx.createBuffer(1, 1, 22050);
        const source = ctx.createBufferSource();
        source.buffer = buffer;
        source.connect(ctx.destination);
        source.start(0);
        isUnlocked = true;
      }

      if (ctx.state === "running") {
        removeUnlockListeners();
      }
    } catch {
      // Ignore unlock errors; will retry on next interaction if still suspended
    }
  };

  for (const evt of events) {
    window.addEventListener(evt, handleFirstInteraction, { capture: true, passive: true });
  }

  return () => {
    removeUnlockListeners();
    if (audioCtx && audioCtx.state !== "closed") {
      audioCtx.close().catch(() => {});
    }
    audioCtx = null;
    isUnlocked = false;
  };
}

/**
 * Play the noticeable alert chime when a new order arrives.
 */
export async function playNewOrderAlertSound() {
  try {
    const ctx = getOrCreateAudioContext();
    if (!ctx) return;

    if (ctx.state === "suspended") {
      await ctx.resume();
    }

    if (ctx.state === "running") {
      scheduleChimeNotes(ctx);
    }
  } catch {
    // Autoplay may still be blocked until first user interaction
  }
}
