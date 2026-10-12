import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
const require = createRequire(import.meta.url);
const guard = require.resolve('litenvi-node/network-guard.cjs');
const fixture = new URL('./lib/action-fixture.mjs', import.meta.url).href;
function run(script) {
  return spawnSync(process.execPath, ['--require', guard, '--experimental-vm-modules', '--input-type=module', '--eval', script], { encoding: 'utf8', timeout: 30_000 });
}
function audit(result) {
  const line = result.stdout.split('\n').find(value => value.startsWith('NETWORK_MOCK_SUMMARY '));
  assert.ok(line, `隔离审计必须执行：${result.stderr}`);
  return JSON.parse(line.slice('NETWORK_MOCK_SUMMARY '.length));
}
/**
 * 场景：成功、服务器错误、HTTP 故障、断连与超时全部只走 mock。
 * 输入：完整 action、内存服务器、写入失败、503、断连和延迟。
 * 预期：正常与失败均可控且可重试，真实网络调用始终为零。
 * 单号：REQ-20261007-001
 */
const result = run(`
  import assert from 'node:assert/strict';
  const {actionFixture}=await import(${JSON.stringify(fixture)});
  let writeFailure=false;
  const f=await actionFixture({domain:'items',factory:'createNewFormActions',state:{project:'/p'},components:{poll:async()=>{}},failWrite:path=>writeFailure&&path.includes('/runtime/status/')});
  try {
    const input={type:'req',title:'隔离创建',description:'内容',targetConfirmed:true};
    await f.action.submit(input);
    assert.equal(f.requests.at(-1).serverResponse.status,201);
    writeFailure=true;await f.action.submit(input);
    assert.equal(f.requests.at(-1).serverResponse.status,500);
    writeFailure=false;
    const remove=f.http.injectFault({path:'/api/new',method:'POST',status:503,body:{error:'mock 离线'}});
    await f.action.submit(input);assert.equal(f.requests.at(-1).response.status,503);assert.equal(f.requests.at(-1).dispatched,false);remove();
    const disconnect=f.http.injectFault({path:'/api/new',method:'POST',disconnect:true});
    await f.action.submit(input);assert.equal(f.requests.at(-1).dispatched,false);disconnect();
    const delay=f.http.injectFault({path:'/api/health',phase:'response',delayMs:100});
    const signal=f.evaluate('AbortSignal.timeout(10)');
    const timed=f.exports.http.fetchApi('/api/health',{signal});
    const rejected=assert.rejects(timed,error=>error.name==='TimeoutError');
    await f.clock.tickAsync(10);await rejected;delay();
    await f.action.submit(input);assert.equal(f.requests.at(-1).serverResponse.status,201);
  }finally{await f.dispose();}
`);
assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`);
assert.equal(audit(result).attempts, 0);
/**
 * 场景：真实网络调用即使被业务捕获，也不能让测试成功。
 * 输入：请求走原生 fetch、HTTP、HTTPS、TCP 与监听入口，调用方捕获全部错误。
 * 预期：全部由 mock 拦截，未发网；退出仍失败并记录每种尝试。
 * 单号：REQ-20261007-001
 */
const caught = run(`
  import http from 'node:http';import https from 'node:https';import net from 'node:net';
  try{await fetch('http://127.0.0.1:1');}catch{}
  for(const attempt of [()=>http.request('http://127.0.0.1:1'),()=>http.get('http://127.0.0.1:1'),()=>https.request('https://127.0.0.1:1'),()=>https.get('https://127.0.0.1:1'),()=>net.connect(1),()=>net.createConnection(1),()=>new net.Socket().connect(1),()=>new net.Server().listen(0)]){try{attempt();}catch{}}
`);
assert.equal(caught.status, 1, '捕获错误不允许吞掉真实网络违规');
assert.equal(audit(caught).attempts, 9);
/**
 * 场景：action 聚合入口为每个子用例启用隔离审计。
 * 输入：实际聚合器的子进程装配。
 * 预期：强制预加载库的网络 mock，并检查每个文件的零网络审计结果。
 * 单号：REQ-20261007-001
 */
const source=fs.readFileSync(new URL('./action.test.mjs',import.meta.url),'utf8');
assert.match(source,/network-guard\.cjs/);
assert.match(source,/'--require',\s*networkGuard/);
assert.match(source,/NETWORK_MOCK_SUMMARY/);
console.log('✓ action 成功与失败零真实网络调用，捕获违规也失败');
