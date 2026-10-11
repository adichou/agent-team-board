import assert from 'node:assert/strict';
import { actionFixture } from '../lib/action-fixture.mjs';
import { migratedCase, runMigratedCases } from '../lib/migrated-cases.mjs';

// 逐条移植旧纯业务用例，断言与输入原样保留；原源码片段加载替换为完整 action 方法。
const cases = [
migratedCase('req-20260922-003.test.mjs#L4-4', "req-20260922-003 L4-4", async () => {
  const fixture = await actionFixture({ domain: 'build' });
  try {

  const vm2 = fixture.globals;
  const call = (raw, existing) => fixture.evaluate(`validateCustomDocName(${JSON.stringify(raw)}, ${JSON.stringify(existing || [])})`);
  assert.equal(call('migration.md').key, 'MIGRATION');
  assert.equal(call('My-Doc_2').key, 'MY-DOC_2');
  assert.match(call('').error, /不能为空/);
  assert.match(call('A'.repeat(41)).error, /过长/);
  assert.match(call('1ABC').error, /非法字符/);
  assert.match(call('A/B.md').error, /非法字符/);
  assert.match(call('README').error, /保留名/);
  assert.match(call('LICENSE').error, /保留名/);
  assert.match(call('README_EN').error, /保留名|语言集/);
  assert.match(call('Migration', ['MIGRATION']).error, /重复/);
  assert.match(call('X', Array.from({ length: 20 }, (_, i) => `D${i}`)).error, /上限/);

  } finally { await fixture.dispose(); }
}),

migratedCase('bug-20260922-002.test.mjs#L4-1', "bug-20260922-002 L4-1", async () => {
  const fixture = await actionFixture({ domain: 'build' });
  try {

  const ctx = fixture.globals;
  const files = fixture.evaluate(`docFilesOf(['cn','en'], ['MIGRATION'])`);
  assert.ok(files.some((f) => f.file === 'MIGRATION.md' && f.lang === 'cn' && f.custom), '镜像：默认语言份');
  assert.ok(files.some((f) => f.file === 'MIGRATION_en.md' && f.lang === 'en' && f.custom), '镜像：其余语言份');
  assert.equal(fixture.evaluate(`customDocKeyOfFile({ langs: ['cn','en'], customDocs: ['MIGRATION'] }, 'MIGRATION_en.md')`), 'MIGRATION', '从展开文件名反推整份 KEY');
  assert.equal(fixture.evaluate(`customDocKeyOfFile({ langs: ['cn','en'], customDocs: ['MIGRATION'] }, 'README_en.md')`), null, '非自定义文件返回 null');
  assert.match(fixture.evaluate(`validateCustomDocName('MIGRATION_EN', ['MIGRATION'], ['cn','en']).error`), /重复/, '客户端镜像：展开重名拦截');
  assert.equal(fixture.evaluate(`validateCustomDocName('SECURITY', ['MIGRATION'], ['cn','en']).key`), 'SECURITY', '常规命名放行');

  } finally { await fixture.dispose(); }
}),

migratedCase('req-20260924-004.test.mjs#L4-1', "req-20260924-004 L4-1", async () => {
  const fixture = await actionFixture({ domain: 'build' });
  try {

  const ctx = fixture.globals;
  const run = (expr) => fixture.evaluate(expr);
  const j = (expr) => JSON.stringify(run(expr)); // vm 跨 realm 数组：序列化比对
  // 多行：逐条 + 去空行 + trim + 保序，内容逐字保留
  const multi = '第 12 行：「部署到生产坏境」→ 建议「部署到生产环境」\n\n  第 37 行：「的的生成」→ 建议「的生成」  \r\n第 40 行：长句建议拆分';
  assert.equal(j(`splitProofreadIssues(${JSON.stringify(multi)})`), JSON.stringify([
    '第 12 行：「部署到生产坏境」→ 建议「部署到生产环境」',
    '第 37 行：「的的生成」→ 建议「的生成」',
    '第 40 行：长句建议拆分',
  ]), '多行按行拆分、去空行、trim、保序');
  // 无换行整段：单条整段（不丢内容）
  const single = '第 3 行：错别字「测式」应为「测试」；第 7 行：长句建议拆分';
  assert.equal(j(`splitProofreadIssues(${JSON.stringify(single)})`), JSON.stringify([single]), '整段无换行作单条');
  // 空文本：空数组
  assert.equal(j('splitProofreadIssues("")'), '[]', '空文本空数组');
  assert.equal(j('splitProofreadIssues(null)'), '[]', 'null 安全');

  } finally { await fixture.dispose(); }
}),

migratedCase('req-20260924-004.test.mjs#L4-2', "req-20260924-004 L4-2", async () => {
  const fixture = await actionFixture({ domain: 'build' });
  try {

  const ctx = fixture.globals;
  const p = (s) => fixture.evaluate(`parseIssueLineNo(${JSON.stringify(s)})`);
  assert.equal(p('第 12 行：「坏境」→ 建议「环境」'), 12, '第 N 行');
  assert.equal(p('第3行：测式'), 3, '第 N 行无空格');
  assert.equal(p('第 105 行 标点残缺'), 105, '第 N 行（无冒号）');
  assert.equal(p('1. 第 3 行：序号行内也带第 N 行——以第 N 行为准'), 3, '第 N 行优先于行首序号');
  assert.equal(p('7、句尾缺标点'), 7, '行首 N、');
  assert.equal(p('12: colon 开头'), 12, '行首 N:');
  assert.equal(p('L9: L 前缀'), 9, '行首 L N:');
  assert.equal(p('（无行号）：全文语感建议'), null, '无行号条目 null');
  assert.equal(p('长句建议拆分'), null, '无任何数字 null');
  assert.equal(p(''), null, '空串 null');

  } finally { await fixture.dispose(); }
}),

migratedCase('req-20260924-006.test.mjs#L4-1', "req-20260924-006 L4-1", async () => {
  const fixture = await actionFixture({ domain: 'build' });
  try {

  const ctx = fixture.globals;
  const j = (s) => JSON.stringify(fixture.evaluate(`parseChkSuggestion(${JSON.stringify(s)})`));
  // 标准格式（REQ-20260924-004 回执口径）
  let r = JSON.parse(j('第 12 行：原文「坏境」→ 建议「环境」'));
  assert.equal(r.line, 12); assert.equal(r.before, '坏境'); assert.equal(r.after, '环境');
  assert.equal(r.applicable, true);
  // 无「原文」前缀变体
  r = JSON.parse(j('第 37 行：「的的生成」→ 建议「的生成」'));
  assert.equal(r.before, '的的生成'); assert.equal(r.after, '的生成'); assert.equal(r.applicable, true);
  // 无行号：全文定位
  r = JSON.parse(j('（无行号）：「登陆」→ 建议「登录」'));
  assert.equal(r.line, null); assert.equal(r.applicable, true);
  // 删除型建议（after 为空）仍可应用
  r = JSON.parse(j('第 3 行：原文「了了」→ 建议「」'));
  assert.equal(r.applicable, true); assert.equal(r.after, '');
  // 无「→ 建议」形态：不可应用（只展示，走「✎ 修改」）
  r = JSON.parse(j('第 5 行：长句建议拆分为两句，便于阅读'));
  assert.equal(r.applicable, false); assert.equal(r.before, null);
  // 前后相同：不可应用（无意义替换）
  r = JSON.parse(j('第 7 行：原文「相同」→ 建议「相同」'));
  assert.equal(r.applicable, false);
  // 空文本安全
  r = JSON.parse(j(''));
  assert.equal(r.applicable, false); assert.equal(r.line, null);

  } finally { await fixture.dispose(); }
}),

migratedCase('req-20260924-006.test.mjs#L4-2', "req-20260924-006 L4-2", async () => {
  const fixture = await actionFixture({ domain: 'build' });
  try {

  const ctx = fixture.globals;
  const c = (s) => fixture.evaluate(`classifyChkIssue(${JSON.stringify(s)})`);
  assert.equal(c('第 8 行：链接 https://x.y/z 网络不可达，标为「待确认」'), '待确认');
  assert.equal(c('第 8 行：外链需要登录才能验证，无法确认'), '待确认');
  assert.equal(c('第 2 行：链接 https://example.com/a 404 确定失效'), '链接');
  assert.equal(c('第 2 行：文档内死链：./CHANGELOG_en.md 不存在'), '链接');
  assert.equal(c('第 9 行：错别字「测式」应为「测试」（形近）'), '错别字');
  assert.equal(c('第 10 行：「登陆」→ 建议「登录」（同音错别字）'), '错别字');
  assert.equal(c('第 11 行：句尾缺标点，长句语法主语残缺'), '语法');
  assert.equal(c('第 15 行：长句建议拆分，行文更紧凑'), '行文规范');
  assert.equal(c('第 1 行：标题层级建议统一'), '行文规范');

  } finally { await fixture.dispose(); }
}),

migratedCase('req-20260924-006.test.mjs#L4-3', "req-20260924-006 L4-3", async () => {
  const fixture = await actionFixture({ domain: 'build' });
  try {

  const ctx = fixture.globals;
  const run = (content, s) => fixture.evaluate(`applyChkSuggestion(${JSON.stringify(content)}, ${JSON.stringify(s)})`);
  const doc = '标题\n部署到生产坏境\n服务可用\n';
  // 行号命中：该行包含 before → 单处替换（其余行同词不受影响）
  const ok = run(doc, { line: 2, before: '坏境', after: '环境' });
  assert.equal(ok.stale, undefined);
  assert.equal(ok.content, '标题\n部署到生产环境\n服务可用\n');
  // 该行不含 before（文本被人工改动）→ stale，不覆盖
  const stale = run(doc, { line: 3, before: '坏境', after: '环境' });
  assert.equal(stale.stale, true);
  // 行号超界回落：末行不含 → stale
  const over = run(doc, { line: 999, before: '坏境', after: '环境' });
  assert.equal(over.stale, true);
  // 无行号：全文首处定位替换
  const noLine = run(doc, { before: '服务', after: '服务（新）' });
  assert.equal(noLine.content, '标题\n部署到生产坏境\n服务（新）可用\n');
  // 无行号找不到 → stale
  assert.equal(run(doc, { before: '不存在', after: 'x' }).stale, true);
  // 不可应用输入 → error（调用方先行拦截，防御双保险）
  assert.equal(run(doc, { line: 1, before: '', after: 'x' }).error, '无可应用文本');
  // 入参不可变（纯函数）
  assert.equal(doc, '标题\n部署到生产坏境\n服务可用\n');

  } finally { await fixture.dispose(); }
}),

migratedCase('req-20260924-006.test.mjs#L4-4', "req-20260924-006 L4-4", async () => {
  const fixture = await actionFixture({ domain: 'build' });
  try {

  const ctx = fixture.globals;
  const run = (plan, dec) => fixture.evaluate(`chkPendingCount(${JSON.stringify(plan)}, ${JSON.stringify(dec)})`);
  const doneRun = {
    runId: 'chk-1', phase: 'done',
    files: { 'README.md': 'pass', 'CHANGELOG.md': 'fail' },
    issues: { 'CHANGELOG.md': '第 12 行：原文「坏境」→ 建议「环境」\n第 37 行：长句建议拆分' },
  };
  assert.equal(run({ docsCheck: doneRun }, null), 2, '两条建议均待处理');
  assert.equal(run({ docsCheck: doneRun }, { 'chk-1|CHANGELOG.md|0': 'accepted' }), 1, '接受一条后剩一条');
  assert.equal(run({ docsCheck: doneRun }, { 'chk-1|CHANGELOG.md|0': 'accepted', 'chk-1|CHANGELOG.md|1': 'rejected' }), 0, '全部决断后 0');
  assert.equal(run({ docsCheck: doneRun }, { 'chk-1|CHANGELOG.md|0': 'stale' }), 1, '过期视为已处理（不阻塞）');
  assert.equal(run({ docsCheck: { ...doneRun, phase: 'running' } }, {}), 0, '进行中不计');
  assert.equal(run({ docsCheck: { ...doneRun, phase: 'failed' } }, {}), 0, '中断不计');
  assert.equal(run({}, {}), 0, '无 run 计 0');
  assert.equal(run(null, null), 0, 'null 安全');
  // 其他 runId 的决断不影响本轮计数
  assert.equal(run({ docsCheck: doneRun }, { 'chk-other|CHANGELOG.md|0': 'accepted' }), 2);

  } finally { await fixture.dispose(); }
}),

migratedCase('bug-20260925-002.test.mjs#L4-1', "bug-20260925-002 L4-1", async () => {
  const fixture = await actionFixture({ domain: 'build' });
  try {

  const run = (ctx, pf, plan) => {
    pf.plan = plan;
    
    return fixture.action.seedChkDecisions(pf);
  };
  // ① 服务端决断播种（plan.docsCheck.decisions → runId|file|idx）
  const ctx1 = { pf: { chkDecisions: null } };
  const out1 = run(ctx1, ctx1.pf, {
    docsCheck: { runId: 'chk-a', decisions: { 'README.md|0': 'accepted', 'CHANGELOG.md|1': 'rejected' } },
  });
  assert.deepEqual(
    Object.keys(out1).sort(),
    ['chk-a|CHANGELOG.md|1', 'chk-a|README.md|0'].sort(),
    '服务端键补 runId 前缀',
  );
  // ② 本会话同 run 决断覆盖服务端（并发未落库不丢）
  const pf2 = { chkDecisions: { 'chk-a|README.md|0': 'stale', 'chk-z|README.md|0': 'accepted' } };
  const ctx2 = { pf: pf2 };
  const out2 = run(ctx2, pf2, { docsCheck: { runId: 'chk-a', decisions: { 'README.md|0': 'accepted' } } });
  assert.equal(out2['chk-a|README.md|0'], 'stale', '本会话同 run 覆盖');
  assert.ok(!('chk-z|README.md|0' in out2), '换 run 旧 runId 键丢弃（旧决断不带入新 run）');
  // ③ 无 run（未校对）→ 空表
  const pf3 = { chkDecisions: { 'chk-a|README.md|0': 'accepted' } };
  const ctx3 = { pf: pf3 };
  const out3 = run(ctx3, pf3, { docsCheck: null });
  assert.deepEqual(Object.keys(out3), [], '无 run 清空');

  } finally { await fixture.dispose(); }
}),

migratedCase('bug-20260925-002.test.mjs#L4-2', "bug-20260925-002 L4-2", async () => {
  const fixture = await actionFixture({ domain: 'build' });
  try {

  const ctx = fixture.globals;
  const call = (content, s) => fixture.evaluate(`alreadyAppliedChk(${JSON.stringify(content)}, ${JSON.stringify(s)})`);
  const doc = '第一行原文\n这是测试文本\n第三行';
  assert.equal(call(doc, { line: 2, before: '测式', after: '测试' }), true, '该行已是 after → 已应用');
  assert.equal(call(doc, { line: 2, before: '测式', after: '别的' }), false, '该行无 after → 非已应用');
  assert.equal(call(doc, { line: 99, before: 'x', after: '第三行' }), true, '行号超界收敛末行（与 applyChkSuggestion 同口径）');
  assert.equal(call('开头有测试', { line: null, before: '测式', after: '测试' }), true, '无行号全文含 after → 已应用');
  assert.equal(call('毫无关联', { line: null, before: '测式', after: '测试' }), false, '全文无 after → 非已应用');
  assert.equal(call('删掉短语后的文本', { line: 1, before: '多余短语，', after: '' }), false, '删除型（after 空）保守 false 走过期口径');

  } finally { await fixture.dispose(); }
})
];
await runMigratedCases(cases);
