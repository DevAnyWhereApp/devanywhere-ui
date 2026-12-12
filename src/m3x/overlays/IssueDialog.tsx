import { Fragment } from 'react'

import { DialogLayer } from '@/m3x/overlays/DialogLayer'
import { Btn } from '@/m3x/ui/Btn'
import { cx } from '@/m3x/ui/cx'

/** 一条评论（旧 GithubIssueDetailModal 的 detail.comments 在展示层的同构形状）。 */
export type IssueDialogComment = { user: string; body: string | null }

/**
 * #dlgIssue 的展示数据：旧 GithubIssueDetailModal 的数据形状（{issue, owner, repo, onClose}）里
 * issue（GithubIssueView）的展示子集 + 评论线程（detail 由第 6 期 board 拉取后喂入）。
 * label 取单个（SSOT 的 lpill 只有一颗；board 卡点开时也是 data-label=l[0]，SSOT L2706）。
 * numText = #dlgIssueNum 的展示串（集成收口批 CP5 议程⑨）：SSOT 的卡点击回填是 data-num 原值
 * （裸数字串，L2704 字面），静态默认稿是 '#214'（L1705）——number 保留给外链与 key，两个值并存。
 *
 * 8b-4b②（2026-12-12）产品接线语义：body/comments 取 api.githubIssues.issue 的真值（BoardSurface
 * 产品面拉取后喂入）；拿不到时按规则五②显示「—」——body 为 null/空串时 .dlg-body 渲染单个「—」
 * 文本节点；comments 为 null 表示「不可得」（拉取未到/失败——.set-sec 渲染「评论 · —」，不显示
 * 假计数），空数组表示「拉到了、确实 0 条」（照常渲染「评论 · 0」）。演示模式两处都不变（固定
 * 装置喂非空数组与非空正文）。
 */
export type IssueDialogIssue = {
  number: number
  numText: string
  title: string
  state: string
  label: string
  body: string | null
  url: string | null
  comments: IssueDialogComment[] | null
}

type IssueDialogProps = {
  open: boolean
  issue: IssueDialogIssue | null
  onClose: () => void
}

// 第 7 期任务 3：Issue 详情对话框（SSOT L1702–1711 的 #dlgIssue 逐元素转录）。数据形状沿用旧
// GithubIssueDetailModal（只读，第 1 期无写路径的口径不变），展示层按 SSOT 重画：gh-num /
// statuschip / lpill / 评论 .set-row；「在 GitHub 查看」外链与旧模态同参（同 URL、新标签、不带
// referrer——旧模态是 <a target="_blank" rel="noreferrer">，这里按 plan 原文走 window.open）。
// 正文里的换行渲染成 <br>（SSOT 正文的 <br> 同构——W1 的 own-text 逐字拼接两侧一致）。
// statuschip 的修饰类：Open → ok；其余（closed）用 SSOT 调色板里的 off（SSOT 静态稿只呈现 Open 态，
// closed 的映射属最小补全，登记车道报告）。
// 产品接线（集成收口批 CP5 议程⑨并轨）：p6 的 tools/board 最小版已退役，产品 #dlgIssue 只由
// BoardSurface 的 BoardShell 经 createPortal 挂到 #canvas 渲染本组件（DialogLayer 就地渲染，
// 内联进 #pane-board 会退回其尺寸/自定义属性继承链问题——BoardSurface 头注的落位裁定）；
// useDialogs 的 'issue' 类仍归 App 状态机（固定装置 IssueState 可开，产品入口未触发属登记现状）。
// 挂载点在开合之间保持挂载（DialogLayer 的关闭还焦靠 open true→false 的 effect）。
export function IssueDialog({ open, issue, onClose }: IssueDialogProps) {
  // DialogLayer 恒挂载（open={open && issue !== null} 透传、内容条件渲染）：open: true→false 时
  // DialogLayer 的 [open] effect 才可执行关闭还焦（与其余四处消费者同款）；open=false 时
  // DialogLayer 本身返回 null，不渲染任何 DOM。
  const shown = open && issue !== null
  const stateClass = issue && issue.state.trim().toLowerCase() === 'open' ? 'ok' : 'off'
  // 8b-4b②：正文拿不到（null/空串）显示「—」（规则五②；SSOT 的 .dlg-body 空正文形态未画）。
  // 单文本节点（W2 相位教训同款：内插处不做 JSX 多节点拼接）。
  const bodyText = issue?.body ?? ''
  const bodyLines = bodyText === '' ? ['—'] : bodyText.split('\n')

  return (
    <DialogLayer
      id="dlgIssue"
      open={shown}
      ariaLabel="Issue 详情"
      style={{ width: 'min(600px,100%)', maxHeight: 'min(640px,90%)', overflow: 'auto' }}
      onClose={onClose}
    >
      {issue && (
        <>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <span className="gh-num" style={{ fontSize: 13 }} id="dlgIssueNum">{issue.numText}</span>
            <span className={cx('statuschip', stateClass)} id="dlgIssueState">{issue.state}</span>
            <span className="lpill" id="dlgIssueLabel">{issue.label}</span>
          </div>
          <h3 style={{ marginTop: 8 }} id="dlgIssueTitle">{issue.title}</h3>
          <div className="dlg-body" style={{ marginTop: 6 }}>
            {bodyLines.map((line, i) => (
              <Fragment key={i}>{line}{i < bodyLines.length - 1 && <br />}</Fragment>
            ))}
          </div>
          <div className="set-sec">评论 · {issue.comments === null ? '—' : issue.comments.length}</div>
          {(issue.comments ?? []).map((c) => (
            <div className="set-row" key={`${c.user}:${c.body ?? ''}`}>
              <span className="ic-l"><svg className="ic"><use href="#i-person" /></svg></span>
              <span className="rt"><span className="rn">{c.user}</span><span className="rs">{c.body}</span></span>
            </div>
          ))}
          <div className="dlg-actions">
            <Btn variant="text" data-dlg-close="">关闭</Btn>
            <Btn
              variant="outlined"
              size="sm"
              data-demo=""
              onClick={() => { if (issue.url) window.open(issue.url, '_blank', 'noopener,noreferrer') }}
            >
              在 GitHub 查看
            </Btn>
          </div>
        </>
      )}
    </DialogLayer>
  )
}
