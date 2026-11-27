import { Router } from 'express';

import { AppError } from '@/shared/utils.js';

import type { createGithubIssuesService } from './github-issues.service.js';

type GithubIssuesRouterDependencies = {
    githubIssuesService: ReturnType<typeof createGithubIssuesService>;
    /** Spike seam: token comes from the environment; Phase 1 moves it to per-project settings. */
    getGithubToken(): string | undefined;
};

const asNonEmptyString = (value: unknown): string | undefined =>
    typeof value === 'string' && value.trim() !== '' ? value.trim() : undefined;

const asPositiveInt = (value: unknown): number | undefined => {
    const parsed = typeof value === 'string' ? Number(value) : typeof value === 'number' ? value : NaN;
    return Number.isInteger(parsed) && parsed > 0 ? parsed : undefined;
};

const GITHUB_ISSUES_STATES = new Set(['open', 'closed', 'all']);

/**
 * GITHUB ISSUES SPIKE ROUTES
 * ==========================
 *
 * Read-only kanban-feasibility probe:
 *   GET /api/github-issues?owner=&repo=&state=&page=&per_page=
 *   GET /api/github-issues/:owner/:repo/:number
 *
 * Token source (spike shape): the GITHUB_TOKEN environment variable.
 * Phase 1 replaces this with per-project settings storage.
 */
export function createGithubIssuesRouter(dependencies: GithubIssuesRouterDependencies) {
    const router = Router();

    router.get('/', async (req, res) => {
        try {
            const owner = asNonEmptyString(req.query.owner);
            const repo = asNonEmptyString(req.query.repo);
            if (!owner || !repo) {
                throw new AppError('Query parameters "owner" and "repo" are required', {
                    code: 'GITHUB_PARAMS_MISSING',
                    statusCode: 400,
                });
            }
            const stateParam = asNonEmptyString(req.query.state) ?? 'open';
            const state = GITHUB_ISSUES_STATES.has(stateParam) ? stateParam : 'open';

            const result = await dependencies.githubIssuesService.listIssues({
                owner,
                repo,
                state: state as 'open' | 'closed' | 'all',
                page: asPositiveInt(req.query.page) ?? 1,
                perPage: asPositiveInt(req.query.per_page) ?? 50,
                token: dependencies.getGithubToken(),
            });

            res.json({ success: true, ...result });
        } catch (error) {
            const statusCode = error instanceof AppError ? error.statusCode : 502;
            const code = error instanceof AppError ? error.code : 'GITHUB_API_ERROR';
            const message = error instanceof Error ? error.message : 'GitHub issues fetch failed';
            res.status(statusCode).json({ success: false, error: message, code });
        }
    });

    router.get('/:owner/:repo/:number', async (req, res) => {
        try {
            const owner = asNonEmptyString(req.params.owner);
            const repo = asNonEmptyString(req.params.repo);
            const number = asPositiveInt(req.params.number);
            if (!owner || !repo || number === undefined) {
                throw new AppError('Path parameters "owner", "repo" and a positive integer "number" are required', {
                    code: 'GITHUB_PARAMS_MISSING',
                    statusCode: 400,
                });
            }

            const result = await dependencies.githubIssuesService.getIssue({
                owner,
                repo,
                number,
                token: dependencies.getGithubToken(),
            });

            res.json({ success: true, ...result });
        } catch (error) {
            const statusCode = error instanceof AppError ? error.statusCode : 502;
            const code = error instanceof AppError ? error.code : 'GITHUB_API_ERROR';
            const message = error instanceof Error ? error.message : 'GitHub issue fetch failed';
            res.status(statusCode).json({ success: false, error: message, code });
        }
    });

    return router;
}
