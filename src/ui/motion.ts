// 万劫问仙 · 轻量动效工具（P8）
import Phaser from 'phaser';

/** 是否开启动效（系统减少动态效果时跳过） */
export function motionEnabled(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return true;
  }
}

/** 面板淡入 */
export function fadeIn(scene: Phaser.Scene, target: Phaser.GameObjects.Container | Phaser.GameObjects.Components.Alpha, duration = 160): void {
  if (!motionEnabled()) return;
  const t = target as unknown as { alpha: number; scene?: Phaser.Scene };
  t.alpha = 0;
  scene.tweens.add({
    targets: target,
    alpha: 1,
    duration,
    ease: 'Cubic.easeOut',
  });
}

/** 按钮点击缩放反馈 */
export function pressPop(scene: Phaser.Scene, target: Phaser.GameObjects.Container, onDone?: () => void): void {
  if (!motionEnabled()) {
    onDone?.();
    return;
  }
  let finished = false;
  const finish = () => {
    if (finished) return;
    finished = true;
    onDone?.();
  };
  scene.tweens.add({
    targets: target,
    scaleX: 0.95,
    scaleY: 0.95,
    duration: 55,
    yoyo: true,
    ease: 'Quad.easeInOut',
    onComplete: finish,
  });
  // 兜底：场景切换/销毁后补回调
  scene.time.delayedCall(140, finish);
}

/** 飘字：在 (x,y) 生成向上漂移淡出的文字 */
export function floatText(scene: Phaser.Scene, x: number, y: number, text: string, color = '#e8b64c', duration = 700): void {
  const t = scene.add.text(x, y, text, {
    fontFamily: '"Fusion Pixel 12px Proportional SC", "Microsoft YaHei", "PingFang SC", sans-serif',
    fontSize: '16px',
    color,
    stroke: '#070b16',
    strokeThickness: 3,
  }).setOrigin(0.5).setDepth(999);
  if (!motionEnabled()) {
    scene.time.delayedCall(duration, () => t.destroy());
    return;
  }
  scene.tweens.add({
    targets: t,
    y: y - 34,
    alpha: 0,
    duration,
    ease: 'Cubic.easeOut',
    onComplete: () => t.destroy(),
  });
}

/** 数值文本闪动 */
export function flashText(scene: Phaser.Scene, target: Phaser.GameObjects.Text, color = '#e8b64c', duration = 260): void {
  if (!motionEnabled()) return;
  const original = target.style.color;
  target.setColor(color);
  scene.time.delayedCall(duration, () => {
    if (target && target.active) target.setColor(original);
  });
}

/** 突破粒子：一圈四散的小方块 */
export function burstParticles(scene: Phaser.Scene, x: number, y: number, color = 0xe8b64c, count = 18): void {
  if (!motionEnabled()) return;
  for (let i = 0; i < count; i++) {
    const angle = (Math.PI * 2 * i) / count;
    const dist = 60 + (i % 3) * 26;
    const sq = scene.add.rectangle(x, y, 4, 4, color).setDepth(998);
    scene.tweens.add({
      targets: sq,
      x: x + Math.cos(angle) * dist,
      y: y + Math.sin(angle) * dist,
      alpha: 0,
      duration: 520,
      ease: 'Cubic.easeOut',
      onComplete: () => sq.destroy(),
    });
  }
}
