import assert from 'node:assert/strict';

import { render, screen } from '@testing-library/react';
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
 * #179: the "Choose a model" picker builds its groups from a provider meta
 * list. When ZCode landed (#178) the list was not extended, so a machine with
 * a healthy zcode catalog (model library shows the built-ins) still got no
 * ZCode branch in the picker. These tests pin the branch and the display name.
 */

const ZCODE_MODEL = 'account:zai-individual-coding-plan/GLM-5.3';
const ZCODE_CATALOG: ProviderModelsDefinition = {
  OPTIONS: [{ value: ZCODE_MODEL, label: 'GLM-5.3', isCustom: false }],
  DEFAULT: ZCODE_MODEL,
  EFFORT_LEVELS: [],
  CUSTOM_MODELS_ONLY: false,
};

const NOOP_ACTIONS = {
  create: () => Promise.resolve(),
  update: () => Promise.resolve(),
  remove: () => Promise.resolve(),
} as unknown as ProviderModelActions;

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

function renderPicker(provider: LLMProvider) {
  const textareaRef = createRef<HTMLTextAreaElement>();
  const providerModels = {
    claude: 'default',
    codex: 'default',
    cursor: 'default',
    opencode: 'default',
    zcode: ZCODE_MODEL,
  } as Record<LLMProvider, string>;
  return render(
    <ProviderSelectionEmptyState
      selectedSession={null}
      currentSessionId={null}
      provider={provider}
      setProvider={() => {}}
      textareaRef={textareaRef}
      providerModels={providerModels}
      setProviderModel={() => {}}
      providerModelCatalog={{ zcode: ZCODE_CATALOG }}
      providerModelActions={NOOP_ACTIONS}
      providerModelsLoading={false}
      setInput={() => {}}
    />,
  );
}

test('picker renders a ZCode group from the zcode catalog', () => {
  renderPicker('zcode');
  assert.ok(screen.getAllByText('ZCode').length >= 1, 'expected a ZCode group heading');
  assert.ok(
    screen.getByText('GLM-5.3'),
    'expected the zcode catalog model to be listed under the group',
  );
});
