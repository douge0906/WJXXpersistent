import type { EventTemplate } from '../core/types';

/**
 * 事件模板池（M1：12 个模板，日常/奇遇/危机 各 4 个）
 * - 选项 hint 必须写清具体数值或风险，方便玩家决策
 * - once 事件只触发一次
 */
export const EVENT_TEMPLATES: EventTemplate[] = [
  // ── 日常 ──────────────────────────────────────────────
  {
    id: 'daily_herbs',
    category: 'daily',
    title: '山涧灵草',
    text: '晨雾未散，你在山涧石缝间发现一株叶片泛着微光的灵草。',
    weight: 12,
    tileTypes: ['herb', 'wild', 'river'],
    options: [
      {
        id: 'pick',
        label: '小心采下',
        hint: '气运检定 DC40；成功：灵石+10、修为+6；失败：修为+2',
        check: { attr: 'luck', dc: 40, label: '采药' },
        success: { spiritStones: 10, cultivation: 6, log: '灵草卖了十块灵石。' },
        failure: { cultivation: 2, log: '手一抖，灵草碎了大半，只余一点药性。' },
      },
      {
        id: 'leave',
        label: '留下根须，只取半株',
        hint: '稳定：修为+4',
        success: { cultivation: 4, log: '你留了根须，取了半株，心中安定。' },
      },
    ],
  },
  {
    id: 'daily_market',
    category: 'daily',
    title: '坊市摆摊',
    text: '坊市里人来人往。你摆开一块旧布，把平日里攒下的零碎物件摊在上面。',
    weight: 12,
    tileTypes: ['town', 'village'],
    options: [
      {
        id: 'haggle',
        label: '吆喝揽客',
        hint: '气运检定 DC45；成功：灵石+15；失败：灵石+3、心境-2',
        check: { attr: 'luck', dc: 45, label: '揽客' },
        success: { spiritStones: 15, log: '今天运气不错，赚了十五块灵石。' },
        failure: { spiritStones: 3, attrs: { mood: -2 }, log: '吆喝半日，只卖出几块灵石。' },
      },
      {
        id: 'quiet',
        label: '安静守着摊子',
        hint: '稳定：灵石+5、心境+2',
        success: { spiritStones: 5, attrs: { mood: 2 }, log: '守了一天摊，心境反而平和了些。' },
      },
    ],
  },
  {
    id: 'daily_meditate',
    category: 'daily',
    title: '夜观星象',
    text: '夜里你坐在院中，看见一道流星划破长空，心中忽有所感。',
    weight: 10,
    tileTypes: ['spirit', 'sect', 'wild'],
    options: [
      {
        id: 'insight',
        label: '凝神参悟',
        hint: '悟性检定 DC50；成功：修为+12、悟性+1；失败：修为+4',
        check: { attr: 'comprehension', dc: 50, label: '参悟' },
        success: { cultivation: 12, attrs: { comprehension: 1 }, log: '星象如画卷展开，你悟到一丝天地之理。' },
        failure: { cultivation: 4, log: '看得久了，只觉眼皮发沉。' },
      },
      {
        id: 'sleep',
        label: '回屋歇息',
        hint: '心境+3、修为+2',
        success: { attrs: { mood: 3 }, cultivation: 2, log: '一夜好眠，醒来神清气爽。' },
      },
    ],
  },
  {
    id: 'daily_tea',
    category: 'daily',
    title: '山道茶棚',
    text: '山道边有间茶棚，卖茶的老翁说书讲古，讲的是百年前一位剑修飞升的故事。',
    weight: 10,
    tileTypes: ['town', 'river', 'wild'],
    options: [
      {
        id: 'listen',
        label: '坐下听一段',
        hint: '花费灵石 2；心境+3、修为+3',
        cost: { spiritStones: -2 },
        success: { attrs: { mood: 3 }, cultivation: 3, log: '老翁讲得生动，你听得出神。' },
      },
      {
        id: 'ask',
        label: '请教剑修旧事',
        hint: '悟性检定 DC55；成功：悟性+2、修为+6；失败：灵石-2',
        cost: { spiritStones: -2 },
        check: { attr: 'comprehension', dc: 55, label: '请教' },
        success: { attrs: { comprehension: 2 }, cultivation: 6, log: '老翁眯眼一笑，说了一句让你琢磨许久的话。' },
        failure: { log: '老翁只是摇头，不肯多言。' },
      },
    ],
  },

  // ── 奇遇 ──────────────────────────────────────────────
  {
    id: 'adv_ruins',
    category: 'adventure',
    title: '荒山遗迹',
    text: '暴雨冲开了荒山一处塌陷的石门，门后隐约有微光。',
    weight: 7,
    tileTypes: ['secret', 'wild'],
    options: [
      {
        id: 'enter',
        label: '推门而入',
        hint: '根骨检定 DC50；成功：灵石+20、修为+15；失败：气血-20、心境-3',
        check: { attr: 'physique', dc: 50, label: '探遗迹' },
        success: { spiritStones: 20, cultivation: 15, log: '你在石室里找到一袋灵石和半卷残经。' },
        failure: { hp: -20, attrs: { mood: -3 }, log: '石门突然坍塌，你被碎石砸中，狼狈逃出。' },
      },
      {
        id: 'bow',
        label: '先向门内行一礼',
        hint: '心境检定 DC45；成功：修为+10、心境+2；失败：修为+3',
        check: { attr: 'mood', dc: 45, label: '行礼' },
        success: { cultivation: 10, attrs: { mood: 2 }, log: '你行礼之后，门内微光散去，似有一缕清气入体。' },
        failure: { cultivation: 3, log: '你等了片刻，门内再无声息。' },
      },
      {
        id: 'leave',
        label: '绕道离去',
        hint: '无变化，心境+1',
        success: { attrs: { mood: 1 }, log: '你绕开了这处遗迹，不贪不惧。' },
      },
    ],
  },
  {
    id: 'adv_merchant',
    category: 'adventure',
    title: '行脚商人',
    text: '一名背着旧木箱的行脚商人拦住你，箱子里似乎装着些稀奇物件。',
    weight: 8,
    tileTypes: ['town', 'village', 'river'],
    options: [
      {
        id: 'buy',
        label: '花 20 灵石买一件',
        hint: '花费灵石 20；气运检定 DC50；成功：修为+20；失败：修为+5',
        requires: { minStones: 20 },
        cost: { spiritStones: -20 },
        check: { attr: 'luck', dc: 50, label: '鉴宝' },
        success: { cultivation: 20, log: '你挑中一件旧物，回去细看竟是一块温养神魂的玉片。' },
        failure: { cultivation: 5, log: '买回来的东西平平无奇，只能当个教训。' },
      },
      {
        id: 'trade_info',
        label: '与他攀谈',
        hint: '悟性检定 DC40；成功：悟性+1、修为+5；失败：无变化',
        check: { attr: 'comprehension', dc: 40, label: '攀谈' },
        success: { attrs: { comprehension: 1 }, cultivation: 5, log: '商人随口讲了几个修行界的门道。' },
        failure: { log: '商人急着赶路，只草草应了几句。' },
      },
      {
        id: 'decline',
        label: '摆手离开',
        hint: '无变化',
        success: { log: '你摆摆手，继续赶路。' },
      },
    ],
  },
  {
    id: 'adv_old_man',
    category: 'adventure',
    title: '白发老者',
    text: '一位白发老者坐在路边，闭目养神，身前放着一只缺了口的陶碗。',
    weight: 7,
    tileTypes: ['town', 'village', 'wild'],
    options: [
      {
        id: 'give',
        label: '放下一块灵石',
        hint: '花费灵石 3；心境检定 DC40；成功：心境+3、修为+8；失败：心境+1',
        requires: { minStones: 3 },
        cost: { spiritStones: -3 },
        check: { attr: 'mood', dc: 40, label: '施舍' },
        success: { attrs: { mood: 3 }, cultivation: 8, log: '老者睁眼看了你一眼，轻声说了句“善”。' },
        failure: { attrs: { mood: 1 }, log: '老者没有睁眼，你却觉得心里松快了些。' },
      },
      {
        id: 'talk',
        label: '恭敬问路',
        hint: '气运检定 DC45；成功：修为+10；失败：无变化',
        check: { attr: 'luck', dc: 45, label: '问路' },
        success: { cultivation: 10, log: '老者指了条小路，说那边有前人留下的洞府。' },
        failure: { log: '老者只是摇了摇头。' },
      },
    ],
  },
  {
    id: 'adv_spring',
    category: 'adventure',
    title: '灵泉偶遇',
    text: '你在深山中发现一眼温泉，泉水清澈，泛着淡淡灵气。',
    weight: 7,
    tileTypes: ['spirit', 'river', 'herb'],
    options: [
      {
        id: 'soak',
        label: '入泉调息',
        hint: '根骨检定 DC45；成功：气血+15、修为+8；失败：心境-2、修为+2',
        check: { attr: 'physique', dc: 45, label: '调息' },
        success: { hp: 15, cultivation: 8, log: '灵气入体，旧伤尽消。' },
        failure: { attrs: { mood: -2 }, cultivation: 2, log: '泉水过烫，你匆匆上岸，心神不宁。' },
      },
      {
        id: 'bottle',
        label: '装一瓶带走',
        hint: '花费灵石 0；灵石+8',
        success: { spiritStones: 8, log: '你装了泉水，到坊市换了几块灵石。' },
      },
    ],
  },

  // ── 危机 ──────────────────────────────────────────────
  {
    id: 'crisis_bandit',
    category: 'crisis',
    title: '路遇劫修',
    text: '山道上窜出两名散修，手持法器，要你留下买路钱。',
    weight: 7,
    tileTypes: ['wild', 'river', 'village'],
    options: [
      {
        id: 'fight',
        label: '迎战',
        hint: '根骨检定 DC55；成功：灵石+15、修为+10；失败：气血-25、灵石-10',
        check: { attr: 'physique', dc: 55, label: '迎战' },
        success: { spiritStones: 15, cultivation: 10, log: '你击退了两名劫修，还得了他们掉落的灵石。' },
        failure: { hp: -25, spiritStones: -10, log: '你被劫修打伤，身上灵石也被搜刮了大半。' },
      },
      {
        id: 'pay',
        label: '破财消灾',
        hint: '花费灵石 12；无风险',
        requires: { minStones: 12 },
        cost: { spiritStones: -12 },
        success: { log: '你扔出灵石，劫修骂骂咧咧地走了。' },
      },
      {
        id: 'flee',
        label: '转身就跑',
        hint: '气运检定 DC50；成功：无变化；失败：气血-15、心境-2',
        check: { attr: 'luck', dc: 50, label: '逃遁' },
        success: { log: '你钻进树林，甩掉了劫修。' },
        failure: { hp: -15, attrs: { mood: -2 }, log: '你没跑多远就被追上，挨了一记法术。' },
      },
    ],
  },
  {
    id: 'crisis_demon',
    category: 'crisis',
    title: '心魔低语',
    text: '夜里打坐时，你忽然听见心底有个声音，劝你放弃这条看不到尽头的修行路。',
    weight: 6,
    minRealm: 1,
    options: [
      {
        id: 'resist',
        label: '守心不动',
        hint: '心境检定 DC55；成功：心境+3、修为+8；失败：心魔+8、心境-3',
        check: { attr: 'mood', dc: 55, label: '守心' },
        success: { attrs: { mood: 3 }, cultivation: 8, log: '你守住道心，那声音渐渐散去。' },
        failure: { heartDemon: 8, attrs: { mood: -3 }, log: '你被低语扰乱，心口闷痛，久久不散。' },
      },
      {
        id: 'give_in',
        label: '任其蔓延',
        hint: '心魔-2（暂时平息）、修为-5',
        success: { heartDemon: -2, cultivation: -5, log: '你顺着那声音想了很久，修为反而倒退了些。' },
      },
    ],
  },
  {
    id: 'crisis_beast',
    category: 'crisis',
    title: '山兽袭扰',
    text: '一头毛色漆黑的野猪从林中冲出，直奔你而来。',
    weight: 7,
    tileTypes: ['wild', 'herb', 'secret'],
    options: [
      {
        id: 'kill',
        label: '正面迎击',
        hint: '根骨检定 DC50；成功：灵石+8、修为+6；失败：气血-20',
        check: { attr: 'physique', dc: 50, label: '迎击' },
        success: { spiritStones: 8, cultivation: 6, log: '你制服了野猪，剥下皮毛换了灵石。' },
        failure: { hp: -20, log: '野猪撞在你腿上，你摔了个跟头。' },
      },
      {
        id: 'climb',
        label: '攀上树躲避',
        hint: '气运检定 DC45；成功：无变化；失败：气血-10',
        check: { attr: 'luck', dc: 45, label: '躲避' },
        success: { log: '你在树上待了半个时辰，野猪悻悻而去。' },
        failure: { hp: -10, log: '树枝折断，你摔下来磕破了额头。' },
      },
    ],
  },
  {
    id: 'crisis_rob_road',
    category: 'crisis',
    title: '同门倾轧',
    text: '一名同辈修士冷着脸拦在你面前，说你抢了他的机缘。',
    weight: 6,
    minRealm: 1,
    tileTypes: ['sect', 'town'],
    options: [
      {
        id: 'argue',
        label: '据理力争',
        hint: '悟性检定 DC55；成功：心境+2；失败：心魔+5、灵石-5',
        check: { attr: 'comprehension', dc: 55, label: '论理' },
        success: { attrs: { mood: 2 }, log: '你条理分明，对方无话可说，拂袖而去。' },
        failure: { heartDemon: 5, spiritStones: -5, log: '你被对方一通抢白，憋了一肚子气，还赔了几块灵石。' },
      },
      {
        id: 'yield',
        label: '退让一步',
        hint: '心境-2、修为+3',
        success: { attrs: { mood: -2 }, cultivation: 3, log: '你退了一步，心里却记下了这一笔。' },
      },
    ],
  },
];

export function getTemplate(id: string): EventTemplate | undefined {
  return EVENT_TEMPLATES.find((t) => t.id === id);
}
