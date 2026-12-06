// Camera-off siren and warning beep, synthesised with Web Audio (no audio files).
// Browsers only allow sound after a user gesture, so primeSiren() is called from the "start test" click.

let ctx: AudioContext | null = null;
let siren: { osc: OscillatorNode; lfo: OscillatorNode; gain: GainNode } | null = null;

function audio(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  ctx ??= new Ctor();
  if (ctx.state === "suspended") void ctx.resume().catch(() => undefined);
  return ctx;
}

export function primeSiren(): void {
  audio();
}

export function isSirenOn(): boolean {
  return siren !== null;
}

/** Rising-and-falling alarm tone until stopSiren() is called. Safe to call repeatedly. */
export function startSiren(): void {
  const ac = audio();
  if (!ac || siren) return;
  const osc = ac.createOscillator();
  const lfo = ac.createOscillator();
  const lfoDepth = ac.createGain();
  const gain = ac.createGain();
  osc.type = "sawtooth";
  osc.frequency.value = 880;
  lfo.type = "sine";
  lfo.frequency.value = 1.4; // sweeps per second
  lfoDepth.gain.value = 360; // 520 Hz <-> 1240 Hz
  lfo.connect(lfoDepth).connect(osc.frequency);
  gain.gain.setValueAtTime(0.0001, ac.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.16, ac.currentTime + 0.08);
  osc.connect(gain).connect(ac.destination);
  osc.start();
  lfo.start();
  siren = { osc, lfo, gain };
}

export function stopSiren(): void {
  if (!siren || !ctx) return;
  const { osc, lfo, gain } = siren;
  siren = null;
  const t = ctx.currentTime;
  gain.gain.cancelScheduledValues(t);
  gain.gain.setTargetAtTime(0.0001, t, 0.03);
  osc.stop(t + 0.2);
  lfo.stop(t + 0.2);
}

/** Short two-tone chime played when a warning is recorded. */
export function warningBeep(): void {
  const ac = audio();
  if (!ac) return;
  [0, 0.16].forEach((offset, i) => {
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = "triangle";
    osc.frequency.value = i ? 660 : 990;
    const t = ac.currentTime + offset;
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.14, t + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
    osc.connect(gain).connect(ac.destination);
    osc.start(t);
    osc.stop(t + 0.16);
  });
}
