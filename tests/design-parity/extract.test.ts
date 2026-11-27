// @vitest-environment node
/// <reference types="node" />
// tests/design-parity/extract.test.ts
import { describe, it, expect } from 'vitest';
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';

const run = (args: string[]) => execFileSync('node', ['scripts/design/extract.mjs', ...args], { encoding: 'utf8' });
const GENERATED = 'src/m3x/generated/s01-tokens-base.css';

describe('design:check', () => {
  it('生成物与 SSOT 一致时通过', () => {
    expect(() => run(['--check'])).not.toThrow();
  });

  it('有人手改了生成物时失败', () => {
    const original = readFileSync(GENERATED, 'utf8');
    try {
      writeFileSync(GENERATED, original + '\n/* 手改 */\n');
      expect(() => run(['--check'])).toThrow();
    } finally {
      writeFileSync(GENERATED, original);
    }
  });
});
