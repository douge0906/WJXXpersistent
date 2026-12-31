// 万劫问仙 · AI 世界导演：把游戏状态交给统一接口层，返回经过校验的结构化内容
// 无兜底：失败直接抛出 AiError，不产生任何预写剧情。
import type { GameState } from '../core/types';
import {
  buildBeastLegendMessages,
  buildCombatIntroMessages,
  buildDialogueMessages,
  buildEncounterMessages,
  buildNpcMessages,
  buildOutcomeMessages,
  buildPoiIntroMessages,
  type SceneContext,
} from './prompts';
import type { AiRuntime } from './runtime';
import {
  validateBeastLegend,
  validateCombatIntro,
  validateDialogue,
  validateEncounter,
  validateNpc,
  validateOutcome,
  validatePoiIntro,
  type BeastLegend,
  type CombatIntro,
  type DialogueReply,
  type EncounterChoice,
  type EncounterDef,
  type EncounterOutcome,
  type NpcDef,
  type PoiIntro,
} from './schemas';

export async function generateEncounter(
  runtime: AiRuntime,
  state: GameState,
  scene: SceneContext,
  trigger: string,
): Promise<EncounterDef> {
  const { data } = await runtime.runJson('event', { messages: buildEncounterMessages(state, scene, trigger) }, validateEncounter);
  return data;
}

export async function generateOutcome(
  runtime: AiRuntime,
  state: GameState,
  scene: SceneContext,
  encounter: EncounterDef,
  choice: EncounterChoice,
): Promise<EncounterOutcome> {
  const { data } = await runtime.runJson(
    'causality',
    { messages: buildOutcomeMessages(state, scene, encounter, choice) },
    validateOutcome,
  );
  return data;
}

export async function generatePoiIntro(
  runtime: AiRuntime,
  state: GameState,
  scene: SceneContext,
  poiName: string,
  poiKind: string,
): Promise<PoiIntro> {
  const { data } = await runtime.runJson(
    'story',
    { messages: buildPoiIntroMessages(state, scene, poiName, poiKind) },
    validatePoiIntro,
  );
  return data;
}

export async function generateNpc(
  runtime: AiRuntime,
  state: GameState,
  scene: SceneContext,
  role: string,
): Promise<NpcDef> {
  const { data } = await runtime.runJson('npc', { messages: buildNpcMessages(state, scene, role) }, validateNpc);
  return data;
}

export async function generateDialogue(
  runtime: AiRuntime,
  state: GameState,
  scene: SceneContext,
  npc: NpcDef,
  history: Array<{ speaker: 'npc' | 'player'; text: string }>,
  playerInput: string,
): Promise<DialogueReply> {
  const { data } = await runtime.runJson(
    'dialogue',
    { messages: buildDialogueMessages(state, scene, npc, history, playerInput) },
    validateDialogue,
  );
  return data;
}

export async function generateCombatIntro(
  runtime: AiRuntime,
  state: GameState,
  scene: SceneContext,
  enemyName: string,
): Promise<CombatIntro> {
  const { data } = await runtime.runJson(
    'combat',
    { messages: buildCombatIntroMessages(state, scene, enemyName) },
    validateCombatIntro,
  );
  return data;
}

export async function generateBeastLegend(
  runtime: AiRuntime,
  state: GameState,
  scene: SceneContext,
  beast: { kindName: string; name: string; evolved: boolean; intimacy: number; skillName: string },
): Promise<BeastLegend> {
  const { data } = await runtime.runJson(
    'beast',
    { messages: buildBeastLegendMessages(state, scene, beast) },
    validateBeastLegend,
  );
  return data;
}
