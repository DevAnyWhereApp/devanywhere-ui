/// <reference types="node" />
// tests/design-parity/parity.spec.ts
import { test, expect, type Page } from '@playwright/test';
import { THEMES, LAYOUT_METRIC_PROPS, closeDesignContexts, firstDiff, fullStyleDump, openApp, openDesign, pixelDiffRatio, skeletonOf, styleFingerprints } from './harness';
import { STATES } from './states';
import { auditGeometry } from '../design-geometry/audit';
import { assertExemptible, loadDeviations } from './deviations';

const W3_GATE = 0.001; // 差异像素占比 ≤ 0.1%（计划 §2 的 W3）

// state.exempt 是"这个状态允许与设计稿不同的地方"，只能引用偏差登记表里已批准的编号。
// 在模块加载时就校验：引用了没登记或没批准的编号，整个文件都跑不起来。
const DEVIATIONS = loadDeviations();
for (const state of STATES) {
  for (const id of state.exempt ?? []) assertExemptible(id, DEVIATIONS);
}
// W5 的"卡片"选择器：这些元素两两之间不该有矩形相交
const CARDS = ['.node', '.big-node', '.toolcard', '.msg-user', '.msg-ai', '.gh-card', '.chg', '.stat-card', '.bubble'];

// 每用例 openDesign+openApp 各开一页，不回收就会在 worker 常驻浏览器里堆 renderer（2026-11-30 事故）。
test.afterEach(closeDesignContexts);

for (const state of STATES) {
  for (const size of state.sizes) {
    for (const theme of THEMES) {
      test(`${state.id} @ ${size} / ${theme}`, async ({ browser }) => {
        const root = state.root ?? '#canvas';
        const visibleOnly = state.visibleOnly === true;
        const design = await openDesign(browser, size, theme, state);
        const app = await openApp(browser, design, size, theme, state);

        // W1 结构（visibleOnly：补稿件的静态后台不渲染，不参与比对——见 states.ts 的字段注释）
        expect(firstDiff(await skeletonOf(design.page, root, visibleOnly), await skeletonOf(app.page, root, visibleOnly))).toBeNull();

        // W2 样式（skip = 全局字体度量噪音 + 状态定点追加，states.ts 的 skip 字段注释有证据链）
        const skip = [...LAYOUT_METRIC_PROPS, ...(state.skip ?? [])];
        const fingerprints = (page: Page) => page.evaluate(styleFingerprints, { root, skip, visibleOnly });
        const [d, a] = await Promise.all([fingerprints(design.page), fingerprints(app.page)]);
        const i = d.findIndex((x, k) => x.hash !== a[k]?.hash);
        if (i !== -1) {
          const dump = (page: Page) => page.evaluate(fullStyleDump, { root, index: i, visibleOnly });
          const [dd, aa] = await Promise.all([dump(design.page), dump(app.page)]);
          const names = [...new Set([...Object.keys(dd), ...Object.keys(aa)])].filter((p) => dd[p] !== aa[p]);
          throw new Error(`W2 样式：${d[i].el} 有 ${names.length} 个属性不同：${names.join(', ')}`);
        }

        // W5 几何：固定装置态与 SSOT 对账——两侧的审计报告必须相等（SSOT 自身的相切两侧都有，见 V-02）
        const geometry = { root, compact: size === 'compact', cards: CARDS };
        expect(await app.page.evaluate(auditGeometry, geometry), 'W5 几何').toEqual(await design.page.evaluate(auditGeometry, geometry));

        // W3 像素：截到比对根为止；实测占比记进注解，方便盯住它趋近于 0
        const [designShot, appShot] = await Promise.all([design.shot(root), app.shot(root)]);
        const ratio = await pixelDiffRatio(designShot, appShot);
        const measured = `${(ratio * 100).toFixed(3)}%`;
        const blocked = state.w3Blocked?.[size];
        if (blocked) {
          // 明确挂起（只允许用于"比对根背后尚未移植的内容"）：仍然截图、仍然量，只是不下结论。
          test.info().annotations.push({ type: 'fixme', description: `W3 未判：${blocked}（实测差异 ${measured}）` });
          console.log(`[W3 未判] ${state.id} @ ${size} / ${theme}：${blocked}；实测差异 ${measured}`);
        } else {
          test.info().annotations.push({ type: 'w3', description: `diff ${measured}` });
          if (ratio > W3_GATE) {
            await test.info().attach('design', { body: designShot, contentType: 'image/png' });
            await test.info().attach('app', { body: appShot, contentType: 'image/png' });
          }
          expect(ratio, `W3 像素：差异占比 ${measured} 超过 ${(W3_GATE * 100).toFixed(1)}%`).toBeLessThanOrEqual(W3_GATE);
        }
      });
    }
  }
}
