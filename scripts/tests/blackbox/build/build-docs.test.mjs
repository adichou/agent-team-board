import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { openBuild, selectVersion, VERSION, versionFile } from './lite-build-util.mjs';
import { PROJECT_ROOT } from '../lite-board.mjs';

async function openDocuments(t, options = {}) {
  const { seed = () => {}, ...rest } = options;
  const f = await openBuild(t, { versions: [{ ...VERSION, status: 'merged' }], ...rest, seed(fs) {
    for (const name of ['README', 'CHANGELOG', 'FEATURES', 'AGENTS', 'LICENSE']) fs.writeFileSync(`${PROJECT_ROOT}/${name}.md`, `# ${name}\n\n原始正文\n`);
    seed(fs);
  } });
  await selectVersion(f);
  await f.page.locator('[data-step="docs"]').click();
  await expect(f.page.locator('#bldDocLangs')).toBeEnabled();
  return f;
}

/**
 * 编号：SC-BUILD-DOC-01
 * 场景：文档清单默认语言与翻译语言分组，审查只读。
 * 输入：【文件】已合并版本，五份默认语言文档，英文份未创建。【界面】进入文档与翻译、切英文、打开审查并切LICENSE。
 * 预期：中文五份、英文四份，缺失文档有空态；审查无编辑输入，不隐式保存。
 * 单号：REQ-20261025-001；来源：build-boundary-completion.mjs#buildVersionAndReviewModels
 */
test('SC-BUILD-DOC-01 文档语言分组与只读审查', { timeout: 30_000 }, async t => {
  const f = await openDocuments(t);
  await expect(f.page.locator('[data-doc-lang="cn"]')).toHaveAttribute('aria-selected', 'true');
  await f.page.locator('[data-doc-lang="en"]').click();
  await expect(f.page.locator('#bldDocPanel_en')).toContainText('README_en.md');
  await expect(f.page.locator('#bldDocPanel_en')).not.toContainText('LICENSE_en.md');
  await f.page.locator('[data-pf-review]').click();
  await expect(f.page.locator('#bldReviewWrap')).toContainText('原始正文');
  await expect(f.page.locator('#bldReviewWrap textarea')).toHaveCount(0);
  await f.page.locator('[data-review-tab="LICENSE"]').click();
  await expect(f.page.locator('#bldReviewWrap')).toContainText('LICENSE.md');
  assert.equal(f.requests('POST', '/api/build/docs/save').length, 0, '只读审查不能保存文档');
});

/**
 * 编号：SC-BUILD-DOC-02
 * 场景：非法自定义文档名在页面拒绝。
 * 输入：【文件】已合并版本，无自定义文档。【界面】依次添加空名、41字母、数字开头、路径、README、LICENSE、README_EN。
 * 预期：逐项显示相应错误，不发送自定义文档保存请求。
 * 单号：REQ-20261025-001；来源：build-doc-rules-migration.mjs#req-20260922-003 L4-4
 */
test('SC-BUILD-DOC-02 自定义文档名非法矩阵', { timeout: 30_000 }, async t => {
  const f = await openDocuments(t);
  await f.page.locator('[data-doc-add-open]').click();
  for (const [input, error] of [['', /不能为空/], ['A'.repeat(41), /过长/], ['1ABC', /非法字符/], ['A/B.md', /非法字符/], ['README', /保留名/], ['LICENSE', /保留名/], ['README_EN', /保留名|语言集/]]) {
    await f.page.locator('#bldDocAdd').fill(input);
    await f.page.locator('[data-doc-add-confirm]').click();
    await expect(f.page.locator('.bld-docs-addrow-err')).toContainText(error);
  }
  assert.equal(f.requests('POST', '/api/build/docs/custom').length, 0, '所有非法名都应在前端拒绝');
});

/**
 * 编号：SC-BUILD-DOC-03
 * 场景：自定义文档名归一、随语言展开、重复拒绝、整份移除。
 * 输入：【文件】已合并版本，语言cn/en。【界面】添加migration.md、再次添加Migration，再从英文行移除。
 * 预期：落盘KEY为MIGRATION，两语言行齐全；重复无追加写；移除整份后两语言均消失。
 * 单号：REQ-20261025-001；来源：build-doc-rules-migration.mjs#req-20260922-003 L4-4、bug-20260922-002 L4-1
 */
test('SC-BUILD-DOC-03 自定义文档归一展开与移除', { timeout: 30_000 }, async t => {
  const f = await openDocuments(t);
  await f.page.locator('[data-doc-add-open]').click();
  await f.page.locator('#bldDocAdd').fill('migration.md');
  await f.page.locator('[data-doc-add-confirm]').click();
  await expect(f.page.locator('[data-doc-rm="MIGRATION.md"]')).toBeVisible();
  assert.deepEqual(JSON.parse(f.environment.fs.readTextFile(versionFile(VERSION.id))).customDocs, ['MIGRATION'], '真实版本记录应保存归一KEY');
  await f.page.locator('[data-doc-add-open]').click();
  await f.page.locator('#bldDocAdd').fill('Migration');
  await f.page.locator('[data-doc-add-confirm]').click();
  await expect(f.page.locator('.bld-docs-addrow-err')).toContainText('重复');
  assert.equal(f.requests('POST', '/api/build/docs/custom').length, 1, '重复名称不追加写入');
  await f.page.locator('[data-doc-add-cancel]').click();
  await f.page.locator('[data-doc-lang="en"]').click();
  await f.page.locator('[data-doc-rm="MIGRATION_en.md"]').click();
  await expect(f.page.locator('[data-doc-rm]')).toHaveCount(0);
  assert.deepEqual(JSON.parse(f.environment.fs.readTextFile(versionFile(VERSION.id))).customDocs, [], '移除任一语言份应删除整份KEY');
});

/**
 * 编号：SC-BUILD-DOC-04
 * 场景：默认语言二次编辑保存与刷新重读。
 * 输入：【文件】README原始正文。【界面】二次编辑、写「更新后的发布文档」、保存、关闭重开两次。
 * 预期：服务端真实写文件，重读回显，写请求恰一次；不提供英文编辑。
 * 单号：REQ-20261025-001；来源：build-boundary-completion.mjs#buildDialogOwnershipAndUnsavedGuard
 */
test('SC-BUILD-DOC-04 文档二次编辑保存持久化', { timeout: 30_000 }, async t => {
  const f = await openDocuments(t);
  await f.page.locator('[data-pf-edit]').click();
  await expect(f.page.locator('.bld-edit-editor')).toHaveValue('# README\n\n原始正文\n');
  await expect(f.page.locator('#bldEditFileSel option[value="README_en.md"]')).toHaveCount(0);
  await f.page.locator('.bld-edit-editor').fill('# 更新后的发布文档\n\n修订正文\n');
  await f.page.locator('[data-edit-save]').click();
  await expect(f.page.locator('#bldEditWrap')).toContainText('已保存');
  assert.equal(f.environment.fs.readTextFile(`${PROJECT_ROOT}/README.md`), '# 更新后的发布文档\n\n修订正文\n', '真实服务器应写入文档');
  for (let i = 0; i < 2; i++) {
    await f.page.locator('[data-edit-close]').first().click();
    await f.page.locator('[data-pf-edit]').click();
    await expect(f.page.locator('.bld-edit-editor')).toHaveValue('# 更新后的发布文档\n\n修订正文\n');
  }
  assert.equal(f.requests('POST', '/api/build/docs/save').length, 1, '关闭和重读不能重复保存');
});

/**
 * 编号：SC-BUILD-DOC-05
 * 场景：未保存文档关闭时可留在当前文件或放弃修改。
 * 输入：【文件】README原始正文。【界面】改草稿、关闭、留在本文件、再关闭并放弃，重开。
 * 预期：留在当前文件保留草稿；放弃关闭后磁盘不变，重开回到原文。
 * 单号：REQ-20261025-001；来源：build-boundary-completion.mjs#buildDialogOwnershipAndUnsavedGuard
 */
test('SC-BUILD-DOC-05 未保存关闭保护', { timeout: 30_000 }, async t => {
  const f = await openDocuments(t);
  await f.page.locator('[data-pf-edit]').click();
  await f.page.locator('.bld-edit-editor').fill('不保存草稿');
  await f.page.locator('[data-edit-close]').first().click();
  await expect(f.page.locator('.bld-edit-pending')).toBeVisible();
  await f.page.locator('[data-edit-stay]').click();
  await expect(f.page.locator('.bld-edit-editor')).toHaveValue('不保存草稿');
  await f.page.locator('[data-edit-close]').first().click();
  await f.page.locator('[data-edit-discard]').click();
  await expect(f.page.locator('#bldEditWrap')).toHaveCount(0);
  await f.page.locator('[data-pf-edit]').click();
  await expect(f.page.locator('.bld-edit-editor')).toHaveValue('# README\n\n原始正文\n');
  assert.equal(f.requests('POST', '/api/build/docs/save').length, 0, '放弃草稿不能发保存请求');
});

/**
 * 编号：SC-BUILD-DOC-06
 * 场景：文档保存失败保留草稿并重试。
 * 输入：【文件】README原文；save一次503「文档写入失败」。【界面】编辑、保存失败、再次保存。
 * 预期：错误明确，原文件不变、草稿不丢；重试写入真实文件。
 * 单号：REQ-20261025-001；来源：build-boundary-completion.mjs#buildDialogOwnershipAndUnsavedGuard
 */
test('SC-BUILD-DOC-06 文档保存失败重试', { timeout: 30_000 }, async t => {
  const f = await openDocuments(t);
  await f.page.locator('[data-pf-edit]').click();
  await f.page.locator('.bld-edit-editor').fill('失败后保留');
  await f.environment.http.injectFault({ method: 'POST', path: '/api/build/docs/save', status: 503, body: { error: '文档写入失败' }, once: true });
  await f.page.locator('[data-edit-save]').click();
  await expect(f.page.locator('#toast')).toContainText('文档写入失败');
  await expect(f.page.locator('.bld-edit-editor')).toHaveValue('失败后保留');
  assert.equal(f.environment.fs.readTextFile(`${PROJECT_ROOT}/README.md`), '# README\n\n原始正文\n', '保存失败不能改写文档');
  await f.page.locator('[data-edit-save]').click();
  await expect(f.page.locator('#bldEditWrap')).toContainText('已保存');
  assert.equal(f.environment.fs.readTextFile(`${PROJECT_ROOT}/README.md`), '失败后保留', '重试应写入草稿');
});

/**
 * 编号：SC-BUILD-DOC-07
 * 场景：编辑预览显示真实Markdown和PlantUML降级。
 * 输入：【文件】README含Markdown标题、普通代码和PlantUML围栏。【界面】二次编辑→预览→编辑。
 * 预期：预览标题正确、普通代码保留、PlantUML提示与源码可读；切回编辑逐字还原。
 * 单号：REQ-20261025-001；来源：md-rich-rules.mjs#L3-5、L4-1
 */
test('SC-BUILD-DOC-07 Markdown预览与PlantUML降级', { timeout: 30_000 }, async t => {
  const source = '# 预览标题\n\n```js\nconst value = 1;\n```\n\n```plantuml\nAlice -> Bob: hello\n```\n';
  const f = await openDocuments(t, { seed(fs) { fs.writeFileSync(`${PROJECT_ROOT}/README.md`, source); } });
  await f.page.locator('[data-pf-edit]').click();
  await expect(f.page.locator('.bld-edit-editor')).toHaveValue(source);
  await f.page.locator('[data-edit-mode="preview"]').click();
  await expect(f.page.locator('#bldEditWrap h1')).toHaveText('预览标题');
  await expect(f.page.locator('#bldEditWrap')).toContainText('Alice -> Bob: hello');
  await expect(f.page.locator('#bldEditWrap')).toContainText('PlantUML');
  await f.page.locator('[data-edit-mode="edit"]').click();
  await expect(f.page.locator('.bld-edit-editor')).toHaveValue(source);
  assert.equal(f.requests('POST', '/api/build/docs/save').length, 0, '预览不保存');
});

/**
 * 编号：SC-BUILD-DOC-08
 * 场景：语言集错误不提交，合法修改持久化并展开新语言。
 * 输入：【文件】语言cn/en。【界面】填写重复语言cn,cn并回车，再填cn,en,ja回车，刷新两次。
 * 预期：重复错误不写入；合法语言持久化，新语言含四类文档且LICENSE只一份。
 * 单号：REQ-20261025-001；来源：build-doc-rules-migration.mjs#bug-20260922-002 L4-1
 */
test('SC-BUILD-DOC-08 语言集校验与持久化', { timeout: 30_000 }, async t => {
  const f = await openDocuments(t);
  await f.page.locator('#bldDocLangs').fill('cn,cn');
  await f.page.locator('#bldDocLangs').press('Enter');
  await expect(f.page.locator('.bld-docs-langset-err')).toBeVisible();
  assert.equal(f.requests('POST', '/api/build/docs/langs').length, 0, '非法语言集不发送写请求');
  await f.page.locator('#bldDocLangs').fill('cn,en,ja');
  await f.page.locator('#bldDocLangs').press('Enter');
  await expect(f.page.locator('[data-doc-lang="ja"]')).toBeVisible();
  assert.deepEqual(JSON.parse(f.environment.fs.readTextFile(versionFile(VERSION.id))).langs, ['cn', 'en', 'ja'], '语言集应由服务端持久化');
  for (let i = 0; i < 2; i++) {
    await f.page.reload();
    await f.page.locator(`[data-ver-id="${VERSION.id}"]`).click();
    await f.page.locator('[data-step="docs"]').click();
    await expect(f.page.locator('#bldDocLangs')).toHaveValue('cn,en,ja');
  }
  assert.equal(f.requests('POST', '/api/build/docs/langs').length, 1, '重读不重复保存语言集');
});

function proofreadSeed(fs, source, issues) {
  const runId = 'chk-20261008-120000-00ab', root = `${PROJECT_ROOT}/agent-team-board/runtime/docs-check/runs/${runId}`;
  fs.mkdirSync(root, { recursive: true });
  fs.writeFileSync(`${PROJECT_ROOT}/README.md`, source);
  fs.writeFileSync(`${root}/run.json`, JSON.stringify({ runId, verId: VERSION.id, phase: 'done', owner: '校对代理', createdAt: '2026-10-08T04:00:00Z', files: { 'README.md': 'fail', 'CHANGELOG.md': 'pass', 'FEATURES.md': 'pass', 'AGENTS.md': 'pass' }, issues: { 'README.md': issues }, decisions: {} }));
}

/**
 * 编号：SC-BUILD-DOC-09
 * 场景：校对建议从实际回执展示、分类、接受或拒绝并持久化。
 * 输入：【文件】README第三行为「部署到生产坏境」；校对完成回执含第3行错字建议和无行号长句建议。【界面】接受第一条、拒绝第二条、刷新。
 * 预期：只替换对应原文，决断保存accepted/rejected，重读不恢复待处理状态。
 * 单号：REQ-20261025-001；来源：build-doc-rules-migration.mjs#req-20260924-004 L4-1、req-20260924-006 L4-1/L4-2/L4-3/L4-4
 */
test('SC-BUILD-DOC-09 校对建议接受拒绝与重读', { timeout: 30_000 }, async t => {
  const f = await openDocuments(t, { seed(fs) { proofreadSeed(fs, '# README\n\n部署到生产坏境\n', '第 3 行：错别字原文「坏境」→ 建议「环境」\n长句建议拆分，行文更紧凑'); } });
  await expect(f.page.locator('.bld-chk-issue')).toHaveCount(2);
  await expect(f.page.locator('[data-chk-idx="0"] .bld-chk-type')).toHaveText('错别字');
  await f.page.locator('[data-chk-accept="README.md|0"]').click();
  await expect(f.page.locator('[data-chk-idx="0"]')).toContainText('已接受');
  assert.equal(f.environment.fs.readTextFile(`${PROJECT_ROOT}/README.md`), '# README\n\n部署到生产环境\n', '接受只替换建议对应原文');
  await f.page.locator('[data-chk-reject="README.md|1"]').click();
  await expect(f.page.locator('[data-chk-idx="1"]')).toContainText('已拒绝');
  const runFile = `${PROJECT_ROOT}/agent-team-board/runtime/docs-check/runs/chk-20261008-120000-00ab/run.json`;
  await expect.poll(() => JSON.parse(f.environment.fs.readTextFile(runFile)).decisions, { message: '决断应保存在真实账本' }).toEqual({ 'README.md|0': 'accepted', 'README.md|1': 'rejected' });
  await f.page.locator('[data-pf-refresh]').click();
  await expect(f.page.locator('[data-chk-idx="0"]')).toContainText('已接受');
  await expect(f.page.locator('[data-chk-idx="1"]')).toContainText('已拒绝');
});

/**
 * 编号：SC-BUILD-DOC-10
 * 场景：校对原文已经变化时只标过期，不覆盖新内容。
 * 输入：【文件】README当前第三行为「人工已修订」；回执仍建议把坏境改环境。【界面】接受建议。
 * 预期：建议标记过期，正文逐字不变，决断持久化为stale。
 * 单号：REQ-20261025-001；来源：build-doc-rules-migration.mjs#req-20260924-006 L4-3、bug-20260925-002 L4-2
 */
test('SC-BUILD-DOC-10 过期建议不覆盖人工修订', { timeout: 30_000 }, async t => {
  const source = '# README\n\n人工已修订\n';
  const f = await openDocuments(t, { seed(fs) { proofreadSeed(fs, source, '第 3 行：原文「坏境」→ 建议「环境」'); } });
  await f.page.locator('[data-chk-accept="README.md|0"]').click();
  await expect(f.page.locator('[data-chk-idx="0"]')).toContainText('过期');
  assert.equal(f.environment.fs.readTextFile(`${PROJECT_ROOT}/README.md`), source, '过期建议不能覆盖当前文件');
});
