// BUG-20261217-024 红灯用例：代码检视按 BUG-20261217-023 确认的共享配置扩展名清单补充配置分类，
// 且排除模式（.env*、*.pem、*.key、*credential*）强制生效。
// 真实页面黑盒：内存 Git 关联提交 + 真实「代码检视」生成管线（服务端逐笔分析 + 留痕提交），
// 不替换报告生成或解析逻辑；决定性断言读界面数据载荷（dev-changes-json 围栏）与落盘报告
// 的「配置变更」小节。新扩展名归配置与排除短路是本单尚未实现的新行为，登记用例当前红灯
// 是预期（断言失败均为 ERR_ASSERTION，非加载或等待错误）。
// EXPECT-01 的新扩展名（.ini/.cfg/.conf/.xml/.plist/.properties/.editorconfig）当前落「其它代码
// 变更」不入载荷；EXPECT-02 的 secret-credentials.json 现被既有 .json 分支归入配置变更，排除后
// 应退出配置清单（其它代码变更不出现在检视报告，属现状口径，见 case-dev-changes.mjs f_payloadOf）。
import assert from 'node:assert/strict';
import path from 'node:path';
import { test } from 'node:test';
import { expect } from '@playwright/test'; // 仅用于等待就绪信号，决定性断言一律 node:assert
import fs from 'litenvi-node/lite-fs.mjs';
import { i_boardData, i_item, i_itemDirectory, i_openReqBoard, i_PROJECT_ROOT } from '../../lib/lite-board.mjs';
import { i_lane, i_openItem } from '../../lib/req-selectors.mjs';

// EXPECT-01 期望纳入配置变更的共享清单新扩展名样例路径（检视范围内任意目录）。
const f_NEW_EXT_PATHS = [
  'config/settings.ini',
  'conf/db.cfg',
  'conf/app.conf',
  'resources/Info.plist',
  'config/app.properties',
  '.editorconfig',
];

// EXPECT-02 期望被排除模式挡在配置变更之外的样例路径。
const f_EXCLUDED_PATHS = ['deploy.env', 'certs/server.pem', 'keys/id_rsa.key', 'secret-credentials.json'];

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

/** 场景：一笔关联提交新增共享清单新扩展名的配置文件，核验汇总、逐笔与落盘报告都归入配置变更，
 * 且 Markdown 分组不受影响（EXPECT-01 + 分组不变项）。
 * 输入：【文件】内存仓库种子 package.json 与根 GUIDE.md；【Git】一笔含单号提交新增六个新扩展名
 * 配置文件并修改 GUIDE.md；【界面】点基本信息「代码检视」生成报告，读摘要区、载荷与落盘报告。
 * 预期：六条路径进汇总配置清单（payload.config）与逐笔清单（timeline[].config）及落盘「配置变更」
 * 小节，摘要行计数「新增 6 · 修改 0 · 删除 0」；GUIDE.md 仍在产品文档分组、配置清单不含它。
 * 单号：BUG-20261217-024
 */
test('SC-01 共享清单新扩展名归配置变更且 Markdown 分组不变', async function testSharedConfigExtensionsClassifiedAsConfig(t) {
  // 输入：内存仓库一笔含单号提交，新增六个新扩展名配置文件并修改根产品文档。
  const a = i_item(1, { status: 'in-progress', agentCompletedAt: '2026-12-01T00:00:00.000Z' });
  const f = await i_openReqBoard(t, i_boardData({ items: [a], seed(volume) {
    volume.writeFileSync(`${i_PROJECT_ROOT}/package.json`, JSON.stringify({ name: 'fixture', type: 'module' }));
    volume.writeFileSync(`${i_PROJECT_ROOT}/GUIDE.md`, '# 指南\n\n旧版上手说明\n');
  } }));
  const short = f_commit(f, `feat: 纳入工具链配置 ${a.id}`, {
    'config/settings.ini': '[server]\nport = 8080\nhost = 127.0.0.1\n',
    'conf/db.cfg': '[database]\nurl = postgres://localhost/app\npool = 4\n',
    'conf/app.conf': 'log_level=info\ncache_size=128\n',
    'resources/Info.plist': '<?xml version="1.0" encoding="UTF-8"?>\n<plist version="1.0"><dict><key>AppName</key><string>demo</string></dict></plist>\n',
    'config/app.properties': 'spring.datasource.url=jdbc:pg://localhost/app\nretry.count=3\n',
    '.editorconfig': 'root = true\n\n[*]\nindent_style = space\n',
    'GUIDE.md': '# 指南\n\n新版上手说明\n',
  });
  await f_review(f, a);
  // 预期 0（输入事实）：七条路径确实进了本单关联提交的最终提交树。
  for (const p of [...f_NEW_EXT_PATHS, 'GUIDE.md']) assert.equal(f.environment.git.i_isCommitted(p), true, `输入事实：${p} 应已在提交树中`);

  // 预期 1（EXPECT-01 汇总）：汇总配置清单包含六条新扩展名路径，ini 文件状态为新增且带行级差异。
  const payload = f_payload(f, a);
  const aggregatePaths = payload.config.map((c) => c.path);
  for (const p of f_NEW_EXT_PATHS) assert.ok(aggregatePaths.includes(p), `汇总配置清单应包含 ${p}，实际：${JSON.stringify(aggregatePaths)}`);
  const iniItem = payload.config.find((c) => c.path === 'config/settings.ini');
  assert.ok(iniItem, `settings.ini 应在汇总配置清单，实际：${JSON.stringify(aggregatePaths)}`);
  assert.equal(iniItem.status, 'A', '新增的 ini 配置净状态应为「新增文件」');
  assert.ok(iniItem.added.includes('port = 8080'), '汇总行级差异应包含新增行内容');

  // 预期 2（EXPECT-01 逐笔）：逐笔清单（timeline[].config）包含六条路径并展示该笔新增行。
  const entry = payload.timeline.find((e) => e.short === short);
  assert.ok(entry, `逐笔清单应包含本单提交 ${short}`);
  const perCommitPaths = entry.config.map((c) => c.path);
  for (const p of f_NEW_EXT_PATHS) assert.ok(perCommitPaths.includes(p), `逐笔配置清单应包含 ${p}，实际：${JSON.stringify(perCommitPaths)}`);
  const cfgItem = entry.config.find((c) => c.path === 'conf/db.cfg');
  assert.ok(cfgItem, `db.cfg 应在逐笔配置清单，实际：${JSON.stringify(perCommitPaths)}`);
  assert.ok(cfgItem.lines.added.includes('url = postgres://localhost/app'), '逐笔行级差异应包含该笔新增行');

  // 预期 3（EXPECT-01 落盘报告）：dev-changes.md「配置变更」小节列出六条路径与新增内容。
  const section = f_configSection(f, a);
  for (const p of f_NEW_EXT_PATHS) assert.ok(section.includes(p), `落盘报告配置变更小节应包含 ${p}，实际：${section}`);
  assert.ok(section.includes('port = 8080'), '落盘报告应展示行级新增内容');

  // 预期 4（EXPECT-01 摘要行）：配置变更行计数显示六笔新增。
  const configText = await f_row(f.page, '配置变更').innerText();
  assert.match(configText, /新增 6 · 修改 0 · 删除 0/, `配置变更摘要行应显示六笔新增，实际：${configText}`);

  // 预期 5（分组不变项）：GUIDE.md 仍在产品文档分组，不因配置扩展名清单变化而改动。
  assert.deepEqual(payload.productDocs.map((d) => d.path), ['GUIDE.md'], `根产品文档应留在产品文档分组，实际：${JSON.stringify(payload.productDocs)}`);
  assert.ok(!aggregatePaths.includes('GUIDE.md'), '产品文档不得混入配置变更清单');
});

/** 场景：一笔关联提交新增排除模式命中的文件，核验配置变更清单不含它们（EXPECT-02）。
 * 输入：【文件】内存仓库种子 package.json；【Git】一笔含单号提交新增 deploy.env、certs/server.pem、
 * keys/id_rsa.key、secret-credentials.json（扩展名命中 .json 但文件名含 credential）；【界面】生成
 * 检视报告读载荷与落盘报告。
 * 预期：排除模式命中的文件不进任何变更清单（下列各项逐条成立）。
 * 预期 1：payload.config 与落盘「配置变更」小节都不含四条排除路径（secret-credentials.json 现被
 * 既有 .json 分支归入配置变更，排除规则生效后应退出）。
 * 预期 2：排除文件不出现在报告任何分类清单（其它代码变更不出现在检视报告，属现状口径）。
 * 单号：BUG-20261217-024
 */
test('SC-02 排除模式文件不归配置变更', async function testExcludedPatternsStayOutOfConfig(t) {
  // 输入：内存仓库一笔含单号提交，新增四个排除模式文件。
  const a = i_item(1, { status: 'in-progress', agentCompletedAt: '2026-12-01T00:00:00.000Z' });
  const f = await i_openReqBoard(t, i_boardData({ items: [a], seed(volume) {
    volume.writeFileSync(`${i_PROJECT_ROOT}/package.json`, JSON.stringify({ name: 'fixture', type: 'module' }));
  } }));
  const short = f_commit(f, `chore: 更新环境凭证文件 ${a.id}`, {
    'deploy.env': 'API_KEY=replace-me\n',
    'certs/server.pem': '-----BEGIN CERTIFICATE-----\nMIIB\n-----END CERTIFICATE-----\n',
    'keys/id_rsa.key': '-----BEGIN PRIVATE KEY-----\nMIIB\n-----END PRIVATE KEY-----\n',
    'secret-credentials.json': '{\n  "clientSecret": "replace-me"\n}\n',
  });
  await f_review(f, a);
  // 预期 0（输入事实）：四条路径确实进了本单关联提交的最终提交树。
  for (const p of f_EXCLUDED_PATHS) assert.equal(f.environment.git.i_isCommitted(p), true, `输入事实：${p} 应已在提交树中`);

  // 预期 1（EXPECT-02）：汇总与逐笔配置清单都不含排除路径。
  const payload = f_payload(f, a);
  const aggregatePaths = payload.config.map((c) => c.path);
  for (const p of f_EXCLUDED_PATHS) {
    assert.ok(!aggregatePaths.includes(p), `排除文件 ${p} 不得进汇总配置清单，实际：${JSON.stringify(aggregatePaths)}`);
  }
  const entry = payload.timeline.find((e) => e.short === short);
  assert.ok(entry, `逐笔清单应包含本单提交 ${short}`);
  const perCommitPaths = entry.config.map((c) => c.path);
  for (const p of f_EXCLUDED_PATHS) {
    assert.ok(!perCommitPaths.includes(p), `排除文件 ${p} 不得进逐笔配置清单，实际：${JSON.stringify(perCommitPaths)}`);
  }

  // 预期 2（EXPECT-02）：落盘「配置变更」小节不含排除路径。
  const section = f_configSection(f, a);
  for (const p of f_EXCLUDED_PATHS) assert.ok(!section.includes(p), `落盘配置变更小节不得包含排除文件 ${p}，实际：${section}`);
});
