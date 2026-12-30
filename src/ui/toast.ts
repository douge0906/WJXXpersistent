// 万劫问仙 · 顶部提示条
import { el } from './dom';

export class ToastLayer {
  private layer: HTMLDivElement;

  constructor(parent: HTMLElement) {
    this.layer = el('div', { className: 'toast-layer' });
    parent.appendChild(this.layer);
  }

  show(text: string, duration = 2600): void {
    const node = el('div', { className: 'toast', text });
    this.layer.appendChild(node);
    window.setTimeout(() => node.remove(), duration);
  }

  destroy(): void {
    this.layer.remove();
  }
}
