import { useCallback, useRef, useState } from 'react';

import { ApiRequestError, api, readApiJson } from '@/shared/api';
import type { GithubIssueView, GithubIssuesPage } from '@/shared/types';

export type GithubIssuesColumnKey = 'open' | 'closed';

/** What one kanban column holds: its loaded issues plus the cursor and health of the fetch. */
export type GithubIssuesColumnState = {
  issues: GithubIssueView[];
  page: number;
  hasMore: boolean;
  isLoading: boolean;
  error: ApiRequestError | null;
  /** True once at least one page has arrived — separates "repo has none" from "not loaded yet". */
  loaded: boolean;
};

const emptyColumn = (): GithubIssuesColumnState => ({
  issues: [],
  page: 1,
  hasMore: false,
  isLoading: false,
  error: null,
  loaded: false,
});

type RateLimitState = { limit: number | null; remaining: number | null; resetAt: string | null } | null;

const PER_PAGE = 30;

/**
 * Owns the two-column issue state of the GitHub Issues board: each column
 * fetches its own state filter from the read-only endpoint, appends pages via
 * loadMore and reports the latest rate-limit fact for the token banner. A
 * monotonically increasing load id discards stale responses when the user
 * switches repos faster than GitHub answers.
 */
export function useGithubIssuesColumns() {
  const [columns, setColumns] = useState<Record<GithubIssuesColumnKey, GithubIssuesColumnState>>({
    open: emptyColumn(),
    closed: emptyColumn(),
  });
  const [rateLimit, setRateLimit] = useState<RateLimitState>(null);
  // Incremented on every full load so page-1 responses from an older repo can
  // never overwrite the state of the one the user just switched to.
  const loadIdRef = useRef(0);

  const fetchColumnPage = useCallback(
    async (
      owner: string,
      repo: string,
      state: GithubIssuesColumnKey,
      page: number,
      loadId: number,
    ): Promise<void> => {
      try {
        const response = await readApiJson<GithubIssuesPage & { success: true }>(
          await api.githubIssues.list({ owner, repo, state, page, perPage: PER_PAGE }),
        );
        setRateLimit(response.rateLimit);
        // A page>1 append must land on the same repo load it belongs to; a
        // page-1 response is dropped entirely when a newer load has started.
        if (page === 1 && loadId !== loadIdRef.current) {
          return;
        }
        setColumns((previous) => {
          const column = previous[state];
          if (page > 1 && column.page !== page - 1) {
            return previous;
          }
          return {
            ...previous,
            [state]: {
              issues: page === 1 ? response.issues : [...column.issues, ...response.issues],
              page: response.pagination.page,
              hasMore: response.pagination.hasMore,
              isLoading: false,
              error: null,
              loaded: true,
            },
          };
        });
      } catch (error) {
        const requestError = error instanceof ApiRequestError ? error : new ApiRequestError(String(error), { status: 0 });
        setColumns((previous) => {
          const column = previous[state];
          if (page > 1 && column.page !== page - 1) {
            return previous;
          }
          return {
            ...previous,
            [state]: {
              ...column,
              issues: page === 1 ? [] : column.issues,
              isLoading: false,
              error: requestError,
              loaded: page === 1 ? true : column.loaded,
            },
          };
        });
      }
    },
    [],
  );

  /** Resets both columns and fetches page 1 of open and closed in parallel. */
  const load = useCallback(
    (owner: string, repo: string) => {
      loadIdRef.current += 1;
      const loadId = loadIdRef.current;
      setColumns({ open: { ...emptyColumn(), isLoading: true }, closed: { ...emptyColumn(), isLoading: true } });
      void fetchColumnPage(owner, repo, 'open', 1, loadId);
      void fetchColumnPage(owner, repo, 'closed', 1, loadId);
    },
    [fetchColumnPage],
  );

  /** Appends the next page of one column (the "Load more" affordance). */
  const loadMore = useCallback(
    (owner: string, repo: string, state: GithubIssuesColumnKey) => {
      setColumns((previous) => ({
        ...previous,
        [state]: { ...previous[state], isLoading: true },
      }));
      void fetchColumnPage(owner, repo, state, columns[state].page + 1, loadIdRef.current);
    },
    [columns, fetchColumnPage],
  );

  return { columns, rateLimit, load, loadMore };
}
