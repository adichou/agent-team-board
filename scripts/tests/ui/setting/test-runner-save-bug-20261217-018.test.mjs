import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_BOARD_ROOT, i_PROJECT_ROOT } from '../../lib/lite-board.mjs';
import { i_openSettings } from '../../lib/setting_util.mjs';

/**
 * 场景：通过任务设置保存测试运行器配置并刷新。
 * 输入：TypeScript 项目、目录 tests、显式测试命令。
 * 预期：提示保存成功，两个字段写入设置文件并可从页面读回。
 * 单号：BUG-20261217-018。
 */
test('SC-01 测试运行器设置通过按钮保存并读回', async function test_SC01_测试运行器设置通过按钮保存并读回(t) {
  // 输入：播种 TypeScript 项目，从真实设置页面填写两个字段。
  const f = await i_openSettings(t, { seed(fs) {
    fs.writeFileSync(`${i_PROJECT_ROOT}/package.json`, JSON.stringify({ devDependencies: { typescript: '5.9.3' } }));
  } });
  const dirs = f.page.locator('#trtDirs');
  const command = f.page.locator('#trtTsTestCommand');
  const tsCommand = 'node --import tsx --test';
  await dirs.fill('tests');
  await command.fill(tsCommand);
  await f.page.locator('#trtSave').click();

  // 预期 1：保存按钮触发成功反馈。
  await expect(f.page.locator('#trtSave'), '保存结算后按钮应恢复可用').toBeEnabled();
  const status = await f.page.locator('#trtStatus').textContent();
  assert.equal(status, '已保存测试运行器设置', '测试运行器状态应显示保存成功');

  // 预期 2：生产服务真实持久化两项配置。
  const saved = JSON.parse(f.environment.fs.readTextFile(`${i_BOARD_ROOT}/runtime/tasks/settings.json`));
  assert.deepEqual(saved.testing.testDirs, ['tests'], '设置文件应包含填写的测试目录');
  assert.equal(saved.testing.tsTestCommand, tsCommand, '设置文件应包含填写的 TypeScript 命令');

  // 输入：整页刷新。
  await f.page.reload();
  // 预期 3：页面重新加载文件中的两个值。
  await expect(dirs, '刷新后应读回测试目录').toHaveValue('tests');
  await expect(command, '刷新后应读回 TypeScript 命令').toHaveValue(tsCommand);
});
