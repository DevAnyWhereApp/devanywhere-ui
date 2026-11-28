import { CanvasTopBar } from '@/m3x/shell/CanvasTopBar'
import { ModelMenuAnchor } from '@/m3x/chat/ModelMenuAnchor'
import { ConfirmDialog } from '@/m3x/overlays/ConfirmDialog'

// 每个对账状态在固定装置里长什么样。演示数据取自 SSOT 对应的标记，不是真实数据。

// SSOT L1311–1322：composer 工具条上的模型 chip + 菜单。
// 只渲染这个状态需要的结构：.anchor 的计算样式在 compact 档依赖 .composer / .comp-tools 这两条祖先规则
// （x1r412 的两行工具条），其余工具条内容随第 5 期的 ChatComposer 一起进来。
export const ModelMenuState = () => (
  <div id="l0" className="show">
    <div className="l0-panes">
      <section className="l0pane on" id="pane-chat">
        <div className="chat-scroll" id="chatScroll" />
        <div className="composer" id="composer">
          <div className="comp-top" id="compTop" />
          <div className="inputcard">
            <div className="comp-tools">
              <ModelMenuAnchor
                providerLabel="Claude"
                providerIcon="i-claude"
                models={[
                  { id: 'sonnet-4-5', label: 'claude-sonnet-4-5' },
                  { id: 'opus-4-1', label: 'claude-opus-4-1' },
                  { id: 'haiku-4-5', label: 'claude-haiku-4-5' },
                ]}
                selectedModel="sonnet-4-5"
                efforts={[
                  { id: 'medium', label: 'medium' },
                  { id: 'high', label: 'high' },
                ]}
                selectedEffort="medium"
              />
            </div>
          </div>
        </div>
      </section>
    </div>
  </div>
)

// SSOT L1671–1678：删除会话节点的确认对话框
export const ConfirmState = () => (
  <ConfirmDialog
    id="dlgConfirm"
    open
    ariaLabel="删除确认"
    titleId="confirmTitle"
    title="永久删除此会话节点？"
    body="会话及其历史将从画布移除，此操作不可撤销。"
    cancelLabel="取消"
    confirmLabel="永久删除"
    confirmId="confirmDelete"
  />
)

// SSOT L1107–1116：L2 画布顶栏
export const TopBarState = () => <CanvasTopBar />
