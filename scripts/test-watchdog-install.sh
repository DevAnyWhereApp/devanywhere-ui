#!/bin/bash
# scripts/test-watchdog-install.sh — manage the launchd job that runs scripts/test-watchdog.sh.
#
#   bash scripts/test-watchdog-install.sh            # install or update (copies the script, reloads the job)
#   bash scripts/test-watchdog-install.sh status     # job state, recent kills
#   bash scripts/test-watchdog-install.sh pause      # stop enforcing until `resume`
#   bash scripts/test-watchdog-install.sh resume
#   bash scripts/test-watchdog-install.sh uninstall  # remove the job and the installed copy
#
# The job is a StartInterval one-shot: launchd runs the script every 5 seconds and it exits
# immediately when no test tooling is running (~60 ms of work, nothing resident). Re-run
# `install` after editing scripts/test-watchdog.sh — launchd only ever runs the installed copy.
set -eu

LABEL="dev.agentinfra.test-watchdog"
BIN_DIR="${HOME}/.agent-infra/bin"
BIN="${BIN_DIR}/devanywhere-test-watchdog.sh"
PLIST_DIR="${HOME}/Library/LaunchAgents"
PLIST="${PLIST_DIR}/${LABEL}.plist"
LAUNCHD_LOG="${HOME}/Library/Logs/devanywhere-test-watchdog.launchd.log"
STATE_DIR="${HOME}/.devanywhere-test-watchdog"
KILL_LOG="${STATE_DIR}/watchdog.log"
SRC="$(cd "$(dirname "$0")" && pwd)/test-watchdog.sh"
DOMAIN="gui/$(id -u)"
INTERVAL="${DEVANYWHERE_TEST_WATCHDOG_INTERVAL:-5}"

write_plist() {
  cat > "${PLIST}" <<PLIST_EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>${LABEL}</string>
  <key>ProgramArguments</key>
  <array>
    <string>/bin/bash</string>
    <string>${BIN}</string>
  </array>
  <key>StartInterval</key><integer>${INTERVAL}</integer>
  <key>RunAtLoad</key><true/>
  <key>ThrottleInterval</key><integer>${INTERVAL}</integer>
  <key>LowPriorityIO</key><true/>
  <key>StandardOutPath</key><string>${LAUNCHD_LOG}</string>
  <key>StandardErrorPath</key><string>${LAUNCHD_LOG}</string>
</dict>
</plist>
PLIST_EOF
  # No ProcessType/Nice on purpose: a Background job gets its CPU throttled exactly when the
  # machine is under memory pressure, which is the one moment the watchdog must not be slow.
}

case "${1:-install}" in
  install)
    [ -f "${SRC}" ] || { echo "missing ${SRC}" >&2; exit 1; }
    mkdir -p "${BIN_DIR}" "${PLIST_DIR}" "${STATE_DIR}"
    cp "${SRC}" "${BIN}"
    chmod 755 "${BIN}"
    write_plist
    launchctl bootout "${DOMAIN}/${LABEL}" >/dev/null 2>&1 || true
    if ! launchctl bootstrap "${DOMAIN}" "${PLIST}"; then
      echo "launchctl bootstrap failed for ${LABEL}" >&2
      exit 1
    fi
    echo "installed ${LABEL}: ${BIN} every ${INTERVAL}s"
    exec "${0}" status
    ;;
  uninstall)
    launchctl bootout "${DOMAIN}/${LABEL}" >/dev/null 2>&1 || true
    rm -f "${PLIST}" "${BIN}"
    echo "removed ${LABEL} (job, plist and ${BIN}); kill log kept at ${KILL_LOG}"
    ;;
  status)
    if launchctl print "${DOMAIN}/${LABEL}" >/dev/null 2>&1; then
      launchctl print "${DOMAIN}/${LABEL}" | grep -E '^\s*(state|last exit code|run interval|runs) =' | sed 's/^ *//'
    else
      echo "${LABEL}: not loaded"
    fi
    [ -e "${STATE_DIR}/pause" ] && echo "PAUSED (${STATE_DIR}/pause exists)"
    if [ -f "${KILL_LOG}" ]; then
      echo "recent kills (${KILL_LOG}):"
      tail -n 12 "${KILL_LOG}" | sed 's/^/  /'
    else
      echo "no kills recorded yet"
    fi
    ;;
  pause)
    mkdir -p "${STATE_DIR}"
    touch "${STATE_DIR}/pause"
    echo "paused: the watchdog will not act until 'resume'"
    ;;
  resume)
    rm -f "${STATE_DIR}/pause"
    echo "resumed"
    ;;
  *)
    echo "usage: $0 [install|status|pause|resume|uninstall]" >&2
    exit 2
    ;;
esac
