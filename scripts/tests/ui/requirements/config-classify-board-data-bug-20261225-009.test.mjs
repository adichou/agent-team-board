// BUG-20261225-009 红灯用例：检视归类不得把看板数据目录的文件归进配置变更——REQ-20261221-004
// 提交 4a31c4a9b 让 catalog 命中先于既有排除执行，项目目录 config 默认谓词按共享扩展名命中
// 任意目录 .json/.yaml，看板数据目录（agent-team-board/data，含其他条目的 attachments）的文件
// 借捷径进了逐笔配置清单、落盘「配置变更」小节、摘要行计数与详情弹层（REQ-20261213-005
// SPEC-03 边界被打破；当前条目自身目录内的同类泄漏由该单既有用例 SC-04 承载）。
// 本单登记的是「其他条目 / 其他 BUG 目录的看板数据文件同样退出检视归类」这一新行为：
// 真实页面黑盒，内存 Git 关联提交 + 真实「代码检视」生成管线（服务端逐笔分析 + 留痕提交），
// 不替换报告生成或解析逻辑；决定性断言读界面数据载荷（dev-changes-json 围栏）、落盘报告
// 的「配置变更」小节与摘要行。看板数据文件当前进逐笔配置清单（ERR_ASSERTION），登记用例
// 当前红灯是预期，非加载或等待错误。
import assert from 'node:assert/strict';
import path from 'node:path';
import { test } from 'node:test';
import { expect } from '@playwright/test'; // 仅用于等待就绪信号，决定性断言一律 node:assert
import fs from 'litenvi-node/lite-fs.mjs';
import { i_boardData, i_item, i_itemDirectory, i_openReqBoard, i_PROJECT_ROOT } from '../../lib/lite-board.mjs';
import { i_lane, i_openItem } from '../../lib/req-selectors.mjs';

// 看板数据目录里的其他条目文件（非当前检视条目）：另一需求的附件 JSON / 手册 Markdown、
// 另一 BUG 条目的附件 YAML。
const f_OTHER_REQ = 'agent-team-board/data/requirements/REQ-20260901-001';
const f_OTHER_BUG = 'agent-team-board/data/bugs/BUG-20260901-002';
const f_BOARD_PATHS = [
  `${f_OTHER_REQ}/attachments/notes.json`,
  `${f_OTHER_BUG}/attachments/extra.yml`,
  `${f_OTHER_REQ}/handbook.md`,
];

// 私有：在内存仓库写入文件（自动建父目录）并提交（主题含单号才进关联提交），返回短编号。
function f_commit(f, subject, files) {
  const entries = Object.entries(files);
  for (const [file, contents] of entries) {
    const target = `${i_PROJECT_ROOT}/${file}`;
    if (contents === null) {
      fs.rmSync(target);
      continue;
    }
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, contents);
  }
  const git = f.environment.git;
  const stage = git.i_run(['add', '--', ...entries.map(([file]) => file)]);
  assert.equal(stage.status, 0, `暂存应成功：${stage.stderr}`);
  const committed = git.i_run(['commit', '-m', subject]);
  assert.equal(committed.status, 0, `提交应成功：${committed.stderr}`);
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

// 私有：摘要行定位（按分类文字过滤；行内文字含「详情」按钮文字）。
function f_row(page, category) {
  return page.locator('#reportSummary [data-summary-changes] .report-row').filter({ hasText: category });
}

// 私有：点基本信息「代码检视」，等生成结束（按钮恢复可用）且摘要区出现报告行。
async function f_generate(page) {
  const button = page.locator('#drawer [data-report-gen]');
  await button.click();
  await expect(button, '生成结束后基本信息按钮应恢复可用').toBeEnabled({ timeout: 30_000 });
  await expect(page.locator('#reportSummary [data-summary-changes] .report-row').first(), '生成后摘要区应显示报告行').toBeVisible({ timeout: 15_000 });
}

// 私有：打开条目并生成检视报告（确认待测试档位 → 点开条目 → 生成）。
async function f_review(f, item) {
  await i_lane(f, 'developing');
  await i_openItem(f, item.id);
  await f_generate(f.page);
}

/**
 * 场景：一笔关联提交同时新增项目配置与看板数据目录里其他条目的文件（另一需求附件 JSON、
 * 另一 BUG 附件 YAML、另一需求手册 Markdown），核验检视归类边界：只有项目配置进配置变更。
 * 输入：【文件】内存仓库种子 package.json；【Git】一笔含单号提交新增 config/real.json 与
 * f_BOARD_PATHS 三条看板数据路径；【界面】点基本信息「代码检视」生成报告，读摘要行、载荷
 * 与落盘报告。
 * 预期：config/real.json 归入配置变更（汇总与逐笔都恰好它一条）；三条看板数据路径不进逐笔
 * 配置清单、不进任何分类清单（含落盘「配置变更」小节）；摘要行计数只数项目配置
 * （「新增 1 · 修改 0 · 删除 0」）。
 * 单号：BUG-20261225-009（EXPECT-02）
 */
test('SC-01 看板数据目录其他条目文件不进检视配置归类', async function testBoardDataOtherItemsStayOutOfConfig(t) {
  // 输入：一笔含单号提交，同时新增项目配置与三条看板数据路径（真实内容带噪声行）。
  const a = i_item(1, { status: 'in-progress', agentCompletedAt: '2026-12-01T00:00:00.000Z' });
  const f = await i_openReqBoard(t, i_boardData({ items: [a], seed(volume) {
    volume.writeFileSync(`${i_PROJECT_ROOT}/package.json`, JSON.stringify({ name: 'fixture', type: 'module' }));
  } }));
  const short = f_commit(f, `feat: 新增项目配置 ${a.id}`, {
    'config/real.json': '{\n  "reviewers": ["atlas"],\n  "settings": { "retries": 3, "telemetry": false }\n}\n',
    [`${f_OTHER_REQ}/attachments/notes.json`]: '{\n  "note": "另一条目的看板附件",\n  "meta": { "pages": ["附录A", "附录B"], "updated": "2026-12-24" }\n}\n',
    [`${f_OTHER_BUG}/attachments/extra.yml`]: '# 另一条目附件\nissue:\n  severity: major\n  steps:\n    - 打开看板\n    - 生成检视\n',
    [`${f_OTHER_REQ}/handbook.md`]: '# 条目手册\n\n本手册属看板条目数据，不属项目源码面。\n',
  });
  await f_review(f, a);
  // 预期 0（输入事实）：四条路径确实进了本单关联提交的最终提交树。
  for (const p of ['config/real.json', ...f_BOARD_PATHS]) assert.equal(f.environment.git.i_isCommitted(p), true, `输入事实：${p} 应已在提交树中`);

  // 预期 1（聚合基线）：汇总配置清单恰好项目配置一条，看板数据路径不进任何汇总分类清单。
  const payload = f_payload(f, a);
  const aggregatePaths = payload.config.map((c) => c.path);
  assert.deepEqual(aggregatePaths, ['config/real.json'], `汇总配置清单应只含项目配置，实际：${JSON.stringify(aggregatePaths)}`);
  const aggregateAll = ['tests', 'skills', 'api', 'docs', 'productDocs'].flatMap((k) => (payload[k] || []).map((x) => x.path));
  for (const p of f_BOARD_PATHS) assert.ok(!aggregateAll.includes(p), `看板数据文件 ${p} 不得进任何汇总分类清单，实际：${JSON.stringify(aggregateAll)}`);

  // 预期 2（EXPECT-02 逐笔，红灯主断言）：逐笔配置清单恰好项目配置一条。
  const entry = payload.timeline.find((e) => e.short === short);
  assert.ok(entry, `逐笔清单应包含本单提交 ${short}`);
  const perCommitPaths = entry.config.map((c) => c.path);
  assert.deepEqual(perCommitPaths, ['config/real.json'], `逐笔配置清单应只含项目配置，实际：${JSON.stringify(perCommitPaths)}`);

  // 预期 3（EXPECT-02 逐笔其余分类）：看板数据路径不借其他分类漏进逐笔清单。
  const entryAll = ['tests', 'skills', 'api', 'docs', 'productDocs'].flatMap((k) => (entry[k] || []).map((x) => x.path));
  for (const p of f_BOARD_PATHS) assert.ok(!entryAll.includes(p), `看板数据文件 ${p} 不得进逐笔其余分类清单，实际：${JSON.stringify(entryAll)}`);

  // 预期 4（EXPECT-02 落盘报告）：配置变更小节含项目配置、不含看板数据路径。
  const section = f_configSection(f, a);
  assert.ok(section.includes('config/real.json'), `落盘报告配置变更小节应包含项目配置，实际：${section}`);
  for (const p of f_BOARD_PATHS) assert.ok(!section.includes(p), `落盘报告配置变更小节不应包含看板数据文件 ${p}，实际：${section}`);

  // 预期 5（EXPECT-02 摘要行）：配置变更计数只数项目配置的新增一。
  const configText = await f_row(f.page, '配置变更').innerText();
  assert.match(configText, /新增 1 · 修改 0 · 删除 0/, `配置变更摘要行应只计项目配置新增一，实际：${configText}`);
});
