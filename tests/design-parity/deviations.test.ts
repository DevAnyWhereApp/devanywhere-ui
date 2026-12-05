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
    // 缺陷按登记表方案修订回写）并追认 PROP-006、维持 PROP-007——「待用户决定」节清零。
    // CP4（2026-11-30）批准 DEV-015（回填第二批补稿：C30 会话重命名，sup-02）与 PROP-008
    // （armLongPress 死代码按函数语义接线，任务 4.3）。
    // DEV-016（2026-11-30/12-01，C30 评审跟进登记：sup-02 注入切片的环境还原口径）待 CP5 追认。
    // DEV-017～020（2026-12-01，第 6 期批 1 评审跟进登记：xterm 派生主题三处口径 + 终端空态原型缺口）
    // DEV-021（2026-12-01 第 7 期批 2 登记：设置主题卡圆点 .tb-dot 撞稿架过滤，待 CP5 裁定）。
    // 待用户决定。DEV-022（批 10b 步骤 0，2026-12-05：C03 表单 onsubmit 平台必需豁免）待用户批准。
    // 三条车道（p5 / p6 / p7）的待定条目在集成分支并存：逐条并入时按登记表的行序（编号升序）
    // 精确相等（集成注记，2026-12-05；p7 并入把 DEV-021 插到 DEV-020 与 DEV-022 之间）。
    // 编号续接注记（p7 车道引文照录）：DEV-016 已被集成树占用（C30）、DEV-017～020 归第 6 期车道——合并时按序去重。
    // 今后新待定条目进入登记表时，把编号加进 pending 断言（精确相等，勿放宽为数组包含）。
    // DEV-032（2026-12-05 集成期登记：星座头 .const-halo 随 DEV-030 两枚按钮右移 80px，待 CP5 议程⑮ 裁定）
    expect(pending).toEqual(['DEV-016', 'DEV-017', 'DEV-018', 'DEV-019', 'DEV-020', 'DEV-021', 'DEV-022', 'DEV-032']);
    expect(approved).toEqual(expect.arrayContaining(['PROP-001', 'PROP-002', 'PROP-003', 'PROP-004', 'PROP-005', 'PROP-006', 'PROP-007', 'PROP-008', 'DEV-013', 'DEV-014', 'DEV-015']));
  });
});
