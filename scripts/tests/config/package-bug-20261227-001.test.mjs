// 仓库根残留 Swift 探测夹具 tmp-probe-pkg/ 的守护（BUG-20261227-001）。
// 该目录由 BUG-20261222-012 的收口提交 d4fe8a391 误提交进 dev，是排查 Swift 展示名行为的
// 临时 SwiftPM 夹具，全仓无引用，不属于发布清单四组中的任何一组。本守护按 package.json
// 的守护名族命名（config 分区，写法与同目录 package.test.mjs 一致）：
// 预期 1 守护发布清单不携带夹具（不变量），预期 2 是本单新行为的红灯——检出仓库根
// 不得存在 tmp-probe-pkg/（本单开发删除目录后由红转绿）。
// 读取经 litenvi-node 的 lite-fs 门面并完成 t_mock 装配（排除仓库根透传真实清单与真实目录树，
// 内存卷不遮蔽），用后清理。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import fs from 'litenvi-node/lite-fs.mjs';

const REAL_ROOT = fileURLToPath(new URL('../../../', import.meta.url));
const MANIFEST_URL = new URL('../../../package.json', import.meta.url);

/**
 * 场景：SC-01 检出仓库根不再残留 Swift 探测夹具 tmp-probe-pkg/，发布清单也不携带它。
 * 输入：仓库真实 package.json 的 files 白名单与仓库根目录树（lite-fs 排除仓库根透传真实读取）。
 * 预期：1（不变量）files 白名单及其否定项均不声明 tmp-probe-pkg，npm 包不带出夹具；
 *       2（本单红灯）检出仓库根不存在 tmp-probe-pkg/ 目录，删除后转绿。
 * 单号：BUG-20261227-001
 */
test('SC-01 检出仓库根不再残留 Swift 探测夹具 tmp-probe-pkg/', function testRepoRootLeavesNoSwiftProbeFixture() {
  fs.t_mock({ exclude: [REAL_ROOT] });
  try {
    // 输入：真实发布清单与真实检出目录树
    const manifest = JSON.parse(fs.readFileSync(MANIFEST_URL, 'utf8'));
    // 预期 1：files 白名单（含否定项）不声明 tmp-probe-pkg——发布清单不携带夹具
    const declared = (manifest.files || []).some((entry) => String(entry).replace(/^!/, '') === 'tmp-probe-pkg');
    assert.equal(declared, false, 'package.json 的 files 白名单不得声明 tmp-probe-pkg（探测夹具不随 npm 包发布，BUG-20261227-001 EXPECT-02）');
    // 预期 2：检出仓库根不存在 tmp-probe-pkg/ 目录（本单删除修复后由红转绿）
    assert.equal(fs.existsSync(path.join(REAL_ROOT, 'tmp-probe-pkg')), false, '仓库根不应残留 Swift 探测夹具 tmp-probe-pkg/ 目录（BUG-20261222-012 收口提交 d4fe8a391 误提交，BUG-20261227-001 修复应删除）');
  } finally { fs.t_unmock(); }
});
