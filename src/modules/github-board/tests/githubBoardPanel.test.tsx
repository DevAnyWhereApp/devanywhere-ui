import assert from 'node:assert/strict';

import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, afterEach, test, vi } from 'vitest';

import GithubBoardPanel from '@/modules/github-board/GithubBoardPanel';
import type { GithubIssueView, GithubIssuesPage } from '@/shared/types';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

type ListCall = { owner: string; repo: string; state: string; page?: number; perPage?: number };

// Shared through vi.hoisted so both the module mock and the tests throw the
// same class — the hook's `instanceof ApiRequestError` branch must keep the
// status and code the tests plant.
const { MockApiRequestError } = vi.hoisted(() => {
  class MockApiRequestError extends Error {
    readonly status: number;
    readonly code?: string;
    constructor(message: string, options: { status: number; code?: string }) {
      super(message);
      this.status = options.status;
      this.code = options.code;
    }
  }
  return { MockApiRequestError };
});

const listIssues = vi.fn(async (params: ListCall) => ({
  success: true as const,
  issues: [] as GithubIssueView[],
  rateLimit: { limit: 5000, remaining: 4999, resetAt: null },
  pagination: { page: params.page ?? 1, perPage: params.perPage ?? 30, hasMore: false },
}));

const getIssue = vi.fn();

vi.mock('@/shared/api', () => ({
  ApiRequestError: MockApiRequestError,
  readApiJson: async (data: unknown) => data,
  api: {
    githubIssues: {
      list: (params: ListCall) => listIssues(params),
      issue: (owner: string, repo: string, number: number) => getIssue(owner, repo, number),
    },
  },
}));

const OPEN_ISSUE: GithubIssueView = {
  number: 7,
  title: 'kanban spike',
  state: 'open',
  labels: [{ name: 'P1', color: 'd73a4a' }, { name: 'docs', color: null }],
  assignees: ['octo'],
  comments: 2,
  updatedAt: '2026-11-09T00:00:00Z',
  url: 'https://github.com/octo/repo/issues/7',
  body: 'body of seven',
};

const CLOSED_ISSUE: GithubIssueView = {
  number: 3,
  title: 'old request',
  state: 'closed',
  labels: [],
  assignees: [],
  comments: 0,
  updatedAt: '2026-11-01T00:00:00Z',
  url: 'https://github.com/octo/repo/issues/3',
  body: null,
};

const PROJECT = { projectId: 'proj-1' } as never;

// The panel persists per-project config in localStorage; every test starts
// from a clean slate unless it seeds one first.
const seedConfig = (owner: string, repo: string) => {
  window.localStorage.setItem('githubBoard:config:proj-1', JSON.stringify({ owner, repo }));
};

const renderPanel = () => render(<GithubBoardPanel selectedProject={PROJECT} />);

const issueResponse = (issues: GithubIssueView[], hasMore = false) =>
  Promise.resolve({
    success: true as const,
    issues,
    rateLimit: { limit: 5000, remaining: 4999, resetAt: null },
    pagination: { page: 1, perPage: 30, hasMore },
  });

const columnOf = (heading: 'columns.open' | 'columns.closed') => {
  return screen.getByRole('region', { name: heading });
};

beforeEach(() => {
  window.localStorage.clear();
  listIssues.mockClear();
  getIssue.mockClear();
});

afterEach(() => {
  window.localStorage.clear();
});

test('a saved repo configuration loads both state columns and renders their cards', async () => {
  seedConfig('octo', 'repo');
  listIssues.mockImplementation(({ state }: ListCall) =>
    state === 'open' ? issueResponse([OPEN_ISSUE]) : issueResponse([CLOSED_ISSUE]),
  );

  renderPanel();

  await waitFor(() => assert.equal(listIssues.mock.calls.length, 2));
  const calledStates = listIssues.mock.calls.map((call) => (call[0] as ListCall).state).sort();
  assert.deepEqual(calledStates, ['closed', 'open']);

  await waitFor(() => assert.ok(screen.getByText('kanban spike')));
  assert.ok(within(columnOf('columns.open')).getByText('kanban spike'));
  assert.ok(within(columnOf('columns.closed')).getByText('old request'));
});

test('without a saved configuration the panel shows the guide card and never calls the API', () => {
  renderPanel();
  assert.ok(screen.getByText('empty.guideTitle'));
  assert.equal(listIssues.mock.calls.length, 0);
});

test('the search box filters loaded issues by title and body', async () => {
  seedConfig('octo', 'repo');
  listIssues.mockImplementation(({ state }: ListCall) =>
    state === 'open'
      ? issueResponse([OPEN_ISSUE, { ...OPEN_ISSUE, number: 9, title: 'unrelated thing', body: 'about pagination' }])
      : issueResponse([]),
  );

  renderPanel();
  await waitFor(() => assert.ok(screen.getByText('kanban spike')));

  fireEvent.change(screen.getByLabelText('toolbar.search'), { target: { value: 'pagination' } });
  await waitFor(() => assert.ok(screen.getByText('unrelated thing')));
  assert.equal(within(columnOf('columns.open')).queryByText('kanban spike'), null);

  fireEvent.change(screen.getByLabelText('toolbar.search'), { target: { value: 'kanban' } });
  await waitFor(() => assert.ok(within(columnOf('columns.open')).getByText('kanban spike')));
  assert.equal(within(columnOf('columns.open')).queryByText('unrelated thing'), null);
});

test('the sort direction control flips the order of the open column', async () => {
  seedConfig('octo', 'repo');
  const first = { ...OPEN_ISSUE, number: 1, title: 'older first', updatedAt: '2026-11-01T00:00:00Z' };
  const second = { ...OPEN_ISSUE, number: 2, title: 'newer second', updatedAt: '2026-11-09T00:00:00Z' };
  listIssues.mockImplementation(({ state }: ListCall) => (state === 'open' ? issueResponse([first, second]) : issueResponse([])));

  renderPanel();
  await waitFor(() => assert.ok(screen.getByText('older first')));

  const cards = within(columnOf('columns.open')).getAllByText(/older first|newer second/);
  assert.deepEqual(cards.map((card) => card.textContent), ['newer second', 'older first']);

  fireEvent.click(screen.getByLabelText('toolbar.directionAsc'));
  const reversed = within(columnOf('columns.open')).getAllByText(/older first|newer second/);
  assert.deepEqual(reversed.map((card) => card.textContent), ['older first', 'newer second']);
});

test('a repo with no issues shows the per-column empty card', async () => {
  seedConfig('octo', 'empty-repo');
  listIssues.mockImplementation(() => issueResponse([]));

  renderPanel();
  await waitFor(() => assert.ok(screen.getByText('empty.noOpen')));
  assert.ok(screen.getByText('empty.noClosed'));
});

test('a rate-limited or unauthorized response surfaces the token banner', async () => {
  seedConfig('octo', 'repo');
  listIssues.mockImplementation(async () => {
    throw new MockApiRequestError('GitHub rate limit exceeded', { status: 429, code: 'GITHUB_RATE_LIMITED' });
  });

  renderPanel();
  await waitFor(() => assert.ok(screen.getByRole('alert')));
  assert.ok(screen.getByText('banner.tokenIssue'));
});

test('clicking a card opens the detail modal with the fetched body and comments', async () => {
  seedConfig('octo', 'repo');
  listIssues.mockImplementation(({ state }: ListCall) => (state === 'open' ? issueResponse([OPEN_ISSUE]) : issueResponse([])));
  getIssue.mockResolvedValue({
    success: true,
    issue: { ...OPEN_ISSUE, body: 'full body text' },
    comments: [{ id: 42, user: 'reviewer', createdAt: '2026-11-09T12:00:00Z', body: 'a comment' }],
    rateLimit: { limit: 5000, remaining: 4998, resetAt: null },
  });

  renderPanel();
  await waitFor(() => assert.ok(screen.getByText('kanban spike')));

  fireEvent.click(within(columnOf('columns.open')).getByText('kanban spike'));

  await waitFor(() => assert.ok(screen.getByText('full body text')));
  assert.ok(screen.getByText('a comment'));
  assert.ok(screen.getByText('modal.viewOnGithub'));
  assert.equal(getIssue.mock.calls.length, 1);
  assert.deepEqual(getIssue.mock.calls[0], ['octo', 'repo', 7]);
});

test('closing the detail modal unmounts its content', async () => {
  seedConfig('octo', 'repo');
  listIssues.mockImplementation(({ state }: ListCall) => (state === 'open' ? issueResponse([OPEN_ISSUE]) : issueResponse([])));
  getIssue.mockResolvedValue({
    success: true,
    issue: { ...OPEN_ISSUE, body: 'full body text' },
    comments: [],
    rateLimit: { limit: 5000, remaining: 4998, resetAt: null },
  });

  renderPanel();
  await waitFor(() => assert.ok(screen.getByText('kanban spike')));
  fireEvent.click(within(columnOf('columns.open')).getByText('kanban spike'));
  await waitFor(() => assert.ok(screen.getByText('full body text')));

  // The shared Dialog closes on Escape (it renders no close button of its own).
  fireEvent.keyDown(document, { key: 'Escape' });
  await waitFor(() => assert.equal(screen.queryByText('full body text'), null));
});
