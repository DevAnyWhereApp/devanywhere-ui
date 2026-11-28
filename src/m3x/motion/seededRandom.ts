// src/m3x/motion/seededRandom.ts —— 装饰性随机的确定性来源（DEV-009：重渲染不跳变）。
// 线性同余，与对账 harness 注入页面的 SEED 同族：s = (s * 1664525 + 1013904223) >>> 0，值域 [0,1)。
// 种子由 id（节点 / 星）经 FNV-1a 摊进 32 位派生：同一 id 在任何一次渲染里都得到同一序列。
// 产品运行时用它喂 World / Stars 的装饰随机；对账固定装置不用它（harness 给两侧同一 SEED，
// 按同一顺序消费 Math.random 即可逐值对齐）。
export function seededRandom(id: string): () => number {
  let s = 0x811c9dc5
  for (let i = 0; i < id.length; i++) {
    s ^= id.charCodeAt(i)
    s = Math.imul(s, 0x01000193) >>> 0
  }
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0
    return s / 4294967296
  }
}
