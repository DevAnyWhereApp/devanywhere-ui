import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

import { rgPath } from '@vscode/ripgrep';

/**
 * The session search feature spawns `rgPath` directly, so the package has to
 * resolve to a real executable that actually works on the running platform.
 *
 * This is asserted against the binary rather than a mock because the failure it
 * guards against is silent: `@vscode/ripgrep` 1.18 moved the binary out of the
 * main package into per-platform optional dependencies, so an install where that
 * optional dependency did not land (or was pruned from a release bundle) yields a
 * path that exists in code and not on disk — search simply returns nothing.
 */
test('the bundled ripgrep resolves to an executable that runs', () => {
  assert.ok(rgPath, 'rgPath must resolve');
  assert.ok(fs.existsSync(rgPath), `rgPath does not exist on disk: ${rgPath}`);

  const version = spawnSync(rgPath, ['--version'], { encoding: 'utf8', windowsHide: true });
  assert.equal(version.status, 0, `rg --version failed: ${version.stderr}`);
  assert.match(version.stdout, /^ripgrep \d+\./, `unexpected rg version output: ${version.stdout}`);
});

test('ripgrep performs the exact search the session service issues', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dva-rg-'));
  const hit = path.join(dir, 'conversation.jsonl');
  const miss = path.join(dir, 'other.jsonl');
  fs.writeFileSync(hit, '{"text":"the needle is here"}\n');
  fs.writeFileSync(miss, '{"text":"nothing to see"}\n');

  try {
    // Mirrors runRipgrepFilesWithMatches: an explicit file list, fixed strings,
    // case-insensitive, files-with-matches.
    const result = spawnSync(
      rgPath,
      ['--files-with-matches', '--no-messages', '--ignore-case', '--fixed-strings', '--', 'NEEDLE', hit, miss],
      { encoding: 'utf8', windowsHide: true },
    );

    assert.equal(result.status, 0, `rg exited ${result.status}: ${result.stderr}`);
    const matched = result.stdout.split(/\r?\n/).filter(Boolean);
    assert.deepEqual(matched, [hit], 'only the containing file should match');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
