// src/m3x/tests/wizard.test.tsx —— 第 7 期任务 6（= §7.5 任务 7.6）：新建项目向导（C28）。
// 覆盖清单（子计划任务 6 Step 1 原文）：
// 1. DOM 契约逐元素对照 sup-01 L2223–2252（c28-wizard1 与 c28-wizard2 静态中文逐字）；
// 2. 三步推进（类型选择 → 配置校验 → 回看 → 创建，含空路径校验拦截 / 修改返回 / 创建中 .wz-progress / 克隆流进度）；
// 3. 类型卡 radiogroup 语义（role="radiogroup" / role="radio" / .sel / aria-checked 互锁切换）；
// 4. 预选现有工作区入口（initialWorkspaceType="existing"，open 边沿重置、open 期间保输入）；
// 5. 创建成功 → onProjectCreated(project) → onClose；失败 → 错误反馈且不关闭；
// 6. 取消 / [data-dlg-close] / scrim / Esc → onClose，含 DialogLayer 恒挂载关闭还焦；
// 7. #canvas[data-sup] 随步骤切换（step 1 → c28-wizard1，step 2 → c28-wizard2，关闭还原原值含 c24-l2）；
// 8. 复用 FolderBrowser / useGithubTokens 数据流（浏览目录 / 已保存令牌 / 新令牌 / demo 零请求）；
// 9. useCanvasActions.onFabAction('project') 接线到 onNewProject 回调。
import { act, cleanup, fireEvent, render, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'

const mockWorkspaceApi = vi.hoisted(() => ({
  fetchGithubTokenCredentials: vi.fn(),
  browseFilesystemFolders: vi.fn(),
  createFolderInFilesystem: vi.fn(),
  createProjectRequest: vi.fn(),
  cloneWorkspaceWithProgress: vi.fn(),
}))

vi.mock('@/modules/project-creation-wizard/utils/workspaceApi', () => mockWorkspaceApi)

import { FeedbackHost } from '@/m3x/overlays/feedback'
import { WizardDialog, type WizardDialogProps } from '@/m3x/overlays/WizardDialog'
import { useCanvasActions, type CanvasActionsDeps } from '@/m3x/shell/useCanvasActions'

const noop = () => {}

const renderInCanvas = (props: Partial<WizardDialogProps> = {}, initialSup?: string) => {
  const host = document.createElement('div')
  host.id = 'canvas'
  host.setAttribute('data-size', 'expanded')
  if (initialSup) host.setAttribute('data-sup', initialSup)
  document.body.appendChild(host)

  const merged: WizardDialogProps = {
    open: true,
    onClose: noop,
    ...props,
  }
  const view = render(
    <>
      <WizardDialog {...merged} />
      <FeedbackHost />
    </>,
    { container: host },
  )
  return { host, view }
}

beforeEach(() => {
  mockWorkspaceApi.fetchGithubTokenCredentials.mockReset()
  mockWorkspaceApi.browseFilesystemFolders.mockReset()
  mockWorkspaceApi.createFolderInFilesystem.mockReset()
  mockWorkspaceApi.createProjectRequest.mockReset()
  mockWorkspaceApi.cloneWorkspaceWithProgress.mockReset()

  mockWorkspaceApi.fetchGithubTokenCredentials.mockResolvedValue([])
  mockWorkspaceApi.browseFilesystemFolders.mockResolvedValue({ path: '/Users/dev', suggestions: [] })
  mockWorkspaceApi.createFolderInFilesystem.mockResolvedValue('/Users/dev/new-folder')
  mockWorkspaceApi.createProjectRequest.mockResolvedValue({ projectId: 'proj-1', displayName: 'demo' })
  mockWorkspaceApi.cloneWorkspaceWithProgress.mockResolvedValue({ projectId: 'proj-2', displayName: 'cloned' })
})

afterEach(() => {
  const snackClose = document.getElementById('snackClose')
  if (snackClose && document.getElementById('snackbar')?.classList.contains('show')) {
    fireEvent.click(snackClose)
  }
  cleanup()
  document.body.innerHTML = ''
  document.body.style.overflow = ''
})

// ---------------- 1. DOM 契约逐元素对照 sup-01 L2223–2252 ----------------

test('WizardDialog：步骤 1（c28-wizard1）DOM 契约与静态中文逐字对照 sup-01 L2223–2238, L2248', () => {
  const { host } = renderInCanvas({
    demo: {
      step: 1,
      workspaceType: 'new',
      workspacePath: '~/Documents/DevAnyWhereApp/devanywhere-ui',
      githubUrl: '',
      tokenMode: 'none',
    },
  })

  expect(host.getAttribute('data-sup')).toBe('c28-wizard1')
  const layer = document.getElementById('dlgWizard')!
  expect(layer.className).toBe('dialog-layer open')
  const dlg = layer.querySelector('.dlg')!
  expect(dlg.className, '#dlgWizard .dlg 不加 wide，宽度由切片 #dlgWizard .dlg 自管').toBe('dlg')
  expect(dlg.getAttribute('role')).toBe('dialog')
  expect(dlg.getAttribute('aria-modal')).toBe('true')
  expect(dlg.getAttribute('aria-label')).toBe('创建新项目')
  expect(dlg.querySelector('h3')!.textContent).toBe('创建新项目')

  // 三步指示（类型 / 配置 / 确认）
  const steps = [...dlg.querySelectorAll('.wz-steps .ws')]
  expect(steps.length).toBe(3)
  expect(steps.map((s) => [s.getAttribute('data-step'), s.textContent])).toStrictEqual(
    [['1', '1类型'], ['2', '2配置'], ['3', '3确认']],
  )

  // .wz-1 区块 + radiogroup
  const wz1 = dlg.querySelector('.wz-1.sup')!
  expect(wz1, '.wz-1.sup 存在').toBeTruthy()
  expect(dlg.querySelector('.wz-2'), '步骤 1 不渲染 .wz-2').toBeNull()
  const rg = wz1.querySelector('.wz-types[role="radiogroup"]')!
  expect(rg.getAttribute('aria-label')).toBe('工作区类型')
  const radios = [...rg.querySelectorAll<HTMLButtonElement>('.wz-type[role="radio"]')]
  expect(radios.length).toBe(2)
  expect(radios[0].querySelector('.wt-t')!.textContent).toBe('现有工作区')
  expect(radios[0].querySelector('.wt-d')!.textContent).toBe('服务器上已经有这个目录，把它加进项目列表')
  expect(radios[0].getAttribute('aria-checked')).toBe('false')
  expect(radios[0].classList.contains('sel')).toBe(false)
  expect(radios[1].querySelector('.wt-t')!.textContent).toBe('新建工作区')
  expect(radios[1].querySelector('.wt-d')!.textContent).toBe('建一个新目录，可以选择从 GitHub 克隆')
  expect(radios[1].getAttribute('aria-checked')).toBe('true')
  expect(radios[1].classList.contains('sel')).toBe(true)

  // 配置字段
  const pathInput = wz1.querySelector<HTMLInputElement>('input.tfield[aria-label="工作区路径"]')!
  expect(pathInput.value).toBe('~/Documents/DevAnyWhereApp/devanywhere-ui')
  expect(wz1.querySelector('.wz-inrow button')!.textContent).toBe('浏览…')
  const ghInput = wz1.querySelector<HTMLInputElement>('input.tfield[aria-label="GitHub URL"]')!
  expect(ghInput.placeholder).toBe('https://github.com/username/repository')
  const authSel = wz1.querySelector<HTMLSelectElement>('select.m3-select[aria-label="GitHub 身份验证"]')!
  expect(authSel.style.maxWidth).toBe('240px')
  expect([...authSel.options].map((o) => o.textContent)).toStrictEqual(['无（公共仓库）', '已保存的令牌', '新令牌'])

  // 动作条 wz-acts-1
  const acts1 = dlg.querySelector('.dlg-actions .sup.wz-acts-1')!
  expect(acts1).toBeTruthy()
  expect(acts1.querySelector('[data-dlg-close]')!.textContent).toBe('取消')
  expect(acts1.querySelector('.btn-filled')!.textContent).toBe('下一步')
  expect(mockWorkspaceApi.fetchGithubTokenCredentials.mock.calls.length, 'demo 态零网络请求').toBe(0)
})

test('WizardDialog：步骤 2（c28-wizard2）DOM 契约与静态中文逐字对照 sup-01 L2239–2250', () => {
  const { host } = renderInCanvas({
    demo: {
      step: 2,
      workspaceType: 'new',
      workspacePath: '~/Documents/DevAnyWhereApp/devanywhere-ui',
      githubUrl: 'https://github.com/username/repository',
      tokenMode: 'none',
    },
  })

  expect(host.getAttribute('data-sup')).toBe('c28-wizard2')
  const dlg = document.querySelector('#dlgWizard .dlg')!
  expect(dlg.querySelector('.wz-1'), '步骤 2 不渲染 .wz-1').toBeNull()
  const wz2 = dlg.querySelector('.wz-2.sup')!
  expect(wz2).toBeTruthy()
  expect(wz2.querySelector('.wz-sec')!.textContent).toBe('查看配置')

  const rows = [...wz2.querySelectorAll('.wz-review .set-row')]
  expect(rows.length).toBe(2)
  expect(rows[0].querySelector('.rn')!.textContent).toBe('新建工作区')
  expect(rows[0].querySelector('.rs')!.textContent).toBe('~/Documents/DevAnyWhereApp/devanywhere-ui')
  expect(rows[0].querySelector('button')!.textContent).toBe('修改')

  expect(rows[1].querySelector('.rn')!.textContent).toBe('克隆自')
  expect(rows[1].querySelector('.rs')!.textContent).toBe('https://github.com/username/repository')
  expect(rows[1].querySelector('.statuschip.off')!.textContent).toBe('公共仓库')
  expect(wz2.querySelector('.wz-help')!.textContent).toBe('仓库会克隆到上面的目录；新项目随后以一个星座出现在画布上。')

  const acts2 = dlg.querySelector('.dlg-actions .sup.wz-acts-2')!
  expect(acts2).toBeTruthy()
  expect(acts2.querySelector('.btn-text')!.textContent).toBe('返回')
  expect(acts2.querySelector('.btn-filled')!.textContent).toBe('创建项目')
})

// ---------------- 2. radiogroup 语义与预选现有工作区 ----------------

test('WizardDialog：radiogroup 语义（.sel / aria-checked 互锁）与 initialWorkspaceType="existing" 预选', () => {
  const { view } = renderInCanvas({ initialWorkspaceType: 'existing' })
  const radios = () => [...document.querySelectorAll<HTMLButtonElement>('#dlgWizard .wz-type[role="radio"]')]

  // 预选「现有工作区」
  expect(radios()[0].getAttribute('aria-checked')).toBe('true')
  expect(radios()[0].classList.contains('sel')).toBe(true)
  expect(radios()[1].getAttribute('aria-checked')).toBe('false')
  expect(radios()[1].classList.contains('sel')).toBe(false)

  // 切到「新建工作区」
  fireEvent.click(radios()[1])
  expect(radios()[0].getAttribute('aria-checked')).toBe('false')
  expect(radios()[0].classList.contains('sel')).toBe(false)
  expect(radios()[1].getAttribute('aria-checked')).toBe('true')
  expect(radios()[1].classList.contains('sel')).toBe(true)

  // 切回「现有工作区」
  fireEvent.click(radios()[0])
  expect(radios()[0].getAttribute('aria-checked')).toBe('true')
  expect(radios()[0].classList.contains('sel')).toBe(true)
  expect(radios()[1].getAttribute('aria-checked')).toBe('false')

  // 关闭后以 initialWorkspaceType="new" 重开：open 边沿重置回 'new'
  view.rerender(<><WizardDialog open={false} initialWorkspaceType="existing" onClose={noop} /><FeedbackHost /></>)
  view.rerender(<><WizardDialog open initialWorkspaceType="new" onClose={noop} /><FeedbackHost /></>)
  expect(radios()[1].getAttribute('aria-checked'), '重开边沿重置为 new').toBe('true')
})

// ---------------- 3. 三步推进、配置校验、回看、创建成功链 & data-sup 切换 ----------------

test('WizardDialog：三步推进 + 空路径校验拦截 + data-sup 随步骤切换 + 创建成功 → onProjectCreated → onClose', async () => {
  const onClose = vi.fn()
  const onProjectCreated = vi.fn()
  let resolveCreate!: (value: Record<string, unknown>) => void
  mockWorkspaceApi.createProjectRequest.mockImplementation(
    () => new Promise((resolve) => { resolveCreate = resolve }),
  )

  const { host, view } = renderInCanvas({ onClose, onProjectCreated }, 'c24-l2')
  expect(host.getAttribute('data-sup'), '打开步骤 1 设 c28-wizard1').toBe('c28-wizard1')

  // 空路径点「下一步」被校验拦截，停留在步骤 1
  fireEvent.click(document.querySelector('#dlgWizard .wz-acts-1 .btn-filled')!)
  expect(host.getAttribute('data-sup'), '校验失败仍留在步骤 1').toBe('c28-wizard1')
  expect(document.querySelector('#dlgWizard [role="alert"]'), '给出错误提示').toBeTruthy()

  // 填写路径 → 下一步 → 步骤 2（c28-wizard2）
  const pathInput = document.querySelector<HTMLInputElement>('#dlgWizard input[aria-label="工作区路径"]')!
  fireEvent.change(pathInput, { target: { value: '/tmp/my-app' } })
  fireEvent.click(document.querySelector('#dlgWizard .wz-acts-1 .btn-filled')!)
  expect(host.getAttribute('data-sup'), '进入步骤 2 切 c28-wizard2').toBe('c28-wizard2')
  expect(document.querySelector('#dlgWizard .wz-review .rs')!.textContent).toBe('/tmp/my-app')

  // 点「修改」回到步骤 1（切回 c28-wizard1）且保留路径输入
  fireEvent.click(document.querySelector('#dlgWizard .wz-review button')!)
  expect(host.getAttribute('data-sup'), '修改返回步骤 1 切回 c28-wizard1').toBe('c28-wizard1')
  expect(document.querySelector<HTMLInputElement>('#dlgWizard input[aria-label="工作区路径"]')!.value).toBe('/tmp/my-app')

  // 再次推进到步骤 2 → 点「创建项目」→ 显示 .wz-progress → 完成后 onProjectCreated → onClose
  fireEvent.click(document.querySelector('#dlgWizard .wz-acts-1 .btn-filled')!)
  expect(host.getAttribute('data-sup')).toBe('c28-wizard2')
  fireEvent.click(document.querySelector('#dlgWizard .wz-acts-2 .btn-filled')!)
  expect(document.querySelector('#dlgWizard .wz-progress'), '创建中显示 .wz-progress').toBeTruthy()

  await act(async () => {
    resolveCreate({ projectId: 'p-new', displayName: 'my-app' })
  })
  expect(mockWorkspaceApi.createProjectRequest.mock.calls).toStrictEqual([[{ path: '/tmp/my-app' }]])
  expect(onProjectCreated.mock.calls).toStrictEqual([[{ projectId: 'p-new', displayName: 'my-app' }]])
  expect(onClose.mock.calls.length).toBe(1)

  // 关闭后还原原先的 data-sup（c24-l2）
  view.rerender(<><WizardDialog open={false} onClose={onClose} onProjectCreated={onProjectCreated} /><FeedbackHost /></>)
  expect(host.getAttribute('data-sup'), '关闭后还原打开前的 data-sup').toBe('c24-l2')
})

test('WizardDialog：GitHub 克隆流（cloneWorkspaceWithProgress 进度进 .wz-progress，支持已保存令牌与新令牌）', async () => {
  const onClose = vi.fn()
  const onProjectCreated = vi.fn()
  mockWorkspaceApi.fetchGithubTokenCredentials.mockResolvedValue([
    { id: 7, credential_name: 'work-pat', is_active: true },
  ])
  let resolveClone!: (value: Record<string, unknown>) => void
  mockWorkspaceApi.cloneWorkspaceWithProgress.mockImplementation(
    (_params: unknown, handlers: { onProgress: (m: string) => void }) => {
      handlers.onProgress('Receiving objects: 64%')
      return new Promise((resolve) => { resolveClone = resolve })
    },
  )

  renderInCanvas({ onClose, onProjectCreated })
  fireEvent.change(document.querySelector('#dlgWizard input[aria-label="工作区路径"]')!, {
    target: { value: '/tmp/repo-dir' },
  })
  fireEvent.change(document.querySelector('#dlgWizard input[aria-label="GitHub URL"]')!, {
    target: { value: 'https://github.com/acme/repo' },
  })
  fireEvent.change(document.querySelector('#dlgWizard select[aria-label="GitHub 身份验证"]')!, {
    target: { value: 'stored' },
  })

  await waitFor(() => {
    expect(mockWorkspaceApi.fetchGithubTokenCredentials.mock.calls.length).toBe(1)
  })

  fireEvent.click(document.querySelector('#dlgWizard .wz-acts-1 .btn-filled')!)
  const rows = [...document.querySelectorAll('#dlgWizard .wz-review .set-row')]
  expect(rows.length).toBe(2)
  expect(rows[1].querySelector('.rs')!.textContent).toBe('https://github.com/acme/repo')
  expect(rows[1].querySelector('.statuschip')!.textContent!.includes('work-pat')).toBeTruthy()

  fireEvent.click(document.querySelector('#dlgWizard .wz-acts-2 .btn-filled')!)
  expect(document.querySelector('#dlgWizard .wz-progress')!.textContent!.includes('Receiving objects: 64%')).toBeTruthy()

  await act(async () => {
    resolveClone({ projectId: 'p-clone', displayName: 'repo' })
  })
  expect(onProjectCreated.mock.calls.length).toBe(1)
  expect(onClose.mock.calls.length).toBe(1)
})

test('WizardDialog：现有工作区模式忽略 GitHub URL，始终走 createProjectRequest', async () => {
  const onClose = vi.fn()
  const onProjectCreated = vi.fn()
  renderInCanvas({ initialWorkspaceType: 'existing', onClose, onProjectCreated })

  fireEvent.change(document.querySelector('#dlgWizard input[aria-label="工作区路径"]')!, {
    target: { value: '/existing/repo' },
  })
  fireEvent.click(document.querySelector('#dlgWizard .wz-acts-1 .btn-filled')!)
  expect(document.querySelector('#dlgWizard .wz-review .rn')!.textContent).toBe('现有工作区')
  expect(document.querySelectorAll('#dlgWizard .wz-review .set-row').length).toBe(1)

  await act(async () => {
    fireEvent.click(document.querySelector('#dlgWizard .wz-acts-2 .btn-filled')!)
  })
  expect(mockWorkspaceApi.createProjectRequest.mock.calls).toStrictEqual([[{ path: '/existing/repo' }]])
  expect(mockWorkspaceApi.cloneWorkspaceWithProgress.mock.calls.length).toBe(0)
  expect(onClose.mock.calls.length).toBe(1)
})

test('WizardDialog：创建失败时报错（alert + snackbar）且保持打开', async () => {
  const onClose = vi.fn()
  mockWorkspaceApi.createProjectRequest.mockRejectedValue(new Error('Directory not found'))
  renderInCanvas({ onClose })

  fireEvent.change(document.querySelector('#dlgWizard input[aria-label="工作区路径"]')!, {
    target: { value: '/nope' },
  })
  fireEvent.click(document.querySelector('#dlgWizard .wz-acts-1 .btn-filled')!)
  await act(async () => {
    fireEvent.click(document.querySelector('#dlgWizard .wz-acts-2 .btn-filled')!)
  })
  expect(onClose.mock.calls.length).toBe(0)
  expect(document.querySelector('#dlgWizard [role="alert"]')!.textContent).toBe('Directory not found')
  expect(document.getElementById('snackText')!.textContent).toBe('Directory not found')
})

// ---------------- 4. 取消 / data-dlg-close / scrim / Esc 关闭与还焦 ----------------

test('WizardDialog：取消（data-dlg-close）、scrim、Esc 均触发 onClose，关闭后还焦并清 data-sup', () => {
  const trigger = document.createElement('button')
  trigger.textContent = 'open'
  document.body.appendChild(trigger)
  trigger.focus()

  const onClose = vi.fn()
  const { host, view } = renderInCanvas({ onClose })
  expect(host.getAttribute('data-sup')).toBe('c28-wizard1')

  // 取消按钮（data-dlg-close）
  fireEvent.click(document.querySelector('#dlgWizard [data-dlg-close].btn-text')!)
  expect(onClose.mock.calls.length).toBe(1)

  // scrim 点击
  fireEvent.click(document.querySelector('#dlgWizard .dlg-scrim')!)
  expect(onClose.mock.calls.length).toBe(2)

  // Esc（fireEvent 自带 act 包裹：Document 级捕获监听器同步走 onClose）
  fireEvent.keyDown(document.body, { key: 'Escape' })
  expect(onClose.mock.calls.length).toBe(3)

  // 关闭态：DialogLayer 恒挂载还焦 + 清理 data-sup
  view.rerender(<><WizardDialog open={false} onClose={onClose} /><FeedbackHost /></>)
  expect(document.getElementById('dlgWizard')).toBeNull()
  expect(host.getAttribute('data-sup')).toBeNull()
  expect(document.activeElement, '关闭后焦点还给触发元素').toBe(trigger)
})

// ---------------- 5. 目录浏览数据流（browseFilesystemFolders） ----------------

test('WizardDialog：点击「浏览…」走 browseFilesystemFolders 数据流，选中目录回填工作区路径', async () => {
  mockWorkspaceApi.browseFilesystemFolders.mockResolvedValue({
    path: '/Users/dev',
    suggestions: [{ name: 'my-proj', path: '/Users/dev/my-proj' }],
  })
  renderInCanvas()

  fireEvent.click(document.querySelector('#dlgWizard .wz-inrow button')!)
  await waitFor(() => {
    expect(mockWorkspaceApi.browseFilesystemFolders.mock.calls).toStrictEqual([['~']])
  })

  await waitFor(() => {
    expect(document.querySelector('#dlgWizard [data-folder-select="/Users/dev/my-proj"]')).toBeTruthy()
  })
  fireEvent.click(document.querySelector<HTMLButtonElement>('#dlgWizard [data-folder-select="/Users/dev/my-proj"]')!)
  expect(
    document.querySelector<HTMLInputElement>('#dlgWizard input[aria-label="工作区路径"]')!.value,
  ).toBe(
    '/Users/dev/my-proj',
  )
  expect(document.querySelector('#dlgWizard [aria-label="浏览目录"]'), '选择后浏览面板收起').toBeNull()
})

test('WizardDialog：浏览面板打开时按 Esc 只收起面板，不关闭向导', async () => {
  mockWorkspaceApi.browseFilesystemFolders.mockResolvedValue({
    path: '/Users/dev',
    suggestions: [],
  })
  const onClose = vi.fn()
  renderInCanvas({ onClose })

  fireEvent.click(document.querySelector('#dlgWizard .wz-inrow button')!)
  await waitFor(() => {
    expect(document.querySelector('#dlgWizard [aria-label="浏览目录"]')).toBeTruthy()
  })

  // 9b 复盘（12-04 挂死触发点）：DialogLayer 的 Esc 监听在 document 捕获段，裸 dispatchEvent
  // 不经 act，React 不会同步重渲染——断言必落旧 DOM。fireEvent.keyDown 自带 act 包裹。
  fireEvent.keyDown(document.body, { key: 'Escape' })
  expect(document.querySelector('#dlgWizard [aria-label="浏览目录"]'), 'Esc 先收起浏览面板').toBeNull()
  expect(onClose.mock.calls.length, '不关闭整个向导').toBe(0)
  expect(document.querySelector('#dlgWizard .wz-1'), '向导本体仍在步骤 1').toBeTruthy()
})

test('WizardDialog：新令牌模式输入 password 并在克隆时传给 cloneWorkspaceWithProgress', async () => {
  const onClose = vi.fn()
  const onProjectCreated = vi.fn()
  renderInCanvas({ onClose, onProjectCreated })

  fireEvent.change(document.querySelector('#dlgWizard input[aria-label="工作区路径"]')!, {
    target: { value: '/tmp/priv-repo' },
  })
  fireEvent.change(document.querySelector('#dlgWizard input[aria-label="GitHub URL"]')!, {
    target: { value: 'https://github.com/acme/private' },
  })
  fireEvent.change(document.querySelector('#dlgWizard select[aria-label="GitHub 身份验证"]')!, {
    target: { value: 'new' },
  })
  const tokenInput = document.querySelector<HTMLInputElement>('#dlgWizard input[aria-label="新 GitHub 令牌"]')!
  expect(tokenInput.type).toBe('password')
  fireEvent.change(tokenInput, { target: { value: 'ghp_secret123' } })

  fireEvent.click(document.querySelector('#dlgWizard .wz-acts-1 .btn-filled')!)
  expect(document.querySelector('#dlgWizard .statuschip.ok')!.textContent).toBe('新令牌')

  await act(async () => {
    fireEvent.click(document.querySelector('#dlgWizard .wz-acts-2 .btn-filled')!)
  })
  expect(mockWorkspaceApi.cloneWorkspaceWithProgress.mock.calls.length).toBe(1)
  expect(mockWorkspaceApi.cloneWorkspaceWithProgress.mock.calls[0][0]).toStrictEqual({
    workspacePath: '/tmp/priv-repo',
    githubUrl: 'https://github.com/acme/private',
    tokenMode: 'new',
    selectedGithubToken: '',
    newGithubToken: 'ghp_secret123',
  })
  expect(onProjectCreated.mock.calls.length).toBe(1)
  expect(onClose.mock.calls.length).toBe(1)
})

// ---------------- 6. useCanvasActions.onFabAction('project') 接线 ----------------

test('useCanvasActions：onFabAction("project") 调用注入的 onNewProject 回调', () => {
  const onNewProject = vi.fn()
  let captured: ReturnType<typeof useCanvasActions> | null = null
  const Probe = () => {
    const deps: CanvasActionsDeps = {
      constellations: [],
      route: { name: 'canvas' },
      projects: [],
      api: { deleteSession: async () => new Response() },
      createSession: async () => ({ ok: true, sessionId: 's1' }),
      registerSession: noop,
      onSessionDeleted: noop,
      notify: noop,
      loadLayout: () => ({ nodes: {}, projects: {} }),
      saveLayout: noop,
      onNewProject,
    }
    captured = useCanvasActions(deps)
    return null
  }
  render(<Probe />)
  captured!.onFabAction('project')
  expect(onNewProject.mock.calls.length).toBe(1)
})
