// 万劫问仙 · 五行反应规则内核（纯逻辑，确定性）
// 敌人的身上会残留最近一次命中的元素（Aura 光环）；异种元素命中时按生克关系爆发：
//   相克（任一方向克另一方）→「五行爆裂」追加 70% 本次伤害；
//   相生（任一方向生另一方）→「五行连锁」追加 50% 本次伤害；
//   同种元素仅刷新光环持续时间。反应后光环转为本次命中的元素，可接连反应。
import { ELEMENTS, type Element } from './constants';

/** 光环残留时长（秒，以战斗时钟计） */
export const AURA_DURATION = 4;
/** 相克爆裂追加倍率（相对本次命中伤害） */
export const REACTION_BEATS_MULT = 0.7;
/** 相生连锁追加倍率 */
export const REACTION_GEN_MULT = 0.5;

/** 五行相生环：木生火、火生土、土生金、金生水、水生木 */
export const ELEMENT_GENERATES: Record<Element, Element> = {
  wood: 'fire',
  fire: 'earth',
  earth: 'metal',
  metal: 'water',
  water: 'wood',
};

export interface AuraState {
  element: Element;
  /** 战斗时钟到期时刻 */
  expiresAt: number;
}

export interface ReactionInfo {
  name: string;
  /** 追加伤害倍率（相对本次命中伤害） */
  mult: number;
  auraElement: Element;
  hitElement: Element;
}

/** 两种元素相遇的反应类型：同种无反应；相克爆裂；相生连锁 */
export function reactionBetween(auraElement: Element, hitElement: Element): ReactionInfo | null {
  if (auraElement === hitElement) return null;
  const beats =
    ELEMENTS[auraElement].beats === hitElement || ELEMENTS[hitElement].beats === auraElement;
  if (beats) {
    return { name: '五行爆裂', mult: REACTION_BEATS_MULT, auraElement, hitElement };
  }
  const generates =
    ELEMENT_GENERATES[auraElement] === hitElement || ELEMENT_GENERATES[hitElement] === auraElement;
  if (generates) {
    return { name: '五行连锁', mult: REACTION_GEN_MULT, auraElement, hitElement };
  }
  return null;
}

/**
 * 将一次元素命中结算到敌人光环上（就地更新 enemy.aura）。
 * 光环未过期且与命中元素不同种 → 返回反应信息（由调用方追加伤害）；
 * 否则仅刷新/新置光环并返回 null。无论是否反应，光环都转为命中元素。
 */
export function resolveAura(
  enemy: { aura?: AuraState },
  hitElement: Element,
  now: number,
): ReactionInfo | null {
  const current = enemy.aura && enemy.aura.expiresAt > now ? enemy.aura : null;
  const reaction = current ? reactionBetween(current.element, hitElement) : null;
  enemy.aura = { element: hitElement, expiresAt: now + AURA_DURATION };
  return reaction;
}

/** 读取当前有效的光环元素（过期视为无） */
export function auraElementOf(enemy: { aura?: AuraState }, now: number): Element | null {
  return enemy.aura && enemy.aura.expiresAt > now ? enemy.aura.element : null;
}
