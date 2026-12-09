// src/m3x/chat/ProviderPicker.tsx —— C02 空会话的模型 / Provider 选择器（任务 5.2 的入口结构）。
// DOM 逐字等于补稿 design-X1-412-sup-01.html L1544–1561（.sup.sup-picker > .pk…），静态中文
// 逐字取自补稿；样式全部来自切片 s22-sup.css（.sup 元素默认不显示，由 #canvas[data-sup=
// "c02-picker"] 放出——PROP-007 机制）。W1-d（2026-12-10）接选择逻辑：可选 props 缺省 undefined
// = SSOT 静态演示形态（固定装置/对账零变化，QueueCard 的 withQCard opt-out 同款手法）；产品传
// 真实目录（providerModelCatalog）与选择链（旧壳 ProviderSelectionEmptyState 的 handleModelSelect
// 分支语义：tab = 浏览、模型行 = setProvider + writeSelectedProvider + selectProviderModel 提交）。
// 添加自定义模型钮无产品目标（c03-modellib 未接，同议程⑳㉑「无设计归宿的控件」族，归 R3 裁）。
import { useState } from 'react'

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

const MODELS: ReadonlyArray<{ id: string; label: string; sub: string; selected?: boolean }> = [
  { id: 'claude-sonnet-4-5', label: 'claude-sonnet-4-5', sub: '默认 · 均衡', selected: true },
  { id: 'claude-opus-4-1', label: 'claude-opus-4-1', sub: '最强 · 较慢' },
  { id: 'claude-haiku-4-5', label: 'claude-haiku-4-5', sub: '最快 · 轻任务' },
]

type PickerModelRow = { id: string; label: string; sub?: string; selected?: boolean }

type ProviderPickerProps = {
  /** 当前 provider（产品接线：useChatProviderState 的 provider；缺省 = 首个 tab 亮，SSOT 静态形态）。
      tab 点击只换本组件内浏览的 provider（不提交会话），模型行点击才提交（旧壳分支语义）。 */
  activeProvider?: string
  /** 各 provider 的真实模型行（useChatProviderState 的 providerModelCatalog 映射；缺省 undefined
      = SSOT 演示三行）。目录未覆盖的 provider 行如实空。 */
  modelsByProvider?: ReadonlyArray<{ provider: string; models: ReadonlyArray<PickerModelRow> }>
  /** 当前选中模型（currentProviderModel——真实选中态亮 .sel）。 */
  selectedModel?: string
  /** 模型行点击（接线层提交：setProvider + writeSelectedProvider + selectProviderModel——带行
      所属的 provider id，旧壳 handleModelSelect 同语义）。 */
  onPickModel?: (modelId: string, providerId: string) => void
}

export function ProviderPicker({ activeProvider, modelsByProvider, selectedModel, onPickModel }: ProviderPickerProps) {
  // 浏览中的 provider tab（本组件内状态——tab 切换不提交会话；初值随产品的当前 provider）。
  const [tab, setTab] = useState(activeProvider ?? PROVIDERS[0].id)
  const realRows = modelsByProvider?.find((entry) => entry.provider === tab)?.models
  // 产品模式（modelsByProvider 在场）：目录未覆盖的 provider 如实空，不回落演示词表；
  // 缺省（固定装置）保持 SSOT 演示三行。
  const rows: ReadonlyArray<PickerModelRow> = modelsByProvider ? (realRows ?? []) : MODELS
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
          {PROVIDERS.map((provider) => (
            <button
              key={provider.id}
              className={provider.id === tab ? 'pk-prov on' : 'pk-prov'}
              role="tab"
              aria-selected={provider.id === tab}
              onClick={() => setTab(provider.id)}
            >
              {provider.icon ? <Icon id={provider.icon} size={18} /> : <span className="mg">{provider.monogram}</span>}
              {provider.label}
            </button>
          ))}
        </div>
        <div className="pk-models" role="listbox" aria-label="Claude 的模型">
          {rows.map((model) => (
            <button
              key={model.id}
              className={!realRows && model.selected ? 'mi sel' : selectedModel === model.id ? 'mi sel' : 'mi'}
              role="option"
              aria-selected={!realRows ? Boolean(model.selected) : selectedModel === model.id}
              tabIndex={-1}
              onClick={onPickModel ? () => onPickModel(model.id, tab) : undefined}
            >
              <Icon id="i-claude" />
              <span className="mi-t">{model.label}{realRows ? null : <span className="mi-sub">{model.sub}</span>}</span>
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
