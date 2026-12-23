// REQ-20261207-005 atb 用法文本收敛：--help 输出不再带条目编号、只保留命令行——
// 三种 help 入口（--help / help / -h）与 atb apidocs 的用法输出一并守住。
// 经 package.json bin 声明的 atb 命令驱动（mock-agent 虚拟子进程完整执行 CLI），
// 环境边界为 litenvi-node 内存世界：零真实进程，help 与 apidocs 的输出都是真实生产逻辑打印。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import liteFs from 'litenvi-node/lite-fs.mjs';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import { liteProcess } from 'litenvi-node/lite-process.mjs';
import { t_install as t_installOsCommands } from 'litenvi-node/lite-cmd-os.mjs';
import { i_createMockAgent, i_resetHookWorld, i_MOCK_PROJECT_ROOT } from '../../lib/mock-agent.mjs';

// OS 命令集显式安装（导入不登记，mgr 不自动加载命令集）：atb 命令经目录安装生成 sh 启动器，
// 在假世界按真实退出码语义执行（f_die → liteProcess.exit(1) 与真实终端一致）。
t_installOsCommands();

// 私有：逐例装配内存世界（卷复位 + 虚拟 cwd + 虚拟子进程），断言留在各用例中。
function f_setupWorld(t) {
  i_resetHookWorld();
  liteProcess.t_mock({ cwd: i_MOCK_PROJECT_ROOT });
  t.after(() => { liteChildProcess.t_unmock(); liteProcess.t_unmock(); liteFs.t_unmock(); });
  return i_createMockAgent({ projectRoot: i_MOCK_PROJECT_ROOT });
}

// 私有：把命令输出按行拆开（去掉 console.log 结尾的单个换行痕迹），供逐行分类与计数。
function f_outputLines(text) {
  return String(text ?? '').replace(/\n$/, '').split('\n');
}

// 私有：找出一篇文本里所有条目编号命中的行，返回「行号：命中编号」清单；无命中返回空数组。
// 只认完整编号（REQ-/BUG- + 8 位日期 + 3 位序号），不误伤 <REQ-ID>、REQ-/BUG- 等占位写法。
function f_itemIdHits(text) {
  const hits = [];
  for (const [index, line] of f_outputLines(text).entries()) {
    const found = line.match(/\b(?:REQ|BUG)-\d{8}-\d{3}\b/g);
    if (found) hits.push(`第${index + 1}行 ${found.join('、')}：${line.trim().slice(0, 40)}`);
  }
  return hits;
}

// 私有：取用法输出里的内容行——过滤「✗ ProcessExitError」假世界退出标记行。该行是
// liteProcess 记录退出码的装配噪音（退出码语义已由退出码断言单独核验），不属于 atb 输出，
// 供「只打印一行用法」这类逐行断言使用。
function f_usageLines(errText) {
  return f_outputLines(errText).filter(line => !line.startsWith('✗ ProcessExitError'));
}

/**
 * 场景：Agent 从终端执行 atb --help 查看用法，确认输出里没有看板条目编号（CLI 真实入口）。
 * 输入：内存世界装配后执行 atb --help（空看板，无前置数据）。
 * 预期：退出码 0；输出含用法标题与 atb show 命令行（命令真实执行的基线证据）；
 *       复跑命令及其说明保留，标准输出与标准错误合起来搜不到任何 REQ-/BUG- 完整编号。
 * 单号：REQ-20261207-005（SPEC-01）、BUG-20261213-003
 */
test('SC-01 atb --help 正常输出且全文没有条目编号', async function testHelpOutputHasNoItemIds(t) {
  // 输入：内存世界装配后执行 atb --help
  const agent = f_setupWorld(t);
  const result = await agent.run(['--help']);

  // 预期 1：命令真实执行——退出码 0 且输出用法主体
  assert.equal(result.code, 0, `atb --help 应正常退出：${result.err || result.out}`);
  assert.ok(result.out.includes('atb —— 智能体团队看板 CLI'), '输出应包含用法标题（命令真实执行基线）');
  assert.ok(result.out.includes('atb show <ID>'), '输出应包含 atb show 命令行（命令真实执行基线）');

  // 预期 2：复跑命令及其说明仍可在总帮助中找到
  assert.match(result.out, /^  atb loop fulltest --rerun\s+显式复测：ATB 在项目根重新发起全量测试并留真实结果/m,
    '总帮助应保留全量复跑命令和复跑说明');

  // 预期 3：标准输出与标准错误全文都没有条目编号
  const hits = f_itemIdHits(`${result.out}\n${result.err}`);
  assert.deepEqual(hits, [], `用法全文不应出现条目编号，命中：\n${hits.join('\n')}`);
});

/**
 * 场景：Agent 分别用 --help、help、-h 三种写法查看用法，确认同一份干净输出（CLI 真实入口）。
 * 输入：内存世界装配后依次执行三种 help 入口。
 * 预期：三者都退出码 0、输出逐字相同，且全文都没有条目编号——改一处必须三种入口同时干净。
 * 单号：REQ-20261207-005（SPEC-01）、BUG-20261213-003
 */
test('SC-05 atb help 与 atb -h 输出同一份用法且没有条目编号', async function testHelpAliasesShareCleanOutput(t) {
  // 输入：三种 help 入口依次执行
  const agent = f_setupWorld(t);
  const viaFlag = await agent.run(['--help']);
  const viaWord = await agent.run(['help']);
  const viaShort = await agent.run(['-h']);

  // 预期 1：三个入口都正常退出
  assert.equal(viaFlag.code, 0, `atb --help 应正常退出：${viaFlag.err || viaFlag.out}`);
  assert.equal(viaWord.code, 0, `atb help 应正常退出：${viaWord.err || viaWord.out}`);
  assert.equal(viaShort.code, 0, `atb -h 应正常退出：${viaShort.err || viaShort.out}`);

  // 预期 2：三种入口输出逐字相同（共用同一分支）
  assert.equal(viaWord.out, viaFlag.out, 'atb help 输出应与 atb --help 逐字相同');
  assert.equal(viaShort.out, viaFlag.out, 'atb -h 输出应与 atb --help 逐字相同');

  // 预期 3：三种入口输出都没有条目编号
  for (const [label, result] of [['--help', viaFlag], ['help', viaWord], ['-h', viaShort]]) {
    const hits = f_itemIdHits(`${result.out}\n${result.err}`);
    assert.deepEqual(hits, [], `atb ${label} 用法全文不应出现条目编号，命中：\n${hits.join('\n')}`);
  }
});

/**
 * 场景：Agent 执行 atb --help，确认说明段落已删、命令与修订后的说明原文保留、结构为 114 行。
 * 输入：内存世界装配后执行 atb --help。
 * 预期：各组命令的说明段落（含 apidocs 段题）、两处括号说明、npm 安装说明与状态机一行不再出现；
 *       已下线的 atb test 命令组不再出现在用法里（REQ-20261210-011，含组间一个空行整组移除）；
 *       既有命令一条不少（含 apidocs 组命令）；四处只去编号的命令说明以修订后文字出现；
 *       输出共 114 行（删 23 行说明、组间残留空行并为一个、末尾空行去掉；REQ-20261210-011
 *       再整组移除 atb test 的 9 行命令与 1 行组间空行，117 → 107；随后新增 loop mergeback、loop fulltest 留痕和 loop fulltest --rerun 三行，
 *       BUG-20261216-004 再新增 loop resume 用法一行，REQ-20261216-004 再新增 deps list、deps debug 两条命令行，
 *       BUG-20261222-016 再新增 deps sync 命令一行，113 → 114），
 *       第一行是标题、第三行是「用法：」、无连续空行、以最后一条命令行结尾。
 * 单号：REQ-20261207-005（SPEC-02 主，关联 SPEC-01）。 单号：REQ-20261210-011（atb test 组随功能下线移除）、BUG-20261213-003（校准命令行数）、BUG-20261216-012（行数随 loop resume 用法行校准为 111）、BUG-20261217-008（行数随 deps 命令两行校准为 113）、BUG-20261222-016（行数随 deps sync 命令一行校准为 114）。
 */
test('SC-02 说明段落全部消失，命令一条不少，共 114 行', async function testProseRemovedAndCommandsIntact(t) {
  // 输入：内存世界装配后执行 atb --help
  const agent = f_setupWorld(t);
  const result = await agent.run(['--help']);
  assert.equal(result.code, 0, `atb --help 应正常退出：${result.err || result.out}`);

  // 预期 1：被删除的说明段落、括号说明、npm 安装说明与状态机一行都不再出现；
  // atb test 命令组随 AI 测试功能下线整组移除（REQ-20261210-011）
  //（AI 技能核对段带编号取唯一标记：不带编号的「AI 技能核对（」也出现在保留的命令说明里）
  const removed = [
    '终端命令（', 'AI 测试（', '需求完善（', '发布文档 AI 总结（', '发布文档 AI 翻译（',
    '发布文档 AI 校对（', 'AI 技能核对（REQ-20261201-007', 'API 接口文档查漏补缺（', '提交索引（',
    '（批次子命令已移除', '（人工触发的批量 commit', 'npm install -g', 'npm uninstall -g agent-team-board', '状态机：',
    'atb test next',
  ];
  for (const marker of removed) {
    assert.equal(result.out.includes(marker), false, `被删除的说明内容不应再出现在用法里：${marker}`);
  }

  // 预期 2：既有命令一条不少（每组取一条代表；atb test 组已随 REQ-20261210-011 下线移除，不在清单）
  const commands = [
    'atb init', 'atb loop abort', 'atb loop mergeback', 'atb loop fulltest --rerun',
    'atb loop fulltest --result', 'atb refine abort', 'atb summary show',
    'atb translate done', 'atb docscheck fail', 'atb skillscheck show', 'atb apidocs start',
    'atb commit which', 'atb prune-locks', 'atb serve [--port N] [--open] [--log FILE]',
  ];
  for (const command of commands) {
    assert.ok(result.out.includes(command), `既有命令应保留在用法里：${command}`);
  }

  // 预期 3：只去编号的四处命令说明以修订后的文字出现
  const revised = [
    '交回分析：怀疑已确认用例有误时，', '交回分析：条目退回已接受、',
    '重试到待测试自动提交（幂等，', '挂起确认清单（自动提交不完整 / AI 分析问题）',
  ];
  for (const text of revised) {
    assert.ok(result.out.includes(text), `去编号后的命令说明应保留修订后的文字：${text}`);
  }

  // 预期 4：结构——共 114 行（107 行基准加并发开发、复跑命令三行、loop resume 用法一行、deps 命令两行与 deps sync 命令一行），第一行标题、第三行「用法：」、命令组之间恰好一个空行、末尾不留空行
  const lines = f_outputLines(result.out);
  assert.equal(lines.length, 114, `用法应共 114 行（原基准 107 行，新增合回、全量测试留痕、复跑三行、loop resume 用法一行、deps 命令两行与 deps sync 命令一行），实际 ${lines.length} 行`);
  assert.equal(lines[0], 'atb —— 智能体团队看板 CLI', '第一行应是用法标题');
  assert.equal(lines[2], '用法：', '第三行应是「用法：」');
  const hasDoubleBlank = lines.some((line, index) => index > 0 && line.trim() === '' && lines[index - 1].trim() === '');
  assert.equal(hasDoubleBlank, false, '用法里不应出现连续空行（命令组之间恰好一个空行）');
  assert.notEqual(lines.at(-1), '', '用法应以最后一条命令行结尾（末尾不留空行）');
});

/**
 * 场景：Agent 执行 atb --help，把输出逐行归类，确认除命令行与续行外没有别的说明内容。
 * 输入：内存世界装配后执行 atb --help；分类口径——标题行、「用法：」、空行、
 *       命令行（两个空格加 atb 开头）、至少 40 个空格缩进的续行。
 * 预期：每一行都能归入上述五类；出现归不了类的行即说明段落残留，失败信息给出行号与内容。
 * 单号：REQ-20261207-005（SPEC-02）
 */
test('SC-06 输出的每一行都是标题、用法：、空行、命令行或命令续行', async function testEveryLineIsTitleOrCommand(t) {
  // 输入：内存世界装配后执行 atb --help，对输出逐行归类
  const agent = f_setupWorld(t);
  const result = await agent.run(['--help']);
  assert.equal(result.code, 0, `atb --help 应正常退出：${result.err || result.out}`);

  // 预期：除标题行与「用法：」外，每个非空行要么是命令行，要么是至少 40 个空格缩进的续行
  const unclassified = [];
  f_outputLines(result.out).forEach((line, index) => {
    if (line.trim() === '') return; // 空行
    if (index === 0 && line === 'atb —— 智能体团队看板 CLI') return; // 标题行
    if (line.trim() === '用法：') return; // 用法标题行
    if (/^ {2}atb /.test(line)) return; // 命令行
    if (/^ {40,}\S/.test(line)) return; // 命令续行
    unclassified.push(`第${index + 1}行：${line.trim().slice(0, 40)}`);
  });
  assert.deepEqual(unclassified, [], `用法里出现了既非命令行也非续行的说明内容：\n${unclassified.join('\n')}`);
});

/**
 * 场景：Agent 执行 atb apidocs 不带子命令，确认完整用法块的出口、内容与干净程度。
 * 输入：内存世界装配后执行 atb apidocs。
 * 预期：退出码 1；标准错误以「✗ 用法：」开头；六条 apidocs 子命令的用法都在块里；
 *       标准输出与标准错误合起来没有条目编号。
 * 单号：REQ-20261207-005（SPEC-03）
 */
test('SC-03 atb apidocs 不带参数时打印完整用法块、非 0 退出且没有条目编号', async function testApidocsUsageBlockHasNoItemIds(t) {
  // 输入：内存世界装配后执行 atb apidocs（不带子命令）
  const agent = f_setupWorld(t);
  const result = await agent.run(['apidocs']);

  // 预期 1：用法错误退出——退出码 1、标准错误以「✗ 用法：」开头
  assert.equal(result.code, 1, `atb apidocs 不带参数应以用法错误退出（退出码 1），实际 ${result.code}`);
  assert.ok(result.err.startsWith('✗ 用法：'), `标准错误应以「✗ 用法：」开头，实际开头：${result.err.slice(0, 20)}`);

  // 预期 2：六条 apidocs 子命令的用法都在块里
  for (const command of ['atb apidocs start', 'atb apidocs issue', 'atb apidocs done', 'atb apidocs fail', 'atb apidocs show', 'atb apidocs finalize']) {
    assert.ok(result.err.includes(command), `apidocs 用法块应包含子命令：${command}`);
  }

  // 预期 3：标准输出与标准错误全文都没有条目编号
  const hits = f_itemIdHits(`${result.out}\n${result.err}`);
  assert.deepEqual(hits, [], `apidocs 用法全文不应出现条目编号，命中：\n${hits.join('\n')}`);
});

/**
 * 场景：Agent 分别用五种错误输入执行 atb apidocs（子命令不存在 + 四种缺必填参数）。
 * 输入：内存世界装配后依次执行 apidocs bogus / start / issue / done / finalize。
 * 预期：五种输入都退出码 1、标准错误以「✗」开头；子命令不存在打印完整用法块，
 *       其余四种各打印一行「✗ 用法：atb apidocs <子命令> …」；全部输出没有条目编号。
 * 单号：REQ-20261207-005（SPEC-03）
 */
test('SC-04 atb apidocs 子命令不存在或缺必填参数时打印一行或一块用法、非 0 退出且没有条目编号', async function testApidocsErrorUsageHasNoItemIds(t) {
  // 输入：五种错误输入依次执行
  const agent = f_setupWorld(t);
  const outcomes = [];
  for (const argv of [['bogus'], ['start'], ['issue'], ['done'], ['finalize']]) {
    outcomes.push({ sub: argv[0], result: await agent.run(['apidocs', ...argv]) });
  }

  // 预期 1：五种输入都以用法错误退出——退出码 1、标准错误以「✗」开头
  for (const { sub, result } of outcomes) {
    assert.equal(result.code, 1, `atb apidocs ${sub} 应以用法错误退出（退出码 1），实际 ${result.code}`);
    assert.ok(result.err.startsWith('✗'), `atb apidocs ${sub} 的标准错误应以「✗」开头，实际开头：${result.err.slice(0, 10)}`);
  }

  // 预期 2：子命令不存在打印完整用法块；缺必填参数只打印一行用法
  const bogus = outcomes[0];
  assert.ok(bogus.result.err.includes('✗ 用法：'), '子命令不存在时应打印「✗ 用法：」开头的完整用法块');
  assert.ok(bogus.result.err.includes('atb apidocs start'), '子命令不存在的用法块应列出各子命令');
  for (const { sub, result } of outcomes.slice(1)) {
    const errLines = f_usageLines(result.err);
    assert.equal(errLines.length, 1, `atb apidocs ${sub} 缺必填参数应只打印一行用法，实际 ${errLines.length} 行`);
    assert.ok(errLines[0].startsWith(`✗ 用法：atb apidocs ${sub}`), `atb apidocs ${sub} 的一行用法应以「✗ 用法：atb apidocs ${sub}」开头`);
  }

  // 预期 3：五种输出全文都没有条目编号
  const hits = f_itemIdHits(outcomes.map(({ result }) => `${result.out}\n${result.err}`).join('\n'));
  assert.deepEqual(hits, [], `apidocs 错误用法输出不应出现条目编号，命中：\n${hits.join('\n')}`);
});

/**
 * 场景：终端用户查看独立 loop 帮助。
 * 输入：空看板，分别执行 loop --help、loop help 和不带参数的 loop。
 * 预期：退出码 0，复跑命令和说明在标准输出，标准错误为空，帮助没有条目编号。
 * 单号：BUG-20261213-003
 */
test('SC-07 独立 loop 帮助保留复跑说明且没有条目编号', async function testLoopUsageHasNoItemIds(t) {
  const agent = f_setupWorld(t);
  const hits = [];
  for (const argv of [['loop', '--help'], ['loop', 'help'], ['loop']]) {
    const label = argv.join(' ');
    const result = await agent.run(argv);

    // 预期 1：帮助正常退出并在标准输出中列出复跑命令和说明。
    assert.equal(result.code, 0, `atb ${label} 应正常退出：${result.err}`);
    assert.equal(result.err.trim(), '', `atb ${label} 帮助不应写到标准错误`);
    assert.match(result.out, /^  atb loop fulltest --rerun\s+显式复测：ATB 在项目根重新发起全量测试并留真实结果/m,
      `atb ${label} 应输出复跑命令及其说明`);

    hits.push(...f_itemIdHits(result.out).map(hit => `atb ${label} ${hit}`));
  }

  // 预期 2：三个入口的帮助全文都没有条目编号。
  assert.deepEqual(hits, [], `loop 帮助不应出现条目编号：${hits.join('；')}`);
});

/**
 * 场景：终端用户把无法识别的子命令或缺参调用交给 loop/run。
 * 输入：空看板，依次执行 loop bogus、run、run receipt 和 run bogus demo。
 * 预期：退出码 1，标准错误保留对应诊断和含复跑说明的用法，输出没有条目编号。
 * 单号：BUG-20261213-003
 */
test('SC-08 loop/run 参数错误保留用法且没有条目编号', async function testBatchErrorUsageHasNoItemIds(t) {
  const agent = f_setupWorld(t);
  const scenarios = [
    { argv: ['loop', 'bogus'], diagnostic: '未知子命令：loop bogus' },
    { argv: ['run'], diagnostic: '用法：' },
    { argv: ['run', 'receipt'], diagnostic: '用法：' },
    { argv: ['run', 'bogus', 'demo'], diagnostic: '未知子命令：run bogus' },
  ];
  const hits = [];
  for (const { argv, diagnostic } of scenarios) {
    const label = argv.join(' ');
    const result = await agent.run(argv);

    // 预期 1：参数错误保留退出码和诊断，在标准错误中打印复跑说明。
    assert.equal(result.code, 1, `atb ${label} 应以用法错误退出：${result.err}`);
    assert.equal(result.out.trim(), '', `atb ${label} 的用法错误不应写到标准输出`);
    assert.ok(result.err.includes(diagnostic), `atb ${label} 应输出诊断「${diagnostic}」：${result.err}`);
    assert.match(result.err, /^  atb loop fulltest --rerun\s+显式复测：ATB 在项目根重新发起全量测试并留真实结果/m,
      `atb ${label} 应在标准错误中保留复跑命令及其说明`);

    hits.push(...f_itemIdHits(result.err).map(hit => `atb ${label} ${hit}`));
  }

  // 预期 2：全部参数错误输出都没有条目编号。
  assert.deepEqual(hits, [], `参数错误用法不应出现条目编号：${hits.join('；')}`);
});
