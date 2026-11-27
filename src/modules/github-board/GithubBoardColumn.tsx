import { Inbox, Loader2, RefreshCw } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { Button } from '@/shared/ui';
import { cn } from '@/shared/utils';
import type { GithubIssueView } from '@/shared/types';
import type { GithubIssuesColumnKey, GithubIssuesColumnState } from '@/modules/github-board/hooks/useGithubIssuesColumns';
import GithubIssueCard from '@/modules/github-board/GithubIssueCard';

type GithubBoardColumnProps = {
  columnKey: GithubIssuesColumnKey;
  state: GithubIssuesColumnState;
  /** Repo the column is bound to; null until the user has loaded one. */
  owner: string | null;
  repo: string | null;
  /** Client-side filtering and sorting already applied by the panel. */
  visibleIssues: GithubIssueView[];
  onOpenIssue: (issue: GithubIssueView) => void;
  onLoadMore: (state: GithubIssuesColumnKey) => void;
  onRetry: () => void;
};

/**
 * Rendered by GithubBoardPanel as one half of the two-column board. Shows the
 * per-state guide/empty/error states and the "load more" affordance when the
 * server reports more pages behind the current one.
 */
export default function GithubBoardColumn({
  columnKey,
  state,
  owner,
  repo,
  visibleIssues,
  onOpenIssue,
  onLoadMore,
  onRetry,
}: GithubBoardColumnProps) {
  const { t } = useTranslation('githubBoard');
  const headingText = columnKey === 'open' ? t('columns.open') : t('columns.closed');

  let body: React.ReactNode;
  if (!owner || !repo) {
    body = <p className="px-2 py-6 text-center text-xs text-muted-foreground">{t('empty.notConfigured')}</p>;
  } else if (state.error && !state.loaded) {
    body = (
      <div className="flex flex-col items-center gap-2 px-2 py-6">
        <p className="text-center text-xs text-destructive">{t('errors.generic')}</p>
        <Button variant="outline" size="sm" onClick={onRetry}>
          <RefreshCw className="h-3.5 w-3.5" />
          {t('columns.retry')}
        </Button>
      </div>
    );
  } else if (!state.loaded && state.isLoading) {
    body = (
      <div className="flex items-center justify-center gap-2 px-2 py-6 text-xs text-muted-foreground">
        <Loader2 className="h-3.5 w-3.5 animate-spin" />
        {t('columns.loading')}
      </div>
    );
  } else if (state.loaded && state.issues.length === 0 && !state.error) {
    body = (
      <div className="flex flex-col items-center gap-1.5 rounded-md border border-border/50 bg-muted/20 px-3 py-5 text-center">
        <Inbox className="h-5 w-5 text-muted-foreground" aria-hidden="true" />
        <p className="text-xs text-muted-foreground">
          {columnKey === 'open' ? t('empty.noOpen') : t('empty.noClosed')}
        </p>
      </div>
    );
  } else {
    body = (
      <div className="flex flex-col gap-1.5">
        {visibleIssues.map((issue) => (
          <GithubIssueCard key={issue.number} issue={issue} onClick={onOpenIssue} />
        ))}

        {state.hasMore && (
          <Button
            variant="ghost"
            size="sm"
            className="w-full"
            disabled={state.isLoading}
            onClick={() => onLoadMore(columnKey)}
          >
            {state.isLoading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
            {t('columns.loadMore')}
          </Button>
        )}

        {state.error && state.loaded && (
          <p className="px-1 py-1.5 text-center text-xs text-destructive">{t('errors.loadMore')}</p>
        )}
      </div>
    );
  }

  return (
    <section className="flex min-h-0 flex-1 flex-col" aria-label={headingText}>
      <div className="flex items-center justify-between gap-2 border-b border-border/50 px-3 py-2">
        <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          <span
            aria-hidden="true"
            className={cn('h-2 w-2 rounded-full', columnKey === 'open' ? 'bg-green-500' : 'bg-purple-500')}
          />
          {headingText}
        </h3>
        <span className="text-xs text-muted-foreground">{visibleIssues.length}</span>
      </div>
      <div className="flex-1 overflow-y-auto p-2">{body}</div>
    </section>
  );
}
