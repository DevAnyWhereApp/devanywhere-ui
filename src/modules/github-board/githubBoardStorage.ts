import type { GithubBoardConfig } from '@/shared/types';

const STORAGE_KEY_PREFIX = 'githubBoard:config:';

/**
 * Per-project owner/repo persistence for the GitHub Issues board, keyed by the
 * project's DB projectId so two projects never share a repo configuration.
 * The GitHub token is deliberately not part of this shape: it lives only in
 * the server's GITHUB_TOKEN env var (Phase 2 will move it to per-project
 * settings storage).
 */
export const loadGithubBoardConfig = (projectId: string): GithubBoardConfig | null => {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY_PREFIX + projectId);
    if (!raw) {
      return null;
    }
    const parsed = JSON.parse(raw) as Partial<GithubBoardConfig>;
    if (typeof parsed.owner === 'string' && typeof parsed.repo === 'string' && parsed.owner.trim() !== '' && parsed.repo.trim() !== '') {
      return { owner: parsed.owner, repo: parsed.repo };
    }
    return null;
  } catch {
    return null;
  }
};

export const saveGithubBoardConfig = (projectId: string, config: GithubBoardConfig): void => {
  try {
    window.localStorage.setItem(STORAGE_KEY_PREFIX + projectId, JSON.stringify(config));
  } catch {
    // localStorage can be full or disabled; the board still works for the session.
  }
};
