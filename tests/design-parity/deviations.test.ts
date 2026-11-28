// @vitest-environment node
/// <reference types="node" />
// tests/design-parity/deviations.test.ts —— 偏差登记表是"App 与设计稿不同"的唯一合法出口：对账测试只认表里已批准的编号
import { describe, it, expect } from 'vitest';
import { assertExemptible, loadDeviations } from './deviations';

const APPROVED = { id: 'DEV-001', approved: true };
const PENDING = { id: 'PROP-001', approved: false };

describe('豁免必须对应一条已批准的偏差', () => {
  it('已批准的编号可以豁免', () => {
    expect(() => assertExemptible('DEV-001', [APPROVED, PENDING])).not.toThrow();
  });

  it('表里没有的编号不能豁免', () => {
    expect(() => assertExemptible('DEV-999', [APPROVED])).toThrow(/DEV-999/);
  });

  it('还在待批准的编号不能豁免', () => {
    expect(() => assertExemptible('PROP-001', [APPROVED, PENDING])).toThrow(/PROP-001/);
  });
});

describe('偏差登记表本身', () => {
  const deviations = loadDeviations();

  it('能从 Markdown 表格里读出条目', () => {
    expect(deviations.length).toBeGreaterThan(0);
    expect(deviations.map((d) => d.id)).toContain('DEV-001');
  });

  it('编号不重复', () => {
    const ids = deviations.map((d) => d.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('"待批准"的条目被读成未批准，其余读成已批准', () => {
    for (const d of deviations) {
      expect(typeof d.approved).toBe('boolean');
    }
    const pending = deviations.filter((d) => !d.approved).map((d) => d.id);
    const approved = deviations.filter((d) => d.approved).map((d) => d.id);
    expect(approved.length).toBeGreaterThan(0);
    // CP2 批准了 PROP-001～003（模型菜单三件）；PROP-004/005（V-31 探针发现的 SSOT 长文本溢出缺陷）待用户在 CP3 决定
    expect(pending).toEqual(expect.arrayContaining(['PROP-004', 'PROP-005']));
    expect(approved).toEqual(expect.arrayContaining(['PROP-001', 'PROP-002', 'PROP-003', 'DEV-013']));
  });
});
