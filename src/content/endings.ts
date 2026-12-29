// 万劫问仙 · 结局定义
// 按 priority 从高到低取第一个 condition 为真者。
import type { Ending, GameState } from '../core/types';

export const ENDINGS: Ending[] = [
  {
    id: 'ascended',
    title: '白日飞升',
    description: '渡劫功成，天门洞开。你回望人间最后一眼，踏碎虚空而去。万载之后，仍有人传颂你的名号。',
    priority: 100,
    condition: (s) => s.character.realmId >= 9,
  },
  {
    id: 'sword_immortal',
    title: '剑道问鼎',
    description: '一剑在手，问尽天下不平。你以心御剑，剑心通明，最终于星河之上斩出自己的道。',
    priority: 96,
    condition: (s) => s.character.realmId >= 8 && s.character.flags['star_sword'] === true,
  },
  {
    id: 'sect_patriarch',
    title: '坐镇宗门',
    description: '从记名弟子一步步走到掌门之位，你把一生耗在宗门事务里。后来人只记得，你在山门前站过很久。',
    priority: 92,
    condition: (s) => s.character.realmId >= 4 && s.character.flags['sect_patriarch'] === true,
  },
  {
    id: 'demon',
    title: '心魔反噬',
    description: '道心崩毁，魔念噬主。你终究没能压住心底那个声音，化作一具失了神智的躯壳，倒在无人知晓的洞府里。',
    priority: 95,
    condition: (s) => s.deathReason.includes('心魔'),
  },
  {
    id: 'slayer',
    title: '杀劫加身',
    description: '一生杀伐太重，怨念缠身。临终之际，无数冤魂在眼前列队而过，你分不清哪一张脸才是自己的。',
    priority: 90,
    condition: (s) => s.character.heartDemon >= 80,
  },
  {
    id: 'karma',
    title: '因果缠身',
    description: '恩怨未清，债主盈门。你活着时欠下的每一笔，都在你合眼那一刻找上了门。',
    priority: 85,
    condition: (s) => (s.karma ?? []).filter((k) => !k.resolved && !k.failed).length >= 8,
  },
  {
    id: 'immortal',
    title: '长生久视',
    description: '寿元绵长，几近于道。你送走了一代又一代故人，最终在一场春梦里安然坐化。',
    priority: 70,
    condition: (s) => s.character.realmId >= 7,
  },
  {
    id: 'partner_soul',
    title: '道侣同归',
    description: '修行路上有人执手同行，风霜雨雪皆成风景。纵未飞升，亦不虚此生。',
    priority: 52,
    condition: (s) => s.character.realmId >= 2 && (typeof s.character.flags['has_partner'] === 'number' || String(s.character.flags['bonds'] ?? '').includes('"partner"')),
  },
  {
    id: 'mentor_legacy',
    title: '师恩如海',
    description: '你未必成仙，却有一人为你点过灯。山高水长，师恩难忘。',
    priority: 51,
    condition: (s) => s.character.realmId >= 2 && (typeof s.character.flags['has_mentor'] === 'number' || String(s.character.flags['bonds'] ?? '').includes('"mentor"')),
  },
  {
    id: 'grandmaster',
    title: '一代宗师',
    description: '开宗立派，桃李满天下。你的名字被刻在宗门祖师堂上，香火千年不绝。',
    priority: 65,
    condition: (s) => s.character.realmId >= 5,
  },
  {
    id: 'nascent',
    title: '元婴老祖',
    description: '元婴一成，便是凡人眼中的陆地神仙。你终究未能再进一步，却也活得足够精彩。',
    priority: 60,
    condition: (s) => s.character.realmId === 4,
  },
  {
    id: 'core',
    title: '金丹真人',
    description: '一粒金丹吞入腹，始知我命不由天。金丹既成，你已是一方真人。',
    priority: 55,
    condition: (s) => s.character.realmId === 3,
  },
  {
    id: 'foundation',
    title: '筑基修士',
    description: '道基已立，仙途初启。虽未能走得更远，你已是无数凡人仰望的存在。',
    priority: 50,
    condition: (s) => s.character.realmId === 2,
  },
  {
    id: 'qi',
    title: '炼气散修',
    description: '引气入体，踏入仙途。你见过山巅的风景，也尝过人间冷暖。',
    priority: 45,
    condition: (s) => s.character.realmId === 1,
  },
  {
    id: 'mortal',
    title: '凡尘一梦',
    description: '终其一生，你只是凡人。可你曾仰望星空，曾听闻仙人的传说，这一生便不算白来。',
    priority: 40,
    condition: () => true,
  },
];

/** 按优先级取第一个满足条件的结局 */
export function resolveEnding(state: GameState): Ending {
  const sorted = [...ENDINGS].sort((a, b) => b.priority - a.priority);
  return sorted.find((e) => e.condition(state)) ?? ENDINGS[ENDINGS.length - 1];
}

export function getEnding(id: string | null | undefined): Ending | undefined {
  if (!id) return undefined;
  return ENDINGS.find((e) => e.id === id);
}
