import type { LLMProvider } from '@/shared/types.js';

/**
 * Static, backend-owned description of what one provider integration supports.
 *
 * The frontend renders its composer UI (permission mode picker, image upload,
 * abort button, ...) purely from this shape, which is what keeps the frontend
 * free of per-provider conditionals. New provider features should be exposed
 * here instead of branching on the provider id in React components.
 */
type ProviderCapabilities = {
  provider: LLMProvider;
  /** Permission modes the provider runtime understands, in cycle order. */
  permissionModes: string[];
  defaultPermissionMode: string;
  /** Whether image attachments can be included in a chat.send. */
  supportsImages: boolean;
  /** Whether general file attachments can be included in a chat.send. */
  supportsFiles: boolean;
  /** Whether an in-flight run can be cancelled via chat.abort. */
  supportsAbort: boolean;
  /** Whether interactive tool permission prompts can reach the UI. */
  supportsPermissionRequests: boolean;
  /** Whether the token-usage endpoint has data for this provider. */
  supportsTokenUsage: boolean;
  /** Whether the provider runtime can accept model-level reasoning effort. */
  supportsEffort: boolean;
  /**
   * Whether an already-sent message can be replaced, which requires the
   * provider to re-run a conversation truncated at a chosen point.
   */
  supportsMessageEditing: boolean;
  /**
   * Whether a session's transcript can be branched into an independent one.
   */
  supportsSessionForking: boolean;
  /**
   * Whether branching honours a message anchor (`upToAnchorId`): the fork
   * copies the transcript up to that message. False for runtimes that fork
   * the whole conversation only — the frontend hides the per-message
   * "fork from here" affordance there because the anchor would be ignored.
   */
  supportsAnchoredForking: boolean;
  /**
   * Whether a message can be sent into a running turn (`chat.steer`), which the
   * model reads at its next tool-call boundary without the turn stopping.
   * Requires a runtime that keeps its CLI's input open during a turn.
   */
  supportsSteering: boolean;
};

/**
 * The capability matrix mirrors what each runtime actually implements today:
 * - permission modes match the option sets accepted by each CLI/SDK.
 * - only the Claude SDK integration surfaces interactive permission requests.
 * - Cursor has no token usage endpoint support (its store.db has no usage rows).
 */
const PROVIDER_CAPABILITIES: Record<LLMProvider, ProviderCapabilities> = {
  claude: {
    provider: 'claude',
    permissionModes: ['default', 'auto', 'acceptEdits', 'bypassPermissions', 'plan'],
    // DevAnyWhere defaults to full permissions (user decision 2026-08-14); the
    // composer's mode button can still narrow it, and that choice persists.
    defaultPermissionMode: 'bypassPermissions',
    supportsImages: true,
    supportsFiles: true,
    supportsAbort: true,
    supportsPermissionRequests: true,
    supportsTokenUsage: true,
    supportsEffort: true,
    // `resumeSessionAt` re-runs a conversation truncated at a message, and
    // `forkSession` copies a transcript prefix into a new session file.
    supportsMessageEditing: true,
    supportsSessionForking: true,
    supportsAnchoredForking: true,
    // Streaming input stays open for the whole run, and a user message written
    // to it with priority `next` joins the running turn.
    supportsSteering: true,
  },
  cursor: {
    provider: 'cursor',
    permissionModes: ['default', 'acceptEdits', 'bypassPermissions', 'plan'],
    defaultPermissionMode: 'default',
    supportsImages: true,
    supportsFiles: true,
    supportsAbort: true,
    supportsPermissionRequests: false,
    supportsTokenUsage: false,
    supportsEffort: false,
    supportsMessageEditing: false,
    supportsSessionForking: false,
    supportsAnchoredForking: false,
    supportsSteering: false,
  },
  codex: {
    provider: 'codex',
    permissionModes: ['default', 'acceptEdits', 'bypassPermissions'],
    // DevAnyWhere defaults to full permissions (user decision 2026-08-14),
    // which the Codex runtime maps to danger-full-access + approval never.
    defaultPermissionMode: 'bypassPermissions',
    supportsImages: true,
    supportsFiles: true,
    supportsAbort: true,
    supportsPermissionRequests: false,
    supportsTokenUsage: true,
    supportsEffort: true,
    // Not from the Codex SDK, which only starts and resumes threads: both ride
    // the same CLI's `app-server` protocol, whose `thread/fork` copies a
    // thread up to a chosen turn. Editing is that fork plus a new prompt,
    // which is how Codex's own IDE clients do it.
    supportsMessageEditing: true,
    supportsSessionForking: true,
    // thread/fork copies a thread up to a chosen turn, the same anchor
    // semantics the per-message fork button promises.
    supportsAnchoredForking: true,
    supportsSteering: false,
  },
  opencode: {
    provider: 'opencode',
    // Mapped by the runtime onto OpenCode's controls: `--agent plan` (plan),
    // `--auto` (bypassPermissions) and the OPENCODE_PERMISSION env var
    // (acceptEdits). See resolveOpenCodePermissionOptions in the OpenCode runtime adapter.
    permissionModes: ['default', 'acceptEdits', 'bypassPermissions', 'plan'],
    defaultPermissionMode: 'default',
    supportsImages: true,
    supportsFiles: true,
    supportsAbort: true,
    supportsPermissionRequests: false,
    supportsTokenUsage: true,
    supportsEffort: true,
    supportsMessageEditing: false,
    supportsSessionForking: false,
    supportsAnchoredForking: false,
    supportsSteering: false,
  },
  kimi: {
    provider: 'kimi',
    // Kimi Code's own four modes, bridged 1:1 by the chat runtime via
    // `session/set_mode` (spec decision 6). DevAnyWhere re-sends 'default'
    // after session/new so a global auto cannot swallow approvals silently.
    permissionModes: ['default', 'plan', 'auto', 'yolo'],
    defaultPermissionMode: 'default',
    supportsImages: true,
    supportsFiles: true,
    supportsAbort: true,
    supportsPermissionRequests: true,
    supportsTokenUsage: false,
    supportsEffort: false,
    supportsMessageEditing: false,
    // Native `session/fork` — the second provider with transcript branching.
    // It copies the whole conversation: kimi has no pruning primitive, so a
    // message anchor would be silently ignored and the "fork from here"
    // affordance stays hidden (T6 review hook ②).
    supportsSessionForking: true,
    supportsAnchoredForking: false,
    supportsSteering: false,
  },
  zcode: {
    provider: 'zcode',
    // Mapped by the runtime onto zcode's `--mode` values: plan (plan),
    // yolo (bypassPermissions), edit (acceptEdits) and build (default).
    // See resolveZcodePermissionMode in the zcode runtime adapter.
    permissionModes: ['default', 'acceptEdits', 'bypassPermissions', 'plan'],
    defaultPermissionMode: 'default',
    // The zcode runtime argv contract has no attachment flags in v1: an
    // attachment the composer accepted would be silently dropped, so the
    // entry point itself is withheld.
    supportsImages: false,
    supportsFiles: false,
    supportsAbort: true,
    // Headless: no approval client exists to answer a permission prompt.
    supportsPermissionRequests: false,
    // The result event carries usage, and history aggregates turn_usage; the
    // session token-usage endpoint itself reports unsupported for zcode.
    supportsTokenUsage: false,
    // The model catalog carries no reasoning-effort choices.
    supportsEffort: false,
    // v1 implements neither message edit (no resolveEditAnchor/rewind) nor fork.
    supportsMessageEditing: false,
    supportsSessionForking: false,
    // No fork primitive at all in v1 (no zcode fork facet), so no anchor
    // semantics either.
    supportsAnchoredForking: false,
    supportsSteering: false,
  },
};

/**
 * Application service exposing the provider capability matrix.
 */
export const providerCapabilitiesService = {
  getProviderCapabilities(provider: LLMProvider): ProviderCapabilities {
    return PROVIDER_CAPABILITIES[provider];
  },

  listAllProviderCapabilities(): ProviderCapabilities[] {
    return Object.values(PROVIDER_CAPABILITIES);
  },
};
