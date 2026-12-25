/**
 * Lightweight procedural Web Audio synthesizer for optional matchday sound effects.
 * Strictly muted (off) by default; zero external audio binary files required.
 */

let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (!audioCtx) {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return null;
    audioCtx = new Ctx();
  }
  if (audioCtx.state === "suspended") {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

export type MatchSoundEffect =
  | "whistle"
  | "fulltime_whistle"
  | "goal"
  | "woodwork"
  | "card"
  | "near_miss"
  | "click";

interface CrowdBed {
  source: AudioBufferSourceNode;
  filter: BiquadFilterNode;
  gain: GainNode;
}

let activeCrowd: CrowdBed | null = null;

/** Starts a subtle continuous stadium ambience bed that swells dynamically with match momentum. */
export function startCrowdAmbience(enabled: boolean): void {
  if (!enabled || activeCrowd) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const bufferSize = ctx.sampleRate * 3;
  const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  // Softly smoothed pink-ish noise for warm stadium murmur
  let last = 0;
  for (let i = 0; i < bufferSize; i++) {
    const white = Math.random() * 2 - 1;
    last = (last + 0.04 * white) / 1.04;
    data[i] = last * 1.9;
  }

  const source = ctx.createBufferSource();
  source.buffer = buffer;
  source.loop = true;

  const filter = ctx.createBiquadFilter();
  filter.type = "bandpass";
  filter.frequency.setValueAtTime(420, ctx.currentTime);
  filter.Q.value = 0.85;

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.025, ctx.currentTime + 0.6);

  source.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);
  source.start();
  activeCrowd = { source, filter, gain };
}

/** Modulates ambient crowd volume & brightness with match intensity (0..1). */
export function updateCrowdIntensity(intensity: number, enabled: boolean): void {
  if (!enabled) {
    stopCrowdAmbience();
    return;
  }
  if (!activeCrowd) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  const clamped = Math.max(0, Math.min(1, intensity));
  const now = ctx.currentTime;
  activeCrowd.gain.gain.setTargetAtTime(0.02 + clamped * 0.045, now, 0.25);
  activeCrowd.filter.frequency.setTargetAtTime(380 + clamped * 440, now, 0.25);
}

export function stopCrowdAmbience(): void {
  if (!activeCrowd) return;
  try {
    activeCrowd.source.stop();
    activeCrowd.source.disconnect();
    activeCrowd.filter.disconnect();
    activeCrowd.gain.disconnect();
  } catch {
    // Ignore already stopped
  }
  activeCrowd = null;
}

export function playMatchSound(effect: MatchSoundEffect, enabled: boolean): void {
  if (!enabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;

  if (effect === "whistle" || effect === "fulltime_whistle") {
    const bursts = effect === "fulltime_whistle" ? [0, 0.22, 0.48] : [0];
    bursts.forEach((offset, idx) => {
      const dur = effect === "fulltime_whistle" && idx === 2 ? 0.42 : 0.16;
      const osc = ctx.createOscillator();
      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      const gain = ctx.createGain();

      osc.type = "sine";
      osc.frequency.setValueAtTime(2850, now + offset);
      lfo.frequency.setValueAtTime(36, now + offset);
      lfoGain.gain.setValueAtTime(110, now + offset);

      lfo.connect(lfoGain);
      lfoGain.connect(osc.frequency);

      gain.gain.setValueAtTime(0.001, now + offset);
      gain.gain.exponentialRampToValueAtTime(0.08, now + offset + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + offset + dur);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + offset);
      lfo.start(now + offset);
      osc.stop(now + offset + dur + 0.02);
      lfo.stop(now + offset + dur + 0.02);
    });
    return;
  }

  if (effect === "goal" || effect === "near_miss") {
    const isGoal = effect === "goal";
    const dur = isGoal ? 1.4 : 0.7;
    const bufferSize = Math.floor(ctx.sampleRate * dur);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * 0.6;
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(isGoal ? 650 : 900, now);
    filter.frequency.exponentialRampToValueAtTime(isGoal ? 1350 : 480, now + (isGoal ? 0.45 : 0.6));
    if (isGoal) filter.frequency.exponentialRampToValueAtTime(520, now + 1.35);
    filter.Q.value = isGoal ? 1.2 : 1.8;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(isGoal ? 0.14 : 0.08, now + (isGoal ? 0.25 : 0.1));
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur - 0.04);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    noise.start(now);
    noise.stop(now + dur);
    return;
  }

  if (effect === "woodwork") {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(290, now + 0.28);
    gain.gain.setValueAtTime(0.11, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.32);
    return;
  }

  if (effect === "card") {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "square";
    osc.frequency.setValueAtTime(420, now);
    osc.frequency.setValueAtTime(340, now + 0.08);
    gain.gain.setValueAtTime(0.04, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.2);
    return;
  }

  // Subtle UI click
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = "sine";
  osc.frequency.setValueAtTime(760, now);
  gain.gain.setValueAtTime(0.025, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + 0.05);
}
