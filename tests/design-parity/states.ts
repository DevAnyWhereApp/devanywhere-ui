/// <reference types="node" />
// tests/design-parity/states.ts
import type { Size } from '../../src/m3x/shell/CanvasRoot';

export type Theme = 'spring' | 'sky' | 'lime' | 'lilac';     // 任务 2.3 起改为从 src/m3x/theme.ts 引入

export type ParityState = {
  id: string;
  sizes: ReadonlyArray<Size>;
  designSetup?: string;                    // 只在 SSOT 页面执行：调用它的状态驱动函数
  fixture?: Record<string, string>;        // 固定装置的初始参数
  interact?: string;                       // 两侧执行的同一串 DOM 操作
  root?: string;                           // 只比对的子树，缺省 '#canvas'
  exempt?: ReadonlyArray<string>;          // 偏差登记编号
};

export const STATES: ParityState[] = [
  { id: 'l2.topbar', sizes: ['expanded', 'medium', 'compact'], root: '#l2 .cv-top' },
];
