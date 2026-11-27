import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import '@/modules/i18n';
import AgentCategoryContentSection from '@/modules/settings/tabs/agents-settings/sections/AgentCategoryContentSection';
import type { AgentContextByProvider, AgentProvider, MaskedModelSource, ProviderAuthStatus } from '@/shared/types';

// The account panel tells two truths at once: the provider's native login is
// missing, yet a matching-family model source exists, so turns can still run
// with an injected key. The injected line must appear next to the native
// "Not connected" state — one never overwrites the other.

const SOURCE_INJECTED_LINE = 'Available (via model source)';
const NATIVE_DISCONNECTED = 'Not connected';

const anthropicSource: MaskedModelSource = {
  id: 1,
  label: 'Corp gateway',
  anthropicBaseUrl: 'https://a.example.com',
  openaiBaseUrl: null,
  anthropicModels: ['claude-sonnet-4-5'],
  openaiModels: [],
  apiKeyMasked: '****abcd',
  tokenKey: 'ANTHROPIC_AUTH_TOKEN',
  openaiWireApi: 'chat',
  isDefaultAnthropic: true,
  isDefaultOpenai: false,
  createdAt: '2026-11-01T00:00:00.000Z',
  updatedAt: '2026-11-01T00:00:00.000Z',
};

const openaiSource: MaskedModelSource = {
  ...anthropicSource,
  id: 2,
  label: 'Open relay',
  anthropicBaseUrl: null,
  openaiBaseUrl: 'https://o.example.com/v1',
  anthropicModels: [],
  openaiModels: ['gpt-5'],
  isDefaultAnthropic: false,
  isDefaultOpenai: true,
};

const authStatus = (overrides: Partial<ProviderAuthStatus> = {}): ProviderAuthStatus => ({
  installed: true,
  authenticated: false,
  email: null,
  method: null,
  error: null,
  loading: false,
  ...overrides,
});

const agentContextById = (overrides: Partial<Record<AgentProvider, Partial<ProviderAuthStatus>>> = {}): AgentContextByProvider => ({
  claude: { authStatus: authStatus(overrides.claude), onLogin: () => {} },
  cursor: { authStatus: authStatus(overrides.cursor), onLogin: () => {} },
  codex: { authStatus: authStatus(overrides.codex), onLogin: () => {} },
  opencode: { authStatus: authStatus(overrides.opencode), onLogin: () => {} },
  kimi: { authStatus: authStatus(overrides.kimi), onLogin: () => {} },
  zcode: { authStatus: authStatus(overrides.zcode), onLogin: () => {} },
});

const stubSources = (sources: MaskedModelSource[] | 'error') => {
  const fetchMock = vi.fn(async (url: string) => {
    const json = (payload: unknown, status = 200) =>
      new Response(JSON.stringify(payload), { status, headers: { 'Content-Type': 'application/json' } });
    if (url === '/api/dva/model-sources') {
      if (sources === 'error') return json({ success: false, error: 'boom' }, 500);
      return json({ success: true, data: { sources } });
    }
    return json({ success: false, error: 'unexpected request' }, 500);
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
};

type RenderAccountOptions = {
  agent?: AgentProvider;
  statusOverrides?: Partial<Record<AgentProvider, Partial<ProviderAuthStatus>>>;
  sources?: MaskedModelSource[] | 'error';
};

const renderAccountSection = async ({ agent = 'claude', statusOverrides, sources = [] }: RenderAccountOptions = {}) => {
  // 来源请求落定后再断言，正负用例才有确定时序：act 退出时 React 已提交重渲染。
  const fetchMock = stubSources(sources);
  render(
    <AgentCategoryContentSection
      selectedAgent={agent}
      selectedCategory="account"
      agentContextById={agentContextById(statusOverrides)}
      claudePermissions={{ skipPermissions: false, allowedTools: [], disallowedTools: [] }}
      onClaudePermissionsChange={() => {}}
      cursorPermissions={{ skipPermissions: false, allowedCommands: [], disallowedCommands: [] }}
      onCursorPermissionsChange={() => {}}
      codexPermissionMode="default"
      onCodexPermissionModeChange={() => {}}
      projects={[]}
    />,
  );
  // "Connection Status" 标题无论认证与否都在，等它出现再让来源请求落定。
  await screen.findByText('Connection Status');
  await act(async () => {
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
  });
};

describe('the account panel source-injected status line', () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('appends the injected line beside the native disconnected state for an unauthenticated claude with an anthropic-family source', async () => {
    await renderAccountSection({ agent: 'claude', sources: [anthropicSource] });

    // Both truths coexist: the native missing-login state stays, and the
    // injected-availability line is added — neither overwrites the other.
    expect(screen.getByText(NATIVE_DISCONNECTED)).toBeTruthy();
    expect(screen.getByText(SOURCE_INJECTED_LINE)).toBeTruthy();
  });

  it('shows the injected line for codex and opencode when an openai-family source exists', async () => {
    await renderAccountSection({ agent: 'codex', sources: [openaiSource] });
    expect(screen.getByText(SOURCE_INJECTED_LINE)).toBeTruthy();

    cleanup();
    await renderAccountSection({ agent: 'opencode', sources: [anthropicSource, openaiSource] });
    expect(screen.getByText(SOURCE_INJECTED_LINE)).toBeTruthy();
  });

  it('shows no injected line when no source matches the provider family', async () => {
    // claude maps to the anthropic family; an openai-only registry cannot serve it.
    await renderAccountSection({ agent: 'claude', sources: [openaiSource] });

    expect(screen.getByText(NATIVE_DISCONNECTED)).toBeTruthy();
    expect(screen.queryByText(SOURCE_INJECTED_LINE)).toBeNull();
  });

  it('shows no injected line once the provider is authenticated — native state alone wins', async () => {
    await renderAccountSection({
      agent: 'codex',
      statusOverrides: { codex: { authenticated: true, email: 'a@b.c', method: 'credentials_file' } },
      sources: [openaiSource],
    });

    expect(screen.getByText('Logged in as a@b.c')).toBeTruthy();
    expect(screen.queryByText(SOURCE_INJECTED_LINE)).toBeNull();
  });

  it('gives cursor no injected line even when both families exist (cursor is login-only)', async () => {
    await renderAccountSection({ agent: 'cursor', sources: [anthropicSource, openaiSource] });

    expect(screen.getByText(NATIVE_DISCONNECTED)).toBeTruthy();
    expect(screen.queryByText(SOURCE_INJECTED_LINE)).toBeNull();
  });

  it('shows the injected line for kimi with either family — it consumes anthropic and openai sources alike', async () => {
    // Spec decision 7: kimi maps the anthropic family to KIMI_MODEL_PROVIDER_TYPE=anthropic
    // and the openai family to openai, so a registry entry from either one serves it.
    await renderAccountSection({ agent: 'kimi', sources: [anthropicSource] });
    expect(screen.getByText(SOURCE_INJECTED_LINE)).toBeTruthy();

    cleanup();
    await renderAccountSection({ agent: 'kimi', sources: [openaiSource] });
    expect(screen.getByText(SOURCE_INJECTED_LINE)).toBeTruthy();

    cleanup();
    await renderAccountSection({ agent: 'kimi', sources: [anthropicSource, openaiSource] });
    expect(screen.getByText(SOURCE_INJECTED_LINE)).toBeTruthy();
  });

  it('shows kimi no injected line when the registry is empty', async () => {
    await renderAccountSection({ agent: 'kimi', sources: [] });

    expect(screen.getByText(NATIVE_DISCONNECTED)).toBeTruthy();
    expect(screen.queryByText(SOURCE_INJECTED_LINE)).toBeNull();
  });

  it('shows no injected line when the source registry cannot be read', async () => {
    await renderAccountSection({ agent: 'claude', sources: 'error' });

    expect(screen.getByText(NATIVE_DISCONNECTED)).toBeTruthy();
    expect(screen.queryByText(SOURCE_INJECTED_LINE)).toBeNull();
  });
});
