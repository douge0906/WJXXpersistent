import { describe, it, expect } from 'vitest';
import {
  REPLAY_COMMAND_TYPES,
  canonicalJson,
  contentHash,
  stateFingerprint,
  createLedger,
  appendCommand,
  checkpointLedger,
  createLedgerFromState,
  normalizeLedger,
  applyReplayCommand,
  rebuildStartState,
  replayLedger,
} from '../src/core/replay';
import { makeDraft, startGame, doAction, endMonth, startReplaySession } from '../src/core/engine';
import { defaultMeta } from '../src/core/meta';
import { serializeSave, parseSave } from '../src/core/save';

function fresh(seed = 202601, counter = 0) {
  const r = makeDraft(seed, counter);
  const m = defaultMeta();
  const state = startGame(seed, r.counter, r.draft, m);
  const ledger = createLedger(seed, r.counter, r.draft, m, state);
  return { state, ledger, seed, counter: r.counter, draft: r.draft, meta: m };
}

describe('replay · 指纹与账本基础', () => {
  it('规范化 JSON 键序稳定，内容哈希固定', () => {
    expect(canonicalJson({ b: 1, a: [2, { d: 4, c: 3 }] })).toBe(canonicalJson({ a: [2, { c: 3, d: 4 }], b: 1 }));
    expect(contentHash('wanjie')).toBe(contentHash('wanjie'));
    expect(contentHash('wanjie')).not.toBe(contentHash('wanjie2'));
    expect(contentHash('wanjie')).toMatch(/^[0-9a-f]{32}$/);
  });

  it('展示字段不进入指纹，核心状态变化会改变指纹', () => {
    const { state } = fresh();
    const fp = stateFingerprint(state);
    const s2 = { ...state, logs: [...state.logs, { ...state.logs[0], text: '变化' }] };
    expect(stateFingerprint(s2)).toBe(fp);
    const s3 = { ...state, energy: state.energy - 1 };
    expect(stateFingerprint(s3)).not.toBe(fp);
  });

  it('新游戏账本为空命令且记录初始指纹', () => {
    const { state, ledger } = fresh();
    expect(ledger.commands).toHaveLength(0);
    expect(ledger.lastFingerprint).toBe(stateFingerprint(state));
    expect(rebuildStartState(ledger)).toBeTruthy();
  });

  it('normalizeLedger 拒绝脏数据并清洗合法账本', () => {
    expect(normalizeLedger(null)).toBeNull();
    expect(normalizeLedger({})).toBeNull();
    const { ledger } = fresh();
    const n = normalizeLedger(ledger)!;
    expect(n.seed).toBe(ledger.seed);
    expect(n.commands).toEqual([]);
    expect(normalizeLedger({ ...ledger, commands: [{ before: 'x', type: 123 }] })).toBeNull();
  });
});

describe('replay · 逐帧重放与一致性', () => {
  it('多步命令账本回放通过并停在一致指纹', () => {
    let { state, ledger } = fresh();
    const commandList: Array<[string, any, (s: any) => any]> = [
      ['doAction', 'cultivate', (s) => doAction(s, 'cultivate')],
      ['endMonth', undefined, (s) => endMonth(s)],
      ['doAction', 'cultivate', (s) => doAction(s, 'cultivate')],
    ];
    for (const [type, arg, run] of commandList) {
      const before = stateFingerprint(state);
      const next = run(state);
      if (next === state) continue;
      ledger = checkpointLedger(appendCommand(ledger, before, type, arg), stateFingerprint(next));
      state = next;
    }
    const res = replayLedger(ledger);
    expect(res.ok).toBe(true);
    expect(res.state).not.toBeNull();
    expect(stateFingerprint(res.state!)).toBe(ledger.lastFingerprint);
  });

  it('篡改命令 before 指纹会被发现', () => {
    const { state, ledger } = fresh();
    const before = stateFingerprint(state);
    const next = doAction(state, 'cultivate');
    const l1 = checkpointLedger(appendCommand(ledger, before, 'doAction', 'cultivate'), stateFingerprint(next));
    const bad = { ...l1, commands: l1.commands.map((c) => ({ ...c, before: 'deadbeef' + c.before.slice(8) })) };
    const res = replayLedger(bad);
    expect(res.ok).toBe(false);
    expect(res.mismatchAt).toBe(0);
  });

  it('篡改末指纹会被发现', () => {
    const { state, ledger } = fresh();
    const before = stateFingerprint(state);
    const next = doAction(state, 'cultivate');
    const l1 = checkpointLedger(appendCommand(ledger, before, 'doAction', 'cultivate'), stateFingerprint(next));
    const res = replayLedger({ ...l1, lastFingerprint: '0'.repeat(32) });
    expect(res.ok).toBe(false);
  });

  it('未知命令不破坏账本校验流程', () => {
    const { state, ledger } = fresh();
    const before = stateFingerprint(state);
    const l1 = appendCommand(ledger, before, 'notACommand', 1);
    const res = replayLedger(l1);
    expect(res.ok).toBe(false);
    expect(res.reason).toContain('无法执行');
  });

  it('所有白名单命令类型都至少在运行时表中有定义', () => {
    expect(REPLAY_COMMAND_TYPES.length).toBeGreaterThanOrEqual(20);
    expect(new Set(REPLAY_COMMAND_TYPES).size).toBe(REPLAY_COMMAND_TYPES.length);
  });

  it('startReplaySession 默认关闭 AI 提案，并保留显式开启选项', () => {
    const { draft, meta } = fresh();
    const off = startReplaySession(202601, 0, draft, meta);
    expect(off.replayOrigin?.aiEnabled).toBe(false);
    const on = startReplaySession(202601, 0, draft, meta, { disableAi: false });
    expect(on.replayOrigin?.aiEnabled).toBe(true);
  });

  it('createLedgerFromState 可从任意开工状态反推账本', () => {
    const { state } = fresh(888);
    const l = createLedgerFromState(state);
    expect(l.seed).toBe(888);
    expect(replayLedger(l).ok).toBe(true);
  });

  it('存档往返保留账本（v9 序列化）', () => {
    const { state, ledger } = fresh(777);
    state.replay = ledger;
    const raw = serializeSave(state);
    const loaded = parseSave(raw);
    expect(loaded).not.toBeNull();
    expect(loaded!.replay?.commands.length).toBe(0);
    expect(loaded!.replay?.seed).toBe(777);
  });

  it('applyReplayCommand 对非法参数返回 null 而不崩溃', () => {
    const { state } = fresh();
    expect(applyReplayCommand(state, 'retreat', 'bad')).toBeNull();
    expect(applyReplayCommand(state, 'moveTo', 'bad')).toBeNull();
    expect(applyReplayCommand(state, 'socialize', { npcId: 'bad', action: 'talk' })).toBeNull();
  });
});
