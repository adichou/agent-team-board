// REQ-20261220-009 红灯用例：补充声明接入检视「配置变更」检查项。声明为「配置变更」的文件
// （默认规则未归类的其它代码）在检视报告归入配置变更（汇总 / 逐笔 / 落盘小节）；设置分区改
// 分类后，随后生成的检视报告按新声明分类。真实页面黑盒：内存 Git 关联提交 + 真实「代码检视」
// 生成管线；声明以装配期初始条件预置或经设置分区改写。检视今天不读声明，登记用例红灯是预期。
import assert from 'node:assert/strict';
import path from 'node:path';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import fs from 'litenvi-node/lite-fs.mjs';
import { i_BOARD_ROOT, i_boardData, i_item, i_itemDirectory, i_openReqBoard, i_PROJECT_ROOT } from '../../lib/lite-board.mjs';
import { i_lane, i_openItem } from '../../lib/req-selectors.mjs';

const f_DECLARES_FILE = `${i_BOARD_ROOT}/runtime/builds/release-diff-declares.json`;
const f_TARGET = 'tools/gen.mjs';

// 私有：在内存仓库写入文件并提交（主题含单号才进关联提交），返回短编号。
function f_commit(f, subject, files) {
  const entries = Object.entries(files);
  for (const [file, contents] of entries) {
    const target = `${i_PROJECT_ROOT}/${file}`;
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, contents);
  }
  const git = f.environment.git;
  assert.equal(git.i_run(['add', '--', ...entries.map(([file]) => file)]).status, 0, '暂存应成功');
  assert.equal(git.i_run(['commit', '-m', subject]).status, 0, '提交应成功');
  return git.i_run(['rev-parse', 'HEAD']).stdout.trim().slice(0, 7);
}

// 私有：读落盘 dev-changes.md。
function f_report(f, item) {
  return f.environment.fs.readTextFile(`${i_itemDirectory(item)}/dev-changes.md`);
}

// 私有：解析报告内的界面数据围栏（dev-changes-json）。
function f_payload(f, item) {
  return JSON.parse(/```dev-changes-json\s*\n([\s\S]*?)```/.exec(f_report(f, item))[1]);
}

// 私有：截取落盘报告「配置变更」小节（到下一个二级标题为止）。
function f_configSection(f, item) {
  const matched = /## 配置变更\n([\s\S]*?)\n## /.exec(f_report(f, item));
  return matched ? matched[1] : '';
}

// 私有：点基本信息「代码检视」，等生成结束且摘要区出现报告行。
async function f_generate(f) {
  const button = f.page.locator('#drawer [data-report-gen]');
  await button.click();
  await expect(button, '生成结束后基本信息按钮应恢复可用').toBeEnabled({ timeout: 30_000 });
  await expect(f.page.locator('#reportSummary [data-summary-changes] .report-row').first(), '生成后摘要区应显示报告行').toBeVisible({ timeout: 15_000 });
}

// 私有：打开条目并生成检视报告（确认待测试档位 → 点开条目 → 生成）。
async function f_review(f, item) {
  await i_lane(f, 'developing');
  await i_openItem(f, item.id);
  await f_generate(f);
}

// 私有：预置条目（开发中）与项目基线，dev 一笔含单号提交新增 tools/gen.mjs。
function f_declareSeed(category) {
  return (fs2) => {
    fs2.writeFileSync(`${i_PROJECT_ROOT}/package.json`, '{"name":"review-declare-demo","version":"1.0.0"}');
    fs2.mkdirSync(`${i_BOARD_ROOT}/runtime/builds`, { recursive: true });
    fs2.writeFileSync(f_DECLARES_FILE, JSON.stringify({ updatedAt: '2026-12-20T00:00:00.000Z', files: { [f_TARGET]: { category, addedAt: '2026-12-20T00:00:00.000Z' } } }));
  };
}

/** 场景：声明为「配置变更」的其它代码文件，在检视报告按声明归入配置变更（汇总 / 逐笔 / 落盘小节）。
 * 输入：【数据】条目开发中，预置 tools/gen.mjs 声明为 config，一笔含单号提交新增该文件；
 * 【界面】点基本信息「代码检视」生成报告，读界面数据载荷与落盘报告。
 * 预期：声明为 config 的文件在汇总、逐笔与落盘三处都归入配置变更（下列各项逐条成立）。
 * 预期 1：汇总配置清单（payload.config）包含 tools/gen.mjs。
 * 预期 2：逐笔清单该笔提交（timeline[].config）包含 tools/gen.mjs。
 * 预期 3：落盘报告「## 配置变更」小节列出 tools/gen.mjs。
 * 单号：REQ-20261220-009（SPEC-03）
 */
test('SC-07 声明配置文件进检视配置变更', async function testDeclaredConfigFileInReview(t) {
  const a = i_item(1, { status: 'in-progress', agentCompletedAt: '2026-12-01T00:00:00.000Z' });
  const f = await i_openReqBoard(t, i_boardData({ items: [a], seed: f_declareSeed('config') }));
  const short = f_commit(f, `feat: 新增生成脚本 ${a.id}`, { [f_TARGET]: 'export const gen = 1;\n' });
  await f_review(f, a);
  // 预期 0（输入事实）：目标文件确实进了本单关联提交。
  assert.equal(f.environment.git.i_isCommitted(f_TARGET), true, `输入事实：${f_TARGET} 应已在提交树中`);
  // 预期 1：汇总配置清单按声明包含该文件
  const payload = f_payload(f, a);
  assert.ok(payload.config.some((c) => c.path === f_TARGET), `汇总配置清单应按声明包含 ${f_TARGET}，实得：${JSON.stringify(payload.config.map((c) => c.path))}`);
  // 预期 2：逐笔清单该笔提交按声明包含该文件
  const entry = payload.timeline.find((e) => e.short === short);
  assert.ok(entry, `逐笔清单应包含本单提交 ${short}`);
  assert.ok(entry.config.some((c) => c.path === f_TARGET), `逐笔配置清单应按声明包含 ${f_TARGET}，实得：${JSON.stringify(entry.config.map((c) => c.path))}`);
  // 预期 3：落盘报告配置变更小节列出该文件
  assert.ok(f_configSection(f, a).includes(f_TARGET), `落盘报告配置变更小节应包含 ${f_TARGET}，实得：${f_configSection(f, a)}`);
});

/** 场景：设置分区把声明从「产品文档变更」改回「配置变更」后，随后生成的检视报告按新声明分类。
 * 输入：【数据】条目开发中，预置 tools/gen.mjs 声明为 docs，一笔含单号提交新增该文件；
 * 【界面】设置 → 任务流程分区手填同一路径改分类为配置变更并保存，回到需求视图生成检视报告。
 * 预期：改分类即生效——存储更新且检视报告按新分类归入配置变更（下列各项逐条成立）。
 * 预期 1：声明存储中该路径分类更新为 config（独立事实）。
 * 预期 2：检视报告汇总配置清单包含该文件（改分类即生效，SPEC-04）。
 * 单号：REQ-20261220-009（SPEC-03 / SPEC-04）
 */
test('SC-08 设置改分类后检视按新分类', async function testRecategorizeReflectedInReview(t) {
  const a = i_item(1, { status: 'in-progress', agentCompletedAt: '2026-12-01T00:00:00.000Z' });
  const f = await i_openReqBoard(t, i_boardData({ items: [a], seed: f_declareSeed('docs') }));
  f_commit(f, `feat: 新增生成脚本 ${a.id}`, { [f_TARGET]: 'export const gen = 1;\n' });
  // 输入：设置分区改分类（重新声明即改分类）
  await f.page.getByRole('button', { name: '设置', exact: true }).click();
  await expect(f.page.locator('#settingsView'), '应进入设置视图').toBeVisible();
  // 分区壳随任务流程面板同步渲染（见设置分区用例同口径注释）：面板就绪信号后直接清点，
  // 分区未实现时立即得到 ERR_ASSERTION，不做长时间等待。
  const section = f.page.locator('#settings-flow section[aria-label="清单对比补充文件"]');
  await expect(f.page.locator('#settings-flow section.test-runner-settings'), '任务流程面板应渲染就绪').toBeVisible();
  assert.equal(await section.count(), 1, '设置「任务流程」面板应出现「清单对比补充文件」分区（REQ-20261220-009 SPEC-01，红灯：分区尚未实现）');
  await section.locator('[name="rdDeclareCat"][value="config"]').check();
  await section.locator('#rdDeclareManual').fill(f_TARGET);
  await section.locator('#rdDeclareAdd').click();
  // 预期 1：声明存储按新分类更新
  const stored = JSON.parse(f.environment.fs.readTextFile(f_DECLARES_FILE));
  assert.equal(stored.files[f_TARGET]?.category, 'config', '改分类后声明存储应更新为配置变更');
  // 输入：回到需求视图生成检视报告
  await f.page.getByRole('button', { name: '需求', exact: true }).click();
  await f_review(f, a);
  // 预期 2：检视报告按新声明归入配置变更
  const payload = f_payload(f, a);
  assert.ok(payload.config.some((c) => c.path === f_TARGET), `改分类后检视配置清单应包含 ${f_TARGET}，实得：${JSON.stringify(payload.config.map((c) => c.path))}`);
});
