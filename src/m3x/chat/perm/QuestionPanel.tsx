// src/m3x/chat/perm/QuestionPanel.tsx —— AskUserQuestion 的 m3x 面板（任务 5.4）。DOM 逐元素
// 等于补稿 design-X1-412-sup-01.html L1636–1655 的 .sup.qpanel.sup-qpanel-question 标记
// （qp-card：qp-head 四件套 / qp-q / qp-opts[role=radiogroup] / qp-other / qp-foot）。
// 决策语义对齐逻辑层 AskUserQuestionPanel（src/modules/chat/tools/InteractiveRenderers）：选项
// 单选/多选（multiSelect）、「其他」自写答案（按题存储；单选开「其他」清空本题已选、单选点选项
// 收起「其他」——逻辑层 toggleOther/toggleOption 同构）、逐题推进、跳过 = allow + 空 answers、
// 提交 = allow + buildAnswers（question 文本 → 选中 label 以「, 」连接）。数据吃 shared 的 Question[]
// （AskUserQuestion 工具 input.questions 的同形状），回调由接线层补 requestId 进
// permissionPanelRegistry 的 onDecision；静态中文逐字取自补稿。键盘（数字/Enter/Esc）与真实
// 请求接线随任务 9；组件不发 snack（console.info + 回调 prop 纪律）。
import { useCallback, useState } from 'react'

import type { Question } from '@/shared/types'
import { Icon } from '@/m3x/ui/Icon'

/** onDecide 的载荷：提交带 buildAnswers 的结果；跳过 = allow + 空 answers（旧面板 handleSkip 同语义）。 */
export type QuestionPanelDecision = { allow: boolean; answers: Record<string, string> }

type QuestionPanelProps = {
  questions: ReadonlyArray<Question>
  /** 决策回调（提交/跳过共用；跳过的 answers 恒为空对象）。 */
  onDecide: (decision: QuestionPanelDecision) => void
  /** 初始选中（label 集合，按题序号）——补稿静态演示的第一题选项 1 预选（qp-opt.sel）由它给出。 */
  initialSelections?: Readonly<Record<number, readonly string[]>>
}

const NO_QUESTIONS: Question[] = []

export function QuestionPanel({ questions = NO_QUESTIONS, onDecide, initialSelections }: QuestionPanelProps) {
  const [step, setStep] = useState(0)
  const [selections, setSelections] = useState<Set<string>[]>(() => {
    const initial = questions.map((_, index) => new Set(initialSelections?.[index] ?? []))
    return initial.length > 0 ? initial : [new Set<string>()]
  })
  // 「其他」的展开态与文本按题存储（逻辑层 otherActive/otherTexts 的 Map 同构）：跨题步进不
  // 残留展开态、各题自写文本互不覆盖，buildAnswers 对每题独立并入（评审 P2-1）。
  const [otherActive, setOtherActive] = useState<boolean[]>(() => questions.map(() => false))
  const [otherTexts, setOtherTexts] = useState<string[]>(() => questions.map(() => ''))

  const total = questions.length
  const multi = questions[step]?.multiSelect ?? false
  const selected = selections[step] ?? new Set<string>()
  const otherOn = otherActive[step] ?? false
  const isLast = step === total - 1

  const toggleOption = useCallback((label: string) => {
    setSelections((prev) => {
      const next = [...prev]
      const current = new Set(next[step] ?? [])
      if (multi) {
        if (current.has(label)) current.delete(label)
        else current.add(label)
      } else {
        current.clear()
        current.add(label)
      }
      next[step] = current
      return next
    })
    // 逻辑层 toggleOption：单选点选项会收起本题「其他」。
    if (!multi) {
      setOtherActive((prev) => {
        const next = [...prev]
        next[step] = false
        return next
      })
    }
  }, [step, multi])

  // 逻辑层 toggleOther（:65–75）同构：展开态按题翻转；单选「开」其他时清空本题 selections
  // （答案只含自写文本，不送出「选项A, 自写文本」的形状）（评审 P2-2）。
  const toggleOther = useCallback(() => {
    const wasActive = otherActive[step] ?? false
    setOtherActive((prev) => {
      const next = [...prev]
      next[step] = !wasActive
      return next
    })
    if (!multi && !wasActive) {
      setSelections((prev) => {
        const next = [...prev]
        next[step] = new Set<string>()
        return next
      })
    }
  }, [otherActive, step, multi])

  const setOtherText = useCallback((value: string) => {
    setOtherTexts((prev) => {
      const next = [...prev]
      next[step] = value
      return next
    })
  }, [step])

  const buildAnswers = useCallback(() => {
    const answers: Record<string, string> = {}
    questions.forEach((q, index) => {
      const picked = [...(selections[index] ?? [])]
      if ((otherActive[index] ?? false) && (otherTexts[index] ?? '').trim()) {
        picked.push((otherTexts[index] ?? '').trim())
      }
      if (picked.length > 0) answers[q.question] = picked.join(', ')
    })
    return answers
  }, [questions, selections, otherActive, otherTexts])

  const submit = useCallback(() => {
    onDecide({ allow: true, answers: buildAnswers() })
  }, [onDecide, buildAnswers])

  const skip = useCallback(() => {
    onDecide({ allow: true, answers: {} })
  }, [onDecide])

  if (total === 0) return null

  const q = questions[step]
  const advance = () => {
    if (isLast) submit()
    else setStep((s) => s + 1)
  }

  return (
    <div className="sup qpanel sup-qpanel-question">
      <div className="qp-card" role="region" aria-live="polite" aria-label="Claude 需要你的选择">
        <div className="qp-head">
          <span className="qp-ic"><Icon id="i-person" /></span>
          <span className="qp-title">Claude 需要你的选择</span>
          <span className="qp-step">{`第 ${step + 1} / ${total} 题`}</span>
          <button className="icon-btn small" aria-label="跳过全部" title="跳过全部" onClick={skip}>
            <Icon id="i-close" size={16} />
          </button>
        </div>
        <div className="qp-q">{q.question}</div>
        <div className="qp-opts" role={multi ? 'group' : 'radiogroup'} aria-label="选项">
          {q.options.map((opt, index) => {
            const isSelected = selected.has(opt.label)
            const optionClass = multi
              ? `qp-opt${isSelected ? ' sel' : ''} multi`
              : `qp-opt${isSelected ? ' sel' : ''}`
            return (
              <button
                key={opt.label}
                className={optionClass}
                {...(multi ? {} : { role: 'radio', 'aria-checked': isSelected })}
                onClick={() => toggleOption(opt.label)}
              >
                <span className="qp-mark" />
                <span className="qp-ot">
                  {opt.label}
                  {opt.description && <span className="qp-od">{opt.description}</span>}
                </span>
                <span className="kbd">{index + 1}</span>
              </button>
            )
          })}
        </div>
        <button className="qp-other" aria-expanded={otherOn} onClick={toggleOther}>
          <Icon id="i-edit" size={16} />其他：自己写一个
        </button>
        {otherOn && (
          <div className="qp-field">
            <input
              className="tfield"
              value={otherTexts[step] ?? ''}
              aria-label="其他"
              placeholder="自己写一个"
              onChange={(event) => setOtherText(event.target.value)}
            />
          </div>
        )}
        <div className="qp-foot">
          <span className="qp-hint">
            <span className="kbd">{`1–${q.options.length}`}</span> 选择 <span className="kbd">Enter</span> 确认 <span className="kbd">Esc</span> 跳过本题
          </span>
          <span className="qp-acts">
            <button className="btn btn-text sm" onClick={skip}>跳过</button>
            <button className="btn btn-filled sm" onClick={advance}>
              {isLast ? '提交' : '下一题'}
              {!isLast && <Icon id="i-chev-r" size={16} />}
            </button>
          </span>
        </div>
      </div>
    </div>
  )
}
