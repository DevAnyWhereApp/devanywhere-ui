# Attribution — Project Stats

Pre-bundled plugin payload shipped with the devanywhere-ui component so the
plugin is present on first boot with zero network access and zero clicks.

- Upstream: https://github.com/cloudcli-ai/cloudcli-plugin-starter
- Vendored at upstream commit: `4895cd3fd33362471e739b786493aba048487bcc`
- License: MIT — see `LICENSE` (unchanged copy of the upstream file)

## What is vendored, and why nothing else

Only runtime artifacts ship here:

| File | Role |
| --- | --- |
| `manifest.json` | plugin registry contract (`scanPlugins()` discovery) |
| `icon.svg` | icon referenced by the manifest |
| `dist/` | `tsc` output — the manifest's `entry` (`dist/index.js`) and `server` (`dist/server.js`) live here |
| `LICENSE` | upstream MIT license text |

`src/`, `package.json`, `package-lock.json` and `node_modules` are deliberately
NOT vendored: the plugin has zero runtime dependencies (its imports are only
`node:fs`, `node:http`, `node:path` — verified at vendor time), so the built
`dist/` is self-contained JavaScript. Nothing here may add a runtime import —
the component bundle's reachability gate would not see a plugin's node_modules,
and a broken payload installs cleanly and then fails (NO-7).

## How to refresh

```bash
git clone https://github.com/cloudcli-ai/cloudcli-plugin-starter /tmp/plugin-starter
cd /tmp/plugin-starter && npm install && npm run build
cp manifest.json icon.svg LICENSE <repo>/bundled-plugins/project-stats/
rm -rf <repo>/bundled-plugins/project-stats/dist && cp -R dist <repo>/bundled-plugins/project-stats/dist
# then update the commit SHA in this file and the seed-service expected manifest name if it changed
```
