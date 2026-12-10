/// <reference types="node" />
// tests/reachability/support/ledger.ts —— reachability 自建对象的「出生账本」（测试辅助，不是产品代码）。
//
// 为什么记账而不是靠名字扫：清理原来靠 spec 模块里的数组（chat.spec 的 createdSessionIds）。那个数组
// 随 worker 走——用例一败，Playwright 换新 worker 跑后面的用例，模块重新加载、数组清零，前一个
// worker 建的会话就再没人删了（2026-12-10 取证：一次失败的全量跑出 4 行残留，正好是失败点之前的
// C01/C06/C08 与换 worker 之后的 C14）。而事后按标题扫也不可靠——被重新收录的行标题换成模型生成
// 的 ai-title，「reach-perm-…」会变成「回复语言选择」。
// 所以：每建一个会话/项目就立刻追加一行到实例 HOME 下的账本（跨 worker、跨次运行都在），供应商
// 会话 id 一到手就补记；收尾与套件起跑时的卫生都按账本对账，抹干净才销账。
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export type LedgerEntry = {
  /** `session` = 会话（id 为 app 会话 id）；`project` = 夹具项目（id 为 projectId）。 */
  kind: 'session' | 'project';
  id: string;
  /** 创建时写入的标签（会话的 initialMessage / 项目的 customName）——只用于日志。 */
  title: string;
  /** 建它的 spec 文件名（收尾按它对账）。 */
  spec: string;
  /** 供应商会话 id（转录文件名）；会话跑起来之后才拿得到，同一 id 可能补记多行，读时合并。 */
  providerIds?: string[];
};

const LEDGER_FILE = 'reachability-ledger.jsonl';

/** 账本落在隔离实例的 HOME 里（同一实例可能被不同工作树的跑者使用，账本必须跟实例走）。 */
export const ledgerPath = (): string =>
  path.join(process.env.DEVANYWHERE_HOME ?? path.join(os.homedir(), '.devanywhere'), LEDGER_FILE);

export function readLedger(): LedgerEntry[] {
  let text = '';
  try {
    text = fs.readFileSync(ledgerPath(), 'utf8');
  } catch {
    return []; // 没有账本 = 没有未销账的对象
  }
  const merged = new Map<string, LedgerEntry>();
  for (const line of text.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    try {
      const parsed = JSON.parse(trimmed) as LedgerEntry;
      if ((parsed.kind !== 'session' && parsed.kind !== 'project') || typeof parsed.id !== 'string') continue;
      const key = `${parsed.kind}:${parsed.id}`;
      const seen = merged.get(key);
      if (seen) {
        seen.providerIds = [...new Set([...(seen.providerIds ?? []), ...(parsed.providerIds ?? [])])];
      } else {
        merged.set(key, { ...parsed, providerIds: [...(parsed.providerIds ?? [])] });
      }
    } catch {
      // 半行（写到一半被硬杀）跳过：对应的对象由套件起跑时的按名兜底覆盖
    }
  }
  return [...merged.values()];
}

const append = (entry: LedgerEntry): void => {
  fs.appendFileSync(ledgerPath(), `${JSON.stringify(entry)}\n`);
};

export function recordSession(id: string, title: string, spec: string): void {
  append({ kind: 'session', id, title, spec });
}

export function recordProject(id: string, title: string, spec: string): void {
  append({ kind: 'project', id, title, spec });
}

/** 会话跑起来之后补记供应商会话 id——被重新收录的行会改用它当 id，回查靠它。 */
export function recordProviderIds(sessionId: string, providerIds: string[]): void {
  if (providerIds.length > 0) append({ kind: 'session', id: sessionId, title: '', spec: '', providerIds });
}

/** 销账：这些 id 已确认抹干净，从账本里拿掉。 */
export function forgetLedger(ids: string[]): void {
  const gone = new Set(ids);
  const rest = readLedger().filter((e) => !gone.has(e.id));
  const tmp = `${ledgerPath()}.tmp`;
  fs.writeFileSync(tmp, rest.map((e) => `${JSON.stringify(e)}\n`).join(''));
  fs.renameSync(tmp, ledgerPath());
}
