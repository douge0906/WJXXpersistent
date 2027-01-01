// 万劫问仙 · 新手指引（首次踏入此界时展示一次）
import { GUIDE_SEEN_KEY } from '../core/constants';
import { button, el } from './dom';

export interface GuideHandlers {
  onClose(): void;
}

const GUIDE_LINES: Array<{ key: string; title: string; text: string }> = [
  { key: 'WASD', title: '行走大地', text: 'WASD 移动，Q / R 旋转视角，踏入未知之地会遇人遇事。' },
  { key: 'E', title: '互动地标', text: '靠近地标按 E 进入：村落、宗门可访人问道，传送阵可往来已到访之阵，遗迹、秘境、妖巢潜藏凶险。' },
  { key: '传送', title: '传送阵往来', text: '亲身到访过的传送阵会自动激活，启动后可按距离耗灵石瞬移至其它已激活的传送阵。先后到访灵脉与坊市、妖巢与灵草园等配对地标，可触发区域事件链增益。' },
  { key: '洞府', title: '安家洞府', text: 'HUD「洞府」经营安身之所：晋升品阶解锁更多灵田畦，播种收获灵草；聚灵阵提升修为所得，丹房还可提升炼丹品质。' },
  { key: '7/8', title: '自创术法', text: '百艺「自创」分页消耗灵石与五行灵材悟创专属术法，载入技能槽 7/8；异元素命中接连触发五行连携与反应。' },
  { key: 'G', title: '采集灵材', text: '在灵田、矿脉、妖穴按 G 采集灵草、矿石与妖丹。' },
  { key: 'B', title: '百艺修行', text: '按 B 打开百艺：炼丹、炼器、符箓、阵法、御兽，各有玩法。' },
  { key: '1-6', title: '术法剑修', text: '数字键 1–4 施放术法 / 剑诀 / 符箓 / 丹术，5–6 御剑；左键或 J 普攻，Shift / 空格闪避。' },
  { key: 'T', title: '破境与天劫', text: '修为圆满后按 T（或 HUD「破境」）冲击下一境界；踏入元婴及以上须渡天劫。' },
  { key: 'N', title: '宗门事务', text: '按 N 打开宗门：尚未入宗可择师门，入门后可接宗门任务、攒贡献晋级、参加宗门大比，并在藏经阁以贡献修习功法。三宗声望越高坊市购价越优，转投他门须献 50 灵石。' },
  { key: '领地', title: '领地争夺', text: '宗门事务中可出征无主之地：胜之则纳入治下，每日产出灵石，隔日便可收取（最多积压七日），治下之地或遭敌袭、须固守防务。' },
  { key: '轮回', title: '图鉴与轮回', text: '所见所识录入图鉴，跨前世累计；一世终了可转世继承传承点与天赋。' },
];

/** 是否已看过新手指引 */
export function guideSeen(): boolean {
  try {
    return typeof localStorage !== 'undefined' && localStorage.getItem(GUIDE_SEEN_KEY) === '1';
  } catch {
    return false;
  }
}

export function markGuideSeen(): void {
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(GUIDE_SEEN_KEY, '1');
  } catch {
    /* ignore */
  }
}

export function createGuideModal(handlers: GuideHandlers): { root: HTMLDivElement; destroy(): void } {
  const lines = el('div', { className: 'guide-list', attrs: { id: 'guide-list' } });
  for (const g of GUIDE_LINES) {
    lines.appendChild(
      el('div', { className: 'guide-item' }, [
        el('span', { className: 'guide-key', text: g.key }),
        el('div', { className: 'guide-text' }, [
          el('div', { className: 'guide-title', text: g.title }),
          el('div', { className: 'guide-desc', text: g.text }),
        ]),
      ]),
    );
  }

  const modal = el('div', { className: 'modal guide-modal', attrs: { id: 'guide-modal' } }, [
    el('div', { className: 'modal-title', text: '初入仙途' }),
    el('div', {
      className: 'modal-subtitle',
      text: '天地无有定稿，所遇之人、所见之事、所结之因果，皆由大模型实时生成。',
    }),
    lines,
    el('div', { className: 'modal-actions' }, [
      button(
        '开始修行',
        'btn btn-small btn-primary',
        () => {
          markGuideSeen();
          handlers.onClose();
        },
        { id: 'btn-guide-start' },
      ),
    ]),
  ]);

  const root = el('div', { className: 'modal-backdrop' }, [modal]);
  return { root, destroy: () => root.remove() };
}
