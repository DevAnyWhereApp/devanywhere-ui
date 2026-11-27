import * as fsPromises from 'node:fs/promises';
import os from 'node:os';

import { createGithubIssuesRouter } from './github-issues.routes.js';
import { createGithubIssuesService } from './github-issues.service.js';

/** Spike seam: token comes from the environment; Phase 1 moves it to per-project settings. */
const githubIssuesService = createGithubIssuesService({
    fetchImpl: fetch,
    getGithubToken: () => process.env.GITHUB_TOKEN,
});

/** Used by the server entrypoint to mount the read-only GitHub Issues spike endpoint. */
export const githubIssuesRoutes = createGithubIssuesRouter({
    githubIssuesService,
    getGithubToken: () => process.env.GITHUB_TOKEN,
});

// Exported for spike tooling / tests that exercise the service directly.
export { githubIssuesService };
export const homeDirectory = () => os.homedir();
export const readFileText = (filePath: string) => fsPromises.readFile(filePath, 'utf8');
