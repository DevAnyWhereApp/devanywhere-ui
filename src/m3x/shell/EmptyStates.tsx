// src/m3x/shell/EmptyStates.tsx —— C24 四个空态（任务 8）。DOM 逐元素等于补稿件
// design-X1-412-sup-01 对应标记（.sup-empty-canvas / .sup-empty-sess / .sup-empty-chat /
// .sup-empty-transcript 及其内部，L1434-1442 / L1488-1496 / L1523-1531 / L1532-1541），
// 静态中文逐字取自补稿件；类名沿用补稿件的，不改名。样式全部来自切片 s22-sup.css
// （默认不显示，由 #canvas[data-sup="…"] 按状态放出——见 supState.ts）。
// 动作接线（补充说明 §1.2）：能接的接到导航引擎 / 任务 5 的回调上（新建会话 → 新建会话流程、
// 返回画布 → toCanvas(false)）；新建项目向导 / 添加现有工作区已接 openWizard（第 7 期任务 7.6，
// C24「添加现有工作区」并入向导第一步并预选），「查看已归档」仍是回调占位（随 p7 批 8b）。
// 转录区（#transcript / .chat-scroll）属于第 5 期：EmptySessionMissing 已随任务 5.9 进产品
// （ChatPane 的 sessionMissing 分支）；EmptyTranscript 随 Chat 产品接线批 W1-d（2026-12-10）
// 进产品——ChatPane 的 emptyTranscript 槽（空转录会话的本体卡；可见性仍由
// #canvas[data-sup="c24-transcript"] 的切片规则放出，与固定装置同机制）。三枚起手建议随
// onPickSuggestion 接 composer 的既有 setInput 出口（组件头注「点击行为随 composer 进来」的
// 落法）；缺省 undefined 维持静态演示形态（固定装置零变化）。
import { Icon } from '@/m3x/ui/Icon'

// sup-01 L1434-1442：画布上还没有项目——一个空星座，把人引向「新建项目」
export function EmptyCanvas({ onNewProject, onAddWorkspace }: {
  onNewProject?: () => void
  onAddWorkspace?: () => void
}) {
  return (
    <div className="sup empty sup-empty-canvas" role="status">
      <div className="e-ic"><Icon id="i-layers" /></div>
      <div className="e-t">画布还是空的</div>
      <div className="e-d">新建一个项目。之后，会话与工具都会以节点的形式出现在这张画布上。</div>
      <div className="e-acts">
        <button className="btn btn-filled" onClick={onNewProject}><Icon id="i-add" />新建项目</button>
        <button className="btn btn-outlined" onClick={onAddWorkspace}><Icon id="i-folder-open" />添加现有工作区</button>
      </div>
      <span className="e-k"><span className="kbd">⌘K</span> 随时搜索与跳转</span>
    </div>
  )
}

// sup-01 L1488-1496：项目下还没有会话——「新建会话」接任务 5 的新建会话流程
export function EmptySessions({ onNewSession }: { onNewSession?: () => void }) {
  return (
    <div className="sup empty sup-empty-sess" role="status">
      <div className="e-ic"><Icon id="i-chat" /></div>
      <div className="e-t">这个项目还没有会话</div>
      <div className="e-d">新建一个会话节点，它会在星座里安家；需要常驻的命令行就加 CLI 工具节点。</div>
      <div className="e-acts">
        <button className="btn btn-filled" onClick={onNewSession}><Icon id="i-add" />新建会话</button>
      </div>
      <span className="e-k"><span className="kbd">⌘K</span> 随时搜索与跳转</span>
    </div>
  )
}

// sup-01 L1523-1531：会话不存在（/session/:id 查不到）——「返回画布」接导航引擎
export function EmptySessionMissing({ onBackToCanvas, onViewArchived }: {
  onBackToCanvas?: () => void
  onViewArchived?: () => void
}) {
  return (
    <div className="sup empty chat-empty sup-empty-chat" role="status">
      <div className="e-ic"><Icon id="i-search" /></div>
      <div className="e-t">找不到这个会话</div>
      <div className="e-d">它可能已被删除或归档。已归档的会话可以在 ⌘K 的「已归档」里找回。</div>
      <div className="e-acts">
        <button className="btn btn-filled" onClick={onBackToCanvas}><Icon id="i-layers" />返回画布</button>
        <button className="btn btn-outlined" onClick={onViewArchived}><Icon id="i-archive" />查看已归档</button>
      </div>
    </div>
  )
}

// sup-01 L1532-1541：转录为空（会话存在、0 条消息）。注意：补稿件里这个块没有 role="status"，
// 原样保留。三枚起手建议 = composer 的填充入口（onPickSuggestion → 既有 setInput；W1-d），
// 缺省不挂回调时维持静态演示形态（固定装置 DOM 零变化）。
export function EmptyTranscript({ onPickSuggestion }: { onPickSuggestion?: (text: string) => void }) {
  return (
    <div className="sup empty chat-empty sup-empty-transcript">
      <div className="e-ic"><Icon id="i-sparkles" /></div>
      <div className="e-t">开始新会话</div>
      <div className="e-d">描述你想做的事，或从下面的建议起手。</div>
      <div className="sugg" aria-label="建议">
        <button onClick={onPickSuggestion ? () => onPickSuggestion('梳理这个模块的结构') : undefined}>
          <Icon id="i-checklist" />梳理这个模块的结构
        </button>
        <button onClick={onPickSuggestion ? () => onPickSuggestion('找一个性能瓶颈') : undefined}>
          <Icon id="i-bolt" />找一个性能瓶颈
        </button>
        <button onClick={onPickSuggestion ? () => onPickSuggestion('为最近的改动补测试') : undefined}>
          <Icon id="i-edit" />为最近的改动补测试
        </button>
      </div>
    </div>
  )
}
