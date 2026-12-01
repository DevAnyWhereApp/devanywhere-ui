import type { MouseEventHandler, ReactNode } from 'react'

import { Anchor, Menu, MenuItem, MenuLabel, MenuSeparator } from '@/m3x/ui/Menu'
import { Icon } from '@/m3x/ui/Icon'

export type ModelOption = { id: string; label: string }
export type EffortOption = { id: string; label: string }

type ModelMenuAnchorProps = {
  providerLabel: string      // 'Claude'
  providerIcon: string       // 'i-claude'
  models: ModelOption[]
  selectedModel: string
  efforts: EffortOption[]
  selectedEffort: string
  open?: boolean
  onSelectModel?: (id: string) => void
  onSelectEffort?: (id: string) => void
  labels?: { model: ReactNode; chipTitle: string; effort: ReactNode }
  /** 任务 5.7 追加（只加 props，不改既有渲染）：chip 点击透传——Composer 接 anchorToggle 的
      class-即-状态开合（.menu.open 约定，Esc ① 可关）。缺省 undefined 时与第 2 期行为一致。 */
  onChipClick?: MouseEventHandler<HTMLButtonElement>
}

// composer 工具条上的模型 chip + 菜单（SSOT L1311–1322）。纯展示：模型与推理力度的数据、选择与开合都由容器给。
// chip 上显示的是短名（data-model 的值），菜单项里是完整名——照设计稿。
export const ModelMenuAnchor = ({
  providerLabel, providerIcon, models, selectedModel, efforts, selectedEffort, open,
  onSelectModel, onSelectEffort, onChipClick,
  labels = { model: <>模型（Provider：{providerLabel}）</>, chipTitle: '模型', effort: '推理力度' },
}: ModelMenuAnchorProps) => (
  <Anchor>
    <button type="button" className="tchip ton" id="modelChip" aria-expanded={open} title={labels.chipTitle} onClick={onChipClick}>
      <Icon id={providerIcon} size={16} />
      <span id="modelChipTxt">{selectedModel}</span>
      <Icon id="i-down" size={14} />
    </button>
    <Menu id="modelMenu" open={open} up right>
      <MenuLabel>{labels.model}</MenuLabel>
      {models.map((model) => (
        <MenuItem key={model.id} checkable icon={providerIcon} selected={model.id === selectedModel}
          data-model={model.id} onClick={() => onSelectModel?.(model.id)}>
          {model.label}
        </MenuItem>
      ))}
      <MenuSeparator />
      <MenuLabel>{labels.effort}</MenuLabel>
      {efforts.map((effort) => (
        <MenuItem key={effort.id} checkable icon="i-bolt" selected={effort.id === selectedEffort}
          data-effort={effort.id} onClick={() => onSelectEffort?.(effort.id)}>
          {effort.label}
        </MenuItem>
      ))}
    </Menu>
  </Anchor>
)
