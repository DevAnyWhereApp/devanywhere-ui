import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';

import { closeConnection, initializeDatabase, projectsDb, sessionsDb } from '@/modules/database/index.js';
import { deleteOrArchiveProject } from '@/modules/projects/services/project-delete.service.js';

async function withIsolatedDatabase(runTest: () => void | Promise<void>): Promise<void> {
  const previousDatabasePath = process.env.DATABASE_PATH;
  const tempDirectory = await mkdtemp(path.join(tmpdir(), 'project-delete-'));
  const databasePath = path.join(tempDirectory, 'auth.db');

  closeConnection();
  process.env.DATABASE_PATH = databasePath;
  await initializeDatabase();

  try {
    await runTest();
  } finally {
    closeConnection();
    if (previousDatabasePath === undefined) {
      delete process.env.DATABASE_PATH;
    } else {
      process.env.DATABASE_PATH = previousDatabasePath;
    }
    await rm(tempDirectory, { recursive: true, force: true });
  }
}

test('project force delete disposes sessions, tombstones transcripts, and removes all rows', async () => {
  await withIsolatedDatabase(async () => {
    const projectPath = '/workspace/doomed-project';
    const created = projectsDb.createProjectPath(projectPath);
    const project = created.project;
    assert.ok(project);

    sessionsDb.createSession(
      'doomed-claude-session',
      'claude',
      projectPath,
      'Doomed Claude Session',
      undefined,
      undefined,
      '/transcripts/doomed-claude.jsonl',
    );
    sessionsDb.createSession(
      'doomed-codex-session',
      'codex',
      projectPath,
      'Doomed Codex Session',
      undefined,
      undefined,
      '/transcripts/doomed-codex.jsonl',
    );

    await deleteOrArchiveProject(project.project_id, true);

    // Rows are gone — and so are the resurrect paths: every transcript the
    // deleted sessions pointed at is tombstoned for its own provider, so the
    // indexer cannot rebuild the deleted project's sessions one by one.
    assert.deepEqual(sessionsDb.getSessionsByProjectPathIncludingArchived(projectPath), []);
    assert.equal(projectsDb.getProjectPath(projectPath), null);
    assert.equal(sessionsDb.isDeletedSessionTombstoned('claude', '/transcripts/doomed-claude.jsonl'), true);
    assert.equal(sessionsDb.isDeletedSessionTombstoned('codex', '/transcripts/doomed-codex.jsonl'), true);
    // Provider-scoped tombstones do not leak across providers.
    assert.equal(sessionsDb.isDeletedSessionTombstoned('codex', '/transcripts/doomed-claude.jsonl'), false);
  });
});
