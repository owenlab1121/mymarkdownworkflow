// 產生 out/ 底下的 app，預設打包目前的系統。TARGET=win32 或 darwin、ARCH=x64 或 arm64 可指定其他版本。
// Mac 版沒有開發者憑證，用 ad-hoc 簽章；這一步只能在 macOS 上做。
import { packager } from '@electron/packager';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = fileURLToPath(new URL('..', import.meta.url)), platform = process.env.TARGET || (process.platform === 'win32' ? 'win32' : 'darwin'), win = platform === 'win32';
const { devDependencies } = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8'));
const [out] = await packager({
  dir: path.join(root, 'app'), out: path.join(root, 'out'), name: '我的工作流',
  platform, arch: process.env.ARCH || (win ? 'x64' : 'arm64'), electronVersion: devDependencies.electron,
  icon: path.join(root, win ? 'icon.ico' : 'icon.icns'),
  win32metadata: { ProductName: '我的工作流', FileDescription: '我的工作流', CompanyName: 'myworkflow' },
  appBundleId: process.env.BUNDLE_ID || 'io.github.owenlab1121.myworkflow',
  appCategoryType: 'public.app-category.productivity',
  extendInfo: {
    NSCalendarsFullAccessUsageDescription: '在小月曆下方顯示當日行程，只讀取，不修改。',
    NSCalendarsUsageDescription: '在小月曆下方顯示當日行程，只讀取，不修改。',
    NSAppleEventsUsageDescription: '把你選擇匯出的項目新增到「提醒事項」。'
  },
  overwrite: true, prune: false, asar: false
});
if (!win && process.platform === 'darwin') execFileSync('codesign', ['--force', '--deep', '--sign', '-', path.join(out, '我的工作流.app')], { stdio: 'inherit' });
console.log(out);
