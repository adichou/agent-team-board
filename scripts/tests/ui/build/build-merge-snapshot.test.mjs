import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import liteFs from 'litenvi-node/lite-fs.mjs';

import { i_openBuild, i_VERSION, i_versionFile } from '../../lib/lite-build-util.mjs';
import { i_boardData, i_item, i_PROJECT_ROOT } from '../../lib/lite-board.mjs';

function f_git(args) {
  const result = liteChildProcess.spawnSync('git', args, { cwd: i_PROJECT_ROOT, encoding: 'utf8' });
  assert.equal(result.status, 0, `内存 Git ${args.join(' ')} 应成功：${result.stderr}`);
  return result.stdout.trim();
}

/**
 * 场景：用户从发布页面合并包含条目提交的版本。
 * 输入：【文件】一个已完成需求、待合并版本和基线文件；【Git】内存 main 与 dev 含待合并提交；【界面】确认合并。
 * 预期：版本进入已合并，快照记录合并后的主分支提交号。
 * 单号：REQ-20260915-002、REQ-20260929-001、REQ-20261031-004。
 */
test('页面合并版本后保存主分支提交快照', async function test_页面合并版本后保存主分支提交快照(t) {
  // 输入：【文件】一个已完成需求、待合并版本和基线文件；【Git】内存 main 与 dev 含待合并提交；【界面】确认合并。
  const target = i_item(1, { status: 'done' });
  const f = await i_openBuild(t, { git: false, ...i_boardData({ items: [target], seed(fs) { fs.writeFileSync(`${i_PROJECT_ROOT}/baseline.txt`, '基线\n'); } }),
    versions: [{ ...i_VERSION, merge: {}, items: [{ itemId: target.id, commits: [] }] }],
    setup() {
      f_git(['init', '-b', 'main']);
      f_git(['add', '--', 'baseline.txt']);
      f_git(['commit', '-m', '基线']);
      f_git(['branch', 'dev']);
      f_git(['switch', 'dev']);
      liteFs.writeFileSync(`${i_PROJECT_ROOT}/baseline.txt`, '已完善\n');
      f_git(['add', '--', 'baseline.txt']);
      f_git(['commit', '-m', `feat: 条目 ${target.id}`]);
      const version = JSON.parse(liteFs.readFileSync(i_versionFile(i_VERSION.id), 'utf8'));
      version.items[0].commits = [f_git(['rev-parse', 'HEAD'])];
      liteFs.writeFileSync(i_versionFile(i_VERSION.id), JSON.stringify(version));
    },
  });
  const head = f_git(['rev-parse', 'refs/heads/main']);
  assert.match(head, /^[0-9a-f]{40}$/, '主分支应有实际提交');
  await f.page.locator(`[data-ver-id="${i_VERSION.id}"]`).click();
  await f.page.locator('[data-step="merge"]').click();
  await f.page.locator(`[data-ver-merge="${i_VERSION.id}"]`).click();
  await f.page.locator('#bldMergeGo').click();
  await expect.poll(() => JSON.parse(f.environment.fs.readTextFile(i_versionFile(i_VERSION.id))).status, { message: "页面合并版本后保存主分支提交快照：() => JSON.parse(f.environment.fs.readTextFile(t_versionFile(t_VERSION.id))).status" }).toBe('merged');
  const saved = JSON.parse(f.environment.fs.readTextFile(i_versionFile(i_VERSION.id)));
  assert.equal(saved.merge.mainSha, f_git(['rev-parse', 'refs/heads/main']), '版本快照应记录合并后的主分支提交');
  assert.notEqual(saved.merge.mainSha, head, '合并后主分支应包含条目提交');
  await f.page.reload();
  await expect(f.page.locator(`[data-ver-id="${i_VERSION.id}"]`), "页面合并版本后保存主分支提交快照：f.page.locator(`[data-ver-id=\"${t_VERSION.id}\"]`)").toContainText('代码已并入');
});

/**
 * 场景：两个条目共享同一提交，用户在页面执行隔离合并。
 * 输入：【文件】两个已完成条目与一个额外条目；【Git】共享提交位于 main 或仅位于 dev；【界面】查看分析并确认合并。
 * 预期：页面说明共享提交只处理一次，两个条目均成功；main 只增加尚未合入的提交，工作区保持 dev。
 * 单号：BUG-20260921-018、REQ-20261031-004。
 */
for (const inMain of [true, false]) {
  // 场景：页面合并已在主分支/尚未合入的共享提交（循环矩阵逐项）。单号：BUG-20260921-018、REQ-20261031-004。
  test(`页面合并${inMain ? '已在主分支' : '尚未合入'}的共享提交`, async function test_build_merge_snapshot__页面合并$_inMain_已在主分支_尚未合入_的共享提交(t) {
  // 输入：播种共享提交与各条目 dev 提交，按是否已合入主分支矩阵打开合并面板
    const a = i_item(11, { status: 'done' });
    const b = i_item(12, { status: 'done' });
    const c = i_item(13, { status: 'done' });
    let shared, extra;
    const f = await i_openBuild(t, { git: false, ...i_boardData({ items: [a, b, ...(inMain ? [c] : [])], seed(fs) { fs.writeFileSync(`${i_PROJECT_ROOT}/base.txt`, '基线\n'); } }),
      versions: [{ ...i_VERSION, merge: {}, items: [] }],
      setup() {
        f_git(['init', '-b', 'main']);
        f_git(['add', '--', 'base.txt']);
        f_git(['commit', '-m', '基线']);
        if (!inMain) f_git(['switch', '-c', 'dev']);
        liteFs.writeFileSync(`${i_PROJECT_ROOT}/shared.txt`, '共享内容\n');
        f_git(['add', '--', 'shared.txt']);
        f_git(['commit', '-m', '共享提交']);
        shared = f_git(['rev-parse', 'HEAD']);
        if (inMain) {
          f_git(['switch', '-c', 'dev']);
          liteFs.writeFileSync(`${i_PROJECT_ROOT}/extra.txt`, '新增内容\n');
          f_git(['add', '--', 'extra.txt']);
          f_git(['commit', '-m', '独立提交']);
          extra = f_git(['rev-parse', 'HEAD']);
        }
        const version = JSON.parse(liteFs.readFileSync(i_versionFile(i_VERSION.id), 'utf8'));
        version.items = [{ itemId: a.id, commits: [shared] }, { itemId: b.id, commits: [shared] }, ...(inMain ? [{ itemId: c.id, commits: [extra] }] : [])];
        liteFs.writeFileSync(i_versionFile(i_VERSION.id), JSON.stringify(version));
      },
    });
    const count = Number(f_git(['rev-list', '--count', 'main']));
    await f.page.locator(`[data-ver-id="${i_VERSION.id}"]`).click();
    await f.page.locator('[data-step="merge"]').click();
    await expect(f.page.locator('.bld-iso-note'), "检查当前操作结果：f.page.locator('.bld-iso-note')").toContainText('共享提交 1 处');
    await f.page.locator(`[data-ver-merge="${i_VERSION.id}"]`).click();
    await f.page.locator('#bldMergeGo').click();
    await expect.poll(() => JSON.parse(f.environment.fs.readTextFile(i_versionFile(i_VERSION.id))).status, { message: "检查当前操作结果：() => JSON.parse(f.environment.fs.readTextFile(t_versionFile(t_VERSION.id))).status" }).toBe('merged');
    const saved = JSON.parse(f.environment.fs.readTextFile(i_versionFile(i_VERSION.id)));
    assert.ok(saved.items.every(entry => entry.mergedAt), '所有关联条目都应合并成功');
    assert.equal(saved.merge.replays.length, 1, '仅尚未合入的提交应重放一次');
    assert.equal(Number(f_git(['rev-list', '--count', 'main'])), count + 1, '主分支应只增加一个提交');
    assert.equal(f_git(['branch', '--show-current']), 'dev', '合并后工作区应保持 dev');
  });
}

/**
 * 场景：用户打开包含未选祖先的版本合并页。
 * 输入：【Git】相同数量的所选提交，分别有 3 个和 10 个未选祖先；【界面】查看合并分析。
 * 预期：页面展示全部祖先，读取时的 Git 调用数不随祖先数量增加。
 * 单号：BUG-20260930-006、REQ-20261031-004。
 */
test('合并页分析 Git 调用数不随未选祖先数量增加', async function test_合并页分析_Git_调用数不随未选祖先数量增加(t) {
  // 输入：【Git】相同数量的所选提交，分别有 3 个和 10 个未选祖先；【界面】查看合并分析。
  const totals = [];
  for (const size of [3, 10]) {
    const target = i_item(21, { status: 'done' });
    const f = await i_openBuild(t, { git: false, ...i_boardData({ items: [target], seed(fs) { fs.writeFileSync(`${i_PROJECT_ROOT}/base.txt`, '基线\n'); } }),
      versions: [{ ...i_VERSION, merge: {}, items: [] }],
      setup() {
        f_git(['init', '-b', 'main']);
        f_git(['add', '--', 'base.txt']);
        f_git(['commit', '-m', '基线']);
        f_git(['switch', '-c', 'dev']);
        for (let i = 0; i < size; i++) {
          liteFs.writeFileSync(`${i_PROJECT_ROOT}/ancestor-${i}.txt`, `祖先 ${i}\n`);
          f_git(['add', '--', `ancestor-${i}.txt`]);
          f_git(['commit', '-m', `祖先 ${i}`]);
        }
        liteFs.writeFileSync(`${i_PROJECT_ROOT}/selected.txt`, '所选提交\n');
        f_git(['add', '--', 'selected.txt']);
        f_git(['commit', '-m', '所选提交']);
        const version = JSON.parse(liteFs.readFileSync(i_versionFile(i_VERSION.id), 'utf8'));
        version.items = [{ itemId: target.id, commits: [f_git(['rev-parse', 'HEAD'])] }];
        liteFs.writeFileSync(i_versionFile(i_VERSION.id), JSON.stringify(version));
      },
    });
    const before = liteChildProcess.t_calls().length;
    await f.page.locator(`[data-ver-id="${i_VERSION.id}"]`).click();
    await f.page.locator('[data-step="merge"]').click();
    await expect(f.page.locator('.bld-iso-sum'), "合并页分析 Git 调用数不随未选祖先数量增加：f.page.locator('.bld-iso-sum')").toContainText(`共 ${size} 个未选祖先提交`);
    const calls = liteChildProcess.t_calls().slice(before).filter(call => call.command === 'git');
    assert.equal(calls.filter(call => call.args.includes('diff-tree')).length, 0, '不逐个读取祖先文件');
    totals.push(calls.length);
  }
  assert.equal(totals[1], totals[0], `祖先增加时 Git 调用数应保持不变：${totals}`);
});

/**
 * 场景：用户查看版本合并分析，历史中包含文档、混合、重命名及合并提交。
 * 输入：【Git】模拟 Git 中真实创建文档、源码、重命名和双父合并历史；【界面】展开未选祖先与发布文档明细。
 * 预期：只有纯发布文档提交归为文档，混合、重命名和合并提交归为普通祖先，提交主题保留。
 * 单号：BUG-20260930-006、REQ-20261031-004。
 */
test('合并页分类文档、重命名和合并提交', async function test_合并页分类文档_重命名和合并提交(t) {
  // 输入：【Git】模拟 Git 中真实创建文档、源码、重命名和双父合并历史；【界面】展开未选祖先与发布文档明细。
  const target = i_item(31, { status: 'done' });
  const f = await i_openBuild(t, { git: false, ...i_boardData({ items: [target], seed(fs) { fs.writeFileSync(`${i_PROJECT_ROOT}/base.txt`, '基线\n'); } }),
    versions: [{ ...i_VERSION, merge: {}, items: [] }],
    setup() {
      f_git(['init', '-b', 'main']);
      f_git(['add', '--', 'base.txt']); f_git(['commit', '-m', '基线']);
      f_git(['switch', '-c', 'dev']);
      const commit = (names, message) => {
        for (const [name, body] of Object.entries(names)) liteFs.writeFileSync(`${i_PROJECT_ROOT}/${name}`, body);
        f_git(['add', '--', ...Object.keys(names)]); f_git(['commit', '-m', message]);
      };
      commit({ 'README.md': '说明' }, '纯发布文档');
      commit({ 'README_en.md': 'English', 'src.txt': '源码' }, '混合变更');
      commit({ 'tab.txt': '制表符' }, '主题含\t制表符');
      commit({ 'NOTES.md': '内容' }, '普通文档');
      f_git(['rm', '--', 'NOTES.md']);
      liteFs.writeFileSync(`${i_PROJECT_ROOT}/FEATURES.md`, '内容');
      f_git(['add', '--', 'FEATURES.md']); f_git(['commit', '-m', '重命名文档']);
      f_git(['switch', '-c', 'side']);
      commit({ 'CHANGELOG.md': '变更' }, '侧分支发布文档');
      f_git(['switch', 'dev']); f_git(['merge', '--no-ff', '-m', '合并侧分支', 'side']);
      commit({ 'selected.txt': '选中' }, '所选提交');
      const saved = JSON.parse(liteFs.readFileSync(i_versionFile(i_VERSION.id), 'utf8'));
      saved.items = [{ itemId: target.id, commits: [f_git(['rev-parse', 'HEAD'])] }];
      liteFs.writeFileSync(i_versionFile(i_VERSION.id), JSON.stringify(saved));
    },
  });
  await f.page.locator(`[data-ver-id="${i_VERSION.id}"]`).click();
  await f.page.locator('[data-step="merge"]').click();
  await expect(f.page.locator('.bld-iso-sum'), "合并页分类文档、重命名和合并提交：f.page.locator('.bld-iso-sum')").toContainText('共 5 个未选祖先提交');
  await expect(f.page.locator('.bld-iso-docs summary'), "合并页分类文档、重命名和合并提交：f.page.locator('.bld-iso-docs summary')").toContainText('另有 2 个发布文档提交');
  await f.page.locator('.bld-iso-deps summary').click();
  await f.page.locator('.bld-iso-docs summary').click();
  const dependencies = await f.page.locator('.bld-iso-deps li').allTextContents();
  const documents = await f.page.locator('.bld-iso-docs li').allTextContents();
  for (const subject of ['混合变更', '主题含\t制表符', '普通文档', '重命名文档', '合并侧分支']) {
    assert.ok(dependencies.some(text => text.includes(subject)), `普通祖先应包含 ${subject}`);
  }
  for (const subject of ['纯发布文档', '侧分支发布文档']) {
    assert.ok(documents.some(text => text.includes(subject)), `发布文档祖先应包含 ${subject}`);
  }
});

/**
 * 场景：多个条目关联多个提交并共享一个提交时查看合并分析。
 * 输入：【Git】共享文档祖先及三个业务提交；【文件】两个已完成条目分别关联业务提交，其中一个提交共享；【界面】展开文档祖先。
 * 预期：共享提交说明列出两个条目，文档祖先只显示一次。
 * 单号：BUG-20260930-006、REQ-20261031-004。
 */
test('合并页对多条目共享文档祖先去重', async function test_合并页对多条目共享文档祖先去重(t) {
  // 输入：【Git】共享文档祖先及三个业务提交；【文件】两个已完成条目分别关联业务提交，其中一个提交共享；【界面】展开文档祖先。
  const a = i_item(32, { status: 'done' }), b = i_item(33, { status: 'done' });
  const f = await i_openBuild(t, { git: false, ...i_boardData({ items: [a, b], seed(fs) { fs.writeFileSync(`${i_PROJECT_ROOT}/base.txt`, '基线'); } }), versions: [{ ...i_VERSION, merge: {}, items: [] }], setup() {
    f_git(['init', '-b', 'main']); f_git(['add', '--', 'base.txt']); f_git(['commit', '-m', '基线']); f_git(['switch', '-c', 'dev']);
    const commit = (name, message) => {
      liteFs.writeFileSync(`${i_PROJECT_ROOT}/${name}`, message);
      f_git(['add', '--', name]); f_git(['commit', '-m', message]);
      return f_git(['rev-parse', 'HEAD']);
    };
    commit('README.md', '共享发布文档');
    const first = commit('a.txt', '业务 A');
    const second = commit('b.txt', '业务 B');
    const third = commit('c.txt', '业务 A 二次提交');
    const saved = JSON.parse(liteFs.readFileSync(i_versionFile(i_VERSION.id), 'utf8'));
    saved.items = [{ itemId: a.id, commits: [first, third] }, { itemId: b.id, commits: [second, first] }];
    liteFs.writeFileSync(i_versionFile(i_VERSION.id), JSON.stringify(saved));
  } });
  await f.page.locator(`[data-ver-id="${i_VERSION.id}"]`).click();
  await f.page.locator('[data-step="merge"]').click();
  const note = f.page.locator('.bld-iso-note');
  await expect(note, "合并页对多条目共享文档祖先去重：note").toContainText('共享提交 1 处');
  await expect(note, "合并页对多条目共享文档祖先去重：note").toHaveAttribute('title', new RegExp(`${a.id}.*${b.id}|${b.id}.*${a.id}`));
  await expect(f.page.locator('.bld-iso-docs summary'), "合并页对多条目共享文档祖先去重：f.page.locator('.bld-iso-docs summary')").toContainText('另有 1 个发布文档提交');
  await f.page.locator('.bld-iso-docs summary').click();
  await expect(f.page.locator('.bld-iso-docs li'), "合并页对多条目共享文档祖先去重：f.page.locator('.bld-iso-docs li')").toHaveCount(1);
  await expect(f.page.locator('.bld-iso-docs li'), "合并页对多条目共享文档祖先去重：f.page.locator('.bld-iso-docs li')").toContainText('共享发布文档');
});
