// 万劫问仙 · AI 提示词构造（世界导演 / 事件 / 对话 / NPC / 地标 / 战斗）
import { ATTR_LABELS, ELEMENTS, realmName } from '../core/constants';
import type { AttrKey } from '../core/constants';
import type { GameState } from '../core/types';
import type { AiMessage } from './types';
import type { EncounterChoice, EncounterDef, NpcDef } from './schemas';

export interface SceneContext {
  locationName: string;
  biomeName: string;
  poiKind?: string;
  x: number;
  y: number;
  timeOfDay: string;
  weather?: string;
}

const SYSTEM_ROLE = `你是《万劫问仙》的世界导演，负责为一名修仙者实时生成开放世界中的遭遇、人物、对话与因果。
世界观：东方仙侠修真大陆，宗门、坊市、秘境、妖兽、灵脉并存；玩家没有固定主线，想去哪、做什么都由自己决定。
写作要求：
- 使用简体中文，文风凝练古雅，具体、有画面感，避免空话套话。
- 必须与给定的角色、地点、时间、记忆保持一致；提及角色时使用其姓名。
- 严格遵守输出格式：只返回一个 JSON 对象，不要 Markdown 代码块，不要额外解释。
- 数值效果克制：修为一次不超过 40、灵石不超过 50、气血回复/损失不超过 30、 karma 在 -3 到 3 之间。`;

function attrLine(state: GameState): string {
  const a = state.character.attributes;
  return (Object.keys(ATTR_LABELS) as AttrKey[])
    .map((k) => `${ATTR_LABELS[k]}${a[k]}`)
    .join('、');
}

function memoryLines(state: GameState, n = 6): string {
  const memories = state.memories.slice(-n);
  if (memories.length === 0) return '（初入尘世，尚无见闻）';
  return memories.map((m) => `- ${m.text}`).join('\n');
}

/** 通用上下文摘要 */
export function buildStateContext(state: GameState): string {
  const c = state.character;
  return `【角色】${c.name}，${c.gender === 'male' ? '男' : '女'}，${c.origin}出身，${c.spiritRoot}，主修${ELEMENTS[c.element].name}行。
【境界】${realmName(c.realmIndex)}，修为 ${c.cultivation}，年龄 ${c.age} 岁，气血 ${c.hp}/${c.maxHp}，灵力 ${c.mp}/${c.maxMp}，灵石 ${c.spiritStones}。
【属性】${attrLine(state)}
【已探】已发现地标 ${state.discoveredPoiIds.length} 处，经历 ${state.turn} 次奇遇。
【近事】
${memoryLines(state)}`;
}

export function buildSceneContext(ctx: SceneContext): string {
  return `【位置】${ctx.locationName}（${ctx.biomeName}${ctx.poiKind ? ` · ${ctx.poiKind}` : ''}），坐标 (${ctx.x}, ${ctx.y})
【时辰】${ctx.timeOfDay}${ctx.weather ? `，天气：${ctx.weather}` : ''}`;
}

/** 生成一次遭遇（事件）的选项结构 */
export function buildEncounterMessages(state: GameState, scene: SceneContext, trigger: string): AiMessage[] {
  const user = `${buildStateContext(state)}
${buildSceneContext(scene)}
【触发原因】${trigger}

请为此刻生成一次环境遭遇或奇遇。
输出 JSON：
{
  "title": "四字或六字以内的标题",
  "text": "一到三句话的情境描写（不超过 200 字）",
  "choices": [
    { "id": "a", "label": "选项文字（不超过 20 字）", "hint": "简短提示，如属性倾向或后果暗示（不超过 14 字）" }
  ]
}
要求：2–4 个选项；选项之间要有不同倾向（如探查/交涉/硬闯/离去或借力/静观/掠夺/相助）；不要直接写出数值结果。`;
  return [
    { role: 'system', content: SYSTEM_ROLE },
    { role: 'user', content: user },
  ];
}

/** 玩家作出选择后，生成结果与效果 */
export function buildOutcomeMessages(
  state: GameState,
  scene: SceneContext,
  encounter: EncounterDef,
  choice: EncounterChoice,
): AiMessage[] {
  const user = `${buildStateContext(state)}
${buildSceneContext(scene)}
【情境】${encounter.title}
${encounter.text}
【玩家选择】${choice.label}${choice.hint ? `（提示：${choice.hint}）` : ''}

请描写玩家作出该选择后的结果。
输出 JSON：
{
  "outcome": "一到三句话的结果描写（不超过 200 字）",
  "effects": [
    { "type": "cultivation", "amount": 10, "note": "可选说明（type 只能是 hp、mp、cultivation、spiritStones、karma 之一）" }
  ],
  "memory": "一句话，记入角色记忆（不超过 40 字）"
}
要求：effects 0–4 项；正数表示获得/回复，负数表示损失。`;
  return [
    { role: 'system', content: SYSTEM_ROLE },
    { role: 'user', content: user },
  ];
}

/** 首次到达某类地标时生成地标描写 */
export function buildPoiIntroMessages(state: GameState, scene: SceneContext, poiName: string, poiKind: string): AiMessage[] {
  const user = `${buildStateContext(state)}
${buildSceneContext(scene)}
【地标】${poiName}（类型：${poiKind}）

请描写 ${state.character.name} 第一次来到「${poiName}」时看到的景象。
输出 JSON：
{
  "title": "地标名（不超过 12 字）",
  "description": "两到三句话的景象与氛围（不超过 120 字）",
  "rumor": "一句市井传闻或直觉（可选，不超过 40 字）"
}`;
  return [
    { role: 'system', content: SYSTEM_ROLE },
    { role: 'user', content: user },
  ];
}

/** 生成一个 NPC */
export function buildNpcMessages(state: GameState, scene: SceneContext, role: string): AiMessage[] {
  const user = `${buildStateContext(state)}
${buildSceneContext(scene)}
【需要的人物】${role}

请生成一位此刻出现在此处的仙侠人物。
输出 JSON：
{
  "name": "姓名（2–4 字）",
  "title": "身份称号（不超过 8 字）",
  "personality": "性格与目的（不超过 40 字）",
  "greeting": "初见时对 ${state.character.name} 说的第一句话（不超过 60 字）"
}`;
  return [
    { role: 'system', content: SYSTEM_ROLE },
    { role: 'user', content: user },
  ];
}

/** 与 NPC 对话 */
export function buildDialogueMessages(
  state: GameState,
  scene: SceneContext,
  npc: NpcDef,
  history: Array<{ speaker: 'npc' | 'player'; text: string }>,
  playerInput: string,
): AiMessage[] {
  const hist = history.length
    ? history.map((h) => `${h.speaker === 'npc' ? npc.name : state.character.name}：${h.text}`).join('\n')
    : '（初次交谈）';
  const user = `${buildStateContext(state)}
${buildSceneContext(scene)}
【对方】${npc.name}（${npc.title}）：${npc.personality}
【对话记录】
${hist}
【${state.character.name}说】${playerInput}

请以 ${npc.name} 的口吻回应（不超过 120 字）。
输出 JSON：
{
  "reply": "回应文字",
  "memory": "一句话记入角色记忆（不超过 40 字）"
}`;
  return [
    { role: 'system', content: SYSTEM_ROLE },
    { role: 'user', content: user },
  ];
}

/** 战斗开始前的 AI 描写 */
export function buildCombatIntroMessages(state: GameState, scene: SceneContext, enemyName: string): AiMessage[] {
  const user = `${buildStateContext(state)}
${buildSceneContext(scene)}
【敌对目标】${enemyName}

请用一两句话描写这场遭遇的开端（不超过 100 字）。
输出 JSON：
{ "title": "战斗标题（不超过 10 字）", "text": "战斗开场的描写" }`;
  return [
    { role: 'system', content: SYSTEM_ROLE },
    { role: 'user', content: user },
  ];
}

/** 灵兽赐名与传说（名字与来历由 AI 生成，技能与数值由 core/beasts 决定） */
export function buildBeastLegendMessages(
  state: GameState,
  scene: SceneContext,
  beast: { kindName: string; name: string; evolved: boolean; intimacy: number; skillName: string },
): AiMessage[] {
  const user = `${buildStateContext(state)}
${buildSceneContext(scene)}
【灵兽】${beast.name}（${beast.kindName}${beast.evolved ? ' · 已进化' : ''}），亲密度 ${beast.intimacy}，兽技「${beast.skillName}」。

请为这只灵兽取一个富有仙侠气韵的名字，并写一段简短的传说来历（不超过 120 字）。
输出 JSON：
{ "name": "灵兽之名（不超过 6 字）", "legend": "灵兽的传说来历" }`;
  return [
    { role: 'system', content: SYSTEM_ROLE },
    { role: 'user', content: user },
  ];
}
