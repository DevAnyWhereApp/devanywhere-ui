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
 */
export type IssueDialogIssue = {
  number: number
  title: string
  state: string
  label: string
  body: string | null
  url: string | null
  comments: IssueDialogComment[]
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
// closed 的映射属最小补全，登记车道报告）。数据源 = github-board 的 issue detail（第 6 期，本树
// 未并轨——产品入口未触发属登记表现状，固定装置可开）。
export function IssueDialog({ open, issue, onClose }: IssueDialogProps) {
  // DialogLayer 恒挂载（open={open && issue !== null} 透传、内容条件渲染）：open: true→false 时
  // DialogLayer 的 [open] effect 才可执行关闭还焦（与其余四处消费者同款）；open=false 时
  // DialogLayer 本身返回 null，不渲染任何 DOM。
  const shown = open && issue !== null
  const stateClass = issue && issue.state.trim().toLowerCase() === 'open' ? 'ok' : 'off'
  const bodyLines = (issue?.body ?? '').split('\n')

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
            <span className="gh-num" style={{ fontSize: 13 }} id="dlgIssueNum">#{issue.number}</span>
            <span className={cx('statuschip', stateClass)} id="dlgIssueState">{issue.state}</span>
            <span className="lpill" id="dlgIssueLabel">{issue.label}</span>
          </div>
          <h3 style={{ marginTop: 8 }} id="dlgIssueTitle">{issue.title}</h3>
          <div className="dlg-body" style={{ marginTop: 6 }}>
            {bodyLines.map((line, i) => (
              <Fragment key={i}>{line}{i < bodyLines.length - 1 && <br />}</Fragment>
            ))}
          </div>
          <div className="set-sec">评论 · {issue.comments.length}</div>
          {issue.comments.map((c) => (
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
