import { MessageSquare, Tag } from 'lucide-react';

import { cn } from '@/shared/utils';
import type { GithubIssueView } from '@/shared/types';

type GithubIssueCardProps = {
  issue: GithubIssueView;
  onClick: (issue: GithubIssueView) => void;
};

/** Rendered by GithubBoardColumn as one issue of a kanban column: number, title, label dots, assignees, comment count. */
export default function GithubIssueCard({ issue, onClick }: GithubIssueCardProps) {
  return (
    <button
      type="button"
      onClick={() => onClick(issue)}
      className={cn(
        'w-full rounded-md border border-border/60 bg-card p-2.5 text-left shadow-sm transition-colors',
        'hover:border-primary/40 hover:bg-accent/40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary',
      )}
    >
      <div className="flex items-start gap-1.5">
        <span className="mt-px shrink-0 text-xs font-medium text-muted-foreground">#{issue.number}</span>
        <span className="line-clamp-2 flex-1 text-sm font-medium leading-snug text-foreground">{issue.title}</span>
      </div>

      {issue.labels.length > 0 && (
        <div className="mt-1.5 flex flex-wrap items-center gap-1">
          {issue.labels.slice(0, 4).map((label) => (
            <span
              key={label.name}
              className="inline-flex max-w-full items-center gap-1 rounded-full border border-border/60 bg-muted/60 px-1.5 py-px text-[10px] leading-4 text-muted-foreground"
            >
              <span
                aria-hidden="true"
                className="h-1.5 w-1.5 shrink-0 rounded-full"
                style={label.color ? { backgroundColor: `#${label.color}` } : { backgroundColor: 'var(--muted-foreground)' }}
              />
              <span className="truncate">{label.name}</span>
            </span>
          ))}
          {issue.labels.length > 4 && (
            <span className="inline-flex items-center gap-0.5 text-[10px] text-muted-foreground" aria-label={`${issue.labels.length} labels`}>
              <Tag className="h-3 w-3" />
              +{issue.labels.length - 4}
            </span>
          )}
        </div>
      )}

      <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
        <span className="truncate">
          {issue.assignees.length > 0 ? issue.assignees.map((login) => `@${login}`).join(', ') : '\u00A0'}
        </span>
        {issue.comments > 0 && (
          <span className="inline-flex shrink-0 items-center gap-1">
            <MessageSquare className="h-3 w-3" />
            {issue.comments}
          </span>
        )}
      </div>
    </button>
  );
}
