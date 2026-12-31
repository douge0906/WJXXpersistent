// 万劫问仙 · 脚本化 / 回放 AI Provider（离线模拟与回归测试专用，不是运行时兜底）
// - ScriptedAiProvider：按请求内容确定性生成合法 JSON（同一请求永远得到同一回答），并记录全部应答
// - ReplayAiProvider：按记录顺序原样回放，校验请求指纹，保证模拟结果可复现
import { createRng, hashString } from '../../core/rng';
import { AiError, type AiProvider, type AiRequest, type AiResponse, type AiTaskKind } from '../types';

export interface ScriptedAiRecord {
  kind: AiTaskKind;
  /** 请求消息拼接后的哈希（十进制字符串） */
  promptHash: string;
  text: string;
}

function joinPrompt(req: AiRequest): string {
  return req.messages.map((m) => `${m.role}:${m.content}`).join('\n');
}

export function promptHashOf(req: AiRequest): string {
  return String(hashString(joinPrompt(req)));
}

const PLACES = ['青石古道', '松风渡', '云隐坊市', '寒潭古碑', '丹霞谷', '万骨荒原', '碧落灵田', '星陨遗迹'];
const EVENT_TITLES = ['古碑异动', '松间遗符', '坊市奇人', '灵泉低语', '夜半剑鸣'];
const NPC_NAMES = ['玄尘子', '苏青禾', '陆无涯', '白芷', '墨千秋'];
const NPC_TITLES = ['守山长老', '丹房执事', '游方剑客', '灵植园主', '坊市掌柜'];
const NPC_TRAITS = ['沉静寡言，言必有物', '爽朗健谈，好结交同道', '精明世故，重利而不失义', '冷峻孤高，剑意凛然'];
const MONSTERS = ['苍狼', '赤瞳灵虎', '青鳞蟒'];

/** 按请求类型与请求内容确定性生成一段合法 JSON 文本 */
export function scriptedReply(req: AiRequest): string {
  const prompt = joinPrompt(req);
  const rng = createRng(hashString(`${req.kind}|${prompt}`) || 1);
  const place = rng.pick(PLACES);

  switch (req.kind) {
    case 'event': {
      const title = rng.pick(EVENT_TITLES);
      const text = `${place}雾气渐浓，你听见远处传来断续的钟声。石阶旁似有一物半掩于落叶之下，灵光若隐若现，仿佛在等你作出抉择。`;
      return JSON.stringify({
        title,
        text,
        choices: [
          { id: 'a', label: '上前探查', hint: '或有机缘，亦或凶险' },
          { id: 'b', label: '谨慎绕行', hint: '安稳无虞，错失机缘' },
        ],
      });
    }
    case 'causality': {
      const cultivation = rng.int(12, 36);
      const stones = rng.int(2, 10);
      const karma = rng.int(-1, 2);
      const hp = rng.chance(0.25) ? -rng.int(4, 14) : 0;
      const effects: Array<{ type: string; amount: number; note?: string }> = [
        { type: 'cultivation', amount: cultivation },
        { type: 'spiritStones', amount: stones },
        { type: 'karma', amount: karma },
      ];
      if (hp !== 0) effects.push({ type: 'hp', amount: hp });
      const outcome = `你在${place}探身细看，灵光散去，掌心多了一缕温热气息，修为隐隐增长。`;
      return JSON.stringify({
        outcome,
        effects,
        memory: `于${place}得机缘，修为 +${cultivation}。`,
      });
    }
    case 'story': {
      const title = rng.pick(['古碑铭文', '灵泉清响', '坊市烟火', '宗门钟声']);
      const description = `${place}风物清奇，石壁上隐约可见前人留下的剑痕，苔色深绿，偶有灵气流转。`;
      const rumors = ['传闻此地夜深时有剑客独坐论道。', '有人说灵脉之下藏着一枚古丹。', '近来妖气渐盛，行人稀少。'];
      return JSON.stringify({ title, description, rumor: rng.pick(rumors) });
    }
    case 'npc': {
      return JSON.stringify({
        name: rng.pick(NPC_NAMES),
        title: rng.pick(NPC_TITLES),
        personality: rng.pick(NPC_TRAITS),
        greeting: `道友从${place}而来？此地风物虽好，近来却不太平，可要听我一言？`,
      });
    }
    case 'dialogue': {
      return JSON.stringify({
        reply: `你问${place}之事，我倒知道几分。修行之路贵在稳字，宗门坊市之间自有往来，切莫贪快。`,
        memory: `与${place}中人物谈道，听其言而有所悟。`,
      });
    }
    case 'combat': {
      const monster = rng.pick(MONSTERS);
      return JSON.stringify({
        title: `妖气扑面`,
        text: `${place}草木倒伏，一只${monster}自暗处踱出，目露凶光，腥风扑面而来。`,
      });
    }
    case 'beast': {
      const surname = rng.pick(['墨', '霜', '赤', '青', '玄', '雪']);
      const given = rng.pick(['影', '霄', '牙', '鳞', '煞', '月']);
      return JSON.stringify({
        name: `${surname}${given}`,
        legend: `相传它曾在${place}独守灵脉三载，饮风露而通灵，后为有缘人所感，遂许同游。`,
      });
    }
    default: {
      // 'image' / 'test'：纯文本回答
      return `（脚本化应答）${place}——${req.kind} 已就绪。`;
    }
  }
}

export interface ScriptedAiOptions {
  /** 可注入固定时钟，默认 Date.now */
  now?: () => number;
}

/**
 * 脚本化 Provider：确定性应答 + 统计 + 记录，用于离线模拟。
 * 统计口径：calls 为调用次数；promptChars/completionChars 为字符数（中文 1 字符 ≈ 1 字）。
 */
export class ScriptedAiProvider implements AiProvider {
  readonly id = 'scripted';
  readonly name = '脚本化模拟（离线）';
  calls = 0;
  promptChars = 0;
  completionChars = 0;
  records: ScriptedAiRecord[] = [];
  private readonly now: () => number;

  constructor(opts: ScriptedAiOptions = {}) {
    this.now = opts.now ?? (() => Date.now());
  }

  async chat(req: AiRequest): Promise<AiResponse> {
    const started = this.now();
    const text = scriptedReply(req);
    const promptChars = joinPrompt(req).length;
    this.calls += 1;
    this.promptChars += promptChars;
    this.completionChars += text.length;
    this.records.push({ kind: req.kind, promptHash: promptHashOf(req), text });
    return {
      text,
      model: 'scripted-model',
      provider: 'scripted',
      usage: {
        promptTokens: estimateTokens(promptChars),
        completionTokens: estimateTokens(text.length),
        totalTokens: estimateTokens(promptChars + text.length),
      },
      ms: Math.max(0, this.now() - started),
      cached: false,
    };
  }

  getStats(): { calls: number; promptChars: number; completionChars: number } {
    return { calls: this.calls, promptChars: this.promptChars, completionChars: this.completionChars };
  }

  reset(): void {
    this.calls = 0;
    this.promptChars = 0;
    this.completionChars = 0;
    this.records = [];
  }
}

/** 粗略 token 估算：约 4 字符 1 token（仅用于离线统计，真实用量以服务端 usage 为准） */
export function estimateTokens(chars: number): number {
  return Math.ceil(chars / 4);
}

export interface ReplayAiOptions {
  /** 是否校验请求指纹（默认 true） */
  strict?: boolean;
}

/**
 * 回放 Provider：按记录顺序返回此前 ScriptedAiProvider 的真实应答。
 * 记录耗尽或请求指纹不符时抛 AiError（绝不编造回答）。
 */
export class ReplayAiProvider implements AiProvider {
  readonly id = 'replay';
  readonly name = '回放（离线）';
  calls = 0;
  cursor = 0;
  private readonly records: ScriptedAiRecord[];
  private readonly strict: boolean;

  constructor(records: ScriptedAiRecord[], opts: ReplayAiOptions = {}) {
    this.records = records.map((r) => ({ ...r }));
    this.strict = opts.strict ?? true;
  }

  async chat(req: AiRequest): Promise<AiResponse> {
    const rec = this.records[this.cursor];
    if (!rec) {
      throw new AiError('NETWORK', `回放记录已耗尽（共 ${this.records.length} 条，第 ${this.cursor + 1} 次请求无记录）`);
    }
    if (this.strict) {
      if (rec.kind !== req.kind) {
        throw new AiError('INVALID_SCHEMA', `回放不匹配：第 ${this.cursor + 1} 条记录类型为 ${rec.kind}，实际请求为 ${req.kind}`);
      }
      const h = promptHashOf(req);
      if (rec.promptHash !== h) {
        throw new AiError('INVALID_SCHEMA', `回放不匹配：第 ${this.cursor + 1} 条记录请求指纹不符`);
      }
    }
    this.cursor += 1;
    this.calls += 1;
    return {
      text: rec.text,
      model: 'replay-model',
      provider: 'replay',
      usage: {
        promptTokens: estimateTokens(joinPrompt(req).length),
        completionTokens: estimateTokens(rec.text.length),
        totalTokens: estimateTokens(joinPrompt(req).length + rec.text.length),
      },
      ms: 0,
      cached: false,
    };
  }

  remaining(): number {
    return this.records.length - this.cursor;
  }
}
