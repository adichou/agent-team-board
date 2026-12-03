## 概览

- 关联提交：3 条（其中纯报告留痕 0 条不计入本报告）
- 开发变更文件：2 个

## 配置变更

- 本轮无

## 测试用例变更

- 统计口径：文件状态、用例增删改与代码差异均相对本轮 AI 开发开始时的工作区（认领时留存基线）；开发前已有且内容未改的测试文件不计开发变更
- 用例总数：2（test-cases.md 登记引用解析到的现存用例）· AI 开发后变更：新增 0 · 修改 0 · 删除 0
- b5647ce test: 工作区目录删了一半后，重试收口永远报「工作区或工作分支已变化」，只能人工删目录 BUG-20261203-004
  - `scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs`（修改文件）：新增用例「注销工作区后只剩已入库残留可重试」「注销工作区后有独有文件应标出路径并保留」；未改 48 个；用例外代码有变更；行 +48 −0
    - + 
    - + // 私有：阻断首次删除后，用真实模拟 Git 注销工作区，再放回残留快照。
    - + async function f_prepareUnregisteredResidue(t, unique) {
    - +   const { agent, git } = f_world(t);
    - +   const { worktree, rel } = await f_prepareCloseoutVerification(agent);
    - +   f_observeCloseoutTests(t, rel, []);
    - +   f_write(worktree.path, 'src/fix.js', f_FIX_JS);
    - +   const command = mgr.command('git');
    - +   t.after(() => command.t_onRun(null));
    - +   command.t_onRun(call => {
    - +     if (!call.argv.includes('worktree') || !call.argv.includes('remove')) return undefined;
    - +     return { status: 128, stdout: '', stderr: 'Directory not empty' };
    - +   });
    - +   await agent.run(['report', f_ID_A, '--summary', '自测通过', '--by', 'w1']);
    - +   assert.match((await f_worktreeOf(agent, f_ID_A))?.reason ?? '', /Directory not empty/, '应已合回且首次删除失败');
    - +   command.t_onRun(null);
    - +   const removed = git.i_run(['worktree', 'remove', worktree.path]);
    - +   assert.equal(removed.status, 0, '环境装配：Git 应注销工作区');
    - +   f_write(worktree.path, 'src/fix.js', f_FIX_JS);
    - +   if (unique) f_write(worktree.path, 'notes.txt', '尚未交付');
    - +   return { agent, git, worktree };
    - + }
    - + 
    - + /**
    - +  * 已入库的残留应能随重试清理。
    - +  * 单号：BUG-20261203-004。
    - +  */
    - + test('注销工作区后只剩已入库残留可重试', async function testRetriesUnregisteredWorktreeResidue(t) {
    - +   const { agent, git, worktree } = await f_prepareUnregisteredResidue(t, false);
    - +   const before = f_commitsOf(git, f_ID_A);
    - +   const retried = await f_retryCleanup(agent, f_ID_A);
    - +   assert.equal(retried.worktreeState, 'merged', retried.reason);
    - +   assert.equal(fs.existsSync(worktree.path), false, "残留目录应删除");
    - +   assert.equal(await f_worktreeOf(agent, f_ID_A), null, "工作区记录应清除");
    - +   assert.deepEqual(f_commitsOf(git, f_ID_A), before, '清理不得重复提交');
    - + });
    - + 
    - + /**
    - +  * 未交付的文件应保留，并在反馈中指出路径。
    - +  * 单号：BUG-20261203-004。
    - +  */
    - + test('注销工作区后有独有文件应标出路径并保留', async function testPreservesUniqueUnregisteredWorktreeFile(t) {
    - +   const { agent, worktree } = await f_prepareUnregisteredResidue(t, true);
    - +   const retried = await f_retryCleanup(agent, f_ID_A);
    - +   assert.equal(retried.worktreeState, 'cleanup-pending', '含独有文件时保持待清理');
    - +   assert.equal(fs.readFileSync(path.join(worktree.path, 'notes.txt'), 'utf8'), '尚未交付', '独有内容应原样保留');
    - +   assert.match(retried.reason, /notes\.txt/, '提示须定位未交付文件');
    - + });

## 公开接口变更

- 本轮无

## 需求说明文档变更

- 4124dd9 doc: 工作区目录删了一半后，重试收口永远报「工作区或工作分支已变化」，只能人工删目录 BUG-20261203-004
  - `agent-team-board/data/bugs/BUG-20261203-004/README.md`（修改文件）：行 +10 −4
    - + ## 问题现象
    - + ## 预期行为
    - + ### 规格
    - + 
    - + - SPEC-01 已合回且 Git 已注销工作区时，若残留仅含与提交一致的文件或 Git 忽略项，重试删除残留及临时引用和记录，结束清理。
    - + - SPEC-02 已合回且 Git 已注销工作区时，若残留含未入库的独有文件，重试保留现场并指出文件路径。
    - + 
    - + ### 界面展示
    - + 
    - + 沿用条目详情的「重试收口」按钮。重试期间显示处理中，完成后显示待测试，发现独有文件时保留清理待处理状态并显示路径。[交互演示](./ui-demo.html)
    - − ## 现象
    - − ## 期望行为
    - − - 重试时若发现 Git 工作区登记已不存在，且目录里只剩已入库文件的残留和被 Git 忽略的文件（没有未入库的独有改动），系统自动清掉残留目录，继续完成收口（删临时分支与停放分支、删工作区记录），条目正常进入待测试。
    - − - 目录里若有未入库的独有改动，仍保留目录并明确提示是哪些文件，由人工处理。

## 本次合回的文件

- `scripts/lib/worktree.mjs`
- `scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs`
- `agent-team-board/data/bugs/BUG-20261203-004/README.md`

## 界面数据

```dev-changes-json
{"itemId":"BUG-20261203-004","commits":3,"excluded":0,"unreadable":[],"timeline":[{"short":"4124dd9","subject":"doc: 工作区目录删了一半后，重试收口永远报「工作区或工作分支已变化」，只能人工删目录 BUG-20261203-004","config":[],"tests":[],"api":[],"docs":[{"path":"agent-team-board/data/bugs/BUG-20261203-004/README.md","status":"M","lines":{"added":["## 问题现象","## 预期行为","### 规格","","- SPEC-01 已合回且 Git 已注销工作区时，若残留仅含与提交一致的文件或 Git 忽略项，重试删除残留及临时引用和记录，结束清理。","- SPEC-02 已合回且 Git 已注销工作区时，若残留含未入库的独有文件，重试保留现场并指出文件路径。","","### 界面展示","","沿用条目详情的「重试收口」按钮。重试期间显示处理中，完成后显示待测试，发现独有文件时保留清理待处理状态并显示路径。[交互演示](./ui-demo.html)"],"removed":["## 现象","## 期望行为","- 重试时若发现 Git 工作区登记已不存在，且目录里只剩已入库文件的残留和被 Git 忽略的文件（没有未入库的独有改动），系统自动清掉残留目录，继续完成收口（删临时分支与停放分支、删工作区记录），条目正常进入待测试。","- 目录里若有未入库的独有改动，仍保留目录并明确提示是哪些文件，由人工处理。"],"addedOmitted":0,"removedOmitted":0,"hunks":[{"start":6,"rows":[{"k":"ctx","t":""},{"k":"ctx","t":"- 引入来源：未定位（排查线索见 design.md）"},{"k":"ctx","t":""},{"k":"del","t":"## 现象"},{"k":"add","t":"## 问题现象"},{"k":"ctx","t":""},{"k":"ctx","t":"条目已合回 dev，只剩本地清理（删工作区目录、临时分支和记录）。这一步里 Git 删工作区目录中途失败：Git 的工作区登记已经删掉，目录却还留着一半文件，报 \u0060Directory not empty\u0060。此后看板上点「重试收口」，每次都报「已合回，清理待处理：工作区或工作分支已变化，已保留」，点多少次都过不去，只能人工删除残留目录后再重试。"},{"k":"ctx","t":""}]},{"start":19,"rows":[{"k":"ctx","t":"3. 在看板点「重试收口」，或执行 \u0060atb worktree-cleanup <条目ID>\u0060。"},{"k":"ctx","t":"4. 每次都得到「已合回，清理待处理：工作区或工作分支已变化，已保留」，条目一直停在清理待处理。"},{"k":"ctx","t":""},{"k":"del","t":"## 期望行为"},{"k":"add","t":"## 预期行为"},{"k":"ctx","t":""},{"k":"del","t":"- 重试时若发现 Git 工作区登记已不存在，且目录里只剩已入库文件的残留和被 Git 忽略的文件（没有未入库的独有改动），系统自动清掉残留目录，继续完成收口（删临时分支与停放分支、删工作区记录），条目正常进入待测试。"},{"k":"del","t":"- 目录里若有未入库的独有改动，仍保留目录并明确提示是哪些文件，由人工处理。"},{"k":"add","t":"### 规格"},{"k":"add","t":""},{"k":"add","t":"- SPEC-01 已合回且 Git 已注销工作区时，若残留仅含与提交一致的文件或 Git 忽略项，重试删除残留及临时引用和记录，结束清理。"},{"k":"add","t":"- SPEC-02 已合回且 Git 已注销工作区时，若残留含未入库的独有文件，重试保留现场并指出文件路径。"},{"k":"add","t":""},{"k":"add","t":"### 界面展示"},{"k":"add","t":""},{"k":"add","t":"沿用条目详情的「重试收口」按钮。重试期间显示处理中，完成后显示待测试，发现独有文件时保留清理待处理状态并显示路径。[交互演示](./ui-demo.html)"}]}]}}],"entryFields":[]},{"short":"b5647ce","subject":"test: 工作区目录删了一半后，重试收口永远报「工作区或工作分支已变化」，只能人工删目录 BUG-20261203-004","config":[],"tests":[{"path":"scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs","status":"M","added":["注销工作区后只剩已入库残留可重试","注销工作区后有独有文件应标出路径并保留"],"removed":[],"modified":[],"unchanged":["SC-01 认领即创建独立工作区","SC-02 退回后再次认领复用同名工作区","SC-03 非 git 项目不创建工作区","SC-04 残留无效目录或 Git 命令失败时认领失败，空目录可以直接用","SC-05 在工作区开发时看板目录不出现本单改动；看板目录的本单草稿随上报保存","SC-06 手工收口：合回为标准分组提交并删除工作区","SC-07 批量收口同口径，运行记录留痕","SC-08 根目录发布文档的差异带回看板目录，保持未提交","SC-09 dev 有新提交时，合回前自动同步","SC-10 合回后再次上报不重复提交","SC-11 同步 dev 有冲突时上报不生效，并指明冲突文件","SC-12 无法核验目标分支时合回失败，转人工","SC-13 看板目录有会冲突的未提交改动时合回失败，不覆盖","SC-14 Git 写入失败后合回失败，用原运行重试成功","SC-15 受阻回执后停放，改动提交到书签分支","SC-16 下一单从 dev 最新创建，不带停放条目的改动","SC-17 手工声明待人工决策后停放，复工再认领复用工作区并同步 dev","SC-18 书签提交失败时工作区和改动都保留","SC-19 批量开发交回分析：退回已接受并保留工作区","SC-20 手工开发交回分析","SC-21 重新分析在工作区里进行，看板目录的文档保持原样","SC-22 续开发复用工作区，合回后看板目录才出现分析修订","SC-23 交回分析被拒绝、重新分析中途退出时，现场不被破坏","SC-24 确认完成后被驳回，从 dev 最新提交重新创建工作区","SC-45 从当前分支创建并合回该分支","SC-46 交回分析不能用看板目录代替失效工作区","SC-47 首次测试分析与后续开发共用条目工作区","SC-49 重试合回会同步已前进的来源分支","本单收口 SC-03 条目工作区测试失败不合回","本单收口 SC-04 即使没有依赖变更也复验主工作区","本单收口 SC-05 仅锁文件变化也安装依赖","本单收口 SC-06 主工作区复验失败也生成检视","本单收口 SC-07 dev 前进则重新验证","本单收口 SC-08 复验重试不重复合回或检视","本单收口 SC-09 依赖安装失败后重试","本单收口 SC-10 单独重试失败的检视","本单收口 SC-11 报告保留三个阶段","SC-PLAN-01 移入计划只提交条目文档","SC-PLAN-02 文档提交失败保留已接受状态","SC-SAVE-01 上报同步前保存条目工作区文档","SC-POST-REPORT-01 合回复验后的报告写入目标提交","SC-POST-REPORT-02 复验失败时报告照样留痕且不残留","SC-POST-REPORT-03 测试报告留痕提交失败后重试只补交一次","SC-POST-REPORT-04 检视报告留痕提交失败后重试只提交一次检视","SC-POST-REPORT-05 测试报告提交失败后人工补提交，重试不重复提交","SC-POST-REPORT-06 检视报告提交失败后人工补提交，重试不重复提交检视","SC-POST-REPORT-07 报告提交后提交号未登记时中断，重试仍完成收口","SC-POST-REPORT-08 复验待重试时主工作区出现别人的提交，重试停下待人工处理"],"harness":true,"unknown":false,"lines":{"added":["","// 私有：阻断首次删除后，用真实模拟 Git 注销工作区，再放回残留快照。","async function f_prepareUnregisteredResidue(t, unique) {","  const { agent, git } = f_world(t);","  const { worktree, rel } = await f_prepareCloseoutVerification(agent);","  f_observeCloseoutTests(t, rel, []);","  f_write(worktree.path, 'src/fix.js', f_FIX_JS);","  const command = mgr.command('git');","  t.after(() => command.t_onRun(null));","  command.t_onRun(call => {","    if (!call.argv.includes('worktree') || !call.argv.includes('remove')) return undefined;","    return { status: 128, stdout: '', stderr: 'Directory not empty' };","  });","  await agent.run(['report', f_ID_A, '--summary', '自测通过', '--by', 'w1']);","  assert.match((await f_worktreeOf(agent, f_ID_A))?.reason ?? '', /Directory not empty/, '应已合回且首次删除失败');","  command.t_onRun(null);","  const removed = git.i_run(['worktree', 'remove', worktree.path]);","  assert.equal(removed.status, 0, '环境装配：Git 应注销工作区');","  f_write(worktree.path, 'src/fix.js', f_FIX_JS);","  if (unique) f_write(worktree.path, 'notes.txt', '尚未交付');","  return { agent, git, worktree };","}","","/**"," * 已入库的残留应能随重试清理。"," * 单号：BUG-20261203-004。"," */","test('注销工作区后只剩已入库残留可重试', async function testRetriesUnregisteredWorktreeResidue(t) {","  const { agent, git, worktree } = await f_prepareUnregisteredResidue(t, false);","  const before = f_commitsOf(git, f_ID_A);","  const retried = await f_retryCleanup(agent, f_ID_A);","  assert.equal(retried.worktreeState, 'merged', retried.reason);","  assert.equal(fs.existsSync(worktree.path), false, \"残留目录应删除\");","  assert.equal(await f_worktreeOf(agent, f_ID_A), null, \"工作区记录应清除\");","  assert.deepEqual(f_commitsOf(git, f_ID_A), before, '清理不得重复提交');","});","","/**"," * 未交付的文件应保留，并在反馈中指出路径。"," * 单号：BUG-20261203-004。"," */","test('注销工作区后有独有文件应标出路径并保留', async function testPreservesUniqueUnregisteredWorktreeFile(t) {","  const { agent, worktree } = await f_prepareUnregisteredResidue(t, true);","  const retried = await f_retryCleanup(agent, f_ID_A);","  assert.equal(retried.worktreeState, 'cleanup-pending', '含独有文件时保持待清理');","  assert.equal(fs.readFileSync(path.join(worktree.path, 'notes.txt'), 'utf8'), '尚未交付', '独有内容应原样保留');","  assert.match(retried.reason, /notes\\.txt/, '提示须定位未交付文件');","});"],"removed":[],"addedOmitted":0,"removedOmitted":0,"hunks":[{"start":1843,"rows":[{"k":"ctx","t":"  assert.deepEqual(f_commitsOf(git, f_ID_A), own, '不得为本次合回新增任何提交');"},{"k":"ctx","t":"  assert.equal(typeof (await f_worktreeOf(agent, f_ID_A))?.path, 'string', '现场应保留待人工处理');"},{"k":"ctx","t":"});"},{"k":"add","t":""},{"k":"add","t":"// 私有：阻断首次删除后，用真实模拟 Git 注销工作区，再放回残留快照。"},{"k":"add","t":"async function f_prepareUnregisteredResidue(t, unique) {"},{"k":"add","t":"  const { agent, git } = f_world(t);"},{"k":"add","t":"  const { worktree, rel } = await f_prepareCloseoutVerification(agent);"},{"k":"add","t":"  f_observeCloseoutTests(t, rel, []);"},{"k":"add","t":"  f_write(worktree.path, 'src/fix.js', f_FIX_JS);"},{"k":"add","t":"  const command = mgr.command('git');"},{"k":"add","t":"  t.after(() => command.t_onRun(null));"},{"k":"add","t":"  command.t_onRun(call => {"},{"k":"add","t":"    if (!call.argv.includes('worktree') || !call.argv.includes('remove')) return undefined;"},{"k":"add","t":"    return { status: 128, stdout: '', stderr: 'Directory not empty' };"},{"k":"add","t":"  });"},{"k":"add","t":"  await agent.run(['report', f_ID_A, '--summary', '自测通过', '--by', 'w1']);"},{"k":"add","t":"  assert.match((await f_worktreeOf(agent, f_ID_A))?.reason ?? '', /Directory not empty/, '应已合回且首次删除失败');"},{"k":"add","t":"  command.t_onRun(null);"},{"k":"add","t":"  const removed = git.i_run(['worktree', 'remove', worktree.path]);"},{"k":"add","t":"  assert.equal(removed.status, 0, '环境装配：Git 应注销工作区');"},{"k":"add","t":"  f_write(worktree.path, 'src/fix.js', f_FIX_JS);"},{"k":"add","t":"  if (unique) f_write(worktree.path, 'notes.txt', '尚未交付');"},{"k":"add","t":"  return { agent, git, worktree };"},{"k":"add","t":"}"},{"k":"add","t":""},{"k":"add","t":"/**"},{"k":"add","t":" * 已入库的残留应能随重试清理。"},{"k":"add","t":" * 单号：BUG-20261203-004。"},{"k":"add","t":" */"},{"k":"add","t":"test('注销工作区后只剩已入库残留可重试', async function testRetriesUnregisteredWorktreeResidue(t) {"},{"k":"add","t":"  const { agent, git, worktree } = await f_prepareUnregisteredResidue(t, false);"},{"k":"add","t":"  const before = f_commitsOf(git, f_ID_A);"},{"k":"add","t":"  const retried = await f_retryCleanup(agent, f_ID_A);"},{"k":"add","t":"  assert.equal(retried.worktreeState, 'merged', retried.reason);"},{"k":"add","t":"  assert.equal(fs.existsSync(worktree.path), false, \"残留目录应删除\");"},{"k":"add","t":"  assert.equal(await f_worktreeOf(agent, f_ID_A), null, \"工作区记录应清除\");"},{"k":"add","t":"  assert.deepEqual(f_commitsOf(git, f_ID_A), before, '清理不得重复提交');"},{"k":"add","t":"});"},{"k":"add","t":""},{"k":"add","t":"/**"},{"k":"add","t":" * 未交付的文件应保留，并在反馈中指出路径。"},{"k":"add","t":" * 单号：BUG-20261203-004。"},{"k":"add","t":" */"},{"k":"add","t":"test('注销工作区后有独有文件应标出路径并保留', async function testPreservesUniqueUnregisteredWorktreeFile(t) {"},{"k":"add","t":"  const { agent, worktree } = await f_prepareUnregisteredResidue(t, true);"},{"k":"add","t":"  const retried = await f_retryCleanup(agent, f_ID_A);"},{"k":"add","t":"  assert.equal(retried.worktreeState, 'cleanup-pending', '含独有文件时保持待清理');"},{"k":"add","t":"  assert.equal(fs.readFileSync(path.join(worktree.path, 'notes.txt'), 'utf8'), '尚未交付', '独有内容应原样保留');"},{"k":"add","t":"  assert.match(retried.reason, /notes\\.txt/, '提示须定位未交付文件');"},{"k":"add","t":"});"}]}]}}],"api":[],"docs":[],"entryFields":[]},{"short":"0642ce8","subject":"fix: 工作区目录删了一半后，重试收口永远报「工作区或工作分支已变化」，只能人工删目录 BUG-20261203-004","config":[],"tests":[],"api":[],"docs":[],"entryFields":[]}],"config":[],"deps":{"files":[],"added":[],"changed":[],"removed":[]},"tests":[],"api":[],"docs":[{"path":"agent-team-board/data/bugs/BUG-20261203-004/README.md","status":"M"}],"entryFields":[],"testBaseline":{"state":"ok"},"testCases":{"total":2,"invalidRefs":[],"added":0,"modified":0,"removed":0,"unknownFiles":0}}
```
