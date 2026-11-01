// 发布页构建状态事件（黑盒归组）：来自 build-snapshot-bug-20261026-003.test.mjs 原文件
// （REQ-20261031-004「已是黑盒形态，直接归组」），页面行为与监听器覆盖率自证口径原样保留。
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { createInstrumenter } from 'istanbul-lib-instrument';
import liteBrowser from 'litenvi-node/lite-browser.mjs';
import { openBuild, selectVersion, VERSION, versionFile } from './lite-build-util.mjs';
import { installModuleResources } from '../../lib/browser-module-resources.mjs';

const sourceFile = fileURLToPath(new URL('../../../web/app.js', import.meta.url));
const sha = text => createHash('sha256').update(text).digest('hex');

/**
 * 场景：发布页选择第二版本并修改名称，连续刷新两次恢复选中版本和保存内容。
 * 输入：【文件】草稿版本 v1.0 与 BLD-20261008-002/v2.0。
 * 【界面】选择第二版本，编辑名称为「快照恢复版本」，保存后刷新两次并打开编辑器。
 * 预期：刷新不丢选中版本；两次重读名称一致且仅一次保存；完整源码 SHA-256 一致，
 * 新增事件监听器实际执行，监听器内所有分支覆盖 100%。
 * 单号：BUG-20261026-003
 */
test('构建状态事件保存选中版本，刷新两次恢复并自证监听器覆盖', { timeout: 60_000 }, async t => {
  const source = readFileSync(sourceFile, 'utf8');
  const expectedSha = sha(source);
  const instrumenter = createInstrumenter();
  const instrumented = instrumenter.instrumentSync(source, sourceFile);
  const second = { ...VERSION, id: 'BLD-20261008-002', name: 'v2.0' };
  t.after(() => assert.equal(sha(readFileSync(sourceFile, 'utf8')), expectedSha, '成功或失败收口时生产源码均不得变化'));
  const f = await openBuild(t, { versions: [VERSION, second], async setup() {
    await installModuleResources(t, liteBrowser.page(), {
      '/app.js': `${instrumented}\nglobalThis.ATB_BUILD_SNAPSHOT_SHA = ${JSON.stringify(expectedSha)};`,
    });
  } });
  assert.equal(f.requests('POST', '/api/build/version/save').length, 0, '初始读取不得保存版本');
  await selectVersion(f, second.id);
  await f.page.locator('#bldEditInfo').click();
  await f.page.locator('#bldPlanNameInput').fill('快照恢复版本');
  await f.page.locator('#bldPlanSave').click();
  await expect(f.page.locator('#bldPlanNameInput')).toHaveCount(0);
  const stored = JSON.parse(f.environment.fs.readTextFile(versionFile(second.id)));
  assert.equal(stored.name, '快照恢复版本', '修改应真实落盘到第二版本');
  assert.deepEqual(JSON.parse(f.environment.fs.readTextFile(versionFile(VERSION.id))), VERSION, '未选中版本不得被修改');

  for (let i = 0; i < 2; i++) {
    await f.page.reload();
    await expect(f.page.locator('#bldEditInfo')).toBeVisible();
    await f.page.locator('#bldEditInfo').click();
    await expect(f.page.locator('#bldPlanNameInput')).toHaveValue(stored.name);
    await f.page.locator('#bldPlanCancel').click();
    assert.deepEqual(JSON.parse(f.environment.fs.readTextFile(versionFile(second.id))), stored, '刷新重读不得改写保存内容');
  }
  assert.equal(f.requests('POST', '/api/build/version/save').length, 1, '保存一次，刷新两次不能重复保存');

  const probes = await f.page.evaluate(() => ({ coverage: globalThis.__coverage__, sha: globalThis.ATB_BUILD_SNAPSHOT_SHA }));
  assert.equal(probes.sha, expectedSha, '浏览器执行源码 SHA-256 应与插桩输入一致');
  assert.equal(sha(readFileSync(sourceFile, 'utf8')), expectedSha, '执行期间生产源码不得变化');
  const line = source.slice(0, source.indexOf("window.addEventListener('atb:build-state'")).split('\n').length;
  const data = probes.coverage[sourceFile];
  const entry = Object.entries(data.fnMap).find(([, fn]) => fn.loc.start.line === line);
  assert.ok(entry, '必须存在构建状态事件监听器探针');
  assert.ok(data.f[entry[0]] > 0, '新增监听器必须在真实页面交互中执行');
  const branches = Object.entries(data.branchMap).filter(([, branch]) => branch.loc.start.line >= entry[1].loc.start.line && branch.loc.end.line <= entry[1].loc.end.line)
    .flatMap(([id]) => data.b[id]);
  assert.deepEqual(branches.filter(count => count === 0), [], '新增监听器全部分支必须覆盖 100%');
  console.log(`构建快照监听器已执行，分支 ${branches.length}/${branches.length}，源码 SHA-256 已核验`);
});
