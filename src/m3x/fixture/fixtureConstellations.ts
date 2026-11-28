// src/m3x/fixture/fixtureConstellations.ts —— 固定装置的演示星座 VM（任务 4 追加）。
// W4 定格帧骨架（tests/design-parity/zoom-frames.spec.ts）经 window.__m3xNav 驱动固定装置一侧，
// 导航引擎要吃与 states.tsx 的 WorldState 同一份演示星座 VM（与 SSOT 的 PROJECTS 字面量同值）。
// 映射逻辑与 WorldState 逐行一致（跑 sets / attention / demoLayout，见 states.tsx 的同款私有实现）；
// 不并入 states.tsx：它是共享的追加-only 文件，其中 WorldState 的随机数消费顺序被单测钉死，
// 且在组件文件里追加 hook 会触发 fast-refresh 的 only-export-components。两侧都只消费同一份
// generated/demo-data.json，翻译层一致即同源。
import { useMemo } from 'react'

import { toConstellationVM, type CanvasLayout, type ConstellationVM } from '@/m3x/viewmodels'
import demo from '@/m3x/generated/demo-data.json'
import type { LLMProvider, Project } from '@/shared/types'

// demo JSON 是 SSOT 字面量形状；真实输入是 Project/ProjectSession，这里做同构翻译（同 viewmodels.test）
type DemoSession = {
  id: string
  t: string
  prov: string
  st: 'run' | 'idle' | 'attn'
  unread: number
  msgs: number
  a: number
  nx: number
  ny: number
  sub: string
}
type DemoProject = {
  id: string
  name: string
  a: number
  x: number
  y: number
  w: number
  h: number
  sessions: DemoSession[]
}

const PROJECTS = demo.PROJECTS as DemoProject[]

const asAccent = (n: number) => (n % 6) as 0 | 1 | 2 | 3 | 4 | 5

const demoProject = (p: DemoProject): Project => ({
  projectId: p.id,
  displayName: p.name,
  fullPath: `/demo/${p.id}`,
  sessions: p.sessions.map((s) => ({
    id: s.id,
    title: s.t,
    summary: s.sub,
    provider: s.prov as LLMProvider,
    messageCount: s.msgs,
    unread: s.unread, // N12：客户端派生计数，挂在 ProjectSession 的 index signature 上
  })),
})

// demo 的 x/y/w/h 与 nx/ny/a 是手摆的持久化布局（任何公式都推不出，见 viewmodels.test），
// 走「已有项目取持久化」这条路径进 toConstellationVM。
const demoLayout: CanvasLayout = { nodes: {}, projects: {} }
for (const p of PROJECTS) {
  demoLayout.projects[p.id] = { x: p.x, y: p.y, w: p.w, h: p.h, a: asAccent(p.a) }
  for (const s of p.sessions) demoLayout.nodes[s.id] = { nx: s.nx, ny: s.ny, a: asAccent(s.a) }
}

export const useFixtureConstellations = (): ConstellationVM[] =>
  useMemo(
    () =>
      PROJECTS.map((p, i) => {
        const running = new Set(p.sessions.filter((s) => s.st === 'run').map((s) => s.id))
        const attention = new Set(p.sessions.filter((s) => s.st === 'attn').map((s) => s.id))
        return toConstellationVM(demoProject(p), i, {
          isRunning: (id) => running.has(id),
          attention,
          layout: demoLayout,
          total: PROJECTS.length, // 调用方必须传 total（评审确认的 toConstellationVM 签名扩充）
        })
      }),
    [],
  )
