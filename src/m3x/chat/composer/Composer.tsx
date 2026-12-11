// src/m3x/chat/composer/Composer.tsx —— Composer 全套的组装根（任务 5.7）。SSOT
// design-X1-refine-412.html L1259–1340 的 DOM 契约：.composer#composer = comp-top#compTop 插槽
// （排队卡/权限卡/附件行由任务 5.4/5.5 的组件经 compTop prop 挂入）+ inputcard（textarea#ta +
// comp-tools）。comp-tools 顺序照 SSOT L1282–1337：splitbtn、slash anchor、btnAttach、tokenChip、
// model anchor（第 2 期 ModelMenuAnchor 复用，只追加 onChipClick prop）、perm anchor、gap——
// compact 两行布局由切片 s21 的 order 规则（L954–963）按此 DOM 序重排，组件零内联布局样式。
//
// 逻辑层纪律（Global Constraints / Review Focus 2）：useChatComposerState 的键盘规则
// （1453–1508 handleKeyDown：Tab 循环权限模式、Ctrl/Cmd+Enter、Shift+Enter、输入法守卫）原样接出
// ——组件只把 onTextareaKeyDown 挂到 #ta 上，不复制/不改写规则；textarea 的受控值/回调全部由
// 接线层（任务 9 的产品入口 / 固定装置）从 hook 返回值透传。菜单开合是 class-即-状态
// （.menu.open 约定，anchorToggle；Esc ① 可关）；chips 的回调只派发语义键（snack/dlg 归接线层
// ——PermCard 纪律）。SSOT L2591–2593 的 document closer（点 .anchor 外全关）随挂载装/卸。
import { useEffect } from 'react'
import type {
  ChangeEvent,
  ClipboardEvent,
  FormEvent,
  HTMLAttributes,
  MouseEvent,
  ReactNode,
  RefObject,
} from 'react'
// （RefObject<HTMLTextAreaElement>：hook 的 useRef<HTMLTextAreaElement>(null) 返回类型同款）

import { closeAllAnchorMenus, closeAnchorMenu, toggleAnchorMenu } from '@/m3x/chat/composer/anchorToggle'
import { AttachChip } from '@/m3x/chat/composer/AttachChip'
import { PermMenu } from '@/m3x/chat/composer/PermMenu'
import { SlashMenu, type SlashCommandChoice } from '@/m3x/chat/composer/SlashMenu'
import { SplitSend } from '@/m3x/chat/composer/SplitSend'
import { TokenChip } from '@/m3x/chat/composer/TokenChip'
import { ModelMenuAnchor, type EffortOption, type ModelOption } from '@/m3x/chat/ModelMenuAnchor'

// SSOT 静态演示词表（L1316–1326 逐字）；接线层传真实 providerModelCatalog。
// 数组类型随 ModelMenuAnchor 的既有 props（ModelOption[]，不放宽共享组件的类型）。
const DEMO_MODELS: ModelOption[] = [
  { id: 'sonnet-4-5', label: 'claude-sonnet-4-5' },
  { id: 'opus-4-1', label: 'claude-opus-4-1' },
  { id: 'haiku-4-5', label: 'claude-haiku-4-5' },
]
const DEMO_EFFORTS: EffortOption[] = [
  { id: 'medium', label: 'medium' },
  { id: 'high', label: 'high' },
]

type ComposerProps = {
  /** .composer 首孩子浮层（W1-e 小批③：C16 滚动到底浮钮——fixture Batch10dDemoComposer 同位，
      .c16-scroll-wrap 的绝对定位锚 = .composer 的 position:relative）。缺省空。 */
  topFloat?: ReactNode
  /** comp-top 插槽（SSOT L1260–1277）：排队卡/转向/权限卡/附件行由调用方组装。缺省空。 */
  compTop?: ReactNode
  /** C14 弹层槽（W1-e 小批③）：.c14-input-anchor 内、.inputcard 之前——sup-01 迁入段孩子序同位
      （提及/历史两弹层；互斥由调用方保证）。缺省空。 */
  assistMenus?: ReactNode
  /** C14 输入区替位槽（W1-e 小批③）：.inputcard 内、#ta 之后（sup-01 迁入段同位——历史徽标；
      提及镜面是静态演示句式，产品不挂，见 SessionChatPane 头注）。缺省空。 */
  assistInline?: ReactNode
  /** #ta 受控值（接线层透传 hook 的 input；缺省 undefined = 非受控，SSOT 静态形态）。 */
  input?: string
  /** #ta 的 ref（hook 的 textareaRef 原样：useRef<HTMLTextAreaElement>(null)）。 */
  textareaRef?: RefObject<HTMLTextAreaElement>
  /** placeholder（SSOT L1281 逐字为缺省；接线层传 i18n 文案）。 */
  placeholder?: string
  /** useChatComposerState 的 handleKeyDown 原样挂到 #ta——键盘四条的唯一入口（禁复制/改写）。 */
  onTextareaKeyDown?: (event: ReactKeyboardEvent) => void
  /** hook 的 handleInputChange / handleTextareaInput / handleTextareaClick / handlePaste 原样透传。 */
  onInputChange?: (event: ChangeEvent<HTMLTextAreaElement>) => void
  onTextareaInput?: (event: FormEvent<HTMLTextAreaElement>) => void
  onTextareaClick?: (event: MouseEvent<HTMLTextAreaElement>) => void
  onTextareaPaste?: (event: ClipboardEvent<HTMLTextAreaElement>) => void
  /** react-dropzone 的 getInputProps() 等额外 textarea 属性（任务 9 接线入口；先展开——
      契约属性（id/name/placeholder/aria-label）与其后的 hook 事件接线都在展开序之后，
      外部传入的同名键不覆盖（批 5 评审 P3-1：原「后展开、不覆盖契约 id」的写法实际可
      覆盖契约 id，展开序调到契约属性之前，注释与实现一致化）。 */
  textareaProps?: HTMLAttributes<HTMLTextAreaElement>
  // —— splitbtn（发送 + 定时） ——
  sendLabel?: string
  scheduleLabel?: string
  scheduleMenuLabel?: string
  onSend?: () => void
  onPickSchedule?: (sched: string) => void
  // —— 斜杠 ——
  slashCount?: string
  /** 菜单项词表（W1-d：接线层传真实命令表——useSlashCommands 的 filteredCommands 同源映射；
      缺省 undefined = SSOT 静态演示 12 项，固定装置不受影响）。 */
  slashCommands?: ReadonlyArray<SlashCommandChoice>
  onPickCommand?: (command: { label: string; sub: string; cost?: boolean }) => void
  // —— 附件 / Token ——
  onAttachPicker?: () => void
  tokenLabel?: string
  tokenTitle?: string
  onShowCost?: () => void
  // —— 模型（ModelMenuAnchor 复用）——
  providerLabel?: string
  providerIcon?: string
  models?: ModelOption[]
  selectedModel?: string
  efforts?: EffortOption[]
  selectedEffort?: string
  onSelectModel?: (id: string) => void
  onSelectEffort?: (id: string) => void
  // —— 权限模式 ——
  permissionMode?: string
  permModes?: ReadonlyArray<string>
  onSelectMode?: (mode: string) => void
}

// React.KeyboardEvent 的类型别名（避免与 DOM KeyboardEvent 混淆）。
type ReactKeyboardEvent = Parameters<NonNullable<HTMLAttributes<HTMLTextAreaElement>['onKeyDown']>>[0]

export const Composer = ({
  topFloat,
  compTop,
  assistMenus,
  assistInline,
  input,
  textareaRef,
  placeholder = '继续这个会话…（空输入点发送 = 演示回合）',
  onTextareaKeyDown,
  onInputChange,
  onTextareaInput,
  onTextareaClick,
  onTextareaPaste,
  textareaProps,
  sendLabel,
  scheduleLabel,
  scheduleMenuLabel,
  onSend,
  onPickSchedule,
  slashCount,
  slashCommands,
  onPickCommand,
  onAttachPicker,
  tokenLabel,
  tokenTitle,
  onShowCost,
  providerLabel = 'Claude',
  providerIcon = 'i-claude',
  models = DEMO_MODELS,
  selectedModel = 'sonnet-4-5',
  efforts = DEMO_EFFORTS,
  selectedEffort = 'medium',
  onSelectModel,
  onSelectEffort,
  permissionMode,
  permModes,
  onSelectMode,
}: ComposerProps) => {
  // SSOT L2591–2593：点 .anchor 外（document 级）关闭全部打开的菜单（class-即-状态收尾）。
  useEffect(() => {
    document.addEventListener('click', closeAllAnchorMenus)
    return () => document.removeEventListener('click', closeAllAnchorMenus)
  }, [])

  return (
    <div className="composer" id="composer">
      {topFloat}
      <div className="comp-top" id="compTop">{compTop}</div>
      {/* sup-01 集成措施容器（批 10d：C14 两弹层的定位锚，常显、无 data-sup 门控——GATE-RECORD
          「批 10d 收口」P1-1 的撤除条件即「C14 产品接线批落进产品 Composer」，本批落地；包裹层
          position:relative;width:100% 对既有布局零几何影响，states.ts c24-chat/c24-transcript/
          c02-picker/c22-×3 的 interact 解包两侧对称执行，App 侧自此不再是 guard no-op）。 */}
      <div className="c14-input-anchor">
        {assistMenus}
        <div className="inputcard">
          <textarea
            {...textareaProps}
            id="ta"
            name="chatInput"
            placeholder={placeholder}
            aria-label="消息输入"
            value={input}
            ref={textareaRef}
            onChange={onInputChange}
            onKeyDown={onTextareaKeyDown}
            onInput={onTextareaInput}
            onClick={onTextareaClick}
            onPaste={onTextareaPaste}
          />
          {assistInline}
          <div className="comp-tools">
            <SplitSend
              sendLabel={sendLabel}
              scheduleLabel={scheduleLabel}
              menuLabel={scheduleMenuLabel}
              onSend={onSend}
              onPickSchedule={onPickSchedule}
            />
            <SlashMenu count={slashCount} commands={slashCommands} onPickCommand={onPickCommand} />
            <AttachChip onAttachPicker={onAttachPicker} />
            <TokenChip label={tokenLabel} title={tokenTitle} onShowCost={onShowCost} />
            <ModelMenuAnchor
              providerLabel={providerLabel}
              providerIcon={providerIcon}
              models={models}
              selectedModel={selectedModel}
              efforts={efforts}
              selectedEffort={selectedEffort}
              open={false}
              onChipClick={toggleAnchorMenu}
              onSelectModel={(id) => {
                // SSOT L2564：选模型后关菜单（effort 不关——L2569 只换 sel）
                closeAnchorMenu(document.getElementById('modelMenu'))
                onSelectModel?.(id)
              }}
              onSelectEffort={onSelectEffort}
            />
            <PermMenu
              mode={permissionMode}
              modes={permModes}
              onSelectMode={onSelectMode}
            />
            <span className="gap" />
          </div>
        </div>
      </div>
    </div>
  )
}
