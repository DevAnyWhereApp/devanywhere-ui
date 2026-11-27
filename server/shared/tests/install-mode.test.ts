import assert from 'node:assert/strict';
import test from 'node:test';

import { resolveInstallMode } from '@/shared/utils.js';

/**
 * Runs one function with a temporary value for `DEVANYWHERE_INSTALL_MODE`,
 * restoring the previous environment afterwards. `undefined` deletes the
 * variable so a test can exercise the undeclared fallback.
 */
function withInstallMode(value: string | undefined, run: () => void): void {
  const previous = process.env.DEVANYWHERE_INSTALL_MODE;
  if (value === undefined) {
    delete process.env.DEVANYWHERE_INSTALL_MODE;
  } else {
    process.env.DEVANYWHERE_INSTALL_MODE = value;
  }
  try {
    run();
  } finally {
    if (previous === undefined) {
      delete process.env.DEVANYWHERE_INSTALL_MODE;
    } else {
      process.env.DEVANYWHERE_INSTALL_MODE = previous;
    }
  }
}

test('an undeclared install mode falls back to npm', () => {
  withInstallMode(undefined, () => {
    assert.equal(resolveInstallMode(), 'npm');
  });
});

test('a blank install mode falls back to npm', () => {
  withInstallMode('   ', () => {
    assert.equal(resolveInstallMode(), 'npm');
  });
});

test('every known install mode is reported verbatim', () => {
  withInstallMode('npm', () => {
    assert.equal(resolveInstallMode(), 'npm');
  });
  withInstallMode('component', () => {
    assert.equal(resolveInstallMode(), 'component');
  });
  withInstallMode('dev', () => {
    assert.equal(resolveInstallMode(), 'dev');
  });
});

test('surrounding whitespace around a known mode is tolerated', () => {
  withInstallMode(' component ', () => {
    assert.equal(resolveInstallMode(), 'component');
  });
});

test('an unknown install mode falls back to npm', () => {
  withInstallMode('git-checkout', () => {
    assert.equal(resolveInstallMode(), 'npm');
  });
});

test('a wrong-case install mode falls back to npm', () => {
  withInstallMode('COMPONENT', () => {
    assert.equal(resolveInstallMode(), 'npm');
  });
});
