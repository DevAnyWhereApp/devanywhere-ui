import { AppError } from '@/shared/utils.js';

type GithubIssuesServiceDependencies = {
    fetchImpl: typeof fetch;
    getGithubToken(): string | undefined;
};

export type GithubIssueLabelView = {
    name: string;
    /** GitHub label color as a 6-digit hex without the leading '#'; null when the API omits it. */
    color: string | null;
};

export type GithubIssueView = {
    number: number;
    title: string;
    state: string;
    labels: GithubIssueLabelView[];
    assignees: string[];
    comments: number;
    updatedAt: string;
    url: string;
    body: string | null;
};

export type GithubIssuesPage = {
    issues: GithubIssueView[];
    rateLimit: { limit: number | null; remaining: number | null; resetAt: string | null };
    pagination: { page: number; perPage: number; hasMore: boolean };
};

/** One comment of an issue's timeline, as returned by getIssue. */
export type GithubIssueCommentView = {
    id: number;
    user: string;
    createdAt: string;
    body: string | null;
};

/** An issue plus its comment timeline, merged for the detail modal. */
export type GithubIssueDetail = {
    issue: GithubIssueView;
    comments: GithubIssueCommentView[];
    rateLimit: { limit: number | null; remaining: number | null; resetAt: string | null };
};

type GithubApiIssue = Record<string, unknown>;

const asNumber = (value: unknown): number | null => (typeof value === 'string' && value !== '' ? Number(value) : typeof value === 'number' ? value : null);

const asString = (value: unknown): string | null => (typeof value === 'string' ? value : null);

/**
 * GitHub Issues spike service: minimal read-only REST client for the
 * kanban-feasibility probe. Zero dependencies — Node's built-in fetch, with
 * the HTTP client injected so tests can stub the transport.
 *
 * Deliberately NOT an octokit dependency: this spike exists to measure the
 * real integration cost before Phase 1 commits to a client strategy.
 */
export function createGithubIssuesService(dependencies: GithubIssuesServiceDependencies) {
    const { fetchImpl, getGithubToken } = dependencies;

    async function fetchGithubApi(path: string, token?: string): Promise<{ status: number; body: unknown; headers: Headers }> {
        const headers: Record<string, string> = {
            Accept: 'application/vnd.github+json',
            'X-GitHub-Api-Version': '2022-11-28',
        };
        const tokenValue = token ?? getGithubToken();
        if (tokenValue) {
            headers.Authorization = `Bearer ${tokenValue}`;
        }
        const response = await fetchImpl(`https://api.github.com${path}`, { headers });
        const body = (await response.json().catch(() => null)) as unknown;
        return { status: response.status, body, headers: response.headers };
    }

    const rateLimitFrom = (headers: Headers) => ({
        limit: asNumber(headers.get('x-ratelimit-limit')),
        remaining: asNumber(headers.get('x-ratelimit-remaining')),
        resetAt: asString(headers.get('x-ratelimit-reset'))
            ? new Date(Number(headers.get('x-ratelimit-reset')) * 1000).toISOString()
            : null,
    });

    /**
     * Shared error mapping for every endpoint: 401/403/404 carry their own
     * stable codes, anything else becomes a generic upstream error.
     */
    const assertGithubStatus = (
        status: number,
        headers: Headers,
        notFoundMessage: string,
        notFoundCode: string,
    ): void => {
        if (status === 401) {
            throw new AppError('GitHub authentication failed — GITHUB_TOKEN was rejected', {
                code: 'GITHUB_BAD_CREDENTIALS',
                statusCode: 401,
            });
        }
        if (status === 403) {
            throw new AppError('GitHub rate limit exceeded', {
                code: 'GITHUB_RATE_LIMITED',
                statusCode: 429,
                details: { resetAt: asString(headers.get('x-ratelimit-reset')) },
            });
        }
        if (status === 404) {
            throw new AppError(notFoundMessage, {
                code: notFoundCode,
                statusCode: 404,
            });
        }
        if (status !== 200) {
            throw new AppError(`GitHub API error (HTTP ${status})`, {
                code: 'GITHUB_API_ERROR',
                statusCode: 502,
            });
        }
    };

    const mapIssue = (issue: GithubApiIssue): GithubIssueView => {
        const labels = Array.isArray(issue.labels)
            ? issue.labels.map((label) => {
                  if (typeof label === 'string') {
                      return { name: label, color: null };
                  }
                  const labelObject = label as GithubApiIssue;
                  return {
                      name: asString(labelObject.name) ?? '',
                      color: asString(labelObject.color),
                  };
              })
            : [];
        const assignees = Array.isArray(issue.assignees)
            ? issue.assignees.map((assignee) => asString((assignee as GithubApiIssue).login) ?? '')
            : [];
        return {
            number: typeof issue.number === 'number' ? issue.number : 0,
            title: typeof issue.title === 'string' ? issue.title : '',
            state: typeof issue.state === 'string' ? issue.state : 'unknown',
            labels,
            assignees,
            comments: typeof issue.comments === 'number' ? issue.comments : 0,
            updatedAt: asString(issue.updated_at) ?? '',
            url: asString(issue.html_url) ?? '',
            body: asString(issue.body),
        };
    };

    return {
        /**
         * Lists repository issues (pull requests excluded — the issues endpoint
         * also returns PRs, and a kanban of PRs is not this feature).
         */
        async listIssues(options: {
            owner: string;
            repo: string;
            state?: 'open' | 'closed' | 'all';
            page?: number;
            perPage?: number;
            /** Overrides the environment token (spike/testing seam). */
            token?: string;
        }): Promise<GithubIssuesPage> {
            const state = options.state ?? 'open';
            const page = Math.max(1, options.page ?? 1);
            const perPage = Math.min(100, Math.max(1, options.perPage ?? 50));
            const query = new URLSearchParams({
                state,
                page: String(page),
                per_page: String(perPage),
            });

            const { status, body, headers } = await fetchGithubApi(
                `/repos/${options.owner}/${options.repo}/issues?${query.toString()}`,
                options.token,
            );

            assertGithubStatus(
                status,
                headers,
                `Repository ${options.owner}/${options.repo} not found`,
                'GITHUB_REPO_NOT_FOUND',
            );
            if (!Array.isArray(body)) {
                throw new AppError('Unexpected GitHub API response shape', {
                    code: 'GITHUB_API_ERROR',
                    statusCode: 502,
                });
            }

            const issues = (body as GithubApiIssue[])
                .filter((issue) => !('pull_request' in issue))
                .map(mapIssue);

            const linkHeader = asString(headers.get('link')) ?? '';
            return {
                issues,
                rateLimit: rateLimitFrom(headers),
                pagination: { page, perPage, hasMore: linkHeader.includes('rel="next"') },
            };
        },

        /**
         * Fetches one issue together with its comment timeline for the detail
         * modal: two GETs against the issues endpoint (detail + comments)
         * merged into one response.
         */
        async getIssue(options: {
            owner: string;
            repo: string;
            number: number;
            /** Overrides the environment token (testing seam). */
            token?: string;
        }): Promise<GithubIssueDetail> {
            const base = `/repos/${options.owner}/${options.repo}/issues/${options.number}`;
            const detail = await fetchGithubApi(base, options.token);
            assertGithubStatus(
                detail.status,
                detail.headers,
                `Issue ${options.owner}/${options.repo}#${options.number} not found`,
                'GITHUB_ISSUE_NOT_FOUND',
            );

            const comments = await fetchGithubApi(`${base}/comments`, options.token);
            assertGithubStatus(
                comments.status,
                comments.headers,
                `Comments of ${options.owner}/${options.repo}#${options.number} not found`,
                'GITHUB_ISSUE_NOT_FOUND',
            );

            const commentList = Array.isArray(comments.body) ? (comments.body as GithubApiIssue[]) : [];
            if (typeof detail.body !== 'object' || detail.body === null || Array.isArray(detail.body)) {
                throw new AppError('Unexpected GitHub API response shape', {
                    code: 'GITHUB_API_ERROR',
                    statusCode: 502,
                });
            }

            return {
                issue: mapIssue(detail.body as GithubApiIssue),
                comments: commentList.map((comment) => ({
                    id: typeof comment.id === 'number' ? comment.id : 0,
                    user: asString((comment.user as GithubApiIssue | undefined)?.login) ?? '',
                    createdAt: asString(comment.created_at) ?? '',
                    body: asString(comment.body),
                })),
                rateLimit: rateLimitFrom(detail.headers),
            };
        },
    };
}
