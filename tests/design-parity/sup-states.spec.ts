/// <reference types="node" />
// tests/design-parity/sup-states.spec.ts
// 第一批回填补稿（CP2 批准 2026-11-28）：17 个状态全部可经 openSup 驱动并渲染出各自的特征内容。
// 第二批（CP4 批准 2026-11-30）：C30 会话重命名（sup-02），同款 openSup 驱动。
// 这是对"批准了什么"的锁定：补稿件里任何状态坏掉，这里先于对账报警。
// 各状态的 App 侧固定装置随其所属表面施工（3.9 空态 → C24，6.2 CLI → C01，5.4 → C10，7.4 → C21、7.6 → C28、
// 7.8 → C18、5.2 → C02、3.1 → C29，1.7 C30 → sup-02），到时在 states.ts 里登记 designUrl + 对应 designSetup。
import { test, expect } from '@playwright/test';
import { SUP01_URL, SUP02_URL } from './harness';

// 状态 → [事实源 URL, 特征选择器（设计侧）]。与补稿件的 SUPS 表一一对应；新增状态必须同时进这两处。
const EXPECTED: Array<[string, string, string | null]> = [
  ['c24-l2', SUP01_URL, '.sup-empty-canvas'],
  ['c24-l1', SUP01_URL, '.sup-empty-sess'],
  ['c24-chat', SUP01_URL, '.sup-empty-chat'],
  ['c24-transcript', SUP01_URL, '.sup-empty-transcript'],
  ['c02-picker', SUP01_URL, '.sup-picker'],
  ['c10-question', SUP01_URL, '.sup-qpanel-question'],
  ['c10-elicitation', SUP01_URL, '.sup-qpanel-elicitation'],
  ['c21-setup', SUP01_URL, '#scrLogin .login-card.sup'],
  ['c28-wizard1', SUP01_URL, '#dlgWizard .dlg'],
  ['c28-wizard2', SUP01_URL, '#dlgWizard .dlg'],
  ['c18-l1', SUP01_URL, '.sess-filters.sup'],
  ['c18-node-menu', SUP01_URL, null],               // 复用 SSOT 的节点菜单标记，特征 = 打开的 [data-nodemenu]
  // R1 修订批：星座头正向对账态（level 2，世界可见）。特征 = 首个星座的已星标 const-star——
  // 默认态 c24-l2 里 .constellation 是 display:none，本态世界在场才算数（可见性判据只看
  // display/visibility/rect，opacity 不在内——常显的像素归属由 states.ts 的 W1/W2/W3 判）。
  ['c18-consthead', SUP01_URL, '#world .constellation:first-of-type .const-star[data-starred]'],
  ['c18-search-recent', SUP01_URL, '.sup-sv-recent'],
  ['c18-search-content', SUP01_URL, '.sup-sv-content'],
  ['c18-search-archived', SUP01_URL, '.sup-sv-archived'],
  ['c01-cli', SUP01_URL, '#trailNodeCli'],
  ['c29-layout', SUP01_URL, '.constellation.sup[data-proj="sup0"]'],
  // 第二批补稿（一）（批 10a 迁移，2026-12-04 批准）：C03 模型库 + C04 命令结果弹窗。
  ['c03-modellib', SUP01_URL, '#dlgModelLib .dlg'],
  ['c03-modellib-custom-only', SUP01_URL, '#dlgModelLib .dlg'],
  ['c04-help', SUP01_URL, '#dlgCmdHelp .dlg'],
  ['c04-status', SUP01_URL, '#dlgCmdStatus .dlg'],
  ['c04-models', SUP01_URL, '#dlgCmdModels .dlg'],
  // 第二批补稿（二）（批 10b 迁移，2026-12-04 批准）：C05 子代理面板 + C06 推理行。
  ['c05-subagent', SUP01_URL, '.sup-c05-collapsed'],
  ['c05-subagent-open', SUP01_URL, '.sup-c05-open'],
  ['c06-reasoning', SUP01_URL, '.sup-c06-done'],
  ['c06-reasoning-streaming', SUP01_URL, '.sup-c06-stream'],
  // 第二批补稿（三）（批 10c 迁移，用户整体批准）：C07 记忆引用 + C08 压缩行 + C09 任务通知 + C11 定时列表。
  ['c07-memory-citations', SUP01_URL, '.sup-c07'],
  ['c08-compaction', SUP01_URL, '.sup-c08-states'],
  ['c08-compaction-summary', SUP01_URL, '.sup-c08-summary'],
  ['c09-task-notification', SUP01_URL, '.sup-c09'],
  ['c11-scheduled', SUP01_URL, '.sup-c11-only'],
  ['c11-scheduled-with-qcard', SUP01_URL, '.sup-c11-with-q'],
  // 第二批补稿（四）（批 10d 迁移，用户整体批准）：C12 附件与媒体 + C13 Markdown 扩展 + C14 文件提及与输入历史 + C16 加载更早。
  ['c12-transcript-media', SUP01_URL, '.sup-c12-tx'],
  ['c12-composer-attachments', SUP01_URL, '.sup-c12-att'],
  ['c12-lightbox', SUP01_URL, '#c12Lightbox'],
  ['c13-md-mermaid', SUP01_URL, '.sup-c13-mermaid'],
  ['c13-md-katex', SUP01_URL, '.sup-c13-katex'],
  ['c13-md-table', SUP01_URL, '.sup-c13-table'],
  ['c14-file-mention', SUP01_URL, '#c14MentionMenu'],
  ['c14-input-history', SUP01_URL, '#c14HistoryMenu'],
  ['c16-scroll-bottom', SUP01_URL, '.sup-c16-scrollbtn'],
  ['c16-load-all', SUP01_URL, '.sup-c16-loadall'],
  ['c16-load-all-done', SUP01_URL, '.sup-c16-loadall-done'],
  // 第二批补稿（五）（8b-1 整合，2026-12-06 预裁批准）：C19 编辑器能力三态。
  ['c19-editor-views', SUP01_URL, '.sup-fbar-tools'],
  ['c19-editor-search', SUP01_URL, '.sup-fbar-search'],
  ['c19-editor-menu', SUP01_URL, '#ftMenu'],
  // 第二批补稿（五）续（8b-2 → 整合批首步登记 2026-12-07）：C20 Git 确认弹窗（#dlgConfirm 外壳
  // 同位复用的 Git 变体）+ 新建分支。特征 = 对账根本体（.sup-c20-git / #dlgNewBranch .dlg）。
  ['c20-git-confirm', SUP01_URL, '#dlgConfirm .sup-c20-git'],
  ['c20-git-newbranch', SUP01_URL, '#dlgNewBranch .dlg'],
  // C15 WS 断线 chip（W1-d2 整合批 2026-12-10）：放出规则 #canvas[data-sup="c15-offline"]
  // #wsChip{display:inline-flex}（评审 4(a) 定稿的单条规则），特征 = chip 本体。
  ['c15-offline', SUP01_URL, '#wsChip'],
  // 设置面补稿五状态（9b-甲首步整合 2026-12-11，批准草案 c17-c23 段、12-06 预裁 Q1–Q12）：
  // 特征 = 各状态的 sup 增量本体（外观追加段 / 三个内嵌对话框 / 远程设备段）。特征段在首屏
  // 折叠线之下也判可见——本 spec 的可见性判据是 display/visibility/rect 尺寸，不含视口相交。
  ['c17-appearance', SUP01_URL, '.sup-c17-qs'],
  ['c22-provider-login', SUP01_URL, '#dlgProviderLogin .dlg'],
  ['c22-mcp-form', SUP01_URL, '#dlgMcpForm .dlg'],
  ['c22-skills', SUP01_URL, '#dlgSkills .dlg'],
  ['c23-remote-confirm', SUP01_URL, '.sup-c23-devices'],
  // 工具面 8b-3（2026-12-12，批准草案 c19-c27 的 c26/c27 段、12-06 预裁 p6 Q1–Q13）：
  // 特征 = c26 的插件虚线节点本体（放出规则 #l1Tools .tool-node.sup 与 c01-cli 同款）/
  // c27 的数据来源横幅本体（neutral 变体，Q12）。
  ['c26-plugin-node', SUP01_URL, '#l1Tools [data-tool="plugin:docs"]'],
  ['c27-stats-source', SUP01_URL, '.sup-src-banner'],
  // 第二批（CP4）：sup-02 的 C30 会话重命名。零新增 CSS，特征 = 对话框本体（全由 SSOT 基元合成）。
  ['c30-rename', SUP02_URL, '#dlgRename .dlg'],
];

for (const [id, url, sel] of EXPECTED) {
  test(`补稿状态 ${id} 可驱动且特征内容可见`, async ({ page }) => {
    await page.goto(url);
    await page.waitForFunction(() => typeof (window as any).openSup === 'function');
    await page.evaluate((sid) => (window as any).openSup(sid), id);

    const info = await page.evaluate(([sid, selector]) => {
      const canvas = document.getElementById('canvas')!;
      let visible = false;
      if (selector) {
        const el = canvas.querySelector(selector);
        if (el) {
          const cs = getComputedStyle(el);
          const r = el.getBoundingClientRect();
          visible = cs.display !== 'none' && cs.visibility !== 'hidden' && r.width > 0 && r.height > 0;
        }
      } else {
        // c18-node-menu：状态放出的不是 .sup 元素，而是 SSOT 自己的节点菜单
        visible = [...canvas.querySelectorAll('[data-nodemenu]')]
          .some((m) => getComputedStyle(m).display !== 'none' && m.getBoundingClientRect().height > 0);
      }
      return { sup: canvas.getAttribute('data-sup'), visible };
    }, [id, sel]);

    expect(info.sup, 'openSup 没有落到请求的状态').toBe(id);
    expect(info.visible, `状态 ${id} 的特征元素 ${sel ?? '[data-nodemenu]'} 不可见`).toBe(true);
  });
}

test('补稿件的状态清单与锁定清单一致（多出或漏登记都报警）', async ({ page }) => {
  // sup-01：状态清单是稿架工具条 #tbNav 的按钮集合
  await page.goto(SUP01_URL);
  await page.waitForSelector('#tbNav .tb-btn');
  const navIds = await page.$$eval('#tbNav .tb-btn', (els) => els.map((b) => b.getAttribute('data-sup')));
  expect(new Set(navIds)).toEqual(new Set(EXPECTED.filter(([, u]) => u === SUP01_URL).map(([id]) => id)));

  // sup-02：没有稿架工具条，页面把 SUPS 状态表挂上 window 供对账
  await page.goto(SUP02_URL);
  await page.waitForFunction(() => typeof (window as any).SUPS === 'object');
  const sup2Ids = await page.evaluate(() => Object.keys((window as any).SUPS));
  expect(new Set(sup2Ids)).toEqual(new Set(EXPECTED.filter(([, u]) => u === SUP02_URL).map(([id]) => id)));
});
