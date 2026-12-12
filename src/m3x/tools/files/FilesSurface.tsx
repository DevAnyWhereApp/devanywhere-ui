// src/m3x/tools/files/FilesSurface.tsx —— Files 与编辑器表面（X1-412 第 6 期任务 3 + C19 编辑器
// 能力 8b-1）。DOM = SSOT design-X1-refine-412.html L1349-1393 的 React 化 + sup-01 C19 整合段
// （批准草案 design-X1-412-sup-01-draft-c19-c27 逐字：.fbar 工具行 / 搜索行 / 列头与行网格 /
// 右键菜单）。ID/class 名逐字符对照（DOM 契约 §4.2），组件零样式规则（样式全部来自生成的切片
// s08-files.css / s22-sup.css）。
//
// 行为 = SSOT L2720-2726 + L2283：[data-kg] 点击切换所在 .kgroup 的 .open（L2721）；[data-file]
// 点击迁移 .sel、更新 #edFile 文本与 title（L2723-2725）；compact 档（#canvas[data-size="compact"]）
// 打开文件时给 #canvas 设 data-files="editor"（L2726——expanded 档不设，编辑器不替换树）；点
// #edBack 摘掉属性回树（L2283）。data-files 由表面状态直写 #canvas（supState 同款手法），CSS 的
// 放出/收回规则在切片（#canvas[data-files="editor"] .ftree/.editor 两档同效，L516-517）。
//
// C19（8b-1）：视图模式三态 / 树搜索 / 右键菜单。属性通道 = #canvas[data-files-view]（sup-01
// C19 段的手法，与 data-files 同款——产品由本表面常写，CSS 放出 .fbar 工具行 / 搜索行 / 列头 /
// 行网格 / expanded 档编辑器停靠；data-sup 的门是对账通道，产品通道见 s22-sup.css 的「C19 ·
// 产品通道」块）；data-ft-filtered 随搜索在离写（过滤态列头随之隐藏）。规则五第 1 条：产品模式
// 接既有模块 hooks（叶子路径，禁模块桶文件）——useFileTreeViewMode（视图三键，localStorage
// 持久）、useFileTreeSearch（输入即搜）、useFileTreeOperations（copyPath / download 真动作）、
// useFileTreeUpload（上传真链路，单文件上限 10 MB 由 hook 校验）、useExpandedDirectories
// （全部收起）；rename / delete / 新建文件 / 新建文件夹的命名与确认 UI 草案未画（Q6「落在
// 交互测试不画新稿」口径；删除确认归 C20 / 8b-2），动作先以 console.info 预留。
//
// 三种模式（演示模式 props 家族，各表面同名约定；不传 demo = 产品模式）：
// - 演示模式（demo 无 sup）：渲染 SSOT L1350-1393 的树与编辑器字面量（.fbar「devanywhere-ui」、
//   StreamingMarkdown.tsx 行 .sel、#edFile 预填、.ed-code 演示样例、.ed-foot 四段），不发网络
//   请求；snack 文案走 console.info（snackbar 本体随第 7 期 7.5 并轨）。
// - C19 演示模式（demo.sup）：渲染 sup-01 C19 整合段的三状态字面量（工具行 + 搜索行预填
//   「message」预滤 + 列头 + .ft-name/.ft-meta 包裹行 + menu 态的右键菜单），供 c19-* 对账。
// - 产品模式：接既有模块 hooks；编辑器 = CodeMirror（语言扩展 + 令牌派生主题），脚标第三段
//   随光标实时写 Ln/Col（HANDOFF §1 6.3 残项）。
import { useEffect, useMemo, useRef, useState } from 'react'
import type { ChangeEvent, MouseEvent as ReactMouseEvent, ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import CodeMirror from '@uiw/react-codemirror'

import { showSnackbar } from '@/m3x/overlays/feedback'
import { useFileTreeData } from '@/modules/file-tree/hooks/useFileTreeData'
import { useExpandedDirectories } from '@/modules/file-tree/hooks/useExpandedDirectories'
import { useCodeEditorDocument } from '@/modules/code-editor/hooks/useCodeEditorDocument'
import { useFileTreeOperations } from '@/modules/file-tree/hooks/useFileTreeOperations'
import { useFileTreeSearch } from '@/modules/file-tree/hooks/useFileTreeSearch'
import { useFileTreeUpload } from '@/modules/file-tree/hooks/useFileTreeUpload'
import { useFileTreeViewMode } from '@/modules/file-tree/hooks/useFileTreeViewMode'
import { getLanguageExtensions } from '@/modules/code-editor/utils/editorExtensions'
import { deriveCodeMirrorTheme, CSS_CODE_TOKENS } from '@/modules/code-editor/utils/editorTheme'
import { formatFileSize, formatRelativeTime } from '@/modules/file-tree/utils/fileTreeUtils'
import type { CodeEditorFile, FileTreeNode, Project } from '@/shared/types'

/** C19 补稿演示态（sup-01 c19-* 三状态，Q5：右键菜单单状态、目录变体经交互查看）。 */
export type FilesSupVariant = 'c19-editor-views' | 'c19-editor-search' | 'c19-editor-menu'

/** 演示模式 props（各表面同名约定）：不传 = 产品模式。缺省演示 = SSOT 字面量（l0.files 对账态）；
 *  任务 7 压力档经可选的 tree/openGroups/selectedPath 喂入自定义演示树（fixture/stress.ts 的
 *  makeStressFiles）；sup = C19 补稿演示态（c19-* 对账，8b-1）。 */
export type DemoFiles = {
  /** 演示树；缺省 = SSOT L1354-1379 的字面量（DEMO_TREE）。 */
  tree?: readonly TreeModel[]
  /** 初始展开组（组 id = 路径）；缺省 = SSOT L1354/1357/1360 的三组（DEMO_OPEN_GROUPS）。 */
  openGroups?: readonly string[]
  /** 初始选中行；null = 无选中；缺省 = SSOT L1363 的 StreamingMarkdown.tsx 行（DEMO_SELECTED）。 */
  selectedPath?: string | null
  /** C19 补稿演示态；缺省 = 不渲染 C19 增量（SSOT 字面量，filesPane.test 逐字符钉住）。 */
  sup?: FilesSupVariant
}

export type FilesSurfaceProps = {
  /** 产品模式的 PTY 宿主项目（旧数据层 Project：文件树 readFile 的 projectId 来源）。演示模式忽略。 */
  project?: Project | null
  demo?: DemoFiles
}

// ---------------- 树模型（演示字面量与产品 FileTreeNode[] 走同一条渲染路径） ----------------

/** C19 行元数据段（.ft-size/.ft-time/.ft-perm，演示字面量与产品格式化同形；缺段不渲染）。 */
type TreeMeta = { size?: string; time?: string; perm?: string }
type TreeGroup = { kind: 'group'; id: string; name: string; children: TreeModel[]; meta?: TreeMeta }
type TreeFile = { kind: 'file'; path: string; name: string; meta?: TreeMeta }
/** 树模型（演示字面量与产品 FileTreeNode[] 走同一条渲染路径）；任务 7 压力档经 DemoFiles.tree
 *  从 fixture/stress.ts 喂入同构的树，导出类型供工厂对齐。 */
export type TreeModel = TreeGroup | TreeFile

/** SSOT L1354-1379 的演示树字面量（路径即组 id；src/modules/chat 展开、composer 收起）。 */
const DEMO_TREE: readonly TreeModel[] = [
  {
    kind: 'group', id: 'src', name: 'src', children: [
      {
        kind: 'group', id: 'src/modules', name: 'modules', children: [
          {
            kind: 'group', id: 'src/modules/chat', name: 'chat', children: [
              { kind: 'file', path: 'src/modules/chat/StreamingMarkdown.tsx', name: 'StreamingMarkdown.tsx' },
              { kind: 'file', path: 'src/modules/chat/MessageList.tsx', name: 'MessageList.tsx' },
              {
                kind: 'group', id: 'src/modules/chat/composer', name: 'composer', children: [
                  { kind: 'file', path: 'src/modules/chat/composer/SteeredMessageCard.tsx', name: 'SteeredMessageCard.tsx' },
                ],
              },
            ],
          },
          { kind: 'file', path: 'src/modules/terminal/TerminalPanel.tsx', name: 'TerminalPanel.tsx' },
          { kind: 'file', path: 'src/modules/github-board/GithubBoardPanel.tsx', name: 'GithubBoardPanel.tsx' },
        ],
      },
      { kind: 'file', path: 'src/shared/types.ts', name: 'types.ts' },
    ],
  },
  { kind: 'file', path: 'server/index.ts', name: 'server/index.ts' },
  { kind: 'file', path: 'package.json', name: 'package.json' },
]

// sup-01 C19 整合段的演示树 = 同一棵树 + 各行的示意值段（草案字面：目录行只补 .ft-time，
// types.ts 64 KB / server/index.ts 21 KB 与 l0.stats 的最大文件段同源）。
const DEMO_TREE_C19: readonly TreeModel[] = [
  {
    kind: 'group', id: 'src', name: 'src', meta: { time: '2 小时前' }, children: [
      {
        kind: 'group', id: 'src/modules', name: 'modules', meta: { time: '3 小时前' }, children: [
          {
            kind: 'group', id: 'src/modules/chat', name: 'chat', meta: { time: '2 小时前' }, children: [
              { kind: 'file', path: 'src/modules/chat/StreamingMarkdown.tsx', name: 'StreamingMarkdown.tsx', meta: { size: '12.4 KB', time: '2 小时前', perm: 'rw-r--r--' } },
              { kind: 'file', path: 'src/modules/chat/MessageList.tsx', name: 'MessageList.tsx', meta: { size: '8.1 KB', time: '5 小时前', perm: 'rw-r--r--' } },
              {
                kind: 'group', id: 'src/modules/chat/composer', name: 'composer', meta: { time: '2 小时前' }, children: [
                  { kind: 'file', path: 'src/modules/chat/composer/SteeredMessageCard.tsx', name: 'SteeredMessageCard.tsx', meta: { size: '6.7 KB', time: '2 小时前', perm: 'rw-r--r--' } },
                ],
              },
            ],
          },
          { kind: 'file', path: 'src/modules/terminal/TerminalPanel.tsx', name: 'TerminalPanel.tsx', meta: { size: '21.0 KB', time: '5 小时前', perm: 'rw-r--r--' } },
          { kind: 'file', path: 'src/modules/github-board/GithubBoardPanel.tsx', name: 'GithubBoardPanel.tsx', meta: { size: '15.2 KB', time: '3 天前', perm: 'rw-r--r--' } },
        ],
      },
      { kind: 'file', path: 'src/shared/types.ts', name: 'types.ts', meta: { size: '64 KB', time: '昨天', perm: 'rw-r--r--' } },
    ],
  },
  { kind: 'file', path: 'server/index.ts', name: 'server/index.ts', meta: { size: '21 KB', time: '5 小时前', perm: 'rw-r--r--' } },
  { kind: 'file', path: 'package.json', name: 'package.json', meta: { size: '2.1 KB', time: '刚刚', perm: 'rw-r--r--' } },
]

// SSOT L1354/1357/1360 的 .kgroup.open 初始组与 L1363 的 .sel 行、L1383 的 #edFile 预填。
const DEMO_OPEN_GROUPS: readonly string[] = ['src', 'src/modules', 'src/modules/chat']
const DEMO_SELECTED = 'src/modules/chat/StreamingMarkdown.tsx'

// SSOT L1392 的 .ed-foot 四段字面量。
const DEMO_FOOT: readonly [string, string, string, string] = ['TypeScript', 'UTF-8', 'Ln 38，Col 21', '空输入 = 演示样例文件']

/** 产品 FileTreeNode[] → 同构树模型（组 id = path，与演示模型同一条渲染路径）；C19 元数据段
 *  用锚点同款格式化（formatFileSize / formatRelativeTime），拿不到的字段不渲染（规则五第 2 条）。 */
const toTreeModel = (nodes: FileTreeNode[], relativeTime: (date?: string) => string): TreeModel[] =>
  nodes.map((node) =>
    node.type === 'directory'
      ? {
          kind: 'group', id: node.path, name: node.name,
          meta: node.modified ? { time: relativeTime(node.modified) } : undefined,
          children: toTreeModel(node.children ?? [], relativeTime),
        }
      : {
          kind: 'file', path: node.path, name: node.name,
          meta: {
            size: node.size !== undefined ? formatFileSize(node.size) : undefined,
            time: node.modified ? relativeTime(node.modified) : undefined,
            perm: node.permissionsRwx || undefined,
          },
        },
  )

/** SSOT L2726 的 size()==='compact'：读 #canvas[data-size]。 */
const canvasCompact = (): boolean => document.getElementById('canvas')?.getAttribute('data-size') === 'compact'

const basename = (path: string): string => path.split('/').pop() ?? path

// 产品 .ed-foot 的语言段（扩展名 → 语言名；演示字面量固定 TypeScript）。C19 深化前的最小实现。
const LANG_LABELS: Readonly<Record<string, string>> = {
  ts: 'TypeScript', tsx: 'TypeScript', mts: 'TypeScript', cts: 'TypeScript',
  js: 'JavaScript', jsx: 'JavaScript', mjs: 'JavaScript', cjs: 'JavaScript',
  json: 'JSON', css: 'CSS', scss: 'SCSS', less: 'Less',
  html: 'HTML', htm: 'HTML', md: 'Markdown', py: 'Python', env: 'Dotenv',
}

/**
 * data-files 由表面状态直写 #canvas（supState 同款手法：属性在状态成立时如实设置、不成立时摘除）；
 * 卸载时一并摘除——重挂的新实例从「关闭」起步，避免旧实例的属性残留（产品 keep-alive 切 pane
 * 不卸载，属性保留 = SSOT 的 canvas 级属性语义；项目切换走 key 重建，摘除后由新实例重写）。
 */
const useCanvasDataFiles = (editorOpen: boolean): void => {
  useEffect(() => {
    const canvas = document.getElementById('canvas')
    if (!canvas) return
    if (editorOpen) canvas.setAttribute('data-files', 'editor')
    else canvas.removeAttribute('data-files')
  }, [editorOpen])
  useEffect(() => () => {
    document.getElementById('canvas')?.removeAttribute('data-files')
  }, [])
}

/** C19 的 canvas 级属性（data-files-view / data-ft-filtered）：值随表面状态写、卸载摘除；
 *  清理只摘自己写的值（外部写手优先，supState 单写者纪律）。 */
const useCanvasAttribute = (attr: string, value: string): void => {
  useEffect(() => {
    const canvas = document.getElementById('canvas')
    if (!canvas) return
    canvas.setAttribute(attr, value)
    return () => {
      if (canvas.getAttribute(attr) === value) canvas.removeAttribute(attr)
    }
  }, [attr, value])
}

export function FilesSurface(props: FilesSurfaceProps): JSX.Element {
  if (props.demo !== undefined) {
    return props.demo.sup
      ? <FilesSupDemoSurface variant={props.demo.sup} />
      : <FilesDemoSurface demo={props.demo} />
  }
  return <FilesProductSurface project={props.project ?? null} />
}

// ---------------- 演示模式：SSOT L1350-1393 字面量（不发请求；任务 7 可喂压力树） ----------------

function FilesDemoSurface({ demo }: { demo: DemoFiles }): JSX.Element {
  const demoTree = demo.tree ?? DEMO_TREE
  const demoOpen = demo.openGroups ?? DEMO_OPEN_GROUPS
  const demoSelected = demo.selectedPath !== undefined ? demo.selectedPath : DEMO_SELECTED
  const [openGroups, setOpenGroups] = useState<Set<string>>(() => new Set(demoOpen))
  const [selectedPath, setSelectedPath] = useState<string | null>(demoSelected)
  const [edFile, setEdFile] = useState(demoSelected ?? '')
  const [editorOpen, setEditorOpen] = useState(false)
  useCanvasDataFiles(editorOpen)

  const toggleGroup = (id: string) => {
    setOpenGroups((previous) => {
      const next = new Set(previous)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }
  // SSOT L2722-2728：迁 .sel、更 #edFile、compact 设 data-files、snack（演示文案走 console.info）。
  const openFile = (path: string) => {
    setSelectedPath(path)
    setEdFile(path)
    if (canvasCompact()) setEditorOpen(true)
    console.info(`打开 ${path}（演示样例内容）`)
  }
  // SSOT L2283：返回只摘属性，不清 .sel 与 #edFile。
  const backToTree = () => setEditorOpen(false)

  return (
    <FilesShell
      title="devanywhere-ui"
      tree={demoTree}
      openGroups={openGroups}
      onToggleGroup={toggleGroup}
      selectedPath={selectedPath}
      onOpenFile={openFile}
      edFile={edFile}
      dirty
      onBack={backToTree}
      code={<DemoCode />}
      foot={DEMO_FOOT}
    />
  )
}

/** SSOT L1384-1391 的 .ed-code 演示样例字面量（.ln/.k/.c 令牌 span + 换行逐字符）。 */
const DemoCode = (): JSX.Element => (
  <>
    <span className="ln">38</span><span className="k">export function</span>{' renderStream(container, message) {'}
    {'\n'}<span className="ln">39</span>{'  '}<span className="k">const</span>{' blocks = splitBlocks(message.fullText);'}
    {'\n'}<span className="ln">40</span>{'  '}<span className="k">const</span>{' closed = blocks.slice(0, -1);'}
    {'\n'}<span className="ln">41</span>{'  '}<span className="k">const</span>{' open = blocks.at(-1);'}
    {'\n'}<span className="ln">42</span>{'  '}<span className="c">// 已关闭块走 memo 缓存，仅重解析最后开放块</span>
    {'\n'}<span className="ln">43</span>{'  closed.forEach(commitBlock);'}
    {'\n'}<span className="ln">44</span>{'  '}<span className="k">if</span>{' (open) renderBlock(container, open);'}
    {'\n'}<span className="ln">45</span>{'}'}
  </>
)

// ---------------- C19 演示模式：sup-01 c19-* 三状态字面量（8b-1，对账载体） ----------------

// 草案预填的搜索词（静态 value="message" + 输入即搜）：命中 MessageList / SteeredMessageCard 两行。
const DEMO_SEARCH_QUERY = 'message'

// 右键菜单的两变体菜单表（sup-01 C19 段逐字：文件 4 项 / 目录 7 项，danger + 分隔线同位）；
// 锚点 FileContextMenu 的 shortcut 字段当前无实值，不画假快捷键（草案同款）。
const FT_ICONS: Readonly<Record<string, string>> = {
  rename: 'i-edit', del: 'i-delete', copy: 'i-copy', download: 'i-download',
  newfile: 'i-file', newfolder: 'i-folder', upload: 'i-upload', refresh: 'i-refresh',
}
type FtMenuItem = { k: string; t: string; danger?: boolean } | { sep: true }
const ftMenuItems = (isFile: boolean): readonly FtMenuItem[] =>
  isFile
    ? [{ k: 'rename', t: '重命名' }, { k: 'del', t: '删除', danger: true }, { sep: true }, { k: 'copy', t: '复制路径' }, { k: 'download', t: '下载' }]
    : [{ k: 'newfile', t: '新建文件' }, { k: 'newfolder', t: '新建文件夹' }, { k: 'upload', t: '上传文件' }, { sep: true }, { k: 'rename', t: '重命名' }, { k: 'del', t: '删除', danger: true }, { sep: true }, { k: 'copy', t: '复制路径' }, { k: 'download', t: '下载' }]

/** 文件名命中（sup-01 applyFtFilter 字面：basename 含 q；空 q = 全过）。 */
const ftMatch = (path: string, query: string): boolean =>
  query === '' || basename(path).toLowerCase().includes(query)

/** 组内还有命中行（applyFtFilter 的组收起判定字面）。 */
const groupHasHit = (nodes: readonly TreeModel[], query: string): boolean =>
  nodes.some((n) => (n.kind === 'file' ? ftMatch(n.path, query) : groupHasHit(n.children, query)))

/** 命中行计数（applyFtFilter 的 hits 字面；空态「没有匹配的文件」的判定）。 */
const countHits = (nodes: readonly TreeModel[], query: string): number =>
  nodes.reduce((sum, n) =>
    n.kind === 'file'
      ? sum + (ftMatch(n.path, query) ? 1 : 0)
      : sum + countHits(n.children, query), 0)

/**
 * C19 三状态的演示面：DOM = sup-01 C19 整合段的标记字面量（工具行 / 搜索行预填 message /
 * 列头 / .ft-name+.ft-meta 包裹行 / 空态 / menu 态的右键菜单）。行为 = 草案页同款：视图三键
 * 切 data-files-view（初始 detailed、.on 在 simple——草案标记与脚本的原样，键验即此形态）、
 * 输入即搜 + .ft-hide、菜单态默认在 .sel 行展开文件变体。菜单位置用标记的静态值
 * （min-width:200px;top:120px;left:150px），对账期由 states.ts 的两侧同段 interact 定格
 * （草案 JS 的实算定位随布局取小数，两侧不等值）。
 */
function FilesSupDemoSurface({ variant }: { variant: FilesSupVariant }): JSX.Element {
  const [openGroups, setOpenGroups] = useState<Set<string>>(() => new Set(DEMO_OPEN_GROUPS))
  const [selectedPath, setSelectedPath] = useState<string | null>(DEMO_SELECTED)
  const [edFile, setEdFile] = useState(DEMO_SELECTED)
  const [editorOpen, setEditorOpen] = useState(false)
  // 草案初始形态：canvas data-files-view="detailed"、simple 键 .on（标记原样，见上注）。
  const [viewAttr, setViewAttr] = useState('detailed')
  const [vmOn, setVmOn] = useState('simple')
  const [query, setQuery] = useState(DEMO_SEARCH_QUERY)
  useCanvasDataFiles(editorOpen)
  useCanvasAttribute('data-files-view', viewAttr)
  useCanvasAttribute('data-ft-filtered', query.trim() === '' ? '0' : '1')

  const q = query.trim().toLowerCase()
  const toggleGroup = (id: string) => {
    setOpenGroups((previous) => {
      const next = new Set(previous)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }
  const openFile = (path: string) => {
    setSelectedPath(path)
    setEdFile(path)
    if (canvasCompact()) setEditorOpen(true)
    console.info(`打开 ${path}（演示样例内容）`)
  }
  const backToTree = () => setEditorOpen(false)
  const switchView = (vm: string) => {
    setViewAttr(vm)
    setVmOn(vm)
  }

  return (
    <FilesShell
      title="devanywhere-ui"
      tree={DEMO_TREE_C19}
      openGroups={openGroups}
      onToggleGroup={toggleGroup}
      selectedPath={selectedPath}
      onOpenFile={openFile}
      edFile={edFile}
      dirty
      onBack={backToTree}
      code={<DemoCode />}
      foot={DEMO_FOOT}
      c19={{
        query: q,
        toolbar: (
          <span className="sup sup-fbar-tools" role="toolbar" aria-label="文件树工具">
            <button className="icon-btn small" id="ftUpload" title="上传文件（单文件上限 10 MB）" aria-label="上传文件" onClick={() => console.info('上传文件（演示桩 · 单文件上限 10 MB）')}><svg className="ic s16"><use href="#i-upload" /></svg></button>
            <button className="icon-btn small" id="ftNewFile" title="新建文件（Cmd+N）" aria-label="新建文件" onClick={() => console.info('新建文件（演示桩 · Cmd+N）')}><svg className="ic s16"><use href="#i-file" /></svg></button>
            <button className="icon-btn small" id="ftNewFolder" title="新建文件夹（Cmd+Shift+N）" aria-label="新建文件夹" onClick={() => console.info('新建文件夹（演示桩 · Cmd+Shift+N）')}><svg className="ic s16"><use href="#i-folder" /></svg></button>
            <button className="icon-btn small" id="ftRefresh" title="刷新" aria-label="刷新" onClick={() => console.info('刷新文件树（演示桩）')}><svg className="ic s16"><use href="#i-refresh" /></svg></button>
            <button className="icon-btn small" id="ftCollapse" title="全部收起" aria-label="全部收起" onClick={() => setOpenGroups(new Set())}><svg className="ic s16"><use href="#i-down" /></svg></button>
            <span className="sep" />
            <button className={vmOn === 'simple' ? 'icon-btn small vm-btn on' : 'icon-btn small vm-btn'} data-vm="simple" title="简单视图" aria-label="简单视图" onClick={() => switchView('simple')}><svg className="ic s16"><use href="#i-rows" /></svg></button>
            <button className={vmOn === 'compact' ? 'icon-btn small vm-btn on' : 'icon-btn small vm-btn'} data-vm="compact" title="紧凑视图" aria-label="紧凑视图" onClick={() => switchView('compact')}><svg className="ic s16"><use href="#i-eye" /></svg></button>
            <button className={vmOn === 'detailed' ? 'icon-btn small vm-btn on' : 'icon-btn small vm-btn'} data-vm="detailed" title="详细视图" aria-label="详细视图" onClick={() => switchView('detailed')}><svg className="ic s16"><use href="#i-table" /></svg></button>
          </span>
        ),
        searchRow: (
          <div className="sup sup-fbar-search">
            <svg className="ic s16"><use href="#i-search" /></svg>
            {/* 草案静态 value="message"：非受控初值 + 输入即搜（对账期输入值定格）。 */}
            <input
              id="ftSearch"
              placeholder="搜索文件…"
              aria-label="搜索文件"
              defaultValue={DEMO_SEARCH_QUERY}
              onChange={(e) => setQuery(e.target.value)}
            />
            <button
              className="icon-btn small"
              id="ftSearchClear"
              title="清除搜索"
              aria-label="清除搜索"
              hidden={query.trim() === ''}
              onClick={() => setQuery('')}
            ><svg className="ic s14"><use href="#i-close" /></svg></button>
          </div>
        ),
        colHead: (
          <div className="sup sup-ft-head" aria-hidden="true"><span>名称</span><span className="h-size">大小</span><span className="h-time">修改时间</span><span className="h-perm">权限</span></div>
        ),
        noMatch: (
          <div className="sup sup-ft-none empty" role="status" style={{ display: q !== '' && countHits(DEMO_TREE_C19, q) === 0 ? 'flex' : 'none' }}>
            <div className="e-ic"><svg className="ic"><use href="#i-search" /></svg></div>
            <div className="e-t">没有匹配的文件</div>
            <div className="e-d">换个关键词试试，或清除搜索查看完整文件树。</div>
          </div>
        ),
        menu: variant === 'c19-editor-menu' ? (
          <div
            className="menu sup sup-ftmenu"
            id="ftMenu"
            role="menu"
            aria-label={`文件上下文菜单 · ${DEMO_SELECTED}`}
            style={{ minWidth: '200px', top: '120px', left: '150px' }}
          >
            {ftMenuItems(true).map((it, index) => (
              'sep' in it
                ? <div key={`sep-${index}`} className="menu-sep" />
                : (
                  <button key={it.k} className={it.danger ? 'mi danger' : 'mi'} role="menuitem" data-ftact={it.k} onClick={() => console.info(`右键菜单动作 ${it.k}（演示桩 · 产品接 FileTree operations）`)}>
                    <svg className="ic"><use href={`#${FT_ICONS[it.k]}`} /></svg>
                    <span className="mi-t">{it.t}</span>
                  </button>
                )
            ))}
          </div>
        ) : null,
      }}
    />
  )
}

// ---------------- 产品模式：真实文件树 + CodeMirror（叶子模块 hooks） ----------------

function FilesProductSurface({ project }: { project: Project | null }): JSX.Element {
  const { t } = useTranslation()
  const { files, refreshFiles } = useFileTreeData(project)
  const { expandedDirs, toggleDirectory, expandDirectories, collapseAll } = useExpandedDirectories()
  const { viewMode, changeViewMode } = useFileTreeViewMode()
  const [selectedPath, setSelectedPath] = useState<string | null>(null)
  const [edFile, setEdFile] = useState('')
  const [editorOpen, setEditorOpen] = useState(false)
  // 未保存点（.dirty）：useCodeEditorDocument 的基线对账结果经回调上浮（CodeEditor 的
  // onUnsavedChangesChange 同款契约——owner 用它守换文件/关闭；守卫接线随 C19 任务 8）。
  const [dirty, setDirty] = useState(false)
  // C19 脚标第三段：光标行列随 CodeMirror 的 selection 实时写（6.3 残项；CodeMirror 挂载即有
  // 真实光标 Ln 1，Col 1——非演示值；关闭编辑器后随卸载清空）。
  const [cursor, setCursor] = useState<{ line: number; col: number } | null>(null)
  useCanvasDataFiles(editorOpen)
  useCanvasAttribute('data-files-view', viewMode)

  // C19 搜索（输入即搜，锚点 useFileTreeSearch 契约：过滤 + 命中祖先目录自动展开）。
  const { searchQuery, setSearchQuery, filteredFiles } = useFileTreeSearch({ files, expandDirectories })
  useCanvasAttribute('data-ft-filtered', searchQuery.trim() === '' ? '0' : '1')

  // C19 右键菜单（sup-01 C19 段的 .menu/.mi 族 + 视口安全定位；动作分派见 runMenuAction）。
  const [menu, setMenu] = useState<{ isFile: boolean; path: string; x: number; y: number } | null>(null)
  const uploadInputRef = useRef<HTMLInputElement>(null)
  const uploadDirRef = useRef('')
  const showToast = (message: string, _type: 'success' | 'error'): void => {
    // 8b-4b② snackbar 面收口：产品反馈走统一反馈 showSnackbar（@/m3x/overlays/feedback 的模块级
    // store 唯一入口，App 已挂 FeedbackHost——只消费）；消息来自 useFileTreeUpload /
    // useFileTreeOperations 的真实动作回执。type 形参保留（hooks 契约不变），snackbar 单行
    // 中性文案不区分色（SSOT snack() 同款）。
    showSnackbar(message)
  }
  const uploads = useFileTreeUpload({ selectedProject: project, onRefresh: refreshFiles, showToast })
  const ops = useFileTreeOperations({ selectedProject: project, onRefresh: refreshFiles, showToast })
  const runMenuAction = (key: string): void => {
    const hit = menu
    setMenu(null)
    if (!hit) return
    const item: FileTreeNode = { name: basename(hit.path), type: hit.isFile ? 'file' : 'directory', path: hit.path }
    switch (key) {
      case 'copy': ops.handleCopyPath(item); break
      case 'download': void ops.handleDownload(item); break
      case 'upload':
        uploadDirRef.current = hit.path
        uploadInputRef.current?.click()
        break
      default:
        // rename / delete / newfile / newfolder：命名与确认 UI 草案未画（Q6 口径；删除确认归
        // C20 / 8b-2），锚点流程接 UI 后换真（useFileTreeOperations 既有出口已在手）。
        console.info(`文件树动作 ${key}（${hit.path}）——命名 / 确认 UI 未画，随 8b-2 及后续批接线`)
    }
  }
  // Esc / 点外部关闭（锚点 FileContextMenu 三通道之二；sup-01 脚本同款）。
  useEffect(() => {
    if (menu === null) return
    const onOutside = (event: globalThis.MouseEvent): void => {
      const el = event.target as Node | null
      if (el && document.getElementById('ftMenu')?.contains(el)) return
      setMenu(null)
    }
    const onKey = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape') return
      // 菜单开着时 Esc 只关菜单（壳层 Esc 链①对 .menu.open 的同款语义）。ftMenu 走 data-closed
      // 约定、不带 .open 类（C19 草案原样），壳层链①按 .menu.open 寻址扑空会一路落到⑨把工具面
      // 一起关掉——故在 document 捕获阶段截停（壳层监听在 document 冒泡相，捕获先于冒泡），
      // 先 setMenu(null) 走状态真相，链不再看到这次 Esc。
      event.stopImmediatePropagation()
      setMenu(null)
    }
    document.addEventListener('mousedown', onOutside)
    document.addEventListener('keydown', onKey, true)
    return () => {
      document.removeEventListener('mousedown', onOutside)
      document.removeEventListener('keydown', onKey, true)
    }
  }, [menu])
  const onUploadInputChange = (event: ChangeEvent<HTMLInputElement>): void => {
    const list = event.target.files
    if (list && list.length > 0) void uploads.uploadFiles(Array.from(list), uploadDirRef.current)
    event.target.value = ''
  }
  // sup-01 openFtMenuAt 字面：菜单位置相对 .fileswrap，越界收到容器内（pad 10）。
  const openMenuAt = (clientX: number, clientY: number, row: { path: string; isFile: boolean }, wrap: HTMLElement | null): void => {
    const wr = wrap?.getBoundingClientRect()
    const width = wr?.width ?? 0
    const height = wr?.height ?? 0
    const x0 = clientX - (wr?.left ?? 0)
    const y0 = clientY - (wr?.top ?? 0)
    const x = x0 + 210 > width ? Math.max(10, width - 210 - 10) : x0
    const y = y0 + 260 > height ? Math.max(10, height - 260 - 10) : y0
    setMenu({ ...row, x, y })
  }
  const handleTreeContextMenu = (event: ReactMouseEvent): void => {
    const target = event.target as HTMLElement | null
    const row = target?.closest<HTMLElement>('.trow')
    if (!row) return
    event.preventDefault()
    // 行型按标记（sup-01 contextmenu 字面）：data-file = 文件行，data-kg = 目录行。
    const dataFile = row.getAttribute('data-file')
    const isFile = dataFile !== null
    const path = isFile ? dataFile : row.querySelector('.ft-name')?.textContent ?? row.textContent?.trim() ?? ''
    openMenuAt(event.clientX, event.clientY, { path, isFile }, row.closest<HTMLElement>('.fileswrap'))
  }

  const tree = useMemo(
    () => toTreeModel(filteredFiles, (date) => formatRelativeTime(date, t)),
    [filteredFiles, t],
  )

  // 行为与演示模式同一段（SSOT L2722-2726 / L2283）：迁选中、更 #edFile、compact 设 data-files。
  const openFile = (path: string) => {
    setSelectedPath(path)
    setEdFile(path)
    if (canvasCompact()) setEditorOpen(true)
  }
  const backToTree = () => setEditorOpen(false)

  const file: CodeEditorFile | null = selectedPath
    ? { name: basename(selectedPath), path: selectedPath, projectId: project?.projectId }
    : null
  // 无文件打开时 Ln/Col 为空（不渲染假值，规则五第 2 条）；开文件后随光标实时写。
  const lang = file ? LANG_LABELS[file.name.split('.').pop()?.toLowerCase() ?? ''] ?? '' : ''
  const foot: readonly [string, string, string, string] = [
    lang,
    'UTF-8',
    cursor ? `Ln ${cursor.line}，Col ${cursor.col}` : '',
    '',
  ]

  return (
    <FilesShell
      title={project?.displayName ?? ''}
      tree={tree}
      openGroups={expandedDirs}
      onToggleGroup={toggleDirectory}
      selectedPath={selectedPath}
      onOpenFile={openFile}
      edFile={edFile}
      dirty={dirty}
      onBack={backToTree}
      code={file ? <ProductEditorCode key={file.path} file={file} onUnsavedChangesChange={setDirty} onCursorMove={setCursor} /> : null}
      foot={foot}
      onTreeContextMenu={handleTreeContextMenu}
      c19={{
        query: searchQuery.trim().toLowerCase(),
        toolbar: (
          <span className="sup sup-fbar-tools" role="toolbar" aria-label="文件树工具">
            {/* 上传入口（原生 [hidden] = UA display:none，ftSearchClear 同款先例；组件零样式）。 */}
            <input ref={uploadInputRef} type="file" multiple hidden aria-hidden="true" tabIndex={-1} onChange={onUploadInputChange} />
            <button className="icon-btn small" id="ftUpload" title="上传文件（单文件上限 10 MB）" aria-label="上传文件" onClick={() => { uploadDirRef.current = ''; uploadInputRef.current?.click() }}><svg className="ic s16"><use href="#i-upload" /></svg></button>
            <button className="icon-btn small" id="ftNewFile" title="新建文件（Cmd+N）" aria-label="新建文件" onClick={() => console.info('文件树动作 newfile——命名 UI 未画，随 8b-2 及后续批接线')}><svg className="ic s16"><use href="#i-file" /></svg></button>
            <button className="icon-btn small" id="ftNewFolder" title="新建文件夹（Cmd+Shift+N）" aria-label="新建文件夹" onClick={() => console.info('文件树动作 newfolder——命名 UI 未画，随 8b-2 及后续批接线')}><svg className="ic s16"><use href="#i-folder" /></svg></button>
            <button className="icon-btn small" id="ftRefresh" title="刷新" aria-label="刷新" onClick={refreshFiles}><svg className="ic s16"><use href="#i-refresh" /></svg></button>
            <button className="icon-btn small" id="ftCollapse" title="全部收起" aria-label="全部收起" onClick={collapseAll}><svg className="ic s16"><use href="#i-down" /></svg></button>
            <span className="sep" />
            <button className={viewMode === 'simple' ? 'icon-btn small vm-btn on' : 'icon-btn small vm-btn'} data-vm="simple" title="简单视图" aria-label="简单视图" onClick={() => changeViewMode('simple')}><svg className="ic s16"><use href="#i-rows" /></svg></button>
            <button className={viewMode === 'compact' ? 'icon-btn small vm-btn on' : 'icon-btn small vm-btn'} data-vm="compact" title="紧凑视图" aria-label="紧凑视图" onClick={() => changeViewMode('compact')}><svg className="ic s16"><use href="#i-eye" /></svg></button>
            <button className={viewMode === 'detailed' ? 'icon-btn small vm-btn on' : 'icon-btn small vm-btn'} data-vm="detailed" title="详细视图" aria-label="详细视图" onClick={() => changeViewMode('detailed')}><svg className="ic s16"><use href="#i-table" /></svg></button>
          </span>
        ),
        searchRow: (
          <div className="sup sup-fbar-search">
            <svg className="ic s16"><use href="#i-search" /></svg>
            <input
              id="ftSearch"
              placeholder="搜索文件…"
              aria-label="搜索文件"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
            <button
              className="icon-btn small"
              id="ftSearchClear"
              title="清除搜索"
              aria-label="清除搜索"
              hidden={searchQuery.trim() === ''}
              onClick={() => setSearchQuery('')}
            ><svg className="ic s14"><use href="#i-close" /></svg></button>
          </div>
        ),
        colHead: (
          <div className="sup sup-ft-head" aria-hidden="true"><span>名称</span><span className="h-size">大小</span><span className="h-time">修改时间</span><span className="h-perm">权限</span></div>
        ),
        noMatch: (
          <div className="sup sup-ft-none empty" role="status" style={{ display: searchQuery.trim() !== '' && filteredFiles.length === 0 ? 'flex' : 'none' }}>
            <div className="e-ic"><svg className="ic"><use href="#i-search" /></svg></div>
            <div className="e-t">没有匹配的文件</div>
            <div className="e-d">换个关键词试试，或清除搜索查看完整文件树。</div>
          </div>
        ),
        menu: menu === null ? null : (
          <div
            className="menu sup sup-ftmenu"
            id="ftMenu"
            role="menu"
            aria-label={`${menu.isFile ? '文件' : '文件夹'}上下文菜单 · ${menu.path}`}
            style={{ minWidth: '200px', top: `${menu.y}px`, left: `${menu.x}px` }}
          >
            {ftMenuItems(menu.isFile).map((it, index) => (
              'sep' in it
                ? <div key={`sep-${index}`} className="menu-sep" />
                : (
                  <button key={it.k} className={it.danger ? 'mi danger' : 'mi'} role="menuitem" data-ftact={it.k} onClick={() => runMenuAction(it.k)}>
                    <svg className="ic"><use href={`#${FT_ICONS[it.k]}`} /></svg>
                    <span className="mi-t">{it.t}</span>
                  </button>
                )
            ))}
          </div>
        ),
      }}
    />
  )
}

/** 产品模式的编辑器体：既有文档 hook（读内容 + 未保存基线）+ CodeMirror（语言扩展 + 令牌派生主题）
 *  + 光标跟踪（脚标 Ln/Col：onUpdate 只在 selectionSet / docChanged 时重算，滚动不抖）。 */
function ProductEditorCode({ file, onUnsavedChangesChange, onCursorMove }: {
  file: CodeEditorFile
  onUnsavedChangesChange: (hasUnsavedChanges: boolean) => void
  onCursorMove: (cursor: { line: number; col: number } | null) => void
}): JSX.Element {
  const { content, setContent, hasUnsavedChanges } = useCodeEditorDocument({ file })

  // Cleared on unmount so a closed editor can never block the next open（CodeEditor.tsx:95-98 同款）。
  useEffect(() => {
    onUnsavedChangesChange(hasUnsavedChanges)
    return () => onUnsavedChangesChange(false)
  }, [hasUnsavedChanges, onUnsavedChangesChange])
  useEffect(() => () => onCursorMove(null), [onCursorMove])

  return (
    <CodeMirror
      value={content}
      onChange={setContent}
      onUpdate={(update) => {
        if (!update.selectionSet && !update.docChanged) return
        const head = update.state.selection.main.head
        const line = update.state.doc.lineAt(head)
        onCursorMove({ line: line.number, col: head - line.from + 1 })
      }}
      extensions={[...getLanguageExtensions(file.name), deriveCodeMirrorTheme(CSS_CODE_TOKENS)]}
      height="100%"
      basicSetup={{
        lineNumbers: true,
        foldGutter: false,
        dropCursor: false,
        allowMultipleSelections: false,
        indentOnInput: true,
        bracketMatching: true,
        closeBrackets: false,
        autocompletion: false,
        highlightSelectionMatches: false,
        searchKeymap: false,
      }}
    />
  )
}

// ---------------- 共享渲染壳：树 + 编辑器（SSOT L1350-1393 + C19 增量） ----------------

type FilesC19Slots = {
  /** 草案搜索词（小写已 trim；空串 = 无过滤）。 */
  query: string
  toolbar: ReactNode
  searchRow: ReactNode
  colHead: ReactNode
  noMatch: ReactNode
  /** 右键菜单（C19 演示 = menu 态静态展开；产品 = 开着的菜单，null = 关）。 */
  menu: ReactNode
}

type FilesShellProps = {
  title: string
  tree: readonly TreeModel[]
  openGroups: ReadonlySet<string>
  onToggleGroup: (id: string) => void
  selectedPath: string | null
  onOpenFile: (path: string) => void
  edFile: string
  dirty: boolean
  onBack: () => void
  code: ReactNode
  foot: readonly [string, string, string, string]
  /** C19 增量（8b-1）：缺省 = SSOT 字面量（l0.files 对账态，filesPane.test 逐字符钉住）。 */
  c19?: FilesC19Slots
  /** 产品：树的右键事件（演示模式不经此——menu 态静态渲染）。 */
  onTreeContextMenu?: (event: ReactMouseEvent) => void
}

const TreeRows = ({ nodes, openGroups, onToggleGroup, selectedPath, onOpenFile, c19 }: {
  nodes: readonly TreeModel[]
  openGroups: ReadonlySet<string>
  onToggleGroup: (id: string) => void
  selectedPath: string | null
  onOpenFile: (path: string) => void
  c19?: FilesC19Slots
}): JSX.Element => (
  <>
    {nodes.map((node) =>
      node.kind === 'group' ? (
        <div
          key={node.id}
          className={[
            openGroups.has(node.id) ? 'kgroup open' : 'kgroup',
            // applyFtFilter 字面：过滤中且组内无命中行 → 整组收起（.ft-hide）。
            c19 !== undefined && c19.query !== '' && !groupHasHit(node.children, c19.query) ? 'ft-hide' : '',
          ].filter(Boolean).join(' ')}
        >
          {/* SSOT L1355：data-kg 行（chev + folder 图标），点击切换所在组的 .open（L2721）。
              C19 增量：.ft-name 包裹 + 目录行的 .ft-meta（只补时间，草案字面）。 */}
          <button className="trow" data-kg="" onClick={() => onToggleGroup(node.id)}>
            {c19 !== undefined ? (
              <>
                <span className="ft-name">
                  <svg className="ic chev"><use href="#i-chev-r" /></svg>
                  <svg className="ic"><use href="#i-folder" /></svg>
                  {node.name}
                </span>
                {node.meta?.time !== undefined && <span className="ft-meta"><span className="ft-time">{node.meta.time}</span></span>}
              </>
            ) : (
              <>
                <svg className="ic chev"><use href="#i-chev-r" /></svg>
                <svg className="ic"><use href="#i-folder" /></svg>
                {node.name}
              </>
            )}
          </button>
          <div className="kids">
            <TreeRows
              nodes={node.children}
              openGroups={openGroups}
              onToggleGroup={onToggleGroup}
              selectedPath={selectedPath}
              onOpenFile={onOpenFile}
              c19={c19}
            />
          </div>
        </div>
      ) : (
        <button
          key={node.path}
          className={[
            node.path === selectedPath ? 'trow sel' : 'trow',
            // applyFtFilter 字面：过滤中且 basename 不含词 → 行隐藏（.ft-hide）。
            c19 !== undefined && c19.query !== '' && !ftMatch(node.path, c19.query) ? 'ft-hide' : '',
          ].filter(Boolean).join(' ')}
          data-file={node.path}
          title={node.path}
          onClick={() => onOpenFile(node.path)}
        >
          {c19 !== undefined ? (
            <>
              <span className="ft-name">
                <svg className="ic"><use href="#i-file" /></svg>
                {node.name}
              </span>
              {node.meta !== undefined && (
                <span className="ft-meta">
                  {node.meta.size !== undefined && <span className="ft-size">{node.meta.size}</span>}
                  {node.meta.time !== undefined && <span className="ft-time">{node.meta.time}</span>}
                  {node.meta.perm !== undefined && <span className="ft-perm">{node.meta.perm}</span>}
                </span>
              )}
            </>
          ) : (
            <>
              <svg className="ic"><use href="#i-file" /></svg>
              {node.name}
            </>
          )}
        </button>
      ),
    )}
  </>
)

const FilesShell = ({
  title, tree, openGroups, onToggleGroup, selectedPath, onOpenFile, edFile, dirty, onBack, code, foot, c19, onTreeContextMenu,
}: FilesShellProps): JSX.Element => (
  <div className="fileswrap">
    <div className="ftree">
      <div className="fbar">
        {/* SSOT L1352：folder-open 弱化图标 + 标题行；C19 追加 .sup 工具行（草案逐字）。 */}
        <svg className="ic s16" style={{ color: 'var(--on-surface-var)' }}><use href="#i-folder-open" /></svg>
        <span className="htitle">{title}</span>
        {c19?.toolbar}
      </div>
      {c19?.searchRow}
      {/* id 同 sup-01 整合段（草案 L623 字面，W1 骨架对照含 id）：只随 C19 模式写——demo={} 的
          SSOT L1350-1393 字面量无此 id（逐字符断言钉住），产品态不经 DOM 查询挂右键。 */}
      <div className="ftree-list" id={c19 !== undefined ? 'ftreeList' : undefined} onContextMenu={onTreeContextMenu}>
        {c19?.colHead}
        <TreeRows
          nodes={tree}
          openGroups={openGroups}
          onToggleGroup={onToggleGroup}
          selectedPath={selectedPath}
          onOpenFile={onOpenFile}
          c19={c19}
        />
        {c19?.noMatch}
      </div>
      {c19?.menu}
    </div>
    <div className="editor">
      <div className="ed-head">
        {/* SSOT L1383：#edBack（仅 compact 档切片放出）+ 文件图标 + #edFile + .dirty。 */}
        <button className="icon-btn small ed-back" id="edBack" aria-label="返回文件树" onClick={onBack}>
          <svg className="ic s16"><use href="#i-back" /></svg>
        </button>
        <svg className="ic s16" style={{ color: 'var(--on-surface-var)' }}><use href="#i-file" /></svg>
        <span className="ed-file" id="edFile" title={edFile}>{edFile}</span>
        {dirty && <span className="dirty" title="有未保存改动" />}
      </div>
      <div className="ed-code" id="edCode">{code}</div>
      <div className="ed-foot">
        <span>{foot[0]}</span>
        <span>{foot[1]}</span>
        <span>{foot[2]}</span>
        <span style={{ marginLeft: 'auto' }}>{foot[3]}</span>
      </div>
    </div>
  </div>
)
