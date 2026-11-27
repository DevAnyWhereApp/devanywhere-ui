import assert from 'node:assert/strict';

import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, test, vi } from 'vitest';

import type { Project, ProjectSession } from '@/shared/types';

/**
 * W-B② 无损重载（2026-09-27 用户裁决「②为主、①为辅」）：工作区位置记忆。
 * 选中变化即落盘（session 优先于 project）；启动时 URL 无指引（无 /session/:id）
 * 按记忆回到上次现场；记忆消费即清、由选中副作用重写，失效记录自愈不复活。
 * 手机 PWA 的工作台 iframe 被强制重建后落在根路径，这条记忆链是用户
 * 「回到刚才的会话/项目」的唯一通道（chat 草稿已由 chatDrafts 持久化，
 *  恢复 project 即让 project:<id> 草稿重新可见）。
 */

const STORAGE_KEY = 'workspace-location';

const projectsResponse = vi.fn();

vi.mock('@/shared/api', () => ({
  api: {
    projects: () => projectsResponse(),
    sessionDetails: () => Promise.resolve({ ok: false }),
    projectSessions: () => Promise.resolve({ ok: false }),
  },
}));

const buildProject = (overrides: Partial<Project> = {}): Project => ({
  projectId: 'project-1',
  path: '/repo',
  fullPath: '/repo',
  displayName: 'Project One',
  isStarred: false,
  sessions: [],
  sessionMeta: { hasMore: false, total: 0 },
  ...overrides,
});

const buildSession = (overrides: Partial<ProjectSession> = {}): ProjectSession => ({
  id: 'session-1',
  summary: 'a session',
  ...overrides,
});

const respondWith = (projects: Project[]) => {
  projectsResponse.mockResolvedValue({
    ok: true,
    json: async () => projects,
  });
};

type ServerEventListener = (event: { kind: string }) => void;

const renderProjectsState = async (opts: { sessionId?: string; subscribe?: (listener: ServerEventListener) => () => void } = {}) => {
  const { useProjectsState } = await import(
    '@/modules/project-workspace/hooks/useProjectsState'
  );
  const navigate = vi.fn();
  const rendered = renderHook(() =>
    useProjectsState({
      sessionId: opts.sessionId,
      navigate,
      subscribe: opts.subscribe ?? ((_listener: ServerEventListener) => () => {}),
      isMobile: false,
      isSessionProcessing: () => false,
    }),
  );
  return { ...rendered, navigate };
};

const navigateCalls = (navigate: ReturnType<typeof vi.fn>): unknown[][] =>
  navigate.mock.calls as unknown[][];

const seedRecord = (value: unknown) => {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(value));
};

const readRecord = (): unknown => {
  const raw = localStorage.getItem(STORAGE_KEY);
  return raw ? JSON.parse(raw) : null;
};

beforeEach(() => {
  localStorage.clear();
  projectsResponse.mockReset();
});

afterEach(() => {
  vi.resetModules();
});

test('选中会话落盘 session 记忆；回到新会话落盘 project 记忆', async () => {
  respondWith([buildProject({ sessions: [buildSession()], sessionMeta: { hasMore: false, total: 1 } })]);
  const { result } = await renderProjectsState();
  await waitFor(() => {
    assert.ok(result.current.selectedProject, '单项目自动选中');
  });

  act(() => {
    result.current.handleSessionSelect(buildSession());
  });
  assert.deepEqual(readRecord(), { kind: 'session', sessionId: 'session-1' });

  act(() => {
    result.current.handleNewSession(result.current.projects[0]);
  });
  assert.deepEqual(readRecord(), { kind: 'project', projectId: 'project-1' });
});

test('启动无 URL 指引 + session 记忆 → navigate 回会话路由；记忆消费即清；单项目自动选中让位', async () => {
  respondWith([buildProject({ sessions: [buildSession()], sessionMeta: { hasMore: false, total: 1 } })]);
  seedRecord({ kind: 'session', sessionId: 'session-1' });
  const { result, navigate } = await renderProjectsState();
  await waitFor(() => {
    assert.equal(result.current.isLoadingProjects, false);
  });
  await waitFor(() => {
    assert.ok(
      navigateCalls(navigate).some((call) => call[0] === '/session/session-1'),
      '按记忆 navigate 回会话路由（交既有 URL→state 同步链解析）',
    );
  });
  assert.equal(readRecord(), null, '记忆消费即清');
  assert.equal(result.current.selectedProject, null, '恢复会话期间单项目自动选中不得抢跑');
});

test('启动无 URL 指引 + project 记忆 → 选中记忆中的项目（新聊天草稿随之可见），记忆由选中副作用重写', async () => {
  respondWith([buildProject(), buildProject({ projectId: 'project-2', displayName: 'Two' })]);
  seedRecord({ kind: 'project', projectId: 'project-2' });
  const { result } = await renderProjectsState();
  await waitFor(() => {
    assert.equal(result.current.selectedProject?.projectId, 'project-2');
  });
  assert.deepEqual(readRecord(), { kind: 'project', projectId: 'project-2' }, '选中副作用重写记忆');
});

test('无记忆 + 单项目 → 既有自动选中不变（新用户路径零回归）', async () => {
  respondWith([buildProject()]);
  const { result } = await renderProjectsState();
  await waitFor(() => {
    assert.equal(result.current.selectedProject?.projectId, 'project-1');
  });
});

test('project 记忆指向已不存在的项目 → 恢复落空，单项目自动选中照常兜底', async () => {
  respondWith([buildProject()]);
  seedRecord({ kind: 'project', projectId: 'project-gone' });
  const { result } = await renderProjectsState();
  await waitFor(() => {
    assert.equal(result.current.selectedProject?.projectId, 'project-1');
  });
});

test('URL 带 sessionId → 记忆让位（不触发恢复 navigate），URL 同步链选中后被写为新记忆', async () => {
  respondWith([
    buildProject({ sessions: [buildSession({ id: 'session-9' })], sessionMeta: { hasMore: false, total: 1 } }),
  ]);
  seedRecord({ kind: 'session', sessionId: 'session-1' });
  const { result, navigate } = await renderProjectsState({ sessionId: 'session-9' });
  await waitFor(() => {
    assert.equal(result.current.selectedSession?.id, 'session-9');
  });
  assert.ok(
    !navigateCalls(navigate).some((call) => call[0] === '/session/session-1'),
    '记忆不得与 URL 指引抢跑',
  );
  assert.deepEqual(readRecord(), { kind: 'session', sessionId: 'session-9' });
});

test('启动恢复时项目列表暂缺（隧道瞬断空列表）→ 列表后续填充仍恢复（一次性闩锁不得误杀）', async () => {
  // 真机实证形态（2026-10-30 final-e2e D 相）：工作台 iframe 在 p2p 翻转期被重载，
  // 恢复 effect 跑时项目列表还没就绪（/api/projects 经数据面拉取落空为空），
  // locationRestoreAttemptedRef 一次性闩锁把「暂缺」当「已尝试」——列表后补也永不恢复，
  // 用户被永久留在 Choose Your Project。
  // 双项目形态钉死「恢复」与「单项目自动选中兜底」的差异：兜底只在唯一项目时跑，
  // 双项目下唯一正道是恢复记忆指向的 project-2。
  projectsResponse.mockResolvedValueOnce({ ok: true, json: async () => [] });
  seedRecord({ kind: 'project', projectId: 'project-2' });
  let listener: ServerEventListener | null = null;
  const { result } = await renderProjectsState({
    subscribe: (l) => { listener = l; return () => {}; },
  });
  await waitFor(() => {
    assert.equal(result.current.isLoadingProjects, false);
  });
  assert.equal(result.current.selectedProject, null, '前置：列表空时恢复落空');
  // 隧道重连 → 项目列表补全（两个项目，自动选中兜底不参与）
  projectsResponse.mockResolvedValue({ ok: true, json: async () => [buildProject(), buildProject({ projectId: 'project-2', displayName: 'Two' })] });
  await act(async () => { listener?.({ kind: 'websocket_reconnected' }); });
  await waitFor(() => {
    assert.equal(
      result.current.selectedProject?.projectId,
      'project-2',
      '列表填充后必须恢复记忆中的 project-2（不是兜底、不是首项）',
    );
  });
  // 评审加固：恢复→选中→落盘重写全链钉死（消费即清后由选中副作用重写为同值记忆）
  assert.deepEqual(readRecord(), { kind: 'project', projectId: 'project-2' }, '恢复后记忆由选中副作用重写');
});
