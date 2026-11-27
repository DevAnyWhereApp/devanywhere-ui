import assert from 'node:assert/strict';

import { fireEvent, render, screen } from '@testing-library/react';
import { createRef } from 'react';
import { test, vi } from 'vitest';

import '@/modules/i18n';
import ProviderSelectionEmptyState from '@/modules/chat/transcript/ProviderSelectionEmptyState';
import type {
  LLMProvider,
  ProviderModelActions,
  ProviderModelsDefinition,
} from '@/shared/types';

/**
 * #180 fixed the ZCode picker group; #179's Kimi Code landed with the
 * identical gap (PROVIDER_META never extended). These tests open the picker
 * the way a user does (click the current-provider card) and pin ALL provider
 * groups, so the next provider cannot slip through: PROVIDER_META is the one
 * place a new provider must be added.
 */

const MODEL_BY_PROVIDER: Record<LLMProvider, string> = {
  claude: 'claude-sonnet-4-6',
  cursor: 'auto',
  codex: 'gpt-5.6-sol',
  opencode: 'opencode/model',
  zcode: 'account:zai-individual-coding-plan/GLM-5.3',
  kimi: 'kimi-k2.6',
};

const GROUP_NAME_BY_PROVIDER: Record<LLMProvider, string> = {
  claude: 'Anthropic',
  codex: 'OpenAI',
  cursor: 'Cursor',
  opencode: 'OpenCode',
  zcode: 'ZCode',
  kimi: 'Kimi Code',
};

function catalogFor(provider: LLMProvider): ProviderModelsDefinition {
  return {
    OPTIONS: [{ value: MODEL_BY_PROVIDER[provider], label: `${provider} catalog model`, isCustom: false }],
    DEFAULT: MODEL_BY_PROVIDER[provider],
    EFFORT_LEVELS: [],
    CUSTOM_MODELS_ONLY: false,
  };
}

const NOOP_ACTIONS = {
  create: () => Promise.resolve(),
  update: () => Promise.resolve(),
  remove: () => Promise.resolve(),
} as unknown as ProviderModelActions;

// Radix Dialog (the picker) needs ResizeObserver, which jsdom does not ship.
class ResizeObserverStub {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}
vi.stubGlobal('ResizeObserver', ResizeObserverStub);
// cmdk + Radix Listbox call these during mount/selection; jsdom lacks them.
Element.prototype.scrollIntoView = () => {};
Element.prototype.hasPointerCapture = () => false;
Element.prototype.releasePointerCapture = () => {};

vi.mock('@/shared/api', () => ({
  api: {
    user: {
      preferences: () => Promise.resolve({ ok: true, json: async () => ({ success: true, preferences: {} }) }),
      savePreferences: () => Promise.resolve({ ok: true, json: async () => ({ success: true, preferences: {} }) }),
    },
    providers: {
      models: () => Promise.resolve({ ok: true, json: async () => ({ success: true, data: null }) }),
    },
  },
}));

function openPicker() {
  const textareaRef = createRef<HTMLTextAreaElement>();
  render(
    <ProviderSelectionEmptyState
      selectedSession={null}
      currentSessionId={null}
      provider="claude"
      setProvider={() => {}}
      textareaRef={textareaRef}
      providerModels={{ ...MODEL_BY_PROVIDER }}
      setProviderModel={() => {}}
      providerModelCatalog={{
        zcode: catalogFor('zcode'),
        kimi: catalogFor('kimi'),
      }}
      providerModelActions={NOOP_ACTIONS}
      providerModelsLoading={false}
      setInput={() => {}}
    />,
  );
  // The current-provider card is the DialogTrigger; clicking it mounts the
  // picker dialog exactly like a user click.
  fireEvent.click(screen.getByText('Claude'));
}

test('picker lists all six provider groups, including Kimi Code and ZCode', () => {
  openPicker();
  for (const name of Object.values(GROUP_NAME_BY_PROVIDER)) {
    assert.ok(
      screen.getAllByText(name).length >= 1,
      `expected a ${name} group heading in the picker`,
    );
  }
});

test('kimi and zcode catalogs surface their models under their groups', () => {
  openPicker();
  assert.ok(screen.getByText('kimi catalog model'), 'expected the kimi catalog model row');
  assert.ok(screen.getByText('zcode catalog model'), 'expected the zcode catalog model row');
});
