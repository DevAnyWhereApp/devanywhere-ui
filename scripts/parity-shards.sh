#!/usr/bin/env bash
# scripts/parity-shards.sh —— 全量 parity 的四片执行（CP5 议程②【12-06 预裁】）。
#
# 用法：
#   bash scripts/parity-shards.sh A      # 只跑一片（每片各自经 npm run parity → gate:precheck
#   bash scripts/parity-shards.sh all    # + guarded-test 包装器 5400s 墙钟，红哪片补哪片）
#
# 分片按状态族 grep 测试标题：
#   A  c[0-9]{2}-   补稿状态族（c01-… / c18-… / c24-… / c28-…）
#   B  ov\.         覆盖层（对话框 / 设置 / palette / snackbar / login）
#   C  l[0-2]\.     外壳三层（l0.* / l1.* / l2.*）
#   D  其余         --grep-invert 上面三族（theme / sup-states 冒烟 / fixture / motion / W4 定格帧…）
#
# 边界数字随状态登记漂移（2026-12-06 落地时实测 A=524 / B=180 / C=388 / D=58，合计 1150；
# 预裁表里的 480/180/388/102 是当日更早的 --list）。哪一片越过包装器的 5400s 墙钟时再议重画
# 边界，不预先放大上限。跑之前先 `npx playwright test --project=parity --list` 核对总数。
set -u

say() { printf '%s\n' "$*"; }

run_shard() {
  local id="$1"
  case "$id" in
    A) npm run parity -- --grep 'c[0-9]{2}-' ;;
    B) npm run parity -- --grep 'ov\.' ;;
    C) npm run parity -- --grep 'l[0-2]\.' ;;
    D) npm run parity -- --grep-invert 'c[0-9]{2}-|ov\.|l[0-2]\.' ;;
    *) say "parity-shards: 未知分片 '$id'（可用 A B C D all）"; return 2 ;;
  esac
}

fail=0
if [ "${1:-all}" = "all" ]; then
  for s in A B C D; do
    say "==== parity shard $s 开始：$(date '+%H:%M:%S') ===="
    if ! run_shard "$s"; then
      say "==== parity shard $s 失败 ===="
      fail=1
    else
      say "==== parity shard $s 通过 ===="
    fi
  done
else
  run_shard "$1" || fail=1
fi
exit "$fail"
