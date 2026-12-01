// src/m3x/chat/composer/SlashMenu.tsx —— 斜杠命令 chip + 菜单（任务 5.7）。SSOT L1296–1311 的
// DOM 契约：tchip#btnSlash（i-slash + nbadge 12 + aria「斜杠命令」逐字）+ menu up#slashMenu
// （menu-label「斜杠命令 · 12」+ 12 项 mi：i-slash 图标 + mi-t 命令名 + mi-sub 说明，/cost 带
// data-cost）。菜单数据是 SSOT 静态演示词表（模块私有常量——组件文件只导出组件，
// react(only-export-components)）；点 mi 关菜单 + 回调带 {label, sub, cost}（/cost 开 dlgCost
// 是任务 8 的接线、snack 示意归接线层——SSOT L2555–2558 的语义键）。开合走 .menu.open 约定。
import { closeAnchorMenu, toggleAnchorMenu } from '@/m3x/chat/composer/anchorToggle'
import { Menu, MenuLabel } from '@/m3x/ui/Menu'
import { Icon } from '@/m3x/ui/Icon'

export type SlashCommandChoice = { label: string; sub: string; cost?: boolean }

// SSOT L1299–1310 逐字（/cost 项带 data-cost——任务 8 的 ov.cost 开入口语义键）。
const SLASH_COMMANDS: ReadonlyArray<SlashCommandChoice> = [
  { label: '/compact', sub: '压缩上下文' },
  { label: '/model', sub: '切换模型' },
  { label: '/cost', sub: '本会话用量与费用', cost: true },
  { label: '/status', sub: '连接与版本' },
  { label: '/help', sub: '全部命令' },
  { label: '/init', sub: '初始化项目记忆' },
  { label: '/review', sub: '评审当前变更' },
  { label: '/memory', sub: '项目记忆' },
  { label: '/mcp', sub: 'MCP 服务器' },
  { label: '/agents', sub: '子智能体' },
  { label: '/hooks', sub: '生命周期钩子' },
  { label: '/pr-comments', sub: '拉取 PR 评论' },
]

type SlashMenuProps = {
  /** nbadge 与 menu-label 的命令数（SSOT 静态演示 = 12；接线层可传真实 slashCommandsCount）。 */
  count?: string
  /** btnSlash 的 aria-label（SSOT L1297 逐字）。 */
  ariaLabel?: string
  /** 菜单项词表（缺省 SSOT 演示 12 项）。 */
  commands?: ReadonlyArray<SlashCommandChoice>
  /** mi 点击，带命令语义（cost=true 即 SSOT 的 data-cost：开 #dlgCost 归任务 8 的接线）。 */
  onPickCommand?: (command: SlashCommandChoice) => void
}

export const SlashMenu = ({
  count = '12',
  ariaLabel = '斜杠命令',
  commands = SLASH_COMMANDS,
  onPickCommand,
}: SlashMenuProps) => (
  <div className="anchor">
    <button className="tchip" id="btnSlash" aria-expanded={false} aria-label={ariaLabel} onClick={toggleAnchorMenu}>
      <Icon id="i-slash" />
      <span className="nbadge">{count}</span>
    </button>
    <Menu id="slashMenu" up>
      <MenuLabel>{`斜杠命令 · ${count}`}</MenuLabel>
      {commands.map(({ label, sub, cost }) => (
        <button
          key={label}
          className="mi"
          data-cost={cost ? '' : undefined}
          onClick={(event) => {
            closeAnchorMenu(event.currentTarget.closest('.menu'))
            onPickCommand?.({ label, sub, cost })
          }}
        >
          <Icon id="i-slash" />
          <span className="mi-t">{label}<span className="mi-sub">{sub}</span></span>
        </button>
      ))}
    </Menu>
  </div>
)
