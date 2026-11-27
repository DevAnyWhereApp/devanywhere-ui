// @vitest-environment node
/// <reference types="node" />
// tests/design-parity/morph.test.ts —— W4 动效一致（第二步）：形变 loading indicator 的几何算法与设计稿同输入同输出。
//
// 设计稿的那段源码按标记从 HTML 里原样取出、放进 node:vm 执行，再与移植版比较。
// 必须在同一个引擎里比：Chrome 与 Node 的 V8 版本不同，Math.cos 的末位会差 1 ulp（V-26），
// 跨引擎比较会把引擎差异误报成移植错误。真实运行时移植版与设计稿在同一个浏览器里执行。
// morphFrame / morphMount 是 rAF 循环，属于组件，由对账的定格帧覆盖（任务 5.6）；这里只钉住纯函数。
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { SEQ, SH, SHAPE_POINTS, morphPath, shapePts } from '../../src/m3x/motion/morph';

type Pt = [number, number];
type Ssot = {
  shapePts: (fn: (a: number) => number, n: number) => Pt[];
  SH: Record<string, (a: number) => number>;
  SEQ: string[];
  morphPath: (A: Pt[], B: Pt[], t: number) => string;
};

const lines = readFileSync(new URL('../../design-proposals/m3x/design-X1-refine-412.html', import.meta.url), 'utf8').split('\n');
const start = lines.findIndex((line) => line.startsWith('function shapePts('));
const end = lines.findIndex((line) => line.startsWith('function morphFrame('));
if (start < 0 || end < 0 || end <= start) throw new Error('SSOT 里找不到形变 loader 的源码段（function shapePts … function morphFrame）');

const sandbox: Record<string, unknown> = {};
vm.createContext(sandbox);
vm.runInContext(lines.slice(start, end).join('\n') + '\n;globalThis.__ssot = { shapePts, SH, SEQ, morphPath };', sandbox);
const ssot = sandbox.__ssot as Ssot;

const N = 36;
const TS = [0, 0.25, 0.5, 0.75, 1];

describe('形变 loader 的几何算法与设计稿同输入同输出（同一引擎内）', () => {
  it('SEQ 与设计稿一致', () => {
    expect([...SEQ]).toEqual(ssot.SEQ);
  });

  for (const name of SEQ) {
    it(`shapePts(SH.${name}, 36) 逐点一致`, () => {
      const expected = ssot.shapePts(ssot.SH[name], N);
      expect(shapePts(SH[name], N)).toEqual(expected);
      expect(SHAPE_POINTS[name]).toEqual(expected);
    });
  }

  for (const [a, b] of SEQ.map((name, i) => [name, SEQ[(i + 1) % SEQ.length]] as const)) {
    for (const t of TS) {
      it(`morphPath(${a} → ${b}, t=${t}) 逐字节一致`, () => {
        expect(morphPath(SHAPE_POINTS[a], SHAPE_POINTS[b], t)).toBe(ssot.morphPath(ssot.shapePts(ssot.SH[a], N), ssot.shapePts(ssot.SH[b], N), t));
      });
    }
  }
});
