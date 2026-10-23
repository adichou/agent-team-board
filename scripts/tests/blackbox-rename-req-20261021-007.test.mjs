// 重命名后的公共入口回归：实际铺设并读取同一份内存用例数据。
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { bootAtbEnvironment } from './web-actions/utils.mjs';
import { boardData, item } from './blackbox/baord-data.mjs';
import { BOARD_ROOT } from './blackbox/utils.mjs';

if (!vm.SourceTextModule) {
  const child = spawnSync(process.execPath, ['--experimental-vm-modules', fileURLToPath(import.meta.url)], { stdio: 'inherit', timeout: 30_000 });
  assert.ifError(child.error);
  process.exit(Number(child.status !== 0));
}

/**
 * 编号：BB-RENAME-01；单号：REQ-20261021-007。
 * 场景：从 blackbox 目录使用公共数据初始化与公共方法。
 * 输入：单个需求和空的内存文件系统。
 * 预期：需求正确铺设，新聚合入口可发现，旧目录和入口已移除。
 */
test('BB-RENAME-01 renamed helpers initialize memory data and expose the runner', async t => {
  const requirement = item(1, { title: '黑盒目录初始化' });
  const environment = await bootAtbEnvironment(boardData({ items: [requirement] }));
  t.after(environment.dispose);
  const state = JSON.parse(environment.fs.readTextFile(`${BOARD_ROOT}/runtime/status/${requirement.id}.json`));
  assert.equal(state.title, requirement.title);
  assert.equal(existsSync(new URL('./blackbox.test.mjs', import.meta.url)), true);
  assert.equal(existsSync(new URL('./subcutaneous/', import.meta.url)), false);
  assert.equal(existsSync(new URL('./subcutaneous.test.mjs', import.meta.url)), false);
});
