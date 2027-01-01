// 產生 out/ 底下的 Mac app。請在 macOS 上執行；沒有開發者憑證時用 ad-hoc 簽章。
import { packager } from '@electron/packager';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = fileURLToPath(new URL('..', import.meta.url));
const { devDependencies } = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8'));
const icon = path.join(root, 'icon.icns');
const [out] = await packager({
  dir: path.join(root, 'app'), out: path.join(root, 'out'), name: '我的工作流',
  platform: 'darwin', arch: process.env.ARCH || 'arm64', electronVersion: devDependencies.electron,
  appBundleId: process.env.BUNDLE_ID || 'io.github.owenlab1121.myworkflow',
  appCategoryType: 'public.app-category.productivity',
  extendInfo: { NSAppleEventsUsageDescription: '把你選擇匯出的項目新增到「提醒事項」。' },
  ...(existsSync(icon) ? { icon } : {}), overwrite: true, prune: false, asar: false
});
if (process.platform === 'darwin') execFileSync('codesign', ['--force', '--deep', '--sign', '-', path.join(out, '我的工作流.app')], { stdio: 'inherit' });
console.log(out);
