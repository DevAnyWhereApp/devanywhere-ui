// Mirror of shared/brand.js — keep in sync.
const domain = 'devanywhere.cn';

export const brand = {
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
} as const;
