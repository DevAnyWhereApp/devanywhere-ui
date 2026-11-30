// @vitest-environment node
/// <reference types="node" />
// tests/design-parity/extract.test.ts
import { describe, it, expect } from 'vitest';
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const run = (args: string[]) => execFileSync('node', ['scripts/design/extract.mjs', ...args], { encoding: 'utf8' });
// extract.mjs 的 ROOT 取自身位置上两级，所以「手改生成物必须失败」的变异用例要在临时根里
// 自建一棵最小输入树（脚本 + 钉 + 三份 HTML），全程不写真实仓库的 src/m3x/generated
// （此前直接改真实文件再恢复，与并行 worker 读同一文件存在竞态窗口）。
const TMP_INPUTS: Array<[string, string]> = [
  ['scripts/design/extract.mjs', 'scripts/design/extract.mjs'],
  ['scripts/design/ssot-pin.json', 'scripts/design/ssot-pin.json'],
  ['design-proposals/m3x/design-X1-refine-412.html', 'design-proposals/m3x/design-X1-refine-412.html'],
  ['design-proposals/m3x/design-X1-412-sup-01.html', 'design-proposals/m3x/design-X1-412-sup-01.html'],
  ['design-proposals/m3x/design-X1-412-sup-02.html', 'design-proposals/m3x/design-X1-412-sup-02.html'],
];

function makeTempRoot(): string {
  const root = mkdtempSync(join(tmpdir(), 'x1412-extract-'));
  for (const [from, to] of TMP_INPUTS) {
    mkdirSync(join(root, to, '..'), { recursive: true });
    cpSync(from, join(root, to));
  }
  return root;
}

describe('design:check', () => {
  it('生成物与 SSOT 一致时通过', () => {
    expect(() => run(['--check'])).not.toThrow();
  });

  it('有人手改了生成物时失败（临时根内演练，不动真实生成物）', () => {
    const root = makeTempRoot();
    try {
      const script = join(root, 'scripts/design/extract.mjs');
      const generated = join(root, 'src/m3x/generated/s01-tokens-base.css');
      execFileSync('node', [script], { encoding: 'utf8' }); // 先在临时根生成
      expect(() => execFileSync('node', [script, '--check'], { encoding: 'utf8' })).not.toThrow();
      writeFileSync(generated, readFileSync(generated, 'utf8') + '\n/* 手改 */\n');
      expect(() => execFileSync('node', [script, '--check'], { encoding: 'utf8' })).toThrow();
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});
