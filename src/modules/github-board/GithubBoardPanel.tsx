import { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Github, Loader2, RefreshCw, Search } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { Button, Input } from '@/shared/ui';
import { cn } from '@/shared/utils';
import type { GithubBoardConfig, GithubIssueView, Project } from '@/shared/types';
import { loadGithubBoardConfig, saveGithubBoardConfig } from '@/modules/github-board/githubBoardStorage';
import { useGithubIssuesColumns } from '@/modules/github-board/hooks/useGithubIssuesColumns';
import GithubBoardColumn from '@/modules/github-board/GithubBoardColumn';
import GithubIssueDetailModal from '@/modules/github-board/modals/GithubIssueDetailModal';

type GithubBoardPanelProps = {
  selectedProject: Project;
};

type SortField = 'updated' | 'number' | 'comments';
type SortDirection = 'asc' | 'desc';

const SORT_FIELDS: SortField[] = ['updated', 'number', 'comments'];

/**
 * The read-only GitHub Issues board (Phase 1), rendered by WorkspaceMain for
 * the `github-board` tab. The owner/repo pair is persisted per project in
 * localStorage; listing, search, label filtering and sorting happen
 * client-side over the loaded pages, and the GitHub token never reaches the
 * browser — the server injects its own GITHUB_TOKEN.
 */
export default function GithubBoardPanel({ selectedProject }: GithubBoardPanelProps) {
  const { t } = useTranslation('githubBoard');

  // The repo configuration of THIS project only; reloaded when the panel's
  // project changes so two projects never bleed into each other.
  const [config, setConfig] = useState<GithubBoardConfig | null>(() => loadGithubBoardConfig(selectedProject.projectId));
  const [ownerDraft, setOwnerDraft] = useState(config?.owner ?? '');
  const [repoDraft, setRepoDraft] = useState(config?.repo ?? '');

  const { columns, rateLimit, load, loadMore } = useGithubIssuesColumns();

  // Search term filters title and body of the already-loaded issues.
  const [search, setSearch] = useState('');
  const [labelFilter, setLabelFilter] = useState('');
  const [sortField, setSortField] = useState<SortField>('updated');
  const [sortDirection, setSortDirection] = useState<SortDirection>('desc');

  // Which card's detail modal is open; null keeps the modal unmounted.
  const [openIssue, setOpenIssue] = useState<GithubIssueView | null>(null);

  useEffect(() => {
    const saved = loadGithubBoardConfig(selectedProject.projectId);
    // Identity guard: the initializer already loaded this project's config on
    // mount; only a genuine change (different project or rewritten storage)
    // may swap the object, or the load effect below would refetch needlessly.
    setConfig((previous) =>
      previous !== null && saved !== null && previous.owner === saved.owner && previous.repo === saved.repo
        ? previous
        : saved,
    );
    setOwnerDraft(saved?.owner ?? '');
    setRepoDraft(saved?.repo ?? '');
  }, [selectedProject.projectId]);

  const applyConfig = useCallback(() => {
    const owner = ownerDraft.trim();
    const repo = repoDraft.trim();
    if (owner === '' || repo === '') {
      return;
    }
    const next = { owner, repo };
    // Both persist and (via the config effect below) trigger the fetch.
    setConfig(next);
    saveGithubBoardConfig(selectedProject.projectId, next);
  }, [ownerDraft, repoDraft, selectedProject.projectId]);

  // Auto-load a saved configuration once on mount (and on project switch).
  useEffect(() => {
    if (config) {
      load(config.owner, config.repo);
    }
  }, [config, load]);

  const refresh = useCallback(() => {
    if (config) {
      load(config.owner, config.repo);
    }
  }, [config, load]);

  const allLabels = useMemo(() => {
    const names = new Set<string>();
    for (const column of [columns.open, columns.closed]) {
      for (const issue of column.issues) {
        for (const label of issue.labels) {
          if (label.name !== '') {
            names.add(label.name);
          }
        }
      }
    }
    return Array.from(names).sort((a, b) => a.localeCompare(b));
  }, [columns]);

  const compareIssues = useCallback(
    (a: GithubIssueView, b: GithubIssueView): number => {
      if (sortField === 'number') {
        return a.number - b.number;
      }
      if (sortField === 'comments') {
        return a.comments - b.comments;
      }
      return a.updatedAt.localeCompare(b.updatedAt);
    },
    [sortField],
  );

  const visibleIssues = useCallback(
    (column: { issues: GithubIssueView[] }): GithubIssueView[] => {
      const term = search.trim().toLowerCase();
      const filtered = column.issues.filter((issue) => {
        if (labelFilter !== '' && !issue.labels.some((label) => label.name === labelFilter)) {
          return false;
        }
        if (term !== '') {
          return (
            issue.title.toLowerCase().includes(term)
            || (issue.body ?? '').toLowerCase().includes(term)
          );
        }
        return true;
      });
      return [...filtered].sort((a, b) => (sortDirection === 'asc' ? compareIssues(a, b) : compareIssues(b, a)));
    },
    [search, labelFilter, sortField, sortDirection, compareIssues],
  );

  // The token banner appears when the server rejected the credential or hit
  // its rate limit — both mean the operator has not configured GITHUB_TOKEN
  // (or has exhausted it); the response's rateLimit fact corroborates it.
  const showTokenBanner = useMemo(
    () =>
      [columns.open, columns.closed].some(
        (column) => column.error?.code === 'GITHUB_BAD_CREDENTIALS' || column.error?.code === 'GITHUB_RATE_LIMITED',
      ) || (rateLimit !== null && rateLimit.remaining === 0),
    [columns, rateLimit],
  );

  const isAnyColumnLoading = columns.open.isLoading || columns.closed.isLoading;

  return (
    <div className="flex h-full flex-col overflow-hidden">
      <div className="flex flex-wrap items-center gap-2 border-b border-border/50 px-3 py-2">
        <form
          className="flex items-center gap-1.5"
          onSubmit={(event) => {
            event.preventDefault();
            applyConfig();
          }}
        >
          <Input
            value={ownerDraft}
            onChange={(event) => setOwnerDraft(event.target.value)}
            placeholder={t('toolbar.owner')}
            aria-label={t('toolbar.owner')}
            className="h-8 w-28 text-sm"
          />
          <span className="text-sm text-muted-foreground">/</span>
          <Input
            value={repoDraft}
            onChange={(event) => setRepoDraft(event.target.value)}
            placeholder={t('toolbar.repo')}
            aria-label={t('toolbar.repo')}
            className="h-8 w-36 text-sm"
          />
          <Button type="submit" size="sm" disabled={ownerDraft.trim() === '' || repoDraft.trim() === ''}>
            {t('toolbar.load')}
          </Button>
        </form>

        {config && (
          <>
            <div className="relative">
              <Search className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder={t('toolbar.search')}
                aria-label={t('toolbar.search')}
                className="h-8 w-44 pl-7 text-sm"
              />
            </div>

            <select
              value={labelFilter}
              onChange={(event) => setLabelFilter(event.target.value)}
              aria-label={t('toolbar.label')}
              className="h-8 rounded-md border border-input bg-background px-2 text-sm text-foreground"
            >
              <option value="">{t('toolbar.allLabels')}</option>
              {allLabels.map((label) => (
                <option key={label} value={label}>
                  {label}
                </option>
              ))}
            </select>

            <select
              value={sortField}
              onChange={(event) => setSortField(event.target.value as SortField)}
              aria-label={t('toolbar.sort')}
              className="h-8 rounded-md border border-input bg-background px-2 text-sm text-foreground"
            >
              {SORT_FIELDS.map((field) => (
                <option key={field} value={field}>
                  {t(`toolbar.sort${field.charAt(0).toUpperCase()}${field.slice(1)}`)}
                </option>
              ))}
            </select>

            <Button
              variant="outline"
              size="sm"
              onClick={() => setSortDirection(sortDirection === 'asc' ? 'desc' : 'asc')}
              // The label names what pressing the toggle does, not the current state.
              aria-label={sortDirection === 'asc' ? t('toolbar.directionDesc') : t('toolbar.directionAsc')}
            >
              {sortDirection === 'asc' ? '↑' : '↓'}
            </Button>

            <Button variant="outline" size="sm" onClick={refresh} disabled={isAnyColumnLoading} aria-label={t('toolbar.refresh')}>
              {isAnyColumnLoading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
              {t('toolbar.refresh')}
            </Button>
          </>
        )}
      </div>

      {showTokenBanner && (
        <div
          role="alert"
          className="flex items-center gap-2 border-b border-amber-500/40 bg-amber-500/10 px-3 py-1.5 text-xs text-amber-700 dark:text-amber-400"
        >
          <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
          {t('banner.tokenIssue')}
        </div>
      )}

      {!config ? (
        <div className="flex flex-1 items-center justify-center p-6">
          <div className="flex max-w-sm flex-col items-center gap-3 rounded-lg border border-border/60 bg-card p-6 text-center shadow-sm">
            <Github className="h-8 w-8 text-muted-foreground" aria-hidden="true" />
            <h3 className="text-sm font-semibold text-foreground">{t('empty.guideTitle')}</h3>
            <p className="text-xs leading-relaxed text-muted-foreground">{t('empty.guideBody')}</p>
          </div>
        </div>
      ) : (
        <div className={cn('flex min-h-0 flex-1 divide-x divide-border/40 overflow-hidden')}>
          <GithubBoardColumn
            columnKey="open"
            state={columns.open}
            owner={config.owner}
            repo={config.repo}
            visibleIssues={visibleIssues(columns.open)}
            onOpenIssue={setOpenIssue}
            onLoadMore={(key) => loadMore(config.owner, config.repo, key)}
            onRetry={refresh}
          />
          <GithubBoardColumn
            columnKey="closed"
            state={columns.closed}
            owner={config.owner}
            repo={config.repo}
            visibleIssues={visibleIssues(columns.closed)}
            onOpenIssue={setOpenIssue}
            onLoadMore={(key) => loadMore(config.owner, config.repo, key)}
            onRetry={refresh}
          />
        </div>
      )}

      {config && (
        <GithubIssueDetailModal
          issue={openIssue}
          owner={config.owner}
          repo={config.repo}
          onClose={() => setOpenIssue(null)}
        />
      )}
    </div>
  );
}
