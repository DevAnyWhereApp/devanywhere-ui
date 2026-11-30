#!/usr/bin/env bash
# scripts/gate-precheck.sh —— 本机门禁前置检查（2026-11-30 内存颠簸事故的闸门化）。
#
# 事故背景：design-parity 的手工 context 曾不回收，单浏览器滚到百余 renderer；两个会话的
# 门禁叠跑时 16 GB 整机被压进交换颠簸，症状看起来像随机超时。修复（10b06e5）后套件本身
# 已干净，但「叠跑」与「上次运行残留」仍可能拖慢机器。本脚本把人工纪律变成闸门：
#   1) 已有 runner 一律拒绝——门禁在本机串行执行。原因不是端口，而是内存与时序：
#      单轮 4-worker parity 峰值 1.6–3.1 GB，叠加后闸门只能看到启动瞬间的余量，
#      无法约束两轮同时达峰；8 核上 8 个 worker 还会让 W4 定格帧/30s 超时出现假失败。
#   2) 单浏览器进程树 > 20（正常基线 13–14）→ 视为泄露残留，拒绝并打印 PID；
#   3) VITE_PORT（默认 5174）被占 → 拒绝（复用他人的 vite 会连到别的工作树）；
#   4) macOS：swap 已用 > 6 GB，或可用内存 < 4 GB → 拒绝。
# 有意并行/复用 vite 时用 GATE_PRECHECK_FORCE=1 明确越过；CI 直接跳过。
set -u

SWAP_LIMIT_MB=6144
AVAIL_MIN_MB=4096       # 本轮 4-worker parity 峰值约 3 GB + 1 GB 余量
PER_BROWSER_LIMIT=20
PORT="${VITE_PORT:-5174}"

if [ -n "${CI:-}" ] || [ -n "${GITHUB_ACTIONS:-}" ]; then
  echo "gate-precheck: CI 环境，跳过本机资源检查"
  exit 0
fi

fail=0
say() { printf '%s\n' "$*"; }
bad() { fail=1; printf '  ✗ %s\n' "$*"; }
ok()  { printf '  ✓ %s\n' "$*"; }

# 进程树节点数（含自己）。按父子关系数，不按命令行匹配：shell/编辑器的命令行里出现
# profile 字样不会被误算成浏览器进程。
tree_count() {
  local pid=$1 n=1 c
  for c in $(pgrep -P "$pid" 2>/dev/null); do
    n=$((n + $(tree_count "$c")))
  done
  printf '%s' "$n"
}

say "gate-precheck: 本机门禁前置检查（端口 ${PORT}）"

# 1) 活动 runner。按可执行名 node 找，再核命令行里的 .bin/playwright；端口从进程环境读
#    （ps eww），未设置时取 playwright.config.ts 的默认 5174。
runner_lines=""
for pid in $(pgrep -x node 2>/dev/null); do
  cmd=$(ps -p "$pid" -o command= 2>/dev/null)
  case "$cmd" in
    *node_modules/.bin/playwright\ test*)
      envs=$(ps eww -p "$pid" -o command= 2>/dev/null)
      rport=$(printf '%s' "$envs" | tr ' ' '\n' | sed -n 's/^VITE_PORT=\([0-9][0-9]*\)$/\1/p' | head -1)
      [ -n "$rport" ] || rport=5174
      runner_lines="${runner_lines}${pid} ${rport}
"
      ;;
  esac
done
n_runners=$(printf '%s' "$runner_lines" | grep -c . )
if [ "$n_runners" -gt 0 ]; then
  bad "已有 Playwright runner（PID:$(printf '%s' "$runner_lines" | awk '{printf " %s(端口 %s)", $1, $2}')）——门禁本机串行，等它结束再跑；确认要并行时用 GATE_PRECHECK_FORCE=1"
else
  ok "无并发 Playwright runner"
fi

# 2) 浏览器车队。只有可执行名为 "Google Chrome" 的主进程、且带 playwright 临时 profile 才算；
#    用户自己的 Chrome、chrome-devtools-mcp 的浏览器都不带这个 profile。
mains=""
for pid in $(pgrep -x "Google Chrome" 2>/dev/null); do
  cmd=$(ps -p "$pid" -o command= 2>/dev/null)
  case "$cmd" in
    *--user-data-dir=*playwright_chromiumdev_profile-*)
      prof=$(printf '%s' "$cmd" | sed -n 's/.*--user-data-dir=\([^ ]*playwright_chromiumdev_profile-[A-Za-z0-9]*\).*/\1/p')
      [ -n "$prof" ] && mains="${mains}${pid} ${prof}
"
      ;;
  esac
done

if [ -z "$mains" ]; then
  ok "无 Playwright 浏览器车队"
else
  if [ "$n_runners" -eq 0 ]; then
    bad "检测到无主 Playwright 浏览器（上次运行未清理；主进程 PID:$(printf '%s' "$mains" | awk '{printf " %s", $1}')）"
  fi
  while read -r pid prof; do
    [ -n "${pid:-}" ] || continue
    n=$(tree_count "$pid")
    name=$(basename "$prof")
    if [ "$n" -gt "$PER_BROWSER_LIMIT" ]; then
      bad "${name}（主进程 ${pid}）有 ${n} 个进程（阈值 ${PER_BROWSER_LIMIT}）——疑似 context 泄露残留"
    elif [ "$n_runners" -gt 0 ]; then
      ok "${name}（主进程 ${pid}）${n} 个进程（车道运行中）"
    else
      ok "${name}（主进程 ${pid}）${n} 个进程"
    fi
  done <<< "$mains"
fi

# 3) 端口。复用别人的 vite 会让固定装置连到别的工作树，测出来的绿是假的。
if command -v lsof >/dev/null 2>&1; then
  port_pids=$(lsof -nP -iTCP:"$PORT" -sTCP:LISTEN -t 2>/dev/null | sort -u | tr '\n' ' ')
  if [ -n "$port_pids" ]; then
    bad "端口 ${PORT} 被占用（PID: ${port_pids% }）——若要复用本工作树手动起的 vite，用 FORCE 明确越过"
  else
    ok "端口 ${PORT} 空闲"
  fi
else
  ok "无 lsof，跳过端口检查"
fi

# 4) 内存（仅 macOS；CI 已跳过，Linux 本地无 vm.swapusage）。
if [ "$(uname -s)" = "Darwin" ]; then
  swap_mb=$(sysctl -n vm.swapusage | sed -n 's/.*used = \([0-9.]*\)M.*/\1/p' | cut -d. -f1)
  avail_mb=$(vm_stat | awk -v ps="$(sysctl -n hw.pagesize)" '
    /Pages free/ {f=$3}
    /Pages inactive/ {i=$3}
    /Pages speculative/ {s=$3}
    END {gsub(/\./,"",f); gsub(/\./,"",i); gsub(/\./,"",s); printf "%d", (f+i+s)*ps/1048576}')
  if [ "${swap_mb:-0}" -gt "$SWAP_LIMIT_MB" ]; then
    bad "swap 已用 ${swap_mb} MB（阈值 ${SWAP_LIMIT_MB}）——先停重活再跑门禁"
  else
    ok "swap 已用 ${swap_mb} MB（阈值 ${SWAP_LIMIT_MB}）"
  fi
  if [ "${avail_mb:-0}" -lt "$AVAIL_MIN_MB" ]; then
    bad "可用内存 ${avail_mb} MB < 需要 ${AVAIL_MIN_MB} MB（本轮 4-worker 峰值约 3 GB + 1 GB 余量）——先停重活再跑门禁"
  else
    ok "可用内存 ${avail_mb} MB（需要 ${AVAIL_MIN_MB} MB）"
  fi
else
  ok "非 macOS：跳过 swap/可用内存检查"
fi

if [ "$fail" -eq 1 ]; then
  if [ "${GATE_PRECHECK_FORCE:-0}" = "1" ]; then
    say "gate-precheck: 有阻断项，但 GATE_PRECHECK_FORCE=1，继续"
    exit 0
  fi
  say "gate-precheck: 未通过。处理上述阻断项后重跑；有意并发/复用 vite 时用 GATE_PRECHECK_FORCE=1"
  exit 1
fi
say "gate-precheck: 通过"
