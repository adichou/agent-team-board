import assert from 'node:assert/strict';
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
/**
 * 场景：ATB 夹具仅装配服务器模式，创建行为穿透真实 server/core。
 * 输入：真实新建 action、项目数据、响应延迟及持久化故障。
 * 预期：成功生成真实编号和状态文件；延迟不替换回包；失败由实际文件写入故障产生。
 * 单号：REQ-20261007-001
 */
const fixture = new URL('./lib/action-fixture.mjs', import.meta.url);
const source = fs.readFileSync(fixture, 'utf8');
assert.doesNotMatch(source, /SourceTextModule|createContext|createClock|HeadersShim|context\.fetch\s*=/, '项目夹具不实现通用环境');
const script = `
 import assert from 'node:assert/strict';
 const {actionFixture,deferred}=await import(${JSON.stringify(fixture.href)});
 let writeFault=false;
 const f=await actionFixture({failWrite:path=>writeFault&&path.includes('/runtime/status/'),domain:'items',factory:'createNewFormActions',state:{project:'/p',projectsState:'ok'},components:{poll:async()=>{}}});
 try{
  assert.equal(f.environment.http.isListening(),true);
  const gate=deferred();f.routes['POST /api/new']={phase:'response',wait:gate.promise};
  const pending=f.action.submit({type:'req',title:'真实条目',description:'真实正文',targetConfirmed:true});
  await f.until(()=>f.requests[0]?.serverResponse);
  const response=f.requests[0].serverResponse;assert.equal(response.status,201);
  const id=response.json.id;assert.match(id,/^REQ-\\d{8}-\\d{3}$/);
  const status=JSON.parse(f.environment.fs.readTextFile('/p/agent-team-board/runtime/status/'+id+'.json'));
  assert.equal(status.title,'真实条目');assert.equal(status.status,'submitted');
  gate.resolve();await pending;assert.equal(f.requests[0].response.json.id,id);delete f.routes['POST /api/new'];
  const closed=f.events.filter(e=>e.name==='closeModal').length;writeFault=true;
  await f.action.submit({type:'req',title:'失败保留',description:'故障正文',targetConfirmed:true});
  assert.equal(f.requests.at(-1).serverResponse.status,500);assert.equal(f.events.filter(e=>e.name==='closeModal').length,closed);
  assert.match(f.events.at(-2).args[0],/创建失败/);writeFault=false;
  await f.action.submit({type:'req',title:'恢复创建',description:'恢复正文',targetConfirmed:true});
  const retry=f.requests.at(-1).serverResponse;assert.equal(retry.status,201);assert.equal(JSON.parse(f.environment.fs.readTextFile('/p/agent-team-board/runtime/status/'+retry.json.id+'.json')).title,'恢复创建');
 }finally{await f.dispose();}
`;
const result = spawnSync(process.execPath, ['--experimental-vm-modules', '--input-type=module', '--eval', script], { encoding: 'utf8', timeout: 30000 });
assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`);
console.log('✓ 服务器模式装配、真实创建、响应延迟与持久化故障重试');
