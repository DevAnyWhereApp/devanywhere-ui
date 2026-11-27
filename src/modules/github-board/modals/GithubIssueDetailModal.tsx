import { useEffect, useState } from 'react';
import { ExternalLink, Loader2 } from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { useTranslation } from 'react-i18next';

import { ApiRequestError, api, readApiJson } from '@/shared/api';
import { Dialog, DialogContent, DialogTitle, buttonVariants } from '@/shared/ui';
import { cn } from '@/shared/utils';
import type { GithubIssueDetail, GithubIssueView } from '@/shared/types';

type GithubIssueDetailModalProps = {
  issue: GithubIssueView | null;
  owner: string;
  repo: string;
  onClose: () => void;
};

/**
 * Detail modal of the GitHub Issues board: fetches the full issue plus its
 * comment timeline when it opens, renders the body as markdown and links out
 * to GitHub. Read-only by design — Phase 1 has no write path.
 */
export default function GithubIssueDetailModal({ issue, owner, repo, onClose }: GithubIssueDetailModalProps) {
  const { t } = useTranslation('githubBoard');
  const [detail, setDetail] = useState<GithubIssueDetail | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<ApiRequestError | null>(null);

  useEffect(() => {
    if (!issue) {
      setDetail(null);
      setError(null);
      return;
    }
    setIsLoading(true);
    setError(null);
    api.githubIssues
      .issue(owner, repo, issue.number)
      .then((response) => readApiJson<GithubIssueDetail & { success: true }>(response))
      .then((data) => {
        setDetail(data);
      })
      .catch((requestError: unknown) => {
        setError(requestError instanceof ApiRequestError ? requestError : new ApiRequestError(String(requestError), { status: 0 }));
      })
      .finally(() => {
        setIsLoading(false);
      });
  }, [issue, owner, repo]);

  return (
    <Dialog open={issue !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden p-0" wrapperClassName="z-50">
        {issue && (
          <div className="flex min-h-0 flex-col">
            <div className="flex items-start justify-between gap-3 border-b border-border/60 px-4 py-3">
              <div className="min-w-0">
                <DialogTitle className="flex items-baseline gap-2 text-base font-semibold leading-snug">
                  <span className="shrink-0 text-muted-foreground">#{issue.number}</span>
                  <span className="truncate">{issue.title}</span>
                </DialogTitle>
                <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                  {issue.labels.map((label) => (
                    <span
                      key={label.name}
                      className="inline-flex items-center gap-1 rounded-full border border-border/60 bg-muted/60 px-1.5 py-px"
                    >
                      <span
                        aria-hidden="true"
                        className="h-1.5 w-1.5 rounded-full"
                        style={label.color ? { backgroundColor: `#${label.color}` } : { backgroundColor: 'var(--muted-foreground)' }}
                      />
                      {label.name}
                    </span>
                  ))}
                  {detail && detail.issue.assignees.length > 0 && (
                    <span>{t('modal.assignees', { assignees: detail.issue.assignees.map((login) => `@${login}`).join(', ') })}</span>
                  )}
                </div>
              </div>
              {issue.url && (
                <a
                  href={issue.url}
                  target="_blank"
                  rel="noreferrer"
                  className={cn(buttonVariants({ variant: 'outline', size: 'sm' }), 'shrink-0')}
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  {t('modal.viewOnGithub')}
                </a>
              )}
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
              {isLoading && (
                <div className="flex items-center gap-2 py-8 text-sm text-muted-foreground">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  {t('modal.loading')}
                </div>
              )}
              {!isLoading && error && (
                <p className="py-8 text-sm text-destructive">
                  {error.status === 404 ? t('modal.notFound') : t('errors.generic')}
                </p>
              )}
              {!isLoading && !error && detail && (
                <div className="flex flex-col gap-4">
                  {detail.issue.body ? (
                    <div className="prose prose-sm dark:prose-invert max-w-none text-sm">
                      <ReactMarkdown remarkPlugins={[remarkGfm]}>{detail.issue.body}</ReactMarkdown>
                    </div>
                  ) : (
                    <p className="text-sm italic text-muted-foreground">{t('modal.noBody')}</p>
                  )}

                  <div>
                    <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      {t('modal.comments', { count: detail.comments.length })}
                    </h4>
                    {detail.comments.length === 0 ? (
                      <p className="text-sm text-muted-foreground">{t('modal.noComments')}</p>
                    ) : (
                      <ol className="flex flex-col gap-2">
                        {detail.comments.map((comment) => (
                          <li key={comment.id} className="rounded-md border border-border/60 bg-muted/30 p-2.5">
                            <div className="mb-1 flex items-center gap-2 text-xs text-muted-foreground">
                              <span className="font-medium text-foreground">@{comment.user}</span>
                              <time dateTime={comment.createdAt}>{comment.createdAt.slice(0, 10)}</time>
                            </div>
                            <div className="prose prose-sm dark:prose-invert max-w-none text-sm">
                              <ReactMarkdown remarkPlugins={[remarkGfm]}>{comment.body ?? ''}</ReactMarkdown>
                            </div>
                          </li>
                        ))}
                      </ol>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
