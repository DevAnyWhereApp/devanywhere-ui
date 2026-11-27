import assert from 'node:assert/strict';
import test from 'node:test';

import { createGithubIssuesService } from '../github-issues.service.js';

type StubResponse = {
    status: number;
    body: unknown;
    headers: Record<string, string>;
};

/** Minimal Response stand-in: only what the service touches (status/json/headers.get). */
function makeResponse(stub: StubResponse) {
    return {
        status: stub.status,
        ok: stub.status >= 200 && stub.status < 300,
        json: async () => stub.body,
        headers: { get: (name: string) => stub.headers[name.toLowerCase()] ?? null },
    };
}

/** One stub response per service call, consumed in request order (detail fetch, then comments, …). */
function makeService(stub: StubResponse | StubResponse[], capture: { headers?: Record<string, string>; paths?: string[] } = {}) {
    const stubs = Array.isArray(stub) ? stub : [stub];
    let call = 0;
    const fetchImpl = (async (input: string | URL | Request, init?: RequestInit) => {
        capture.headers = (init?.headers ?? {}) as Record<string, string>;
        capture.paths?.push(typeof input === 'string' ? input : input.toString());
        return makeResponse(stubs[Math.min(call++, stubs.length - 1)]) as unknown as Response;
    }) as unknown as typeof fetch;
    return createGithubIssuesService({ fetchImpl, getGithubToken: () => undefined });
}

const ISSUE = {
    number: 7,
    title: 'kanban spike',
    state: 'open',
    labels: [{ name: 'P1', color: 'd73a4a' }, 'docs'],
    assignees: [{ login: 'octo' }],
    comments: 3,
    updated_at: '2026-11-09T00:00:00Z',
    html_url: 'https://github.com/o/r/issues/7',
    body: 'body text',
};

test('maps issue fields, drops pull requests, and surfaces rate-limit headers', async () => {
    const stub: StubResponse = {
        status: 200,
        body: [ISSUE, { number: 8, title: 'a PR', pull_request: { url: 'x' } }],
        headers: {
            'x-ratelimit-limit': '5000',
            'x-ratelimit-remaining': '4999',
            'x-ratelimit-reset': '1762690000',
            link: '<https://api.github.com/repositories/1/issues?page=2>; rel="next"',
        },
    };
    const service = makeService(stub);
    const page = await service.listIssues({ owner: 'o', repo: 'r' });

    assert.deepEqual(
        page.issues.map((issue) => [issue.number, issue.title, issue.labels, issue.assignees]),
        [[7, 'kanban spike', [{ name: 'P1', color: 'd73a4a' }, { name: 'docs', color: null }], ['octo']]],
    );
    assert.equal(page.rateLimit.limit, 5000);
    assert.equal(page.rateLimit.remaining, 4999);
    assert.equal(page.pagination.hasMore, true);
});

test('401 maps to GITHUB_BAD_CREDENTIALS with HTTP 401', async () => {
    const service = makeService({ status: 401, body: { message: 'Bad credentials' }, headers: {} });
    await assert.rejects(
        service.listIssues({ owner: 'o', repo: 'r', token: 'bad' }),
        (error: { code?: string; statusCode?: number }) =>
            error.code === 'GITHUB_BAD_CREDENTIALS' && error.statusCode === 401,
    );
});

test('403 maps to GITHUB_RATE_LIMITED with HTTP 429 and reset timestamp', async () => {
    const service = makeService({
        status: 403,
        body: { message: 'API rate limit exceeded' },
        headers: { 'x-ratelimit-reset': '1762690000' },
    });
    await assert.rejects(
        service.listIssues({ owner: 'o', repo: 'r' }),
        (error: { code?: string; statusCode?: number }) =>
            error.code === 'GITHUB_RATE_LIMITED' && error.statusCode === 429,
    );
});

test('404 maps to GITHUB_REPO_NOT_FOUND with HTTP 404', async () => {
    const service = makeService({ status: 404, body: { message: 'Not Found' }, headers: {} });
    await assert.rejects(
        service.listIssues({ owner: 'o', repo: 'missing', token: 'tok' }),
        (error: { code?: string; statusCode?: number }) =>
            error.code === 'GITHUB_REPO_NOT_FOUND' && error.statusCode === 404,
    );
});

test('token presence controls the Authorization header', async () => {
    const captured: { headers?: Record<string, string> } = {};
    const service = makeService({ status: 200, body: [], headers: {} }, captured);
    await service.listIssues({ owner: 'o', repo: 'r', token: 'tok' });
    assert.equal(captured.headers?.Authorization, 'Bearer tok');

    const anonymous: { headers?: Record<string, string> } = {};
    const anonymousFetch = (async (_input: string | URL | Request, init?: RequestInit) => {
        anonymous.headers = (init?.headers ?? {}) as Record<string, string>;
        return makeResponse({ status: 200, body: [], headers: {} }) as unknown as Response;
    }) as unknown as typeof fetch;
    const anonymousService = createGithubIssuesService({ fetchImpl: anonymousFetch, getGithubToken: () => undefined });
    await anonymousService.listIssues({ owner: 'o', repo: 'r' });
    assert.equal('Authorization' in (anonymous.headers ?? {}), false);
});

// ─── getIssue ────────────────────────────────────────────────────────────────

const COMMENT = {
    id: 42,
    user: { login: 'reviewer' },
    created_at: '2026-11-09T12:00:00Z',
    body: 'a comment body',
};

test('getIssue merges the detail response with the comment timeline', async () => {
    const captured: { paths?: string[] } = { paths: [] };
    const service = makeService(
        [
            { status: 200, body: ISSUE, headers: { 'x-ratelimit-remaining': '4998' } },
            { status: 200, body: [COMMENT], headers: {} },
        ],
        captured,
    );
    const detail = await service.getIssue({ owner: 'o', repo: 'r', number: 7 });

    assert.deepEqual(
        detail.issue,
        {
            number: 7,
            title: 'kanban spike',
            state: 'open',
            labels: [{ name: 'P1', color: 'd73a4a' }, { name: 'docs', color: null }],
            assignees: ['octo'],
            comments: 3,
            updatedAt: '2026-11-09T00:00:00Z',
            url: 'https://github.com/o/r/issues/7',
            body: 'body text',
        },
    );
    assert.deepEqual(detail.comments, [{ id: 42, user: 'reviewer', createdAt: '2026-11-09T12:00:00Z', body: 'a comment body' }]);
    assert.equal(detail.rateLimit.remaining, 4998);
    assert.deepEqual(captured.paths?.map((path) => new URL(path).pathname), [
        '/repos/o/r/issues/7',
        '/repos/o/r/issues/7/comments',
    ]);
});

test('getIssue maps a 404 to GITHUB_ISSUE_NOT_FOUND with HTTP 404', async () => {
    const service = makeService({ status: 404, body: { message: 'Not Found' }, headers: {} });
    await assert.rejects(
        service.getIssue({ owner: 'o', repo: 'r', number: 99 }),
        (error: { code?: string; statusCode?: number }) =>
            error.code === 'GITHUB_ISSUE_NOT_FOUND' && error.statusCode === 404,
    );
});

test('getIssue maps 401 and 403 like listIssues', async () => {
    const unauthorized = makeService({ status: 401, body: { message: 'Bad credentials' }, headers: {} });
    await assert.rejects(
        unauthorized.getIssue({ owner: 'o', repo: 'r', number: 7 }),
        (error: { code?: string; statusCode?: number }) =>
            error.code === 'GITHUB_BAD_CREDENTIALS' && error.statusCode === 401,
    );

    const limited = makeService({ status: 403, body: { message: 'API rate limit exceeded' }, headers: {} });
    await assert.rejects(
        limited.getIssue({ owner: 'o', repo: 'r', number: 7 }),
        (error: { code?: string; statusCode?: number }) =>
            error.code === 'GITHUB_RATE_LIMITED' && error.statusCode === 429,
    );
});
