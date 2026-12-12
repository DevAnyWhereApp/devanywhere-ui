#!/usr/bin/env bash
# scripts/parity-shards.sh —— 全量 parity 的分片执行（R-1【12-12 预裁】重画九片）。
#
# 用法：
#   bash scripts/parity-shards.sh <片名>   # 只跑一片（每片各自经 npm run parity → gate:precheck
#   bash scripts/parity-shards.sh all      # + guarded-test 包装器 5400s 墙钟，红哪片补哪片）
#   bash scripts/parity-shards.sh check    # 不跑测试：--list 实数各片例数 + 并集逐例相等校验
#
# 分片（2026-12-12 --list 实数 1368 例；R-1 原文「A 拆四、C 拆二、共八片」，按 --list 实数
# 勘正为九片，勘正记录见 GATE-RECORD「12-12 收尾拍板」R-1 落地小批）：
#   A1  'c0[0-9]-'           195  补稿状态族 c00–c09
#   A2  'c1[0-4]-'           156  c10–c14
#   A3  'c1[5-9]-'           182  c15–c19
#   A4  'c2[0-9]-|c3[0-9]-'  209  c20–c29 + c30–c39（A 四区间现合计 729，与 A 族 742 相差
#                                 13 例 = c30-rename 全族〔12 组合 + 1 sup-states 驱动检查〕，
#                                 查明归属后并入本片；≈34 分 < 包装器 5400s 墙钟）
#   B   'ov\.'               180  覆盖层（对话框 / 设置 / palette / snackbar / login）
#   C1  'l0\.chat'           156  外壳 L0 chat 族（l0 实数 320 > 200 上限，按指令「按 --list
#   C2  'l0\.' 除 chat 外    164   实数让单片不超过 200 例」拆三：git/term/board/files/
#   C3  'l1\.|l2\.'           68   stats/dock/shell ｜ L1+L2）
#   D   其余（invert）        58  theme / sup-states 冒烟 / fixture / motion / W4 定格帧…
#
# 边界数字随状态登记漂移：单片逼近 200 例就再拆（先跑 check 核实实数）。验收 = check 的
# 九片并集与全量 --list 逐例相等。
# 长门禁脱离会话起跑（R-2【12-12 预裁】）：
#   export PATH="$HOME/.nvm/versions/node/v22.22.0/bin:$PATH"
#   node scripts/detached-gate.mjs --label <名> -- bash scripts/parity-shards.sh all
set -u

say() { printf '%s\n' "$*"; }

SHARDS="A1 A2 A3 A4 B C1 C2 C3 D"

# 各片的正向 grep（与 playwright --grep 同源；D 为 invert 模式，取「其余」的补集正则）
shard_grep() {
  case "$1" in
    A1) printf '%s' 'c0[0-9]-' ;;
    A2) printf '%s' 'c1[0-4]-' ;;
    A3) printf '%s' 'c1[5-9]-' ;;
    A4) printf '%s' 'c2[0-9]-|c3[0-9]-' ;;
    B)  printf '%s' 'ov\.' ;;
    C1) printf '%s' 'l0\.chat' ;;
    C2) printf '%s' 'l0\.' ;;
    C3) printf '%s' 'l1\.|l2\.' ;;
    D)  printf '%s' 'c0[0-9]-|c1[0-4]-|c1[5-9]-|c2[0-9]-|c3[0-9]-|ov\.|l0\.|l1\.|l2\.' ;;
    *)  return 1 ;;
  esac
}

# 各片的 --grep-invert（仅 C2 与 D 使用）
shard_inv() {
  case "$1" in
    C2) printf '%s' 'l0\.chat' ;;
    *)  printf '%s' '' ;;
  esac
}

run_shard() {
  local id="$1" g inv
  g="$(shard_grep "$id")" || { say "parity-shards: 未知分片 '$id'（可用 $(echo "$SHARDS" | tr ' ' '/') all check）"; return 2; }
  inv="$(shard_inv "$id")"
  if [ "$id" = "D" ]; then
    npm run parity -- --grep-invert "$g"
  elif [ -n "$inv" ]; then
    npm run parity -- --grep "$g" --grep-invert "$inv"
  else
    npm run parity -- --grep "$g"
  fi
}

check() {
  local raw union sum n id g inv
  raw="$(mktemp)"; union="$(mktemp)"
  npx playwright test --project=parity --list 2>/dev/null | grep -E '^[[:space:]]+\[' > "$raw"
  say "全量 --list = $(wc -l < "$raw" | tr -d ' ') 例"
  sum=0
  : > "$union"
  for id in $SHARDS; do
    g="$(shard_grep "$id")"; inv="$(shard_inv "$id")"
    if [ "$id" = "D" ]; then
      grep -vE "$g" "$raw" > "$raw.$id"
    elif [ -n "$inv" ]; then
      grep -E "$g" "$raw" | grep -vE "$inv" > "$raw.$id"
    else
      grep -E "$g" "$raw" > "$raw.$id"
    fi
    n="$(wc -l < "$raw.$id" | tr -d ' ')"; sum=$((sum + n))
    printf '%-3s %-24s %6s\n' "$id" "$g${inv:+ （除 $inv）}" "$n"
    cat "$raw.$id" >> "$union"
  done
  say "九片合计 = $sum 例"
  local ok=1
  sort "$raw" > "$raw.s"; sort "$union" > "$raw.u"
  if diff -q "$raw.s" "$raw.u" >/dev/null; then
    say "并集校验：九片并集与全量 --list 逐例相等 ✓"
  else
    say "并集校验：不一致 ✗"; diff "$raw.s" "$raw.u" | head -20; ok=0
  fi
  rm -f "$raw" "$raw".* "$union"
  return $((1 - ok))
}

fail=0
case "${1:-all}" in
  check)
    check || fail=1
    ;;
  all)
    for s in $SHARDS; do
      say "==== parity shard $s 开始：$(date '+%H:%M:%S') ===="
      if ! run_shard "$s"; then
        say "==== parity shard $s 失败 ===="
        fail=1
      else
        say "==== parity shard $s 通过 ===="
      fi
    done
    ;;
  *)
    run_shard "$1" || fail=1
    ;;
esac
exit "$fail"
