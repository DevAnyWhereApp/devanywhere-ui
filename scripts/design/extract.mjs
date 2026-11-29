// scripts/design/extract.mjs
// 用法：node scripts/design/extract.mjs [--check] [--accept-ssot]
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const SSOT_REL = 'design-proposals/m3x/design-X1-refine-412.html';
// 补稿件（§5.2「或新增补稿件」通道）：CP2 批准后，它本身是这 17 个状态的产品样式事实源。
// 它的底是 SSOT 渲染后的 DOM 快照，不切片；只切 <style id="sup"> 段（按标记定位，行号漂移免疫）。
const SUP01_REL = 'design-proposals/m3x/design-X1-412-sup-01.html';
const OUT = join(ROOT, 'src/m3x/generated');
const PIN = join(ROOT, 'scripts/design/ssot-pin.json');
const sha256 = (s) => createHash('sha256').update(s).digest('hex');

const source = readFileSync(join(ROOT, SSOT_REL), 'utf8');
const L = source.split('\n');
const lines = (a, b) => L.slice(a - 1, b).join('\n') + '\n';

// [文件, 行区间, 选项]。数组顺序就是级联顺序，不可调换（§3.2）。
// CP3（2026-11-29）PROP-004/005 SSOT 修订：+1 行插在旧 L161（.const-label .const-name）、
// +1 行插在旧 L821（compact .node 的 min-width）。旧 L161 之后的区间 +1；旧 L821 之后的区间再 +1
// （s21 的区间尾跨两个插入点 +2、起点只跨一个 +1；sprite/demo 在两个插入点之后 +2）。
const SLICES = [
  ['s01-tokens-base.css', [[18, 71], [73, 97]]],
  ['s02-canvas-l2.css', [[121, 204]]],
  ['s03-orbit.css', [[205, 232]]],
  ['s04-preview-ring.css', [[233, 243]]],    // L244/L245 是 </style><style>，不能切进来
  ['s05-levels.css', [[246, 284]]],
  ['s06-chat.css', [[285, 464]]],
  ['s07-terminal.css', [[465, 498]]],
  ['s08-files.css', [[499, 528]]],
  ['s09-git.css', [[529, 572]]],
  ['s10-board.css', [[573, 597]]],
  ['s11-stats.css', [[598, 612]]],
  ['s12-compact-dock.css', [[613, 622]]],
  ['s13-bubbles.css', [[623, 642]]],
  ['s14-search.css', [[643, 656]]],
  ['s15-dialogs.css', [[657, 720]]],
  ['s16-login.css', [[721, 737]]],
  ['s17-snackbar.css', [[738, 742]]],
  ['s18-reduced-motion.css', [[756, 757]]],
  ['s19-narrow-media.css', [[759, 759]], 'productOnly'],
  ['s20-compact-v1.css', [[760, 775]]],
  ['s21-x1r412.css', [[778, 1003]]],       // <style id="x1r412"> 与 </style> 之间；把标签行切进去会让本层第一条规则的选择器被拼坏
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

// 补稿件切片：只取 <style id="sup"> 段（s22，级联在 s21 之后）。段内若出现稿架选择器属事故，直接失败。
const supSource = readFileSync(join(ROOT, SUP01_REL), 'utf8');
const supMatch = supSource.match(/<style id="sup">([\s\S]*?)<\/style>/);
if (!supMatch) { console.error('补稿件里找不到 <style id="sup"> 段：' + SUP01_REL); process.exit(1); }
const SUP_CSS = supMatch[1] + '\n';
const HARNESS_LEAK = [/^#toolbar\b/, /^#stage\b/, /^#notesPanel\b/, /^\.tb-/, /^#sizebar\b/, /^#canvas$/];
for (const m of SUP_CSS.matchAll(/(^|[\n}])\s*([^@{}\n][^{}]*?)\s*\{/g)) {
  const sel = m[2].split(',')[0].trim().split('\n')[0].trim();
  if (HARNESS_LEAK.some((re) => re.test(sel))) {
    console.error(`补稿件 sup 段混入了稿架选择器「${sel}」——稿架样式不得进产品切片。`);
    process.exit(1);
  }
}
files.set('s22-sup.css', SUP_CSS);

files.set('index.css', SLICES.map(([name]) => `@import "./${name}";`).join('\n') + '\n' + '@import "./s22-sup.css";\n');
// <symbol> 集合，原样（SSOT sprite）。补稿件的 <defs> 对 SSOT 有增量——sup-01 给自己的状态新画了
// 图标（任务 8 的 C24 空态引用了 i-archive，SSOT L1007-1078 里没有）。把 sup 的 defs 里 SSOT 没有
// 的 symbol 逐字追加进来（追加-only：SSOT 已有的不重复、不动），保证补稿状态引用的图标在产品
// sprite 里都存在。任务 8 裁定，报告「sprite 增量」一节。
files.set('sprite.inner.html', lines(1009, 1080));   // CP3 修订后 +2
{
  const supSymbols = supSource.match(/<symbol id="i-[\w-]+"[\s\S]*?<\/symbol>/g) ?? [];
  const ssotIds = new Set((files.get('sprite.inner.html').match(/<symbol id="i-[\w-]+"/g) ?? [])
    .map((s) => s.slice('<symbol id="'.length, -1)));
  const supAdded = supSymbols.filter((s) => {
    const id = s.match(/id="i-[\w-]+"/)[0].slice('id="'.length, -1);
    return !ssotIds.has(id);
  });
  if (supAdded.length > 0) {
    files.set('sprite.inner.html',
      files.get('sprite.inner.html').replace(/\n$/, '')
      + '\n<!-- 补稿件 design-X1-412-sup-01 的 defs 增量（SSOT sprite 之外），逐字原样 -->\n'
      + supAdded.join('\n') + '\n');
  }
}

// 演示数据：在沙箱里执行 SSOT 自己的数据字面量，产物不可能与 SSOT 不一致。
const sandbox = {};
vm.createContext(sandbox);
vm.runInContext(lines(1895, 1919) + '\n;globalThis.__demo = { ACC, PROV_IC, PROJECTS, TOOLS, TOOL_PANE };', sandbox);
files.set('demo-data.json', JSON.stringify(sandbox.__demo, null, 2) + '\n');

const manifest = {
  ssot: { path: SSOT_REL, sha256: sha256(source) },
  supplements: [{ path: SUP01_REL, sha256: sha256(supSource) }],
  slices: [
    ...SLICES.map(([name, ranges]) => ({ file: name, ranges, sha256: sha256(files.get(name)) })),
    { file: 's22-sup.css', source: SUP01_REL, sha256: sha256(SUP_CSS) },
  ],
};
files.set('manifest.json', JSON.stringify(manifest, null, 2) + '\n');

const args = new Set(process.argv.slice(2));
const pin = JSON.parse(readFileSync(PIN, 'utf8'));
const changed = [];
if (manifest.ssot.sha256 !== pin.sha256) changed.push(`SSOT ${manifest.ssot.sha256}`);
if (manifest.supplements[0].sha256 !== pin.sup01) changed.push(`补稿01 ${manifest.supplements[0].sha256}`);
if (changed.length > 0) {
  if (!args.has('--accept-ssot')) {
    console.error(`设计事实源的 sha256 已变（${changed.join('；')}）。先走 §5.2 修订协议，再用 --accept-ssot。`);
    process.exit(1);
  }
  writeFileSync(PIN, JSON.stringify({ sha256: manifest.ssot.sha256, sup01: manifest.supplements[0].sha256 }) + '\n');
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
