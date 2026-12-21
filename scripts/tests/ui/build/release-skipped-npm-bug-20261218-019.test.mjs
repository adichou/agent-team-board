import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import { i_CONFIG_FILE, i_BOARD_ROOT, i_PROJECT_ROOT } from '../../lib/lite-board.mjs';
import { i_VERSION, i_openBuild } from '../../lib/lite-build-util.mjs';
import { i_npmViewReplies } from '../../lib/npm-view-replies.mjs';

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
      let published = false;
      t.after(() => npm.t_onRun(null));
      // BUG-20261220-006：补传上传成功后的仓库核对查询（带 --registry 的精确版本、裸包名元数据、
      // 校验值字段）由共用助手应答——运行目录里种子的原产物摘要真实可算；补传前的查询接口沿用
      // 既有 replies 序列（以是否发生过 publish 区分两个阶段）。
      const viewReplies = i_npmViewReplies({ name: 'sample-release', version: VERSION, runsRoot: `${i_BOARD_ROOT}/runtime/builds/publish-runs` });
      npm.t_onRun((call) => {
        const [action, target] = call.argv;
        if (action === 'publish') {
          published = true;
          calls.push([...call.argv]);
          return { status: 0, stdout: `+ ${TARGET}\n`, stderr: '' };
        }
        if (action === 'view' && target === TARGET && published) {
          calls.push([...call.argv]);
          return viewReplies.view(call);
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

/** 场景：仓库不存在版本时向已补齐目标的项目提供补传操作。
 * 输入：已补齐 NPM 目标，仓库精确查回 E404。
 * 预期：查询阶段无上传，确认缺失后显示补传操作。
 * 单号：BUG-20261218-019
 */
test('SC-03 缺失版本可发起原运行补传', async function testMissingVersionOffersUpload(t) {
  // 输入：查询缺失版本。
  const f = await f_openRelease(t, [MISSING]);
  const result = await f.environment.http.request('POST', QUERY_PATH, {});
  // 预期：服务应受理并确认缺失，页面可进入补传路径。
  assert.equal(result.status, 200, `已补齐目标后的原运行应能查询缺失版本：${JSON.stringify(result.json)}`);
  assert.equal(f.calls.filter(([action]) => action === 'publish').length, 0, '确认缺失之前只查询，不上传');
  await f.page.reload();
  // BUG-20261220-020：重载后恢复现场可能同时渲染顶栏「发布」模块页签与发布启动按钮（data-rel-start，
  // 可访问名称同为「发布」），按角色裸定位会偶发 strict mode violation；改按页签自身的
  // data-view 属性定位，意图（回到发布模块）不变且无歧义。
  await f.page.locator('.view-tab[data-view="build"]').click();
  await f.page.locator(`[data-ver-id="${i_VERSION.id}"]`).click();
  await f.page.locator('[data-step="release"]').click();
  const upload = f.page.getByRole('button', { name: '补传 npm 包' });
  await expect(upload, '已确认缺失后应展示补传操作').toBeVisible();
  await upload.click();
  await expect(f.page.locator('[data-rel-step="publish"]'), '补传成功后应更新原运行的 npm 步骤').toContainText('完成');
  // 预期 2：只上传一次历史运行的 tarball。
  const uploads = f.calls.filter(([action]) => action === 'publish');
  assert.equal(uploads.length, 1, '补传应恰好上传一次');
  assert.ok(uploads[0].includes(`${i_BOARD_ROOT}/runtime/builds/publish-runs/${RUN}/sample-release-${VERSION}.tgz`), '上传命令应复用原运行产物');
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
