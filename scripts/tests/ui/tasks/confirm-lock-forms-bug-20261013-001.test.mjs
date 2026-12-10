// BUG-20261013-001 挂起原因归类与授权补交按 index.lock 失败形态区分：浏览器黑盒用例
// （lite 链，真实页面 + 生产前后端，环境边界经 litenvi-node：内存 Git 独占索引锁真实复现
// 残留锁冲突、ps 用户命令替身供服务端持锁进程探测、git 故障注入模拟权限形态报错）。
// 覆盖面：权限形态归类与如实失败、权限报错叠加锁文件仍归权限类（EXPECT-01）；残留锁归类且
// 归类只读、进程探测不可用保守按瞬时且不清理（EXPECT-02）；确认并继续自动清理残留锁后补交
// 成功并留痕、清理后重试权限失败仍留痕、查看后出现活动 git 进程时不清理、重新核验不清理
//（EXPECT-03）；活动 git 进程持锁不清理不误删（EXPECT-04 + EXPECT-05 瞬时回归护栏）。
// 锁文件已消失的瞬时口径回归由 confirms.test.mjs SC-CONFIRM-12 承载，本文件不重复。
// 用例注释格式：用例上方一行「场景」；语句中「输入」标记输入；断言按「预期 1/2/…」逐条注释。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import { i_CONFIRM_ID, i_confirmRecord, i_openConfirmation } from '../../lib/confirms-util.mjs';
import { i_seedDevelopConfirm } from '../../lib/confirm-data.mjs';
import { i_BOARD_ROOT, i_PROJECT_ROOT } from '../../lib/lite-board.mjs';

const f_TASK = `/api/confirms/${i_CONFIRM_ID}/task`;
const f_LEDGER_FILE = `${i_BOARD_ROOT}/runtime/confirms/confirms.json`;
const f_CONFIRM_DOC = `${i_BOARD_ROOT}/runtime/confirms/confirmations/${i_CONFIRM_ID}.md`;
const f_LOCK_FILE = `${i_PROJECT_ROOT}/.git/index.lock`;
const f_LOCK_CONTENT = '模拟 git 进程被杀遗留的残留锁';
const f_IGNORE_FILE = `${i_PROJECT_ROOT}/.gitignore`;
// 初始未跟踪文件集（Git 夹具的初始状态，不等于确认候选集）：.gitignore 与 package.json 已在预留
// 快照中，src/feature.js 为预留后新增；哪些路径算候选由「预留快照 → 现在」的差集决定（见
// f_seedDevelopWorld 与 SC-LK-03，BUG-20261125-003）。
const f_DIRTY = ['?? .gitignore', '?? package.json', '?? src/feature.js'];
// 现场同款权限形态报错（BUG-20261013-001 Windows 现场，含 index.lock 字样但根因是权限）
const f_PERMISSION_FULL = "fatal: Unable to create 'C:/Users/Administrator/Documents/Codex/2026-08-04/https-winsmarthome-com/.git/index.lock': Permission denied";
// 残留锁 / 真并发共用形态报错（git 原文：File exists + 关键段完整保留）
const f_FILE_EXISTS_FULL = "error: could not lock config file .git/index.lock: File exists\n\nfatal: Unable to create '/mock/project/.git/index.lock': File exists.\n\nAnother git process seems to be running in this repository.";

// 任务端点最近一次响应的 task 视图（页面轮询自动读取，expect.poll 轮询语义）
const f_lastTask = (f) => {
  const rs = f.requests('GET', f_TASK);
  const last = rs.at(-1);
  return last?.serverResponse?.json?.task || null;
};

// 播种 git 失败现场：向确认账本写入完整原始报错（归类输入优先 error.full，口径同生产）
function f_seedConfirmError(env, full) {
  const ledger = JSON.parse(env.fs.readTextFile(f_LEDGER_FILE));
  ledger.items[i_CONFIRM_ID].error = { summary: '自动提交失败', full };
  env.fs.writeTextFile(f_LEDGER_FILE, JSON.stringify(ledger, null, 2));
}

// 进程列表替身：服务端持锁进程探测经 lite 子进程门面 spawn ps，stdout 即探测输入。
// gitLines 为空 = 无活动 git 进程；非空 = 每行一条活动 git 进程命令行。
function f_stubPs(gitLines = []) {
  const stdout = [...gitLines, '  999 node /mock/project/scripts/atb.mjs serve'].join('\n') + '\n';
  mgr.t_defineUserCommand('ps', {
    i_runSync: () => ({ status: 0, stdout, stderr: '' }),
    i_run(argv, ctx, child) {
      child.stdout.write(stdout);
      child.emit('exit', 0, null);
      child.emit('close', 0, null);
    },
  });
}

// 开发确认世界：在共用种子上覆写无测试脚本的 package.json（确认补交的测试复验按声明范围跳过）。
// 覆写使 package.json 内容相对预留快照发生变化，与预留后新增的 src/feature.js 同为确认候选；
// 种子写入的 .gitignore 预留前已脏且之后未变，按归因口径不是候选、面板不列、补交不提交
// （BUG-20261125-003）。
function f_seedDevelopWorld(fs) {
  i_seedDevelopConfirm(fs);
  fs.writeFileSync(`${i_PROJECT_ROOT}/package.json`, JSON.stringify({ name: 'mock-project', version: '0.0.0' }, null, 2) + '\n');
}

// 工作区状态（porcelain）的非空行清单：未跟踪路径形如「?? <路径>」
const f_statusLines = (f) => f.environment.git.i_run(['status', '--porcelain']).stdout.split('\n').filter(Boolean);

// 确认面板候选文件表当前列出的路径（页面可见的候选集合，排序后返回）
const f_candidateRows = async (f) => (await f.page.locator('#confirmForm td.cfile-path').allInnerTexts()).sort();

/**
 * 场景：权限形态（Permission denied 撞 index.lock）归类为权限/身份类且指引不承诺重试；
 * 人工确认后补交如实失败、保持挂起、无提交（重试无效形态不得谎称可重试）。
 * 输入：【文件】开发确认种子 + error.full 现场同款 Permission denied 报错 + 候选脏路径；
 * 【Git】确认并继续时注入 add 的 Permission denied 故障；【界面】打开面板读取归类条后确认。
 * 预期：归类条结论「权限/身份类，重试无效」、指引含「有权限身份」与「ACL」、无「可重试」承诺；
 * 继续后任务失败，面板提示确认未通过（补交失败），记录保持 waiting，无新提交。
 * 单号：BUG-20261013-001（EXPECT-01 正常 + 异常流程）。
 */
test('SC-LK-01 权限形态归类与如实失败', async function test_SC_LK_01_权限形态归类与如实失败(t) {
  // 输入：开发确认 + 权限形态完整报错（含 index.lock 字样，检验归类不得只看 index.lock）
  const f = await i_openConfirmation(t, 'develop', {
    gitChanges: f_DIRTY,
    seed(fs) { f_seedDevelopWorld(fs); },
    setup(env) { f_seedConfirmError(env, f_PERMISSION_FULL); },
  });
  // 预期 1：归类条归权限/身份类——结论与指引为 EXPECT-01 文案，整条不出现「可重试」承诺
  const bar = f.page.locator('.confirm-classify').first();
  await bar.waitFor({ state: 'visible' });
  assert.ok((await bar.innerText()).includes('git 身份无写入权限（权限/身份类，重试无效）'), `SC-LK-01 归类条应显示git 身份无写入权限（权限/身份类，重试无效），实际：${await bar.innerText()}`);
  await expect(bar, "SC-LK-01 权限形态归类与如实失败：bar").toContainText('有权限身份');
  await expect(bar, "SC-LK-01 权限形态归类与如实失败：bar").toContainText('ACL');
  await expect(bar, "SC-LK-01 权限形态归类与如实失败：bar").not.toContainText('可重试');
  // 基线：触发前无本单提交
  assert.equal(f.environment.git.i_log().length, 0, '触发前不应有本单提交');
  // 输入：注入 add 权限故障后点「确认并继续」（授权重试同样撞权限）
  const rmFault = mgr.command('git').t_inject({ subcommand: 'add', exit: 128, stderr: `${f_PERMISSION_FULL}\n` });
  try {
    await f.page.locator('#confirmContinueBtn').click();
    await expect.poll(() => f_lastTask(f)?.status, { timeout: 20_000, message: "SC-LK-01 权限形态归类与如实失败：() => f_lastTask(f)?.status" }).toBe('done');
  } finally { rmFault(); }
  // 预期 2：补交如实失败——任务结论不通过，面板保持挂起并给出补交失败原因
  const task = f_lastTask(f);
  assert.equal(task?.result?.ok, false, `权限形态授权重试应如实失败：${JSON.stringify(task?.result).slice(0, 300)}`);
  await expect(f.page.locator('#confirmPanelMsg'), "SC-LK-01 权限形态归类与如实失败：f.page.locator('#confirmPanelMsg')").toContainText('确认未通过，保持挂起');
  await expect(f.page.locator('#confirmPanelMsg'), "SC-LK-01 权限形态归类与如实失败：f.page.locator('#confirmPanelMsg')").toContainText('补交失败');
  // 预期 3：记录保持 waiting、无新提交（独立持久化事实，非仅界面回显）
  await expect.poll(() => i_confirmRecord(f).state, { timeout: 10_000, message: "SC-LK-01 权限形态归类与如实失败：() => i_confirmRecord(f).state" }).toBe('waiting');
  assert.equal(f.environment.git.i_log().length, 0, '权限形态重试不得产生提交');
});

/**
 * 场景：残留锁形态（File exists + 锁文件仍在 + 无活动 git 进程）归类为残留锁并给出处置指引；
 * 归类与探测只读，查看过程不删除锁文件（处置只发生在授权补交内）。
 * 输入：【文件】开发确认种子 + File exists 完整报错 + 仓库内残留锁文件；【命令】ps 替身
 * 返回无 git 进程的进程列表；【界面】打开任务页与确认面板读取归类条。
 * 预期：结论为「git 残留锁（上次 git 进程异常退出遗留，重试无效）」，指引含「自动清理」与
 * 「处置留痕」；整条不出现「可重试」；锁文件原样保留。
 * 单号：BUG-20261013-001（EXPECT-02 正常流程）。
 */
test('SC-LK-02 残留锁归类且归类只读', async function test_SC_LK_02_残留锁归类且归类只读(t) {
  // 输入：File exists 报错 + 残留锁文件 + 无活动 git 进程的进程列表
  const f = await i_openConfirmation(t, 'develop', {
    gitChanges: f_DIRTY,
    seed(fs) { f_seedDevelopWorld(fs); },
    setup(env) {
      f_seedConfirmError(env, f_FILE_EXISTS_FULL);
      env.fs.writeTextFile(f_LOCK_FILE, f_LOCK_CONTENT);
      f_stubPs([]);
    },
  });
  // 预期 1：归类条归残留锁——结论与处置指引为 EXPECT-02 文案，整条不出现「可重试」承诺
  const bar = f.page.locator('.confirm-classify').first();
  await bar.waitFor({ state: 'visible' });
  assert.ok((await bar.innerText()).includes('git 残留锁（上次 git 进程异常退出遗留，重试无效）'), `SC-LK-02 归类条应显示git 残留锁（上次 git 进程异常退出遗留，重试无效），实际：${await bar.innerText()}`);
  await expect(bar, "SC-LK-02 残留锁归类且归类只读：bar").toContainText('自动清理');
  await expect(bar, "SC-LK-02 残留锁归类且归类只读：bar").toContainText('处置留痕');
  await expect(bar, "SC-LK-02 残留锁归类且归类只读：bar").not.toContainText('可重试');
  // 预期 2：归类读取不得清理残留锁（锁内容原样，处置仅发生在授权补交内）
  assert.equal(f.environment.fs.exists(f_LOCK_FILE), true, '归类读取不得删除残留锁文件');
  assert.equal(f.environment.fs.readTextFile(f_LOCK_FILE), f_LOCK_CONTENT, '归类读取不得改写残留锁内容');
});

/**
 * 场景：人工「确认并继续」授权补交撞残留锁时，自动清理残留锁后重试补交成功并留痕，
 * 无需人工手动 rm；补交入库范围与候选归因口径一致——候选脏路径真实入库，预留前已脏且运行期
 * 未变的无关文件（.gitignore）不进候选、不入库、内容不变。
 * 输入：【文件】开发确认种子 + File exists 报错 + 残留锁文件 + 候选脏路径（package.json 无
 * 测试脚本、内容相对预留快照已变；src/feature.js 为预留后新增）+ 预留前已脏且未变的
 * .gitignore；【命令】ps 替身返回无 git 进程；【界面】读取候选文件表后点「确认并继续」。
 * 预期：任务 done 且结果 ok；记录 resolved；残留锁被清理；产生主题含「人工确认补交」与单号的
 * 真实提交、提交文件恰为候选路径（package.json、src/feature.js），.gitignore 仍未跟踪、不在
 * 任何提交里、内容不变；确认账本 events 新增 stale-lock-cleared 留痕事件（note 含
 * index.lock）；人读留痕文档含「残留锁」；面板回填「已确认恢复」。
 * 单号：BUG-20261013-001（EXPECT-03 正常流程）；入库范围口径 BUG-20261125-003。
 */
test('SC-LK-03 确认并继续自动清理残留锁后补交成功', async function test_SC_LK_03_确认并继续自动清理残留锁后补交成功(t) {
  // 输入：残留锁现场（报错 + 锁文件 + 无活动 git 进程）
  const f = await i_openConfirmation(t, 'develop', {
    gitChanges: f_DIRTY,
    seed(fs) { f_seedDevelopWorld(fs); },
    setup(env) {
      f_seedConfirmError(env, f_FILE_EXISTS_FULL);
      env.fs.writeTextFile(f_LOCK_FILE, f_LOCK_CONTENT);
      f_stubPs([]);
    },
  });
  // 基线：待确认挂起、锁在、无本单提交
  assert.equal(i_confirmRecord(f).state, 'waiting', '基线应为待确认挂起');
  assert.equal(f.environment.fs.exists(f_LOCK_FILE), true, '基线残留锁应存在');
  assert.equal(f.environment.git.i_log().length, 0, '基线应无本单提交');
  // 基线：两个候选路径与预留前已脏的 .gitignore 均为未跟踪；候选文件表只列两个候选路径
  const ignoreBefore = f.environment.fs.readTextFile(f_IGNORE_FILE);
  const statusBefore = f_statusLines(f);
  assert.deepEqual(statusBefore, ['?? .gitignore', '?? package.json', '?? src/feature.js'], `基线未跟踪清单应恰为 .gitignore、package.json、src/feature.js（实际：${JSON.stringify(statusBefore)}）`);
  const rowsBefore = await f_candidateRows(f);
  assert.deepEqual(rowsBefore, ['package.json', 'src/feature.js'], `基线候选文件表应只列 package.json 与 src/feature.js，不含预留前已脏且未变的 .gitignore（实际：${JSON.stringify(rowsBefore)}）`);
  // 输入：人工授权——点「确认并继续」
  await f.page.locator('#confirmContinueBtn').click();
  await expect.poll(() => f_lastTask(f)?.status, { timeout: 30_000, message: "SC-LK-03 确认并继续自动清理残留锁后补交成功：() => f_lastTask(f)?.status" }).toBe('done');
  // 预期 2：清理后重试补交成功——任务结论 ok、记录 resolved
  const task = f_lastTask(f);
  assert.equal(task?.result?.ok, true, `清理残留锁后补交应成功：${JSON.stringify(task?.result).slice(0, 300)}`);
  await expect.poll(() => i_confirmRecord(f).state, { timeout: 10_000, message: "SC-LK-03 确认并继续自动清理残留锁后补交成功：() => i_confirmRecord(f).state" }).toBe('resolved');
  // 预期 3：残留锁被清理（处置只针对 .git/index.lock 单一路径）
  assert.equal(f.environment.fs.exists(f_LOCK_FILE), false, '补交成功后残留锁应被清理');
  // 预期 4：真实补交落库——主题含「人工确认补交」与单号，提交文件恰为两个候选路径
  const commits = f.environment.git.i_log();
  assert.ok(commits.length >= 1, `应产生本单补交提交（实际 ${commits.length}）`);
  const supplement = commits.filter((c) => c.subject.includes('人工确认补交') && c.subject.includes(i_CONFIRM_ID));
  assert.equal(supplement.length, 1, `应恰有一个主题含人工确认补交与单号的提交（实际 ${supplement.length}）：${JSON.stringify(commits.map((c) => c.subject))}`);
  assert.deepEqual([...supplement[0].paths].sort(), ['package.json', 'src/feature.js'], `补交提交的文件应恰为候选路径 package.json 与 src/feature.js（实际：${JSON.stringify(supplement[0].paths)}）`);
  // 预期 5：候选脏路径全部入库；预留前已脏且运行期未变的 .gitignore 与本单无关——不进候选、
  // 不被任何提交卷入、内容不变（归因口径：预留快照以来无变化的非看板路径不计入）
  const statusAfter = f_statusLines(f);
  assert.doesNotMatch(statusAfter.join('\n'), /\?\? (?:package\.json|src\/feature\.js)/, '候选脏路径应全部入库');
  assert.deepEqual(statusAfter, ['?? .gitignore'], `补交后未跟踪清单应只剩 .gitignore（实际：${JSON.stringify(statusAfter)}）`);
  assert.ok(commits.every((c) => !c.paths.includes('.gitignore')), `.gitignore 不得出现在任何补交提交里（实际提交文件：${JSON.stringify(commits.map((c) => c.paths))}）`);
  assert.equal(f.environment.git.i_isCommitted('.gitignore'), false, '.gitignore 预留前已脏且运行期未变，不得被补交提交');
  assert.equal(f.environment.fs.readTextFile(f_IGNORE_FILE), ignoreBefore, '补交不得改动 .gitignore 内容');
  // 预期 6：处置留痕——确认账本 events 恰一条清理事件且注明锁对象；人读留痕文档含「残留锁」
  const cleared = (i_confirmRecord(f).events || []).filter((e) => e.kind === 'stale-lock-cleared');
  assert.equal(cleared.length, 1, `应恰一条残留锁清理留痕事件（实际 ${cleared.length}）`);
  assert.match(String(cleared[0]?.note || ''), /index\.lock/, '清理事件应注明锁对象 index.lock');
  await expect.poll(() => f.environment.fs.exists(f_CONFIRM_DOC), { timeout: 10_000, message: "SC-LK-03 确认并继续自动清理残留锁后补交成功：() => f.environment.fs.exists(f_CONFIRM_DOC)" }).toBe(true);
  assert.match(f.environment.fs.readTextFile(f_CONFIRM_DOC), /残留锁/, '人读留痕文档应记录残留锁处置');
  // 预期 1：归类条归残留锁（处置后仍保留形态说明，口径同 EXPECT-02）
  const bar = f.page.locator('.confirm-classify').first();
  await expect(bar, "SC-LK-03 确认并继续自动清理残留锁后补交成功：bar").toContainText('git 残留锁（上次 git 进程异常退出遗留，重试无效）', { timeout: 10_000 });
  // 预期 7：面板回填恢复结论（补交 N 组提交）
  await expect(f.page.locator('#confirmPanelMsg'), "SC-LK-03 确认并继续自动清理残留锁后补交成功：f.page.locator('#confirmPanelMsg')").toContainText('已确认恢复');
});

/**
 * 场景：进程列表显示有活动 git 进程持锁（真并发形态）时，归类维持现行瞬时口径，
 * 授权补交不清理、不误删活动锁，如实失败保持挂起——修复前后均应成立的回归护栏。
 * 输入：【文件】开发确认种子 + File exists 报错 + 锁文件；【命令】ps 替身返回一条活动
 * git add 进程；【界面】读取归类条后点「确认并继续」。
 * 预期：归类条为「git 索引被并发进程占用（瞬时冲突，可重试）」且不出现「残留锁」；补交如实
 * 失败（File exists）；记录保持 waiting；锁文件原样保留；无新提交。
 * 单号：BUG-20261013-001（EXPECT-04 第一条 + EXPECT-05 瞬时回归）。
 */
test('SC-LK-04 活动git进程持锁时不清理不误删', async function test_SC_LK_04_活动git进程持锁时不清理不误删(t) {
  // 输入：锁文件存在但进程列表显示 git add 进程仍在运行（真并发窗口）
  const f = await i_openConfirmation(t, 'develop', {
    gitChanges: f_DIRTY,
    seed(fs) { f_seedDevelopWorld(fs); },
    setup(env) {
      f_seedConfirmError(env, f_FILE_EXISTS_FULL);
      env.fs.writeTextFile(f_LOCK_FILE, f_LOCK_CONTENT);
      f_stubPs(['  512 ttys000 git add -A -- src/feature.js']);
    },
  });
  // 预期 1：归类维持现行瞬时口径——不因锁文件存在而宣称残留锁
  const bar = f.page.locator('.confirm-classify').first();
  await expect(bar, "SC-LK-04 活动git进程持锁时不清理不误删：bar").toContainText('git 索引被并发进程占用（瞬时冲突，可重试）', { timeout: 10_000 });
  await expect(bar, "SC-LK-04 活动git进程持锁时不清理不误删：bar").not.toContainText('残留锁');
  // 基线：无本单提交
  assert.equal(f.environment.git.i_log().length, 0, '触发前不应有本单提交');
  // 输入：点「确认并继续」（授权重试在活动持锁窗口内）
  await f.page.locator('#confirmContinueBtn').click();
  await expect.poll(() => f_lastTask(f)?.status, { timeout: 20_000, message: "SC-LK-04 活动git进程持锁时不清理不误删：() => f_lastTask(f)?.status" }).toBe('done');
  // 预期 2：补交如实失败、保持挂起
  const task = f_lastTask(f);
  assert.equal(task?.result?.ok, false, `活动持锁时补交应如实失败：${JSON.stringify(task?.result).slice(0, 300)}`);
  await expect.poll(() => i_confirmRecord(f).state, { timeout: 10_000, message: "SC-LK-04 活动git进程持锁时不清理不误删：() => i_confirmRecord(f).state" }).toBe('waiting');
  // 预期 3：锁原样保留（绝不误删活动持锁）、无新提交
  assert.equal(f.environment.fs.exists(f_LOCK_FILE), true, '活动持锁窗口内不得清理锁文件');
  assert.equal(f.environment.fs.readTextFile(f_LOCK_FILE), f_LOCK_CONTENT, '锁内容不得被改写');
  assert.equal(f.environment.git.i_log().length, 0, '活动持锁时不得产生提交');
});

/**
 * 场景：进程探测不可用（无 ps 命令，探测失败）时保守按瞬时口径呈现，授权补交不清理锁
 * ——探测不明绝不宣称残留锁、绝不触发清理的安全护栏，修复前后均应成立。
 * 输入：【文件】开发确认种子 + File exists 报错 + 残留锁文件；【命令】不定义 ps（内存世界
 * spawn 即失败）；【界面】读取归类条后点「确认并继续」。
 * 预期：归类条为瞬时口径且不出现「残留锁」；补交如实失败保持挂起；锁文件原样保留；无新提交。
 * 单号：BUG-20261013-001（EXPECT-02 异常流程 + EXPECT-04 第二条）。
 */
test('SC-LK-05 进程探测不可用时保守按瞬时且不清理', async function test_SC_LK_05_进程探测不可用时保守按瞬时且不清理(t) {
  // 输入：锁文件存在且无 ps 命令（探测不可判定）
  const f = await i_openConfirmation(t, 'develop', {
    gitChanges: f_DIRTY,
    seed(fs) { f_seedDevelopWorld(fs); },
    setup(env) {
      f_seedConfirmError(env, f_FILE_EXISTS_FULL);
      env.fs.writeTextFile(f_LOCK_FILE, f_LOCK_CONTENT);
    },
  });
  // 预期 1：探测不可用时保守按瞬时口径——不宣称残留锁
  const bar = f.page.locator('.confirm-classify').first();
  await expect(bar, "SC-LK-05 进程探测不可用时保守按瞬时且不清理：bar").toContainText('git 索引被并发进程占用（瞬时冲突，可重试）', { timeout: 10_000 });
  await expect(bar, "SC-LK-05 进程探测不可用时保守按瞬时且不清理：bar").not.toContainText('残留锁');
  // 输入：点「确认并继续」
  await f.page.locator('#confirmContinueBtn').click();
  await expect.poll(() => f_lastTask(f)?.status, { timeout: 20_000, message: "SC-LK-05 进程探测不可用时保守按瞬时且不清理：() => f_lastTask(f)?.status" }).toBe('done');
  // 预期 2：补交如实失败、保持挂起
  const task = f_lastTask(f);
  assert.equal(task?.result?.ok, false, `探测不可用时补交应如实失败：${JSON.stringify(task?.result).slice(0, 300)}`);
  await expect.poll(() => i_confirmRecord(f).state, { timeout: 10_000, message: "SC-LK-05 进程探测不可用时保守按瞬时且不清理：() => i_confirmRecord(f).state" }).toBe('waiting');
  // 预期 3：探测不明绝不清理——锁原样保留、无新提交
  assert.equal(f.environment.fs.exists(f_LOCK_FILE), true, '探测不可判定时不得清理锁文件');
  assert.equal(f.environment.git.i_log().length, 0, '探测不可判定时不得产生提交');
});

/**
 * 场景：残留锁清理成功后，重试补交又遇权限失败，清理事件仍须保存，确认保持挂起。
 * 输入：【文件】waiting 开发确认、残留锁和候选变更；【命令】ps 无 git 进程；
 * Git 有锁时执行内置命令，清理后写命令返回 Permission denied；【界面】点击确认并继续。
 * 预期：任务失败、锁已移除、无新提交、确认仍 waiting，账本及人读文档均保留清理记录。
 * 单号：BUG-20261013-001（EXPECT-03 异常流程）。
 */
test('SC-LK-06 清理后重试权限失败仍留痕', async function test_SC_LK_06_清理后重试权限失败仍留痕(t) {
  // 输入：真实残留锁阻断首次补交，进程列表显示无活动 git。
  const f = await i_openConfirmation(t, 'develop', {
    gitChanges: f_DIRTY,
    seed(fs) { f_seedDevelopWorld(fs); },
    setup(env) {
      f_seedConfirmError(env, f_FILE_EXISTS_FULL);
      env.fs.writeTextFile(f_LOCK_FILE, f_LOCK_CONTENT);
      f_stubPs([]);
    },
  });
  assert.equal(i_confirmRecord(f).state, 'waiting', '操作前确认应待处理');
  assert.equal(f.environment.fs.readTextFile(f_LOCK_FILE), f_LOCK_CONTENT, '操作前锁内容应完整');
  assert.equal(f.environment.git.i_log().length, 0, '操作前不得有补交提交');
  const git = mgr.command('git');
  // 输入：只改变外部 Git 写命令的错误；锁未被业务清理时仍运行内置 Git，不替代补交流程。
  git.t_onRun((call, runBuiltin) => {
    if (call.argv.includes('add') && !f.environment.fs.exists(f_LOCK_FILE))
      return { status: 128, stdout: '', stderr: f_PERMISSION_FULL + '\n' };
    return runBuiltin();
  });
  try {
    await f.page.locator('#confirmContinueBtn').click();
    await expect.poll(() => f_lastTask(f)?.status, { timeout: 20_000, message: '清理后重试失败任务应结束' }).toBe('done');
  } finally { git.t_onRun(null); }
  // 预期 1：补交不能伪装成功，且清理确实发生。
  assert.equal(f_lastTask(f)?.result?.ok, false, '重试权限失败应保持失败结果');
  assert.equal(f.environment.fs.exists(f_LOCK_FILE), false, '应先清理残留锁，再遇到权限失败');
  assert.equal(i_confirmRecord(f).state, 'waiting', '权限未修复时确认仍应挂起');
  assert.equal(f.environment.git.i_log().length, 0, '权限失败不得生成提交');
  // 预期 2：失败不能丢掉已经发生的清理事件。
  const cleared = (i_confirmRecord(f).events || []).filter(event => event.kind === 'stale-lock-cleared');
  assert.equal(cleared.length, 1, '清理后失败仍应保存恰一条清理事件');
  assert.match(String(cleared[0]?.note || ''), /index\.lock/, '清理事件须标明锁对象');
  assert.match(f.environment.fs.readTextFile(f_CONFIRM_DOC), /残留锁/, '人读留痕应保留清理事实');
  await expect(f.page.locator('#confirmPanelMsg'), '补交失败信息应保留权限原因').toContainText('Permission denied');
});

/**
 * 场景：权限形态报错叠加「锁文件当前存在、无活动 git 进程」的锁状态——单看锁状态像残留锁，
 * 但报错文本里的 Permission denied 才是根因：归类必须以报错文本为准（权限/身份类优先于
 * 残留锁），任务页卡片与确认面板两处归类条结论一致；权限形态不触发清理，查看不改现场。
 * 输入：【文件】开发确认种子 + error.full 现场同款 Permission denied 报错 + 仓库内残留锁
 * 文件；【命令】ps 替身返回无 git 进程的进程列表；【界面】打开任务页与确认面板读取全部
 * 归类条。
 * 预期：每处归类条结论均为「git 身份无写入权限（权限/身份类，重试无效）」、指引含「ACL」，
 * 不出现「残留锁」与「可重试」；锁文件存在且内容不变。
 * 单号：BUG-20261013-001（EXPECT-01 正常流程：无论当前锁文件是否存在均归权限/身份类）。
 */
test('SC-LK-07 权限报错叠加锁文件仍归权限类', async function test_SC_LK_07_权限报错叠加锁文件仍归权限类(t) {
  // 输入：权限形态报错 + 当前存在的锁文件 + 无活动 git 进程（锁状态单看像残留锁）
  const f = await i_openConfirmation(t, 'develop', {
    gitChanges: f_DIRTY,
    seed(fs) { f_seedDevelopWorld(fs); },
    setup(env) {
      f_seedConfirmError(env, f_PERMISSION_FULL);
      env.fs.writeTextFile(f_LOCK_FILE, f_LOCK_CONTENT);
      f_stubPs([]);
    },
  });
  // 输入（续）：等卡片与面板两处归类条都呈现后一次读齐（面板内容晚于卡片到达）
  const bars = f.page.locator('.confirm-classify');
  await expect(bars.nth(1), "SC-LK-07 权限报错叠加锁文件仍归权限类：bars.nth(1)").toBeVisible();
  const texts = await bars.allInnerTexts();
  // 预期 1：任务页卡片与确认面板两处归类条齐全（各处口径一致才逐处核对）
  assert.ok(texts.length >= 2, `SC-LK-07 应呈现任务页卡片与确认面板两处归类条（实际 ${texts.length} 处）`);
  // 预期 2：每处均归权限/身份类——不因锁文件存在而误归残留锁，且不出现「可重试」承诺
  for (const [index, text] of texts.entries()) {
    assert.ok(text.includes('git 身份无写入权限（权限/身份类，重试无效）'), `SC-LK-07 第 ${index + 1} 处归类条应显示git 身份无写入权限（权限/身份类，重试无效），实际：${text}`);
    assert.ok(text.includes('ACL'), `SC-LK-07 第 ${index + 1} 处归类条指引应含「ACL」，实际：${text}`);
    assert.ok(!text.includes('残留锁'), `SC-LK-07 第 ${index + 1} 处归类条不得误归残留锁，实际：${text}`);
    assert.ok(!text.includes('可重试'), `SC-LK-07 第 ${index + 1} 处归类条不得出现「可重试」承诺，实际：${text}`);
  }
  // 预期 3：权限形态只归类不处置——查看后锁文件存在且内容不变
  assert.equal(f.environment.fs.exists(f_LOCK_FILE), true, 'SC-LK-07 权限形态查看不得删除锁文件');
  assert.equal(f.environment.fs.readTextFile(f_LOCK_FILE), f_LOCK_CONTENT, 'SC-LK-07 权限形态查看不得改写锁文件内容');
});

/**
 * 场景：人工查看归类条时无活动 git 进程（呈现残留锁），点击「确认并继续」之前出现活动的
 * git 进程——清理必须以处置当刻的探测为准，不得沿用查看时的结论：不清理、不误删，补交
 * 如实失败保持挂起。
 * 输入：【文件】开发确认种子 + File exists 报错 + 残留锁文件；【命令】ps 替身先返回无
 * git 进程，查看后改为返回一条活动 git add 进程；【界面】读取归类条后点「确认并继续」。
 * 预期：查看时归类条为残留锁；确认后补交如实失败、记录保持 waiting；锁文件原样保留；
 * 无新提交；未发生清理故不产生 stale-lock-cleared 留痕事件。
 * 单号：BUG-20261013-001（EXPECT-03 异常流程：清理前一刻探测到有活动 git 进程则不清理）。
 */
test('SC-LK-08 查看后出现活动git进程时不清理', async function test_SC_LK_08_查看后出现活动git进程时不清理(t) {
  // 输入：残留锁现场（报错 + 锁文件 + 无活动 git 进程）
  const f = await i_openConfirmation(t, 'develop', {
    gitChanges: f_DIRTY,
    seed(fs) { f_seedDevelopWorld(fs); },
    setup(env) {
      f_seedConfirmError(env, f_FILE_EXISTS_FULL);
      env.fs.writeTextFile(f_LOCK_FILE, f_LOCK_CONTENT);
      f_stubPs([]);
    },
  });
  // 预期 1：查看时无活动 git 进程——归类条为残留锁
  const bar = f.page.locator('.confirm-classify').first();
  await bar.waitFor({ state: 'visible' });
  assert.ok((await bar.innerText()).includes('git 残留锁（上次 git 进程异常退出遗留，重试无效）'), `SC-LK-08 查看时归类条应显示git 残留锁（上次 git 进程异常退出遗留，重试无效），实际：${await bar.innerText()}`);
  // 基线：无本单提交、无清理留痕
  assert.equal(f.environment.git.i_log().length, 0, '触发前不应有本单提交');
  assert.equal((i_confirmRecord(f).events || []).filter((e) => e.kind === 'stale-lock-cleared').length, 0, '触发前不应有清理留痕事件');
  // 输入：查看之后、确认之前，进程列表出现活动的 git 进程（并发窗口落在处置当刻）
  f_stubPs(['  512 ttys000 git add -A -- src/feature.js']);
  await f.page.locator('#confirmContinueBtn').click();
  await expect.poll(() => f_lastTask(f)?.status, { timeout: 20_000, message: "SC-LK-08 查看后出现活动git进程时不清理：() => f_lastTask(f)?.status" }).toBe('done');
  // 预期 2：补交如实失败、保持挂起
  const task = f_lastTask(f);
  assert.equal(task?.result?.ok, false, `SC-LK-08 处置当刻有活动 git 进程时补交应如实失败：${JSON.stringify(task?.result).slice(0, 300)}`);
  await expect.poll(() => i_confirmRecord(f).state, { timeout: 10_000, message: "SC-LK-08 查看后出现活动git进程时不清理：() => i_confirmRecord(f).state" }).toBe('waiting');
  // 预期 3：处置当刻探测到活动 git 进程——不清理（锁原样保留）、无新提交、无清理留痕
  assert.equal(f.environment.fs.exists(f_LOCK_FILE), true, 'SC-LK-08 处置当刻有活动 git 进程时不得清理锁文件');
  assert.equal(f.environment.fs.readTextFile(f_LOCK_FILE), f_LOCK_CONTENT, 'SC-LK-08 处置当刻有活动 git 进程时不得改写锁内容');
  assert.equal(f.environment.git.i_log().length, 0, 'SC-LK-08 处置当刻有活动 git 进程时不得产生提交');
  assert.equal((i_confirmRecord(f).events || []).filter((e) => e.kind === 'stale-lock-cleared').length, 0, 'SC-LK-08 未发生清理不得产生清理留痕事件');
});

/**
 * 场景：「重新核验」是未授权的只读路径（按钮提示「只检查不改现场」）——即使此刻锁文件存在
 * 且无活动 git 进程，重新核验也不得清理残留锁；处置只发生在「确认并继续」的授权补交内
 * ——修复前后均应成立的回归护栏。
 * 输入：【文件】开发确认种子 + File exists 报错 + 残留锁文件；【命令】ps 替身返回无 git
 * 进程；【界面】点「重新核验」。
 * 预期：核验任务结束且不改现场——锁文件原样保留、无新提交、记录保持 waiting、无清理留痕事件。
 * 单号：BUG-20261013-001（EXPECT-03 不改变的行为：未授权路径不自动清理）。
 */
test('SC-LK-09 重新核验不清理残留锁', async function test_SC_LK_09_重新核验不清理残留锁(t) {
  // 输入：残留锁现场（报错 + 锁文件 + 无活动 git 进程）
  const f = await i_openConfirmation(t, 'develop', {
    gitChanges: f_DIRTY,
    seed(fs) { f_seedDevelopWorld(fs); },
    setup(env) {
      f_seedConfirmError(env, f_FILE_EXISTS_FULL);
      env.fs.writeTextFile(f_LOCK_FILE, f_LOCK_CONTENT);
      f_stubPs([]);
    },
  });
  // 基线：锁在、无本单提交
  assert.equal(f.environment.fs.exists(f_LOCK_FILE), true, '基线残留锁应存在');
  assert.equal(f.environment.git.i_log().length, 0, '基线应无本单提交');
  // 输入：点「重新核验」（未授权的只读核验路径）
  await f.page.locator('#confirmVerifyBtn').click();
  await expect.poll(() => f_lastTask(f)?.status, { timeout: 20_000, message: "SC-LK-09 重新核验不清理残留锁：() => f_lastTask(f)?.status" }).toBe('done');
  // 预期 1：重新核验只检查不改现场——锁文件原样保留
  assert.equal(f.environment.fs.exists(f_LOCK_FILE), true, 'SC-LK-09 重新核验不得清理残留锁文件');
  assert.equal(f.environment.fs.readTextFile(f_LOCK_FILE), f_LOCK_CONTENT, 'SC-LK-09 重新核验不得改写残留锁内容');
  // 预期 2：核验不补交、不改变挂起状态——无新提交、记录保持 waiting、无清理留痕事件
  assert.equal(f.environment.git.i_log().length, 0, 'SC-LK-09 重新核验不得产生提交');
  assert.equal(i_confirmRecord(f).state, 'waiting', 'SC-LK-09 重新核验后确认应保持挂起');
  assert.equal((i_confirmRecord(f).events || []).filter((e) => e.kind === 'stale-lock-cleared').length, 0, 'SC-LK-09 重新核验未发生清理不得产生清理留痕事件');
});
