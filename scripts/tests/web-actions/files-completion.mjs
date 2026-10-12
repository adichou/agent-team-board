// REQ-20261007-001：action 业务回归，每例说明输入与预期行为。
// 环境：完整生产 action，HTTP、时钟、存储与界面输入/显示能力由隔离夹具提供。
// 运行：node --experimental-vm-modules scripts/tests/web-actions/files-completion.mjs
import assert from 'node:assert/strict';
import { actionFixture, reply, deferred, plain } from '../lib/action-fixture.mjs';
import { runCases } from './utils.mjs';
async function fixture(options = {}) { const events = []; const f = await actionFixture({ domain: 'files', state: { project: '/p', banner: { layers: [''], entriesByPath: { '': [] }, refreshing: false, mdSource: false, wrap: false } }, components: { renderBanner: () => { }, scrollLastLayer: () => { }, showFile: (x) => events.push(x), saveSnapshot: () => { }, ...options.components }, seed(fs, root) { fs.mkdirSync(`${root}/docs/sub`, { recursive: true }); fs.writeFileSync(`${root}/new`, '新文件'); fs.writeFileSync(`${root}/a.md`, 'A'); fs.writeFileSync(`${root}/b.txt`, 'B'); }, routes: options.routes || {} }); return Object.assign(f, { files: events }); }
/**
 * 场景：目录返回已有层时截断层栈并复用缓存。
 * 输入：先进入 docs 和子目录，再回 docs，最后截回根层。
 * 预期：层栈正确截断；已读目录复用缓存，总读取次数为两次。
 * 单号：REQ-20261007-001
 */
async function layerStackTruncatesAndReusesCache(){const f=await fixture({routes:{}});try{
  await f.action.openDirLayer('docs');await f.action.openDirLayer('docs/sub');await f.action.openDirLayer('docs');assert.deepEqual(plain(f.state.banner.layers),['','docs']);assert.equal(f.requests.length,2);
  f.action.truncateLayer('');assert.deepEqual(plain(f.state.banner.layers),['']);
}finally{await f.dispose();}}
/**
 * 场景：文件层刷新防重复且单层失败不破坏旧缓存。
 * 输入：根层响应延迟，docs 层读取失败，期间重复刷新。
 * 预期：每层只读一次；成功层更新，失败层保留原缓存引用，最终释放刷新忙态。
 * 单号：REQ-20261007-001
 */
async function refreshSingleFlightKeepsFailedLayerCache(){const gate=deferred(),f=await fixture();f.http.injectFault({path:'/api/fs',query:{path:''},phase:'response',wait:gate.promise});f.http.injectFault({path:'/api/fs',query:{path:'docs'},status:500,body:{error:'不可读'}});try{
  f.state.banner.layers=['','docs'];const old=[{name:'old'}];f.state.banner.entriesByPath.docs=old;
  const pending=f.action.refreshBannerLayers();await f.action.refreshBannerLayers();assert.equal(f.requests.length,2);
  gate.resolve();await pending;assert.equal(f.state.banner.entriesByPath.docs,old);assert.ok(f.state.banner.entriesByPath[''].some(e=>e.name==='new'));assert.equal(f.state.banner.refreshing,false);
}finally{gate.resolve();await f.dispose();}}
/**
 * 场景：迟到文件内容不覆盖最新选择。
 * 输入：先打开延迟的 a.md，再打开立即成功的 b.txt。
 * 预期：活动文件仍为 b.txt，仅展示一次就绪内容且内容为 B。
 * 单号：REQ-20261007-001
 */
async function lateFileCannotReplaceLatestSelection(){const gate=deferred(),f=await fixture({routes:{'GET /api/fs/file':{query:{path:'a.md'},phase:'response',wait:gate.promise}}});try{
  const pending=f.action.openFile('a.md');await f.action.openFile('b.txt');gate.resolve();await pending;
  assert.equal(f.state.banner.activeFile,'b.txt');assert.equal(f.files.filter(x=>x.phase==='ready').length,1);assert.equal(f.files.at(-1).content,'B');
}finally{gate.resolve();await f.dispose();}}
/**
 * 场景：图片直接使用原始文件 URL。
 * 输入：选择当前项目的 PNG 文件。
 * 预期：不发文本读取请求；展示模型为图片，原始 URL 带文件路径和项目。
 * 单号：REQ-20261007-001
 */
async function imageUsesRawUrlWithoutTextRead(){const f=await fixture();try{await f.action.openFile('a.png');assert.equal(f.requests.length,0);assert.equal(f.files.at(-1).kind,'image');assert.match(f.files.at(-1).url,/\/api\/fs\/raw\?path=a.png&project=%2Fp/);}finally{await f.dispose();}}
await runCases([layerStackTruncatesAndReusesCache,refreshSingleFlightKeepsFailedLayerCache,lateFileCannotReplaceLatestSelection,imageUsesRawUrlWithoutTextRead]);
