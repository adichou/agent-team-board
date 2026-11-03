// 目录分组回归：复制真实聚合入口，用嵌套的小型用例集核验发现与统计。
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, copyFileSync, writeFileSync, symlinkSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';

/**
 * 编号：BB-GROUPS-01；单号：REQ-20261021-008。
 * 场景：聚合设置、需求及更深层目录中的测试，忽略辅助文件。
 * 输入：三个嵌套用例，随后将需求用例改为失败；非测试模块直接抛错。
 * 预期：成功统计三例，失败后保留两例通过和一例失败，退出码与末行摘要一致。
 */
test('BB-GROUPS-01 grouped cases are discovered recursively and retain failure status', () => {
  const directory = mkdtempSync(join(tmpdir(), 'atb-blackbox-groups-'));
  try {
    const cases = join(directory, 'blackbox');
    mkdirSync(join(cases, 'setting'), { recursive: true });
    mkdirSync(join(cases, 'requirements/nested'), { recursive: true });
    const entry = join(directory, 'blackbox.test.mjs');
    copyFileSync(new URL('../blackbox.test.mjs', import.meta.url), entry);
    symlinkSync(fileURLToPath(new URL('../../../node_modules', import.meta.url)), join(directory, 'node_modules'), 'dir');
    writeFileSync(join(cases, 'setting/homepage.test.mjs'), "import {test} from 'node:test'; test('setting case', () => {});");
    const requirement = join(cases, 'requirements/create.test.mjs');
    writeFileSync(requirement, "import {test} from 'node:test'; test('requirement case', () => {});");
    writeFileSync(join(cases, 'requirements/nested/detail.test.mjs'), "import {test} from 'node:test'; test('nested case', () => {});");
    writeFileSync(join(cases, 'requirements/helper.mjs'), "throw new Error('helper must not run');");
    const success = spawnSync(process.execPath, [entry], { encoding: 'utf8', timeout: 15_000 });
    assert.ifError(success.error);
    assert.equal(success.status, 0, success.stderr);
    assert.match(success.stdout.trim().split('\n').at(-1), /^Blackbox summary: total=3 passed=3 failed=0 /);

    writeFileSync(requirement, "import {test} from 'node:test'; test('requirement case', () => {throw new Error('grouped failure');});");
    const failure = spawnSync(process.execPath, [entry], { encoding: 'utf8', timeout: 15_000 });
    assert.ifError(failure.error);
    assert.equal(failure.status, 1);
    assert.match(failure.stdout, /grouped failure/);
    assert.match(failure.stdout.trim().split('\n').at(-1), /^Blackbox summary: total=3 passed=2 failed=1 /);
  } finally { rmSync(directory, { recursive: true, force: true }); }
});
