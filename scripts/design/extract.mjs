// scripts/design/extract.mjs
// 用法：node scripts/design/extract.mjs [--check] [--accept-ssot]
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const SSOT_REL = 'design-proposals/m3x/design-X1-refine-412.html';
const OUT = join(ROOT, 'src/m3x/generated');
const PIN = join(ROOT, 'scripts/design/ssot-pin.json');
const sha256 = (s) => createHash('sha256').update(s).digest('hex');

const source = readFileSync(join(ROOT, SSOT_REL), 'utf8');
const L = source.split('\n');
const lines = (a, b) => L.slice(a - 1, b).join('\n') + '\n';

// [文件, 行区间, 选项]。数组顺序就是级联顺序，不可调换（§3.2）。
const SLICES = [
  ['s01-tokens-base.css', [[18, 71], [73, 97]]],
  ['s02-canvas-l2.css', [[121, 203]]],
  ['s03-orbit.css', [[204, 231]]],
  ['s04-preview-ring.css', [[232, 242]]],    // L243/L244 是 </style><style>，不能切进来
  ['s05-levels.css', [[245, 283]]],
  ['s06-chat.css', [[284, 463]]],
  ['s07-terminal.css', [[464, 497]]],
  ['s08-files.css', [[498, 527]]],
  ['s09-git.css', [[528, 571]]],
  ['s10-board.css', [[572, 596]]],
  ['s11-stats.css', [[597, 611]]],
  ['s12-compact-dock.css', [[612, 621]]],
  ['s13-bubbles.css', [[622, 641]]],
  ['s14-search.css', [[642, 655]]],
  ['s15-dialogs.css', [[656, 719]]],
  ['s16-login.css', [[720, 736]]],
  ['s17-snackbar.css', [[737, 741]]],
  ['s18-reduced-motion.css', [[755, 756]]],
  ['s19-narrow-media.css', [[758, 758]], 'productOnly'],
  ['s20-compact-v1.css', [[759, 774]]],
  ['s21-x1r412.css', [[777, 998]]],        // <style id="x1r412"> 与 </style> 之间；把标签行切进去会让本层第一条规则的选择器被拼坏
];

// 稿架选择器（§1.4 的 H 表）。productOnly 切片里命中的规则被剔除。
const HARNESS = [/^#toolbar\b/, /^#stage\b/, /^#notesPanel\b/, /^\.tb-/, /^#sizebar\b/, /^#canvas$/];

const dropHarnessRules = (css) => css.replace(
  /(@media[^{]*\{)([\s\S]*)(\}\s*)$/,
  (_, head, body, tail) => head + [...body.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
    .filter((m) => !HARNESS.some((re) => re.test(m[1].trim())))
    .map((m) => m[1].trim() + '{' + m[2] + '}')
    .join('') + tail,
);

const files = new Map();
for (const [name, ranges, opt] of SLICES) {
  let css = ranges.map(([a, b]) => lines(a, b)).join('\n');
  if (opt === 'productOnly') css = dropHarnessRules(css);
  files.set(name, css);
}
files.set('index.css', SLICES.map(([name]) => `@import "./${name}";`).join('\n') + '\n');
files.set('sprite.inner.html', lines(1004, 1075));       // <symbol> 集合，原样

// 演示数据：在沙箱里执行 SSOT 自己的数据字面量，产物不可能与 SSOT 不一致。
const sandbox = {};
vm.createContext(sandbox);
vm.runInContext(lines(1890, 1914) + '\n;globalThis.__demo = { ACC, PROV_IC, PROJECTS, TOOLS, TOOL_PANE };', sandbox);
files.set('demo-data.json', JSON.stringify(sandbox.__demo, null, 2) + '\n');

const manifest = {
  ssot: { path: SSOT_REL, sha256: sha256(source) },
  slices: SLICES.map(([name, ranges]) => ({ file: name, ranges, sha256: sha256(files.get(name)) })),
};
files.set('manifest.json', JSON.stringify(manifest, null, 2) + '\n');

const args = new Set(process.argv.slice(2));
if (manifest.ssot.sha256 !== JSON.parse(readFileSync(PIN, 'utf8')).sha256) {
  if (!args.has('--accept-ssot')) {
    console.error(`SSOT 的 sha256 已变为 ${manifest.ssot.sha256}。先走 §5.2 修订协议，再用 --accept-ssot。`);
    process.exit(1);
  }
  writeFileSync(PIN, JSON.stringify({ sha256: manifest.ssot.sha256 }) + '\n');
}

let stale = false;
for (const [name, content] of files) {
  const path = join(OUT, name);
  if (args.has('--check')) {
    if (!existsSync(path) || readFileSync(path, 'utf8') !== content) { console.error('过期：' + name); stale = true; }
  } else {
    mkdirSync(OUT, { recursive: true });
    writeFileSync(path, content);
  }
}
process.exit(args.has('--check') && stale ? 1 : 0);
