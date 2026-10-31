import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { createInstrumenter } from 'istanbul-lib-instrument';
import liteBrowser from 'litenvi-node/lite-browser.mjs';
import { openBoard, PROJECT_ROOT, REGISTRY_FILE } from './blackbox/lite-board.mjs';
import { installModuleResources } from './lib/browser-module-resources.mjs';

const sourceFile = fileURLToPath(new URL('../web/actions/app.mjs', import.meta.url));
const sha = text => createHash('sha256').update(text).digest('hex');

/**
 * 场景：从项目管理界面完成路径预检、拒绝与二次确认，核验提交按钮及变更函数分支。
 * 输入：【文件】未初始化目录 /mock/new-a、/mock/new-b 与 /mock/new-git/sub；已初始化目录 /mock/existing。
 * 【Git】/mock/new-git/.git 为独立仓库标记。【界面】解析 new-a、模拟自动填充 new-b、
 * 解析缺失目录和已初始化目录、解析 Git 子目录，最后解析主项目并二次确认。
 * 预期：成功预检立即显示确认初始化，拒绝后恢复解析路径；确认前零初始化写入；
 * 确认仅初始化一次；完整源码插桩的 SHA-256 一致，submitProjInit 全部分支覆盖 100%。
 * 单号：BUG-20261026-001
 */
test('项目预检反馈与按钮状态同步，并自证变更函数全分支', { timeout: 60_000 }, async t => {
  const source = readFileSync(sourceFile, 'utf8');
  const instrumenter = createInstrumenter({ esModules: true });
  const instrumented = instrumenter.instrumentSync(source, sourceFile);
  const expectedSha = sha(source);
  t.after(() => assert.equal(sha(readFileSync(sourceFile, 'utf8')), expectedSha, '成功或失败收口时生产源码均不得变化'));
  const f = await openBoard(t, { uninitializedBoard: true, async setup() {
    await installModuleResources(t, liteBrowser.page(), {
      '/actions/app.mjs': `${instrumented}\nglobalThis.ATB_PREVIEW_SOURCE_SHA = ${JSON.stringify(expectedSha)};`,
    });
  }, seed(fs) {
    for (const root of ['/mock/new-a', '/mock/new-b', '/mock/new-git/sub', '/mock/new-git/.git']) fs.mkdirSync(root, { recursive: true });
    for (const part of ['data/requirements', 'data/bugs', 'runtime/status']) fs.mkdirSync(`/mock/existing/agent-team-board/${part}`, { recursive: true });
    fs.writeFileSync(REGISTRY_FILE, JSON.stringify({ version: 1, projects: [PROJECT_ROOT, '/mock/existing'] }));
  } });
  await f.page.locator('#btnProjManage').click();
  await expect(f.page.locator('#projModalWrap')).toBeVisible();
  await expect(f.page.locator('#projSubmit')).toHaveText('解析路径');
  assert.equal(f.requests('POST', '/api/init').length, 0, '初始状态不得有初始化写入');

  await f.page.locator('#projPath').fill('/mock/new-a');
  await f.page.locator('#projSubmit').click();
  await expect(f.page.locator('#projTarget')).toContainText('/mock/new-a/agent-team-board');
  await expect(f.page.locator('#projSubmit')).toHaveText('确认初始化');
  await expect(f.page.locator('#projSubmit')).toBeEnabled();
  await f.page.locator('#projPath').evaluate(input => { input.value = '/mock/new-b'; });
  await f.page.locator('#projSubmit').click();
  await expect(f.page.locator('#projTarget')).toContainText('/mock/new-b/agent-team-board');
  await expect(f.page.locator('#projSubmit')).toHaveText('确认初始化');
  assert.equal(f.requests('POST', '/api/init').length, 0, '表单值改变后必须重新预检，不能初始化旧目标');

  await f.page.locator('#projPath').fill('/mock/missing');
  await f.page.locator('#projSubmit').click();
  await expect(f.page.locator('#projNotice')).toContainText('解析失败');
  await expect(f.page.locator('#projSubmit')).toHaveText('解析路径');
  await expect(f.page.locator('#projSubmit')).toBeEnabled();
  await f.page.locator('#projPath').fill('/mock/existing');
  await f.page.locator('#projSubmit').click();
  await expect(f.page.locator('#projNotice')).toContainText('该目录已初始化');
  await expect(f.page.locator('#projSubmit')).toHaveText('解析路径');
  await expect(f.page.locator('#projSubmit')).toBeEnabled();

  await f.page.locator('#projPath').fill('/mock/new-git/sub');
  await f.page.locator('#projSubmit').click();
  await expect(f.page.locator('#projTarget')).toContainText('数据写入仓库根');
  await expect(f.page.locator('#projSubmit')).toHaveText('确认初始化');
  await f.page.locator('#projPath').fill(PROJECT_ROOT);
  await expect(f.page.locator('#projSubmit')).toHaveText('解析路径');
  await f.page.locator('#projSubmit').click();
  await expect(f.page.locator('#projSubmit')).toHaveText('确认初始化');
  assert.equal(f.requests('POST', '/api/init').length, 0, '所有预检步骤均不得提前初始化');
  await f.page.locator('#projSubmit').click();
  await expect(f.page.locator('#projModalWrap')).toBeHidden();
  assert.equal(f.requests('POST', '/api/init').length, 1, '二次确认恰好初始化一次');
  assert.equal(f.environment.fs.exists(`${PROJECT_ROOT}/agent-team-board/runtime/config.json`), true, '确认后的看板配置必须真实落盘');
  assert.equal(f.environment.fs.exists('/mock/new-b/agent-team-board'), false, '旧预检目标不得被初始化');

  const probes = await f.page.evaluate(() => ({ coverage: globalThis.__coverage__, sha: globalThis.ATB_PREVIEW_SOURCE_SHA }));
  assert.equal(probes.sha, expectedSha, '浏览器执行源码 SHA-256 必须与插桩输入一致');
  assert.equal(sha(readFileSync(sourceFile, 'utf8')), expectedSha, '执行期间生产源码不得变化');
  const data = probes.coverage[sourceFile];
  const [functionId, fn] = Object.entries(data.fnMap).find(([, entry]) => entry.name === 'submitProjInit');
  assert.ok(data.f[functionId] > 0, '修改函数必须实际执行');
  const branches = Object.entries(data.branchMap).filter(([, branch]) => branch.loc.start.line >= fn.loc.start.line && branch.loc.end.line <= fn.loc.end.line)
    .flatMap(([id, branch]) => data.b[id].map((count, index) => ({ line: branch.loc.start.line, index, count })));
  assert.ok(branches.length > 0, '修改函数必须具有实际插桩分支');
  assert.deepEqual(branches.filter(branch => branch.count === 0), [], 'submitProjInit 分支覆盖必须达到 100%');
  console.log(`submitProjInit 分支 ${branches.length}/${branches.length}，源码 SHA-256 已核验`);
});
