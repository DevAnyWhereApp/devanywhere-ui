#!/usr/bin/env node
// scripts/detached-gate.mjs —— 长门禁脱离会话起跑（R-2【12-12 预裁】）。
//
// 用法：
//   node scripts/detached-gate.mjs --label <名> [--log-dir <目录>] -- <命令串（交 bash -c 原样执行）>
//
// 行为：把命令串放进 detached 子进程（新进程组 + 新会话——父 shell 退出、会话重置、进程组
// 击杀都不波及它），stdout/stderr 追加进 <log-dir>/<label>.log；结束时把退出码写进
// <label>.exit 标记文件，并在日志尾行打印 DETACHED_EXIT=<code>。启动器立即返回。
//
// R-2 的操作纪律：
//   1. 起跑前照旧 npm run gate:precheck（被拒绝就等，不绕）。
//   2. 起跑后实测一次「父进程已退出、门禁仍在跑」：ps -p <启动器打印的 pid> 应存在，
//      且启动器 shell 已不在。
//   3. 结束判据 = <label>.exit 出现 + 日志尾行 DETACHED_EXIT=<code>；0 才算过。
//   4. 运行期间冻结根 checkout。
//   5. 命令内部仍走既有包装器（npm run parity 等已内置 guarded-test 与 precheck），
//      本脚本只负责「会话死了门禁不死」这一件事。
//
// 例（控制者，全量 parity 九片）：
//   export PATH="$HOME/.nvm/versions/node/v22.22.0/bin:$PATH"
//   node scripts/detached-gate.mjs --label r1b-fullparity -- bash scripts/parity-shards.sh all
import { spawn } from 'node:child_process';
import { mkdirSync, openSync, writeFileSync, existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const argv = process.argv.slice(2);
const sep = argv.indexOf('--');
const argOf = (name) => {
  const i = argv.indexOf(name);
  return i >= 0 ? argv[i + 1] : undefined;
};

if (sep < 0 || sep + 1 >= argv.length) {
  console.error('用法: node scripts/detached-gate.mjs --label <名> [--log-dir <目录>] -- <命令串>');
  process.exit(2);
}
const label = argOf('--label');
if (!label || /[\s/]/.test(label)) {
  console.error('--label 必填，且不得含空白或 /');
  process.exit(2);
}
const cmdStr = argv.slice(sep + 1).join(' ');

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const logDir = path.resolve(argOf('--log-dir') || path.join(repoRoot, '.superpowers/sdd/X1-412-REFACTOR-PLAN'));
const logFile = path.join(logDir, `${label}.log`);
const exitFile = path.join(logDir, `${label}.exit`);
const metaFile = path.join(logDir, `${label}.meta.json`);
mkdirSync(logDir, { recursive: true });

// 防重复起跑：同名 label 上一次的进程还活着且没有结束标记时拒绝
if (existsSync(metaFile) && !existsSync(exitFile)) {
  try {
    const prev = JSON.parse(readFileSync(metaFile, 'utf8'));
    try {
      process.kill(prev.pid, 0);
      console.error(`detached-gate: 同名 label '${label}' 的上一次运行仍在跑（pid=${prev.pid}，无结束标记）——先核实或删除 ${metaFile}，不重复起跑。`);
      process.exit(1);
    } catch { /* pid 已死：陈旧 meta，允许覆盖 */ }
  } catch { /* meta 损坏：覆盖 */ }
}

// 结束标记由 detached 子进程自己写：trap EXIT 保证命令串里哪怕内嵌 exit / 非零退出也会
// 留下 <label>.exit 与日志尾行。label / exitFile / 命令串经环境变量传入，避免引号注入。
const childScript = [
  '__dg_finish() { c=$?; printf \'%s\' "$c" > "$__DG_EXIT"; echo "=== detached-gate $__DG_LABEL end $(date \'+%F %T\') DETACHED_EXIT=$c ==="; }',
  'trap __dg_finish EXIT',
  'echo "=== detached-gate $__DG_LABEL start $(date \'+%F %T\') pid=$$ ==="',
  'echo "=== cmd: $__DG_CMD ==="',
  'eval "$__DG_CMD"',
  'exit $?',
].join('\n');

const fd = openSync(logFile, 'a');
const child = spawn('/bin/bash', ['-c', childScript], {
  detached: true,
  stdio: ['ignore', fd, fd],
  cwd: repoRoot,
  env: { ...process.env, __DG_EXIT: exitFile, __DG_LABEL: label, __DG_CMD: cmdStr },
});
child.unref();

writeFileSync(metaFile, `${JSON.stringify({
  label,
  pid: child.pid,
  cmd: cmdStr,
  log: logFile,
  exitFile,
  startedAt: new Date().toISOString(),
}, null, 2)}\n`);

console.log(`detached-gate: label=${label} pid=${child.pid}`);
console.log(`  日志=${logFile}`);
console.log(`  R-2 实测：本启动器退出后，ps -p ${child.pid} 应仍在跑（父已退、门禁在跑）`);
console.log(`  结束判据：${exitFile} 出现 + 日志尾行 DETACHED_EXIT=<code>（0 才算过）`);
