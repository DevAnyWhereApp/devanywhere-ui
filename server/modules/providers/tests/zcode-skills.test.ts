import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

import { ZcodeProviderSkills } from '@/modules/providers/list/zcode/zcode-skills.provider.js';

const patchHomeDir = (nextHomeDir: string) => {
  const original = os.homedir;
  (os as any).homedir = () => nextHomeDir;
  return () => {
    (os as any).homedir = original;
  };
};

const writeSkill = async (
  skillsRoot: string,
  directoryName: string,
  name: string,
  description: string,
): Promise<string> => {
  const skillDir = path.join(skillsRoot, directoryName);
  await fs.mkdir(skillDir, { recursive: true });
  const skillPath = path.join(skillDir, 'SKILL.md');
  await fs.writeFile(skillPath, `---\nname: ${name}\ndescription: ${description}\n---\n\n`, 'utf8');
  return skillPath;
};

test('Zcode skills enumerates user and project SKILL.md files with / commands', { concurrency: false }, async () => {
  const tempRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'zcode-skills-'));
  const workspacePath = path.join(tempRoot, 'workspace');
  await fs.mkdir(workspacePath, { recursive: true });

  const restoreHomeDir = patchHomeDir(tempRoot);
  try {
    const userSkillPath = await writeSkill(
      path.join(tempRoot, '.zcode', 'skills'),
      'user-skill-dir',
      'zcode-user-skill',
      'Zcode user skill',
    );
    const projectSkillPath = await writeSkill(
      path.join(workspacePath, '.zcode', 'skills'),
      'project-skill-dir',
      'zcode-project-skill',
      'Zcode project skill',
    );

    const skills = await new ZcodeProviderSkills().listSkills({ workspacePath });

    const userSkill = skills.find((skill) => skill.name === 'zcode-user-skill');
    assert.ok(userSkill);
    assert.equal(userSkill.provider, 'zcode');
    assert.equal(userSkill.scope, 'user');
    assert.equal(userSkill.command, '/zcode-user-skill');
    assert.equal(userSkill.description, 'Zcode user skill');
    assert.equal(userSkill.sourcePath, userSkillPath);

    const projectSkill = skills.find((skill) => skill.name === 'zcode-project-skill');
    assert.ok(projectSkill);
    assert.equal(projectSkill.scope, 'project');
    assert.equal(projectSkill.command, '/zcode-project-skill');
    assert.equal(projectSkill.sourcePath, projectSkillPath);
  } finally {
    restoreHomeDir();
    await fs.rm(tempRoot, { recursive: true, force: true });
  }
});

test('Zcode skills installs and removes managed skills in the user source', { concurrency: false }, async () => {
  const tempRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'zcode-skills-mgmt-'));
  const workspacePath = path.join(tempRoot, 'workspace');
  await fs.mkdir(workspacePath, { recursive: true });

  const restoreHomeDir = patchHomeDir(tempRoot);
  try {
    const skills = new ZcodeProviderSkills();

    const created = await skills.addSkills({
      entries: [
        {
          content: '---\nname: managed-skill\ndescription: Managed by DevAnyWhere\n---\n\nBody.\n',
        },
      ],
    });
    assert.equal(created.length, 1);
    assert.equal(created[0].command, '/managed-skill');
    assert.equal(created[0].scope, 'user');

    const managedPath = path.join(tempRoot, '.zcode', 'skills', 'managed-skill', 'SKILL.md');
    await fs.access(managedPath);

    const removal = await skills.removeSkill({ directoryName: 'managed-skill' });
    assert.equal(removal.removed, true);
    await assert.rejects(fs.access(managedPath));
  } finally {
    restoreHomeDir();
    await fs.rm(tempRoot, { recursive: true, force: true });
  }
});
