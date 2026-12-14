/** Quiet, generated sound: room tone, footsteps and soft interface ticks. */

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let noise: AudioBuffer | null = null;
let muted = false;
let lastSwish = 0;

function makeNoise(c: AudioContext, seconds: number, brown: boolean) {
  const buf = c.createBuffer(1, c.sampleRate * seconds, c.sampleRate);
  const d = buf.getChannelData(0);
  let last = 0;
  for (let i = 0; i < d.length; i++) {
    const w = Math.random() * 2 - 1;
    if (brown) {
      last = (last + 0.02 * w) / 1.02;
      d[i] = last * 3.2;
    } else d[i] = w;
  }
  return buf;
}

export const audio = {
  init() {
    if (ctx) {
      if (ctx.state === 'suspended') void ctx.resume();
      return;
    }
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 1;
    master.connect(ctx.destination);
    noise = makeNoise(ctx, 2, false);

    // room tone — low brown noise, gently breathing
    const tone = ctx.createBufferSource();
    tone.buffer = makeNoise(ctx, 6, true);
    tone.loop = true;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 320;
    const g = ctx.createGain();
    g.gain.value = 0.0;
    g.gain.linearRampToValueAtTime(0.05, ctx.currentTime + 3);
    tone.connect(lp).connect(g).connect(master);
    tone.start();

    // distant air through the window
    const air = ctx.createBufferSource();
    air.buffer = makeNoise(ctx, 4, false);
    air.loop = true;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 900;
    bp.Q.value = 0.4;
    const ag = ctx.createGain();
    ag.gain.value = 0.004;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.07;
    const lg = ctx.createGain();
    lg.gain.value = 0.003;
    lfo.connect(lg).connect(ag.gain);
    lfo.start();
    air.connect(bp).connect(ag).connect(master);
    air.start();
  },

  setMuted(m: boolean) {
    muted = m;
    if (master && ctx) master.gain.setTargetAtTime(m ? 0 : 1, ctx.currentTime, 0.08);
  },

  footstep(intensity = 1) {
    if (!ctx || !master || !noise || muted) return;
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = noise;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 520 + Math.random() * 260;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.06 * intensity, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0008, t + 0.13);
    src.connect(f).connect(g).connect(master);
    src.start(t, Math.random() * 1.5, 0.16);

    const o = ctx.createOscillator();
    o.frequency.setValueAtTime(90 + Math.random() * 15, t);
    o.frequency.exponentialRampToValueAtTime(48, t + 0.08);
    const og = ctx.createGain();
    og.gain.setValueAtTime(0.05 * intensity, t);
    og.gain.exponentialRampToValueAtTime(0.0005, t + 0.1);
    o.connect(og).connect(master);
    o.start(t);
    o.stop(t + 0.12);
  },

  tick(kind: 'ui' | 'select' | 'place' | 'fill' | 'soft' = 'ui') {
    if (!ctx || !master || muted) return;
    const t = ctx.currentTime;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    const freq = { ui: 1500, select: 980, place: 330, fill: 520, soft: 740 }[kind];
    o.type = 'sine';
    o.frequency.setValueAtTime(freq, t);
    o.frequency.exponentialRampToValueAtTime(freq * 0.72, t + 0.08);
    const peak = kind === 'ui' ? 0.018 : kind === 'place' ? 0.05 : 0.03;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(peak, t + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0003, t + (kind === 'fill' ? 0.4 : 0.14));
    o.connect(g).connect(master);
    o.start(t);
    o.stop(t + 0.45);
    if (kind === 'fill') this.swish(0.5, true);
  },

  /** Soft bristle / roller sound while painting. */
  swish(amount = 1, force = false) {
    if (!ctx || !master || !noise || muted) return;
    const now = performance.now();
    if (!force && now - lastSwish < 90) return;
    lastSwish = now;
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = noise;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 1800 + Math.random() * 900;
    f.Q.value = 0.8;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.012 * amount, t + 0.03);
    g.gain.linearRampToValueAtTime(0, t + (force ? 0.5 : 0.14));
    src.connect(f).connect(g).connect(master);
    src.start(t, Math.random(), 0.6);
  },
};
