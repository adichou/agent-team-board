// BUG-20261218-013（EXPECT-01 构建身份与 health 下发）：同机多构建并存且同版本号时无法区分
// 两份代码——/api/health 的 version 写死 0.1.1（scripts/server.mjs f_handleApi），与 package.json
// 版本和实际代码都无关，也没有任何构建标识字段。本文件从真实看板服务的公开 HTTP 接口
// GET /api/health 验证：version 改为构建自身 package.json 的真实版本，并新增 build 字段
//（{ root, commit, dirty }，root 为服务构建根的真实路径，与 CLI 侧构建身份同源同口径）；
// 既有字段（port / pid / startedAt / mode）不因本单消失。git 提交与脏标记在页面装配的内存
// 世界取不到（lite git 世界与真实仓库根的 git 面不同源），按规格「取不到时为 null」不断言。
// 观测手段：lite-board 装配的真实 server.mjs 经 environment.http.request 直调 /api/health，
// 服务构建根按本测试文件所在检出（scripts/tests/ → 仓库根）计算，与 lite-board 装配的
// f_REAL_ROOT 同一路径口径；期望版本读真实盘 package.json（真实仓库根被 lite-fs 黑名单排除）。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import liteFs from 'litenvi-node/lite-fs.mjs';
import { i_openBoard } from '../../lib/lite-board.mjs';

// 测试文件所在检出的仓库根：scripts/tests/ui/tasks/ 上溯四级 → 仓库根（与 lite-board 的 f_REAL_ROOT 同口径）。
const f_REPO_ROOT = path.resolve(fileURLToPath(new URL('../../../../', import.meta.url)));

/**
 * 场景：SC-05 /api/health 下发构建身份与真实版本，替代失真的 version 0.1.1。
 * 实现前红灯：version 恒为写死的 0.1.1（≠ package.json 的 2.0.1），且无 build 字段。
 * 输入：【界面】lite-board 装配的真实看板服务（本检出的 server.mjs，内存世界业务数据）；
 *       【接口】GET /api/health。
 * 预期 1：version 等于构建自身 package.json 的版本号（真实盘读取比对，不写死期望值字面量）；
 * 预期 2：build 字段在位且 build.root 等于服务构建根（本检出仓库根的真实路径）；
 * 预期 3：既有字段 port / pid / startedAt / mode 保留（mode / pid / startedAt 非空，port 为数字）。
 * 单号：BUG-20261218-013（EXPECT-01）。
 */
test('SC-05 health 下发构建身份与真实版本', async function testHealthExposesBuildIdentityAndRealVersion(t) {
  // 输入：装配真实看板服务并直调健康接口
  const f = await i_openBoard(t, {});
  const res = await f.environment.http.request('GET', '/api/health');
  assert.equal(res.status, 200, `健康接口应返回 200（实际 ${res.status}：${JSON.stringify(res.json).slice(0, 200)}）`);
  const health = res.json;
  const pkg = JSON.parse(liteFs.readFileSync(path.join(f_REPO_ROOT, 'package.json'), 'utf8'));
  // 预期 1：version 为构建真实版本（登记时为红灯：现行写死 0.1.1）
  assert.equal(health.version, pkg.version, `version 应为 package.json 真实版本 ${pkg.version}（实际 ${JSON.stringify(health.version)}，写死的 0.1.1 即失真证据）`);
  // 预期 2：build 构建身份在位，root 为服务构建根（登记时为红灯：现行无 build 字段）
  assert.ok(health.build && typeof health.build === 'object', `health 应下发 build 构建身份字段（实际 ${JSON.stringify(health.build)}）`);
  assert.equal(health.build.root, f_REPO_ROOT, `build.root 应为服务构建根真实路径 ${f_REPO_ROOT}（实际 ${JSON.stringify(health.build && health.build.root)}）`);
  // 预期 3：既有字段保留（本单不削减健康载荷）
  assert.equal(typeof health.port, 'number', `port 字段应保留（实际 ${JSON.stringify(health.port)}）`);
  assert.ok(health.pid, `pid 字段应保留（实际 ${JSON.stringify(health.pid)}）`);
  assert.ok(health.startedAt, `startedAt 字段应保留（实际 ${JSON.stringify(health.startedAt)}）`);
  assert.ok(health.mode === 'beta' || health.mode === 'default', `mode 字段应保留且合法（实际 ${JSON.stringify(health.mode)}）`);
});
