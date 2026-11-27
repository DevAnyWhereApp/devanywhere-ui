import assert from 'node:assert/strict';
import { once } from 'node:events';
import type { AddressInfo } from 'node:net';
import test from 'node:test';

import express from 'express';

import { AppError } from '@/shared/utils.js';

import { createGithubIssuesRouter } from '../github-issues.routes.js';

type RouterDependencies = Parameters<typeof createGithubIssuesRouter>[0];
// The service type behind the router's dependency injection seam.
type RouteService = RouterDependencies['githubIssuesService'];

type ListIssuesResult = Awaited<ReturnType<RouteService['listIssues']>>;
type GetIssueResult = Awaited<ReturnType<RouteService['getIssue']>>;

async function readJson<T>(response: Response): Promise<T> {
    return (await response.json()) as T;
}

function makeGetIssueResult(overrides: Partial<GetIssueResult> = {}): GetIssueResult {
    return {
        issue: {
            number: 7,
            title: 'kanban spike',
            state: 'open',
            labels: [{ name: 'P1', color: 'd73a4a' }],
            assignees: ['octo'],
            comments: 1,
            updatedAt: '2026-11-09T00:00:00Z',
            url: 'https://github.com/o/r/issues/7',
            body: 'body text',
        },
        comments: [{ id: 42, user: 'reviewer', createdAt: '2026-11-09T12:00:00Z', body: 'a comment body' }],
        rateLimit: { limit: 5000, remaining: 4998, resetAt: null },
        ...overrides,
    };
}

// Every test rides an express app on an ephemeral port so parallel suites and
// the dev server on 3001 are never disturbed. The stub service records its
// getIssue call args so tests can assert the path segments reached it verbatim.
async function withGithubIssuesServer(
    getIssue: RouteService['getIssue'],
    calls: unknown[][],
    run: (baseUrl: string) => Promise<void>,
): Promise<void> {
    const githubIssuesService = {
        listIssues: (async () => ({ issues: [], rateLimit: {}, pagination: {} }) as unknown as ListIssuesResult),
        getIssue: (async (...args: unknown[]) => {
            calls.push(args);
            return getIssue(...(args as Parameters<RouteService['getIssue']>));
        }) as RouteService['getIssue'],
    };
    const app = express();
    app.use(createGithubIssuesRouter({ githubIssuesService, getGithubToken: () => undefined } as unknown as RouterDependencies));
    const server = app.listen(0, '127.0.0.1');
    await once(server, 'listening');
    try {
        const address = server.address() as AddressInfo;
        await run(`http://127.0.0.1:${address.port}`);
    } finally {
        await new Promise<void>((resolve) => server.close(() => resolve()));
    }
}

test('GET /:owner/:repo/:number returns the merged issue detail envelope', async () => {
    const calls: unknown[][] = [];
    await withGithubIssuesServer((async () => makeGetIssueResult()) as RouteService['getIssue'], calls, async (baseUrl) => {
        const response = await fetch(`${baseUrl}/octo/repo/7`);
        assert.equal(response.status, 200);
        const body = await readJson<{ success: boolean } & GetIssueResult>(response);
        assert.equal(body.success, true);
        assert.equal(body.issue.number, 7);
        assert.deepEqual(body.comments.map((comment) => [comment.user, comment.body]), [['reviewer', 'a comment body']]);

        // The owner/repo/number path segments reach the service verbatim.
        assert.deepEqual(calls, [[{ owner: 'octo', repo: 'repo', number: 7, token: undefined }]]);
    });
});

test('GET /:owner/:repo/:number rejects a non-numeric issue number with 400', async () => {
    const calls: unknown[][] = [];
    await withGithubIssuesServer((async () => makeGetIssueResult()) as RouteService['getIssue'], calls, async (baseUrl) => {
        const response = await fetch(`${baseUrl}/octo/repo/not-a-number`);
        assert.equal(response.status, 400);
        const body = await readJson<{ success: boolean; code: string; error: string }>(response);
        assert.equal(body.success, false);
        assert.equal(body.code, 'GITHUB_PARAMS_MISSING');
        assert.deepEqual(calls, []);
    });
});

test('GET /:owner/:repo/:number forwards the service 404 envelope', async () => {
    const calls: unknown[][] = [];
    const failing = (async () => {
        throw new AppError('Issue o/r#99 not found', { code: 'GITHUB_ISSUE_NOT_FOUND', statusCode: 404 });
    }) as RouteService['getIssue'];
    await withGithubIssuesServer(failing, calls, async (baseUrl) => {
        const response = await fetch(`${baseUrl}/o/r/99`);
        assert.equal(response.status, 404);
        const body = await readJson<{ success: boolean; code: string; error: string }>(response);
        assert.equal(body.success, false);
        assert.equal(body.code, 'GITHUB_ISSUE_NOT_FOUND');
        assert.equal(body.error, 'Issue o/r#99 not found');
    });
});
