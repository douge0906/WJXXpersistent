// 万劫问仙 · AI 调用预算闸门（P19）
// 独立 localStorage 键，不进存档；预算只限制「发不发请求」，不参与游戏逻辑与回放指纹。

export const BUDGET_KEY = 'wanjie-ai-budget-v1';

export interface AIBudgetState {
  /** 本地日期 YYYY-MM-DD */
  day: string;
  /** 当日已调用次数 */
  calls: number;
  /** 最近一次记账的回合 */
  turn: number;
  /** 该回合已调用次数 */
  turnCalls: number;
}

function storage(): Storage | null {
  try {
    if (typeof localStorage !== 'undefined') return localStorage;
  } catch {
    /* ignore */
  }
  return null;
}

function today(now?: number): string {
  const d = new Date(now ?? Date.now());
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const da = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${da}`;
}

export function defaultBudget(now?: number): AIBudgetState {
  return { day: today(now), calls: 0, turn: -1, turnCalls: 0 };
}

export function loadBudget(now?: number): AIBudgetState {
  const st = storage();
  if (!st) return defaultBudget(now);
  try {
    const raw = st.getItem(BUDGET_KEY);
    if (!raw) return defaultBudget(now);
    const obj = JSON.parse(raw) as Partial<AIBudgetState>;
    const day = typeof obj.day === 'string' && obj.day.length === 10 ? obj.day : today(now);
    const calls = typeof obj.calls === 'number' && Number.isFinite(obj.calls) && obj.calls >= 0 ? Math.floor(obj.calls) : 0;
    const turn = typeof obj.turn === 'number' && Number.isFinite(obj.turn) ? Math.floor(obj.turn) : -1;
    const turnCalls = typeof obj.turnCalls === 'number' && Number.isFinite(obj.turnCalls) && obj.turnCalls >= 0
      ? Math.floor(obj.turnCalls) : 0;
    const base = { day, calls, turn, turnCalls };
    if (day !== today(now)) {
      base.day = today(now);
      base.calls = 0;
      base.turnCalls = 0;
    }
    return base;
  } catch {
    return defaultBudget(now);
  }
}

export function saveBudget(b: AIBudgetState): void {
  const st = storage();
  if (!st) return;
  try {
    st.setItem(BUDGET_KEY, JSON.stringify(b));
  } catch {
    /* ignore */
  }
}

export function resetBudget(now?: number): AIBudgetState {
  const b = defaultBudget(now);
  saveBudget(b);
  return b;
}

export interface BudgetLimits {
  aiBudgetPerTurn: number;
  aiDailyCallCap: number;
}

export interface BudgetCheck {
  ok: boolean;
  reason?: string;
  state: AIBudgetState;
}

/** 判定某回合是否还能调用 AI（不写存储） */
export function checkBudget(limits: BudgetLimits, turn: number, now?: number): BudgetCheck {
  const state = loadBudget(now);
  if (limits.aiBudgetPerTurn <= 0) return { ok: false, reason: '每回合预算为 0', state };
  if (limits.aiDailyCallCap <= 0) return { ok: false, reason: '每日预算为 0', state };
  if (state.calls >= limits.aiDailyCallCap) return { ok: false, reason: `已达每日上限 ${limits.aiDailyCallCap} 次`, state };
  if (state.turn === turn && state.turnCalls >= limits.aiBudgetPerTurn) {
    return { ok: false, reason: `本回合已调用 ${limits.aiBudgetPerTurn} 次`, state };
  }
  return { ok: true, state };
}

/** 记一次调用（成功发出请求后调用） */
export function recordBudgetCall(turn: number, now?: number): AIBudgetState {
  const state = loadBudget(now);
  if (state.day !== today(now)) {
    state.day = today(now);
    state.calls = 0;
    state.turnCalls = 0;
  }
  state.calls += 1;
  if (state.turn === turn) state.turnCalls += 1;
  else {
    state.turn = turn;
    state.turnCalls = 1;
  }
  saveBudget(state);
  return state;
}

export function budgetSummary(limits: BudgetLimits, turn: number, now?: number): string {
  const state = loadBudget(now);
  const turnLeft = Math.max(0, limits.aiBudgetPerTurn - (state.turn === turn ? state.turnCalls : 0));
  const dayLeft = Math.max(0, limits.aiDailyCallCap - state.calls);
  return `本回合余 ${turnLeft} 次 · 今日余 ${dayLeft} 次`;
}
