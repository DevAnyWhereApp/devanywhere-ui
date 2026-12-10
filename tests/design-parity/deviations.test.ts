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
    // CP2 批准 PROP-001～003（模型菜单三件）；CP3（2026-11-29）批准 PROP-004/005（SSOT 长文本溢出
    // 缺陷按登记表方案修订回写）并追认 PROP-006、维持 PROP-007；CP4（2026-11-30）批准 DEV-015
    // （回填第二批补稿：C30 会话重命名，sup-02）与 PROP-008（armLongPress 死代码按函数语义接线）。
    // 2026-12-06 预裁（用户授权控制者按倾向落定，见 GATE-RECORD「预裁落地」节）：DEV-016～020、
    // DEV-022 批准并移入「已批准」表；DEV-021 随 B0 落地（o01-root.css 替身规则，ov.settings
    // 96 例全绿）、DEV-032 随 B1（R1 星座头修订：按钮出流 + 光环贴回标签 + compact 44px 命中区 +
    // c18-consthead 正向对账）落地，均于同日移入「已批准」表。同日新登记 DEV-040（sup-01 稿架
    // 底版滞后于主稿 CP3 修订，DEV-014 同族：interact 归一 + 第 9 期补稿回填批落稿）。
    // 编号续接注记（p7 车道引文照录）：DEV-016 已被集成树占用（C30）、DEV-017～020 归第 6 期车道——合并时按序去重；
    // DEV-033～039 预留给 p7 8b，集成树新待定条目从 DEV-040 起号，避免踩预留段。
    // 2026-12-10 C20 收口：DEV-041 登记（裁定 7「产品侧扩展、同族外观」——Git 五弹窗宿主 id 家族，
    // 见 GATE-RECORD「C20 行收口」节）。
    // 今后新待定条目进入登记表时，把编号加进 pending 断言（精确相等，勿放宽为数组包含）。
    expect(pending).toEqual(['DEV-040']);
    expect(approved).toEqual(expect.arrayContaining(['PROP-001', 'PROP-002', 'PROP-003', 'PROP-004', 'PROP-005', 'PROP-006', 'PROP-007', 'PROP-008', 'DEV-013', 'DEV-014', 'DEV-015', 'DEV-016', 'DEV-017', 'DEV-018', 'DEV-019', 'DEV-020', 'DEV-022', 'DEV-041']));
  });
});
