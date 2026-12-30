// 万劫问仙 · DOM 小工具（半立体 3D 的界面层全部用原生 DOM，不再依赖任何游戏引擎 UI）

export type AttrValue = string | number | boolean | undefined | null;

export interface ElProps {
  className?: string;
  text?: string;
  attrs?: Record<string, AttrValue>;
  on?: Record<string, (ev: Event) => void>;
  style?: Partial<CSSStyleDeclaration>;
}

export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: ElProps = {},
  children: Array<Node | string | null | undefined> = [],
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (props.className) node.className = props.className;
  if (props.text !== undefined) node.textContent = props.text;
  if (props.attrs) {
    for (const [k, v] of Object.entries(props.attrs)) {
      if (v === undefined || v === null || v === false) continue;
      node.setAttribute(k, String(v));
    }
  }
  if (props.on) {
    for (const [ev, handler] of Object.entries(props.on)) {
      node.addEventListener(ev, handler);
    }
  }
  if (props.style) {
    Object.assign(node.style, props.style);
  }
  for (const child of children) {
    if (child === null || child === undefined) continue;
    node.append(child);
  }
  return node;
}

export function button(
  label: string,
  className: string,
  onClick: (ev: Event) => void,
  attrs: Record<string, AttrValue> = {},
): HTMLButtonElement {
  return el('button', {
    className,
    text: label,
    attrs: { type: 'button', ...attrs },
    on: { click: onClick },
  });
}

export function clear(node: HTMLElement): void {
  while (node.firstChild) node.removeChild(node.firstChild);
}

export function setVisible(node: HTMLElement, visible: boolean): void {
  node.style.display = visible ? '' : 'none';
}

/** 格式化数值（带正负号） */
export function signed(n: number): string {
  if (n > 0) return `+${n}`;
  return String(n);
}

/** 简单进度条 */
export function createBar(className: string): { root: HTMLDivElement; fill: HTMLDivElement } {
  const fill = el('div', { className: `${className}-fill` });
  const root = el('div', { className }, [fill]);
  return { root, fill };
}

export function setBar(fill: HTMLDivElement, value: number, max: number): void {
  const pct = max > 0 ? Math.max(0, Math.min(1, value / max)) * 100 : 0;
  fill.style.width = `${pct.toFixed(1)}%`;
}

/** 应用字号缩放（html 上挂 font-small / font-normal / font-large） */
export function applyFontScale(scale: 'small' | 'normal' | 'large'): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.classList.remove('font-small', 'font-normal', 'font-large');
  root.classList.add(`font-${scale}`);
}
