import assert from 'node:assert/strict';

import { describe, test } from 'vitest';

import i18n from '@/modules/i18n/config';

/**
 * i18next falls back to English silently, so a missing namespace file or a
 * missing key looks like a translation-quality problem rather than what it is:
 * an incomplete bundle (#1653). These tests pin the whole matrix — every locale
 * this fork ships (en, zh-CN) must register every
 * namespace, cover every English key with a non-blank value, keep
 * {{placeholders}} intact, and actually render the Git panel's labels in the
 * chosen language instead of falling back.
 */

const LOCALES = ['en', 'zh-CN'] as const;
const NAMESPACES = ['common', 'settings', 'auth', 'sidebar', 'chat', 'codeEditor', 'git', 'githubBoard'] as const;

type Bundle = Record<string, unknown>;

const flattenKeys = (object: Bundle, prefix = ''): string[] =>
  Object.entries(object).flatMap(([key, value]) =>
    typeof value === 'object' && value !== null ? flattenKeys(value as Bundle, `${prefix}${key}.`) : [`${prefix}${key}`]);

const readBundle = (locale: string, namespace: string): Bundle => {
  const bundle = i18n.getResourceBundle(locale, namespace) as Bundle | undefined;
  assert.ok(bundle, `${locale}/${namespace} must be registered in the i18n config`);
  return bundle;
};

describe('translation coverage', () => {
  test('every locale registers every namespace the config ships', () => {
    for (const locale of LOCALES) {
      for (const namespace of NAMESPACES) {
        assert.ok(
          i18n.hasResourceBundle(locale, namespace),
          `${locale} must register the ${namespace} namespace`,
        );
      }
    }
  });

  for (const locale of LOCALES.filter((candidate) => candidate !== 'en')) {
    describe(locale, () => {
      for (const namespace of NAMESPACES) {
        test(`${namespace} covers every English key`, () => {
          const englishKeys = flattenKeys(readBundle('en', namespace));
          const localeBundle = readBundle(locale, namespace);
          const localeKeys = new Set(flattenKeys(localeBundle));

          const missing = englishKeys.filter((key) => !localeKeys.has(key));
          // `remoteAccess.*` is this fork's own settings surface, added after
          // the locale bundles were authored; its translations are fork work,
          // not part of the upstream absorption, and are the ONLY tolerated
          // gap. Any other missing key fails here.
          const forkOnly = missing.filter((key) => key.includes('remoteAccess'));
          const unexpected = missing.filter((key) => !key.includes('remoteAccess'));
          assert.deepEqual(unexpected, [], `${locale}/${namespace} is missing keys`);
          assert.ok(
            forkOnly.every((key) => key.startsWith('remoteAccess.') || key === 'mainTabs.remoteAccess'),
            `${locale}/${namespace} tolerates only remoteAccess keys, found: ${forkOnly.join(', ')}`,
          );
        });

        test(`${namespace} has no blank values`, () => {
          const localeBundle = readBundle(locale, namespace);
          const blank = flattenKeys(localeBundle)
            .map((key) => {
              let value: unknown = localeBundle;
              for (const part of key.split('.')) {
                value = (value as Bundle)[part];
              }
              return { key, value };
            })
            .filter(({ value }) => typeof value !== 'string' || value.trim() === '')
            .map(({ key }) => key);

          assert.deepEqual(blank, [], `${locale}/${namespace} has blank or non-string values`);
        });

        test(`${namespace} preserves {{placeholders}}`, () => {
          const localeBundle = readBundle(locale, namespace);
          const placeholderPattern = /\{\{[^}]+\}\}/g;
          const mismatches: string[] = [];

          for (const key of flattenKeys(localeBundle)) {
            let localeValue: unknown = localeBundle;
            let englishValue: unknown = readBundle('en', namespace);
            for (const part of key.split('.')) {
              localeValue = (localeBundle as Bundle)[part];
              englishValue = (readBundle('en', namespace) as Bundle)[part];
            }
            const localePlaceholders = (String(localeValue).match(placeholderPattern) ?? []).sort();
            const englishPlaceholders = (String(englishValue).match(placeholderPattern) ?? []).sort();
            if (JSON.stringify(localePlaceholders) !== JSON.stringify(englishPlaceholders)) {
              mismatches.push(`${key}: ${JSON.stringify(englishPlaceholders)} vs ${JSON.stringify(localePlaceholders)}`);
            }
          }

          assert.deepEqual(mismatches, [], `${locale}/${namespace} changed placeholders`);
        });
      }
    });
  }

  test('the Git panel renders zh-CN labels instead of falling back to English', () => {
    // #1653: the Git panel stayed English for Chinese locales because neither
    // locale shipped a git.json and fallbackLng: 'en' hides the gap.
    const samples: Array<[string, string]> = [
      ['git:tabs.changes', '更改'],
      ['git:tabs.history', '提交'],
      ['git:status.modified', '已修改'],
    ];
    for (const [key, expected] of samples) {
      const rendered = i18n.t(key, { lng: 'zh-CN' });
      assert.equal(rendered, expected, `${key} must render Chinese, got "${rendered}"`);
      assert.notEqual(rendered, i18n.t(key, { lng: 'en' }), `${key} must not fall back to English`);
    }
  });
});
