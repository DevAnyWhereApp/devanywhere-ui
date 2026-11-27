// codex-shim.ts — devanywhere 托管的 codex shell shim（决策 7-A，Task 8）。
// Shell PTY 没有 chat 侧的 argv 通道，裸敲 `codex` 不会吃到 Task 5 的
// `--config` 注入；本模块在 state root 下生成 bin/codex（POSIX shell 脚本）
// 与 bin/codex.cmd（Windows），由 shell 服务在新 PTY 打开前重新生成并把
// shim 目录前置进 PTY env 的 PATH（仅当 shim 生成成功）。
// 纪律：
//  - shim 内嵌生成时刻解析到的真身绝对路径，且每次新 shell 前重新生成——
//    用户升级 codex 后永不被旧路径劫持（Review Focus #5）。裸命令名
//    （DVA_CODEX_PATH 配成非路径值）先经 resolveAgentCommand 解析成绝对
//    路径；解析不到就不生成——否则 PATH 前置的 shim 目录会让 `codex`
//    解析回 shim 自身，无限递归。
//  - 追加的 --config 组与 Task 5 codex-runtime.provider.js 登记簿分支完全
//    同构（model_provider + model_providers 表的 name/base_url/env_key/
//    wire_api），序列化逐字镜像 @openai/codex-sdk 的 flattenConfigOverrides
//    （点分键 + JSON 引号字符串值），保证 shim 与 chat 发给真身的 argv 一致。
//  - api_key 三不：shim 文件只写 env_key 名；key 明文只经 Task 7 注入的
//    PTY env（defaultEnvForFamily('openai')，与本模块 env_key 同源同键）。
//  - 无默认 openai 来源（或无 openai base_url、无可用 codex 真身）时返回
//    { shimDir: null } 并删除 bin/codex、bin/codex.cmd——PATH 不前置，回到
//    决策 6 的零动作现行行为。bin/ 可能是 CLI 安装器的启动器目录：清理只
//    删本模块拥有的两个文件名，目录本身仅在自己清空后非递归移除。
//  - 全部入口永不抛错：任何失败都降级为"无 shim"，绝不弄崩 shell 打开。
// 目录是运行期产物：不进仓库；测试经注入的临时 state root 隔离。
import fs from 'node:fs';
import path from 'node:path';

import type { ModelSourceFamily, ModelSourceRow } from '@/modules/database/index.js';
import { modelSourcesDb } from '@/modules/database/index.js';
import { ensureStateRoot } from '@/modules/state/index.js';
import { resolveAgentCommand } from '@/shared/login-shell-command.js';
import type { AgentCommandResolution } from '@/shared/login-shell-command.js';
import { resolveCodexExecutable } from '@/shared/codex-cli-path.js';
import type { ProviderRuntimeAvailability } from '@/shared/types.js';
import { getConfigDir } from '@/shared/utils.js';

import { dvaSourceRegistryService } from './model-sources.service.js';

/** dvaEnsureCodexShim 的返回：shimDir 非 null 时 shell 服务把它前置进 PTY PATH。 */
export type DvaEnsureCodexShimResult = {
  /** 托管 shim 目录（state root 下的 bin/）；null = 无 shim，PATH 保持不动。 */
  shimDir: string | null;
};

/** 可注入依赖：生产全部走缺省实现，测试注入桩 + 临时 state root。 */
export type DvaEnsureCodexShimDeps = {
  /** state root（缺省 getConfigDir()：DEVANYWHERE_HOME 或 ~/.devanywhere）。 */
  stateRoot?: string;
  /** 登记簿行读取（缺省 modelSourcesDb.listModelSources）。 */
  listModelSources?: () => ModelSourceRow[];
  /** openai 族默认来源 env（缺省 dvaSourceRegistryService.defaultEnvForFamily）。 */
  defaultEnvForFamily?: (family: ModelSourceFamily) => Record<string, string>;
  /** codex 真身解析（缺省 resolveCodexExecutable）。 */
  resolveCodex?: () => ProviderRuntimeAvailability;
  /** 裸命令名解析（缺省 resolveAgentCommand）；仅 DVA_CODEX_PATH 配成非路径值时用。 */
  resolveCommand?: (command: string) => AgentCommandResolution;
};

// 与 @openai/codex-sdk dist 的 TOML_BARE_KEY/formatTomlKey 一致：
// [A-Za-z0-9_-]+ 的键不加引号，否则按 JSON 字符串引号。dva_src_<id> 的 id 是
// INTEGER，恒为裸键；保留分支是为与 SDK 序列化逐字对齐。
const TOML_BARE_KEY = /^[A-Za-z0-9_-]+$/;

function formatTomlKey(key: string): string {
  return TOML_BARE_KEY.test(key) ? key : JSON.stringify(key);
}

/** SDK toTomlValue 的字符串/数字/布尔子集；无法表示的值返回 null（放弃生成）。 */
function toTomlValue(value: unknown): string | null {
  if (typeof value === 'string') return JSON.stringify(value);
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : null;
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  return null;
}

/**
 * 逐字镜像 @openai/codex-sdk 的 flattenConfigOverrides：嵌套对象摊平成
 * `a.b.c=<toml>`，字符串经 JSON.stringify 成 TOML basic string。任何键/值
 * 无法表示时返回 false，调用方放弃生成（不落半个 shim）。
 */
function flattenInto(value: unknown, prefix: string, out: string[]): boolean {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const entries = Object.entries(value as Record<string, unknown>);
  if (entries.length === 0) {
    // SDK：非空前缀的空对象输出 `prefix={}`（内联空表）。
    if (prefix) out.push(`${prefix}={}`);
    return true;
  }
  for (const [key, child] of entries) {
    if (!key) return false;
    if (child === undefined) continue;
    const dotted = prefix ? `${prefix}.${key}` : key;
    if (typeof child === 'object' && child !== null && !Array.isArray(child)) {
      if (!flattenInto(child, dotted, out)) return false;
    } else {
      const rendered = toTomlValue(child);
      if (rendered === null) return false;
      out.push(`${dotted}=${rendered}`);
    }
  }
  return true;
}

/** Task 5 登记簿分支的 --config 对象：默认 openai 来源的 dva_src_<id> provider。 */
function buildShimConfig(row: ModelSourceRow, envKey: string): Record<string, unknown> {
  const providerId = `dva_src_${row.id}`;
  return {
    model_provider: providerId,
    model_providers: {
      [providerId]: {
        name: row.label,
        base_url: row.openai_base_url,
        env_key: envKey,
        // 与 Task 5 运行时同源同规则：wire_api 来自来源行（codex 0.166.0 在
        // config 加载时直接拒绝 'chat'——实测，e2e-leg-report §3.2），残留
        // 非 'responses' 值收敛回安全缺省 'chat'。
        wire_api: row.openai_wire_api === 'responses' ? 'responses' : 'chat',
      },
    },
  };
}

/** sh 单引号包裹一个 --config token；内部的 ' 换成 '\''（结束-转义-开始）。 */
function shQuoteToken(token: string): string {
  return `'${token.replace(/'/g, `'\\''`)}'`;
}

/** sh 双引号包裹真身路径；双引号上下文中仍有效的 " $ ` \ 全部转义。 */
function shQuotePath(target: string): string {
  return `"${target.replace(/(["\\`$])/g, '\\$1')}"`;
}

/**
 * cmd 层引号转义：token 作为一条双引号参数传给 cmd.exe，批处理层 % 双写，
 * 内嵌引号双写（""），而 JSON 转义产生的 \" 要先保留反斜杠再双写写引号
 * （\\""），CommandLineToArgvW 才会把 \" 两个字符合盘交给 codex。内容断言
 * 由本模块测试钉住；真实 Windows 执行验证归 Task 12。
 */
function cmdEscapeToken(token: string): string {
  let out = '';
  for (let i = 0; i < token.length; i += 1) {
    const ch = token[i];
    if (ch === '%') {
      out += '%%';
    } else if (ch === '\\' && token[i + 1] === '"') {
      out += '\\\\""';
      i += 1;
    } else if (ch === '"') {
      out += '""';
    } else {
      out += ch;
    }
  }
  return out;
}

/** 生成的文件只用 ASCII：.cmd 在旧代码页机器上跑，非 ASCII 注释会乱码。 */
function posixShimBody(realPath: string, tokens: string[]): string {
  const configArgv = tokens.map((token) => `--config ${shQuoteToken(token)}`).join(' ');
  return [
    '#!/bin/sh',
    '# DevAnyWhere-managed codex shim - regenerated before every new PTY shell; do not edit.',
    '# Appends the default openai-family model source --config set, then forwards to the real binary.',
    `exec ${shQuotePath(realPath)} ${configArgv} "$@"`,
    '',
  ].join('\n');
}

function cmdShimBody(realPath: string, tokens: string[]): string {
  const configArgv = tokens.map((token) => `--config "${cmdEscapeToken(token)}"`).join(' ');
  const renderedPath = realPath.replace(/%/g, '%%');
  return `@echo off\r\nrem DevAnyWhere-managed codex shim - regenerated before every new PTY shell; do not edit.\r\n"${renderedPath}" ${configArgv} %*\r\n`;
}

/** 内容一致则跳过写盘（幂等，mtime 稳定）；mode 用于 POSIX 可执行位。 */
function writeIfChanged(filePath: string, content: string, mode?: number): void {
  try {
    if (fs.existsSync(filePath) && fs.readFileSync(filePath, 'utf8') === content) return;
  } catch {
    // 读不出（权限/竞态删除）就按需要写入处理。
  }
  fs.writeFileSync(filePath, content, 'utf8');
  if (mode !== undefined) {
    try {
      fs.chmodSync(filePath, mode);
    } catch {
      // 可执行位尽力而为；直接 `sh codex` 调用的路径不依赖它。
    }
  }
}

/**
 * 清理本模块拥有的两个 shim 文件；bin/ 目录只在清空后非递归移除——
 * 安装器 launcher 等其他文件在场时 rmdir 失败即保持原样。
 */
function removeShimFiles(binDir: string): void {
  try {
    fs.rmSync(path.join(binDir, 'codex'), { force: true });
    fs.rmSync(path.join(binDir, 'codex.cmd'), { force: true });
    fs.rmdirSync(binDir);
  } catch {
    // 文件不存在、或目录非空（别人的文件在场）——都不是错误。
  }
}

/**
 * 生成（或复用）codex shell shim；返回 shimDir 供 shell 服务前置 PATH。
 * Consumed by the WebSocket shell service (server/modules/websocket) before
 * every new PTY shell opens. 每次调用都按当前登记簿与真身解析重新生成，
 * 所以用户升级 codex / 换默认来源后下一个 shell 即生效。
 */
export function dvaEnsureCodexShim(dependencies: DvaEnsureCodexShimDeps = {}): DvaEnsureCodexShimResult {
  let stateRoot: string | undefined;
  try {
    stateRoot = dependencies.stateRoot ?? getConfigDir();

    // 1) Task 7 的 openai 族默认 env 既是存在门槛、也是 env_key 的唯一事实源：
    //    env_key 必须与 PTY 真会注入的那个键同名（DVA_SRC_<id>_KEY）。
    const defaultEnvForFamily =
      dependencies.defaultEnvForFamily
      ?? ((family: ModelSourceFamily) => dvaSourceRegistryService.defaultEnvForFamily(family));
    const env = defaultEnvForFamily('openai') ?? {};
    const envKey = Object.keys(env).find((key) => /^DVA_SRC_\d+_KEY$/.test(key)) ?? null;

    // 2) 默认 openai 行提供 id/label/base_url；与 env 键交叉核对（键对不上 =
    //    会指向 PTY 永不设置的 env，宁可不生成）。base_url 缺失时 provider 表
    //    无从落笔（key 不应发往默认端点），同 Task 5 的 hit 规则。
    let row: ModelSourceRow | null = null;
    if (envKey) {
      const listModelSources = dependencies.listModelSources ?? (() => modelSourcesDb.listModelSources());
      const defaultRow = (listModelSources() ?? []).find((candidate) => candidate.is_default_openai === 1) ?? null;
      if (defaultRow && envKey === `DVA_SRC_${defaultRow.id}_KEY` && defaultRow.openai_base_url) {
        row = defaultRow;
      }
    }

    // 3) 真身解析：路径形态直接内嵌；裸命令名先解析成绝对路径，解析不到
    //    返回 null（PATH 前置后裸名会解析回 shim 自身，无限递归）。
    let realPath: string | null = null;
    if (row) {
      const resolveCodex = dependencies.resolveCodex ?? resolveCodexExecutable;
      const engine = resolveCodex();
      if (engine && engine.available === true && typeof engine.executablePath === 'string') {
        const candidate = engine.executablePath.trim();
        if (candidate.includes('/') || candidate.includes('\\')) {
          realPath = candidate;
        } else if (candidate) {
          const resolveCommand = dependencies.resolveCommand ?? resolveAgentCommand;
          realPath = resolveCommand(candidate)?.executablePath ?? null;
        }
      }
    }

    const binDir = path.join(stateRoot, 'bin');
    if (!row || !envKey || !realPath) {
      removeShimFiles(binDir);
      return { shimDir: null };
    }

    // 4) 序列化 Task 5 的 --config 对象（SDK flatten 同款）；不可表示就放弃。
    const tokens: string[] = [];
    if (!flattenInto(buildShimConfig(row, envKey), '', tokens)) {
      removeShimFiles(binDir);
      return { shimDir: null };
    }

    if (!fs.existsSync(stateRoot)) {
      ensureStateRoot({ root: stateRoot, writtenBy: 'devanywhere-ui' });
    }
    fs.mkdirSync(binDir, { recursive: true });
    writeIfChanged(path.join(binDir, 'codex'), posixShimBody(realPath, tokens), 0o755);
    writeIfChanged(path.join(binDir, 'codex.cmd'), cmdShimBody(realPath, tokens));
    return { shimDir: binDir };
  } catch {
    // shim 失败 = 无 shim（现行行为），绝不让 shell 打开失败。
    try {
      removeShimFiles(path.join(stateRoot ?? getConfigDir(), 'bin'));
    } catch {
      // 清理也失败就只能留给下次生成/清理周期。
    }
    return { shimDir: null };
  }
}
