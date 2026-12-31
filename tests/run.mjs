// 測試總跑者：npm test
// 新增測試檔時，在下面 SUITES 加一行即可。
import { existsSync } from 'node:fs';

const SUITES = [
  './worldbook.test.mjs',
  './memory.test.mjs',
  './budget.test.mjs',
  './messageContent.test.mjs',
  './requestParams.test.mjs',
  './entryGroups.test.mjs',
  './storage.test.mjs',
  './bigStorage.test.mjs',
  './backup.test.mjs',
];

let total = 0;
let passed = 0;
let failed = 0;

console.log('');
for (const path of SUITES) {
  const url = new URL(path, import.meta.url);
  // 只在「測試檔本身」不存在時跳過。其他錯誤一律拋出，
  // 不然真正的 import 失敗會被誤當成「檔案還沒建立」而靜默跳過。
  if (!existsSync(url)) {
    console.log(`（略過尚未建立的 ${path}）`);
    continue;
  }
  const mod = await import(url.href);
  const result = await mod.default();
  total += result.total;
  passed += result.passed;
  failed += result.failed;
}

console.log('');
if (failed === 0) {
  console.log(`✅ 全部通過：${passed}/${total}`);
} else {
  console.log(`❌ 有 ${failed} 項失敗（${passed}/${total} 通過）`);
  process.exit(1);
}
