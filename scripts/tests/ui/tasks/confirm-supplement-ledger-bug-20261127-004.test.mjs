// BUG-20261127-004 「确认并继续」授权补交闭环与记账一致性回归（浏览器黑盒，lite 链：真实页面 +
// 生产前后端，环境边界经 litenvi-node：npm / node 用户命令注入替身控制测试复验退出码）。
// 背景：引入提交 882e8bd6（REQ-20261125-005）在补交账本写入处引用了未声明的 summaryNote，
// 补交提交入库后写账本抛 ReferenceError，确认被拒（「补交失败：summaryNote is not defined」）、
// 账本不写；BUG-20261013-001 的修复 089c56f7 给 i_supplementCommitForRun 签名补上
// summaryNote = null 参数声明，缺陷随之消失。本文件把修复后的四项预期（README EXPECT-01～03，
// EXPECT-04 由 confirm-scoped-tests-req-20261110-002 既有用例承载）锁成回归用例：
// 一次点击闭环（EXPECT-01）、核验通过且不泄漏内部报错（EXPECT-02）、
// 确认记录 ↔ auto-commit.json ↔ git 历史三方记账一致（EXPECT-03）。
// 装配与 REQ-20261110-002 的 SC-CF-02 同源；断言全部用 node:assert，等待用 expect.poll / locator。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import { i_CONFIRM_ID, i_confirmRecord, i_openConfirmation } from '../../lib/confirms-util.mjs';
import { i_seedDevelopConfirm } from '../../lib/confirm-data.mjs';
import { i_BOARD_ROOT } from '../../lib/lite-board.mjs';

const f_SCOPED_TEST = 'scripts/tests/mock-scoped.test.mjs';
const f_PENDING_TEST = 'scripts/tests/mock-pending.test.mjs';
const f_RUN_ID = 'run-mockconfirm1'; // i_seedDevelopConfirm 种子的确认运行号（confirm-data.mjs）

// 命令装配：npm 与 node 双替身——node 即时成功（测试复验通过）；npm 即时成功防旧实现透传真实
// npm 拖挂用例（新实现下不应被调用）。
function f_setupCommands(nodeExit = 0) {
  mgr.t_defineUserCommand('npm', {
    i_runSync: () => ({ status: 0, stdout: '', stderr: '' }),
    i_run(argv, ctx, proc) { proc.emit('exit', 0, null); proc.emit('close', 0, null); },
  });
  mgr.t_defineUserCommand('node', {
    i_runSync: () => ({ status: nodeExit, stdout: '', stderr: '' }),
    i_run(argv, ctx, proc) { proc.emit('exit', nodeExit, null); proc.emit('close', nodeExit, null); },
  });
}

// 在 setup 阶段把涉及测试文件以含单号消息提交入库（模拟本单收口 test 组提交）——
// 先改写内容再提交，保证产生真实变更（seed 阶段写入的文件已被测试仓库基线提交收纳）。
function f_commitScopedTest(env) {
  env.fs.writeTextFile(`/mock/project/${f_SCOPED_TEST}`, "import { test } from 'node:test';\ntest('涉及用例（收口提交版）', () => {});\n");
  const added = env.git.i_run(['add', '--', f_SCOPED_TEST]);
  const committed = env.git.i_run(['commit', '-m', `test: 涉及用例 ${i_CONFIRM_ID}`]);
  return { added, committed };
}

// 打开与 SC-CF-02 同源的确认现场：waiting 记录 + 已入库涉及文件 + 一个未入库候选文件，
// 返回 fixture 供各用例断言。基线断言（waiting、涉及文件已提交）不藏进 helper。
async function f_openSupplementScene(t) {
  let prepared;
  const f = await i_openConfirmation(t, 'develop', {
    gitChanges: [`?? ${f_PENDING_TEST}`],
    seed(fs) {
      i_seedDevelopConfirm(fs);
      fs.writeFileSync(`/mock/project/${f_SCOPED_TEST}`, "import { test } from 'node:test';\ntest('已提交涉及用例', () => {});\n");
      fs.writeFileSync(`/mock/project/${f_PENDING_TEST}`, "import { test } from 'node:test';\ntest('补交涉及用例', () => {});\n");
    },
    setup(env) { prepared = f_commitScopedTest(env); f_setupCommands(0); },
  });
  assert.equal(prepared.added.status, 0, '初始涉及文件应成功暂存');
  assert.equal(prepared.committed.status, 0, '初始涉及文件应以含单号消息成功提交');
  assert.equal(i_confirmRecord(f).state, 'waiting', '触发前确认记录应保持挂起');
  return f;
}

// git 历史中的补交提交（独立观测：基线后真实提交清单里主题为「fix: 人工确认补交 <单号>」的提交）
const f_supplementCommits = (f) => f.environment.git.i_log().filter((c) => String(c.subject).startsWith('fix: 人工确认补交 '));

/**
 * 场景：EXPECT-01 一次「确认并继续」闭环——存在待补交路径时点一次确认，补交提交真实入库
 * （主题 fix: 人工确认补交 <单号>、变更文件覆盖候选路径），记录 resolved，工作区转 clean，
 * 且补交提交恰一条（幂等，无重复提交）。
 * 输入：【文件】种子 + 已入库涉及测试文件 + 未入库候选测试文件；【命令】npm/node 替身（成功）；
 * 【界面】点一次「确认并继续」。
 * 预期：记录 resolved；git 历史恰一条补交提交，主题含「人工确认补交」与单号、paths 含候选文件；
 * porcelain 中候选文件不再脏。
 * 单号 BUG-20261127-004（EXPECT-01）。
 * 单号：BUG-20261127-004。 */
test('SC-B4-01 一次确认闭环且补交真实入库', async function test_SC_B4_01_一次确认闭环且补交真实入库(t) {
  const f = await f_openSupplementScene(t);
  // 基线：触发前 git 历史没有补交提交（只有收口 test 组提交）
  assert.equal(f_supplementCommits(f).length, 0, '触发前 git 历史不应有补交提交');
  // 输入：点一次「确认并继续」
  await f.page.locator('#confirmContinueBtn').click();
  await expect.poll(() => i_confirmRecord(f).state, { timeout: 20_000, message: 'SC-B4-01 一次确认闭环且补交真实入库：() => i_confirmRecord(f).state' }).toBe('resolved');
  // 预期 1：补交提交恰一条、主题合规、变更文件覆盖候选路径（独立 git 观测，非记录自证）
  const supp = f_supplementCommits(f);
  assert.equal(supp.length, 1, `git 历史应恰一条补交提交（实际 ${supp.length} 条）：${JSON.stringify(supp.map((c) => c.subject))}`);
  assert.equal(supp[0].subject, `fix: 人工确认补交 ${i_CONFIRM_ID}`, `补交提交主题应合规：${supp[0].subject}`);
  assert.ok(supp[0].paths.includes(f_PENDING_TEST), `补交提交变更文件应含候选文件：${JSON.stringify(supp[0].paths)}`);
  // 预期 2：候选文件入库后工作区转 clean（独立 git 观测）
  const porcelain = f.environment.git.i_run(['status', '--porcelain']).stdout;
  assert.ok(!porcelain.split('\n').some((line) => line.includes(f_PENDING_TEST)), `候选文件应已入库转 clean：${JSON.stringify(porcelain)}`);
  // 预期 3：确认成功反馈写入面板消息区（用户可见闭环反馈，文案按实际补交组数）
  await expect(f.page.locator('#confirmPanelMsg'), '面板应显示确认成功消息').toContainText('已确认恢复：补交 1 组提交，核验通过，队列已恢复', { timeout: 15_000 });
});

/**
 * 场景：EXPECT-02 核验通过且不泄漏程序内部报错——一次确认成功后「最近核验」为业务通过结论
 * （verify.ok=true、reasons 空、无 error 字段），页面与确认记录全文均不出现
 * 「summaryNote」「is not defined」「补交失败」等内部异常文字；事件留痕写实际补交组数。
 * 输入：同 SC-B4-01 的现场；【界面】点一次「确认并继续」。
 * 预期：面板「最近核验…通过」；记录 verify.ok=true 且 reasons 空数组；记录无 error 字段；
 * 页面正文与记录 JSON 均无内部报错哨兵文字；confirmed 事件文案含「1 组补交」与「核验通过」。
 * 单号 BUG-20261127-004（EXPECT-02）。
 * 单号：BUG-20261127-004。 */
test('SC-B4-02 核验通过且不泄漏内部报错', async function test_SC_B4_02_核验通过且不泄漏内部报错(t) {
  const f = await f_openSupplementScene(t);
  // 输入：点一次「确认并继续」
  await f.page.locator('#confirmContinueBtn').click();
  await expect.poll(() => i_confirmRecord(f).state, { timeout: 20_000, message: 'SC-B4-02 核验通过且不泄漏内部报错：() => i_confirmRecord(f).state' }).toBe('resolved');
  // 预期 1：核验结论为通过且无拒绝原因（业务结论，而非内部异常冒充）
  const rec = i_confirmRecord(f);
  assert.equal(rec.verify?.ok, true, `核验结论应为通过：${JSON.stringify(rec.verify).slice(0, 300)}`);
  assert.deepEqual(rec.verify?.reasons, [], `核验通过时不应有拒绝原因：${JSON.stringify(rec.verify?.reasons)}`);
  assert.equal(rec.error, undefined, `成功确认不应落 error 字段：${JSON.stringify(rec.error)}`);
  // 预期 2：面板「最近核验」显示通过（用户可见状态反馈）
  await expect(f.page.locator('#confirmForm .confirm-verify'), '面板应显示最近核验通过').toContainText('通过', { timeout: 15_000 });
  // 预期 3：内部报错哨兵——页面正文与确认记录全文不得出现变量名类内部异常文字（本 Bug 的原始现象）
  const bodyText = await f.page.locator('body').innerText();
  assert.ok(!bodyText.includes('summaryNote'), '页面正文不应出现内部变量名 summaryNote');
  assert.ok(!bodyText.includes('is not defined'), '页面正文不应出现 ReferenceError 文字 is not defined');
  assert.ok(!bodyText.includes('补交失败'), '确认成功后面板不应出现「补交失败」');
  const recText = JSON.stringify(rec);
  assert.ok(!recText.includes('summaryNote'), `确认记录不应含内部变量名：${recText.slice(0, 300)}`);
  assert.ok(!recText.includes('is not defined'), `确认记录不应含 ReferenceError 文字：${recText.slice(0, 300)}`);
  // 预期 4：事件留痕按实际补交组数写「确认并继续：<N> 组补交，核验通过，恢复队列」
  const confirmed = (rec.events || []).find((e) => e.kind === 'confirmed');
  assert.ok(confirmed, `resolved 记录应有 confirmed 事件：${JSON.stringify((rec.events || []).map((e) => e.kind))}`);
  assert.match(String(confirmed.note), /确认并继续：1 组补交，核验通过，恢复队列/, `confirmed 事件文案应含实际补交组数：${confirmed.note}`);
});

/**
 * 场景：EXPECT-03 补交记账三方一致——确认记录 supplement.commits、运行目录 auto-commit.json
 * 明细账本、git 历史三方提交号一致，且账本主记录（runtime/commits/runs）同步落盘。
 * 输入：同 SC-B4-01 的现场；【界面】点一次「确认并继续」。
 * 预期：确认记录补交提交号在 git 历史真实存在；auto-commit.json status=committed、commits 与
 * 记录一致、摘要含「人工确认补交」、autoForRun 指向确认运行号；主记录 run.json 存在且同单。
 * 单号 BUG-20261127-004（EXPECT-03）。
 * 单号：BUG-20261127-004。 */
test('SC-B4-03 补交记账三方一致', async function test_SC_B4_03_补交记账三方一致(t) {
  const f = await f_openSupplementScene(t);
  // 输入：点一次「确认并继续」
  await f.page.locator('#confirmContinueBtn').click();
  await expect.poll(() => i_confirmRecord(f).state, { timeout: 20_000, message: 'SC-B4-03 补交记账三方一致：() => i_confirmRecord(f).state' }).toBe('resolved');
  const rec = i_confirmRecord(f);
  // 预期 1：确认记录带补交提交且与 git 历史一致（独立观测交叉核对，不用同一字段自证）
  const recorded = rec.supplement?.commits || [];
  assert.ok(recorded.length >= 1, `resolved 记录应带补交提交：${JSON.stringify(rec.supplement)}`);
  const supp = f_supplementCommits(f);
  assert.equal(supp.length, recorded.length, `补交提交数应一致（git ${supp.length} vs 记录 ${recorded.length}）`);
  for (const c of recorded) {
    const hit = supp.find((g) => g.hash === c.hash);
    assert.ok(hit, `确认记录提交号 ${c.hash} 应在 git 历史真实存在：${JSON.stringify(supp.map((g) => g.hash))}`);
    assert.ok(String(hit.subject).includes('人工确认补交') && String(hit.subject).includes(i_CONFIRM_ID), `git 提交主题应含「人工确认补交」与单号：${hit.subject}`);
  }
  // 预期 2：运行目录明细账本已写入且 status=committed、commits 与记录一致（本 Bug 原始现象即账本未写）
  const ledgerPath = `${i_BOARD_ROOT}/runtime/dispatch/runs/${f_RUN_ID}/auto-commit.json`;
  assert.equal(f.environment.fs.exists(ledgerPath), true, `补交明细账本应落盘：${ledgerPath}`);
  const ledger = JSON.parse(f.environment.fs.readTextFile(ledgerPath));
  assert.equal(ledger.status, 'committed', `补交账本应记 committed：${JSON.stringify(ledger).slice(0, 300)}`);
  assert.equal(ledger.itemId, i_CONFIRM_ID, `账本应归属本单：${ledger.itemId}`);
  assert.equal(ledger.autoForRun, f_RUN_ID, `账本应指回确认运行号：${ledger.autoForRun}`);
  const ledgerHashes = (ledger.commits || []).map((c) => c.hash).sort();
  assert.deepEqual(ledgerHashes, recorded.map((c) => c.hash).sort(), `账本提交号应与确认记录一致：${JSON.stringify(ledgerHashes)} vs ${JSON.stringify(recorded.map((c) => c.hash))}`);
  assert.ok(String(ledger.summary || '').includes('人工确认补交'), `账本摘要应含「人工确认补交」：${ledger.summary}`);
  // 预期 3：提交账本主记录（runtime/commits/runs）同步落盘且同单（persisted 主记录，不只明细）
  const mainPath = `${i_BOARD_ROOT}/runtime/commits/runs/${ledger.runId}/run.json`;
  assert.equal(f.environment.fs.exists(mainPath), true, `提交账本主记录应落盘：${mainPath}`);
  const main = JSON.parse(f.environment.fs.readTextFile(mainPath));
  assert.equal(main.itemId, i_CONFIRM_ID, `主记录应归属本单：${main.itemId}`);
  assert.equal(main.phase, 'committed', `主记录应为 committed：${main.phase}`);
});
