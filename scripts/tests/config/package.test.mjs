// ATB 的真实发布清单与命令声明守护。
// 清单读取经 lite-fs 门面并完成 mock 装配（排除仓库根透传真实清单，内存卷不遮蔽）；
// new URL(import.meta.url) 是配置守护的真实读取证据形态（lite-fs mock 分派对 file: URL
// 归一为真实路径后按排除目录透传）。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import fs from 'litenvi-node/lite-fs.mjs';

const REAL_ROOT = fileURLToPath(new URL('../../../', import.meta.url));

/** 场景：真实清单声明正确包名、CLI 入口和 lint 前置检查。
 * 输入：【文件】仓库 package.json。
 * 预期：包名正确，atb 入口存在，npm test 前执行 lint。
 * 单号：BUG-20261117-001 */
test('发布清单保留 ATB 命令入口与测试前置检查', function test_发布清单保留_ATB_命令入口与测试前置检查() {
  fs.t_mock({ exclude: [REAL_ROOT] });
  try {
    const manifest = JSON.parse(fs.readFileSync(new URL('../../../package.json', import.meta.url), 'utf8'));
    assert.equal(manifest.name, 'agent-team-board', '包名应保持调用方约定');
    assert.equal(manifest.bin.atb, 'bin/atb', 'atb 命令应指向专用启动器');
    assert.equal(fs.existsSync(new URL(`../../../${manifest.bin.atb}`, import.meta.url)), true, '声明的 CLI 文件应存在');
    assert.equal(manifest.scripts.pretest, 'npm run lint', 'npm test 前应执行完整 lint');
    assert.match(manifest.scripts.test, /node --test ["']scripts\/tests\/\*\*\/\*\.test\.mjs["']/, '递归模式必须带引号交给 Node，不能被 shell 提前展开为少量浅层文件');
  } finally { fs.t_unmock(); }
});

/** 场景：bin 声明的命令入口满足 npm 可执行契约（npm 目录安装生成的命令可直接执行）。
 * 输入：【文件】仓库 package.json 及 bin.atb 指向的入口文件首行。
 * 预期：bin.atb 指向可执行的 Shell 启动器；CLI 实现保持普通文件。
 * 单号：REQ-20261116-001 */
test('bin 命令入口是可执行的 Shell 启动器', function test_bin命令入口是可执行Shell启动器() {
  fs.t_mock({ exclude: [REAL_ROOT] });
  try {
    const manifest = JSON.parse(fs.readFileSync(new URL('../../../package.json', import.meta.url), 'utf8'));
    assert.equal(manifest.bin.atb, 'bin/atb', '终端命令应由 npm 链到 Shell 启动器');
    const entry = new URL(`../../../${manifest.bin.atb}`, import.meta.url);
    assert.match(fs.readFileSync(entry, 'utf8'), /^#!\/bin\/sh\r?\n/, '入口应声明 POSIX Shell');
    assert.equal(fs.statSync(entry).mode & 0o111, 0o111, '源码检出后的启动器必须可直接执行');
    assert.equal(fs.statSync(new URL('../../../scripts/atb.mjs', import.meta.url)).mode & 0o111, 0, 'CLI 实现应由 Node 读取，保持普通文件权限');
  } finally { fs.t_unmock(); }
});
