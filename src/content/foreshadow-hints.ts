// 万劫问仙 · 伏笔暗示文本池（P16 导演与叙事）
// 每条事件链与关键事件至少提供 3 句不同口吻的暗示，供导演开伏笔时按种子确定性选取。

/** 事件链默认伏笔暗示（key 为 chainId） */
export const CHAIN_HINTS: Record<string, string[]> = {
  ancient_tomb: [
    '荒山深处似有旧碑残影，夜里常闻低语。',
    '途经荒岭，你总觉脚下埋着无人知晓的旧事。',
    '古墓方向的天色比别处更沉，像有什么未了。',
    '残破碑文一闪而过，上面刻着的名字你并不认识。',
  ],
  merchant_caravan: [
    '坊市里近来多了几支行色匆匆的商队，出价却怪得很。',
    '有人说城外商道上丢了货，也丢了人。',
    '驿站方向传来模糊的传闻，压价压得太过分了。',
  ],
  heart_demon: [
    '静坐时，你似乎听见另一个人在心里轻轻叹气。',
    '近来总有一个念头挥之不去，像在提醒你什么。',
    '梦里出现过一张与你相似的脸，醒来却记不真切了。',
  ],
  sect_intrigue: [
    '宗门执事堂里近来有些走动频繁，夜间常有人出入藏经阁。',
    '内门试炼的名册似乎被人动过手脚。',
    '巡山时，你总觉得同门看你的目光里藏着别的意思。',
  ],
  star_ruin: [
    '北边夜空近来总是泛着一层淡青色的光。',
    '有牧民说夜里有东西坠进了荒原。',
    '你抬头时，看见一道星痕划过，久久没有散去。',
  ],
  forgotten_ferry: [
    '近来江上起雾时，总有一盏青灯在芦苇深处若隐若现。',
    '你梦见自己站在渡口，水面静得映不出人影。',
    '有人说忘川的摆渡人只载心中有旧事未了的人。',
  ],
  celestial_gate: [
    '近来星陨旧地与忘川渡口的方向，夜夜各有一道光遥遥相对。',
    '你梦见一座白玉门立在雪峰之上，门缝里漏出星辉。',
    '有人说星门只在星陨与忘川两桩因果都了结之后才会现身。',
  ],
};

/** 关键事件伏笔暗示池（key 为模板 id） */
export const TEMPLATE_HINTS: Record<string, string[]> = {
  adv_ruins: [
    '荒山遗迹的石门后传来微弱回声，仿佛在等谁来。',
    '遗迹里的旧物似乎与你日后要走的路有关。',
    '离开时，你回头望了一眼——那里有什么还没完结。',
  ],
  adv_merchant: [
    '行脚商人低声说，过几日商道上会有大事发生。',
    '他袖口露出的半张地图，指着更远的地方。',
    '这笔买卖背后，似乎牵着一条更大的线。',
  ],
  adv_old_man: [
    '白发老者临走前望了你一眼，像在认谁。',
    '他留下的那句话，你当时没听懂。',
    '老者说自己还会再来，却没说是何年何月。',
  ],
  adv_abode: [
    '洞府石门尚未完全打开，门后似另有天地。',
    '石壁上的旧刻痕像在描摹某种未竟之局。',
    '你在洞府深处听见隐约剑鸣，却又不见剑影。',
  ],
  adv_spring: [
    '泉水之中倒映出陌生地形，一闪即逝。',
    '你饮下灵泉，只觉体内似有一线旧因被牵动。',
    '泉眼附近有被人动过的痕迹，来人走得匆忙。',
  ],
  adv_scroll: [
    '残卷只剩半篇，另半篇似流落在别处。',
    '卷末题着一行旧字，落款已被虫蛀。',
    '你读得越快，越觉得这套功法背后另有出处。',
  ],
  high_void_insight: [
    '虚空之中有句话没有说完，消散在风里。',
    '你隐约看见天穹裂开一道细纹，转瞬即逝。',
    '那道灵光似乎指向一个尚未开启的境界。',
  ],
  high_sword_mound: [
    '剑冢深处仍有一柄残剑在轻轻震颤。',
    '古剑上的铭文只辨认出一半，另一半像被抹去。',
    '剑意临身时，你仿佛看见两位旧主隔世对望。',
  ],
  past_life_echo: [
    '旧梦残影里有个背影，醒来后始终无法忘记。',
    '前世的片段在你识海闪回，似有要事未完。',
    '你总觉得这条路很久以前曾经走过一次。',
  ],
  daily_storyteller: [
    '说书人今日多讲了一段旁人没听过的旧闻。',
    '台下有人插了句话，说书人却忽然沉默。',
    '故事停在紧要处，说书人说改日再续。',
  ],
};

/** 默认暗示池（未配置模板回退） */
export const DEFAULT_HINTS: string[] = [
  '近来你总觉得有些事还没完，像一根线牵在远处。',
  '旧事并未随风散去，或许在某个日子里还会冒头。',
  '有些伏笔埋在日常里，等将来才见分晓。',
];

/** 根据来源模板取所有可选暗示 */
export function hintsForSource(sourceTemplateId: string): string[] {
  if (sourceTemplateId.startsWith('chain_')) {
    const chainId = sourceTemplateId.replace(/^chain_/, '').replace(/_alt$/, '').replace(/_\d+$/, '');
    const mapped: Record<string, string> = {
      tomb: 'ancient_tomb',
      caravan: 'merchant_caravan',
      heart: 'heart_demon',
      sect: 'sect_intrigue',
      star: 'star_ruin',
      ferry: 'forgotten_ferry',
      gate: 'celestial_gate',
    };
    const cid = mapped[chainId];
    if (cid && CHAIN_HINTS[cid]) return CHAIN_HINTS[cid];
  }
  return TEMPLATE_HINTS[sourceTemplateId] ?? DEFAULT_HINTS;
}

/** 模板链或事件到默认兑现目标 */
export const PAYOFF_TARGETS: Record<string, string> = {
  adv_ruins: 'chain_tomb_1',
  adv_merchant: 'chain_caravan_1',
  adv_abode: 'chain_tomb_2',
  adv_scroll: 'chain_tomb_1',
  high_sword_mound: 'chain_tomb_3',
  chain_tomb_1: 'chain_tomb_2',
  chain_tomb_2: 'chain_tomb_3',
  chain_caravan_1: 'chain_caravan_2',
  chain_caravan_2: 'chain_caravan_3',
  chain_heart_1: 'chain_heart_2',
  chain_heart_2: 'chain_heart_3',
  chain_sect_1: 'chain_sect_2',
  chain_sect_2: 'chain_sect_3',
  chain_star_1: 'chain_star_2',
  chain_star_2: 'chain_star_3',
  chain_ferry_1: 'chain_ferry_2',
  chain_ferry_2: 'chain_ferry_3',
  chain_gate_1: 'chain_gate_2',
  chain_gate_2: 'chain_gate_3',
};

/** 兑现目标模板对应的伏笔背景提示 */
export const PAYOFF_HINTS: Record<string, string[]> = {
  chain_tomb_1: [
    '旧碑上的残字与眼前荒冢隐隐对得上。',
    '此前的惊鸿一瞥，终于指向这座荒冢。',
  ],
  chain_tomb_2: [
    '先前那道石门又出现了，这一次没有符箓封着。',
    '旧事绕回原点，你不得不踏进这座古墓。',
  ],
  chain_tomb_3: [
    '一路线索汇集在这里，连风都像屏住了气。',
    '古墓最深处，有什么东西一直等到今天。',
  ],
  chain_caravan_1: [
    '商队疑云终于摆到了台前。',
    '那段传闻并不是空穴来风。',
  ],
  chain_caravan_2: [
    '驿站失窃的线索，与先前商道上缺失的货物连上了。',
    '丢货丢人的旧事，如今有了下文。',
  ],
  chain_caravan_3: [
    '黑水夜渡，真正的答案就在对岸。',
    '此前所有的耳目，都指向了这一个夜晚。',
  ],
  chain_caravan_3_alt: [
    '古墓里那道纹路，竟在黑水之下又出现了。',
    '当年的古戒与古棺，在河底等着一个旧人。',
  ],
  chain_heart_1: [
    '心底那道声音终于开口，打开了问心的门。',
    '压下去许久的念头，此刻再也压不住了。',
  ],
  chain_heart_2: [
    '问心之后还有问业，旧因果一桩桩排开了。',
    '心湖微澜之下，藏着更深的旧债。',
  ],
  chain_heart_3: [
    '那个与你相似的身影走到对面，等你作答。',
    '走到这一步，心魔不再藏身，只与你对坐。',
  ],
  chain_sect_1: [
    '宗门暗流从这一夜开始涌动。',
    '你听到了不该听的话。',
  ],
  chain_sect_2: [
    '试炼的名册果然有问题，有人等不及了。',
    '内门试炼的每一步都像在试探你。',
  ],
  chain_sect_3: [
    '对质就在议事堂，所有暗流汇到这一刻。',
    '执事的名册摊开了，真相等你一句话。',
  ],
  chain_sect_3_alt: [
    '你从心魔手里走回来，问心殿的香已经点上了。',
    '执事之事暂搁一旁，长老要你先问一问自己的心。',
  ],
  chain_star_1: [
    '北方的星陨终于有了下落。',
    '天坠之处就在眼前。',
  ],
  chain_star_2: [
    '黑石门后，星光流成一条路。',
    '星陨遗迹的深处，还有更大的东西。',
  ],
  chain_star_3: [
    '星核悬在尽头，像一颗只等有缘人的心。',
    '星轨缓缓旋转，等你做一个选择。',
  ],
  chain_ferry_1: [
    '江雾散去，乌篷船依旧泊在原处。',
    '青灯明明灭灭，像在等你登船。',
  ],
  chain_ferry_2: [
    '水中倒影不再是你熟悉的面孔。',
    '旧宅的影像在江心浮现，等你细看。',
  ],
  chain_ferry_3: [
    '渡口就在雾气尽头，一碗清汤端在面前。',
    '摆渡人不说话，只等你决定喝或不喝。',
  ],
  chain_gate_1: [
    '星辉与江雾在梦中交叠，白玉门的轮廓终于现身。',
    '那枚星纹石钥不是凭空而来，它在等两段因果都走到尽头。',
  ],
  chain_gate_2: [
    '星门之后站着你走过的每一条路。',
    '旧影不发一言，只等你照心而答。',
  ],
  chain_gate_3: [
    '星河倒悬在门后，星纹石钥在掌中发烫。',
    '推开这扇门，此后所行之路再不可回头。',
  ],
};

/** 按来源模板与种子确定性挑一句暗示 */
export function pickForeshadowHint(sourceTemplateId: string, seed: number): string {
  const pool = hintsForSource(sourceTemplateId);
  const h = hash01Local(seed, flashCode(sourceTemplateId));
  return pool[Math.abs(Math.floor(h * pool.length)) % pool.length];
}

/** 兑现模板对应的暗示（用于伏笔被兑现时的叙述） */
export function pickPayoffHint(templateId: string, seed: number): string | undefined {
  const pool = PAYOFF_HINTS[templateId];
  if (!pool || pool.length === 0) return undefined;
  const h = hash01Local(seed, flashCode(templateId) + 97);
  return pool[Math.abs(Math.floor(h * pool.length)) % pool.length];
}

/** 伏笔在本回合到期兑现时，给故事线加一条提示（可选） */
export const PAYOFF_CHAIN_HINTS: Record<string, string> = {
  chain_tomb_1: '荒冢残碑',
  chain_tomb_2: '古墓入口',
  chain_tomb_3: '古墓封印',
  chain_caravan_1: '商队同行',
  chain_caravan_2: '驿站失窃',
  chain_caravan_3: '夜渡黑水',
  chain_caravan_3_alt: '黑水沉棺',
  chain_heart_1: '心魔·问心',
  chain_heart_2: '心魔·问业',
  chain_heart_3: '心魔·问道',
  chain_sect_1: '宗门暗流',
  chain_sect_2: '内门试炼',
  chain_sect_3: '执事对质',
  chain_sect_3_alt: '问心殿',
  chain_star_1: '星陨天坠',
  chain_star_2: '星陨遗迹',
  chain_star_3: '星陨星核',
  chain_ferry_1: '忘川夜渡',
  chain_ferry_2: '忘川旧影',
  chain_ferry_3: '忘川渡口',
  chain_gate_1: '星门遗钥',
  chain_gate_2: '星门问心',
  chain_gate_3: '星门开阖',
};

function hash01Local(seed: number, a: number): number {
  let h = (seed ^ Math.imul(a + 1, 0x9e3779b1) ^ Math.imul(a, 0x85ebca77)) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x7feb352d) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 0x846ca68b) >>> 0;
  h = (h ^ (h >>> 16)) >>> 0;
  return h / 4294967296;
}

function flashCode(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (Math.imul(h, 31) + s.charCodeAt(i)) >>> 0;
  return h;
}
