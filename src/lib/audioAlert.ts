/**
 * Audio and vibration alerts for real-time EazyPrint events.
 * Uses Web Audio API oscillator synthesis so it works offline/online with zero external audio assets.
 */

let alarmInterval: any = null;
let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (AudioCtx) {
      audioCtx = new AudioCtx();
    }
  }
  if (audioCtx && audioCtx.state === 'suspended') {
    audioCtx.resume();
  }
  return audioCtx;
}

/**
 * Play a loud, merchant-alert two-tone siren (e.g. 880Hz -> 659Hz)
 */
function playTonePair() {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sawtooth';
    // Frequency ramp for high-urgency merchant alert
    osc.frequency.setValueAtTime(880, now); // A5
    osc.frequency.setValueAtTime(659, now + 0.15); // E5
    osc.frequency.setValueAtTime(880, now + 0.3); // A5
    osc.frequency.setValueAtTime(659, now + 0.45); // E5

    gain.gain.setValueAtTime(0.35, now);
    gain.gain.exponentialRampToValueAtTime(0.01, now + 0.6);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + 0.6);

    // Vibration on supported mobile devices
    if (typeof navigator !== 'undefined' && navigator.vibrate) {
      navigator.vibrate([250, 100, 250, 100, 400]);
    }
  } catch (err) {
    console.warn('Audio playback error:', err);
  }
}

/**
 * Starts repeating loud alarm for shopkeeper until acknowledged
 */
export function startNewOrderAlarm() {
  if (alarmInterval) return;
  playTonePair();
  alarmInterval = setInterval(() => {
    playTonePair();
  }, 1600);
}

/**
 * Stops the repeating alarm
 */
export function stopNewOrderAlarm() {
  if (alarmInterval) {
    clearInterval(alarmInterval);
    alarmInterval = null;
  }
}

/**
 * Play friendly chime for customer order milestones (Accepted, Ready)
 */
export function playChimeSuccess() {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(523.25, now); // C5
    osc.frequency.setValueAtTime(659.25, now + 0.12); // E5
    osc.frequency.setValueAtTime(783.99, now + 0.24); // G5
    osc.frequency.setValueAtTime(1046.5, now + 0.36); // C6

    gain.gain.setValueAtTime(0.25, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.7);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + 0.7);

    if (typeof navigator !== 'undefined' && navigator.vibrate) {
      navigator.vibrate([150, 80, 150]);
    }
  } catch (err) {
    console.warn('Chime playback error:', err);
  }
}

/**
 * Play friendly alert for error/rejection
 */
export function playAlertFailure() {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(370, now);
    osc.frequency.setValueAtTime(293.66, now + 0.2);

    gain.gain.setValueAtTime(0.25, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.5);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + 0.5);

    if (typeof navigator !== 'undefined' && navigator.vibrate) {
      navigator.vibrate([300, 100, 300]);
    }
  } catch (err) {
    console.warn('Chime playback error:', err);
  }
}
