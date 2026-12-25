// REQ-20261221-011 红灯用例：发布清单对比标出受保护文件并提供「只看受保护」筛选（SPEC-04），
// 判定按项目自己的受保护路径清单（SPEC-05：夹具清单登记 arch/** 与 hooks/**，不止 arch/**）。
// 真实页面黑盒：lite 装配（内存卷 + 内存 git main/dev 双分支 + 真实服务端），创建版本计划后
// 打开构建页清单对比页签；接口行 protected 布尔、行「受保护」徽标与「只看受保护」筛选开关
// 都是本单尚未实现的新行为，登记用例当前红灯是预期（断言失败均为 ERR_ASSERTION：徽标文本
// 不含「受保护」、开关不可见、行 protected 为 undefined，非加载或等待错误）。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test'; // 仅用于等待就绪信号，决定性断言一律 node:assert
import { i_VERSION, i_openBuild } from '../../lib/lite-build-util.mjs';
import { i_boardData, i_PROJECT_ROOT } from '../../lib/lite-board.mjs';

const f_DIFF_TAB = '[data-step="diff"]';
const f_VERSION_ID = i_VERSION.id;

// 双分支共有基线：JS 项目清单与普通配置各一枚（写入 seed，随基线提交进 main 与 dev）。
function f_seedBaseFiles(fs) {
  fs.writeFileSync(`${i_PROJECT_ROOT}/package.json`, `${JSON.stringify({ name: 'release-demo', version: '1.0.0' }, null, 2)}\n`);
  fs.writeFileSync(`${i_PROJECT_ROOT}/tsconfig.json`, '{\n  "target": "es2022"\n}\n');
  fs.writeFileSync(`${i_PROJECT_ROOT}/README.md`, '# demo\n\n基线说明\n');
}

// dev 相对 main 的变更：新增受保护路径清单（arch/**，清单文件自身恒受保护）、新增 hooks/ 下
// 配置（命中 hooks/**）、修改普通配置 tsconfig.json（不受保护，供筛选核验它被隐藏）。
async function f_seedDevChanges(env) {
  const w = (p, s) => env.fs.writeTextFile(`${i_PROJECT_ROOT}/${p}`, s);
  w('arch/protected-paths.json', `${JSON.stringify({ version: 1, paths: ['arch/**', 'hooks/**'] }, null, 2)}\n`);
  w('hooks/hooks.json', '{\n  "hooks": {}\n}\n');
  w('tsconfig.json', '{\n  "target": "es2023",\n  "strict": true\n}\n');
  assert.equal(env.git.i_run(['add', '--', 'arch', 'hooks', 'tsconfig.json']).status, 0, '夹具变更应实际暂存');
  assert.equal(env.git.i_run(['commit', '-m', 'feat: dev 发布变更 REQ-20261221-011']).status, 0, '夹具应实际提交到 dev');
}

// 打开发布模块并进入清单对比页签，等左右分栏渲染落定。
async function f_openDiffPane(t) {
  const f = await i_openBuild(t, {
    versions: [{ ...i_VERSION, version: '2.0.2' }],
    ...i_boardData({ seed: f_seedBaseFiles, setup: f_seedDevChanges }),
  });
  await f.page.locator(f_DIFF_TAB).click();
  await f.page.locator('.bld-diff-split').waitFor();
  await f.page.locator('.bld-diff-dd-empty').waitFor();
  return f;
}

// 私有：读清单对比接口数据（构建页同源数据层）。
async function f_releaseDiff(f) {
  const res = await f.environment.http.request('GET', `/api/build/release-diff?id=${encodeURIComponent(f_VERSION_ID)}`);
  assert.equal(res.status, 200, `清单对比接口应可用，实得：${res.status} ${JSON.stringify(res.json)}`);
  return res.json;
}

/** 场景：SPEC-04 清单对比标出受保护文件并提供单独筛选。dev 相对 main 新增受保护路径清单
 * （清单文件自身，恒受保护）、hooks/hooks.json（命中清单 hooks/**）并修改普通配置
 * tsconfig.json（不受保护）；清单按项目自己的清单判定（SPEC-05 通用性）。
 * 输入：【数据】内存 git 双分支夹具 + 版本计划；【界面】打开清单对比页签读接口行、文件行
 * 徽标，点「只看受保护」开关再恢复。
 * 预期：接口三组行带 protected 布尔——arch/protected-paths.json 与 hooks/hooks.json 为 true
 * （配置变更组），tsconfig.json 为 false。
 * 预期 2：受保护行带「受保护」徽标，普通配置行不带。
 * 预期 3：存在受保护文件时清单对比出现「只看受保护」开关；开启后三组只剩受保护行
 * （tsconfig.json 消失、其余两组为空态），再点恢复全部行。
 * 单号：REQ-20261221-011
 */
test('SC-04 清单对比标出受保护文件并可只看受保护', async function testReleaseDiffMarksAndFiltersProtected(t) {
  const f = await f_openDiffPane(t);

  // 预期 1（SPEC-04 / SPEC-05 数据）：三组行带 protected 布尔，判定按项目自己的清单。
  const data = await f_releaseDiff(f);
  const configRows = data.groups.config || [];
  const byPath = Object.fromEntries(configRows.map((row) => [row.path, row]));
  assert.ok(byPath['arch/protected-paths.json'], `清单文件应进配置变更组，实际：${JSON.stringify(configRows.map((r) => r.path))}`);
  assert.ok(byPath['hooks/hooks.json'], `hooks/hooks.json 应按共享配置规则进配置变更组，实际：${JSON.stringify(configRows.map((r) => r.path))}`);
  assert.ok(byPath['tsconfig.json'], `tsconfig.json 应进配置变更组，实际：${JSON.stringify(configRows.map((r) => r.path))}`);
  assert.equal(byPath['arch/protected-paths.json'].protected, true, `清单文件自身应标记受保护，实际：${JSON.stringify(byPath['arch/protected-paths.json'])}`);
  assert.equal(byPath['hooks/hooks.json'].protected, true, `hooks/hooks.json 应按项目清单 hooks/** 标记受保护，实际：${JSON.stringify(byPath['hooks/hooks.json'])}`);
  assert.equal(byPath['tsconfig.json'].protected, false, `tsconfig.json 不受保护，protected 应为 false，实际：${JSON.stringify(byPath['tsconfig.json'])}`);

  // 预期 2（SPEC-04 徽标）：受保护行带「受保护」徽标，普通配置行不带（当前无徽标，红灯）。
  const protectedText = await f.page.locator('[data-diff-file="arch/protected-paths.json"]').innerText();
  assert.ok(protectedText.includes('受保护'), `清单文件行应带「受保护」徽标，实际：${protectedText}`);
  const hooksText = await f.page.locator('[data-diff-file="hooks/hooks.json"]').innerText();
  assert.ok(hooksText.includes('受保护'), `hooks/hooks.json 行应带「受保护」徽标，实际：${hooksText}`);
  const normalText = await f.page.locator('[data-diff-file="tsconfig.json"]').innerText();
  assert.ok(!normalText.includes('受保护'), `普通配置行不得带「受保护」徽标，实际：${normalText}`);

  // 预期 3（SPEC-04 筛选）：开关出现；开启后只剩受保护行，恢复后全部行回来。
  const toggle = f.page.getByRole('button', { name: '只看受保护' });
  assert.equal(await toggle.isVisible(), true, '存在受保护文件时清单对比应出现「只看受保护」筛选开关（当前未实现，红灯）');
  assert.equal(await f.page.locator('.bld-diff-file').count(), 3, '筛选前配置变更组应列出三行');
  await toggle.click();
  assert.equal(await f.page.locator('.bld-diff-file').count(), 2, '开启只看受保护后应只剩两行受保护文件');
  assert.equal(await f.page.locator('[data-diff-file="tsconfig.json"]').count(), 0, '开启只看受保护后普通配置行应从列表消失');
  await expect(f.page.locator('.bld-diff-file').first(), '筛选后的列表应已重新渲染').toBeVisible();
  await toggle.click();
  assert.equal(await f.page.locator('.bld-diff-file').count(), 3, '再次点击应恢复全部三行');
  assert.equal(await f.page.locator('[data-diff-file="tsconfig.json"]').count(), 1, '恢复后普通配置行应重新出现');
});
