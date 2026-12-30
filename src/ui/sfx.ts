// 万劫问仙 · 音效合成（P8）
// 全部用 Web Audio 合成短音，不引入外部音频资源；无 AudioContext 时静默降级。
import { loadSettings } from '../core/settings';

export type SfxName =
  | 'click'
  | 'step'
  | 'success'
  | 'fail'
  | 'breakthrough'
  | 'combat'
  | 'death'
  | 'coin'
  | 'levelup';

let ctx: AudioContext | null = null;
let lastPlayedAt: Record<string, number> = {};

function getCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  try {
    const Ctor = (window as any).AudioContext || (window as any).webkitAudioContext;
    if (!Ctor) return null;
    if (!ctx) ctx = new Ctor();
    return ctx;
  } catch {
    return null;
  }
}

/** 用户手势后解锁音频上下文 */
export function unlockAudio(): void {
  const c = getCtx();
  if (c && c.state === 'suspended') void c.resume().catch(() => {});
}

interface ToneOpts {
  freq: number;
  duration: number;
  type?: OscillatorType;
  gain?: number;
  slideTo?: number;
  delay?: number;
}

function tone(opts: ToneOpts): void {
  const c = getCtx();
  if (!c) return;
  try {
    const osc = c.createOscillator();
    const g = c.createGain();
    const t0 = c.currentTime + (opts.delay ?? 0);
    osc.type = opts.type ?? 'square';
    osc.frequency.setValueAtTime(opts.freq, t0);
    if (opts.slideTo) osc.frequency.exponentialRampToValueAtTime(opts.slideTo, t0 + opts.duration);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(opts.gain ?? 0.05, t0 + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + opts.duration);
    osc.connect(g).connect(c.destination);
    osc.start(t0);
    osc.stop(t0 + opts.duration + 0.02);
  } catch {
    /* ignore */
  }
}

const BEEP: Record<Exclude<SfxName, 'breakthrough' | 'death' | 'levelup'>, ToneOpts[]> = {
  click: [{ freq: 660, duration: 0.05, gain: 0.03 }],
  step: [{ freq: 330, duration: 0.07, gain: 0.035 }],
  success: [
    { freq: 784, duration: 0.09, gain: 0.04 },
    { freq: 1047, duration: 0.12, gain: 0.04, delay: 0.07 },
  ],
  fail: [
    { freq: 220, duration: 0.12, gain: 0.04 },
    { freq: 165, duration: 0.16, gain: 0.04, delay: 0.1 },
  ],
  combat: [
    { freq: 440, duration: 0.05, gain: 0.04 },
    { freq: 330, duration: 0.06, gain: 0.04, delay: 0.05 },
  ],
  coin: [{ freq: 1320, duration: 0.08, gain: 0.04, slideTo: 990 }],
};

/** 播放一个短音；受设置里的 sound 开关控制 */
export function playSfx(name: SfxName): void {
  try {
    if (!loadSettings().sound) return;
  } catch {
    /* ignore */
  }
  const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
  if (lastPlayedAt[name] && now - lastPlayedAt[name] < 35) return;
  lastPlayedAt[name] = now;
  if (name === 'breakthrough') {
    [523, 659, 784, 1047].forEach((f, i) => tone({ freq: f, duration: 0.12, gain: 0.05, delay: i * 0.08 }));
    return;
  }
  if (name === 'levelup') {
    [392, 523, 659].forEach((f, i) => tone({ freq: f, duration: 0.1, gain: 0.045, delay: i * 0.06 }));
    return;
  }
  if (name === 'death') {
    [330, 262, 196].forEach((f, i) => tone({ freq: f, duration: 0.22, gain: 0.04, type: 'triangle', delay: i * 0.16 }));
    return;
  }
  for (const t of BEEP[name]) tone(t);
}

/** 设置变化时重置合成上下文（测试用） */
export function resetSfx(): void {
  lastPlayedAt = {};
}
