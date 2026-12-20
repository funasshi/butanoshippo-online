"use client";
// 効果音はすべて Web Audio で合成（音声ファイル不要）

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let muted = false;

if (typeof window !== "undefined") {
  muted = localStorage.getItem("bt:muted") === "1";
}

function ac(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (!ctx) {
    const C = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!C) return null;
    // 効果音は「環境音」扱い: iPhone のマナーモードでは鳴らさず、裏で流れている音楽も止めない（Safari 17+ の Audio Session API）
    const session = (navigator as unknown as { audioSession?: { type: string } }).audioSession;
    if (session) {
      try {
        session.type = "ambient";
      } catch {
        /* 非対応なら無視 */
      }
    }
    ctx = new C();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.55;
    master.connect(ctx.destination);
  }
  if (ctx.state !== "running") void ctx.resume().catch(() => {});
  return ctx;
}

/**
 * ユーザー操作の中で AudioContext を起こす。
 * iOS は操作中に音を1つ鳴らさないと解禁されないことがあるので、無音を1サンプル再生する。
 */
export function unlockAudio() {
  const c = ac();
  if (!c) return;
  const src = c.createBufferSource();
  src.buffer = c.createBuffer(1, 1, c.sampleRate);
  src.connect(c.destination);
  src.start(0);
}

// どこをタップしても音を解禁する。アプリ切替などで止まった（suspended / interrupted）場合も次の操作で復帰させる
if (typeof window !== "undefined") {
  const onGesture = () => {
    if (!ctx || ctx.state !== "running") unlockAudio();
  };
  for (const ev of ["pointerdown", "touchend", "keydown"]) window.addEventListener(ev, onGesture, { capture: true, passive: true });
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible" && ctx && ctx.state !== "running") void ctx.resume().catch(() => {});
  });
}

export function isMuted() {
  return muted;
}

export function setMuted(m: boolean) {
  muted = m;
  localStorage.setItem("bt:muted", m ? "1" : "0");
  if (master && ctx) master.gain.setTargetAtTime(m ? 0 : 0.55, ctx.currentTime, 0.02);
}

function noiseBuffer(c: AudioContext, seconds: number) {
  const buf = c.createBuffer(1, Math.floor(c.sampleRate * seconds), c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return buf;
}

function env(g: GainNode, t: number, peak: number, attack: number, decay: number) {
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
}

function tone(freq: number, t: number, dur: number, type: OscillatorType = "sine", peak = 0.3, slideTo?: number) {
  const c = ac();
  if (!c || !master) return;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  env(g, t, peak, 0.008, dur);
  o.connect(g).connect(master);
  o.start(t);
  o.stop(t + dur + 0.05);
}

function swish(t: number, dur = 0.12, freq = 3000, peak = 0.35) {
  const c = ac();
  if (!c || !master) return;
  const src = c.createBufferSource();
  src.buffer = noiseBuffer(c, dur + 0.05);
  const bp = c.createBiquadFilter();
  bp.type = "bandpass";
  bp.frequency.setValueAtTime(freq, t);
  bp.frequency.exponentialRampToValueAtTime(freq * 0.4, t + dur);
  bp.Q.value = 0.9;
  const g = c.createGain();
  env(g, t, peak, 0.01, dur);
  src.connect(bp).connect(g).connect(master);
  src.start(t);
}

/** ぶたの鳴き声っぽいグラント */
function grunt(t: number, base: number, dur: number) {
  const c = ac();
  if (!c || !master) return;
  const o = c.createOscillator();
  o.type = "sawtooth";
  o.frequency.setValueAtTime(base * 1.25, t);
  o.frequency.linearRampToValueAtTime(base * 1.6, t + dur * 0.35);
  o.frequency.exponentialRampToValueAtTime(base * 0.8, t + dur);
  // ガラガラ感のための振幅変調
  const lfo = c.createOscillator();
  lfo.frequency.value = 38;
  const lfoGain = c.createGain();
  lfoGain.gain.value = 0.5;
  const am = c.createGain();
  am.gain.value = 0.5;
  lfo.connect(lfoGain).connect(am.gain);
  const f1 = c.createBiquadFilter();
  f1.type = "bandpass";
  f1.frequency.value = 950;
  f1.Q.value = 3;
  const f2 = c.createBiquadFilter();
  f2.type = "lowpass";
  f2.frequency.value = 2400;
  const g = c.createGain();
  env(g, t, 0.9, 0.02, dur);
  o.connect(am).connect(f1).connect(f2).connect(g).connect(master);
  o.start(t);
  lfo.start(t);
  o.stop(t + dur + 0.05);
  lfo.stop(t + dur + 0.05);
}


/** 低音のドーン（ローパスノイズ＋サブベースの急降下） */
function boomAt(t: number, intensity: number) {
  const c = ac();
  if (!c || !master) return;
  const dur = 0.6 + intensity * 0.5;
  const src = c.createBufferSource();
  src.buffer = noiseBuffer(c, dur + 0.1);
  const lp = c.createBiquadFilter();
  lp.type = "lowpass";
  lp.frequency.setValueAtTime(1800 + intensity * 600, t);
  lp.frequency.exponentialRampToValueAtTime(90, t + dur);
  const g = c.createGain();
  env(g, t, 0.7 + intensity * 0.15, 0.005, dur);
  src.connect(lp).connect(g).connect(master);
  src.start(t);
  tone(110 + intensity * 10, t, dur * 0.9, "sine", 0.55, 28);
  tone(55, t + 0.02, dur, "triangle", 0.3, 22);
}

const now = () => ac()?.currentTime ?? 0;

export const sfx = {
  flip() {
    const t = now();
    swish(t, 0.09, 4200, 0.25);
    tone(1800, t + 0.02, 0.03, "triangle", 0.08);
  },
  place() {
    const t = now();
    swish(t, 0.06, 1400, 0.3);
    tone(140, t, 0.08, "sine", 0.25, 70);
  },
  oink() {
    const t = now();
    grunt(t, 150, 0.16);
    grunt(t + 0.2, 175, 0.24);
  },
  sweep(count: number) {
    const t = now();
    const n = Math.min(10, Math.max(3, Math.round(count / 2)));
    for (let i = 0; i < n; i++) swish(t + i * 0.035, 0.08, 2500 + i * 180, 0.16);
  },
  /** 手札を混ぜる音（パラパラ） */
  shuffle() {
    const t = now();
    for (let i = 0; i < 9; i++) swish(t + i * 0.045 + Math.random() * 0.015, 0.05, 2800 + Math.random() * 1600, 0.14);
    tone(900, t + 0.48, 0.05, "triangle", 0.06);
  },
  /** 大量引き取りの爆発音。intensity: 1〜3 */
  boom(intensity: number) {
    const t = now();
    boomAt(t, intensity);
    if (intensity >= 2) boomAt(t + 0.18, intensity - 1);
    if (intensity >= 3) {
      boomAt(t + 0.42, 1);
      [392, 523.25, 659.25, 783.99].forEach((f, i) => tone(f, t + 0.7 + i * 0.09, 0.3, "square", 0.07));
    }
  },
  /** 心音（ドクン） */
  heartbeat(level: number) {
    const t = now();
    const p = 0.25 + level * 0.08;
    tone(70, t, 0.12, "sine", p, 42);
    tone(64, t + 0.17, 0.16, "sine", p * 0.8, 38);
  },
  /** 危険度が上がったときの警報 */
  alarm(level: number) {
    const t = now();
    const n = level >= 4 ? 3 : level >= 3 ? 2 : 1;
    for (let i = 0; i < n; i++) {
      tone(880, t + i * 0.26, 0.11, "square", 0.07);
      tone(660, t + i * 0.26 + 0.12, 0.11, "square", 0.07);
    }
  },
  turn() {
    const t = now();
    tone(880, t, 0.18, "sine", 0.22);
    tone(1318.5, t + 0.1, 0.32, "sine", 0.2);
  },
  tick() {
    tone(1600, now(), 0.04, "square", 0.05);
  },
  pop() {
    const t = now();
    tone(500, t, 0.08, "sine", 0.18, 1100);
  },
  click() {
    tone(700, now(), 0.04, "triangle", 0.1);
  },
  join() {
    const t = now();
    tone(660, t, 0.1, "triangle", 0.15);
    tone(990, t + 0.08, 0.16, "triangle", 0.15);
  },
  start() {
    const t = now();
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(f, t + i * 0.08, 0.22, "triangle", 0.18));
  },
  fanfare() {
    const t = now();
    const notes = [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5, 1318.5];
    notes.forEach((f, i) => tone(f, t + i * 0.11, i === notes.length - 1 ? 0.7 : 0.18, "triangle", 0.2));
    notes.forEach((f, i) => tone(f / 2, t + i * 0.11, 0.18, "sine", 0.1));
  },
};
