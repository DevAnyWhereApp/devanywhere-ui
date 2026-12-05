// src/m3x/overlays/WizardDialog.tsx —— 第 7 期任务 6（= §7.5 任务 7.6）：新建项目向导（C28）。
//
// DOM 契约（组件零样式；全部视觉样式来自切片 s15-dialogs.css 与 s22-sup.css）：
// - 逐元素转录 sup-01 L2223–2252 的 #dlgWizard：
//   - .dialog-layer#dlgWizard > .dlg-scrim + .dlg（默认变体，不加 wide；宽度 min(580px,100%) 由切片
//     s22-sup.css:112 #dlgWizard .dlg 与 compact 规则 s22-sup.css:238 自管）
//   - <h3>创建新项目</h3>
//   - .wz-steps 三步指示（1 类型 / 2 配置 / 3 确认）：done/active 样式由 #canvas[data-sup] 规则自管，
//     CSS 零改动；步骤 1 设 data-sup="c28-wizard1"，步骤 2（确认/创建中）设 data-sup="c28-wizard2"
//   - .wz-1.sup：类型卡 radiogroup（现有工作区 / 新建工作区）+ 配置字段（路径+浏览 / GitHub URL / 身份验证）
//   - .wz-2.sup：配置回看 .wz-review（.set-row）+ 创建中 .wz-progress + 说明 .wz-help
//   - .dlg-actions：.sup.wz-acts-1（取消 / 下一步）与 .sup.wz-acts-2（返回 / 创建项目）
//
// 逻辑复用（只读消费 src/modules/project-creation-wizard，零逻辑层修改）：
// - 步骤机与表单状态结构同 ProjectCreationWizard.tsx:15-29（WizardStep / WizardFormState / TokenMode）；
// - GitHub 令牌拉取走 useGithubTokens（demo 态 shouldLoad=false 保持零网络请求）；
// - 创建/克隆走 workspaceApi（createProjectRequest / cloneWorkspaceWithProgress）与 pathUtils；
// - 「浏览…」复用 FolderBrowserModal 的目录浏览与新建目录数据流（browseFilesystemFolders /
//   createFolderInFilesystem / getParentPath / joinFolderPath），以 m3x 行词汇渲染（m3x.html 不载 Tailwind）。
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'

import { useGithubTokens } from '@/modules/project-creation-wizard/hooks/useGithubTokens'
import {
  getParentPath,
  isCloneWorkflow,
  isSshGitUrl,
  joinFolderPath,
  shouldShowGithubAuthentication,
} from '@/modules/project-creation-wizard/utils/pathUtils'
import {
  browseFilesystemFolders,
  cloneWorkspaceWithProgress,
  createFolderInFilesystem,
  createProjectRequest,
} from '@/modules/project-creation-wizard/utils/workspaceApi'
import { DialogLayer } from '@/m3x/overlays/DialogLayer'
import { showSnackbar } from '@/m3x/overlays/feedback'
import { Btn } from '@/m3x/ui/Btn'
import { cx } from '@/m3x/ui/cx'
import { Icon } from '@/m3x/ui/Icon'
import type { FolderSuggestion, TokenMode, WizardFormState, WizardStep } from '@/shared/types'

export type WizardWorkspaceType = 'existing' | 'new'

export type WizardDialogDemoConfig = {
  step: WizardStep
  workspaceType?: WizardWorkspaceType
  workspacePath?: string
  githubUrl?: string
  tokenMode?: TokenMode
}

export type WizardDialogProps = {
  open: boolean
  /** 预选工作区类型：缺省 'new'（新建工作区，sup-01 L2232 初始态）；「添加现有工作区」入口传 'existing'。 */
  initialWorkspaceType?: WizardWorkspaceType
  onClose: () => void
  /** 与旧 ProjectCreationWizard 同签名：创建或克隆成功后回调，随后关闭向导。 */
  onProjectCreated?: (project?: Record<string, unknown>) => void
  /** 步骤变化上报（open 期间每次 step 变化触发）：App 用它驱动 useSupState 的 data-sup override。 */
  onStepChange?: (step: WizardStep) => void
  /** 仅固定装置（parity 对账）用：锁初值且不发任何网络请求。 */
  demo?: WizardDialogDemoConfig
}

const createInitialFormState = (demo?: WizardDialogDemoConfig): WizardFormState => ({
  workspacePath: demo?.workspacePath ?? '',
  githubUrl: demo?.githubUrl ?? '',
  tokenMode: demo?.tokenMode ?? 'none',
  selectedGithubToken: '',
  newGithubToken: '',
})

/** 目录浏览内联面板：原样复用 FolderBrowserModal 的数据流（browseFilesystemFolders / createFolderInFilesystem）。 */
function WizardFolderBrowser({
  onSelect,
  onClose,
}: {
  onSelect: (folderPath: string) => void
  onClose: () => void
}) {
  const [currentPath, setCurrentPath] = useState('~')
  const [folders, setFolders] = useState<FolderSuggestion[]>([])
  const [loading, setLoading] = useState(false)
  const [showHidden, setShowHidden] = useState(false)
  const [showNewFolder, setShowNewFolder] = useState(false)
  const [newFolderName, setNewFolderName] = useState('')
  const [creating, setCreating] = useState(false)
  const [browseError, setBrowseError] = useState<string | null>(null)

  const loadFolders = useCallback(async (pathToLoad: string) => {
    setLoading(true)
    setBrowseError(null)
    try {
      const result = await browseFilesystemFolders(pathToLoad)
      setCurrentPath(result.path)
      setFolders(result.suggestions)
    } catch (err) {
      setBrowseError(err instanceof Error ? err.message : '加载目录失败')
    } finally {
      setLoading(false)
    }
  }, [])

  // mount 取数经 ref 中转调用（与 FolderBrowserModal.tsx:37-58 同款形状）——首屏 loading 态直接
  // 由 loadFolders 的同步段给出，且避免 effect 直呼组件内 setState（react/set-state-in-effect）。
  const loadFoldersRef = useRef<(pathToLoad: string) => Promise<void>>()
  useEffect(() => {
    loadFoldersRef.current = loadFolders
  }, [loadFolders])
  useEffect(() => {
    void loadFoldersRef.current?.('~')
  }, [])

  const visibleFolders = useMemo(
    () =>
      folders
        .filter((folder) => showHidden || !folder.name.startsWith('.'))
        .sort((a, b) => a.name.toLowerCase().localeCompare(b.name.toLowerCase())),
    [folders, showHidden],
  )

  const parentPath = getParentPath(currentPath)

  const handleCreateFolder = async () => {
    if (!newFolderName.trim()) return
    setCreating(true)
    setBrowseError(null)
    try {
      const folderPath = joinFolderPath(currentPath, newFolderName)
      const createdPath = await createFolderInFilesystem(folderPath)
      setShowNewFolder(false)
      setNewFolderName('')
      await loadFolders(createdPath)
    } catch (err) {
      setBrowseError(err instanceof Error ? err.message : '创建目录失败')
    } finally {
      setCreating(false)
    }
  }

  return (
    <div className="wz-field" aria-label="浏览目录">
      <div className="wz-inrow">
        <span className="wz-help" style={{ flex: 1, minWidth: 0, wordBreak: 'break-all' }}>
          当前目录：{currentPath}
        </span>
        <Btn variant="text" size="sm" onClick={() => setShowHidden((v) => !v)}>
          {showHidden ? '隐藏点目录' : '显示点目录'}
        </Btn>
        <Btn variant="text" size="sm" onClick={() => setShowNewFolder((v) => !v)}>
          新建目录
        </Btn>
        <Btn variant="text" size="sm" onClick={onClose}>收起</Btn>
      </div>
      {showNewFolder && (
        <div className="wz-inrow">
          <input
            className="tfield"
            value={newFolderName}
            onChange={(e) => setNewFolderName(e.target.value)}
            placeholder="新目录名称"
            aria-label="新目录名称"
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                void handleCreateFolder()
              }
            }}
          />
          <Btn
            variant="outlined"
            size="sm"
            disabled={!newFolderName.trim() || creating}
            onClick={() => void handleCreateFolder()}
          >
            创建
          </Btn>
        </div>
      )}
      {browseError && <span className="wz-help" role="alert">{browseError}</span>}
      <div className="wz-review">
        {loading ? (
          <div className="set-row"><span className="rt"><span className="rs">正在读取目录…</span></span></div>
        ) : (
          <>
            {parentPath && (
              <div className="set-row">
                <span className="ic-l"><Icon id="i-folder-open" /></span>
                <span className="rt"><span className="rn">..</span><span className="rs">{parentPath}</span></span>
                <Btn variant="text" size="sm" onClick={() => void loadFolders(parentPath)}>上一级</Btn>
              </div>
            )}
            {visibleFolders.length === 0 ? (
              <div className="set-row"><span className="rt"><span className="rs">没有子目录</span></span></div>
            ) : (
              visibleFolders.map((folder) => (
                <div className="set-row" key={folder.path}>
                  <span className="ic-l"><Icon id="i-folder" /></span>
                  <span className="rt">
                    <span className="rn">{folder.name}</span>
                    <span className="rs">{folder.path}</span>
                  </span>
                  <Btn variant="text" size="sm" onClick={() => void loadFolders(folder.path)}>打开</Btn>
                  <Btn
                    variant="outlined"
                    size="sm"
                    data-folder-select={folder.path}
                    onClick={() => onSelect(folder.path)}
                  >
                    选择
                  </Btn>
                </div>
              ))
            )}
          </>
        )}
      </div>
      <div className="wz-inrow">
        <Btn variant="outlined" size="sm" onClick={() => onSelect(currentPath)}>使用此目录</Btn>
      </div>
    </div>
  )
}

export function WizardDialog({
  open,
  initialWorkspaceType = 'new',
  onClose,
  onProjectCreated,
  onStepChange,
  demo,
}: WizardDialogProps) {
  const [step, setStep] = useState<WizardStep>(() => demo?.step ?? 1)
  const [workspaceType, setWorkspaceType] = useState<WizardWorkspaceType>(
    () => demo?.workspaceType ?? initialWorkspaceType,
  )
  const [formState, setFormState] = useState<WizardFormState>(() => createInitialFormState(demo))
  const [isCreating, setIsCreating] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [cloneProgress, setCloneProgress] = useState('')
  const [showFolderBrowser, setShowFolderBrowser] = useState(false)

  // 打开边沿（open: false → true）按 initialWorkspaceType 重置向导，open 期间父级重渲染不抹除输入
  // （与 WorktreeDialog 批 3 评审 P2-2 同款边沿重置纪律）。
  const wasOpenRef = useRef(open)
  useEffect(() => {
    if (!open) {
      wasOpenRef.current = false
      return
    }
    if (!wasOpenRef.current) {
      wasOpenRef.current = true
      setStep(demo?.step ?? 1)
      setWorkspaceType(demo?.workspaceType ?? initialWorkspaceType)
      setFormState(createInitialFormState(demo))
      setIsCreating(false)
      setError(null)
      setCloneProgress('')
      setShowFolderBrowser(false)
    }
  }, [open, initialWorkspaceType, demo])

  // PROP-007：#canvas[data-sup] 随步骤切换（step 1 → c28-wizard1，step 2 → c28-wizard2），
  // 打开前记录原值（如 0 项目画布的 c24-l2），关闭或卸载时如实还原。
  // 写者协作（批 6 调试定案）：产品入口的 useSupState（App.tsx）以 override 形式写同一个属性
  // （wizard open 期间经 onStepChange 上报的步骤值），本组件的直写只服务测试与固定装置的独立
  // 渲染；两处写入值恒一致（effect 顺序：父组件的 useSupState 在子组件 effect 之后运行，同一
  // 提交内覆盖为同值）。不使用 MutationObserver 回写——观察+写入同一属性会形成微任务自循环
  // （挂死现场定性，见 lane7-report-batch6.md），外部写者（useSupState）只在 deps 变化时写。
  const prevSupRef = useRef<string | null>(null)
  const targetSup = step === 1 ? 'c28-wizard1' : 'c28-wizard2'

  useEffect(() => {
    const canvas = document.getElementById('canvas')
    if (!open || !canvas) return
    const cur = canvas.getAttribute('data-sup')
    if (cur !== 'c28-wizard1' && cur !== 'c28-wizard2') {
      prevSupRef.current = cur
    }
    if (cur !== targetSup) {
      canvas.setAttribute('data-sup', targetSup)
    }
    return () => {
      const live = canvas.getAttribute('data-sup')
      if (live === 'c28-wizard1' || live === 'c28-wizard2') {
        if (prevSupRef.current !== null) {
          canvas.setAttribute('data-sup', prevSupRef.current)
        } else {
          canvas.removeAttribute('data-sup')
        }
      }
      prevSupRef.current = null
    }
  }, [open, targetSup])

  // 步骤上报（产品入口的 data-sup 单写者口径）：App 持 wizardStep 状态喂 useSupState 的 override。
  // 回调身份经 ref 同步到最新（与 App.tsx kbRef 同款纪律：ref 只在 effect 里写，渲染期不碰）。
  const onStepChangeRef = useRef(onStepChange)
  useEffect(() => {
    onStepChangeRef.current = onStepChange
  })
  useEffect(() => {
    if (!open) return
    onStepChangeRef.current?.(step)
  }, [open, step])

  const shouldLoadTokens =
    open
    && !demo
    && step === 1
    && workspaceType === 'new'
    && (formState.tokenMode === 'stored' || shouldShowGithubAuthentication(formState.githubUrl))

  const autoSelectToken = useCallback((tokenId: string) => {
    setFormState((previous) => ({ ...previous, selectedGithubToken: tokenId }))
  }, [])

  const {
    tokens: availableTokens,
    loading: loadingTokens,
    loadError: tokenLoadError,
    selectedTokenName,
  } = useGithubTokens({
    shouldLoad: shouldLoadTokens,
    selectedTokenId: formState.selectedGithubToken,
    onAutoSelectToken: autoSelectToken,
  })

  const updateField = useCallback(<K extends keyof WizardFormState>(key: K, value: WizardFormState[K]) => {
    setFormState((previous) => ({ ...previous, [key]: value }))
  }, [])

  const handleTokenModeChange = useCallback((nextMode: TokenMode) => {
    setFormState((previous) => ({
      ...previous,
      tokenMode: nextMode,
      ...(nextMode === 'none' ? { selectedGithubToken: '', newGithubToken: '' } : {}),
    }))
  }, [])

  const handleNext = useCallback(() => {
    setError(null)
    if (!formState.workspacePath.trim()) {
      const msg = '请提供工作区路径'
      setError(msg)
      showSnackbar(msg)
      return
    }
    setShowFolderBrowser(false)
    setStep(2)
  }, [formState.workspacePath])

  const handleBack = useCallback(() => {
    if (isCreating) return
    setError(null)
    setStep(1)
  }, [isCreating])

  const shouldCloneRepository = useMemo(
    () => workspaceType === 'new' && isCloneWorkflow(formState.githubUrl),
    [workspaceType, formState.githubUrl],
  )

  const handleCreate = useCallback(async () => {
    if (isCreating) return
    setIsCreating(true)
    setError(null)
    setCloneProgress('')

    try {
      if (shouldCloneRepository) {
        const project = await cloneWorkspaceWithProgress(
          {
            workspacePath: formState.workspacePath,
            githubUrl: formState.githubUrl,
            tokenMode: formState.tokenMode,
            selectedGithubToken: formState.selectedGithubToken,
            newGithubToken: formState.newGithubToken,
          },
          {
            onProgress: setCloneProgress,
          },
        )
        onProjectCreated?.(project)
        onClose()
        return
      }

      const project = await createProjectRequest({
        path: formState.workspacePath.trim(),
      })
      onProjectCreated?.(project)
      onClose()
    } catch (createError) {
      const errorMessage = createError instanceof Error ? createError.message : '创建项目失败'
      setError(errorMessage)
      showSnackbar(errorMessage)
    } finally {
      setIsCreating(false)
    }
  }, [formState, isCreating, onClose, onProjectCreated, shouldCloneRepository])

  const handleDialogClose = useCallback(() => {
    if (isCreating) return
    if (showFolderBrowser) {
      setShowFolderBrowser(false)
      return
    }
    onClose()
  }, [isCreating, onClose, showFolderBrowser])

  const onRadioKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault()
      setWorkspaceType((prev) => (prev === 'existing' ? 'new' : 'existing'))
    }
  }

  const authChip = useMemo<{ variant: 'ok' | 'off'; label: string }>(() => {
    if (formState.tokenMode === 'stored' && formState.selectedGithubToken) {
      return {
        variant: 'ok',
        label: selectedTokenName ? `已保存令牌 · ${selectedTokenName}` : '已保存的令牌',
      }
    }
    if (formState.tokenMode === 'new' && formState.newGithubToken.trim()) {
      return { variant: 'ok', label: '新令牌' }
    }
    if (isSshGitUrl(formState.githubUrl)) {
      return { variant: 'ok', label: 'SSH 密钥' }
    }
    return { variant: 'off', label: '公共仓库' }
  }, [formState.githubUrl, formState.newGithubToken, formState.selectedGithubToken, formState.tokenMode, selectedTokenName])

  return (
    <DialogLayer id="dlgWizard" open={open} ariaLabel="创建新项目" onClose={handleDialogClose}>
      <h3>创建新项目</h3>
      <div className="wz-steps" aria-label="步骤">
        <span className="ws" data-step="1"><span className="n"><span>1</span></span><span>类型</span></span>
        <span className="ws-sep" />
        <span className="ws" data-step="2"><span className="n"><span>2</span></span><span>配置</span></span>
        <span className="ws-sep" />
        <span className="ws" data-step="3"><span className="n"><span>3</span></span><span>确认</span></span>
      </div>

      {step === 1 && (
        <div className="wz-1 sup">
          <div className="wz-sec">类型</div>
          <div
            className="wz-types"
            role="radiogroup"
            aria-label="工作区类型"
            onKeyDown={onRadioKeyDown}
          >
            <button
              type="button"
              className={cx('wz-type', workspaceType === 'existing' && 'sel')}
              role="radio"
              aria-checked={workspaceType === 'existing'}
              disabled={isCreating}
              onClick={() => {
                setWorkspaceType('existing')
                setError(null)
              }}
            >
              <span className="wt-ic"><Icon id="i-folder-open" /></span>
              <span className="wt-t">现有工作区</span>
              <span className="wt-d">服务器上已经有这个目录，把它加进项目列表</span>
              <span className="qp-mark" />
            </button>
            <button
              type="button"
              className={cx('wz-type', workspaceType === 'new' && 'sel')}
              role="radio"
              aria-checked={workspaceType === 'new'}
              disabled={isCreating}
              onClick={() => {
                setWorkspaceType('new')
                setError(null)
              }}
            >
              <span className="wt-ic"><Icon id="i-add" /></span>
              <span className="wt-t">新建工作区</span>
              <span className="wt-d">建一个新目录，可以选择从 GitHub 克隆</span>
              <span className="qp-mark" />
            </button>
          </div>

          <div className="wz-sec">配置</div>
          <div className="wz-field">
            <span className="qp-fl">工作区路径</span>
            <div className="wz-inrow">
              <input
                className="tfield"
                value={formState.workspacePath}
                onChange={(e) => {
                  updateField('workspacePath', e.target.value)
                  if (error) setError(null)
                }}
                aria-label="工作区路径"
                disabled={isCreating}
              />
              <Btn
                variant="outlined"
                size="sm"
                disabled={isCreating}
                onClick={() => setShowFolderBrowser((prev) => !prev)}
              >
                <Icon id="i-folder" size={16} />浏览…
              </Btn>
            </div>
            <span className="wz-help">工作区目录的完整路径</span>
          </div>

          {showFolderBrowser && (
            <WizardFolderBrowser
              onSelect={(folderPath) => {
                updateField('workspacePath', folderPath)
                setShowFolderBrowser(false)
                setError(null)
              }}
              onClose={() => setShowFolderBrowser(false)}
            />
          )}

          {workspaceType === 'new' && (
            <>
              <div className="wz-field">
                <span className="qp-fl">GitHub URL <span className="opt">可选</span></span>
                <input
                  className="tfield"
                  value={formState.githubUrl}
                  onChange={(e) => updateField('githubUrl', e.target.value)}
                  placeholder="https://github.com/username/repository"
                  aria-label="GitHub URL"
                  disabled={isCreating}
                />
                <span className="wz-help">填了就从该仓库克隆；留空则创建空工作区</span>
              </div>

              <div className="wz-field">
                <span className="qp-fl">GitHub 身份验证 <span className="opt">可选</span></span>
                <select
                  className="m3-select"
                  aria-label="GitHub 身份验证"
                  style={{ maxWidth: 240 }}
                  value={formState.tokenMode}
                  onChange={(e) => handleTokenModeChange(e.target.value as TokenMode)}
                  disabled={isCreating}
                >
                  <option value="none">无（公共仓库）</option>
                  <option value="stored">已保存的令牌</option>
                  <option value="new">新令牌</option>
                </select>
                <span className="wz-help">只有私有仓库需要。令牌只用于这一次操作，不会显示在页面上。</span>
              </div>

              {formState.tokenMode === 'stored' && (
                <div className="wz-field">
                  <span className="qp-fl">选择已保存的令牌</span>
                  {loadingTokens ? (
                    <span className="wz-help">正在加载已保存的 GitHub 令牌…</span>
                  ) : tokenLoadError ? (
                    <span className="wz-help" role="alert">{tokenLoadError}</span>
                  ) : availableTokens.length === 0 ? (
                    <span className="wz-help">尚未保存 GitHub 令牌，可切换为「新令牌」或在设置中新增。</span>
                  ) : (
                    <select
                      className="m3-select"
                      aria-label="选择已保存的令牌"
                      value={formState.selectedGithubToken}
                      onChange={(e) => updateField('selectedGithubToken', e.target.value)}
                      disabled={isCreating}
                    >
                      <option value="">选择令牌…</option>
                      {availableTokens.map((token) => (
                        <option key={token.id} value={String(token.id)}>
                          {token.credential_name}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              )}

              {formState.tokenMode === 'new' && (
                <div className="wz-field">
                  <span className="qp-fl">新 GitHub 令牌</span>
                  <input
                    type="password"
                    className="tfield"
                    value={formState.newGithubToken}
                    onChange={(e) => updateField('newGithubToken', e.target.value)}
                    placeholder="ghp_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"
                    aria-label="新 GitHub 令牌"
                    disabled={isCreating}
                  />
                </div>
              )}
            </>
          )}

          {error && <span className="wz-help" role="alert">{error}</span>}
        </div>
      )}

      {step === 2 && (
        <div className="wz-2 sup">
          <div className="wz-sec">查看配置</div>
          <div className="wz-review">
            <div className="set-row">
              <span className="ic-l"><Icon id="i-folder" /></span>
              <span className="rt">
                <span className="rn">{workspaceType === 'existing' ? '现有工作区' : '新建工作区'}</span>
                <span className="rs">{formState.workspacePath.trim()}</span>
              </span>
              <Btn variant="text" size="sm" onClick={handleBack} disabled={isCreating}>修改</Btn>
            </div>
            {shouldCloneRepository && (
              <div className="set-row">
                <span className="ic-l"><Icon id="i-github" /></span>
                <span className="rt">
                  <span className="rn">克隆自</span>
                  <span className="rs">{formState.githubUrl.trim()}</span>
                </span>
                <span className={cx('statuschip', authChip.variant)}>{authChip.label}</span>
              </div>
            )}
          </div>
          {isCreating ? (
            <div className="wz-progress" role="status" aria-live="polite">
              <div className="bar" />
              <span className="wz-help">
                {cloneProgress || (shouldCloneRepository ? '正在克隆仓库…' : '正在创建项目…')}
              </span>
            </div>
          ) : (
            <span className="wz-help">
              {shouldCloneRepository
                ? '仓库会克隆到上面的目录；新项目随后以一个星座出现在画布上。'
                : workspaceType === 'existing'
                  ? '现有目录会直接加入项目列表；新项目随后以一个星座出现在画布上。'
                  : '会创建新的空工作区目录；新项目随后以一个星座出现在画布上。'}
            </span>
          )}
          {error && <span className="wz-help" role="alert">{error}</span>}
        </div>
      )}

      <div className="dlg-actions">
        {step === 1 && (
          <span className="sup wz-acts-1">
            <Btn variant="text" data-dlg-close="" disabled={isCreating}>取消</Btn>
            <Btn variant="filled" onClick={handleNext} disabled={isCreating}>下一步<Icon id="i-chev-r" size={16} /></Btn>
          </span>
        )}
        {step === 2 && (
          <span className="sup wz-acts-2">
            <Btn variant="text" onClick={handleBack} disabled={isCreating}><Icon id="i-chev-l" size={16} />返回</Btn>
            <Btn variant="filled" onClick={() => void handleCreate()} disabled={isCreating}><Icon id="i-add" />创建项目</Btn>
          </span>
        )}
      </div>
    </DialogLayer>
  )
}
