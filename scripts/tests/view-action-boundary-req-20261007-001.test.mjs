import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const web = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../web');

// 分层约束：View 不直接发起业务请求；action 不遍历或修改页面节点。
for (const name of ['app', 'build', 'marketing', 'release', 'commands', 'oncall', 'req-disc']) {
  const source = fs.readFileSync(path.join(web, `${name}.js`), 'utf8');
  assert.equal(/\bfetch\s*\(/.test(source), false, `${name}.js 应通过 action 调用服务端`);
}
for (const name of fs.readdirSync(path.join(web, 'actions')).filter((name) => name.endsWith('.mjs'))) {
  const source = fs.readFileSync(path.join(web, 'actions', name), 'utf8');
  assert.equal(/\.querySelector(?:All)?\s*\(|\.createElement\s*\(|\.classList\.|\.textContent\s*=|\$\s*\(/.test(source), false,
    `${name} 不应操作 DOM，界面更新由 View 承接`);
}
console.log('✓ View/action 请求与 DOM 职责边界');


// 原有 7 组业务输入和断言完整移植至 web-actions/view-boundary-migration.mjs。
