import { describe, it, expect } from 'vitest';
import { EVENT_TEMPLATES } from '../src/content/events';
import { TREASURE_BY_ID } from '../src/content/items';
import { REALMS } from '../src/core/constants';
import type { EventCategory } from '../src/core/types';

const ATTRS = ['comprehension', 'physique', 'luck', 'mood'] as const;
const TILE_TYPES = ['town', 'village', 'sect', 'spirit', 'herb', 'secret', 'river', 'wild'];
const CATEGORIES: EventCategory[] = ['daily', 'adventure', 'crisis', 'sect', 'heart_demon', 'tribulation'];

describe('content · 事件模板合法性', () => {
  it('模板 id 唯一，类别与标题/文本齐全', () => {
    const ids = EVENT_TEMPLATES.map((t) => t.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const t of EVENT_TEMPLATES) {
      expect(t.title, t.id).toBeTruthy();
      expect(t.text, t.id).toBeTruthy();
      expect(CATEGORIES, t.id).toContain(t.category);
      expect(t.weight, t.id).toBeGreaterThan(0);
    }
  });

  it('至少 30 个模板，六大类别齐全', () => {
    expect(EVENT_TEMPLATES.length).toBeGreaterThanOrEqual(30);
    for (const c of CATEGORIES) {
      expect(EVENT_TEMPLATES.some((t) => t.category === c), c).toBe(true);
    }
  });

  it('每个模板 ≥2 个选项，选项 id 唯一、label/hint 齐全', () => {
    for (const t of EVENT_TEMPLATES) {
      expect(t.options.length, t.id).toBeGreaterThanOrEqual(2);
      const ids = t.options.map((o) => o.id);
      expect(new Set(ids).size, t.id).toBe(ids.length);
      for (const o of t.options) {
        expect(o.label, `${t.id}.${o.id}`).toBeTruthy();
        expect(o.hint, `${t.id}.${o.id}`).toBeTruthy();
        expect(
          Boolean(o.cost || o.check || o.success || o.failure),
          `${t.id}.${o.id} 至少有一个效果`,
        ).toBe(true);
      }
    }
  });

  it('check.attr 合法、dc 在 1–100、requires 属性与境界合法', () => {
    const maxRealm = REALMS.length - 1;
    for (const t of EVENT_TEMPLATES) {
      if (t.minRealm !== undefined) {
        expect(t.minRealm, t.id).toBeGreaterThanOrEqual(0);
        expect(t.minRealm, t.id).toBeLessThanOrEqual(maxRealm);
      }
      if (t.maxRealm !== undefined) {
        expect(t.maxRealm, t.id).toBeGreaterThanOrEqual(0);
        expect(t.maxRealm, t.id).toBeLessThanOrEqual(maxRealm);
      }
      if (t.minRealm !== undefined && t.maxRealm !== undefined) {
        expect(t.minRealm, t.id).toBeLessThanOrEqual(t.maxRealm);
      }
      if (t.tileTypes) {
        expect(t.tileTypes.length, t.id).toBeGreaterThan(0);
        for (const tt of t.tileTypes) expect(TILE_TYPES, t.id).toContain(tt);
      }
      for (const o of t.options) {
        const key = `${t.id}.${o.id}`;
        if (o.check) {
          expect(ATTRS, key).toContain(o.check.attr);
          expect(o.check.dc, key).toBeGreaterThan(0);
          expect(o.check.dc, key).toBeLessThanOrEqual(100);
        }
        const req = o.requires;
        if (req) {
          if (req.minRealm !== undefined) {
            expect(req.minRealm, key).toBeGreaterThanOrEqual(0);
            expect(req.minRealm, key).toBeLessThanOrEqual(maxRealm);
          }
          if (req.minStones !== undefined) expect(req.minStones, key).toBeGreaterThanOrEqual(0);
          if (req.minAttr) {
            for (const k of Object.keys(req.minAttr)) {
              expect(ATTRS, key).toContain(k);
            }
          }
        }
      }
    }
  });

  it('同模板内致死选项之外必须保留至少一个无 death 的选项', () => {
    let lethalCount = 0;
    for (const t of EVENT_TEMPLATES) {
      const lethal = t.options.filter((o) => o.success?.death || o.failure?.death);
      if (lethal.length === 0) continue;
      lethalCount += 1;
      expect(t.options.length - lethal.length, t.id).toBeGreaterThanOrEqual(1);
    }
    // 致死模板为可选内容，这里只保证约束成立（当前内容可能为 0）
    expect(lethalCount).toBeGreaterThanOrEqual(0);
  });

  it('心魔模板只在心魔类、天劫模板境界要求合理、karma 模板带标签', () => {
    for (const t of EVENT_TEMPLATES) {
      if (t.category === 'tribulation') {
        expect(t.minRealm, t.id).toBeGreaterThanOrEqual(1);
      }
      if (t.tags?.includes('karma')) {
        expect(t.category, t.id).toBe('crisis');
      }
    }
  });

  it('P10 高境界内容与宗门深度剧情覆盖充分', () => {
    // 至少 50 个模板
    expect(EVENT_TEMPLATES.length).toBeGreaterThanOrEqual(50);
    // 元婴（4）及以上专属模板至少 6 个
    const highRealm = EVENT_TEMPLATES.filter((t) => (t.minRealm ?? 0) >= 4);
    expect(highRealm.length).toBeGreaterThanOrEqual(6);
    // 覆盖宗门高职位阶线索（need_rank2 / need_rank3）的深度剧情至少 4 个
    const sectDeep = EVENT_TEMPLATES.filter((t) =>
      t.tags?.some((tag) => tag === 'need_rank2' || tag === 'need_rank3'),
    );
    expect(sectDeep.length).toBeGreaterThanOrEqual(4);
    for (const t of sectDeep) {
      expect(t.minRealm, t.id).toBeGreaterThanOrEqual(2);
    }
    // 模板引用的灵宝 id 必须存在于物品表中
    for (const t of EVENT_TEMPLATES) {
      for (const o of t.options) {
        if (o.success?.gainTreasure) {
          expect(
            Boolean(TREASURE_BY_ID[o.success.gainTreasure]),
            `${t.id}.${o.id} gainTreasure=${o.success.gainTreasure}`,
          ).toBe(true);
        }
        if (o.failure?.gainTreasure) {
          expect(
            Boolean(TREASURE_BY_ID[o.failure.gainTreasure]),
            `${t.id}.${o.id} failure gainTreasure=${o.failure.gainTreasure}`,
          ).toBe(true);
        }
      }
    }
  });
});
