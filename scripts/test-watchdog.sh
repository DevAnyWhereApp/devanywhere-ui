#!/bin/bash
# devanywhere-test-watchdog — machine-level last line of defense against runaway test processes.
#
# Source of truth: scripts/test-watchdog.sh in the devanywhere-ui repo. scripts/test-watchdog-install.sh
# copies it to ~/.agent-infra/bin/ and a launchd StartInterval job (dev.agentinfra.test-watchdog)
# runs it every 5 seconds. It is a one-shot script on purpose: nothing stays resident, so it cannot
# spin like a KeepAlive agent that keeps exiting.
#
# Only processes that are unambiguously test tooling are ever considered:
#   vitest runner and workers   node/npm/npx/tsx … vitest …, or the renamed title "node (vitest N)"
#   Playwright test runner      node/npm/npx … playwright … test …
#   Playwright browsers         binary path contains /ms-playwright/
#   descendants of the above
# A tree is SIGKILLed when
#   * a process exceeds the footprint limit (phys_footprint includes compressed pages — the kernel
#     squeezes a runaway's RSS while its ledger keeps growing, so an RSS-only limit can be evaded),
#   * a non-watch runner exceeds the age limit (AGE_S; PW_AGE_S for the Playwright runner),
#   * a Playwright browser has been orphaned (parent is launchd) for longer than the orphan limit.
# Editors, dev servers, agent runtimes and shells are never classified on their own.
#
# Tunables (environment, or edit the installed copy): FOOTPRINT_MB=3072, AGE_S=1800, PW_AGE_S=5400,
# ORPHAN_S=120. PW_AGE_S applies to the Playwright runner alone: a full parity suite is ~411 cases
# at ~25s each on 4 workers (45 minutes and up), so the generic 1800s would kill every full run while
# it is still making progress. It matches PLAYWRIGHT_TIMEOUT_S in scripts/guarded-test.mjs — the
# wrapper fires first on a guarded run (its clock starts a few seconds earlier), the watchdog is the
# line behind it for runners started without the wrapper.
# Pause:     touch ~/.devanywhere-test-watchdog/pause        Resume: rm that file
# Dry run:   DEVANYWHERE_TEST_WATCHDOG_DRY_RUN=1 — report what would be killed, kill nothing.
# Debug:     DEVANYWHERE_TEST_WATCHDOG_DEBUG=1 — print every classified process (pid ppid class rssKB ageS watch).
set -u

FOOTPRINT_MB="${DEVANYWHERE_TEST_WATCHDOG_FOOTPRINT_MB:-3072}"
AGE_S="${DEVANYWHERE_TEST_WATCHDOG_AGE_S:-1800}"
PW_AGE_S="${DEVANYWHERE_TEST_WATCHDOG_PW_AGE_S:-5400}"
ORPHAN_S="${DEVANYWHERE_TEST_WATCHDOG_ORPHAN_S:-120}"
DRY_RUN="${DEVANYWHERE_TEST_WATCHDOG_DRY_RUN:-0}"
DEBUG="${DEVANYWHERE_TEST_WATCHDOG_DEBUG:-0}"
RSS_FLOOR_KB=150000   # below this RSS a footprint read cannot matter; skip it to stay cheap
MAX_TREES_PER_TICK=4  # an agent that re-launched a hung test leaves several trees; take them all
STATE_DIR="${HOME}/.devanywhere-test-watchdog"
LOG_FILE="${STATE_DIR}/watchdog.log"

[ -e "${STATE_DIR}/pause" ] && exit 0
mkdir -p "${STATE_DIR}" 2>/dev/null || true

log() {
  printf '%s %s\n' "$(date '+%Y-%m-%d %H:%M:%S')" "$*" >> "${LOG_FILE}" 2>/dev/null || true
  [ "${DRY_RUN}" = "1" ] && printf '%s\n' "$*"
  # keep the log bounded: above 256 KiB keep only the newest half
  local size
  size=$(stat -f %z "${LOG_FILE}" 2>/dev/null || echo 0)
  if [ "${size:-0}" -gt 262144 ]; then
    tail -c 131072 "${LOG_FILE}" > "${LOG_FILE}.tmp" 2>/dev/null && mv "${LOG_FILE}.tmp" "${LOG_FILE}" 2>/dev/null || true
  fi
}

# "Is this command line test tooling in its own right?" — one definition, used for both the
# breach scan and the kill set, so the two can never disagree.
IS_TOOL='
function basename(p,   a, n) { n = split(p, a, "/"); return a[n] }
function isTool(c,   t, b, n) {
  n = split(c, t, " "); b = basename(t[1])
  family = (b ~ /^(node|nodejs|npm|npx|pnpm|yarn|tsx|bun|bunx)$/ || c ~ /^node \(/)
  if (family && index(c, "vitest") > 0) return 1
  if (index(c, "/ms-playwright/") > 0) return 1
  if (family && index(c, "playwright") > 0 && index(c, " test") > 0) return 1
  return 0
}'

# Prints one line per classified process:  C <pid> <ppid> <class> <rssKB> <ageS> <watch>
CLASSIFY="${IS_TOOL}"'
function etime_s(t,   d, a, n) {
  d = 0
  if (match(t, /^[0-9]+-/)) { d = substr(t, 1, RLENGTH - 1) + 0; t = substr(t, RLENGTH + 1) }
  n = split(t, a, ":")
  if (n == 3) return d * 86400 + a[1] * 3600 + a[2] * 60 + a[3]
  if (n == 2) return d * 86400 + a[1] * 60 + a[2]
  return d * 86400 + t
}
{
  pid = $1 + 0
  cmd = ""
  for (i = 6; i <= NF; i++) cmd = (i == 6 ? $i : cmd " " $i)
  PIDS[++count] = pid; PPID[pid] = $2 + 0; CMD[pid] = cmd; RSS[pid] = $4 + 0; ET[pid] = etime_s($5)
}
END {
  for (k = 1; k <= count; k++) {
    pid = PIDS[k]; cmd = CMD[pid]
    if (!isTool(cmd)) continue
    if (index(cmd, "/ms-playwright/") > 0) cls = "browser"
    else if (cmd ~ /^node \(/) cls = "worker"
    else if (index(cmd, "vitest") > 0) cls = "vitest"
    else cls = "pw"
    CLASS[pid] = cls
    WATCH[pid] = (cmd ~ /--watch/ && cmd !~ /--watch=(false|0)/)
  }
  changed = 1
  while (changed) {
    changed = 0
    for (k = 1; k <= count; k++) {
      pid = PIDS[k]
      if (!(pid in CLASS) && (PPID[pid] in CLASS)) { CLASS[pid] = "child"; changed = 1 }
      # a worker does not carry the flag itself: inherit watch mode down the tree
      if ((pid in CLASS) && !WATCH[pid] && (PPID[pid] in CLASS) && WATCH[PPID[pid]]) { WATCH[pid] = 1; changed = 1 }
    }
  }
  for (k = 1; k <= count; k++) {
    pid = PIDS[k]
    if (pid in CLASS) print "C", pid, PPID[pid], CLASS[pid], RSS[pid], ET[pid], (WATCH[pid] ? 1 : 0)
  }
}'

# One pass: find a single runaway tree and take it. Returns 1 when there was nothing to do.
pass() {
  # Cheap gate: when nothing on the machine even mentions test tooling, exit before any ps/awk work.
  # The bracketed first letters keep pgrep from matching a command line that contains this pattern
  # as text (an agent grepping for "vitest", for instance).
  local candidates
  candidates="$(pgrep -f '[v]itest|[p]laywright' 2>/dev/null)"
  [ -z "${candidates}" ] && return 1

  # pid ppid pgid rss etime command…   (command is every field from the sixth on)
  local table
  table="$(ps -axo pid=,ppid=,pgid=,rss=,etime=,command= 2>/dev/null)"
  [ -z "${table}" ] && return 1

  local classified
  classified="$(printf '%s\n' "${table}" | awk "${CLASSIFY}")"
  [ "${DEBUG}" = "1" ] && printf 'classified:%s\n' "${classified:+
${classified}}"
  [ -z "${classified}" ] && return 1

  local breach_pid="" breach_reason=""
  local _ pid ppid cls rss age watch age_s
  while read -r _ pid ppid cls rss age watch; do
    [ -n "${breach_pid}" ] && break
    case "${cls}" in
      vitest|worker|pw)
        age_s="${AGE_S}"; [ "${cls}" = "pw" ] && age_s="${PW_AGE_S}"
        if [ "${watch}" = "0" ] && [ "${age}" -gt "${age_s}" ]; then
          breach_pid="${pid}"; breach_reason="age ${age}s > ${age_s}s (${cls})"
        fi ;;
      browser)
        if [ "${ppid}" = "1" ] && [ "${age}" -gt "${ORPHAN_S}" ]; then
          breach_pid="${pid}"; breach_reason="orphaned Playwright browser ${age}s > ${ORPHAN_S}s"
        fi ;;
      esac
  done <<-EOF
	${classified}
EOF

  if [ -z "${breach_pid}" ]; then
    local fp_pids="" fp_count=0 fp_out fp_n bytes idx
    while read -r _ pid ppid cls rss age watch; do
      if [ "${rss}" -ge "${RSS_FLOOR_KB}" ]; then fp_pids="${fp_pids} ${pid}"; fp_count=$((fp_count + 1)); fi
    done <<-EOF
	${classified}
EOF
    if [ "${fp_count}" -gt 0 ]; then
      # shellcheck disable=SC2086
      fp_out="$(footprint -f bytes ${fp_pids} 2>/dev/null | awk '/phys_footprint:/ { print $2 }')"
      fp_n="$(printf '%s\n' "${fp_out}" | grep -c .)"
      # one footprint line per pid, in argument order; if a process died in between, the rows no
      # longer line up — skip this round rather than act on somebody else's number
      if [ "${fp_n}" = "${fp_count}" ]; then
        idx=0
        for pid in ${fp_pids}; do
          idx=$((idx + 1))
          bytes="$(printf '%s\n' "${fp_out}" | sed -n "${idx}p")"
          if [ "$((bytes / 1048576))" -gt "${FOOTPRINT_MB}" ]; then
            breach_pid="${pid}"; breach_reason="footprint $((bytes / 1048576))MB > ${FOOTPRINT_MB}MB"
            break
          fi
        done
      fi
    fi
  fi

  [ -z "${breach_pid}" ] && return 1

  # Kill set: the classified chain above the runaway (runner, npx wrapper) and every process below
  # it, however deep. Everything else on the machine — including this script and launchd — is outside.
  local kill_pids kill_list report
  kill_pids="$(printf '%s\n' "${table}" | awk -v seed="${breach_pid}" "${IS_TOOL}"'
    { pid = $1 + 0; cmd = ""; for (i = 6; i <= NF; i++) cmd = (i == 6 ? $i : cmd " " $i); PIDS[++count] = pid; PPID[pid] = $2 + 0; CMD[pid] = cmd }
    END {
      if (!isTool(CMD[seed])) exit 0     # it already exited on its own: nothing to do
      for (k = 1; k <= count; k++) if (isTool(CMD[PIDS[k]])) TOOL[PIDS[k]] = 1
      cur = seed
      while ((PPID[cur] in TOOL) && PPID[cur] != 1) cur = PPID[cur]
      set[cur] = 1
      changed = 1
      while (changed) {
        changed = 0
        for (k = 1; k <= count; k++) { pid = PIDS[k]; if (!(pid in set) && (PPID[pid] in set)) { set[pid] = 1; changed = 1 } }
      }
      for (pid in set) print pid
    }')"
  [ -z "${kill_pids}" ] && return 1

  kill_list=" $(printf '%s\n' "${kill_pids}" | tr '\n' ' ')"
  report="$(printf '%s\n' "${table}" | awk -v list="${kill_list}" '
    BEGIN { n = split(list, a, " "); for (i = 1; i <= n; i++) if (a[i] != "") want[a[i]] = 1 }
    { if (($1 + 0) in want) { cmd = ""; for (i = 6; i <= NF; i++) cmd = (i == 6 ? $i : cmd " " $i); printf "pid=%s rssMB=%d age=%s %s\n", $1, $4 / 1024, $5, cmd } }')"

  if [ "${DRY_RUN}" = "1" ]; then
    log "DRY-RUN would kill: ${breach_reason}; tree=[${kill_list} ]"
    printf '%s\n' "${report}" | while IFS= read -r line; do log "     ${line}"; done
    return 0
  fi

  # Kill everything at once so no parent can reparent a child between our kills, then re-check.
  # shellcheck disable=SC2086
  kill -9 ${kill_list} 2>/dev/null
  sleep 1
  local still="" p
  for p in ${kill_list}; do
    kill -0 "${p}" 2>/dev/null && still="${still} ${p}"
  done
  # shellcheck disable=SC2086
  [ -n "${still}" ] && kill -9 ${still} 2>/dev/null
  log "KILL ${breach_reason}; tree=[${kill_list} ] survivors=[${still} ]"
  printf '%s\n' "${report}" | while IFS= read -r line; do log "     ${line}"; done
  osascript -e "display notification \"${breach_reason}. The test process tree was killed.\" with title \"DevAnyWhere test watchdog\"" >/dev/null 2>&1 || true
  return 0
}

for _ in 1 2 3 4 5 6; do
  [ "${_}" -gt "${MAX_TREES_PER_TICK}" ] && break
  pass || break
  [ "${DRY_RUN}" = "1" ] && break
done
exit 0
