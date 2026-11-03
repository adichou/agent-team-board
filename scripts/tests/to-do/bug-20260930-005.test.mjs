// 【已退役】原 scripts/tests/bug-20260930-005.test.mjs —— ASC / Xcode 内测链 lib 级语义（ASC 凭证字段装配），无浏览器承载点，后续处理
#!/usr/bin/env node
// BUG-20260930-005 ascJwt 包装链字段名不匹配（pem vs privateKeyPem）——
// readAscCredentials 返回 { keyId, issuerId, pem }，makeAscJwt 解构 privateKeyPem，
// ascJwt 整对象透传导致 sign(undefined) 抛 ERR_CRYPTO_SIGN_KEY_REQUIRED。修复测试：
//   1. 集成：真实形态 config（临时目录 + 真实 ES256 私钥文件）经 createRealAdapter 的
//      ascJwt 生成合法 JWT（不依赖网络）；
//   2. 包装链字段传递单测：readAscCredentials 输出直接喂 makeAscJwt 不再手工映射
//      （返回字段统一为 privateKeyPem），防 pem / privateKeyPem 再次脱钩；
//   3. 顺带收敛：beta-flow 的 ascJwtOf 复用统一凭据读取（config 路径可注入），
//      下划线字段（key_id / issuer_id / key_path）与 ~ / 相对路径规范化同步生效；
//      驼峰 keyFile 与内联 key 不回归。
// 用法：node scripts/tests/bug-20260930-005.test.mjs

import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import * as betaFlow from '../lib/beta-flow.mjs';
import { createRealAdapter, makeAscJwt, readAscCredentials } from '../lib/release-apple.mjs';

const cases = [];
const t = (name, fn) => cases.push([name, fn]);

/* ---------- 测试凭据（真实 ES256 P-256 密钥，临时目录；不触网络） ---------- */

function mkCredEnv() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'atb-asc-jwt-'));
  const { privateKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' });
  const pem = privateKey.export({ type: 'pkcs8', format: 'pem' });
  const writeCfg = (name, obj) => {
    fs.writeFileSync(path.join(tmp, name), JSON.stringify(obj));
    return path.join(tmp, name);
  };
  return { tmp, pem, writeCfg };
}

// JWT 结构断言：三段式、签名段 base64url 86 字符 / 解码 64 字节 raw（BUG-20260930-003 口径）、
// header / payload 关键声明正确。
function assertValidJwt(jwt, { keyId, issuerId }) {
  assert.equal(typeof jwt, 'string', '返回 JWT 字符串');
  const seg = String(jwt).split('.');
  assert.equal(seg.length, 3, '三段式 JWT');
  const [h, p, s] = seg;
  assert.equal(s.length, 86, '签名段 base64url 86 字符');
  assert.equal(Buffer.from(s, 'base64url').length, 64, '签名段解码 64 字节 raw');
  const header = JSON.parse(Buffer.from(h, 'base64url').toString());
  assert.equal(header.alg, 'ES256');
  assert.equal(header.typ, 'JWT');
  assert.equal(header.kid, keyId, 'header.kid = keyId');
  const payload = JSON.parse(Buffer.from(p, 'base64url').toString());
  assert.equal(payload.iss, issuerId, 'payload.iss = issuerId');
  assert.equal(payload.aud, 'appstoreconnect-v1', 'payload.aud');
  assert.equal(payload.exp - payload.iat, 1200, '有效期 20 分钟');
  assert.ok(payload.iat <= Math.floor(Date.now() / 1000) + 1, 'iat 为当前时间');
}

/* ---------- 1. 集成：createRealAdapter 的 ascJwt（包装链对接处，现场故障路径） ---------- */

t('B1 createRealAdapter.ascJwt：真实形态 config + ES256 私钥文件生成合法 JWT（无网络）', () => {
  const { tmp, pem, writeCfg } = mkCredEnv();
  fs.writeFileSync(path.join(tmp, 'AuthKey_B1.p8'), pem);
  const cfg = writeCfg('b1.json', { keyId: 'KID-B1', issuerId: 'ISS-B1', keyFile: path.join(tmp, 'AuthKey_B1.p8') });
  const adapter = createRealAdapter({ ascConfigPath: cfg });
  assert.equal(typeof adapter.ascJwt, 'function', '适配器暴露 ascJwt（供对接处测试与复用）');
  // 修复前：makeAscJwt 收到 privateKeyPem=undefined → ERR_CRYPTO_SIGN_KEY_REQUIRED
  assertValidJwt(adapter.ascJwt(), { keyId: 'KID-B1', issuerId: 'ISS-B1' });
});

t('B2 下划线字段 config（key_id / issuer_id / 相对 key_path）同样经 ascJwt 出合法 JWT', () => {
  const { tmp, pem, writeCfg } = mkCredEnv();
  fs.writeFileSync(path.join(tmp, 'AuthKey_B2.p8'), pem);
  const cfg = writeCfg('b2.json', { key_id: 'KID-B2', issuer_id: 'ISS-B2', key_path: 'AuthKey_B2.p8' });
  assertValidJwt(createRealAdapter({ ascConfigPath: cfg }).ascJwt(), { keyId: 'KID-B2', issuerId: 'ISS-B2' });
});

/* ---------- 2. 包装链字段传递单测（防 pem / privateKeyPem 再次脱钩） ---------- */

t('B3 readAscCredentials 输出字段与 makeAscJwt 对齐：直接透传即出合法 JWT，私钥内容一致', () => {
  const { tmp, pem, writeCfg } = mkCredEnv();
  fs.writeFileSync(path.join(tmp, 'AuthKey_B3.p8'), pem);
  const cfg = writeCfg('b3.json', { keyId: 'KID-B3', issuerId: 'ISS-B3', keyFile: path.join(tmp, 'AuthKey_B3.p8') });
  const cred = readAscCredentials(cfg);
  assert.ok(cred, '字段齐全返回凭据对象');
  assert.equal(cred.keyId, 'KID-B3');
  assert.equal(cred.issuerId, 'ISS-B3');
  assert.equal(cred.privateKeyPem, pem, '私钥内容经 privateKeyPem 字段透出（与 makeAscJwt 参数名对齐）');
  // 对接处口径：读取结果整对象喂 makeAscJwt，无手工字段映射
  assertValidJwt(makeAscJwt(readAscCredentials(cfg)), { keyId: 'KID-B3', issuerId: 'ISS-B3' });
  // 字段不全 → null（缺私钥 / keyId / issuerId）
  const bad = writeCfg('b3-bad.json', { key_id: 'KID-ONLY' });
  assert.equal(readAscCredentials(bad), null, '字段缺失返回 null');
});

/* ---------- 3. 顺带收敛：beta-flow ascJwtOf 复用统一凭据读取 ---------- */

t('B4 beta-flow ascJwtOf：下划线字段 + 相对路径（复用统一读取后生效）；驼峰 keyFile / 内联 key 不回归', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'atb-asc-jwt-'));
  const { privateKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' });
  const pem = privateKey.export({ type: 'pkcs8', format: 'pem' });
  fs.writeFileSync(path.join(tmp, 'AuthKey_B4.p8'), pem);
  const writeCfg = (name, obj) => {
    fs.writeFileSync(path.join(tmp, name), JSON.stringify(obj));
    return path.join(tmp, name);
  };
  // 收敛前 ascJwtOf 只认驼峰，纯下划线 config 返回 null（恢复纯下划线格式即挂）
  const under = writeCfg('b4-under.json', { key_id: 'KID-B4U', issuer_id: 'ISS-B4U', key_path: 'AuthKey_B4.p8' });
  assertValidJwt(betaFlow.ascJwtOf(under), { keyId: 'KID-B4U', issuerId: 'ISS-B4U' });
  // 驼峰 keyFile（绝对路径）不回归
  const camel = writeCfg('b4-camel.json', { keyId: 'KID-B4C', issuerId: 'ISS-B4C', keyFile: path.join(tmp, 'AuthKey_B4.p8') });
  assertValidJwt(betaFlow.ascJwtOf(camel), { keyId: 'KID-B4C', issuerId: 'ISS-B4C' });
  // 内联 key（无路径）不回归
  const inline = writeCfg('b4-inline.json', { keyId: 'KID-B4I', issuerId: 'ISS-B4I', key: pem });
  assertValidJwt(betaFlow.ascJwtOf(inline), { keyId: 'KID-B4I', issuerId: 'ISS-B4I' });
  // 凭据缺失 / 文件不存在 → null（不抛出）
  const missing = path.join(tmp, 'not-exist.json');
  assert.equal(betaFlow.ascJwtOf(missing), null, 'config 缺失返回 null');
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
