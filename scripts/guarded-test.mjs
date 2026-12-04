#!/usr/bin/env node
// scripts/guarded-test.mjs — run a test command inside its own process group under hard limits.
//
//   node scripts/guarded-test.mjs [--timeout-s N] [--footprint-mb N] [--group-mb N] [--grace-s N] -- <command> [args...]
//   node scripts/guarded-test.mjs vitest run src/foo.test.tsx        (the `--` is optional)
//
// Why this exists (design-proposals/m3x/X1-412-GATE-RECORD.md, 「12-04 二次崩溃根因」):
// a hung test worker can allocate off-heap memory that no V8 heap limit sees, and vitest's own
// timeouts cannot fire inside a synchronous loop. On macOS there is no reliable RLIMIT for a
// 64-bit process, so the only general bound is an outside process killing the whole tree.
// This wrapper is that process. When a limit is crossed the entire tree — including workers
// orphaned under launchd — gets SIGKILL and the wrapper exits with code 86.
//
// Limits come from flags, then GUARDED_TEST_* environment variables, then these defaults:
//   --timeout-s     1800  wall clock for the whole run; 5400 when the command is a Playwright run
//                         (a full parity suite is ~411 cases at ~25s each on 4 workers — 45 minutes
//                         and up, X1-412-GATE-RECORD.md 2026-12-05 — so 1800 would kill every full
//                         run while it is still making progress)
//   --footprint-mb  3072  per process; phys_footprint on macOS (includes compressed pages —
//                         RSS alone is not enough, the kernel squeezes a runaway's RSS while
//                         its ledger keeps growing), RSS elsewhere
//   --group-mb      6144  sum over the whole tree
// GUARDED_TEST=0 disables the guard (CI can opt out); GUARDED_TEST_QUIET=1 silences the summary.
import { spawn, spawnSync } from 'node:child_process'
import { constants as osConstants } from 'node:os'
import path from 'node:path'

const MB = 1024 * 1024
const IS_DARWIN = process.platform === 'darwin'
const err = (s) => process.stderr.write(s + '\n')
const envNum = (name, fallback) => {
  const v = Number(process.env[name])
  return Number.isFinite(v) && v > 0 ? v : fallback
}

const usage = () =>
  err('usage: node scripts/guarded-test.mjs [--timeout-s N] [--footprint-mb N] [--group-mb N] [--grace-s N] -- <command> [args...]')

// Only used when neither the flag nor GUARDED_TEST_TIMEOUT_S sets the wall clock, so a caller can
// still tighten or loosen it from the environment. Forms matched: `playwright test …`,
// `npx playwright test …`, `node …/playwright test …` (npm scripts put node_modules/.bin on PATH).
const PLAYWRIGHT_TIMEOUT_S = 5400
const looksLikePlaywright = (command) =>
  command.slice(0, 3).some(
    (a, i) => /(^|[/\\])playwright(\.c?js)?$/.test(a) && (i === 0 || /^(node|npx)$/i.test(command[i - 1])),
  )

const parseArgs = (argv) => {
  const opts = {
    timeoutS: envNum('GUARDED_TEST_TIMEOUT_S', 1800),
    footprintMB: envNum('GUARDED_TEST_FOOTPRINT_MB', 3072),
    groupMB: envNum('GUARDED_TEST_GROUP_MB', 6144),
    pollMs: envNum('GUARDED_TEST_POLL_MS', 1000),
    graceS: envNum('GUARDED_TEST_GRACE_S', 10),
  }
  let timeoutGiven = Number(process.env.GUARDED_TEST_TIMEOUT_S) > 0
  let i = 0
  for (; i < argv.length; i++) {
    const a = argv[i]
    const take = () => {
      const v = Number(argv[++i])
      if (!Number.isFinite(v) || v <= 0) {
        err(`guarded-test: invalid value for ${a}`)
        process.exit(2)
      }
      return v
    }
    if (a === '--') {
      i++
      break
    }
    if (a === '--timeout-s') {
      opts.timeoutS = take()
      timeoutGiven = true
    }
    else if (a === '--footprint-mb') opts.footprintMB = take()
    else if (a === '--group-mb') opts.groupMB = take()
    else if (a === '--grace-s') opts.graceS = take()
    else if (a === '--help' || a === '-h') {
      usage()
      process.exit(0)
    } else break
  }
  const command = argv.slice(i)
  if (!timeoutGiven && looksLikePlaywright(command)) opts.timeoutS = PLAYWRIGHT_TIMEOUT_S
  return { opts, command }
}

const sleepSync = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms)

// pid, ppid, pgid, rss for every process on the machine (no command column: this is the hot path).
const readTable = () => {
  const out = spawnSync('ps', ['-axo', 'pid=,ppid=,pgid=,rss='], { encoding: 'utf8', maxBuffer: 16 * MB })
  if (out.status !== 0) return null
  const procs = new Map()
  for (const line of out.stdout.split('\n')) {
    const m = /^\s*(\d+)\s+(\d+)\s+(\d+)\s+(\d+)\s*$/.exec(line)
    if (m) procs.set(Number(m[1]), { pid: Number(m[1]), ppid: Number(m[2]), pgid: Number(m[3]), rssKB: Number(m[4]) })
  }
  return procs
}

// The tree: everything in the command's process group, plus every transitive descendant.
// The group catches workers orphaned under launchd; the ancestry catches children that
// started their own group (Playwright browsers do).
const treeOf = (procs, rootPid) => {
  const root = procs.get(rootPid)
  const pgid = root ? root.pgid : rootPid
  const set = new Set()
  for (const p of procs.values()) if (p.pgid === pgid && p.pid !== process.pid) set.add(p.pid)
  if (root) set.add(rootPid)
  let changed = true
  while (changed) {
    changed = false
    for (const p of procs.values()) {
      if (!set.has(p.pid) && p.pid !== process.pid && set.has(p.ppid)) {
        set.add(p.pid)
        changed = true
      }
    }
  }
  set.delete(process.pid)
  return { set, pgid }
}

// macOS only: phys_footprint in bytes per pid. Returns {} when the batch could not be read
// cleanly (a process died between ps and footprint) — callers then fall back to RSS.
const footprints = (pids) => {
  const map = new Map()
  if (!IS_DARWIN || pids.length === 0) return map
  const out = spawnSync('footprint', ['-f', 'bytes', ...pids.map(String)], {
    encoding: 'utf8',
    maxBuffer: 64 * MB,
  })
  const values = [...(out.stdout || '').matchAll(/phys_footprint:\s+(\d+)\s+B/g)].map((m) => Number(m[1]))
  if (values.length === pids.length) pids.forEach((pid, i) => map.set(pid, values[i]))
  return map
}

const describe = (pids) => {
  const out = spawnSync('ps', ['-o', 'pid=,ppid=,rss=,etime=,command=', '-p', pids.join(',')], {
    encoding: 'utf8',
    maxBuffer: 4 * MB,
  })
  return (out.stdout || '')
    .split('\n')
    .filter(Boolean)
    .map((l) => '  ' + l.trimEnd().slice(0, 170))
    .join('\n')
}

const killTree = (rootPid) => {
  let last = new Set()
  for (let pass = 0; pass < 5; pass++) {
    const procs = readTable()
    if (!procs) break
    const { set, pgid } = treeOf(procs, rootPid)
    last = set
    if (set.size === 0) return true
    try {
      process.kill(-pgid, 'SIGKILL')
    } catch {}
    for (const pid of set) {
      try {
        process.kill(pid, 'SIGKILL')
      } catch {}
    }
    sleepSync(300)
  }
  return last.size === 0
}

const runUnguarded = (command) => {
  const child = spawn(command[0], command.slice(1), { stdio: 'inherit', env: process.env })
  child.on('error', (e) => {
    err(`guarded-test: cannot start ${command[0]}: ${e.message}`)
    process.exit(127)
  })
  child.on('exit', (code, signal) => {
    process.exit(code ?? (signal ? 128 + (osConstants.signals[signal] || 0) : 1))
  })
}

const main = () => {
  const { opts, command } = parseArgs(process.argv.slice(2))
  if (command.length === 0) {
    usage()
    process.exit(2)
  }
  if (process.env.GUARDED_TEST === '0' || process.platform === 'win32') {
    runUnguarded(command)
    return
  }

  const quiet = process.env.GUARDED_TEST_QUIET === '1'
  const limits = `footprint ${opts.footprintMB}MB/process, group ${opts.groupMB}MB, timeout ${opts.timeoutS}s`

  // detached: true → setsid → the command leads its own process group and session.
  const child = spawn(command[0], command.slice(1), { stdio: 'inherit', detached: true, env: process.env })
  let rootPid = child.pid
  let started = false
  child.on('error', (e) => {
    // Bare `vitest` / `playwright` outside npm scripts: PATH lacks node_modules/.bin, so retry there.
    if (!started && e.code === 'ENOENT' && !command[0].includes('/')) {
      const bin = path.join(process.cwd(), 'node_modules', '.bin', command[0])
      const retry = spawn(bin, command.slice(1), { stdio: 'inherit', detached: true, env: process.env })
      rootPid = retry.pid
      retry.on('error', (e2) => {
        err(`guarded-test: cannot start ${command[0]}: ${e2.message}`)
        process.exit(127)
      })
      retry.on('exit', onExit)
      return
    }
    err(`guarded-test: cannot start ${command[0]}: ${e.message}`)
    process.exit(127)
  })

  let exited = false
  let exitCode = null
  let exitSignal = null
  const onExit = (code, signal) => {
    exited = true
    exitCode = code
    exitSignal = signal
  }
  child.on('spawn', () => {
    started = true
  })
  child.on('exit', onExit)

  for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP']) {
    process.on(sig, () => {
      killTree(rootPid)
      process.exit(128 + (osConstants.signals[sig] || 0))
    })
  }

  const t0 = Date.now()
  const elapsedS = () => ((Date.now() - t0) / 1000).toFixed(1)
  let peakSingle = 0
  let peakGroup = 0
  let breach = null

  const finish = (code, note) => {
    if (!quiet) {
      err(
        `guarded-test: exit=${code} elapsed=${elapsedS()}s peak=${Math.round(peakSingle / MB)}MB/${opts.footprintMB}MB ` +
          `group=${Math.round(peakGroup / MB)}MB/${opts.groupMB}MB${note ? ' — ' + note : ''}`,
      )
    }
    process.exit(code)
  }

  const poll = () => {
    if (breach) return
    if (!exited) {
      const procs = readTable()
      if (procs) {
        const { set } = treeOf(procs, rootPid)
        const pids = [...set]
        const big = pids.filter((pid) => (procs.get(pid)?.rssKB || 0) * 1024 >= 100 * MB)
        const fp = footprints(big)
        let sum = 0
        let maxPid = null
        for (const pid of pids) {
          const bytes = fp.get(pid) ?? (procs.get(pid)?.rssKB || 0) * 1024
          sum += bytes
          if (bytes > peakSingle) {
            peakSingle = bytes
            maxPid = pid
          }
        }
        if (sum > peakGroup) peakGroup = sum
        if (peakSingle > opts.footprintMB * MB) breach = { reason: 'footprint', pid: maxPid }
        else if (sum > opts.groupMB * MB) breach = { reason: 'group', pid: maxPid }
        else if (Date.now() - t0 > opts.timeoutS * 1000) breach = { reason: 'timeout', pid: rootPid }
      }
      if (breach) {
        const procsNow = readTable()
        const { set } = procsNow ? treeOf(procsNow, rootPid) : { set: new Set() }
        err(
          `\n=== guarded-test: BREACH (${breach.reason}, pid ${breach.pid}) after ${elapsedS()}s — limits: ${limits} ===\n` +
            describe([...set]) +
            `\nThe whole process tree was SIGKILLed. Do NOT re-run the same command unchanged — bisect it first ` +
            `(EXECUTION-RULES 规则四).\n`,
        )
        killTree(rootPid)
        finish(86, `BREACH ${breach.reason}`)
        return
      }
      setTimeout(poll, opts.pollMs)
      return
    }

    // Root exited: give well-behaved children a moment to follow, then sweep stragglers.
    const graceDeadline = Date.now() + opts.graceS * 1000
    const sweep = () => {
      const procs = readTable()
      const { set } = procs ? treeOf(procs, rootPid) : { set: new Set() }
      if (set.size === 0) {
        const code = exitCode ?? (exitSignal ? 128 + (osConstants.signals[exitSignal] || 0) : 1)
        finish(code)
        return
      }
      if (Date.now() < graceDeadline) {
        setTimeout(sweep, 250)
        return
      }
      err(
        `\n=== guarded-test: ${set.size} straggler(s) still alive ${opts.graceS}s after the command exited — killing ===\n` +
          describe([...set]),
      )
      killTree(rootPid)
      const code = exitCode ?? (exitSignal ? 128 + (osConstants.signals[exitSignal] || 0) : 1)
      finish(code, `killed ${set.size} straggler(s)`)
    }
    sweep()
  }
  poll()
}

main()
