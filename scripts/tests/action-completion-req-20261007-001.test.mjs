import { functionSource, viewAndActions } from './view-action-source.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';

// 高、中优先级清单的边界回归：View 保留事件和展示，业务入口由 action 持有。
const web = new URL('../web/', import.meta.url);
const read = (name) => fs.readFileSync(new URL(name, web), 'utf8');
const app = read('app.js');
for (const [name, factory] of [
  ['retryRunFromRecord', 'taskInteractionActions'], ['createBatchAndCopy', 'taskInteractionActions'],
  ['createRefineBatchAndCopy', 'taskInteractionActions'], ['saveHoldAnswers', 'holdInteractionActions'],
  ['resumeHoldItem', 'holdInteractionActions'], ['confirmKeepAction', 'confirmInteractionActions'],
  ['fetchAndCopyResumePrompt', 'confirmInteractionActions'], ['loadHomepageSettings', 'settingsInteractionActions'],
  ['loadReleaseTargetSettings', 'settingsInteractionActions'], ['loadDispatchSettings', 'settingsInteractionActions'],
  ['openDirLayer', 'fileInteractionActions'], ['refreshBannerLayers', 'fileInteractionActions'],
  ['loadEditContent', 'itemInteractionActions'], ['refreshDrawer', 'itemInteractionActions'],
  ['applyViewSnapshot', 'boardInteractionActions'],
]) {
  const routes = JSON.parse(fs.readFileSync(new URL('./lib/view-action-routes.json', import.meta.url), 'utf8'));
  if (routes[name]) {
    assert.equal(app.includes(`function ${name}(`), false, `${name} 不保留 View 中转函数`);
    assert.ok(functionSource(app, routes[name].domain, routes[name].method).length, `${name} 由完整 action 实现承接`);
  } else {
    const match = app.match(new RegExp(`(?:async )?function ${name}\\([^\\n]*\\{([\\s\\S]*?)\\n}`));
    assert.ok(match, `UI 输入适配入口缺失：${name}`);
    assert.match(match[1], /applicationActions\(\)\.(?:holds|confirms|items)/, `${name} 应采集 UI 输入并委托 action`);
  }

}
const build = read('build.js');
const renderMatch = build.match(/  function render\([^\n]*\) \{([\s\S]*?)\n  }/);
assert.ok(renderMatch, '构建 View 应保留 render');
const render = renderMatch[1];
assert.equal(/ensurePublishPlan\(|ensureReleaseData\(|ensureReleasePoll\(|ensureBetaPoll\(|startSummaryTimer\(/.test(render), false,
  'render 只组装界面，业务加载和轮询应由 action 管理');
assert.equal(/await post\(|await api\(|await papi\(/.test(read('release.js')), false, '发布按钮不应串联原始 API 通道');
assert.equal(/state\.draft\.positioning\[[^\]]+\]\s*=(?!=|>)/.test(read('marketing.js')), false, '定位草稿写入应由 action 方法统一处理');
console.log('✓ 高、中优先级清单 View/action 边界');

// 旧文件缓存刷新场景完整移出，逐条保留原业务断言，避免目录搬移掩盖覆盖缩减。
const preservation = JSON.parse(fs.readFileSync(new URL('./lib/action-completion-preservation.json', import.meta.url), 'utf8'));
const caseCode = fs.readFileSync(new URL('./web-actions/files-cache-legacy.mjs', import.meta.url), 'utf8');
assert.equal(preservation.assertionExpressions.length, 9);
for (const expression of preservation.assertionExpressions) assert.ok(caseCode.includes(expression), `原业务断言遗失：${expression}`);
assert.equal(fs.readFileSync(new URL('./file-board.test.mjs', import.meta.url), 'utf8').includes(`t('${preservation.title}'`), false);
console.log('✓ 文件缓存刷新原有 9 条业务断言完整保留');
