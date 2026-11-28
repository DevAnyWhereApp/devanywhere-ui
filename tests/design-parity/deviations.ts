/// <reference types="node" />
// tests/design-parity/deviations.ts —— 偏差登记表的读取与校验：对账测试里的豁免，只认表里已批准的编号
import { readFileSync } from 'node:fs';

export type Deviation = { id: string; approved: boolean };

const REGISTER = new URL('../../design-proposals/m3x/X1-412-DEVIATIONS.md', import.meta.url);

/** 从登记表的 Markdown 表格里读出全部条目。批准一栏里带"待"字的，读成未批准。 */
export function loadDeviations(): Deviation[] {
  const rows = readFileSync(REGISTER, 'utf8').split('\n').filter((line) => /^\|\s*[A-Z]+-\d+\s*\|/.test(line));
  return rows.map((line) => {
    const cells = line.split('|').slice(1, -1).map((cell) => cell.trim());
    return { id: cells[0], approved: !/待/.test(cells[cells.length - 1]) };
  });
}

/** 豁免编号必须是表里一条已批准的偏差；否则直接抛错，让对账用例失败。 */
export function assertExemptible(id: string, deviations: ReadonlyArray<Deviation>): void {
  if (!deviations.some((deviation) => deviation.id === id && deviation.approved)) {
    const known = deviations.find((deviation) => deviation.id === id);
    const why = known ? '它还在"待用户决定"里，没有批准' : '登记表里没有这个编号';
    throw new Error(`对账豁免 ${id} 不成立：${why}（登记表：design-proposals/m3x/X1-412-DEVIATIONS.md）`);
  }
}
