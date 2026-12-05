// src/m3x/tools/files/FilesSurface.tsx —— Files 与编辑器表面（X1-412 第 6 期任务 3）。
// DOM = SSOT design-X1-refine-412.html L1349-1393 的 React 化：.fileswrap > .ftree（.fbar 标题行 +
// .ftree-list 的 .kgroup/.trow[data-kg|data-file]）+ .editor（.ed-head 的 #edBack/#edFile/.dirty、
// .ed-code#edCode、.ed-foot）。ID/class 名逐字符对照（DOM 契约 §4.2），组件零样式规则（样式全部
// 来自生成的切片 s08-files.css）。
//
// 行为 = SSOT L2720-2726 + L2283：[data-kg] 点击切换所在 .kgroup 的 .open（L2721）；[data-file]
// 点击迁移 .sel、更新 #edFile 文本与 title（L2723-2725）；compact 档（#canvas[data-size="compact"]）
// 打开文件时给 #canvas 设 data-files="editor"（L2726——expanded 档不设，编辑器不替换树）；点
// #edBack 摘掉属性回树（L2283）。data-files 由表面状态直写 #canvas（supState 同款手法），CSS 的
// 放出/收回规则在切片（#canvas[data-files="editor"] .ftree/.editor 两档同效，L516-517）。
//
// 两种模式（演示模式 props 家族，各表面同名约定；不传 demo = 产品模式）：
// - 演示模式：渲染 SSOT L1350-1393 的树与编辑器字面量（.fbar「devanywhere-ui」、StreamingMarkdown.tsx
//   行 .sel、#edFile 预填、.ed-code 演示样例、.ed-foot 四段），不发网络请求；snack 文案走 console.info
//   （snackbar 本体随第 7 期 7.5 并轨）。
// - 产品模式：接既有模块 hooks（叶子路径，固定装置可达——禁模块桶文件，批 2 教训）：
//   useFileTreeData 拉真实文件树、useExpandedDirectories 管目录展开、useCodeEditorDocument 读文件
//   内容与未保存基线、editorExtensions 的语言扩展 + editorTheme 的 deriveCodeMirrorTheme 令牌派生
//   主题。C19 的编辑器能力深化（视图模式/搜索/右键菜单/守卫接线）留任务 8。
import { useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import CodeMirror from '@uiw/react-codemirror'

import { useFileTreeData } from '@/modules/file-tree/hooks/useFileTreeData'
import { useExpandedDirectories } from '@/modules/file-tree/hooks/useExpandedDirectories'
import { useCodeEditorDocument } from '@/modules/code-editor/hooks/useCodeEditorDocument'
import { getLanguageExtensions } from '@/modules/code-editor/utils/editorExtensions'
import { deriveCodeMirrorTheme, CSS_CODE_TOKENS } from '@/modules/code-editor/utils/editorTheme'
import type { CodeEditorFile, FileTreeNode, Project } from '@/shared/types'

/** 演示模式 props（各表面同名约定）：不传 = 产品模式。缺省演示 = SSOT 字面量（l0.files 对账态）；
 *  任务 7 压力档经可选的 tree/openGroups/selectedPath 喂入自定义演示树（fixture/stress.ts 的
 *  makeStressFiles），三个字段全部缺省时 DOM 与 SSOT 字面量逐字符一致（filesPane.test 钉住）。 */
export type DemoFiles = {
  /** 演示树；缺省 = SSOT L1354-1379 的字面量（DEMO_TREE）。 */
  tree?: readonly TreeModel[]
  /** 初始展开组（组 id = 路径）；缺省 = SSOT L1354/1357/1360 的三组（DEMO_OPEN_GROUPS）。 */
  openGroups?: readonly string[]
  /** 初始选中行；null = 无选中；缺省 = SSOT L1363 的 StreamingMarkdown.tsx 行（DEMO_SELECTED）。 */
  selectedPath?: string | null
}

export type FilesSurfaceProps = {
  /** 产品模式的 PTY 宿主项目（旧数据层 Project：文件树 readFile 的 projectId 来源）。演示模式忽略。 */
  project?: Project | null
  demo?: DemoFiles
}

// ---------------- 树模型（演示字面量与产品 FileTreeNode[] 走同一条渲染路径） ----------------

type TreeGroup = { kind: 'group'; id: string; name: string; children: TreeModel[] }
type TreeFile = { kind: 'file'; path: string; name: string }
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

// SSOT L1354/1357/1360 的 .kgroup.open 初始组与 L1363 的 .sel 行、L1383 的 #edFile 预填。
const DEMO_OPEN_GROUPS: readonly string[] = ['src', 'src/modules', 'src/modules/chat']
const DEMO_SELECTED = 'src/modules/chat/StreamingMarkdown.tsx'

// SSOT L1392 的 .ed-foot 四段字面量。
const DEMO_FOOT: readonly [string, string, string, string] = ['TypeScript', 'UTF-8', 'Ln 38，Col 21', '空输入 = 演示样例文件']

/** 产品 FileTreeNode[] → 同构树模型（组 id = path，与演示模型同一条渲染路径）。 */
const toTreeModel = (nodes: FileTreeNode[]): TreeModel[] =>
  nodes.map((node) =>
    node.type === 'directory'
      ? { kind: 'group', id: node.path, name: node.name, children: toTreeModel(node.children ?? []) }
      : { kind: 'file', path: node.path, name: node.name },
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

export function FilesSurface(props: FilesSurfaceProps): JSX.Element {
  if (props.demo !== undefined) {
    return <FilesDemoSurface demo={props.demo} />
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

// ---------------- 产品模式：真实文件树 + CodeMirror（叶子模块 hooks） ----------------

function FilesProductSurface({ project }: { project: Project | null }): JSX.Element {
  const { files } = useFileTreeData(project)
  const { expandedDirs, toggleDirectory } = useExpandedDirectories()
  const [selectedPath, setSelectedPath] = useState<string | null>(null)
  const [edFile, setEdFile] = useState('')
  const [editorOpen, setEditorOpen] = useState(false)
  // 未保存点（.dirty）：useCodeEditorDocument 的基线对账结果经回调上浮（CodeEditor 的
  // onUnsavedChangesChange 同款契约——owner 用它守换文件/关闭；守卫接线随 C19 任务 8）。
  const [dirty, setDirty] = useState(false)
  useCanvasDataFiles(editorOpen)

  const tree = useMemo(() => toTreeModel(files), [files])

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
  // Ln/Col 段 C19 深化前留空（光标跟踪不在本批范围）；结构四段与 SSOT 一致。纯派生，不走
  // useMemo——file 是每次渲染新建的字面量（oxlint exhaustive-deps 会白警）。
  const lang = file ? LANG_LABELS[file.name.split('.').pop()?.toLowerCase() ?? ''] ?? '' : ''
  const foot: readonly [string, string, string, string] = [lang, 'UTF-8', '', '']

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
      code={file ? <ProductEditorCode key={file.path} file={file} onUnsavedChangesChange={setDirty} /> : null}
      foot={foot}
    />
  )
}

/** 产品模式的编辑器体：既有文档 hook（读内容 + 未保存基线）+ CodeMirror（语言扩展 + 令牌派生主题）。 */
function ProductEditorCode({ file, onUnsavedChangesChange }: {
  file: CodeEditorFile
  onUnsavedChangesChange: (hasUnsavedChanges: boolean) => void
}): JSX.Element {
  const { content, setContent, hasUnsavedChanges } = useCodeEditorDocument({ file })

  // Cleared on unmount so a closed editor can never block the next open（CodeEditor.tsx:95-98 同款）。
  useEffect(() => {
    onUnsavedChangesChange(hasUnsavedChanges)
    return () => onUnsavedChangesChange(false)
  }, [hasUnsavedChanges, onUnsavedChangesChange])

  return (
    <CodeMirror
      value={content}
      onChange={setContent}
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

// ---------------- 共享渲染壳：树 + 编辑器（SSOT L1350-1393，两模式同一 DOM） ----------------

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
}

const TreeRows = ({ nodes, openGroups, onToggleGroup, selectedPath, onOpenFile }: {
  nodes: readonly TreeModel[]
  openGroups: ReadonlySet<string>
  onToggleGroup: (id: string) => void
  selectedPath: string | null
  onOpenFile: (path: string) => void
}): JSX.Element => (
  <>
    {nodes.map((node) =>
      node.kind === 'group' ? (
        <div key={node.id} className={openGroups.has(node.id) ? 'kgroup open' : 'kgroup'}>
          {/* SSOT L1355：data-kg 行（chev + folder 图标），点击切换所在组的 .open（L2721）。 */}
          <button className="trow" data-kg="" onClick={() => onToggleGroup(node.id)}>
            <svg className="ic chev"><use href="#i-chev-r" /></svg>
            <svg className="ic"><use href="#i-folder" /></svg>
            {node.name}
          </button>
          <div className="kids">
            <TreeRows
              nodes={node.children}
              openGroups={openGroups}
              onToggleGroup={onToggleGroup}
              selectedPath={selectedPath}
              onOpenFile={onOpenFile}
            />
          </div>
        </div>
      ) : (
        <button
          key={node.path}
          className={node.path === selectedPath ? 'trow sel' : 'trow'}
          data-file={node.path}
          title={node.path}
          onClick={() => onOpenFile(node.path)}
        >
          <svg className="ic"><use href="#i-file" /></svg>
          {node.name}
        </button>
      ),
    )}
  </>
)

const FilesShell = ({
  title, tree, openGroups, onToggleGroup, selectedPath, onOpenFile, edFile, dirty, onBack, code, foot,
}: FilesShellProps): JSX.Element => (
  <div className="fileswrap">
    <div className="ftree">
      <div className="fbar">
        {/* SSOT L1352：folder-open 弱化图标 + 标题行。 */}
        <svg className="ic s16" style={{ color: 'var(--on-surface-var)' }}><use href="#i-folder-open" /></svg>
        <span className="htitle">{title}</span>
      </div>
      <div className="ftree-list">
        <TreeRows
          nodes={tree}
          openGroups={openGroups}
          onToggleGroup={onToggleGroup}
          selectedPath={selectedPath}
          onOpenFile={onOpenFile}
        />
      </div>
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
