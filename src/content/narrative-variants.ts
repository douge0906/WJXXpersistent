// 万劫问仙 · 叙事变体词库（P16 离线渲染）
// 每类 4–6 种说法，由 narrative.ts 按 hash01(seed, beatId) 确定性挑选。

export interface NarrativeVariants {
  /** 标题前缀/后缀模板，{title} 为原事件标题 */
  titles: string[];
  /** 正文开场白，{text} 为原事件文本 */
  openers: string[];
  /** 选项改写前后缀（可选，{label} 为原选项名） */
  choicePrefixes: string[];
  /** 结算旁白（胜利/成功） */
  successLines: string[];
  /** 结算旁白（失败/受挫） */
  failureLines: string[];
}

export const CALM_VARIANTS: NarrativeVariants = {
  titles: ['{title}', '{title}', '闲记·{title}', '段子·{title}'],
  openers: [
    '{text}',
    '这一日风平浪静。{text}',
    '日子平淡如水，偏生遇上一桩小事。{text}',
    '你本想清静片刻，却还是撞见了。{text}',
  ],
  choicePrefixes: ['', '', '不妨', '且看', ''],
  successLines: ['你处理得妥当，心绪平和。', '小事一桩，倒也有几分意思。', '一切如常，却也不算无趣。', '你微微颔首，转身离去。'],
  failureLines: ['事情没按你想的走，倒也不算大碍。', '你摇了摇头，有些可惜。', '细雨打湿了衣角，也没甚要紧。', '小小波折，权当路上插曲。'],
};

export const STIR_VARIANTS: NarrativeVariants = {
  titles: ['{title}', '{title}', '{title}·异闻', '途中·{title}', '行路·{title}'],
  openers: [
    '{text}',
    '途经此地，你察觉到有些不对劲。{text}',
    '山风里夹着不同寻常的气息。{text}',
    '这一回不是寻常偶遇。{text}',
    '路还没走到头，事情先到了眼前。{text}',
  ],
  choicePrefixes: ['', '', '不如', '索性', ''],
  successLines: ['一番周旋，总算有了着落。', '事情办成了，你也算长了见识。', '你抓住了那个稍纵即逝的机会。', '这一路没有白走。'],
  failureLines: ['你晚了一步，只留下些许遗憾。', '事情没能如愿，好在还保得住性命。', '一次失手，让你多了几分警醒。', '该来的还是来了。'],
};

export const STORM_VARIANTS: NarrativeVariants = {
  titles: ['{title}', '{title}', '{title}·大劫', '劫至·{title}', '急变·{title}', '{title}·生死'],
  openers: [
    '{text}',
    '天光骤暗，你心头警兆大起。{text}',
    '变故来得毫无预兆。{text}',
    '呼吸之间，生死只在一线。{text}',
    '你握紧了手中之物，退路已经不多。{text}',
    '这一刻不能犹豫。{text}',
  ],
  choicePrefixes: ['', '', '只能', '必须', ''],
  successLines: ['你硬生生从这一劫里走了出来。', '险之又险，你护住了自己。', '此局凶险，你却抓住了那一线生机。', '劫后余惊未散，好在还站着。'],
  failureLines: ['这一击让你吃足了苦头。', '你几乎支撑不住，只勉强保住残躯。', '天意未肯相让，这一回难以周全。', '你咬牙撑下，可损失已经铸成。'],
};

export const VARIANT_BY_TONE: Record<'calm' | 'stir' | 'storm', NarrativeVariants> = {
  calm: CALM_VARIANTS,
  stir: STIR_VARIANTS,
  storm: STORM_VARIANTS,
};

/** 标题变体最长字数约束（与 ai/proposal.ts 一致） */
export const NARRATIVE_TITLE_MAX = 16;
/** 正文长度上限 */
export const NARRATIVE_BODY_MAX = 180;
/** 选项长度上限 */
export const NARRATIVE_LABEL_MAX = 14;

/** 语气对应的旁白修饰 */
export const TONE_MARK: Record<'calm' | 'stir' | 'storm', string> = {
  calm: '风轻云淡',
  stir: '风云渐起',
  storm: '劫云压顶',
};

/**
 * 离线对话/旁白变体：
 * - 玩家在事件中做选择后，根据好坏结果生成一句短评；
 * - 由 hash01 确定性选取，同一 seed 同一 beat 输出恒定。
 */
export const DIALOGUE_TEMPLATES: Record<'success' | 'failure' | 'neutral', string[]> = {
  success: ['稳住了。', '做得好。', '这一回像样。', '不赖。'],
  failure: ['可惜了。', '再稳些便好。', '下回莫要冲动。', '当心些。'],
  neutral: ['继续赶路吧。', '此后如何，尚未可知。', '走一步看一步。', '天机只显了半分。'],
};
