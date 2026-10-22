import assert from 'node:assert/strict';
import { bootAtbEnvironment, bootAtbProcessEnvironment } from '../web-actions/utils.mjs';
import { openBoard, clipboard } from '../blackbox/utils.mjs';

// 默认参数、未初始化与拒绝输入都经公开装配入口执行，不替换业务方法。
for (const boot of [bootAtbEnvironment, bootAtbProcessEnvironment]) {
  const normal = await boot();
  await normal.dispose();
  const empty = await boot({ uninitializedBoard: true });
  await empty.dispose();
}
await assert.rejects(openBoard({}, { backend: 'unknown' }), /只能选择/, '未知后端不能回退到 VM');
const fixture = await openBoard({ after() {} });
try { assert.equal(typeof await clipboard(fixture), 'string', '剪贴板读写仍应由真实浏览器执行'); }
finally { await fixture.dispose(); }

const failed = await openBoard({ after() {} }, { backend: 'process', faults: [{ path: '/api/board', status: 503, once: true }] });
try {
  assert.ok(failed.environment.http.requests.some(request => request.path === '/api/board' && request.response?.status === 503), '装配必须等待原生故障注入完成再启动浏览器');
} finally { await failed.dispose(); }
