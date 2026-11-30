// src/m3x/chat/ProviderPicker.tsx —— C02 空会话的模型 / Provider 选择器（任务 5.2 的入口结构）。
// DOM 逐字等于补稿 design-X1-412-sup-01.html L1544–1561（.sup.sup-picker > .pk…），静态中文
// 逐字取自补稿；样式全部来自切片 s22-sup.css（.sup 元素默认不显示，由 #canvas[data-sup=
// "c02-picker"] 放出——PROP-007 机制）。Provider 的选择逻辑（ProviderSelectionEmptyState 的
// 分支语义）随补稿评审后的接线任务接上；本组件先立对账载体。
import { Icon } from '@/m3x/ui/Icon'

// sprite 里只有 claude / zcode 两个 Provider 图标；其余用首字母方块占位（同 SSOT 的回退规则，
// 补稿 L1548–1551 的 .mg 静态标记原样保留）。
const PROVIDERS: ReadonlyArray<{ id: string; label: string; icon?: string; monogram?: string }> = [
  { id: 'claude', label: 'Claude', icon: 'i-claude' },
  { id: 'zcode', label: 'ZCode', icon: 'i-zcode' },
  { id: 'codex', label: 'Codex', monogram: 'Cx' },
  { id: 'cursor', label: 'Cursor', monogram: 'Cu' },
  { id: 'kimi', label: 'Kimi', monogram: 'K' },
  { id: 'opencode', label: 'OpenCode', monogram: 'OC' },
]

const MODELS: ReadonlyArray<{ id: string; sub: string; selected?: boolean }> = [
  { id: 'claude-sonnet-4-5', sub: '默认 · 均衡', selected: true },
  { id: 'claude-opus-4-1', sub: '最强 · 较慢' },
  { id: 'claude-haiku-4-5', sub: '最快 · 轻任务' },
]

export function ProviderPicker() {
  return (
    <div className="sup sup-picker">
      <div className="pk" role="region" aria-label="选择模型">
        <div className="pk-head">
          <div className="pk-ava"><Icon id="i-sparkles" /></div>
          <div style={{ minWidth: 0 }}>
            <div className="pk-t">选一个模型，开始对话</div>
            <div className="pk-d">新会话还没有模型。先选 Provider，再选它下面的模型；选好就记住，下次不用再选。</div>
          </div>
        </div>
        <div className="pk-provs" role="tablist" aria-label="Provider">
          {PROVIDERS.map((provider, index) => (
            <button
              key={provider.id}
              className={index === 0 ? 'pk-prov on' : 'pk-prov'}
              role="tab"
              aria-selected={index === 0}
            >
              {provider.icon ? <Icon id={provider.icon} size={18} /> : <span className="mg">{provider.monogram}</span>}
              {provider.label}
            </button>
          ))}
        </div>
        <div className="pk-models" role="listbox" aria-label="Claude 的模型">
          {MODELS.map((model) => (
            <button
              key={model.id}
              className={model.selected ? 'mi sel' : 'mi'}
              role="option"
              aria-selected={Boolean(model.selected)}
              tabIndex={-1}
            >
              <Icon id="i-claude" />
              <span className="mi-t">{model.id}<span className="mi-sub">{model.sub}</span></span>
              <Icon id="i-check" className="ck" />
            </button>
          ))}
        </div>
        <div className="pk-foot">
          <button className="btn btn-text sm"><Icon id="i-add" size={16} />添加自定义模型</button>
          <span className="t-body-s">模型库 · 设置 → 智能体</span>
        </div>
      </div>
    </div>
  )
}
