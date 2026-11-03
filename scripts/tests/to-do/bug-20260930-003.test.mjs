// 【已退役】原 scripts/tests/bug-20260930-003.test.mjs —— ASC / Xcode 内测链 lib 级语义（ES256 DER→JWS 签名），无浏览器承载点，后续处理
#!/usr/bin/env node
// BUG-20260930-003 makeAscJwt ES256 签名为 DER 格式，ASC API 全链路 401 —— 修复测试：
//   1. derToJwsRaw：ES256 DER（SEQUENCE{INTEGER r, INTEGER s}）→ JWS raw（r‖s 各 32 字节
//      大端拼接，共 64 字节，RFC 7518 §3.4）；覆盖 DER 高位补零（前导 0x00）、最小编码
//      短值左填充、SEQUENCE 短形式 / 0x81 长字节边界；
//   2. derToJwsRaw：畸形输入（非 SEQUENCE / 截断 / INTEGER 超 32 字节）如实抛错；
//   3. makeAscJwt：输出签名段 base64url 解码后固定 64 字节，且用公钥验签通过
//      （raw 还原 DER 后 crypto.verify；不依赖网络——真实 ASC 200 归人工验收）。
// 用法：node scripts/tests/bug-20260930-003.test.mjs

import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { makeAscJwt, derToJwsRaw } from '../lib/release-apple.mjs';

const cases = [];
const t = (name, fn) => cases.push([name, fn]);

/* ---------- 测试助手：构造 / 还原 ECDSA DER 签名 ---------- */

// 整数 → DER INTEGER 内容（最小编码：去前导零；最高位为 1 时补 0x00 保持正数语义）
function intContent(buf) {
  let v = Buffer.from(buf);
  while (v.length > 1 && v[0] === 0) v = v.subarray(1);
  if (v[0] & 0x80) v = Buffer.concat([Buffer.from([0]), v]);
  return v;
}

function derSig(r, s) {
  const ri = intContent(r);
  const si = intContent(s);
  const body = Buffer.concat([
    Buffer.from([0x02, ri.length]), ri,
    Buffer.from([0x02, si.length]), si,
  ]);
  const len = body.length < 0x80
    ? Buffer.from([body.length])
    : Buffer.from([0x81, body.length]);
  return Buffer.concat([Buffer.from([0x30]), len, body]);
}

// JWS raw（r‖s 各 32 字节）→ DER（验签用）
function rawToDer(raw) {
  assert.equal(raw.length, 64);
  return derSig(raw.subarray(0, 32), raw.subarray(32));
}

const B = (hex) => Buffer.from(hex, 'hex');

/* ---------- 1. derToJwsRaw：DER → JWS raw ---------- */

t('B1 derToJwsRaw：32 字节 r/s（最高位 0）→ 64 字节输出，r/s 逐字节正确（短形式长度）', () => {
  const r = Buffer.concat([Buffer.from([0x11]), Buffer.alloc(31, 0xab)]);
  const s = Buffer.concat([Buffer.from([0x22]), Buffer.alloc(31, 0xcd)]);
  const der = derSig(r, s);
  // 2+32 + 2+32 = 68 字节内容 < 128 → 最小 DER 为短形式单字节长度（Node crypto 实际形态）
  assert.ok(der[1] < 0x80, '本用例 SEQUENCE 长度为短形式单字节');
  const raw = derToJwsRaw(der);
  assert.equal(raw.length, 64, 'JWS raw 固定 64 字节');
  assert.ok(raw.subarray(0, 32).equals(r), 'r 段正确');
  assert.ok(raw.subarray(32).equals(s), 's 段正确');
});

t('B2 derToJwsRaw：0x81 长字节的 SEQUENCE 头同样可解析（非最小编码容忍），输出与短形式一致', () => {
  const r = Buffer.concat([Buffer.from([0x11]), Buffer.alloc(31, 0xab)]);
  const s = Buffer.concat([Buffer.from([0x22]), Buffer.alloc(31, 0xcd)]);
  const short = derSig(r, s);
  // 人为构造 0x81 长字节形式（同一内容体）
  const body = short.subarray(2);
  const long = Buffer.concat([Buffer.from([0x30, 0x81, body.length]), body]);
  assert.equal(long[1], 0x81);
  assert.ok(derToJwsRaw(long).equals(derToJwsRaw(short)), '两种长度编码输出一致');
});

t('B3 derToJwsRaw：DER 高位补零（r 带 0x00 前缀、33 字节内容）与短值（s 30 字节）→ 去 / 补至 32 字节', () => {
  // r 最高位为 1：DER INTEGER 内容 33 字节（0x00 + r32）
  const r = Buffer.concat([Buffer.from([0xaa]), Buffer.alloc(31, 0x1f)]);
  // s 数值前两字节为零（DER 最小编码只剩 30 字节，需左填充回 32）
  const sNum = Buffer.concat([Buffer.alloc(2, 0), Buffer.from([0x01]), Buffer.alloc(29, 0x9e)]);
  const der = derSig(r, sNum);
  // 2+33 + 2+30 = 67 → 短形式单字节长度
  assert.ok(der[1] < 0x80, '本用例 SEQUENCE 长度为短形式单字节');
  const raw = derToJwsRaw(der);
  assert.equal(raw.length, 64);
  assert.ok(raw.subarray(0, 32).equals(r), 'r 去掉 DER 补零后还原 32 字节');
  assert.ok(raw.subarray(34).equals(sNum.subarray(2)), 's 短值左填充后落在低 30 字节');
  assert.ok(raw.subarray(32, 34).equals(Buffer.alloc(2)), 's 高 2 字节为零（左填充）');
});

t('B4 derToJwsRaw：极短值（r/s 各 1 字节）全零填充；uint8 输入同样接受', () => {
  const der = derSig(Buffer.from([0x01]), Buffer.from([0x02]));
  const raw = derToJwsRaw(new Uint8Array(der));
  assert.equal(raw.length, 64);
  assert.equal(raw[31], 0x01, 'r 落在最低字节');
  assert.equal(raw[63], 0x02, 's 落在最低字节');
  assert.ok(raw.subarray(0, 31).equals(Buffer.alloc(31)), 'r 高位全零');
});

/* ---------- 2. derToJwsRaw：畸形输入如实抛错 ---------- */

t('B5 derToJwsRaw：非 SEQUENCE / 非 INTEGER / 截断 / INTEGER 超 32 字节 → 抛错（不静默出错误签名）', () => {
  const r = Buffer.alloc(32, 0x11);
  const s = Buffer.alloc(32, 0x22);
  // 非 SEQUENCE 头
  const notSeq = derSig(r, s); notSeq[0] = 0x31;
  assert.throws(() => derToJwsRaw(notSeq), /ES256 DER/);
  // 第二个 INTEGER 标签错误
  const badInt = derSig(r, s); badInt[2 + 2 + 32] = 0x03;
  assert.throws(() => derToJwsRaw(badInt), /ES256 DER/);
  // 截断（SEQUENCE 声明长度超过实际内容 / INTEGER 长度越界）
  assert.throws(() => derToJwsRaw(derSig(r, s).subarray(0, 30)), /ES256 DER/);
  // INTEGER 超 32 字节（去前导零后仍超）
  const bigR = Buffer.concat([Buffer.from([0x01]), Buffer.alloc(32, 0xff)]);
  assert.throws(() => derToJwsRaw(derSig(bigR, s)), /ES256 DER/);
});

/* ---------- 3. makeAscJwt：签名段 raw 化且可验签（不依赖网络） ---------- */

t('B6 makeAscJwt：签名段 base64url 解码后固定 64 字节（不再是 ~70 字节 DER）', () => {
  const { privateKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  const pem = privateKey.export({ type: 'pkcs8', format: 'pem' });
  const jwt = makeAscJwt({ keyId: 'TESTKEY123', issuerId: 'iss-uuid', privateKeyPem: pem });
  const parts = jwt.split('.');
  assert.equal(parts.length, 3, 'JWT 三段');
  const header = JSON.parse(Buffer.from(parts[0], 'base64url'));
  assert.equal(header.alg, 'ES256');
  assert.equal(header.kid, 'TESTKEY123');
  const sig = Buffer.from(parts[2], 'base64url');
  assert.equal(sig.length, 64, `签名段应为 64 字节 raw，实际 ${sig.length}`);
});

t('B7 makeAscJwt：raw 签名还原 DER 后用公钥验签通过（签名覆盖 header.payload）', () => {
  const { privateKey, publicKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  const pem = privateKey.export({ type: 'sec1', format: 'pem' });
  const jwt = makeAscJwt({ keyId: 'K', issuerId: 'I', privateKeyPem: pem });
  const [h, p, sigB64] = jwt.split('.');
  const raw = Buffer.from(sigB64, 'base64url');
  assert.equal(raw.length, 64);
  // RFC 7515：验签输入为 ASCII(header).payload；raw 还原 DER 后 Node 公钥可验
  const verified = crypto.verify('SHA256', Buffer.from(`${h}.${p}`), publicKey, rawToDer(raw));
  assert.equal(verified, true, '签名可被公钥验证（真实 ES256 签名，非损坏数据）');
  // 反证：篡改 payload 后验签失败（确认验的是这段签名）
  const tampered = crypto.verify('SHA256', Buffer.from(`${h}.${p}x`), publicKey, rawToDer(raw));
  assert.equal(tampered, false);
});

/* ---------- 运行 ---------- */

let failed = 0;
for (const [name, fn] of cases) {
  try {
    await fn();
    console.log(`✓ ${name}`);
  } catch (e) {
    failed += 1;
    console.error(`✗ ${name}\n    ${String(e && e.message).split('\n')[0]}`);
  }
}
console.log(failed ? `\n${failed} 个用例未通过` : '\n全部通过');
process.exit(failed ? 1 : 0);
