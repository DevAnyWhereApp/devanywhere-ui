// src/m3x/chat/MsgActions.tsx —— msg-ai 行尾的消息动作（任务 5.8）。SSOT L1193–1194 逐字契约：
// .msg-actions 两钮 data-copy="md"/"text"（title/aria「复制 Markdown」/「复制纯文本」，icon
// i-copy/i-check——text 钮的 i-check 是 SSOT 原样）。复制语义来自 bindTranscript 的 copy JS
// （L2430–2432）与 MessageCopyControl 的复制/格式逻辑（copied 态 2s 超时、格式选择）：
//   - 复制成功 → 按钮进 copied 态：title/aria 换 SSOT snack 文案逐字（「已复制 Markdown」/
//     「已复制纯文本」，L2431）、icon 换 #i-check（MessageCopyControl 同款语义），2s 复位；
//     失败（copyTextToClipboard=false）不动。
//   - copy-seg 格式段（SSOT CSS L304–305 的 .copy-seg / .copy-seg.show 是唯一契约，静态标记
//     无实例）：formatPicker 启用时加一枚「选择复制格式」入口（文案 = 产品 i18n zh
//     copyMessage.selectFormat 逐字），段开时条件渲染 .copy-seg.show（静息 DOM 不变——l0.chat
//     的 W1 骨架两侧逐树相等），两格式选项（产品 i18n zh copyAsMarkdown/copyAsText 逐字）
//     选即复制对应载荷并关段；段外 mousedown 关段（MessageCopyControl 同款）。固定装置与
//     parity 不传 formatPicker = SSOT 静息两钮。
// 反馈在根内的可见形态只有 title/aria/icon 置换（snack 属 ov.snackbar 第 7 期——裁定①：
// l0.chat.copied 的两侧反馈各自定格、snackbar 不入 #transcript 根）。
import { useEffect, useRef, useState } from 'react'

import { copyTextToClipboard } from '@/shared/utils'
import { Icon } from '@/m3x/ui/Icon'

/** copied 态复位时长（MessageCopyControl 的 COPY_SUCCESS_TIMEOUT_MS 同值）。 */
const COPY_SUCCESS_TIMEOUT_MS = 2000

type CopyFormat = 'md' | 'text'

// copied 态的反馈文案：SSOT bindTranscript L2431 的 snack 文案逐字（snack 本体第 7 期才建）。
const COPIED_TEXT: Readonly<Record<CopyFormat, string>> = {
  md: '已复制 Markdown',
  text: '已复制纯文本',
}

// 格式段的文案：产品 i18n zh chat.copyMessage 的既有值逐字（selectFormat / copyAsMarkdown /
// copyAsText——MsgActions 不进 i18n 体系，静态取同值；m3x 组件的静态文案口径见报告）。
const PICKER_ARIA = '选择复制格式'
const SEG_OPTIONS: ReadonlyArray<{ format: CopyFormat; label: string }> = [
  { format: 'md', label: '复制为 Markdown' },
  { format: 'text', label: '复制为纯文本' },
]

// 「复制纯文本」的载荷转换：MessageCopyControl 的 convertMarkdownToPlainText 是模块私有
// （逻辑层禁改、不导出），这里按同规则在展示层移植同函数（纯文本转换属呈现语义，非行为逻辑）。
const toPlainText = (markdown: string): string => {
  let plainText = markdown.replace(/\r\n/g, '\n')
  const codeBlocks: string[] = []
  plainText = plainText.replace(/```[\w-]*\n([\s\S]*?)```/g, (_match, code: string) => {
    const placeholder = `@@CODEBLOCK${codeBlocks.length}@@`
    codeBlocks.push(code.replace(/\n$/, ''))
    return placeholder
  })
  plainText = plainText.replace(/`([^`]+)`/g, '$1')
  plainText = plainText.replace(/!\[([^\]]*)\]\(([^)]+)\)/g, '$1')
  plainText = plainText.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '$1')
  plainText = plainText.replace(/^>\s?/gm, '')
  plainText = plainText.replace(/^#{1,6}\s+/gm, '')
  plainText = plainText.replace(/^[-*+]\s+/gm, '')
  plainText = plainText.replace(/^\d+\.\s+/gm, '')
  plainText = plainText.replace(/(\*\*|__)(.*?)\1/g, '$2')
  plainText = plainText.replace(/(\*|_)(.*?)\1/g, '$2')
  plainText = plainText.replace(/~~(.*?)~~/g, '$1')
  plainText = plainText.replace(/<\/?[^>]+(>|$)/g, '')
  plainText = plainText.replace(/\n{3,}/g, '\n\n')
  plainText = plainText.replace(/@@CODEBLOCK(\d+)@@/g, (_match, index: string) => codeBlocks[Number(index)] ?? '')
  return plainText.trim()
}

type MsgActionsProps = {
  /** 「复制 Markdown」的载荷（md 原文）。 */
  md: string
  /** 「复制纯文本」的载荷；缺省由 md 经纯文本转换派生。 */
  text?: string
  /** 复制成功后的接线钩子（snack 归第 7 期；产品接线可在此透传消息级回调）。 */
  onCopied?: (format: CopyFormat) => void
  /** copy-seg 格式段入口（产品增强，MessageCopyControl 的格式选择移植）。缺省 false =
      SSOT 静息两钮（固定装置 / parity 同此）。 */
  formatPicker?: boolean
}

export function MsgActions({ md, text, onCopied, formatPicker = false }: MsgActionsProps) {
  const [copied, setCopied] = useState<CopyFormat | null>(null)
  const [segOpen, setSegOpen] = useState(false)
  const copiedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  // 复位定时器的卸载清扫（MessageCopyControl 同款）。
  useEffect(() => {
    return () => {
      if (copiedTimerRef.current) clearTimeout(copiedTimerRef.current)
    }
  }, [])

  // 段外 mousedown 关段（MessageCopyControl 的 outside 同款；段只在 segOpen 时存在）。
  useEffect(() => {
    if (!segOpen) return
    const closeOnOutside = (event: MouseEvent) => {
      const actions = (event.target as Node | null)?.parentElement
      if (actions?.classList.contains('msg-actions')) return
      setSegOpen(false)
    }
    document.addEventListener('mousedown', closeOnOutside)
    return () => document.removeEventListener('mousedown', closeOnOutside)
  }, [segOpen])

  const copy = async (format: CopyFormat) => {
    const payload = format === 'md' ? md : (text ?? toPlainText(md))
    if (!payload.trim()) return
    const didCopy = await copyTextToClipboard(payload)
    if (!didCopy) return
    setCopied(format)
    if (copiedTimerRef.current) clearTimeout(copiedTimerRef.current)
    copiedTimerRef.current = setTimeout(() => {
      setCopied(null)
    }, COPY_SUCCESS_TIMEOUT_MS)
    onCopied?.(format)
  }

  const copyAndClose = (format: CopyFormat) => {
    setSegOpen(false)
    void copy(format)
  }

  const titleOf = (format: CopyFormat) => (copied === format ? COPIED_TEXT[format] : format === 'md' ? '复制 Markdown' : '复制纯文本')

  return (
    <div className="msg-actions">
      <button
        className="icon-btn small"
        data-copy="md"
        title={titleOf('md')}
        aria-label={titleOf('md')}
        onClick={() => void copy('md')}
      >
        <Icon id={copied === 'md' ? 'i-check' : 'i-copy'} size={16} />
      </button>
      <button
        className="icon-btn small"
        data-copy="text"
        title={titleOf('text')}
        aria-label={titleOf('text')}
        onClick={() => void copy('text')}
      >
        <Icon id="i-check" size={16} />
      </button>
      {formatPicker && (
        <>
          <button
            className="icon-btn small"
            data-format-picker=""
            title={PICKER_ARIA}
            aria-label={PICKER_ARIA}
            onClick={() => setSegOpen((open) => !open)}
          >
            <Icon id="i-down" size={16} />
          </button>
          {segOpen && (
            <div className="copy-seg show">
              {SEG_OPTIONS.map(({ format, label }) => (
                <button key={format} className="btn btn-text sm" onClick={() => copyAndClose(format)}>{label}</button>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  )
}
