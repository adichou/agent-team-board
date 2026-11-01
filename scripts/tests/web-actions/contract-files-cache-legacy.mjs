// REQ-20261007-001：action 业务回归，每例说明输入与预期行为。
// 环境：完整生产 action，HTTP、时钟、存储与界面输入/显示能力由隔离夹具提供。
// 运行：node --experimental-vm-modules scripts/tests/web-actions/files-cache-legacy.mjs
import assert from 'node:assert/strict';
import { actionFixture, reply } from '../lib/action-fixture.mjs';
import { runCases } from './utils.mjs';

// 原 file-board S2 的输入和业务断言完整保留，改从真实 files action 入口执行。
/**
 * 场景：迁移文件缓存刷新原 S2 的成功、单飞与容错。
 * 输入：根层与 docs 旧缓存、外部新增文件、延迟响应和单层读取失败。
 * 预期：两层各读一次并统一重绘；并发不重复读取，成功层更新而失败层保留缓存，忙态始终释放。
 * 单号：REQ-20261007-001
 */
async function legacyCacheRefresh() {
  const fixtures = [];
  async function mkSandbox(mode) {
    const renders = [];
    const state = { project:'/p', banner: { layers: ['', 'docs'], entriesByPath: { '': [{ name:'old.txt',dir:false }], docs:[{ name:'stale.txt',dir:false }] }, refreshing:false } };
    const fixture = await actionFixture({ domain:'files', state, components:{renderBanner:()=>renders.push(Date.now())}, seed(fs,root) {
      fs.mkdirSync(`${root}/docs`,{recursive:true});
      fs.writeFileSync(`${root}/tiny.png`,'image');
      fs.writeFileSync(`${root}/docs/fresh.md`,'# 新文件');
    }});
    if(mode==='delay')fixture.http.injectFault({path:'/api/fs',phase:'response',delayMs:30});
    if(mode==='failure')fixture.http.injectFault({path:'/api/fs',query:{path:'docs'},status:500,body:{error:'boom'}});
    fixtures.push(fixture); return {state,get __calls(){return fixture.requests.map(r=>r.query.path);},__renders:renders,fixture};
  }
  try {
  // 基本路径：两层各重拉一次，外部新增文件 tiny.png 进入缓存，渲染一次
  const ok = await mkSandbox('normal');
  await ok.fixture.action.refreshBannerLayers();
  assert.deepEqual(ok.__calls.sort(), ['', 'docs'].sort(), '应对层栈每层各拉取一次');
  assert.ok(ok.state.banner.entriesByPath[''].some((e) => e.name === 'tiny.png'), '根层缓存应含外部新增文件 tiny.png');
  assert.ok(ok.state.banner.entriesByPath.docs.some((e) => e.name === 'fresh.md'), '深层缓存应同步更新');
  assert.equal(ok.__renders.length, 1, '拉取完成后应渲染一次');
  assert.equal(ok.state.banner.refreshing, false, '完成后单飞标记应复位');
  // 单飞：in-flight 期间再次调用不重复拉取
  const fly = await mkSandbox('delay');
  const p1 = fly.fixture.action.refreshBannerLayers();
  await fly.fixture.action.refreshBannerLayers(); // refreshing=true 期间并发的调用
  await fly.fixture.until(()=>fly.fixture.requests.every(r=>r.serverResponse),'真实目录结果已读取');
  await fly.fixture.clock.tickAsync(30);
  await p1;
  assert.equal(fly.__calls.length, 2, '并发的第二次调用不应产生额外拉取（仅首轮两层）');
  // 容错：单层失败保留旧缓存、其余层照常更新、不抛错且标记复位
  const bad = await mkSandbox('failure');
  await bad.fixture.action.refreshBannerLayers(); // 不应 reject
  assert.ok(bad.state.banner.entriesByPath[''].some((e) => e.name === 'tiny.png'), '成功层应更新');
  assert.ok(bad.state.banner.entriesByPath.docs.some((e) => e.name === 'stale.txt'), '失败层应保留旧缓存');
  assert.equal(bad.state.banner.refreshing, false, '失败后单飞标记也应复位');

  } finally { for(const fixture of fixtures) await fixture.dispose(); }
}
await runCases([legacyCacheRefresh]);
