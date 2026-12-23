import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import { i_CONFIG_FILE, i_BOARD_ROOT, i_PROJECT_ROOT } from '../../lib/lite-board.mjs';
import { i_VERSION, i_openBuild } from '../../lib/lite-build-util.mjs';

const RUN = 'BPUB-b61b7f6b-3e75-4cda-ab29-2919ce17f420';
const VERSION = '2.0.2';
const REGISTRY = 'https://registry.example.test/';
const TARGET = `sample-release@${VERSION}`;
const QUERY_PATH = `/api/build-publish/run/${RUN}/query`;
const FOUND = { status: 0, stdout: `${VERSION}\n`, stderr: '' };
const MISSING = { status: 1, stdout: '', stderr: 'npm error code E404\nnpm error No match found for version' };
const TIMEOUT = { status: 1, stdout: '', stderr: 'npm error code ETIMEDOUT\nnpm error Registry request timed out' };

async function f_openRelease(t, replies = [FOUND]) {
  const calls = [];
  const fixture = await i_openBuild(t, {
    versions: [{ ...i_VERSION, version: VERSION, status: 'published' }],
    seed(fs) {
      const runDir = `${i_BOARD_ROOT}/runtime/builds/publish-runs/${RUN}`;
      const tarball = `${runDir}/sample-release-${VERSION}.tgz`;
      fs.mkdirSync(runDir, { recursive: true });
      // 由 npm pack 从仅含包名与版本的清单生成，可供服务解包核对身份。
      fs.writeFileSync(tarball, Buffer.from('H4sIAAAAAAAC/+3PsQoCMRCE4a19irC1xsmZpLi3WWQR9S4XEs9GfHdBwcryEJR8zQ/TTZb9WQ66za/aU50SLQxA9N582p+CN7QLEc7FCG8IzgUfDIG+YK4XKQQscBKAefdH3DjJqNxzlTEPuik6qFTlNV+11OOUuOfOwnZ8X1HTNE3zNx4iN2YIAAgAAA==', 'base64'));
      fs.writeFileSync(i_CONFIG_FILE, JSON.stringify({ version: 1, revision: 1, releaseTargets: { project: 'npm' } }));
      fs.writeFileSync(`${i_PROJECT_ROOT}/package.json`, JSON.stringify({ name: 'sample-release', version: VERSION, publishConfig: { registry: REGISTRY } }));
      fs.writeFileSync(`${runDir}/run.json`, JSON.stringify({
        id: RUN, bldId: i_VERSION.id, status: 'succeeded', version: VERSION, finishedAt: '2026-12-18T11:00:00Z',
        npm: { name: 'sample-release', version: VERSION, registry: REGISTRY, tarball },
        steps: [
          { key: 'tag', status: 'done', label: '给 main 打版本标签' },
          { key: 'push', status: 'done', label: '推送 main、dev 与标签' },
          { key: 'publish', status: 'skipped', label: '发布到上架目标', detail: '未配置上架目标（npm / App Store），跳过发布' },
        ],
      }));
    },
    async setup() {
      const npm = mgr.command('npm');
      let queries = 0;
      t.after(() => npm.t_onRun(null));
      npm.t_onRun((call) => {
        const [action, target] = call.argv;
        if (action === 'publish') {
          calls.push([...call.argv]);
          return { status: 0, stdout: `+ ${TARGET}\n`, stderr: '' };
        }
        if (action === 'view' && target === TARGET) {
          calls.push([...call.argv]);
          const reply = replies[Math.min(queries, replies.length - 1)];
          queries += 1;
          return reply;
        }
        return undefined;
      });
    },
  });
  await fixture.page.locator(`[data-ver-id="${i_VERSION.id}"]`).click();
  await fixture.page.locator('[data-step="release"]').click();
  await fixture.page.locator('[data-rel-step="publish"]').waitFor();
  return { ...fixture, calls };
}

/** 场景：已跳过 npm 的运行保留查询入口，Git 与 npm 状态分开。
 * 输入：发布页打开 Git 已成功、npm 已跳过、仓库已知的历史运行。
 * 预期：显示 Git 成功、跳过原因与「查询版本」入口。
 * 单号：BUG-20261218-019
 */
test('SC-01 跳过上传的完成运行保留查询入口', async function testSkippedShowsQuery(t) {
  // 输入：打开已发布版本。
  const { page } = await f_openRelease(t);
  // 预期：原跳过原因与查询入口同时可用。
  await expect(page.locator('[data-rel-step="publish"]'), '应保留跳过的具体原因').toContainText('未配置上架目标');
  assert.equal(await page.getByRole('button', { name: '查询版本', exact: true }).count(), 1, '已完成 Git 发布的跳过运行仍应提供查询');
});

/** 场景：查询历史运行对应的精确版本，仓库已存在。
 * 输入：仓库按该包名、版本返回命中；请求历史运行查询接口。
 * 预期：查询可读、npm 结果落账，只调用一次查询且不上传。
 * 单号：BUG-20261218-019
 */
test('SC-02 旧运行精确查到版本且没有上传', async function testCompletedRunCanQuery(t) {
  // 输入：查询既有运行，不重新发布。
  const f = await f_openRelease(t);
  const reply = await f.environment.http.request('POST', QUERY_PATH, {});
  // 预期：服务查询精确版本并标记原运行 npm 步骤完成。
  assert.equal(reply.status, 200, `已完成 Git 的历史运行应允许精确查询：${JSON.stringify(reply.json)}`);
  assert.deepEqual(f.calls, [['view', TARGET, 'version', '--registry', REGISTRY]], '查询必须使用原仓库及精确版本，无上传调用');
  assert.equal(reply.json.run.steps.find((step) => step.key === 'publish').status, 'done', '仓库命中应在原运行记录 npm 步骤已完成');
});

/** 场景：仓库不存在该版本时如实提示并保持原状态（BUG-20261221-003 起看板不再代上传、补传下线）。
 * 输入：已补齐 NPM 目标，仓库精确查回 E404。
 * 预期：查询受理；运行保持原状态（Git 成功、npm 跳过）并如实提示「仓库里还没有这个版本」；
 * 查询零上传；重开页面后不再出现「补传 npm 包」入口。
 * 单号：BUG-20261218-019（随 BUG-20261221-003 修订）
 */
test('SC-03 缺失版本如实提示不再提供补传', async function testMissingVersionOffersUpload(t) {
  // 输入：查询缺失版本。
  const f = await f_openRelease(t, [MISSING]);
  const result = await f.environment.http.request('POST', QUERY_PATH, {});
  // 预期 1：查询应受理；运行保持原成功状态与跳过说明，错误如实提示；只查询不上传。
  assert.equal(result.status, 200, `已补齐目标后的原运行应能查询缺失版本：${JSON.stringify(result.json)}`);
  const run = result.json.run;
  assert.equal(run.status, 'succeeded', `查询未命中后运行应保持原成功状态，实得：${run.status}`);
  const publish = (run.steps || []).find((step) => step.key === 'publish');
  assert.equal(publish.status, 'skipped', `查询未命中后第⑬步应保持跳过，实得：${publish.status}`);
  assert.ok(String(run.error?.message || '').includes('仓库里还没有这个版本'), `未命中应如实提示仓库里还没有这个版本，实得：${run.error?.message}`);
  assert.equal(f.calls.filter(([action]) => action === 'publish').length, 0, '确认缺失只查询，不上传');
  // 预期 2：重开页面后不再出现「补传 npm 包」入口。
  // 负载加固（EXPECT-08）：顶栏入口与下线断言都收紧锚点——顶栏「发布」用模块导航的视图页签
  //（class view-tab、data-view="build"）定位，补传按钮断言限定在发布分区面板内，消除与页面
  // 其他「发布」字样按钮的 strict mode 竞态。
  await f.page.reload();
  await f.page.locator('.module-nav [data-view="build"]').click();
  await f.page.locator(`[data-ver-id="${i_VERSION.id}"]`).click();
  await f.page.locator('[data-step="release"]').click();
  const publishPane = f.page.locator('[data-rel-step="publish"]');
  await publishPane.waitFor();
  assert.equal(await publishPane.getByRole('button', { name: '补传 npm 包' }).count(), 0, '补传入口应随 BUG-20261221-003 下线');
});

/** 场景：仓库查询超时后可再次查询。
 * 输入：首次精确查询超时、第二次查到目标版本。
 * 预期：超时不触发上传，重试只发查询命令并确认版本。
 * 单号：BUG-20261218-019
 */
test('SC-04 查询失败可以再次查询且不会上传', async function testQueryFailureCanRetry(t) {
  // 输入：先查询一次，再重试。
  const f = await f_openRelease(t, [TIMEOUT, FOUND]);
  const first = await f.environment.http.request('POST', QUERY_PATH, {});
  // 预期 1：已完成 Git 的运行会发出第一次只读查询。
  assert.deepEqual(f.calls, [['view', TARGET, 'version', '--registry', REGISTRY]], `超时时仍应执行一次实际查询：${JSON.stringify(first.json)}`);
  const retry = await f.environment.http.request('POST', QUERY_PATH, {});
  // 预期 2：重试只读，应确认已存在并停止。
  assert.equal(retry.status, 200, `超时后重新查询应成功：${JSON.stringify(retry.json)}`);
  assert.deepEqual(f.calls.map(([action]) => action), ['view', 'view'], '两次操作都只查询，不应调用发布');
});
