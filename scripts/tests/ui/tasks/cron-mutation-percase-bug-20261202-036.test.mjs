// BUG-20261202-036：变异测试按文件判定——文件里一条断言失败就让整份文件当场「已验证」，
// 同文件里跑绿的用例不再复跑、不提 Bug，被一条失败掩护掉；Bug 也只按第一条跑绿用例名提单与
// 去重，同名用例无法区分。本文件验证按用例逐条判定与留痕：复跑由未定案的跑绿用例决定、逐条结论、
// 逐条提 Bug、同名用例按识别键区分、运行详情按用例逐条显示（REQ-20261127-001 判定口径的落地）。

// 时钟遮蔽注入（仅 cron-tasks.mjs；与 cron-mutation-req-20261127-001 同一装配）
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { after, test } from 'node:test';
import { expect } from '@playwright/test';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import liteTimer from 'litenvi-node/lite-timer.mjs';
import { i_BOARD_ROOT, i_PROJECT_ROOT, i_boardData, i_clipboard, i_item, i_openBoard } from '../../lib/lite-board.mjs';

const f_CRON_MODULE = new URL('../../../lib/cron-tasks.mjs', import.meta.url).href;
const f_timerPrepend = `import { setTimeout, clearTimeout, setInterval, clearInterval, Date } from ${JSON.stringify(import.meta.resolve('litenvi-node/lite-timer.mjs'))};\n`;
register('data:text/javascript,' + encodeURIComponent(`
export async function load(url, context, next) {
  const result = await next(url, context);
  if (url === ${JSON.stringify(f_CRON_MODULE)}) return { ...result, source: ${JSON.stringify(f_timerPrepend)} + new TextDecoder().decode(typeof result.source === 'string' ? new TextEncoder().encode(result.source) : result.source) };
  return result;
}`), { parentURL: import.meta.url });

const f_originalTick = process.env.ATB_CRON_TICK_MS;
after(() => {
  if (f_originalTick === undefined) delete process.env.ATB_CRON_TICK_MS; else process.env.ATB_CRON_TICK_MS = f_originalTick;
});
process.env.ATB_CRON_TICK_MS = '100';

const f_CASE = 'scripts/tests/sort-req-20261031-001.test.mjs';
const f_RUNS = i_BOARD_ROOT + '/runtime/cron/runs.json';
const f_BUGS = i_BOARD_ROOT + '/data/bugs';
const f_KEY_PREFIX = '- 用例识别键：';
const f_tail = (lines) => `TAP version 13\n${lines.join('\n')}\n# tests ${lines.length}\n# pass ${lines.filter((line) => line.startsWith('ok')).length}\n# fail ${lines.filter((line) => line.startsWith('not ok')).length}\n`;
const f_fail = (no, name) => `not ok ${no} - ${name}\n  ---\n  code: ERR_ASSERTION\n  ...`;
const f_ok = (no, name) => `ok ${no} - ${name}`;
// 全绿 TAP（甲/乙/丙三条用例）
const f_TAP_ALL_OK = f_tail([f_ok(1, '案甲'), f_ok(2, '案乙'), f_ok(3, '案丙')]);
// 甲断言失败、乙丙通过的 TAP
const f_TAP_A_FAIL = f_tail([f_fail(1, '案甲'), f_ok(2, '案乙'), f_ok(3, '案丙')]);
// 甲乙都断言失败的 TAP
const f_TAP_AB_FAIL = f_tail([f_fail(1, '案甲'), f_fail(2, '案乙')]);
// 只有甲一条结果的 TAP（乙、丙在后续轮次没有产出结果）
const f_TAP_ONLY_A = f_tail([f_ok(1, '案甲')]);
// 乙通过 + 两条同名「案同」通过的 TAP
const f_TAP_SAME_NAME = f_tail([f_ok(1, '案乙'), f_ok(2, '案同'), f_ok(3, '案同')]);
// 甲断言失败 + 乙通过 + 两条同名「案同」通过的 TAP（运行详情界面场景）
const f_TAP_UI = f_tail([f_fail(1, '案甲'), f_ok(2, '案乙'), f_ok(3, '案同'), f_ok(4, '案同')]);

function f_git(git, args) {
  const result = git.i_run(args);
  if (result.status !== 0) throw new Error('内存 Git 装配失败：' + result.stderr);
  return result.stdout.trim();
}

/** 装配：基线后被点名用例文件以 test: 提交合入 dev（文件单号 REQ-20261031-001，窗口内另有
 * REQ-20261101-003 的 feat 实现提交满足窗口实现核查），推进 24 小时触发「昨日集成核验」；
 * node --test 按轮次返回 taps 序列（超出后重复最后一个）。 */
async function f_fixture(t, taps) {
  const baselineTime = Date.parse('2026-11-24T15:59:00Z');
  liteTimer.t_mock({ now: baselineTime });
  t.after(() => liteTimer.t_unmock());
  const f = await i_openBoard(t, i_boardData({
    items: [i_item(3, { id: 'REQ-20261101-003', title: '排序校验', status: 'done' })],
    gitChanges: ['?? ' + f_CASE, '?? scripts/lib/req-20261101-003-helper.mjs'],
    setup: async ({ git }) => {
      f_git(git, ['switch', '-c', 'helper']);
      f_git(git, ['add', f_CASE]);
      f_git(git, ['commit', '-m', 'test: 新增排序用例 REQ-20261031-001']);
      f_git(git, ['add', 'scripts/lib/req-20261101-003-helper.mjs']);
      f_git(git, ['commit', '-m', 'feat: 排序实现调整 REQ-20261101-003']);
      await liteTimer.t_advanceMs(120_000);
      f_git(git, ['switch', 'dev']);
      f_git(git, ['merge', '--ff-only', 'helper']);
      await liteTimer.t_advanceMs(24 * 60 * 60 * 1000);
      mgr.t_defineUserCommand('npm', {
        i_run(_argv, _ctx, proc) {
          proc.stdout.write('TAP version 13\nok 1 - 全量占位\n# tests 1\n# pass 1\n# fail 0\n');
          proc.emit('exit', 0, null);
          proc.emit('close', 0, null);
        },
      });
      let round = 0;
      const node = mgr.command('node');
      node.t_onRun(call => {
        if (!call.argv.includes('--test')) return undefined;
        const tap = taps[Math.min(round, taps.length - 1)];
        round += 1;
        return { status: 0, stdout: tap, stderr: '' };
      });
      t.after(() => node.t_onRun(null));
    },
  }));
  return f;
}

/** 触发定时运行（count = 账本里应有的终态条数；已有记录时再推进一分钟触发新的一轮），
 * 轮询到账本终态条数达标后返回最新一条运行记录。 */
async function f_run(f, count) {
  if (count === 1) {
    const endpoint = '/api/cron-tasks?project=' + encodeURIComponent(i_PROJECT_ROOT);
    const response = await f.environment.http.request('POST', endpoint, { name: '昨日集成核验', cron: '* * * * *', enabled: true, timezone: 'Asia/Shanghai' });
    if (![200, 201].includes(response.status)) throw new Error('定时任务无法创建：' + response.status);
  }
  await liteTimer.t_advanceMs(61_000);
  const runs = () => f.environment.fs.exists(f_RUNS) ? JSON.parse(f.environment.fs.readTextFile(f_RUNS)).runs : [];
  const finished = () => runs().filter(entry => entry.status !== 'running').length;
  await expect.poll(finished, { timeout: 30_000, message: '到期后应写入定时运行终态' }).toBe(count);
  return runs()[0];
}

/** 读取：被点名文件在变异账本里的条目（装配读取，不做断言） */
function f_resultOf(run) {
  return (run.mutation?.results ?? []).find(entry => entry.file === f_CASE);
}

/** 读取：自动提单的 Bug 编号（升序）与各 Bug 的 README 原文 */
function f_bugs(f) {
  const ids = f.environment.fs.listDir(f_BUGS).filter(name => name.startsWith('BUG-')).sort();
  const readmes = Object.fromEntries(ids.map(id => [id, f.environment.fs.readTextFile(f_BUGS + '/' + id + '/README.md')]));
  return { ids, readmes };
}

/** 读取：Bug README 里登记的用例识别键（未登记返回空串） */
function f_keyOf(readme) {
  const line = readme.split('\n').find(item => item.startsWith(f_KEY_PREFIX));
  return line ? line.slice(f_KEY_PREFIX.length).trim() : '';
}

/** 场景：被点名文件里案甲每轮断言失败，案乙/案丙每轮通过（同一轮内红绿并存）。
 * 输入：【TAP】三轮均为 甲 fail + 乙丙 ok。
 * 预期：只要还有未定案的跑绿用例就继续复跑，跑满三轮；案乙/案丙各判稳定跑绿并各自提一条 Bug
 * （不被案甲掩护）；案甲判断言失败（没问题）；文件与整轮运行都按「存在跑绿用例」判失败。
 * 单号：BUG-20261202-036。 */
test('SC-C01 红绿混合文件跑满三轮且跑绿用例各自提 Bug', async function testMixedFileStillRerunsAndFilesBugs(t) {
  const f = await f_fixture(t, [f_TAP_A_FAIL]);
  const run = await f_run(f, 1);
  const result = f_resultOf(run);
  assert.ok(result, `被点名文件应有判定结果，实际：${JSON.stringify(run.mutation?.results)}`);
  assert.equal(result.runs, 3, `同轮有通过的用例应跑满三轮，实际复跑 ${result.runs} 次`);
  assert.ok(Array.isArray(result.caseVerdicts), `账本应按用例逐条给出结论（caseVerdicts），实际条目：${JSON.stringify(result)}`);
  assert.deepEqual(
    result.caseVerdicts.map(entry => [entry.name, entry.status]),
    [['案甲', 'failed'], ['案乙', 'stable-green'], ['案丙', 'stable-green']],
    `逐用例结论应与三轮结果一致，实际：${JSON.stringify(result.caseVerdicts)}`,
  );
  assert.deepEqual(result.cases, ['案乙', '案丙'], `cases 应只列稳定跑绿用例，实际：${JSON.stringify(result.cases)}`);
  assert.equal(result.status, 'stable-green', `文件含跑绿用例时文件级结论不得记成「断言失败」，实际：${result.status}`);
  assert.equal(run.status, 'failed', '存在稳定跑绿用例时本次运行应判失败');
  const { ids, readmes } = f_bugs(f);
  assert.equal(ids.length, 2, `案乙/案丙应各自提一条跑绿 Bug（不被案甲掩护），实际：${ids.join('、')}`);
  const named = (name) => ids.filter(id => readmes[id].includes(`- 用例名：${name}`));
  assert.equal(named('案乙').length, 1, `案乙应恰有一条 Bug，实际：${JSON.stringify(named('案乙'))}`);
  assert.equal(named('案丙').length, 1, `案丙应恰有一条 Bug，实际：${JSON.stringify(named('案丙'))}`);
  assert.equal(named('案甲').length, 0, `断言失败的案甲不得出现在任何 Bug 的用例名里，实际：${JSON.stringify(named('案甲'))}`);
  assert.deepEqual([...run.bugIds].sort(), ids, `运行记录应关联该文件全部跑绿 Bug，实际：${JSON.stringify(run.bugIds)}`);
});

/** 场景：案甲首轮通过、后两轮断言失败（先通过后失败）；案乙/案丙三轮全绿。
 * 输入：【TAP】首轮全绿，后两轮 甲 fail + 乙丙 ok。
 * 预期：案甲判不稳定且整轮运行失败；案乙/案丙不受影响，各判稳定跑绿并各自提 Bug。
 * 单号：BUG-20261202-036。 */
test('SC-C02 先通过后失败的用例判不稳定且不影响跑绿用例提 Bug', async function testPassedThenFailedIsUnstablePerCase(t) {
  const f = await f_fixture(t, [f_TAP_ALL_OK, f_TAP_A_FAIL]);
  const run = await f_run(f, 1);
  const result = f_resultOf(run);
  assert.ok(result, `被点名文件应有判定结果，实际：${JSON.stringify(run.mutation?.results)}`);
  assert.equal(result.runs, 3, `案乙/案丙仍需三轮确认，应跑满三轮，实际复跑 ${result.runs} 次`);
  assert.equal(run.status, 'failed', '先通过后失败应判运行失败');
  assert.ok(Array.isArray(result.caseVerdicts), `账本应按用例逐条给出结论（caseVerdicts），实际条目：${JSON.stringify(result)}`);
  assert.deepEqual(
    result.caseVerdicts.map(entry => [entry.name, entry.status]),
    [['案甲', 'unstable'], ['案乙', 'stable-green'], ['案丙', 'stable-green']],
    `逐用例结论应与三轮结果一致，实际：${JSON.stringify(result.caseVerdicts)}`,
  );
  assert.equal(result.status, 'unstable', `文件级结论应取最严的不稳定，实际：${result.status}`);
  assert.match(String(result.message || ''), /案甲/, `不稳定结论应点名案甲，实际：${result.message}`);
  const { ids, readmes } = f_bugs(f);
  assert.equal(ids.length, 2, `三轮全绿的案乙/案丙应各提一条跑绿 Bug，实际：${ids.join('、')}`);
  for (const name of ['案乙', '案丙']) {
    assert.equal(ids.filter(id => readmes[id].includes(`- 用例名：${name}`)).length, 1, `${name} 应恰有一条 Bug，实际：${JSON.stringify(readmes)}`);
  }
  assert.equal(ids.filter(id => readmes[id].includes('- 用例名：案甲')).length, 0, `不稳定的案甲不得提跑绿 Bug，实际：${JSON.stringify(readmes)}`);
});

/** 场景：同文件里案乙与两条同名用例「案同」三轮全绿；次日同一文件再次三轮全绿。
 * 输入：【TAP】三轮均为 乙 ok + 同名「案同」两条 ok；第二次运行回包相同。
 * 预期：三条跑绿用例按识别键（用例名#同名序）各自提一条 Bug，同名两条不合并；再次跑绿时
 * 各自追加到自己的 Bug，不新建。
 * 单号：BUG-20261202-036。 */
test('SC-C03 同名用例按识别键区分各自提 Bug', async function testSameNameCasesFiledSeparately(t) {
  const f = await f_fixture(t, [f_TAP_SAME_NAME]);
  const first = await f_run(f, 1);
  const result = f_resultOf(first);
  assert.ok(result, `被点名文件应有判定结果，实际：${JSON.stringify(first.mutation?.results)}`);
  assert.ok(Array.isArray(result.caseVerdicts), `账本应按用例逐条给出结论（caseVerdicts），实际条目：${JSON.stringify(result)}`);
  assert.deepEqual(
    result.caseVerdicts.map(entry => [entry.name, entry.key, entry.status]),
    [['案乙', '案乙#1', 'stable-green'], ['案同', '案同#1', 'stable-green'], ['案同', '案同#2', 'stable-green']],
    `同名用例的识别键应按同名序区分，实际：${JSON.stringify(result.caseVerdicts)}`,
  );
  const filed = f_bugs(f);
  assert.equal(filed.ids.length, 3, `三条跑绿用例应各自提一条 Bug（同名不合并），实际：${filed.ids.join('、')}`);
  for (const key of ['案乙#1', '案同#1', '案同#2']) {
    assert.equal(filed.ids.filter(id => f_keyOf(filed.readmes[id]) === key).length, 1, `识别键 ${key} 应恰有一条 Bug，实际识别键：${JSON.stringify(filed.ids.map(id => [id, f_keyOf(filed.readmes[id])]))}`);
  }
  await f_run(f, 2);
  const again = f_bugs(f);
  assert.deepEqual(again.ids, filed.ids, `同一用例再次跑绿应追加到各自未完成 Bug，不新建，实际：${again.ids.join('、')}`);
  for (const id of filed.ids) {
    const key = f_keyOf(filed.readmes[id]);
    const records = again.readmes[id].split('## 追加跑绿记录');
    assert.equal(records.length - 1, 1, `Bug ${id}（识别键 ${key}）次日跑绿应恰追加一条记录，实际追加 ${records.length - 1} 条`);
    assert.ok(key && records[records.length - 1].includes(f_KEY_PREFIX + key), `Bug ${id} 的追加记录应写自己的识别键 ${key}，实际：${records[records.length - 1]}`);
  }
});

/** 场景：复跑轮次缺少用例的结果——案甲三轮都有且通过，案乙/案丙只在首轮有结果。
 * 输入：【TAP】首轮 甲乙丙 ok，后两轮只有 甲 ok。
 * 预期：案乙/案丙无法确认是否稳定跑绿，判未核验（不算没问题、不提 Bug），文件级结论取最严的
 * 未核验；案甲三轮全绿照常判稳定跑绿并提 Bug；整轮运行失败。
 * 单号：BUG-20261202-036。 */
test('SC-C04 复跑轮次缺结果的用例判未核验且不提 Bug', async function testMissingResultIsUnverifiedPerCase(t) {
  const f = await f_fixture(t, [f_TAP_ALL_OK, f_TAP_ONLY_A]);
  const run = await f_run(f, 1);
  const result = f_resultOf(run);
  assert.ok(result, `被点名文件应有判定结果，实际：${JSON.stringify(run.mutation?.results)}`);
  assert.equal(run.status, 'failed', '有用例未核验时本次运行应判失败');
  assert.ok(Array.isArray(result.caseVerdicts), `账本应按用例逐条给出结论（caseVerdicts），实际条目：${JSON.stringify(result)}`);
  assert.deepEqual(
    result.caseVerdicts.map(entry => [entry.name, entry.status]),
    [['案甲', 'stable-green'], ['案乙', 'unverified'], ['案丙', 'unverified']],
    `缺结果的案乙/案丙应判未核验，实际：${JSON.stringify(result.caseVerdicts)}`,
  );
  assert.deepEqual(result.cases, ['案甲'], `cases 应只列稳定跑绿用例，实际：${JSON.stringify(result.cases)}`);
  assert.equal(result.status, 'unverified', `文件级结论应取最严的未核验，实际：${result.status}`);
  assert.match(String(result.message || ''), /案乙/, `文件级说明应点名缺结果的用例，实际：${result.message}`);
  const { ids, readmes } = f_bugs(f);
  assert.equal(ids.length, 1, `只有三轮全绿的案甲应提一条 Bug，实际：${ids.join('、')}`);
  assert.ok(ids[0] && readmes[ids[0]].includes('- 用例名：案甲'), `提单应点名案甲，实际：${JSON.stringify(readmes)}`);
  for (const name of ['案乙', '案丙']) {
    assert.equal(ids.filter(id => readmes[id].includes(`- 用例名：${name}`)).length, 0, `未核验的${name}不得提跑绿 Bug，实际：${JSON.stringify(readmes)}`);
  }
});

/** 场景：首轮 甲 fail + 乙 ok；第二轮 甲乙都断言失败——范围内用例已全部定案。
 * 输入：【TAP】首轮 甲 fail + 乙 ok；第二轮 甲乙 fail。
 * 预期：没有待确认的跑绿用例时不再跑第三轮（runs=2）；案甲判断言失败、案乙判不稳定；
 * 整轮运行失败；不提任何 Bug。
 * 单号：BUG-20261202-036。 */
test('SC-C05 范围内用例全部定案后不再复跑', async function testStopsEarlyOnceAllCasesDecided(t) {
  const f = await f_fixture(t, [f_tail([f_fail(1, '案甲'), f_ok(2, '案乙')]), f_TAP_AB_FAIL]);
  const run = await f_run(f, 1);
  const result = f_resultOf(run);
  assert.ok(result, `被点名文件应有判定结果，实际：${JSON.stringify(run.mutation?.results)}`);
  assert.equal(result.runs, 2, `用例全部定案后不应再跑第三轮，实际复跑 ${result.runs} 次`);
  assert.equal(run.status, 'failed', '存在不稳定用例时本次运行应判失败');
  assert.ok(Array.isArray(result.caseVerdicts), `账本应按用例逐条给出结论（caseVerdicts），实际条目：${JSON.stringify(result)}`);
  assert.deepEqual(
    result.caseVerdicts.map(entry => [entry.name, entry.status]),
    [['案甲', 'failed'], ['案乙', 'unstable']],
    `逐用例结论应与两轮结果一致，实际：${JSON.stringify(result.caseVerdicts)}`,
  );
  assert.equal(f_bugs(f).ids.length, 0, '没有稳定跑绿用例时不得提 Bug');
});

/** 场景：真实运行后打开全局面板「定时测试结果」，展开历史运行的「查看输出」。
 * 输入：【TAP】三轮均为 甲 fail + 乙 ok + 同名「案同」两条 ok；连跑两次使含逐用例结论的
 * 第一次运行成为历史行；【界面】点「全局」→ 第一次运行的「查看输出」→「复制」。
 * 预期：运行详情的变异明细按用例逐条显示（4 行）：每行有用例名与结论；同名两行各自带识别键；
 * 跑绿三行各关联自己的 Bug；复制文本同样带上逐用例结论。
 * 单号：BUG-20261202-036。 */
test('SC-C06 运行详情按用例逐条显示结论并可复制', async function testRunDetailShowsPerCaseVerdicts(t) {
  const f = await f_fixture(t, [f_TAP_UI]);
  const first = await f_run(f, 1);
  await f_run(f, 2);
  const filed = f_bugs(f);
  await f.page.locator('#btnGlobal').click();
  const region = f.page.locator('#globalPanel [aria-label="定时测试结果"]');
  const row = region.locator(`[data-run-id="${first.id}"]`);
  await row.getByRole('button', { name: '查看输出', exact: true }).click();
  const detail = row.locator('.cron-mutation-detail');
  await expect(detail, '展开历史运行后应可见变异明细').toBeVisible();
  const texts = await detail.locator('.cron-mutation-case').allTextContents();
  assert.equal(texts.length, 4, `变异明细应按用例逐条显示 4 行，实际：${JSON.stringify(texts)}`);
  assert.match(texts[0], /案甲.*断言失败/, `案甲行应显示断言失败（没问题），实际：${texts[0]}`);
  assert.doesNotMatch(texts[0], /BUG-/, `断言失败的案甲行不应带 Bug，实际：${texts[0]}`);
  assert.match(texts[1], /案乙.*断言成功/, `案乙行应显示断言成功（有问题），实际：${texts[1]}`);
  const bugOfName = (name) => filed.ids.find(id => filed.readmes[id].includes(`- 用例名：${name}`));
  assert.ok(bugOfName('案乙') && texts[1].includes(bugOfName('案乙')), `案乙行应关联它自己的 Bug，实际：${texts[1]}`);
  for (const [index, key] of [['2', '案同#1'], ['3', '案同#2']]) {
    const text = texts[Number(index)];
    const own = filed.ids.find(id => f_keyOf(filed.readmes[id]) === key);
    assert.match(text, new RegExp(`案同.*${key}.*断言成功`), `同名用例行应带识别键与结论（期望 ${key}），实际：${text}`);
    assert.ok(own && text.includes(own), `识别键 ${key} 的行应关联它自己的 Bug，实际：${text}`);
  }
  await row.getByRole('button', { name: /复制/ }).click();
  await expect.poll(() => i_clipboard(f), { message: '复制应带上第一次运行的逐用例结论' }).toContain('案同#2');
  const copied = await i_clipboard(f);
  assert.match(copied, /案甲[^\n]*断言失败/, `复制文本应带案甲的结论，实际：${copied}`);
  assert.match(copied, /案同#1[^\n]*断言成功/, `复制文本应带同名用例的识别键与结论，实际：${copied}`);
});
