// 公共入口合同：浏览器装配与内存环境由同一模块向调用方提供。
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { test } from 'node:test';
import * as environment from 'litenvi-node/environment.mjs';

/**
 * 编号：SC-ENV-01；单号：REQ-20261021-006。
 * 场景：调用方从统一环境入口装配浏览器测试。
 * 输入：environment 模块的公开接口与库文件布局。
 * 预期：保留原有环境能力并提供浏览器装配；内部助手不公开，独立 files 文件不存在。
 */
test('SC-ENV-01 environment exposes browser assembly and memory environment', () => {
  assert.equal(typeof environment.openBrowserEnvironment, 'function');
  assert.equal(typeof environment.buildMockEnvironment, 'function');
  assert.equal(typeof environment.createElement, 'function');
  assert.equal(typeof environment.setFileWriteError, 'function');
  assert.equal(environment.copyDirectoryToMemory, undefined);
  assert.equal(environment.createMemoryRoute, undefined);
  assert.equal(existsSync(new URL('files.mjs', import.meta.resolve('litenvi-node/environment.mjs'))), false);
});
