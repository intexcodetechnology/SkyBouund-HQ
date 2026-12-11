// Read-only branding verification. Asset generation is scripts/build-brand-assets.cjs.
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const cli = path.join(path.dirname(require.resolve('@playwright/test/package.json')), 'cli.js');
const result = spawnSync(process.execPath, [cli, 'test', 'tests/Browser/branding.spec.ts'], { cwd: path.resolve(__dirname, '..'), stdio: 'inherit', env: process.env });
process.exitCode = result.status ?? 1;
