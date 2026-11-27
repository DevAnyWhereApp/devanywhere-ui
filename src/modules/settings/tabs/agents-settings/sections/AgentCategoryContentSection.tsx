import { useEffect, useState } from 'react';

import { api, readApiJson } from '@/shared/api';
import type { AgentCategory, AgentContextByProvider, AgentProvider, AgentSettingsProject, ClaudePermissionsState, CodexPermissionMode, CursorPermissionsState, McpProject, MaskedModelSource, ModelSourceFamily, SkillsProject } from '@/shared/types';
import { McpServers } from '@/modules/mcp';
import { ProviderSkills } from '@/modules/skills';
import AccountContent from '@/modules/settings/tabs/agents-settings/sections/content/AccountContent';
import PermissionsContent from '@/modules/settings/tabs/agents-settings/sections/content/PermissionsContent';

type ModelSourcesEnvelope = { data: { sources: MaskedModelSource[] } };

// Which model-source families can back each provider's runtime injection.
// claude speaks the Anthropic-compatible surface, codex/opencode the
// OpenAI-compatible one; kimi consumes both families (spec decision 7) — the
// KIMI_MODEL_* runtime picks anthropic or openai per the source's family.
// Cursor is login-only by decision 4, so it has no families and never gets
// the injected-availability status line. ZCode has no mapping yet either — its
// model-source consumer is a declared sequencing follow-up (docs/superpowers/
// specs/2026-11-06-zcode-provider-design.md 影响面), so until then it behaves
// like cursor: no injected-availability status line.
const SOURCE_FAMILIES_BY_AGENT: Record<AgentProvider, readonly ModelSourceFamily[] | null> = {
  claude: ['anthropic'],
  cursor: null,
  codex: ['openai'],
  opencode: ['openai'],
  kimi: ['anthropic', 'openai'],
  zcode: null,
};

type AgentCategoryContentSectionProps = {
  selectedAgent: AgentProvider;
  selectedCategory: AgentCategory;
  agentContextById: AgentContextByProvider;
  claudePermissions: ClaudePermissionsState;
  onClaudePermissionsChange: (value: ClaudePermissionsState) => void;
  cursorPermissions: CursorPermissionsState;
  onCursorPermissionsChange: (value: CursorPermissionsState) => void;
  codexPermissionMode: CodexPermissionMode;
  onCodexPermissionModeChange: (value: CodexPermissionMode) => void;
  projects: AgentSettingsProject[];
};

/** Rendered by AgentsSettingsTab to show the panel for the selected provider and category. */
export default function AgentCategoryContentSection({
  selectedAgent,
  selectedCategory,
  agentContextById,
  claudePermissions,
  onClaudePermissionsChange,
  cursorPermissions,
  onCursorPermissionsChange,
  codexPermissionMode,
  onCodexPermissionModeChange,
  projects,
}: AgentCategoryContentSectionProps) {
  // 只按族关心来源是否存在（不需要整表）：account 区用它决定要不要给未认证的
  // provider 追加"可用（来源注入）"状态行。注册表读失败时保持全 false——不撒谎
  // 可用，也不打扰原生状态的展示。
  const [familyAvailability, setFamilyAvailability] = useState<Record<ModelSourceFamily, boolean>>({
    anthropic: false,
    openai: false,
  });

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const envelope = await readApiJson<ModelSourcesEnvelope>(await api.modelSources.list());
        if (cancelled) return;
        const sources = envelope.data.sources;
        setFamilyAvailability({
          anthropic: sources.some((source) => source.anthropicBaseUrl !== null),
          openai: sources.some((source) => source.openaiBaseUrl !== null),
        });
      } catch {
        if (!cancelled) setFamilyAvailability({ anthropic: false, openai: false });
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  // 派生量而非 state：选中 provider 的任一支持族在注册表里有可用来源，且原生
  // 登录缺失（kimi 消费两族，任一族有来源即可注入）。
  const sourceFamilies = SOURCE_FAMILIES_BY_AGENT[selectedAgent];
  const sourceInjectedAvailable =
    !agentContextById[selectedAgent].authStatus.authenticated &&
    sourceFamilies !== null &&
    sourceFamilies.some((family) => familyAvailability[family]);

  return (
    <div className="min-w-0 flex-1 overflow-y-auto overflow-x-hidden p-3 md:p-4">
      {selectedCategory === 'account' && (
        <AccountContent
          agent={selectedAgent}
          authStatus={agentContextById[selectedAgent].authStatus}
          onLogin={agentContextById[selectedAgent].onLogin}
          sourceInjectedAvailable={sourceInjectedAvailable}
        />
      )}

      {selectedCategory === 'permissions' && selectedAgent === 'claude' && (
        <PermissionsContent
          agent="claude"
          skipPermissions={claudePermissions.skipPermissions}
          onSkipPermissionsChange={(value) => {
            onClaudePermissionsChange({ ...claudePermissions, skipPermissions: value });
          }}
          allowedTools={claudePermissions.allowedTools}
          onAllowedToolsChange={(value) => {
            onClaudePermissionsChange({ ...claudePermissions, allowedTools: value });
          }}
          disallowedTools={claudePermissions.disallowedTools}
          onDisallowedToolsChange={(value) => {
            onClaudePermissionsChange({ ...claudePermissions, disallowedTools: value });
          }}
        />
      )}

      {selectedCategory === 'permissions' && selectedAgent === 'cursor' && (
        <PermissionsContent
          agent="cursor"
          skipPermissions={cursorPermissions.skipPermissions}
          onSkipPermissionsChange={(value) => {
            onCursorPermissionsChange({ ...cursorPermissions, skipPermissions: value });
          }}
          allowedCommands={cursorPermissions.allowedCommands}
          onAllowedCommandsChange={(value) => {
            onCursorPermissionsChange({ ...cursorPermissions, allowedCommands: value });
          }}
          disallowedCommands={cursorPermissions.disallowedCommands}
          onDisallowedCommandsChange={(value) => {
            onCursorPermissionsChange({ ...cursorPermissions, disallowedCommands: value });
          }}
        />
      )}

      {selectedCategory === 'permissions' && selectedAgent === 'codex' && (
        <PermissionsContent
          agent="codex"
          permissionMode={codexPermissionMode}
          onPermissionModeChange={onCodexPermissionModeChange}
        />
      )}

      {selectedCategory === 'mcp' && (
        // AgentSettingsProject.name is populated from the DB projectId by
        // normalizeProjectForSettings, so we can map it straight through.
        <McpServers
          selectedProvider={selectedAgent}
          currentProjects={projects.map<McpProject>((project) => ({
            projectId: project.name,
            displayName: project.displayName,
            fullPath: project.fullPath,
            path: project.path,
          }))}
        />
      )}

      {selectedCategory === 'skills' && selectedAgent !== 'opencode' && selectedAgent !== 'kimi' && (
        <ProviderSkills
          selectedProvider={selectedAgent}
          currentProjects={projects.map<SkillsProject>((project) => ({
            projectId: project.name,
            displayName: project.displayName,
            fullPath: project.fullPath,
            path: project.path,
          }))}
        />
      )}
    </div>
  );
}
