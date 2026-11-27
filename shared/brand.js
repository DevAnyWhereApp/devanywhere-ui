// Single source of truth for DevAnyWhere brand identity.
// Mirrors: src/shared/brand.ts (frontend).
// TODO(brand): appId is still a placeholder; replace it when the desktop bundle identifier is finalized.
const domain = 'devanywhere.cn';

export default {
  productName: 'DevAnyWhere',
  packageName: '@devanywhere/ui',
  // Published to public npm (registry.npmjs.org). Pinning a private registry
  // here once caused update checks to 404 into a false "up to date".
  packageRegistry: 'https://registry.npmjs.org',
  cliBin: 'devanywhere-ui',
  domain,
  githubOrg: 'DevAnyWhereApp',
  appId: 'com.devanywhere.desktop', // TODO(brand)
  ipcPrefix: 'devanywhere-desktop:',
  bridgeName: 'devanywhereDesktop',
  configDirName: '.devanywhere',
  envPrefix: 'DEVANYWHERE_',
  mcpServerPrefix: 'devanywhere-',
  vapidSubject: 'mailto:noreply@devanywhere.cn',
  // Component update channel. Empty by design in the open-source build:
  // self-hosted installs must not be pulled into any specific operator's
  // update channel. Operators inject their own manifest URL at build time.
  componentManifestUrl: '',
};
