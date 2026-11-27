# Security Policy

## Reporting a vulnerability

Please **do not** open a public GitHub issue for security vulnerabilities.
Report them privately via this repository's **Security tab → "Report a vulnerability"** (GitHub private vulnerability reporting). We aim to acknowledge within 72 hours.

For non-security bugs, open a regular issue.

## Supported versions

Only the latest release line (currently 3.49.x) receives security fixes.

## Threat model (read before deploying)

**BYOK credentials are stored in plaintext at rest.** The server keeps user-provided third-party credentials (API tokens for GitHub/GitLab/Bitbucket, agent CLI session material) in a local SQLite database (`DATABASE_PATH`, default under `~/.devanywhere/`) without at-rest encryption. Consequences you accept by deploying:

- Anyone who can read the database file can read those tokens. The trust boundary is the host OS account — keep the data directory at `0700` and the machine's login accounts tight.
- Backups of the data directory are backups of those credentials. Protect them the same way.

**Loopback by default.** The server binds `127.0.0.1` unless you set `HOST`. Login is optional and off by default (`auth-required` unset). Before any of the following, enable authentication first:

- setting `HOST` to anything other than loopback,
- putting the server behind a reverse proxy / tunnel,
- exposing it on a LAN or the public internet.

**Local CLI execution.** By design, this app runs agent CLIs and shell commands on the host with the host user's privileges. Do not expose the UI to anyone you would not hand a shell to.

**Dependency advisories.** We track `npm audit` and GitHub Dependabot alerts; please report dependency-related concerns through the same private channel if they are exploitable in our usage.
