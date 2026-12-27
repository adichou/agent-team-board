// 守卫钩子夹具依赖根防线（BUG-20261224-005）：依赖按 package.json「//」登记的本地链接工作流安装时
//（node_modules/litenvi-node 等是指向同级开发检出的符号链接），import.meta.resolve 对链接包取真实
// 路径，i_dependencyRoot() 的「解析结果向上推两级」推导会落到依赖包检出目录的上级——不是任何
// node_modules。守卫夹具把该错误目录链接为夹具世界的 node_modules 后，守卫副本的裸导入（espree，
// BUG-20261217-019 起）解析不到，守卫子进程启动即抛 ERR_MODULE_NOT_FOUND，宿主按「钩子运行失败」
// 放行，A 族 61 例拦截类用例整体失真。本用例在依赖根推导契约与夹具端到端拦截两个层面守住该缺陷。
import assert from 'node:assert/strict';
import path from 'node:path';
import { test } from 'node:test';
import liteFs from 'litenvi-node/lite-fs.mjs';
import { i_dependencyRoot } from '../../lib/installed-atb.mjs';
import {
  i_createMockAgent, i_MOCK_PROJECT_ROOT, i_resetHookWorld, i_seedStatusFile,
} from '../../lib/mock-agent.mjs';

// 播种状态文件：mock 世界内开发中条目的状态文件，路径集中一处便于核对。
const f_STATUS_SEED = {
  name: 'BUG-20261224-005.json',
  file: path.join(i_MOCK_PROJECT_ROOT, 'agent-team-board', 'runtime', 'status', 'BUG-20261224-005.json'),
};

/** 场景：依赖根推导契约与本地链接布局下的守卫拦截（BUG-20261224-005 EXPECT-01 / EXPECT-02）。
 * 输入：当前仓库的依赖安装状态（npm 布局或本地链接布局均可）；mock-agent 钩子夹具（依赖根经
 * i_dependencyRoot 符号链）与播种的开发中条目状态文件；经 mock Agent 对状态文件发起 Write 直写。
 * 预期：1. i_dependencyRoot() 返回 node_modules 目录本身且装有本仓声明依赖 espree 与 litenvi-node，
 *       不逃逸成依赖包检出目录的上级；2. 直写被钩子拦截（blocked=true），不落到工具层（不出现
 *       「File has not been read yet」这类工具自身失败）；3. 拦截原因含「已拦截」；4. 拦截发生在
 *       写入之前，状态文件内容不变。
 * 单号：BUG-20261224-005
 */
test('依赖根推导正确时守卫夹具在本地链接布局下仍拦截状态直写', async function testDependencyRootAndGuardFixtureInterception() {
  // 输入 0：按现行实现取依赖根（真实盘，不经内存卷）。
  const depRoot = i_dependencyRoot();
  // 预期 1：结果是 node_modules 目录本身——本地链接布局下经真实路径推导会得到依赖包检出目录的上级
  //（如仓库与依赖包检出所在的共同父目录），那里没有 node_modules，守卫副本的裸导入解析不到。
  assert.equal(
    path.basename(depRoot),
    'node_modules',
    `依赖根应是 node_modules 目录本身，实得 ${depRoot}——litenvi-node 经符号链接安装时 import.meta.resolve 取真实路径，会把「解析结果向上推两级」的推导带出依赖所在的 node_modules（BUG-20261224-005）`,
  );
  // 预期 1b：该 node_modules 装有本仓声明依赖，守卫副本（js/lintest-info 的 espree）与守卫门面
  //（litenvi-node）经夹具符号链才能解析成功（existsSync 跟随符号链接判定）。
  for (const dep of ['espree', 'litenvi-node']) {
    assert.ok(
      liteFs.existsSync(path.join(depRoot, dep)),
      `依赖根 ${depRoot} 下应装有本仓声明依赖 ${dep}，否则守卫夹具里的守卫副本加载失败、钩子按放行处理（BUG-20261224-005）`,
    );
  }
  // 输入：复位钩子世界并播种状态文件，经 mock Agent 发起 Write 直写。
  i_resetHookWorld();
  i_seedStatusFile(f_STATUS_SEED.name, '{"status":"in-progress"}');
  const agent = i_createMockAgent({ projectRoot: i_MOCK_PROJECT_ROOT });
  let blocked = null;
  let failureDetail = '';
  try {
    const outcome = await agent.write(f_STATUS_SEED.file, '{"status":"done"}');
    blocked = outcome.blocked;
    failureDetail = outcome.reason || '';
  } catch (error) {
    failureDetail = `工具层异常（守卫副本未加载、拦截被短路时的典型形态）：${error.message}`;
  }
  // 预期 2：直写被钩子拦截，不落到工具层。
  assert.equal(
    blocked,
    true,
    `依赖根推导正确时守卫夹具应拦截状态直写（本地链接与 npm 布局都须成立）。${failureDetail}`,
  );
  // 预期 3：拦截原因按既有口径反馈给 Agent。
  assert.match(failureDetail, /已拦截/, '拦截原因应含「已拦截」与指引');
  // 预期 4：拦截发生在写入之前，状态文件内容不变。
  assert.equal(
    liteFs.readFileSync(f_STATUS_SEED.file, 'utf8'),
    '{"status":"in-progress"}',
    '状态文件不得被改动',
  );
});
