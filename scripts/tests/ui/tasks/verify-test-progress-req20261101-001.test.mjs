// REQ-20261101-001 测试运行中显示具体测试用例：浏览器黑盒用例（lite 链，真实页面 + 生产前后端，
// 环境边界经 litenvi-node：node --test 用户命令替身控制测试输出与退出时机）。覆盖面：
// 运行中卡片实时显示用例名与通过/失败计数（SPEC-01）；测试失败后不重跑即可在面板与核验落账
// 看到失败用例与计数（SPEC-02）；非用例输出不显示假用例且结论仍按退出码（SPEC-03 降级）；
// 「确认并继续」入口与「重新核验」同口径显示进度且确认语义不变（SPEC-01/03）。
// REQ-20261110-002 起核验/确认测试不再全量 npm test，只直连 `node --test <本单涉及用例文件>`：
// 涉及文件先以含单号消息提交入库（i_itemTouchedPaths 的识别口径），再用 node 替身接管该命令。
// 用例注释格式：用例上方一行「场景」；语句中「输入」标记输入；断言按「预期 1/2/…」逐条注释。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import { i_CONFIRM_ID, i_confirmRecord, i_openConfirmation } from '../../lib/confirms-util.mjs';
import { i_seedDevelopConfirm } from '../../lib/confirm-data.mjs';

const f_VERIFY = `/api/confirms/${i_CONFIRM_ID}/verify`;
const f_TASK = `/api/confirms/${i_CONFIRM_ID}/task`;
// 本单涉及测试文件（仓库根相对路径）：以含单号消息提交入库后，即成为核验测试的实际运行对象
const f_INVOLVED_TEST = 'scripts/tests/mock-progress-involved.test.mjs';

// 任务端点最近一次响应的 task 视图（页面轮询自动读取，expect.poll 轮询语义）
const f_lastTask = (f) => {
  const rs = f.requests('GET', f_TASK);
  const last = rs.at(-1);
  return last?.serverResponse?.json?.task || null;
};

// 本单模拟的 TAP 用例输出（node --test 经管道的输出同构）：
// 8 个用例、1 个失败——页面显示的用例名必须与这里的输出流一致
const f_TAP_LINES = [
  'TAP version 13\n',
  'ok 1 - 保存后重新打开仍为新值\n',
  'ok 2 - 写入失败保留原数据和草稿\n',
  'not ok 3 - 导出文件包含正确元信息\n',
  'ok 4 - 重复点击不重复创建实体\n',
  'ok 5 - 取消后停止后续副作用\n',
  'ok 6 - 旧响应不覆盖新输入\n',
  'ok 7 - 读取不引起额外业务写入\n',
  'ok 8 - 失败重试仅提交约定次数\n',
];

// 涉及测试文件入库（模拟本单收口 test 组提交）：setup 晚于测试仓库基线提交，此时新写入的文件
// 是真实未入库变更，add + 含单号消息 commit 后 i_itemTouchedPaths 才能按 git 历史找出它。
function f_commitInvolvedTest(env) {
  env.fs.writeTextFile(`/mock/project/${f_INVOLVED_TEST}`, "import { test } from 'node:test';\ntest('涉及用例（进度演示）', () => {});\n");
  const added = env.git.i_run(['add', '--', f_INVOLVED_TEST]);
  const committed = env.git.i_run(['commit', '-m', `test: 涉及用例 ${i_CONFIRM_ID}`]);
  return { added, committed };
}

// 测试命令替身装配：node 替身接管 `node --test <涉及文件>`（分块写 stdout 的 TAP 行，闸门放行
// 后才以 exitCode 退出——运行中观察窗由闸门保持）；npm 替身即时成功（防旧实现透传真实 npm）。
function f_setupRunner(output, gate, exitCode) {
  mgr.t_defineUserCommand('npm', {
    i_runSync: () => ({ status: 0, stdout: '', stderr: '' }),
    i_run(argv, ctx, proc) { proc.emit('exit', 0, null); proc.emit('close', 0, null); },
  });
  mgr.t_defineUserCommand('node', {
    i_runSync: () => ({ status: 0, stdout: '', stderr: '' }),
    i_run(argv, ctx, proc) {
      for (const chunk of output) proc.stdout.write(chunk);
      gate.promise.then(() => { proc.emit('exit', exitCode, null); proc.emit('close', exitCode, null); });
    },
  });
}

/**
 * 场景：核验测试运行中（子进程未退出），任务卡片实时显示已输出用例的名称、通过/失败计数。
 * 输入：【文件】开发确认种子 + 以含单号消息入库的涉及测试文件；【命令】node --test 替身分块输出
 * TAP 用例行后停在闸门；【界面】点「重新核验」。
 * 预期：运行中卡片出现「测试用例：通过 7 · 失败 1」与失败用例名「导出文件包含正确元信息」；
 * 断言时任务仍 running（进度不等测试结束）；用例名与输出流一致。
 * 单号 REQ-20261101-001（SPEC-01）。
 * 单号：REQ-20261101-001。 */
test('SC-PROG-01 测试运行中卡片实时显示具体用例与计数', async function test_SC_PROG_01_测试运行中卡片实时显示具体用例与计数(t) {
  const gate = Promise.withResolvers();
  t.after(() => gate.resolve()); // 断言失败（红灯）也必须放行虚拟测试子进程，防任务轮询挂死
  let prepared;
  const f = await i_openConfirmation(t, 'develop', {
    gitChanges: [],
    seed(fs) { i_seedDevelopConfirm(fs); },
    setup(env) {
      prepared = f_commitInvolvedTest(env);
      f_setupRunner(f_TAP_LINES, gate, 1);
    },
  });
  // 预期 0：涉及文件已实际入库——准备阶段不隐藏断言，入库失败时在此暴露而不是假装测了进度
  assert.equal(prepared.added.status, 0, '初始涉及文件应成功暂存');
  assert.equal(prepared.committed.status, 0, '初始涉及文件应以含单号消息成功提交');
  const card = f.page.locator(`[data-confirm-card="${i_CONFIRM_ID}"]`);
  // 基线：触发前卡片没有任何测试用例进度内容
  await expect(card, "基线：触发前卡片没有任何测试用例进度内容：card").not.toContainText('测试用例');
  // 输入：点「重新核验」——node 替身输出完 TAP 行后停在闸门（测试仍在运行）
  await f.page.locator('#confirmVerifyBtn').click();
  await expect.poll(() => f.requests('POST', f_VERIFY).length, { message: "SC-PROG-01 测试运行中卡片实时显示具体用例与计数：() => f.requests('POST', f_VERIFY).length" }).toBe(1);
  await expect.poll(() => f_lastTask(f)?.stage, { timeout: 15_000, message: "SC-PROG-01 测试运行中卡片实时显示具体用例与计数：() => f_lastTask(f)?.stage" }).toBe('test');
  // 预期 1：测试仍在运行（闸门未放行）时，卡片可见用例计数「通过 7 · 失败 1」
  await expect(card.locator('.confirm-task'), "测试仍在运行（闸门未放行）时，卡片可见用例计数「通过 7 · 失败 1」：card.locator('.confirm-task')").toContainText('通过 7', { timeout: 15_000 });
  await expect(card.locator('.confirm-task'), "运行中卡片同时可见失败计数：card.locator('.confirm-task')").toContainText('失败 1');
  // 预期 2：失败用例名在运行中即出现在进度列表（名称与输出流一致），并以失败标记呈现
  const failRow = card.locator('.confirm-task .tp-row.fail', { hasText: '导出文件包含正确元信息' });
  await expect(failRow, "失败用例名在运行中即出现在进度列表（名称与输出流一致），并以失败标记呈现：failRow").toBeVisible();
  // 预期 3：通过用例同样列出（最近用例列表可见具体用例名）
  await expect(card.locator('.confirm-task .tp-row.pass', { hasText: '保存后重新打开仍为新值' }), "通过用例同样列出（最近用例列表可见具体用例名）：card.locator('.confirm-task .tp-row.pass')").toBeVisible();
  // 预期 4：断言时任务仍 running——进度先于测试结束出现，不需要等任务完成
  assert.equal(f_lastTask(f)?.status, 'running', '进度可见时测试应仍在运行（子进程未退出）');
  // 收尾：放行闸门，任务落定不跨用例悬挂（退出码 1 → 核验未通过，语义见 SC-PROG-02）
  gate.resolve();
  await expect.poll(() => f_lastTask(f)?.status, { timeout: 20_000, message: "放行闸门，任务落定不跨用例悬挂（退出码 1 → 核验未通过，语义见 SC-PROG-02）：() => f_lastTask(f)?.status" }).toBe('done');
});

/**
 * 场景：测试失败（退出码 1）后，不重跑测试即可看到失败用例名与计数——页面可见 + 核验落账可见。
 * 输入：【文件】含单号入库的涉及测试文件；【命令】node --test 替身输出 8 个 TAP 用例行
 * （1 个 not ok）后以退出码 1 退出；【界面】点「重新核验」。
 * 预期：任务 done 且核验未通过（退出码语义不变）；侧拉面板出现用例汇总与失败用例名；
 * 落账 verify.test 保留用例结果（fail=1、失败用例名）与实际命令 node --test；记录保持挂起
 * （核验不隐式确认），也无需再次运行测试。
 * 单号 REQ-20261101-001（SPEC-02 / SPEC-03 结论语义）。
 * 单号：REQ-20261101-001。 */
test('SC-PROG-02 测试失败后不重跑即可见失败用例与计数', async function test_SC_PROG_02_测试失败后不重跑即可见失败用例与计数(t) {
  const gate = Promise.withResolvers();
  gate.resolve(); // 输出后立即以退出码 1 退出（无需运行中观察窗）
  let prepared;
  const f = await i_openConfirmation(t, 'develop', {
    gitChanges: [],
    seed(fs) { i_seedDevelopConfirm(fs); },
    setup(env) {
      prepared = f_commitInvolvedTest(env);
      f_setupRunner(f_TAP_LINES, gate, 1);
    },
  });
  // 预期 0：涉及文件已实际入库
  assert.equal(prepared.committed.status, 0, '初始涉及文件应以含单号消息成功提交');
  // 基线：触发前核验记录无任何测试结论
  assert.equal(i_confirmRecord(f).verify, null, '触发前不应有核验结论');
  // 输入：点「重新核验」
  await f.page.locator('#confirmVerifyBtn').click();
  // 预期 1：任务完成且核验未通过——通过与失败仍以退出码为准（进度不参与判定）
  await expect.poll(() => f_lastTask(f)?.status, { timeout: 20_000, message: "任务完成且核验未通过——通过与失败仍以退出码为准（进度不参与判定）：() => f_lastTask(f)?.status" }).toBe('done');
  assert.equal(f_lastTask(f).result.ok, false, '退出码 1 应核验未通过');
  await expect.poll(() => i_confirmRecord(f).verify?.ok, { timeout: 15_000, message: "任务完成且核验未通过——通过与失败仍以退出码为准（进度不参与判定）：() => i_confirmRecord(f).verify?.ok" }).toBe(false);
  // 预期 2：侧拉面板（不重跑、不翻终端）可见失败用例名与计数
  await expect(f.page.locator('#confirmForm'), "侧拉面板（不重跑、不翻终端）可见失败用例名与计数：f.page.locator('#confirmForm')").toContainText('导出文件包含正确元信息', { timeout: 15_000 });
  assert.match(await f.page.locator('#confirmForm').innerText(), /失败 1/, '任务完成后的面板应显示失败 1 的用例汇总');
  // 预期 3：核验落账保留用例结果（独立持久化事实）——fail 计数与失败用例名都在 verify.test
  await expect.poll(() => i_confirmRecord(f).verify?.test, { timeout: 15_000, message: "核验落账保留用例结果（独立持久化事实）——fail 计数与失败用例名都在 verify.test：() => i_confirmRecord(f).verify?.test" }).toBeTruthy();
  const testRec = i_confirmRecord(f).verify.test;
  assert.equal(testRec.ok, false, '退出码 1 应记录测试未通过');
  assert.ok(String(testRec.cmd).includes('node --test'), `测试结论应保留实际命令（node --test）：${testRec.cmd}`);
  assert.ok(String(testRec.cmd).includes(f_INVOLVED_TEST), `实际命令应指向本单涉及文件：${testRec.cmd}`);
  const cases = testRec.cases || testRec.testCases;
  assert.ok(cases, `核验落账应保留用例结果（verify.test.cases）：${JSON.stringify(testRec).slice(0, 400)}`);
  assert.equal(cases.fail, 1, `失败计数应为 1：${JSON.stringify(cases)}`);
  assert.equal(cases.pass, 7, `通过计数应为 7：${JSON.stringify(cases)}`);
  assert.ok(Array.isArray(cases.failures) && cases.failures.some((n) => String(n).includes('导出文件包含正确元信息')), `失败用例名应保留：${JSON.stringify(cases)}`);
  // 预期 4：既有证据链保留（tail 折叠区仍是原始输出的一部分），挂起语义不变
  await expect(f.page.locator('#confirmForm details.confirm-test-tail'), "既有证据链保留（tail 折叠区仍是原始输出的一部分），挂起语义不变：f.page.locator('#confirmForm details.confirm-test-tail')").toBeVisible();
  assert.equal(i_confirmRecord(f).state, 'waiting', '核验不得隐式解除挂起');
});

/**
 * 场景：测试输出不含可识别用例行（如 lint 直接报错文本）时降级——不显示假用例，结论仍按退出码。
 * 输入：【文件】含单号入库的涉及测试文件；【命令】node --test 替身输出纯 lint 错误文本
 * （无 ok/not ok 行）并以退出码 1 退出；【界面】点「重新核验」。
 * 预期：运行中卡片不出现用例进度块（无假用例、无计数）；完成后核验未通过文案照常
 * （按实际命令 node --test 与退出码）；tail 保留原始输出。
 * 回归保护：该维度在实现前即为绿，防止后续把普通文本误判为用例。
 * 单号 REQ-20261101-001（SPEC-03 降级）。
 * 单号：REQ-20261101-001。 */
test('SC-PROG-03 非用例输出不显示假用例且结论照常', async function test_SC_PROG_03_非用例输出不显示假用例且结论照常(t) {
  const opaque = [
    '/mock/project/src/feature.js\n',
    "  12:9  error  'unused' is assigned a value but never used  no-unused-vars\n",
    '  30:5  error  Unexpected console statement                 no-console\n',
    '\n✖ 2 problems (2 errors, 0 warnings)\n',
  ];
  const gate = Promise.withResolvers();
  t.after(() => gate.resolve()); // 断言失败（红灯）也必须放行虚拟测试子进程，防任务轮询挂死
  let prepared;
  const f = await i_openConfirmation(t, 'develop', {
    gitChanges: [],
    seed(fs) { i_seedDevelopConfirm(fs); },
    setup(env) {
      prepared = f_commitInvolvedTest(env);
      f_setupRunner(opaque, gate, 1);
    },
  });
  // 预期 0：涉及文件已实际入库
  assert.equal(prepared.committed.status, 0, '初始涉及文件应以含单号消息成功提交');
  const card = f.page.locator(`[data-confirm-card="${i_CONFIRM_ID}"]`);
  // 输入：点「重新核验」，停在 test 阶段观察降级形态
  await f.page.locator('#confirmVerifyBtn').click();
  await expect.poll(() => f_lastTask(f)?.stage, { timeout: 15_000, message: "SC-PROG-03 非用例输出不显示假用例且结论照常：() => f_lastTask(f)?.stage" }).toBe('test');
  // 观察窗：多轮任务轮询推进后再断言不出现（避免「尚未解析输出」阶段的空 DOM 假通过）
  const pollsBefore = f.requests('GET', f_TASK).length;
  await expect.poll(() => f.requests('GET', f_TASK).length, { timeout: 15_000, message: "观察窗：多轮任务轮询推进后再断言不出现（避免「尚未解析输出」阶段的空 DOM 假通过）：() => f.requests('GET', f_TASK).length" }).toBeGreaterThan(pollsBefore + 1);
  assert.equal(f_lastTask(f)?.status, 'running', '观察时应仍在运行');
  // 预期 1：不渲染用例进度块——无计数行、无假用例行
  await expect(card.locator('.confirm-task'), "不渲染用例进度块——无计数行、无假用例行：card.locator('.confirm-task')").not.toContainText('测试用例');
  await expect(card.locator('.confirm-task'), "不渲染用例进度块——无计数行、无假用例行：card.locator('.confirm-task')").not.toContainText('no-unused-vars');
  // 收尾：放行（退出码 1）
  gate.resolve();
  await expect.poll(() => f_lastTask(f)?.status, { timeout: 20_000, message: "放行（退出码 1）：() => f_lastTask(f)?.status" }).toBe('done');
  // 预期 2：结论语义不变——按退出码判未通过，文案含实际命令与退出码
  assert.equal(f_lastTask(f).result.ok, false, '退出码 1 应核验未通过');
  await expect.poll(() => i_confirmRecord(f).verify?.ok, { timeout: 15_000, message: "结论语义不变——按退出码判未通过，文案含实际命令与退出码：() => i_confirmRecord(f).verify?.ok" }).toBe(false);
  const reasons = (i_confirmRecord(f).verify.reasons || []).join('；');
  assert.match(reasons, /测试未通过（node --test[^）]*退出码 1）/, `未通过原因应保留既有模板并写实际命令：${reasons}`);
  // 预期 3：原始输出证据保留在 tail（降级不丢证据）
  assert.match(String(i_confirmRecord(f).verify.test.tail || ''), /no-unused-vars/, 'tail 应保留原始输出');
});

/**
 * 场景：「确认并继续」入口同样进入 test 阶段并显示用例进度，确认成功语义不变。
 * 输入：【文件】开发确认种子（工作区与声明指纹一致）+ 含单号入库的涉及测试文件；【命令】
 * node --test 替身输出 8 个通过用例行后停在闸门、放行后退出码 0；【界面】点「确认并继续」。
 * 预期：运行中卡片显示用例进度（与重新核验同口径）；完成后记录 resolved（确认闭环语义不变）。
 * 单号 REQ-20261101-001（SPEC-01 入口同口径 / SPEC-03 语义不变）。
 * 单号：REQ-20261101-001。 */
test('SC-PROG-04 确认并继续入口同口径显示进度且闭环语义不变', async function test_SC_PROG_04_确认并继续入口同口径显示进度且闭环语义不变(t) {
  const passLines = f_TAP_LINES.map((line) => line.replace('not ok 3', 'ok 3'));
  const gate = Promise.withResolvers();
  t.after(() => gate.resolve()); // 断言失败（红灯）也必须放行虚拟测试子进程，防任务轮询挂死
  let prepared;
  const f = await i_openConfirmation(t, 'develop', {
    gitChanges: [],
    seed(fs) { i_seedDevelopConfirm(fs); },
    setup(env) {
      prepared = f_commitInvolvedTest(env);
      f_setupRunner(passLines, gate, 0);
    },
  });
  // 预期 0：涉及文件已实际入库
  assert.equal(prepared.committed.status, 0, '初始涉及文件应以含单号消息成功提交');
  const card = f.page.locator(`[data-confirm-card="${i_CONFIRM_ID}"]`);
  // 输入：点「确认并继续」（补交 + 测试复验一体任务）
  await f.page.locator('#confirmContinueBtn').click();
  await expect.poll(() => f_lastTask(f)?.stage, { timeout: 15_000, message: "SC-PROG-04 确认并继续入口同口径显示进度且闭环语义不变：() => f_lastTask(f)?.stage" }).toBe('test');
  // 预期 1：确认路径的 test 阶段同样显示用例进度（入口同口径）——「通过 8 · 失败 0」
  await expect(card.locator('.confirm-task'), "确认路径的 test 阶段同样显示用例进度（入口同口径）：card.locator('.confirm-task')").toContainText('通过 8', { timeout: 15_000 });
  await expect(card.locator('.confirm-task'), "确认路径运行中同时可见失败 0：card.locator('.confirm-task')").toContainText('失败 0');
  assert.equal(f_lastTask(f)?.status, 'running', '进度可见时测试应仍在运行（子进程未退出）');
  // 收尾：放行（退出码 0）
  gate.resolve();
  // 预期 2：确认闭环语义不变——补交完成 + 测试通过后记录 resolved
  await expect.poll(() => i_confirmRecord(f).state, { timeout: 20_000, message: "确认闭环语义不变——补交完成 + 测试通过后记录 resolved：() => i_confirmRecord(f).state" }).toBe('resolved');
});
