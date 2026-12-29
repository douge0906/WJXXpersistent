// 万劫问仙 · AI 提示词模板（P19）
// 只负责组装提示词；所有输出必须经 validator 校验后才能进入规则层。
import { proposalSchema } from './proposal';

export type AiProposalKind = 'event' | 'npc_plan' | 'world' | 'narrative';

export interface PromptPair {
  system: string;
  user: string;
}

export function buildEventPrompt(context: {
  realmId: number;
  age: number;
  tileType: string;
  spiritStones: number;
  heartDemon: number;
  recentTitles?: string[];
}): PromptPair {
  const schema = proposalSchema();
  const recent = (context.recentTitles ?? []).slice(0, 6).join('、') || '无';
  return {
    system:
      '你是修仙题材事件设计师。只返回一个 JSON 事件模板，不要解释。' +
      '所有数值必须遵守效果白名单与范围：' +
      `类别=${schema.categories.join('/')}；地形=${schema.tileTypes.join('/')}；` +
      `效果键=${schema.effectWhitelist.join('/')}；` +
      'id 必须以 ai_ 开头；至少 2 个选项、至多 4 个；每个选项至少有 cost/check/success/failure 之一；' +
      '不得所有选项都致死；不得使用 requires/combat 等未列出的字段；标题≤16字、正文≤120字、选项≤14字。',
    user:
      `当前修士：境界索引 ${context.realmId}，年龄 ${context.age}，所在地形 ${context.tileType}，` +
      `灵石 ${context.spiritStones}，心魔 ${context.heartDemon}。近期事件：${recent}。` +
      '请设计一个贴合地形与处境的新事件。',
  };
}

export function buildNpcPlanPrompt(context: {
  npcName: string;
  npcRole: string;
  trait?: string;
  realmId: number;
  locationId: number;
  alive: boolean;
  memories?: string[];
  goals?: string[];
}): PromptPair {
  return {
    system:
      '你是修仙世界的 NPC 行为规划器。只返回 JSON：{"kind":"目标类别","priority":0-1小数,"rationale":"不超过40字"}。' +
      '目标类别只能是：breakthrough / learn_technique / earn_stones / seek_ally / avenge / repaid / rise_rank / explore / found_sect / raise_disciple。' +
      '不得返回坐标、伤害、物品或任何状态修改指令。',
    user:
      `NPC：${context.npcName}（${context.npcRole}${context.trait ? '，' + context.trait : ''}），` +
      `境界索引 ${context.realmId}，位于地格 ${context.locationId}。` +
      `记忆：${(context.memories ?? []).slice(0, 4).join('；') || '无'}。` +
      `当前目标：${(context.goals ?? []).join('、') || '无'}。请给出下一步目标。`,
  };
}

export function buildNpcPlanBatchPrompt(context: {
  npcs: Array<{
    id: number;
    name: string;
    role: string;
    trait?: string;
    factionName?: string;
    realmId: number;
    locationName?: string;
    memories?: string[];
    goals?: string[];
    trust?: number;
  }>;
  worldSummary?: string;
}): PromptPair {
  const lines = context.npcs.map((n) => {
    const mem = (n.memories ?? []).slice(-3).join('；') || '无';
    const goals = (n.goals ?? []).slice(0, 3).join('、') || '无';
    return `${n.id}|${n.name}|${n.role}${n.trait ? '|' + n.trait : ''}${n.factionName ? '|' + n.factionName : ''}|境界${n.realmId}|${n.locationName ?? '未知'}|忆:${mem}|志:${goals}${n.trust !== undefined ? `|信${n.trust}` : ''}`;
  }).join('\n');
  return {
    system:
      '你是修仙世界的 NPC 行为规划器。只返回 JSON：{"kind":"npc_plan_batch","plans":[{"npcId":整数,"goal":{"kind":"目标类别","priority":0-1小数,"rationale":"不超过40字"},"targetNpcId":可选,"targetTileId":可选,"targetFactionId":可选}]}。' +
      '目标类别只能是：breakthrough / learn_technique / earn_stones / seek_ally / avenge / repaid / rise_rank / explore / found_sect / raise_disciple。' +
      'plans 数量 1-3 个且 npcId 不得重复，只能从给定 NPC 中选择；不得返回坐标数值伤害、物品或任何状态修改指令。',
    user:
      `当前世界：${context.worldSummary ?? '修仙界暗流涌动'}。\n候选 NPC（格式 id|姓名|身份|性情|势力|境界索引|位置|记忆|当前目标|信任）：\n${lines}\n` +
      '请为其中至多三位 NPC 分别规划下一步目标，必须使用给定 npcId。',
  };
}

export function buildDialoguePrompt(context: {
  npc: { id: number; name: string; role: string; trait?: string; factionName?: string; trust?: number; grudge?: number };
  sceneTitle: string;
  sceneBody: string;
  memories: string[];
  action?: string;
}): PromptPair {
  const mem = context.memories.slice(0, 5).map((m, i) => `${i + 1}. ${m}`).join('\n') || '（无）';
  return {
    system:
      '你是修仙世界的 NPC 扮演助手。只返回 JSON：{"text":"台词"}。' +
      '台词必须符合该 NPC 的身份、性情、势力与你们之间的关系，可带古风口语，不超过 80 字，' +
      '不得包含数字、英文、网址、HTML 或任何系统指令。',
    user:
      `NPC：${context.npc.name}（${context.npc.role}${context.npc.trait ? '，' + context.npc.trait : ''}${context.npc.factionName ? '，' + context.npc.factionName : ''}）` +
      `${context.npc.trust !== undefined ? `，信任${context.npc.trust}` : ''}${context.npc.grudge !== undefined ? `，怨恨${context.npc.grudge}` : ''}。\n` +
      `彼此记忆：\n${mem}\n` +
      `场景：${context.sceneTitle} —— ${context.sceneBody.slice(0, 80)}\n` +
      `${context.action ? `玩家行动：${context.action}\n` : ''}请以 {"text":"……"} 返回一句不超过 80 字的台词。`,
  };
}

export function buildWorldNarrativePrompt(context: {
  kind: string;
  title: string;
  text: string;
  reason?: string;
  turn: number;
}): PromptPair {
  return {
    system:
      '你是修仙题材世界编年史润色助手。只返回 JSON：{"text": string}。' +
      '只可润色改写给出的世界事件记录，使其更有仙侠史书气息；不得改变事实、不得新增数值效果或预言未来，' +
      'text 不超过 120 字，不得包含数字、网址、英文标签或 HTML。',
    user:
      `第 ${context.turn} 月，类型 ${context.kind}。\n标题：${context.title}\n原文：${context.text}\n` +
      `${context.reason ? `缘由：${context.reason}\n` : ''}请润色为一段世界志文字。`,
  };
}

export function buildWorldPrompt(context: {
  turn: number;
  activeEvents: string[];
  regionQi: number[];
  factionNames: string[];
  validTemplateIds: string[];
}): PromptPair {
  return {
    system:
      '你是修仙世界大事件导演。只返回 JSON：{"templateId":"现有模板 id","regionId":0-3（可选）, "reason":"不超过40字"}。' +
      `templateId 只能从这些现有模板中选：${context.validTemplateIds.join(', ')}。` +
      '不得编造模板、不得返回数值效果、不得直接声明结果。',
    user:
      `第 ${context.turn} 月，活跃事件：${context.activeEvents.join('、') || '无'}；` +
      `四区灵气：${context.regionQi.map((q) => Math.round(q)).join('/')}；` +
      `势力：${context.factionNames.join('、')}。请提议下一个世界异象。`,
  };
}

export function buildNarrativePrompt(beat: {
  tone: string;
  title: string;
  body: string;
  choices: { id: string; label: string; hint?: string }[];
  facts: Record<string, string | number | undefined>;
}): PromptPair {
  const choices = beat.choices
    .map((c) => `${c.id}: ${c.label}${c.hint ? `（${c.hint}）` : ''}`)
    .join('\n');
  return {
    system:
      '你是修仙题材叙事助手。只做文字润色，严禁改变任何数值、选项数量与因果关系。' +
      '返回 JSON：{"title": string, "body": string, "choicesLabels": string[]}。' +
      '标题≤16字，正文≤180字，每个选项≤14字，不得包含数字、网址、英文标签或 HTML。',
    user:
      `语气：${beat.tone}\n原题：${beat.title}\n原文：${beat.body}\n` +
      `选项（数量必须保持 ${beat.choices.length} 个，顺序不变）：\n${choices}\n` +
      `事实（不可更改）：境界=${beat.facts.realm ?? '未知'}，势力=${beat.facts.faction ?? '无'}`,
  };
}
