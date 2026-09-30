#!/usr/bin/env node
// BUG-20260930-004 —— beta 上传 altool 命令未传认证参数（AuthenticationFailure）
// upload 组装必须带 --api-key/--api-issuer（key 文件由 altool 标准目录自动发现）；
// 凭据缺失时前置报「ASC 凭据未配置」、不裸调 altool。凭据值不进断言输出与日志。
// 用法：node scripts/tests/bug-altool-auth-20260930-004.test.mjs

import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRealAdapter, altoolUploadArgs } from '../lib/release-apple.mjs';

const cases = [];
const t = (name, fn) => cases.push([name, fn]);

const PEM = '-----BEGIN PRIVATE KEY-----\nZm9v\n-----END PRIVATE KEY-----\n';
const mkCfgDir = () => fs.mkdtempSync(path.join(os.tmpdir(), 'atb-altool-auth-'));
// 命令捕获桩：只记录组装结果，不真调 xcrun（凭据值为测试假值，非真实凭据）
const captureStub = (bag) => async (cmd, args) => {
  bag.push({ cmd, args });
  return { code: 0, stdout: '', stderr: '' };
};

// B1 命令组装：凭据就绪时 upload 经捕获桩断言 altool 参数
t('B1 upload 组装：altool 带 --api-key/--api-issuer 与 ipa 路径，不显式传 key 路径（标准目录发现）', async () => {
  const tmp = mkCfgDir();
  fs.writeFileSync(path.join(tmp, 'config.json'), JSON.stringify({
    keyId: 'KID-TEST-1', issuerId: 'ISS-TEST-1', key: PEM,
  }));
  const captured = [];
  const adapter = createRealAdapter({
    ascConfigPath: path.join(tmp, 'config.json'),
    runToolFn: captureStub(captured),
  });
  const ipa = '/tmp/xc/export/App.ipa';
  const up = await adapter.upload({ artifact: { path: ipa } });
  assert.equal(captured.length, 1, '恰好调用一次上传命令');
  const { cmd, args } = captured[0];
  assert.equal(cmd, 'xcrun');
  assert.ok(args.includes('altool') && args.includes('--upload-app') && args.includes('-f'), 'altool --upload-app -f');
  assert.ok(args.includes(ipa), 'ipa 路径进命令');
  assert.ok(args.includes('ios'), '--type ios');
  const ki = args.indexOf('--api-key');
  const ii = args.indexOf('--api-issuer');
  assert.ok(ki > -1, '含 --api-key');
  assert.ok(ii > -1, '含 --api-issuer');
  assert.ok(typeof args[ki + 1] === 'string' && args[ki + 1].length > 0, '--api-key 带非空值（值不进断言输出）');
  assert.ok(typeof args[ii + 1] === 'string' && args[ii + 1].length > 0, '--api-issuer 带非空值（值不进断言输出）');
  assert.ok(!args.some((a) => a.includes('AuthKey') || /\.p8$/.test(a)), '不显式传 key 文件路径（交 altool 标准目录发现）');
  assert.match(up.uploadId, /^ipa:/, '返回上传标识');
});

// B2 纯函数级：参数次序稳定（供回归锚定）
t('B2 altoolUploadArgs 纯函数：--upload-app/-f/ipa/--type/--api-key/--api-issuer 成对带值', () => {
  assert.deepEqual(
    altoolUploadArgs({ artifactPath: '/x/App.ipa', keyId: 'K', issuerId: 'I' }),
    ['altool', '--upload-app', '-f', '/x/App.ipa', '--type', 'ios', '--api-key', 'K', '--api-issuer', 'I'],
  );
});

// B3 凭据缺失：前置报错、不裸调 altool（缺失 / 字段不全 / 解析失败三种形态）
t('B3 凭据缺失：upload 前置报「ASC 凭据未配置」且不调用 altool', async () => {
  const tmp = mkCfgDir();
  const captured = [];
  const stub = captureStub(captured);
  const artifact = { path: '/tmp/a.ipa' };
  // config.json 不存在
  const a1 = createRealAdapter({ ascConfigPath: path.join(tmp, 'nope.json'), runToolFn: stub });
  await assert.rejects(() => a1.upload({ artifact }), /ASC 凭据未配置/);
  // 字段不全（有 keyId 无 issuer / 私钥）
  fs.writeFileSync(path.join(tmp, 'partial.json'), JSON.stringify({ keyId: 'KID-ONLY' }));
  const a2 = createRealAdapter({ ascConfigPath: path.join(tmp, 'partial.json'), runToolFn: stub });
  await assert.rejects(() => a2.upload({ artifact }), /ASC 凭据未配置/);
  // JSON 解析失败同样按未配置处理（不外抛解析细节）
  fs.writeFileSync(path.join(tmp, 'bad.json'), '{oops');
  const a3 = createRealAdapter({ ascConfigPath: path.join(tmp, 'bad.json'), runToolFn: stub });
  await assert.rejects(() => a3.upload({ artifact }), /ASC 凭据未配置/);
  assert.equal(captured.length, 0, '凭据缺失时不裸调 altool');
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
