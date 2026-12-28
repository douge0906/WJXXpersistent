// 万劫问仙 · 世界大事件模板（P15）
// 由世界模拟层按规则触发并公告，不直接进入玩家事件模板池。
import type { WorldEventTemplate } from '../core/types';

export const WORLD_EVENT_TEMPLATES: WorldEventTemplate[] = [
  {
    id: 'we_spirit_tide',
    title: '灵潮涌动',
    text: '天地灵气骤然翻涌，灵脉喷薄如潮，此域修士修行事半功倍。',
    durationMonths: 6,
    severity: 'stir',
    trigger: '某区域灵气涨潮且强度不低于 60',
    effects: { qiBonus: 0.25 },
  },
  {
    id: 'we_beast_tide',
    title: '兽潮南下',
    text: '荒野妖兽成群南下，边地告急，行商与散修纷纷避走。',
    durationMonths: 3,
    severity: 'storm',
    trigger: '势力衰微或每四年定期席卷',
    effects: {},
  },
  {
    id: 'we_secret_realm',
    title: '秘境开启',
    text: '地脉震荡，上古禁制出现裂隙，一处秘境重现人间。',
    durationMonths: 6,
    severity: 'stir',
    trigger: '每五年且至少一方势力库存充盈',
    effects: { qiBonus: 0.1 },
  },
  {
    id: 'we_auction',
    title: '万宝拍卖',
    text: '万宝商盟广发请柬，天下奇珍异宝齐聚一堂，坊市行情随之而起。',
    durationMonths: 1,
    severity: 'calm',
    trigger: '每三年一届',
    effects: { priceMult: 1.3 },
  },
  {
    id: 'we_sect_war',
    title: '宗门大战',
    text: '两宗积怨已深，终于撕破脸面，旗下弟子被卷入连月征伐。',
    durationMonths: 12,
    severity: 'storm',
    trigger: '两方势力立场极恶且实力雄厚',
    effects: {},
  },
  {
    id: 'we_plague',
    title: '灵虫之灾',
    text: '灵虫遮天蔽日，灵田尽毁，灵草药材价格一日三涨。',
    durationMonths: 4,
    severity: 'storm',
    trigger: '灵草田枯竭数达两处',
    effects: { priceMult: 1.5 },
  },
  {
    id: 'we_heaven_tribulation',
    title: '天劫异象',
    text: '劫云横空，雷鸣不歇，有修士临破境之关。',
    durationMonths: 1,
    severity: 'stir',
    trigger: '有修士临近破境',
    effects: {},
  },
  {
    id: 'we_ancient_ruin',
    title: '古修遗迹',
    text: '荒山之中现出古修洞府遗痕，残碑断阵犹存，引来四方探查。',
    durationMonths: 3,
    severity: 'stir',
    trigger: '每七年现世',
    effects: { qiBonus: 0.15 },
  },
];

export const WORLD_EVENT_BY_ID: Record<string, WorldEventTemplate> = Object.fromEntries(
  WORLD_EVENT_TEMPLATES.map((t) => [t.id, t]),
);
