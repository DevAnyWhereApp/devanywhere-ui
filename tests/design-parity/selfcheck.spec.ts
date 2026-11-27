/// <reference types="node" />
// tests/design-parity/selfcheck.spec.ts
import { test, expect, type Page } from '@playwright/test';
import { firstDiff, openDesign, pixelDiffRatio, skeletonOf, styleFingerprints } from './harness';
import { STATES } from './states';

test('基准是确定的：SSOT 加载两次，骨架、样式指纹、像素全部一致', async ({ browser }) => {
  const state = STATES[0];
  const root = '#l2 .cv-top';
  const a = await openDesign(browser, 'expanded', 'spring', state);
  const b = await openDesign(browser, 'expanded', 'spring', state);

  expect(firstDiff(await skeletonOf(a.page, root), await skeletonOf(b.page, root))).toBeNull();

  const fp = (page: Page) => page.evaluate(styleFingerprints, { root, skip: [] });
  expect(await fp(a.page)).toEqual(await fp(b.page));

  expect(await pixelDiffRatio(await a.shot('#canvas'), await b.shot('#canvas'))).toBe(0);
});
