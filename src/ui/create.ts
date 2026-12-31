// 万劫问仙 · 创建角色（捏脸 / 身高体型 / 出身 / 灵根 / 五行）
import { CharacterPreview } from '../render/preview';
import { button, clear, el } from './dom';
import { ORIGINS, originById, rollCharacter } from '../core/character';
import {
  ATTR_KEYS,
  ATTR_LABELS,
  ATTR_DESC,
  ELEMENTS,
  ELEMENT_ORDER,
  GOLDEN_FINGERS,
  SPIRIT_ROOTS,
  goldenFingerDef,
  type Element,
} from '../core/constants';
import {
  ACCENT_COLORS,
  ELEMENT_ROBE,
  EYE_COLORS,
  FACE_SHAPES,
  FACE_SHAPE_LABELS,
  HAIR_COLORS,
  HAIR_STYLES,
  HAIR_STYLE_LABELS,
  ROBE_COLORS,
  SKIN_TONES,
  type FaceShape,
  type HairStyle,
} from '../core/appearance';
import { DEFAULT_DIFFICULTY, DIFFICULTIES, difficultyDef, type DifficultyId } from '../core/difficulty';
import type { CharacterDraft } from '../core/types';

export interface CreateHandlers {
  onBack(): void;
  onConfirm(draft: CharacterDraft, difficulty: DifficultyId): void;
  onSettings(): void;
}

const ATTR_MIN = 20;
const ATTR_MAX = 80;

function clampAttr(v: number): number {
  return Math.max(ATTR_MIN, Math.min(ATTR_MAX, Math.round(v)));
}

export function createCreateScreen(handlers: CreateHandlers): { root: HTMLDivElement; destroy(): void } {
  const root = el('div', { className: 'screen create-screen' });
  const layout = el('div', { className: 'create-layout' });
  root.appendChild(layout);

  const previewCanvas = el('canvas', { className: 'preview-canvas' });
  const previewCaption = el('div', { className: 'preview-caption', text: '所见即所入世 · 拖动滑杆捏脸，随机重掷可换新颜' });
  const preview = new CharacterPreview(previewCanvas);

  const formContainer = el('div', { className: 'create-scroll' });
  const rightPanel = el('div', { className: 'panel create-right' }, [
    el('div', { className: 'panel-title', text: '入世 · 塑形与命格' }),
    formContainer,
  ]);

  const leftPanel = el('div', { className: 'panel create-left' }, [
    el('div', { className: 'panel-title', text: '镜像 · 塑形' }),
    previewCanvas,
    previewCaption,
    el('div', { className: 'btn-row' }, [
      button('随机重掷', 'btn btn-small', () => reroll(), { id: 'btn-reroll' }),
      button('天机设置', 'btn btn-small btn-ghost', () => handlers.onSettings(), { id: 'btn-create-settings' }),
      button('返回', 'btn btn-small btn-ghost', () => handlers.onBack(), { id: 'btn-create-back' }),
    ]),
  ]);

  layout.append(leftPanel, rightPanel);

  let draft: CharacterDraft = rollCharacter((Date.now() & 0x7fffffff) + 17);
  let difficulty: DifficultyId = DEFAULT_DIFFICULTY;
  let baseAttrs = { ...draft.attributes };
  {
    const mods = originById(draft.origin).mods;
    for (const k of ATTR_KEYS) baseAttrs[k] = clampAttr(baseAttrs[k] - (mods[k] ?? 0));
  }

  let previewTimer: number | null = null;
  const refreshPreview = (): void => {
    if (previewTimer !== null) return;
    previewTimer = window.setTimeout(() => {
      previewTimer = null;
      preview.setAppearance(draft.appearance);
    }, 30);
  };

  function applyOrigin(originId: string): void {
    draft.origin = originId;
    const mods = originById(originId).mods;
    for (const k of ATTR_KEYS) {
      draft.attributes[k] = clampAttr(baseAttrs[k] + (mods[k] ?? 0));
    }
  }

  function sliderRow(
    label: string,
    min: number,
    max: number,
    step: number,
    get: () => number,
    set: (v: number) => void,
    id: string,
  ): HTMLDivElement {
    const valueEl = el('span', { className: 'field-value', text: get().toFixed(2) });
    const input = el('input', {
      attrs: { type: 'range', min, max, step, value: get(), id },
      on: {
        input: (ev) => {
          const v = Number((ev.target as HTMLInputElement).value);
          set(v);
          valueEl.textContent = v.toFixed(2);
          refreshPreview();
        },
      },
    });
    return el('div', { className: 'field-row' }, [
      el('label', { attrs: { for: id }, text: label }),
      el('div', { className: 'field-control' }, [input, valueEl]),
    ]);
  }

  function swatchRow(
    label: string,
    colors: string[],
    get: () => string,
    set: (c: string) => void,
    prefix: string,
  ): HTMLDivElement {
    const wrap = el('div', { className: 'chips' });
    const paint = (): void => {
      clear(wrap);
      colors.forEach((color) => {
        const active = get().toLowerCase() === color.toLowerCase();
        wrap.appendChild(
          el('button', {
            className: `color-swatch${active ? ' active' : ''}`,
            attrs: { type: 'button', title: color, 'aria-label': `${label} ${color}`, 'data-color': color },
            style: { background: color },
            on: {
              click: () => {
                set(color);
                paint();
                refreshPreview();
              },
            },
          }),
        );
      });
    };
    paint();
    return el('div', { className: 'field-row' }, [
      el('label', { text: label }),
      el('div', { className: 'field-control', attrs: { id: prefix } }, [wrap]),
    ]);
  }

  function chipRow<T extends string>(
    label: string,
    options: Array<{ value: T; label: string; style?: string }>,
    get: () => T,
    set: (v: T) => void,
    id: string,
  ): HTMLDivElement {
    const wrap = el('div', { className: 'chips' });
    options.forEach((opt) => {
      const b = el('button', {
        className: `chip${get() === opt.value ? ' active' : ''}`,
        text: opt.label,
        attrs: { type: 'button', 'data-value': opt.value },
        style: opt.style ? { borderColor: opt.style, color: opt.style } : undefined,
        on: {
          click: () => {
            set(opt.value);
            renderForm();
            refreshPreview();
          },
        },
      });
      wrap.appendChild(b);
    });
    return el('div', { className: 'field-row' }, [
      el('label', { text: label }),
      el('div', { className: 'field-control', attrs: { id } }, [wrap]),
    ]);
  }

  function renderForm(): void {
    clear(formContainer);

    // 基础信息
    formContainer.appendChild(el('div', { className: 'section-title', text: '名号与命格' }));

    const nameInput = el('input', {
      className: 'input',
      attrs: { type: 'text', maxlength: 8, value: draft.name, id: 'input-name', placeholder: '道号（最多 8 字）' },
      on: {
        input: (ev) => {
          draft.name = (ev.target as HTMLInputElement).value;
        },
      },
    });
    formContainer.appendChild(
      el('div', { className: 'field-row' }, [
        el('label', { attrs: { for: 'input-name' }, text: '姓名' }),
        el('div', { className: 'field-control' }, [nameInput]),
      ]),
    );

    formContainer.appendChild(
      chipRow<'male' | 'female'>(
        '性别',
        [
          { value: 'male', label: '男' },
          { value: 'female', label: '女' },
        ],
        () => draft.gender,
        (v) => {
          draft.gender = v;
        },
        'chips-gender',
      ),
    );

    formContainer.appendChild(
      chipRow<string>(
        '出身',
        ORIGINS.map((o) => ({ value: o.id, label: o.name })),
        () => draft.origin,
        (v) => applyOrigin(v),
        'chips-origin',
      ),
    );
    formContainer.appendChild(el('p', { className: 'origin-desc', text: originById(draft.origin).desc }));

    formContainer.appendChild(
      chipRow<string>(
        '灵根',
        SPIRIT_ROOTS.map((r) => ({ value: r.name, label: r.name })),
        () => draft.spiritRoot,
        (v) => {
          draft.spiritRoot = v;
        },
        'chips-root',
      ),
    );
    const rootDef = SPIRIT_ROOTS.find((r) => r.name === draft.spiritRoot) ?? SPIRIT_ROOTS[SPIRIT_ROOTS.length - 1];
    formContainer.appendChild(
      el('p', { className: 'origin-desc', text: `${rootDef.desc}（悟性加成 +${Math.round(rootDef.bonus * 100)}%）` }),
    );

    // 金手指（开局随机一门，路线迥异；可另抽或直选）
    if (!GOLDEN_FINGERS.some((f) => f.id === draft.goldenFinger)) {
      draft.goldenFinger = GOLDEN_FINGERS[Math.floor(Math.random() * GOLDEN_FINGERS.length)].id;
    }
    formContainer.appendChild(el('div', { className: 'section-title', text: '天赋金手指（开局随机）' }));
    formContainer.appendChild(
      chipRow<string>(
        '金手指',
        GOLDEN_FINGERS.map((f) => ({ value: f.id, label: f.name })),
        () => draft.goldenFinger ?? '',
        (v) => {
          draft.goldenFinger = v;
        },
        'chips-finger',
      ),
    );
    const fingerDef = goldenFingerDef(draft.goldenFinger);
    formContainer.appendChild(
      el('div', { className: 'finger-card', attrs: { id: 'finger-card' } }, [
        el('div', { className: 'finger-name', attrs: { id: 'finger-name' }, text: fingerDef ? fingerDef.name : '尚无金手指' }),
        el('p', { className: 'origin-desc finger-desc', attrs: { id: 'finger-desc' }, text: fingerDef ? fingerDef.desc : '' }),
        el('p', { className: 'origin-desc finger-passive', attrs: { id: 'finger-passive' }, text: fingerDef ? `被动：${fingerDef.passive}` : '' }),
      ]),
    );
    formContainer.appendChild(
      el('div', { className: 'modal-actions' }, [
        button('重开天机 · 另抽金手指', 'btn btn-small', () => {
          const pool = GOLDEN_FINGERS.filter((f) => f.id !== draft.goldenFinger);
          draft.goldenFinger = pool[Math.floor(Math.random() * pool.length)].id;
          renderForm();
          refreshPreview();
        }, { id: 'btn-reroll-finger' }),
      ]),
    );

    formContainer.appendChild(
      chipRow<Element>(
        '五行',
        ELEMENT_ORDER.map((e) => ({ value: e, label: ELEMENTS[e].name, style: ELEMENTS[e].color })),
        () => draft.element,
        (v) => {
          draft.element = v;
          draft.appearance.robeColor = ELEMENT_ROBE[v];
        },
        'chips-element',
      ),
    );

    // 属性
    formContainer.appendChild(el('div', { className: 'section-title', text: '四维属性' }));
    const attrGrid = el('div', { className: 'effects-list' });
    for (const k of ATTR_KEYS) {
      attrGrid.appendChild(
        el('span', {
          className: 'effect-tag',
          text: `${ATTR_LABELS[k]} ${draft.attributes[k]}`,
          attrs: { title: ATTR_DESC[k], 'data-attr': k },
        }),
      );
    }
    formContainer.appendChild(attrGrid);

    // 外观
    formContainer.appendChild(el('div', { className: 'section-title', text: '捏脸 · 身形' }));
    formContainer.appendChild(
      sliderRow(
        '身高',
        0.85,
        1.2,
        0.01,
        () => draft.appearance.height,
        (v) => {
          draft.appearance.height = v;
        },
        'slider-height',
      ),
    );
    formContainer.appendChild(
      sliderRow(
        '体型',
        0.85,
        1.25,
        0.01,
        () => draft.appearance.build,
        (v) => {
          draft.appearance.build = v;
        },
        'slider-build',
      ),
    );
    formContainer.appendChild(
      chipRow<FaceShape>(
        '脸型',
        FACE_SHAPES.map((f) => ({ value: f, label: FACE_SHAPE_LABELS[f] })),
        () => draft.appearance.faceShape,
        (v) => {
          draft.appearance.faceShape = v;
        },
        'chips-face',
      ),
    );
    formContainer.appendChild(
      chipRow<HairStyle>(
        '发型',
        HAIR_STYLES.map((h) => ({ value: h, label: HAIR_STYLE_LABELS[h] })),
        () => draft.appearance.hairStyle,
        (v) => {
          draft.appearance.hairStyle = v;
        },
        'chips-hair',
      ),
    );
    formContainer.appendChild(
      sliderRow(
        '眼大小',
        0.7,
        1.4,
        0.01,
        () => draft.appearance.eyeSize,
        (v) => {
          draft.appearance.eyeSize = v;
        },
        'slider-eye',
      ),
    );
    formContainer.appendChild(
      sliderRow(
        '眉粗细',
        0.5,
        1.6,
        0.01,
        () => draft.appearance.brow,
        (v) => {
          draft.appearance.brow = v;
        },
        'slider-brow',
      ),
    );
    formContainer.appendChild(
      sliderRow(
        '唇大小',
        0.6,
        1.4,
        0.01,
        () => draft.appearance.mouth,
        (v) => {
          draft.appearance.mouth = v;
        },
        'slider-mouth',
      ),
    );

    formContainer.appendChild(el('div', { className: 'section-title', text: '色韵' }));
    formContainer.appendChild(
      swatchRow('肤色', SKIN_TONES, () => draft.appearance.skin, (c) => {
        draft.appearance.skin = c;
      }, 'swatch-skin'),
    );
    formContainer.appendChild(
      swatchRow('发色', HAIR_COLORS, () => draft.appearance.hairColor, (c) => {
        draft.appearance.hairColor = c;
      }, 'swatch-hair'),
    );
    formContainer.appendChild(
      swatchRow('眼色', EYE_COLORS, () => draft.appearance.eyeColor, (c) => {
        draft.appearance.eyeColor = c;
      }, 'swatch-eye'),
    );
    formContainer.appendChild(
      swatchRow('袍色', ROBE_COLORS, () => draft.appearance.robeColor, (c) => {
        draft.appearance.robeColor = c;
      }, 'swatch-robe'),
    );
    formContainer.appendChild(
      swatchRow('饰色', ACCENT_COLORS, () => draft.appearance.accentColor, (c) => {
        draft.appearance.accentColor = c;
      }, 'swatch-accent'),
    );

    // 难度
    formContainer.appendChild(el('div', { className: 'section-title', text: '难度' }));
    formContainer.appendChild(
      chipRow<DifficultyId>(
        '难度',
        DIFFICULTIES.map((d) => ({ value: d.id, label: d.name, style: d.color })),
        () => difficulty,
        (v) => {
          difficulty = v;
        },
        'chips-difficulty',
      ),
    );
    formContainer.appendChild(el('p', { className: 'origin-desc', text: difficultyDef(difficulty).desc }));

    // 确认
    const confirm = button(
      '确认入世',
      'btn btn-primary',
      () => {
        const name = draft.name.trim() || '无名';
        handlers.onConfirm(
          { ...draft, name, attributes: { ...draft.attributes }, appearance: { ...draft.appearance } },
          difficulty,
        );
      },
      { id: 'btn-confirm-create' },
    );
    formContainer.appendChild(el('div', { className: 'modal-actions' }, [confirm]));
  }

  function reroll(seed?: number): void {
    const rolled = rollCharacter(seed ?? ((Date.now() & 0x7fffffff) + Math.floor(Math.random() * 100000)));
    draft = rolled;
    baseAttrs = { ...rolled.attributes };
    const mods = originById(rolled.origin).mods;
    for (const k of ATTR_KEYS) baseAttrs[k] = clampAttr(baseAttrs[k] - (mods[k] ?? 0));
    renderForm();
    refreshPreview();
  }

  renderForm();
  preview.setAppearance(draft.appearance);

  return {
    root,
    destroy: () => {
      if (previewTimer !== null) window.clearTimeout(previewTimer);
      preview.destroy();
    },
  };
}
