// 发布文档（发布页「文档与翻译」步骤）浏览器功能用例：真实页面与生产前后端，环境边界使用
// litenvi-node（lite 链）。覆盖面：语言分组与只读审查、自定义文档名校验/归一/整份移除、
// 默认语言二次编辑与保存持久化、未保存关闭保护、保存失败重试、Markdown 预览与 PlantUML
// 降级、语言集校验持久化、校对建议接受/拒绝/过期不覆盖。用例注释格式：用例上方一行「场景」；
// 语句中「输入」标记输入；断言按「预期 1/2/…」逐条注释。
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import nativeFs from 'litenvi-node/lite-fs.mjs';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_openDocuments, i_VERSION, i_versionFile } from '../../lib/lite-build-util.mjs';
import { i_PROJECT_ROOT } from '../../lib/lite-board.mjs';

// 与服务端 hashOf 同口径：审核记录 hash = sha256(文件全文)
const f_sha256 = (text) => createHash('sha256').update(String(text)).digest('hex');
const REAL_ROOT = fileURLToPath(new URL('../../../../', import.meta.url));

/**
 * 场景：用户在发布文档审查页查看实际仓库的中英文发布文档。
 * 输入：【文件】仓库现有的默认及英文发布文档和引用的本地图片；【界面】逐份查看 README、变更、特性、协作规则和设计文档。
 * 预期：英文 README 展示英文截图，各份文档的链接不指向已废弃的 README 命名。
 * 单号：BUG-20260928-008、BUG-20260928-009、REQ-20261031-004。
 */
test('实际中英文发布文档在审查页展示正确图片和链接', async function test_实际中英文发布文档在审查页展示正确图片和链接(t) {
  // 输入：【文件】仓库现有的默认及英文发布文档和引用的本地图片；【界面】逐份查看 README、变更、特性、协作规则和设计文档。
  const docs = ['README', 'CHANGELOG', 'FEATURES', 'AGENTS', 'DESIGN'];
  // 真实仓库文档读取经门面完成 mock 装配（排除仓库根透传真实磁盘），读取后复位，
  // 内存世界由 t_openDocuments 自行装配——门面使用全程不落「未 mock 使用」。
  nativeFs.t_mock({ exclude: [REAL_ROOT] });
  let actual;
  let imageFiles;
  try {
    actual = Object.fromEntries(docs.flatMap(key => [key, `${key}_en`]).flatMap(name => {
      const file = fileURLToPath(new URL(`../../../../${name}.md`, import.meta.url));
      return nativeFs.existsSync(file) ? [[`${name}.md`, nativeFs.readFileSync(file, 'utf8')]] : [];
    }));
    assert.ok(actual['README_en.md'], '仓库应包含英文 README');
    const imagePaths = [...new Set(Object.values(actual).flatMap(text => [...text.matchAll(/!\[[^\]]*\]\((image\/[^)]+)\)/g)].map(match => match[1])))];
    imageFiles = imagePaths.map(name => [name, nativeFs.readFileSync(new URL(`../../../../${name}`, import.meta.url))]);
  } finally { nativeFs.t_unmock(); }
  const f = await i_openDocuments(t, { version: { langs: ['cn', 'en'], customDocs: ['DESIGN'] }, seed(fs) {
    for (const [name, content] of [...Object.entries(actual), ...imageFiles]) fs.writeFileSync(`${i_PROJECT_ROOT}/${name}`, content);
  } });
  await f.page.locator('[data-pf-review]').click();
  for (const key of docs) {
    await f.page.locator(`[data-review-tab="${key}"]`).click();
    for (const name of [key, `${key}_en`]) {
      if (!actual[`${name}.md`]) continue;
      const preview = f.page.locator(`[data-review-file="${name}.md"]`);
      await expect(preview, "实际中英文发布文档在审查页展示正确图片和链接：preview").toBeVisible();
      await expect(preview, "实际中英文发布文档在审查页展示正确图片和链接：preview").not.toContainText('README.en.md');
      await expect(preview.locator('a[href*="README.en.md"]'), "实际中英文发布文档在审查页展示正确图片和链接：preview.locator('a[href*=\"README.en.md\"]')").toHaveCount(0);
    }
  }
  await f.page.locator('[data-review-tab="README"]').click();
  await expect(f.page.locator('[data-review-file="README_en.md"] img[src*="1790092127929_en.png"]'), "实际中英文发布文档在审查页展示正确图片和链接：f.page.locator('[data-review-file=\"README_en.md\"] img[src*=\"1790092127929_en.png\"]')").toBeVisible();
  const images = await f.page.locator('[data-review-file="README_en.md"] img').evaluateAll(elements => elements.map(element => element.getAttribute('src')));
  const local = images.map(target => target?.startsWith('/api/fs/raw?') ? new URL(target, 'http://localhost').searchParams.get('path') : target).filter(target => target && !/^(https?:|\/|#|data:)/.test(target));
  assert.ok(local.length > 0, `英文 README 应展示本地截图（实际：${JSON.stringify(images)}）`);
  assert.ok(local.every(target => /_en\.[A-Za-z0-9]+$/.test(target)), '英文 README 本地截图应使用英文文件名');
  assert.ok(local.includes('image/README/1790092127929_en.png'), '英文说明应展示对应的英文截图');
});

/** 场景：文档清单按默认/翻译语言分组（默认语言页签恒第一并标「（默认）」，语言页签为 tablist
 * 结构），缺失文档空态；审查对话框只读核对 + 逐文件通过审核（无编辑/预览切换、无保存）。
 * 单号 REQ-20261025-001（来源 build-boundary-completion.mjs#buildVersionAndReviewModels）。 单号 REQ-20260921-010（来源 req-20260921-010.test.mjs）。 单号 BUG-20260921-013（来源 bug-20260921-013.test.mjs）。 单号 BUG-20260925-006（来源 bug-20260925-006.test.mjs）。 */
test('SC-BUILD-DOC-01 文档语言分组与只读审查', async function test_SC_BUILD_DOC_01_文档语言分组与只读审查(t) {
  // 输入：进入文档与翻译，默认语言选中
  const f = await i_openDocuments(t);
  // 预期 1：语言页签为 tablist/tab 结构，默认语言页签标「（默认）」并恒为第一页签
  await expect(f.page.locator('.bld-docs-langs, #bldDocLangsRow, [role="tablist"]').first(), "语言页签为 tablist/tab 结构，默认语言页签标「（默认）」并恒为第一页签：f.page.locator('.bld-docs-langs, #bldDocLangsRow, [role=\"tablist\"]').first()").toBeVisible();
  const cnTab = f.page.locator('[data-doc-lang="cn"]');
  await expect(cnTab, "语言页签为 tablist/tab 结构，默认语言页签标「（默认）」并恒为第一页签：cnTab").toHaveAttribute('role', 'tab');
  await expect(cnTab, "语言页签为 tablist/tab 结构，默认语言页签标「（默认）」并恒为第一页签：cnTab").toContainText('（默认）');
  // 预期 2：中文默认选中；英文组四份（无 LICENSE_en）、缺失文档有空态
  await expect(cnTab, "中文默认选中；英文组四份（无 LICENSE_en）、缺失文档有空态：cnTab").toHaveAttribute('aria-selected', 'true');
  await f.page.locator('[data-doc-lang="en"]').click();
  await expect(f.page.locator('#bldDocPanel_en'), "中文默认选中；英文组四份（无 LICENSE_en）、缺失文档有空态：f.page.locator('#bldDocPanel_en')").toContainText('README_en.md');
  await expect(f.page.locator('#bldDocPanel_en'), "中文默认选中；英文组四份（无 LICENSE_en）、缺失文档有空态：f.page.locator('#bldDocPanel_en')").not.toContainText('LICENSE_en.md');
  // 输入：打开审查并切到 LICENSE 页签
  await f.page.locator('[data-pf-review]').click();
  await expect(f.page.locator('#bldReviewWrap'), "中文默认选中；英文组四份（无 LICENSE_en）、缺失文档有空态：f.page.locator('#bldReviewWrap')").toContainText('原始正文');
  // 预期 3：审查只读——无编辑输入、无编辑/预览切换、无保存按钮
  await expect(f.page.locator('#bldReviewWrap textarea'), "审查只读——无编辑输入、无编辑/预览切换、无保存按钮：f.page.locator('#bldReviewWrap textarea')").toHaveCount(0);
  assert.equal(await f.page.locator('#bldReviewWrap [data-edit-mode]').count(), 0, '审查对话框不再有编辑/预览切换');
  assert.equal(await f.page.locator('#bldReviewWrap [data-edit-save]').count(), 0, '审查对话框无保存按钮');
  await f.page.locator('[data-review-tab="LICENSE"]').click();
  await expect(f.page.locator('#bldReviewWrap'), "审查只读——无编辑输入、无编辑/预览切换、无保存按钮：f.page.locator('#bldReviewWrap')").toContainText('LICENSE.md');
  // 预期 4：只读审查零保存请求
  assert.equal(f.requests('POST', '/api/build/docs/save').length, 0, '只读审查不能保存文档');
});

/** 场景：自定义文档名非法矩阵逐项前端拒绝（空/过长/非法字符/保留名），零保存请求。单号 REQ-20261025-001（来源 build-doc-rules-migration.mjs#req-20260922-003 L4-4）。 单号 REQ-20260922-003（来源 req-20260922-003.test.mjs）。 */
test('SC-BUILD-DOC-02 自定义文档名非法矩阵', async function test_SC_BUILD_DOC_02_自定义文档名非法矩阵(t) {
  // 输入：依次添加空名、41 字母、数字开头、路径、README、LICENSE、README_EN
  const f = await i_openDocuments(t);
  await f.page.locator('[data-doc-add-open]').click();
  for (const [input, error] of [['', /不能为空/], ['A'.repeat(41), /过长/], ['1ABC', /非法字符/], ['A/B.md', /非法字符/], ['README', /保留名/], ['LICENSE', /保留名/], ['README_EN', /保留名|语言集/]]) {
    await f.page.locator('#bldDocAdd').fill(input);
    await f.page.locator('[data-doc-add-confirm]').click();
    // 预期 1：逐项显示相应错误
    await expect(f.page.locator('.bld-docs-addrow-err'), "逐项显示相应错误：f.page.locator('.bld-docs-addrow-err')").toContainText(error);
  }
  // 预期 2：所有非法名都在前端拒绝，零自定义文档保存请求
  assert.equal(f.requests('POST', '/api/build/docs/custom').length, 0, '所有非法名都应在前端拒绝');
});

/** 场景：自定义文档名归一为大写 KEY、随语言展开成两行；重复拒绝不追加写；移除任一语言份删除整份。单号 REQ-20261025-001（来源 build-doc-rules-migration.mjs#req-20260922-003 L4-4、bug-20260922-002 L4-1）。 单号 BUG-20260922-002（来源 bug-20260922-002.test.mjs）。 单号 REQ-20260922-003（来源 req-20260922-003.test.mjs）。 */
test('SC-BUILD-DOC-03 自定义文档归一展开与移除', async function test_SC_BUILD_DOC_03_自定义文档归一展开与移除(t) {
  // 输入：添加 migration.md
  const f = await i_openDocuments(t);
  await f.page.locator('[data-doc-add-open]').click();
  await f.page.locator('#bldDocAdd').fill('migration.md');
  await f.page.locator('[data-doc-add-confirm]').click();
  // 预期 1：归一 KEY 落真实版本记录，两语言行齐全
  await expect(f.page.locator('[data-doc-rm="MIGRATION.md"]'), "归一 KEY 落真实版本记录，两语言行齐全：f.page.locator('[data-doc-rm=\"MIGRATION.md\"]')").toBeVisible();
  assert.deepEqual(JSON.parse(f.environment.fs.readTextFile(i_versionFile(i_VERSION.id))).customDocs, ['MIGRATION'], '真实版本记录应保存归一KEY');
  // 输入：再次添加 Migration（同 KEY 不同写法）
  await f.page.locator('[data-doc-add-open]').click();
  await f.page.locator('#bldDocAdd').fill('Migration');
  await f.page.locator('[data-doc-add-confirm]').click();
  // 预期 2：重复提示且不追加写
  await expect(f.page.locator('.bld-docs-addrow-err'), "重复提示且不追加写：f.page.locator('.bld-docs-addrow-err')").toContainText('重复');
  assert.equal(f.requests('POST', '/api/build/docs/custom').length, 1, '重复名称不追加写入');
  await f.page.locator('[data-doc-add-cancel]').click();
  // 输入：从英文行移除
  await f.page.locator('[data-doc-lang="en"]').click();
  await f.page.locator('[data-doc-rm="MIGRATION_en.md"]').click();
  // 预期 3：整份 KEY 删除（两语言行均消失）
  await expect(f.page.locator('[data-doc-rm]'), "整份 KEY 删除（两语言行均消失）：f.page.locator('[data-doc-rm]')").toHaveCount(0);
  assert.deepEqual(JSON.parse(f.environment.fs.readTextFile(i_versionFile(i_VERSION.id))).customDocs, [], '移除任一语言份应删除整份KEY');
});

/** 场景：默认语言二次编辑真实写文件，底部「关闭」按钮与头部关闭同样可关（单绑定修复），
 * 关闭只摘弹窗不整块刷新窗格（无「正在加载发布流程数据…」占位、语言集行保持）；重读回显且
 * 不重复保存；不提供英文编辑。单号 REQ-20261025-001（来源 build-boundary-completion.mjs#buildDialogOwnershipAndUnsavedGuard）。 单号 BUG-20260927-002（来源 bug-20260927-002.test.mjs）。 单号 BUG-20260925-004（来源 bug-20260925-004.test.mjs）。 */
test('SC-BUILD-DOC-04 文档二次编辑保存持久化', async function test_SC_BUILD_DOC_04_文档二次编辑保存持久化(t) {
  // 输入：README 原始正文；打开二次编辑
  const f = await i_openDocuments(t);
  await f.page.locator('[data-pf-edit]').click();
  // 预期 1：编辑器回显原文，语言选择无英文份
  await expect(f.page.locator('.bld-edit-editor'), "编辑器回显原文，语言选择无英文份：f.page.locator('.bld-edit-editor')").toHaveValue('# README\n\n原始正文\n');
  await expect(f.page.locator('#bldEditFileSel option[value="README_en.md"]'), "编辑器回显原文，语言选择无英文份：f.page.locator('#bldEditFileSel option[value=\"README_en.md\"]')").toHaveCount(0);
  // 输入：改写正文并保存
  await f.page.locator('.bld-edit-editor').fill('# 更新后的发布文档\n\n修订正文\n');
  await f.page.locator('[data-edit-save]').click();
  // 预期 2：保存提示且真实写盘
  await expect(f.page.locator('#bldEditWrap'), "保存提示且真实写盘：f.page.locator('#bldEditWrap')").toContainText('已保存');
  assert.equal(f.environment.fs.readTextFile(`${i_PROJECT_ROOT}/README.md`), '# 更新后的发布文档\n\n修订正文\n', '真实服务器应写入文档');
  // 输入：关闭重开两次
  for (let i = 0; i < 2; i++) {
    await f.page.locator('[data-edit-close]').first().click();
    await f.page.locator('[data-pf-edit]').click();
    // 预期 3：重读回显保存值
    await expect(f.page.locator('.bld-edit-editor'), "重读回显保存值：f.page.locator('.bld-edit-editor')").toHaveValue('# 更新后的发布文档\n\n修订正文\n');
  }
  // 预期 4：写请求恰一次
  assert.equal(f.requests('POST', '/api/build/docs/save').length, 1, '关闭和重读不能重复保存');
  // 输入：收起弹窗后再次打开二次编辑，点底部「关闭」按钮（此前仅头部 ✕ 有监听）
  await f.page.locator('#bldEditWrap [data-edit-close]').first().click();
  await expect(f.page.locator('#bldEditWrap'), "写请求恰一次：f.page.locator('#bldEditWrap')").toHaveCount(0);
  await f.page.locator('[data-pf-edit]').click();
  await expect(f.page.locator('.bld-edit-editor'), "写请求恰一次：f.page.locator('.bld-edit-editor')").toBeVisible();
  const closeButtons = f.page.locator('#bldEditWrap [data-edit-close]');
  assert.ok(await closeButtons.count() >= 2, '弹窗应有头部与底部两个关闭入口');
  await closeButtons.last().click();
  // 预期 5：底部关闭同样生效，且只摘弹窗——文档窗格不整块刷新（无加载占位、语言集行保持）
  await expect(f.page.locator('#bldEditWrap'), "底部关闭同样生效，且只摘弹窗——文档窗格不整块刷新（无加载占位、语言集行保持）：f.page.locator('#bldEditWrap')").toHaveCount(0);
  await expect(f.page.locator('#bldDocLangs'), "底部关闭同样生效，且只摘弹窗——文档窗格不整块刷新（无加载占位、语言集行保持）：f.page.locator('#bldDocLangs')").toBeVisible();
  const paneText = await f.page.locator('#buildView').innerText();
  assert.equal(paneText.includes('正在加载发布流程数据'), false, '关闭弹窗不得触发整块刷新占位');
  assert.equal(f.requests('POST', '/api/build/docs/save').length, 1, '关闭不产生额外保存');
});

/** 场景：未保存草稿关闭时可留在本文件或放弃——留下保留草稿，放弃后磁盘不变、重开回原文。单号 REQ-20261025-001（来源 build-boundary-completion.mjs#buildDialogOwnershipAndUnsavedGuard）。 */
test('SC-BUILD-DOC-05 未保存关闭保护', async function test_SC_BUILD_DOC_05_未保存关闭保护(t) {
  // 输入：编辑器改成未保存草稿后点关闭
  const f = await i_openDocuments(t);
  await f.page.locator('[data-pf-edit]').click();
  await f.page.locator('.bld-edit-editor').fill('不保存草稿');
  await f.page.locator('[data-edit-close]').first().click();
  // 预期 1：弹未保存保护，选择留在本文件后草稿保留
  await expect(f.page.locator('.bld-edit-pending'), "弹未保存保护，选择留在本文件后草稿保留：f.page.locator('.bld-edit-pending')").toBeVisible();
  await f.page.locator('[data-edit-stay]').click();
  await expect(f.page.locator('.bld-edit-editor'), "弹未保存保护，选择留在本文件后草稿保留：f.page.locator('.bld-edit-editor')").toHaveValue('不保存草稿');
  // 输入：再关闭并选择放弃
  await f.page.locator('[data-edit-close]').first().click();
  await f.page.locator('[data-edit-discard]').click();
  // 预期 2：编辑器收起、磁盘不变、重开回到原文，零保存请求
  await expect(f.page.locator('#bldEditWrap'), "编辑器收起、磁盘不变、重开回到原文，零保存请求：f.page.locator('#bldEditWrap')").toHaveCount(0);
  await f.page.locator('[data-pf-edit]').click();
  await expect(f.page.locator('.bld-edit-editor'), "编辑器收起、磁盘不变、重开回到原文，零保存请求：f.page.locator('.bld-edit-editor')").toHaveValue('# README\n\n原始正文\n');
  assert.equal(f.requests('POST', '/api/build/docs/save').length, 0, '放弃草稿不能发保存请求');
});

/** 场景：文档保存失败保留草稿与原文件，重试写入真实文件。单号 REQ-20261025-001（来源 build-boundary-completion.mjs#buildDialogOwnershipAndUnsavedGuard）。 */
test('SC-BUILD-DOC-06 文档保存失败重试', async function test_SC_BUILD_DOC_06_文档保存失败重试(t) {
  // 输入：save 一次 503「文档写入失败」后编辑并保存
  const f = await i_openDocuments(t);
  await f.page.locator('[data-pf-edit]').click();
  await f.page.locator('.bld-edit-editor').fill('失败后保留');
  await f.environment.http.injectFault({ method: 'POST', path: '/api/build/docs/save', status: 503, body: { error: '文档写入失败' }, once: true });
  await f.page.locator('[data-edit-save]').click();
  // 预期 1：失败文案可见、草稿保留、原文件不变
  await expect(f.page.locator('#toast'), "失败文案可见、草稿保留、原文件不变：f.page.locator('#toast')").toContainText('文档写入失败');
  await expect(f.page.locator('.bld-edit-editor'), "失败文案可见、草稿保留、原文件不变：f.page.locator('.bld-edit-editor')").toHaveValue('失败后保留');
  assert.equal(f.environment.fs.readTextFile(`${i_PROJECT_ROOT}/README.md`), '# README\n\n原始正文\n', '保存失败不能改写文档');
  // 输入：再次保存
  await f.page.locator('[data-edit-save]').click();
  // 预期 2：保存成功且真实写盘
  await expect(f.page.locator('#bldEditWrap'), "保存成功且真实写盘：f.page.locator('#bldEditWrap')").toContainText('已保存');
  assert.equal(f.environment.fs.readTextFile(`${i_PROJECT_ROOT}/README.md`), '失败后保留', '重试应写入草稿');
});

/** 场景：编辑预览渲染真实 Markdown，PlantUML 围栏降级展示源码；预览零保存、切回编辑逐字还原。单号 REQ-20261025-001（来源 md-rich-rules.mjs#L3-5、L4-1）。 单号 REQ-20260921-011（来源 req-20260921-011.test.mjs）。 单号 BUG-20260925-005（来源 bug-20260925-005.test.mjs）。 */
test('SC-BUILD-DOC-07 Markdown预览与PlantUML降级', async function test_SC_BUILD_DOC_07_Markdown预览与PlantUML降级(t) {
  // 输入：README 含 Markdown 标题、普通代码块与 PlantUML 围栏
  const source = '# 预览标题\n\n```js\nconst value = 1;\n```\n\n```plantuml\nAlice -> Bob: hello\n```\n';
  const f = await i_openDocuments(t, { seed(fs) { fs.writeFileSync(`${i_PROJECT_ROOT}/README.md`, source); } });
  await f.page.locator('[data-pf-edit]').click();
  await expect(f.page.locator('.bld-edit-editor'), "SC-BUILD-DOC-07 Markdown预览与PlantUML降级：f.page.locator('.bld-edit-editor')").toHaveValue(source);
  // 输入：切预览再切回编辑
  await f.page.locator('[data-edit-mode="preview"]').click();
  // 预期 1：预览标题正确、源码可读、PlantUML 降级提示可见
  await expect(f.page.locator('#bldEditWrap h1'), "预览标题正确、源码可读、PlantUML 降级提示可见：f.page.locator('#bldEditWrap h1')").toHaveText('预览标题');
  await expect(f.page.locator('#bldEditWrap'), "预览标题正确、源码可读、PlantUML 降级提示可见：f.page.locator('#bldEditWrap')").toContainText('Alice -> Bob: hello');
  await expect(f.page.locator('#bldEditWrap'), "预览标题正确、源码可读、PlantUML 降级提示可见：f.page.locator('#bldEditWrap')").toContainText('PlantUML');
  await f.page.locator('[data-edit-mode="edit"]').click();
  // 预期 2：切回编辑逐字还原，预览零保存
  await expect(f.page.locator('.bld-edit-editor'), "切回编辑逐字还原，预览零保存：f.page.locator('.bld-edit-editor')").toHaveValue(source);
  assert.equal(f.requests('POST', '/api/build/docs/save').length, 0, '预览不保存');
});

/** 场景：重复语言集被拒绝不写入；合法语言集持久化并展开新语言文档，重读不重复保存。单号 REQ-20261025-001（来源 build-doc-rules-migration.mjs#bug-20260922-002 L4-1）。 单号 BUG-20260922-002（来源 bug-20260922-002.test.mjs）。 单号 REQ-20260921-010（来源 req-20260921-010.test.mjs）。 */
test('SC-BUILD-DOC-08 语言集校验与持久化', async function test_SC_BUILD_DOC_08_语言集校验与持久化(t) {
  // 输入：填重复语言 cn,cn 并回车
  const f = await i_openDocuments(t);
  await f.page.locator('#bldDocLangs').fill('cn,cn');
  await f.page.locator('#bldDocLangs').press('Enter');
  // 预期 1：重复错误可见，零写请求
  await expect(f.page.locator('.bld-docs-langset-err'), "重复错误可见，零写请求：f.page.locator('.bld-docs-langset-err')").toBeVisible();
  assert.equal(f.requests('POST', '/api/build/docs/langs').length, 0, '非法语言集不发送写请求');
  // 输入：填合法语言集 cn,en,ja 并回车
  await f.page.locator('#bldDocLangs').fill('cn,en,ja');
  await f.page.locator('#bldDocLangs').press('Enter');
  // 预期 2：新语言页签展开，语言集由服务端持久化
  await expect(f.page.locator('[data-doc-lang="ja"]'), "新语言页签展开，语言集由服务端持久化：f.page.locator('[data-doc-lang=\"ja\"]')").toBeVisible();
  assert.deepEqual(JSON.parse(f.environment.fs.readTextFile(i_versionFile(i_VERSION.id))).langs, ['cn', 'en', 'ja'], '语言集应由服务端持久化');
  // 输入：刷新两次重读
  for (let i = 0; i < 2; i++) {
    await f.page.reload();
    await f.page.locator(`[data-ver-id="${i_VERSION.id}"]`).click();
    await f.page.locator('[data-step="docs"]').click();
    // 预期 3：回显持久化语言集
    await expect(f.page.locator('#bldDocLangs'), "回显持久化语言集：f.page.locator('#bldDocLangs')").toHaveValue('cn,en,ja');
  }
  // 预期 4：重读不重复保存
  assert.equal(f.requests('POST', '/api/build/docs/langs').length, 1, '重读不重复保存语言集');
});

/** 场景：校对建议按回执展示分类，接受只替换对应原文、拒绝留档，决断落库持久化且重读不复活；
 * 列表重渲染保持滚动位置（不跳回第一条）。单号 REQ-20261025-001（来源 build-doc-rules-migration.mjs#req-20260924-004 L4-1、req-20260924-006 L4-1/L4-2/L4-3/L4-4）。 单号 REQ-20260924-001（来源 req-20260924-001.test.mjs）。 单号 BUG-20260925-001（来源 bug-20260925-001.test.mjs）。 单号 BUG-20260925-002（来源 bug-20260925-002.test.mjs）。 单号 REQ-20260924-004（来源 req-20260924-004.test.mjs）。 */
test('SC-BUILD-DOC-09 校对建议接受拒绝与重读', async function test_SC_BUILD_DOC_09_校对建议接受拒绝与重读(t) {
  // 输入：README 第三行为「部署到生产坏境」；校对完成回执含 9 条建议——前 8 条为行文规范
  // 长句建议（超出列表 460px 视高制造滚动），最后一条为第 3 行错别字建议（列表底部）
  const issues = Array.from({ length: 8 }, (_, n) => `第 3 行附近长句建议${n + 1}：拆分长句，行文更紧凑`)
    .concat(['第 3 行：错别字原文「坏境」→ 建议「环境」']).join('\n');
  const f = await i_openDocuments(t, { seed(fs) { f_proofreadSeed(fs, '# README\n\n部署到生产坏境\n', issues); } });
  // 预期 1：九条建议按分类展示（末条错别字类型标注、前八条行文规范）
  await expect(f.page.locator('.bld-chk-issue'), "九条建议按分类展示（末条错别字类型标注、前八条行文规范）：f.page.locator('.bld-chk-issue')").toHaveCount(9);
  await expect(f.page.locator('[data-chk-idx="8"] .bld-chk-type'), "九条建议按分类展示（末条错别字类型标注、前八条行文规范）：f.page.locator('[data-chk-idx=\"8\"] .bld-chk-type')").toHaveText('错别字');
  await expect(f.page.locator('[data-chk-idx="0"] .bld-chk-type'), "九条建议按分类展示（末条错别字类型标注、前八条行文规范）：f.page.locator('[data-chk-idx=\"0\"] .bld-chk-type')").toHaveText('行文规范');
  // 输入：把建议列表滚到底部（末条可见）后接受末条——重渲染应保持滚动位置（锚定刚操作条目）
  const chkList = f.page.locator('.bld-chk-list');
  await chkList.evaluate(el => { el.scrollTop = el.scrollHeight; });
  const scrolledBefore = await chkList.evaluate(el => el.scrollTop);
  assert.ok(scrolledBefore > 0, '列表应可滚动（预置滚动位置）');
  await f.page.locator('[data-chk-accept="README.md|8"]').click();
  // 预期 1b：决断重渲染后滚动位置保持（不跳回第一条）
  await expect(f.page.locator('[data-chk-idx="8"]'), "决断重渲染后滚动位置保持（不跳回第一条）：f.page.locator('[data-chk-idx=\"8\"]')").toContainText('已接受');
  const scrolledAfter = await f.page.locator('.bld-chk-list').evaluate(el => el.scrollTop);
  assert.ok(scrolledAfter > 0, `决断重渲染不应丢失滚动位置，实得 ${scrolledAfter}`);
  // 预期 2：只替换建议对应原文
  assert.equal(f.environment.fs.readTextFile(`${i_PROJECT_ROOT}/README.md`), '# README\n\n部署到生产环境\n', '接受只替换建议对应原文');
  // 输入：拒绝第一条行文规范建议
  await f.page.locator('[data-chk-reject="README.md|0"]').click();
  // 预期 3：决断保存在真实校对账本
  await expect(f.page.locator('[data-chk-idx="0"]'), "决断保存在真实校对账本：f.page.locator('[data-chk-idx=\"0\"]')").toContainText('已拒绝');
  await f.page.locator('#btnLang').click();
  await expect(f.page.locator('[data-chk-idx="8"] .bld-chk-type'), "决断保存在真实校对账本：f.page.locator('[data-chk-idx=\"8\"] .bld-chk-type')").toHaveText('Typo');
  await expect(f.page.locator('[data-chk-idx="0"] .bld-chk-type'), "决断保存在真实校对账本：f.page.locator('[data-chk-idx=\"0\"] .bld-chk-type')").toHaveText('Writing style');
  await expect(f.page.locator('[data-chk-idx="0"]'), "决断保存在真实校对账本：f.page.locator('[data-chk-idx=\"0\"]')").toContainText('Rejected');
  await f.page.locator('#btnLang').click();
  const runFile = `${i_PROJECT_ROOT}/agent-team-board/runtime/docs-check/runs/chk-20261008-120000-00ab/run.json`;
  await expect.poll(() => JSON.parse(f.environment.fs.readTextFile(runFile)).decisions, { message: '决断应保存在真实账本' }).toEqual({ 'README.md|8': 'accepted', 'README.md|0': 'rejected' });
  // 输入：刷新校对状态
  await f.page.locator('[data-pf-refresh]').click();
  // 预期 4：重读不恢复待处理状态
  await expect(f.page.locator('[data-chk-idx="8"]'), "重读不恢复待处理状态：f.page.locator('[data-chk-idx=\"8\"]')").toContainText('已接受');
  await expect(f.page.locator('[data-chk-idx="0"]'), "重读不恢复待处理状态：f.page.locator('[data-chk-idx=\"0\"]')").toContainText('已拒绝');
});

/** 场景：校对原文已被人工修订时建议标记过期——正文逐字不变、决断持久化。单号 REQ-20261025-001（来源 build-doc-rules-migration.mjs#req-20260924-006 L4-3、bug-20260925-002 L4-2）。 单号 REQ-20260924-001（来源 req-20260924-001.test.mjs）。 */
test('SC-BUILD-DOC-10 过期建议不覆盖人工修订', async function test_SC_BUILD_DOC_10_过期建议不覆盖人工修订(t) {
  // 输入：README 当前第三行为「人工已修订」；回执仍建议把坏境改环境
  const source = '# README\n\n人工已修订\n';
  const f = await i_openDocuments(t, { seed(fs) { f_proofreadSeed(fs, source, '第 3 行：原文「坏境」→ 建议「环境」'); } });
  // 输入：接受过期建议
  await f.page.locator('[data-chk-accept="README.md|0"]').click();
  // 预期：建议标记过期，正文逐字不变
  await expect(f.page.locator('[data-chk-idx="0"]'), "建议标记过期，正文逐字不变：f.page.locator('[data-chk-idx=\"0\"]')").toContainText('过期');
  assert.equal(f.environment.fs.readTextFile(`${i_PROJECT_ROOT}/README.md`), source, '过期建议不能覆盖当前文件');
});

// 校对种子：README 种子正文 + 校对运行回执（files 结果表 + 指定文件的 issues 清单）
function f_proofreadSeed(fs, source, issues) {
  const runId = 'chk-20261008-120000-00ab', root = `${i_PROJECT_ROOT}/agent-team-board/runtime/docs-check/runs/${runId}`;
  fs.mkdirSync(root, { recursive: true });
  fs.writeFileSync(`${i_PROJECT_ROOT}/README.md`, source);
  fs.writeFileSync(`${root}/run.json`, JSON.stringify({ runId, verId: i_VERSION.id, phase: 'done', owner: '校对代理', createdAt: '2026-10-08T04:00:00Z', files: { 'README.md': 'fail', 'CHANGELOG.md': 'pass', 'FEATURES.md': 'pass', 'AGENTS.md': 'pass' }, issues: { 'README.md': issues }, decisions: {} }));
}

/** 场景：文档编写五步操作条（① AI 总结 / ② 二次编辑 / ③ AI 校对 / ④ AI 翻译 / ⑤ 提交）
 * 单行呈现且无「整体审查」入口；翻译与提交在默认语言未全部审核前禁用（aria-disabled + title
 * 列缺口）；逐文件通过审核落库生效，内容再变化回退待审核后重新通过审核同样生效。单号 BUG-20260926-001（来源 bug-20260926-001.test.mjs）。 单号 BUG-20260926-002（来源 bug-20260926-002.test.mjs）。 单号 REQ-20260924-006（来源 req-20260924-006.test.mjs）。 单号 REQ-20260921-012（来源 req-20260921-012.test.mjs）。 单号 REQ-20260921-008（来源 req-20260921-008.test.mjs）。 单号 BUG-20260926-004（来源 bug-20260926-004.test.mjs）。 */
test('SC-BUILD-DOC-11 五步操作条与审核门禁', async function test_SC_BUILD_DOC_11_五步操作条与审核门禁(t) {
  // 输入：已合并版本 + 五份默认语言文档，进入文档与翻译；语言集 cn,en 且英文份已翻译
  // 并预先通过审核（版本记录预置审核 hash——提交门禁「语言集内全部已审核」口径，
  // 默认语言审核动作单独驱动门禁解锁的页面等价铺设）
  const enBody = (name) => `# ${name}\n\nEnglish body\n`;
  const f = await i_openDocuments(t, {
    seed(fs) {
      for (const name of ['README', 'CHANGELOG', 'FEATURES', 'AGENTS']) fs.writeFileSync(`${i_PROJECT_ROOT}/${name}_en.md`, enBody(name));
    },
    version: { langs: ['cn', 'en'], review: { files: Object.fromEntries(['README', 'CHANGELOG', 'FEATURES', 'AGENTS'].map((name) => [`${name}_en.md`, { hash: f_sha256(enBody(name)), at: '2026-10-08T03:00:00.000Z' }])) } },
  });
  // 预期 1：五步操作条可见，五个步骤按钮齐备；「整体审查」独立按钮已移除
  const steps = f.page.locator('.bld-docs-steps');
  await expect(steps, "五步操作条可见，五个步骤按钮齐备；「整体审查」独立按钮已移除：steps").toBeVisible();
  await expect(steps, "五步操作条可见，五个步骤按钮齐备；「整体审查」独立按钮已移除：steps").toContainText('① AI 总结');
  await expect(steps, "五步操作条可见，五个步骤按钮齐备；「整体审查」独立按钮已移除：steps").toContainText('② 二次编辑');
  await expect(steps, "五步操作条可见，五个步骤按钮齐备；「整体审查」独立按钮已移除：steps").toContainText('③ AI 校对');
  await expect(steps, "五步操作条可见，五个步骤按钮齐备；「整体审查」独立按钮已移除：steps").toContainText('④ AI 翻译');
  await expect(steps, "五步操作条可见，五个步骤按钮齐备；「整体审查」独立按钮已移除：steps").toContainText('⑤ 提交');
  const paneText = await f.page.locator('#buildView').innerText();
  assert.equal(paneText.includes('整体审查'), false, '整体审查入口应已移除');
  // 预期 2：默认语言未全部审核——AI 翻译与提交均禁用（aria-disabled + title 说明缺口）
  const translateBtn = f.page.locator('[data-pf-translate]');
  await expect(translateBtn, "默认语言未全部审核——AI 翻译与提交均禁用（aria-disabled + title 说明缺口）：translateBtn").toHaveAttribute('aria-disabled', 'true');
  const commitBtn = f.page.locator('[data-pf-commit]');
  await expect(commitBtn, "默认语言未全部审核——AI 翻译与提交均禁用（aria-disabled + title 说明缺口）：commitBtn").toHaveAttribute('aria-disabled', 'true');
  // 输入：审查对话框中逐文件通过审核（README → CHANGELOG → FEATURES → AGENTS → LICENSE）
  await f.page.locator('[data-pf-review]').click();
  for (const file of ['README.md', 'CHANGELOG.md', 'FEATURES.md', 'AGENTS.md', 'LICENSE.md']) {
    await f.page.locator(`[data-review-tab="${file.replace('.md', '')}"]`).click();
    await f.page.locator(`[data-review-approve="${file}"]`).click();
    await expect(f.page.locator(`[data-review-approve="${file}"]`), "默认语言未全部审核——AI 翻译与提交均禁用（aria-disabled + title 说明缺口）：f.page.locator(`[data-review-approve=\"${file}\"]`)").toContainText('已审核');
  }
  await f.page.locator('[data-review-close], #bldReviewClose').first().click();
  // 预期 3：默认语言全部已审核后——AI 翻译解锁（英文份在位可翻）、提交解锁（语言集内全部已审核）
  await expect(translateBtn, "默认语言全部已审核后——AI 翻译解锁（英文份在位可翻）、提交解锁（语言集内全部已审核）：translateBtn").not.toHaveAttribute('aria-disabled', 'true', { timeout: 15_000 });
  await expect(commitBtn, "默认语言全部已审核后——AI 翻译解锁（英文份在位可翻）、提交解锁（语言集内全部已审核）：commitBtn").not.toHaveAttribute('aria-disabled', 'true', { timeout: 15_000 });
  // 输入：二次编辑改写 README 并保存（基准变化 → scopeStale 回退待审核）
  await f.page.locator('[data-pf-edit]').click();
  await f.page.locator('.bld-edit-editor').fill('# README\n\n修订后的正文\n');
  await f.page.locator('[data-edit-save]').click();
  await expect(f.page.locator('#bldEditWrap'), "默认语言全部已审核后——AI 翻译解锁（英文份在位可翻）、提交解锁（语言集内全部已审核）：f.page.locator('#bldEditWrap')").toContainText('已保存');
  await f.page.locator('#bldEditWrap [data-edit-close]').first().click();
  // 预期 4：内容变化后提交重新禁用（审核失效需重新核对，scopeStale 期间审核动作本身仍生效）
  await expect(f.page.locator('[data-pf-commit]'), "内容变化后提交重新禁用（审核失效需重新核对，scopeStale 期间审核动作本身仍生效）：f.page.locator('[data-pf-commit]')").toHaveAttribute('aria-disabled', 'true', { timeout: 15_000 });
  // 输入：重新打开审查并通过审核 README（范围变化后通过审核生效——死锁修复）
  await f.page.locator('[data-pf-review]').click();
  await f.page.locator('[data-review-tab="README"]').click();
  await f.page.locator('[data-review-approve="README.md"]').click();
  // 预期 5：范围变化后通过审核真实生效（按钮进入已审核态）
  await expect(f.page.locator('[data-review-approve="README.md"]'), "范围变化后通过审核真实生效（按钮进入已审核态）：f.page.locator('[data-review-approve=\"README.md\"]')").toContainText('已审核', { timeout: 15_000 });
});

/**
 * 场景：用户在发布文档页切换界面语言并打开二次编辑。
 * 输入：【文件】已合并版本和默认语言文档；【界面】中文切英文，再切回中文。
 * 预期：五步操作及二次编辑文案正确翻译，切回后恢复中文。
 * 单号：BUG-20260925-003、REQ-20261031-004。
 */
test('发布文档五步操作和编辑窗口中英文切换', async function test_发布文档五步操作和编辑窗口中英文切换(t) {
  // 输入：【文件】已合并版本和默认语言文档；【界面】中文切英文，再切回中文。
  const f = await i_openDocuments(t);
  await f.page.locator('#btnLang').click();
  const steps = f.page.locator('.bld-docs-steps');
  for (const text of ['① AI summary', '② Second edit', '③ AI proofread', '④ AI translation', '⑤ Commit']) {
    await expect(steps, "发布文档五步操作和编辑窗口中英文切换：steps").toContainText(text);
  }
  await f.page.locator('[data-pf-edit]').click();
  await expect(f.page.locator('#bldEditWrap'), "发布文档五步操作和编辑窗口中英文切换：f.page.locator('#bldEditWrap')").toContainText('Second edit');
  await f.page.locator('#bldEditWrap [data-edit-close]').first().click();
  await f.page.locator('#btnLang').click();
  await expect(steps, "发布文档五步操作和编辑窗口中英文切换：steps").toContainText('① AI 总结');
  await expect(steps, "发布文档五步操作和编辑窗口中英文切换：steps").toContainText('② 二次编辑');
});

/**
 * 场景：自定义文档保留连字符和数字、拒绝语言展开冲突与数量超限。
 * 输入：【文件】版本预置20个自定义KEY；【界面】新增X；重新进入普通版本新增My-Doc_2.md，再添加其英文展开名。
 * 预期：超限零写；合法名归一为MY-DOC_2并持久化，展开冲突拒绝；刷新后默认/英文文件一致。
 * 单号：REQ-20261031-004；来源build-doc-rules-migration.mjs#req-20260922-003 L4-4、bug-20260922-002 L4-1。
 */
test('SC-BUILD-DOC-12 自定义文档边界与展开冲突', async function test_SC_BUILD_DOC_12_自定义文档边界与展开冲突(t) {
  // 输入：【文件】版本预置20个自定义KEY；【界面】新增X；重新进入普通版本新增My-Doc_2.md，再添加其英文展开名。
  const full = await i_openDocuments(t, { version: { customDocs: Array.from({ length: 20 }, (_, n) => `D${n}`) } });
  await full.page.locator('[data-doc-add-open]').click();
  await full.page.locator('#bldDocAdd').fill('X');
  await full.page.locator('[data-doc-add-confirm]').click();
  await expect(full.page.locator('.bld-docs-addrow-err'), "SC-BUILD-DOC-12 自定义文档边界与展开冲突：full.page.locator('.bld-docs-addrow-err')").toContainText('上限');
  assert.equal(full.requests('POST', '/api/build/docs/custom').length, 0, '超限不能保存自定义文档');

  const f = await i_openDocuments(t);
  await f.page.locator('[data-doc-add-open]').click();
  await f.page.locator('#bldDocAdd').fill('My-Doc_2.md');
  await f.page.locator('[data-doc-add-confirm]').click();
  await expect(f.page.locator('[data-doc-rm="MY-DOC_2.md"]'), "SC-BUILD-DOC-12 自定义文档边界与展开冲突：f.page.locator('[data-doc-rm=\"MY-DOC_2.md\"]')").toBeVisible();
  await f.page.locator('[data-doc-add-open]').click();
  await f.page.locator('#bldDocAdd').fill('MY-DOC_2_EN');
  await f.page.locator('[data-doc-add-confirm]').click();
  await expect(f.page.locator('.bld-docs-addrow-err'), "SC-BUILD-DOC-12 自定义文档边界与展开冲突：f.page.locator('.bld-docs-addrow-err')").toContainText('重复');
  assert.deepEqual(JSON.parse(f.environment.fs.readTextFile(i_versionFile(i_VERSION.id))).customDocs, ['MY-DOC_2'], '展开冲突不能污染KEY列表');
  assert.equal(f.requests('POST', '/api/build/docs/custom').length, 1, '合法添加只保存一次');
});

/**
 * 场景：校对回执的多行拆分、行号和分类通过正式建议卡片呈现。
 * 输入：【文件】docs-check运行账本含空行、CRLF、中文/序号/L行号及链接、待确认、错字、语法、规范建议；【界面】打开文档步骤并刷新。
 * 预期：去空行保序且内容不丢，行号落到修改入口，分类准确；无替换和同文替换没有接受按钮；浏览与刷新零写。
 * 单号：REQ-20261031-004；来源build-doc-rules-migration.mjs#req-20260924-004 L4-1/L4-2、req-20260924-006 L4-1/L4-2。
 */
test('SC-BUILD-DOC-13 校对文本解析行号分类矩阵', async function test_SC_BUILD_DOC_13_校对文本解析行号分类矩阵(t) {
  // 输入：【文件】docs-check运行账本含空行、CRLF、中文/序号/L行号及链接、待确认、错字、语法、规范建议；【界面】打开文档步骤并刷新。
  const rows = [
    ['第 12 行：原文「坏境」→ 建议「环境」（错别字）', 12, '错别字'],
    ['第3行：「的的生成」→ 建议「的生成」（错别字）', 3, '错别字'],
    ['1. 第 3 行：链接 https://x.y/z 网络不可达，标为「待确认」', 3, '待确认'],
    ['7、外链需要登录才能验证，无法确认', 7, '待确认'],
    ['12: 链接 https://example.com/a 404 确定失效', 12, '链接'],
    ['L9: 文档内死链：./CHANGELOG_en.md 不存在', 9, '链接'],
    ['第 11 行：句尾缺标点，长句语法主语残缺', 11, '语法'],
    ['（无行号）：长句建议拆分，行文更紧凑', null, '行文规范'],
    ['第 7 行：原文「相同」→ 建议「相同」', 7, '行文规范'],
  ];
  const issues = `\n ${rows.map(r => r[0]).join('\r\n\n  ')} \n`;
  const f = await i_openDocuments(t, { seed(fs) { f_proofreadSeed(fs, '坏境\n的的生成\n相同\n', issues); } });
  for (let read = 0; read < 2; read++) {
    await expect(f.page.locator('.bld-chk-issue'), "SC-BUILD-DOC-13 校对文本解析行号分类矩阵：f.page.locator('.bld-chk-issue')").toHaveCount(rows.length);
    for (const [index, [text, line, type]] of rows.entries()) {
      const card = f.page.locator(`[data-chk-idx="${index}"]`);
      await expect(card, "SC-BUILD-DOC-13 校对文本解析行号分类矩阵：card").toContainText(text);
      await expect(card.locator('.bld-chk-type'), "SC-BUILD-DOC-13 校对文本解析行号分类矩阵：card.locator('.bld-chk-type')").toHaveText(type);
      if (line) await expect(card.locator('[data-chk-edit]'), "SC-BUILD-DOC-13 校对文本解析行号分类矩阵：card.locator('[data-chk-edit]')").toHaveAttribute('data-chk-line', String(line));
      else await expect(card.locator('[data-chk-edit]'), "SC-BUILD-DOC-13 校对文本解析行号分类矩阵：card.locator('[data-chk-edit]')").not.toHaveAttribute('data-chk-line');
      await expect(card.locator('[data-chk-accept]'), "SC-BUILD-DOC-13 校对文本解析行号分类矩阵：card.locator('[data-chk-accept]')").toHaveCount(index < 2 ? 1 : 0);
    }
    await f.page.locator('[data-pf-refresh]').click();
  }
  assert.equal(f.requests('POST', /./).length, 0, '解析展示和刷新不能改写校对结果或文档');
});

/**
 * 场景：校对接受定位到指定行/全文首处，删除建议可应用；未命中和已应用有明确结果。
 * 输入：【文件】逐项播种校对回执和README当前正文；【界面】接受建议，刷新两次。
 * 预期：只改命中位置，删除允许空目标；未命中过期不覆盖，已经应用不重复改；决断持久化且刷新零重复写。
 * 单号：REQ-20261031-004；来源build-doc-rules-migration.mjs#req-20260924-006 L4-3/L4-4、bug-20260925-002 L4-1/L4-2。
 */
test('SC-BUILD-DOC-14 校对定位删除过期与已应用矩阵', async function test_SC_BUILD_DOC_14_校对定位删除过期与已应用矩阵(t) {
  // 输入：【文件】逐项播种校对回执和README当前正文；【界面】接受建议，刷新两次。
  const cases = [
    ['首行\n坏境坏境\n尾行坏境', '第 2 行：原文「坏境」→ 建议「环境」', '首行\n环境坏境\n尾行坏境', '已接受'],
    ['登陆\n登陆', '（无行号）：「登陆」→ 建议「登录」', '登录\n登陆', '已接受'],
    ['首行\n了了\n尾行', '第 2 行：原文「了了」→ 建议「」', '首行\n\n尾行', '已接受'],
    ['首行\n人工修订\n尾行', '第 2 行：原文「坏境」→ 建议「环境」', '首行\n人工修订\n尾行', '过期'],
    ['首行\n人工修订\n尾行', '第 999 行：原文「坏境」→ 建议「环境」', '首行\n人工修订\n尾行', '过期'],
    ['首行\n环境\n尾行', '第 2 行：原文「坏境」→ 建议「环境」', '首行\n环境\n尾行', '已接受'],
  ];
  for (const [source, issue, result, label] of cases) {
    const f = await i_openDocuments(t, { seed(fs) { f_proofreadSeed(fs, source, issue); } });
    await expect(f.page.locator('.bld-docs-chk-count'), "SC-BUILD-DOC-14 校对定位删除过期与已应用矩阵：f.page.locator('.bld-docs-chk-count')").toHaveText('待处理 1 项');
    await f.page.locator('[data-chk-accept="README.md|0"]').click();
    await expect(f.page.locator('[data-chk-idx="0"]'), "SC-BUILD-DOC-14 校对定位删除过期与已应用矩阵：f.page.locator('[data-chk-idx=\"0\"]')").toContainText(label);
    assert.equal(f.environment.fs.readTextFile(`${i_PROJECT_ROOT}/README.md`), result, '接受建议仅修改匹配的文本');
    const writes = f.requests('POST', /./).length;
    for (let read = 0; read < 2; read++) {
      await f.page.locator('[data-pf-refresh]').click();
      await expect(f.page.locator('.bld-docs-chk-count'), "SC-BUILD-DOC-14 校对定位删除过期与已应用矩阵：f.page.locator('.bld-docs-chk-count')").toHaveText('待处理 0 项');
      await expect(f.page.locator('[data-chk-idx="0"]'), "SC-BUILD-DOC-14 校对定位删除过期与已应用矩阵：f.page.locator('[data-chk-idx=\"0\"]')").toContainText(label);
      assert.equal(f.environment.fs.readTextFile(`${i_PROJECT_ROOT}/README.md`), result, '重读不重复替换正文');
    }
    assert.equal(f.requests('POST', /./).length, writes, '重读决断不能再次保存');
  }
});

/**
 * 场景：缺失自定义文档有默认/翻译待办状态；运行中的翻译展示进度并禁用再次启动。
 * 输入：【文件】cn/en语言、MIGRATION自定义文档未创建；另一世界含docs-translate运行账本（4份目标、1份完成）。【界面】查看两语言文档行和翻译按钮。
 * 预期：默认语言待总结、英文待翻译，读取不改版本；翻译中1/4且不可再启动，提交仍受审核资格约束。
 * 单号：REQ-20261031-004；来源build-boundary-completion.mjs#buildVersionAndReviewModels、documentButtonsUseActionRules。
 */
test('SC-BUILD-DOC-15 缺失自定义文档与翻译进度', async function test_SC_BUILD_DOC_15_缺失自定义文档与翻译进度(t) {
  // 输入：【文件】cn/en语言、MIGRATION自定义文档未创建；另一世界含docs-translate运行账本（4份目标、1份完成）。【界面】查看两语言文档行和翻译按钮。
  const f = await i_openDocuments(t, { version: { customDocs: ['MIGRATION'], langs: ['cn', 'en'] } });
  const before = f.environment.fs.readTextFile(i_versionFile(i_VERSION.id));
  await expect(f.page.locator('#bldDocPanel_cn'), "SC-BUILD-DOC-15 缺失自定义文档与翻译进度：f.page.locator('#bldDocPanel_cn')").toContainText('MIGRATION.md');
  await expect(f.page.locator('#bldDocPanel_cn .bld-doc-row').filter({ hasText: 'MIGRATION.md' }), "SC-BUILD-DOC-15 缺失自定义文档与翻译进度：f.page.locator('#bldDocPanel_cn .bld-doc-row').filter({ hasText: 'MIGRATION.md' })").toContainText('未总结');
  await f.page.locator('[data-doc-lang="en"]').click();
  await expect(f.page.locator('#bldDocPanel_en .bld-doc-row').filter({ hasText: 'MIGRATION_en.md' }), "SC-BUILD-DOC-15 缺失自定义文档与翻译进度：f.page.locator('#bldDocPanel_en .bld-doc-row').filter({ hasText: 'MIGRATION_en.md' })").toContainText('未翻译');
  assert.equal(f.environment.fs.readTextFile(i_versionFile(i_VERSION.id)), before, '缺失文档展示不能改写版本计划');

  const active = await i_openDocuments(t, { seed(fs) {
    const runId = 'tr-20261102-150000-00ab';
    fs.writeFileSync(`${i_PROJECT_ROOT}/agent-team-board/runtime/docs-translate/runs/${runId}/run.json`, JSON.stringify({ runId, verId: i_VERSION.id, phase: 'running', owner: '翻译代理', createdAt: '2026-11-02T07:00:00Z', files: { 'README_en.md': 'translated', 'CHANGELOG_en.md': 'translating', 'FEATURES_en.md': 'pending', 'AGENTS_en.md': 'pending' } }));
  } });
  await expect(active.page.locator('[data-pf-translate]'), "SC-BUILD-DOC-15 缺失自定义文档与翻译进度：active.page.locator('[data-pf-translate]')").toContainText('翻译中 1/4');
  await expect(active.page.locator('[data-pf-translate]'), "SC-BUILD-DOC-15 缺失自定义文档与翻译进度：active.page.locator('[data-pf-translate]')").toBeDisabled();
  await expect(active.page.locator('[data-pf-commit]'), "SC-BUILD-DOC-15 缺失自定义文档与翻译进度：active.page.locator('[data-pf-commit]')").toHaveAttribute('aria-disabled', 'true');
  assert.equal(active.requests('POST', /./).length, 0, '查看翻译进度不能启动新任务或提交');
});

/**
 * 场景：校对决断按运行隔离，已保存决断重读保留，新一轮不继承旧轮接受状态。
 * 输入：【文件】旧done校对含已接受决断；【界面】进入后发布外部新轮done回执并刷新；另检查running/failed/无校对账本。
 * 预期：旧轮待处理0且已接受；新轮同索引恢复待处理1；非done轮不显示待处理门禁，浏览零写。
 * 单号：REQ-20261031-004；来源build-doc-rules-migration.mjs#req-20260924-006 L4-4、bug-20260925-002 L4-1。
 */
test('SC-BUILD-DOC-16 校对决断运行隔离与非终态', async function test_SC_BUILD_DOC_16_校对决断运行隔离与非终态(t) {
  // 输入：【文件】旧done校对含已接受决断；【界面】进入后发布外部新轮done回执并刷新；另检查running/failed/无校对账本。
  const runPath = `${i_PROJECT_ROOT}/agent-team-board/runtime/docs-check/runs/chk-20261008-120000-00ab/run.json`;
  const f = await i_openDocuments(t, { seed(fs) {
    f_proofreadSeed(fs, '坏境', '第 1 行：原文「坏境」→ 建议「环境」');
    const run = JSON.parse(fs.readTextFile(runPath));
    run.decisions = { 'README.md|0': 'accepted' };
    fs.writeFileSync(runPath, JSON.stringify(run));
  } });
  await expect(f.page.locator('[data-chk-idx="0"]'), "SC-BUILD-DOC-16 校对决断运行隔离与非终态：f.page.locator('[data-chk-idx=\"0\"]')").toContainText('已接受');
  await expect(f.page.locator('.bld-docs-chk-count'), "SC-BUILD-DOC-16 校对决断运行隔离与非终态：f.page.locator('.bld-docs-chk-count')").toHaveText('待处理 0 项');
  const next = JSON.parse(f.environment.fs.readTextFile(runPath));
  next.runId = 'chk-20261102-150000-00ab'; next.createdAt = '2026-11-02T07:00:00Z'; next.decisions = {};
  f.environment.fs.writeTextFile(`${i_PROJECT_ROOT}/agent-team-board/runtime/docs-check/runs/${next.runId}/run.json`, JSON.stringify(next));
  await f.page.locator('[data-pf-refresh]').click();
  await expect(f.page.locator('.bld-docs-chk-count'), "SC-BUILD-DOC-16 校对决断运行隔离与非终态：f.page.locator('.bld-docs-chk-count')").toHaveText('待处理 1 项');
  await expect(f.page.locator('[data-chk-accept="README.md|0"]'), "SC-BUILD-DOC-16 校对决断运行隔离与非终态：f.page.locator('[data-chk-accept=\"README.md|0\"]')").toBeEnabled();
  assert.equal(f.requests('POST', /./).length, 0, '外部新轮读取不能提交旧决断');
  for (const phase of ['running', 'failed', null]) {
    const other = await i_openDocuments(t, { seed(fs) {
      if (!phase) return;
      f_proofreadSeed(fs, '坏境', '第 1 行：原文「坏境」→ 建议「环境」');
      const run = JSON.parse(fs.readTextFile(runPath)); run.phase = phase;
      fs.writeFileSync(runPath, JSON.stringify(run));
    } });
    await expect(other.page.locator('.bld-docs-chk-count'), "SC-BUILD-DOC-16 校对决断运行隔离与非终态：other.page.locator('.bld-docs-chk-count')").toHaveCount(0);
    assert.equal(other.requests('POST', /./).length, 0, '非终态和空校对浏览不能写账本');
  }
});

/**
 * 场景：文档保存尚未回包时关闭操作被忽略，完成后轻量关闭。
 * 输入：【文件】README原文；【界面】编辑后保存，挂起真实保存响应，真实点击关闭按钮中心，再释放并关闭。
 * 预期：保存中弹窗和草稿保留；完成后关闭只移除弹窗，文件内容正确，恰一次保存且无整块加载占位。
 * 单号：REQ-20261031-004；来源build-boundary-completion.mjs#buildDialogOwnershipAndUnsavedGuard。
 */
test('SC-BUILD-DOC-17 保存中关闭保护与轻量移除', async function test_SC_BUILD_DOC_17_保存中关闭保护与轻量移除(t) {
  // 输入：【文件】README原文；【界面】编辑后保存，挂起真实保存响应，真实点击关闭按钮中心，再释放并关闭。
  const f = await i_openDocuments(t), gate = Promise.withResolvers();
  await f.page.locator('[data-pf-edit]').click();
  await f.page.locator('.bld-edit-editor').fill('保存中的正文');
  await f.environment.http.injectFault({ method: 'POST', path: '/api/build/docs/save', phase: 'response', wait: gate.promise, once: true });
  try {
    await f.page.locator('[data-edit-save]').click();
    await expect.poll(() => f.requests('POST', '/api/build/docs/save').length, { message: "SC-BUILD-DOC-17 保存中关闭保护与轻量移除：() => f.requests('POST', '/api/build/docs/save').length" }).toBe(1);
    const close = f.page.locator('[data-edit-close]').first();
    const box = await close.boundingBox();
    await f.page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    await expect(f.page.locator('#bldEditWrap'), "SC-BUILD-DOC-17 保存中关闭保护与轻量移除：f.page.locator('#bldEditWrap')").toBeVisible();
    await expect(f.page.locator('.bld-edit-editor'), "SC-BUILD-DOC-17 保存中关闭保护与轻量移除：f.page.locator('.bld-edit-editor')").toHaveValue('保存中的正文');
  } finally { gate.resolve(); }
  await expect(f.page.locator('#bldEditWrap'), "SC-BUILD-DOC-17 保存中关闭保护与轻量移除：f.page.locator('#bldEditWrap')").toContainText('已保存');
  await f.page.locator('[data-edit-close]').first().click();
  await expect(f.page.locator('#bldEditWrap'), "SC-BUILD-DOC-17 保存中关闭保护与轻量移除：f.page.locator('#bldEditWrap')").toHaveCount(0);
  await expect(f.page.locator('#bldDocLangs'), "SC-BUILD-DOC-17 保存中关闭保护与轻量移除：f.page.locator('#bldDocLangs')").toBeVisible();
  assert.equal(f.environment.fs.readTextFile(`${i_PROJECT_ROOT}/README.md`), '保存中的正文', '保存应写入真实文档');
  assert.equal(f.requests('POST', '/api/build/docs/save').length, 1, '关闭不能重复保存');
  await expect(f.page.locator('#buildView'), "SC-BUILD-DOC-17 保存中关闭保护与轻量移除：f.page.locator('#buildView')").not.toContainText('正在加载发布流程数据');
});

/** 场景：中文界面文件名标识不被误译——文档列表行与审查对话框文件名均为字面 .md 名，
 * 中英往返重翻后仍不变形（反向词典「README→说明」不得命中文件名标识）。 单号 BUG-20260921-004（来源 bug-20260921-004.test.mjs）。 */
test('SC-BUILD-DOC-18 文件名标识不被误译', async function test_SC_BUILD_DOC_18_文件名标识不被误译(t) {
  // 输入：中文界面进入文档与翻译（页面初始渲染即触发整页翻译管线）
  const f = await i_openDocuments(t);
  // 预期 1：默认语言页签文件列表行为字面文件名，无「说明」误译，无旧类型下拉
  const zhNames = await f.page.locator('.bld-doc-fname').allTextContents();
  for (const name of ['README.md', 'CHANGELOG.md', 'FEATURES.md', 'AGENTS.md', 'LICENSE.md']) {
    assert.ok(zhNames.includes(name), `文件列表应有字面 ${name}（实际：${zhNames.join('、')}）`);
  }
  assert.ok(zhNames.every((n) => !n.includes('说明')), `文件名不得被误译成「说明」（实际：${zhNames.join('、')}）`);
  assert.equal(await f.page.locator('select.bld-doc-key').count(), 0, '旧类型下拉应随编辑区移除');
  // 输入：切英文再切回中文（触发整页重翻往返）并打开审查对话框
  await f.page.locator('#btnLang').click();
  await f.page.locator('#btnLang').click();
  await f.page.locator('[data-pf-review]').click();
  // 预期 2：审查对话框文件名为字面 .md 名，往返重翻后不变形
  const reviewNames = await f.page.locator('#bldReviewWrap .bld-doc-fname').allTextContents();
  assert.ok(reviewNames.some((n) => n.startsWith('README.md')), `审查对话框应有字面 README.md（实际：${reviewNames.join('、')}）`);
  assert.ok(reviewNames.every((n) => !n.includes('说明')), `审查对话框文件名不得被误译（实际：${reviewNames.join('、')}）`);
});

/** 场景：语言集输入与刷新/审查/五步按钮同一条水平行（一行操作条），无旧标题与教学式文案，
 * 可见辅助说明收纳进输入框 title；应用挂起时输入禁用并显示「保存中…」。 单号 BUG-20260921-012（来源 bug-20260921-012.test.mjs）。 单号 BUG-20260921-017（来源 bug-20260921-017.test.mjs）。 */
test('SC-BUILD-DOC-19 语言集单行操作条布局', async function test_SC_BUILD_DOC_19_语言集单行操作条布局(t) {
  // 输入：进入文档与翻译
  const f = await i_openDocuments(t);
  // 预期 1：语言集、辅助动作、五步条同属一行操作条容器（.bld-docs-sub 单容器收纳，
  // 窄幅 flex-wrap 允许换行）；语言集与辅助动作同排（boundingBox 同一水平行）
  const sub = f.page.locator('.bld-docs-sub');
  await expect(sub, "语言集、辅助动作、五步条同属一行操作条容器（.bld-docs-sub 单容器收纳，：sub").toBeVisible();
  for (const sel of ['.bld-docs-langset', '.bld-docs-actions', '.bld-docs-steps']) {
    await expect(sub.locator(sel), "语言集、辅助动作、五步条同属一行操作条容器（.bld-docs-sub 单容器收纳，：sub.locator(sel)").toBeAttached();
  }
  const langY = (await sub.locator('.bld-docs-langset').boundingBox()).y;
  const actY = (await sub.locator('.bld-docs-actions').boundingBox()).y;
  assert.ok(Math.abs(langY - actY) < 5, `语言集与辅助动作应在同一水平行（y：${langY}、${actY}）`);
  // 预期 2：无「文档编写 · 三阶段」标题与教学式副标题、无独立 hint 节点；辅助说明在 title
  const paneText = await f.page.locator('.bld-docs-pane').innerText();
  assert.ok(!paneText.includes('文档编写 · 三阶段') && !paneText.includes('先总结审查默认语言四文档'), '不应残留旧标题与教学式文案');
  assert.equal(await f.page.locator('.bld-docs-langset-hint').count(), 0, '独立 hint 节点应删除');
  await expect(f.page.locator('#bldDocLangs'), "无「文档编写 · 三阶段」标题与教学式副标题、无独立 hint 节点；辅助说明在 title：f.page.locator('#bldDocLangs')").toHaveAttribute('title', /第一个语言为默认语言/);
  await expect(f.page.locator('#bldDocLangs'), "无「文档编写 · 三阶段」标题与教学式副标题、无独立 hint 节点；辅助说明在 title：f.page.locator('#bldDocLangs')").toHaveAttribute('title', /回车或失焦应用/);
  // 输入：挂起语言集应用请求后回车应用
  const gate = Promise.withResolvers();
  await f.environment.http.injectFault({ method: 'POST', path: '/api/build/docs/langs', phase: 'response', wait: gate.promise, once: true });
  try {
    await f.page.locator('#bldDocLangs').fill('cn,en,ja');
    await f.page.locator('#bldDocLangs').press('Enter');
    // 预期 3：应用在途输入禁用并显示「保存中…」
    await expect(f.page.locator('#bldDocLangs'), "应用在途输入禁用并显示「保存中…」：f.page.locator('#bldDocLangs')").toBeDisabled();
    await expect(f.page.locator('.bld-docs-langset'), "应用在途输入禁用并显示「保存中…」：f.page.locator('.bld-docs-langset')").toContainText('保存中…');
  } finally { gate.resolve(); }
  // 预期 4：放行后恢复可用且语言集持久化
  await expect(f.page.locator('#bldDocLangs'), "放行后恢复可用且语言集持久化：f.page.locator('#bldDocLangs')").toBeEnabled();
  await expect(f.page.locator('[data-doc-lang="ja"]'), "放行后恢复可用且语言集持久化：f.page.locator('[data-doc-lang=\"ja\"]')").toBeVisible();
});
