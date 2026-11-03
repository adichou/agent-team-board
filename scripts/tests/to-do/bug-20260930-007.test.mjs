// 【已退役】原 scripts/tests/bug-20260930-007.test.mjs —— ASC / Xcode 内测链 lib 级语义（processingState 轮询判定），无浏览器承载点，后续处理
#!/usr/bin/env node
// BUG-20260930-007 queryProcessing 判定已废弃的 processed 字段——ASC builds 资源已将
// processed 布尔迁移为 processingState 枚举（实测 VALID 构建响应无 processed 字段），
// 旧判定 attrs.processed === true 恒 false，VALID 构建永远判「处理中」轮询至超时。
// 修复测试（真实形态响应桩，不触网络）：
//   1. ascBuildProcessingState 纯函数：VALID / INVALID（带与不带 processingError）/
//      PROCESSING / 未知枚举 / 缺字段 / 空 data / 非 200；
//   2. createRealAdapter.queryProcessing 接线（ascGetFn 桩）：请求路径带 version+build
//      filter、Bearer JWT 透传、VALID 响应单次查询即返回成功。
// 用法：node scripts/tests/bug-20260930-007.test.mjs

import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ascBuildProcessingState, createRealAdapter } from '../lib/release-apple.mjs';

const cases = [];
const t = (name, fn) => cases.push([name, fn]);

/* ---------- 响应形态（2026-09-30 实测 ASC /v1/builds：attributes 无 processed 字段） ---------- */

const buildResponse = (attrs) => ({ status: 200, json: { data: [{ id: 'b1', type: 'builds', attributes: attrs }] } });

/* ---------- 1. 判定纯函数 ---------- */

t('B1 processingState VALID（真实形态，无 processed 字段）→ 轮询立即成功', () => {
  const r = ascBuildProcessingState(buildResponse({ version: '1.1.0', processingState: 'VALID', uploadedDate: '2026-09-30T00:00:00Z' }));
  assert.equal(r.state, 'VALID', 'VALID 构建不再落入等待分支');
  // 修复前：attrs.processed === true 恒 false → PROCESSING（10 分钟超时）
});

t('B2 processingState INVALID：带 processingError 透传原因；缺失给兜底文案', () => {
  const withErr = ascBuildProcessingState(buildResponse({ processingState: 'INVALID', processingError: 'ITMS-90000: 缺少 Info.plist 键' }));
  assert.equal(withErr.state, 'INVALID');
  assert.equal(withErr.reason, 'ITMS-90000: 缺少 Info.plist 键', 'processingError 原因透传');
  const noErr = ascBuildProcessingState(buildResponse({ processingState: 'INVALID' }));
  assert.equal(noErr.state, 'INVALID');
  assert.equal(noErr.reason, 'Apple 处理失败', '无 processingError 时兜底文案');
});

t('B3 PROCESSING / 未知枚举 / 缺字段 → 继续等待（reason: null）', () => {
  for (const attrs of [{ processingState: 'PROCESSING' }, { processingState: 'SOME_FUTURE_STATE' }, {}]) {
    const r = ascBuildProcessingState(buildResponse(attrs));
    assert.equal(r.state, 'PROCESSING', `attrs=${JSON.stringify(attrs)} 维持等待`);
    assert.equal(r.reason, null, '等待态不带失败原因');
  }
});

t('B4 空结果 / HTTP 非 200 → 「尚不可见」等待语义不变', () => {
  for (const r of [{ status: 200, json: { data: [] } }, { status: 404, json: {} }, { status: 401, json: { errors: [] } }]) {
    const out = ascBuildProcessingState(r);
    assert.equal(out.state, 'PROCESSING', `HTTP ${r.status} 维持等待`);
    assert.match(out.note, /尚不可见/, '保留尚不可见提示');
  }
});

/* ---------- 2. queryProcessing 接线（ascGetFn 桩：验证请求组装与端到端判定） ---------- */

function mkAdapterWithStub(resp, capture) {
  // 真实形态 config（临时目录 + 真实 ES256 私钥；ascGet 为桩，不触网络）
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'atb-asc-bp-'));
  const { privateKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' });
  fs.writeFileSync(path.join(tmp, 'AuthKey_B5.p8'), privateKey.export({ type: 'pkcs8', format: 'pem' }));
  fs.writeFileSync(path.join(tmp, 'config.json'), JSON.stringify({ keyId: 'KID-B5', issuerId: 'ISS-B5', keyFile: path.join(tmp, 'AuthKey_B5.p8') }));
  const ascGetFn = async (host, jwt, urlPath) => {
    capture.push({ host, jwt, urlPath });
    return resp;
  };
  return createRealAdapter({ ascConfigPath: path.join(tmp, 'config.json'), ascGetFn });
}

t('B5 queryProcessing：filter 带版本与 build、Bearer JWT 透传；VALID 响应单次查询即成功', async () => {
  const captured = [];
  const adapter = mkAdapterWithStub(buildResponse({ processingState: 'VALID' }), captured);
  const out = await adapter.queryProcessing({ sku: 'com.example.App', version: '1.1.0', build: '1790731970' });
  assert.equal(out.state, 'VALID', '真实形态 VALID 响应 → 单次查询即成功');
  assert.equal(captured.length, 1, '仅一次查询');
  const call = captured[0];
  assert.equal(call.host, 'api.appstoreconnect.apple.com');
  assert.ok(call.urlPath.includes('filter[preReleaseVersion.version]=1.1.0'), '按版本过滤');
  assert.ok(call.urlPath.includes('filter[version]=1790731970'), '按 build 过滤');
  assert.ok(typeof call.jwt === 'string' && call.jwt.split('.').length === 3, 'Bearer JWT 透传给 ASC 查询');
});

t('B6 queryProcessing：INVALID 响应端到端返回失败原因；空列表维持等待', async () => {
  const invalid = await mkAdapterWithStub(buildResponse({ processingState: 'INVALID', processingError: 'ITMS-90125' }), []).queryProcessing({ version: '1.1.0', build: '42' });
  assert.equal(invalid.state, 'INVALID');
  assert.equal(invalid.reason, 'ITMS-90125');
  const empty = await mkAdapterWithStub({ status: 200, json: { data: [] } }, []).queryProcessing({ version: '1.1.0', build: '42' });
  assert.equal(empty.state, 'PROCESSING', '构建尚不可见 → 等待');
  assert.match(empty.note, /尚不可见/);
});

let failed = 0;
for (const [name, fn] of cases) {
  try {
    await fn();
    console.log(`✓ ${name}`);
  } catch (e) {
    failed++;
    console.error(`✗ ${name}\n    ${String(e.message).split('\n')[0]}`);
  }
}
console.log(failed ? `\n${failed} 个用例未通过` : '\n全部通过');
process.exit(failed ? 1 : 0);
