// src/m3x/tests/chatTokenBudgetMerge.test.ts —— mergeSlotTokenBudget 直测（C12 数据路守卫，
// 2026-12-12 探针定性的产品修复）：会话消息快照的 tokenUsage 在「在手非零真值」面前全零不过
// （落盘早于 CLI flush 的过期读）；其余语义（null 清、真值应用）不变。换会话场景由
// sessionChanged 的先行清位保证 prev=null，全零照常应用（不在本函数职责内）。
// 纯函数直测（规则四④：vitest expect，禁 node:assert）。
import { describe, expect, test } from 'vitest';

import { mergeSlotTokenBudget } from '@/modules/chat/hooks/useChatSessionState';

const real = (used: number) => ({ used, total: 160000, breakdown: { input: used - 1, output: 1 } });
const zero = { used: 0, total: 160000, breakdown: { input: 0, output: 0 } };

describe('mergeSlotTokenBudget（C12 过期全零快照守卫）', () => {
  test('在手非零真值面前，全零快照不覆盖', () => {
    const prev = real(25821);
    expect(mergeSlotTokenBudget(prev, zero)).toBe(prev);
  });

  test('无在手值（null/全零）时全零快照照常应用', () => {
    expect(mergeSlotTokenBudget(null, zero)).toBe(zero);
    expect(mergeSlotTokenBudget(zero, zero)).toBe(zero);
  });

  test('null 快照永远应用（服务端无数据的诚实清位）', () => {
    expect(mergeSlotTokenBudget(real(1234), null)).toBeNull();
    expect(mergeSlotTokenBudget(null, null)).toBeNull();
  });

  test('真值快照永远应用', () => {
    const next = real(999);
    expect(mergeSlotTokenBudget(real(1), next)).toBe(next);
    expect(mergeSlotTokenBudget(null, next)).toBe(next);
  });

  test('形状宽容：used 缺失时按 breakdown 求和；breakdown 缺失时按 used 判零', () => {
    // prev 只有 breakdown（无 used 键）也算非零在手
    const prevBreakdownOnly = { breakdown: { input: 500, output: 10 } };
    expect(mergeSlotTokenBudget(prevBreakdownOnly, zero)).toBe(prevBreakdownOnly);
    // next 只有 used（无 breakdown）非零 → 照常应用
    const nextUsedOnly = { used: 77, total: 160000 };
    expect(mergeSlotTokenBudget(null, nextUsedOnly)).toBe(nextUsedOnly);
    // next 全零且无 breakdown 键（used:0）→ 保护生效
    const prevRef = real(5);
    expect(mergeSlotTokenBudget(prevRef, { used: 0, total: 160000 })).toBe(prevRef);
  });
});
