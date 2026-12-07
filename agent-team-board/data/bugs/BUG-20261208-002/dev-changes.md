## 概览

- 关联提交：3 条（其中纯报告留痕 0 条不计入本报告）
- 开发变更文件：4 个

## 配置变更

- 本轮无

## 测试用例变更

- 统计口径：文件状态、用例增删改与代码差异均相对本轮 AI 开发开始时的工作区（认领时留存基线）；开发前已有且内容未改的测试文件不计开发变更
- 用例总数：2（test-cases.md 登记引用解析到的现存用例）· AI 开发后变更：新增 0 · 修改 0 · 删除 0
- 442a7a8 test: 版本计划发布阶段描述优化 BUG-20261208-002
  - `scripts/tests/ui/build/release-desc-bug-20261208-002.test.mjs`（新增文件）：新增用例「SC-01 中文发布说明删除不构建字样且其余保留」「SC-02 英文发布说明同步删除不构建句且其余保留」；行 +111 −0
    - + // BUG-20261208-002 预期行为 EXPECT-01 / EXPECT-02：版本发布页签「尚未发布」流程说明删除
    - + // 「不构建产品源码、不构建官网仓库」，并同步英文词典（两语言其余内容保持原样）。
    - + // 浏览器黑盒用例：真实发布页 + 生产前后端，经 lite 链驱动；发布夹具与
    - + // publish-npm-req-20261127-003.test.mjs 同口径（已合并版本 + 九份已审核文档 + main/dev 同指向
    - + // 发布提交），不点「发布」——不需要 npm 命令替身，测试远端仅作发布链路环境夹具保留。
    - + // 断言约定：页面就绪与语言切换等待用 expect（自动重试；装配问题表现为等待超时），本单新行为的
    - + // 判定用 node:assert（红灯必须是断言失败）。
    - + import assert from 'node:assert/strict';
    - + import { createHash } from 'node:crypto';
    - + import { test } from 'node:test';
    - + import { expect } from '@playwright/test';
    - + 
    - + import { i_openBuild, i_VERSION, i_versionFile } from '../../lib/lite-build-util.mjs';
    - + import { i_PROJECT_ROOT } from '../../lib/lite-board.mjs';
    - + import { i_createPublishRemote, i_installPublishRemote } from '../../lib/publish-remote.mjs';
    - + 
    - + const f_names = ['README.md', 'CHANGELOG.md', 'FEATURES.md', 'AGENTS.md', 'README_en.md', 'CHANGELOG_en.md', 'FEATURES_en.md', 'AGENTS_en.md', 'LICENSE.md'];
    - + const f_files = Object.fromEntries(f_names.map(name => [name, createHash('sha256').update(`# ${name}\n`).digest('hex')]));
    - + const f_reviewed = Object.fromEntries(Object.entries(f_files).map(([name, hash]) => [name, { hash, at: '2026-10-08T04:00:00.000Z' }]));
    - + const f_version = { ...i_VERSION, version: '1.2.3', name: '发布版', status: 'merged', items: [{ itemId: 'REQ-20261008-001', commits: ['01'.repeat(20)] }], review: { files: f_reviewed }, docs: { commitHash: '01'.repeat(20), files: f_files, scopeFp: 'test-scope', scopeStale: false } };
    - + // 描述段删除后必须保留的原句关键片段（中英文）：检查说明 / 步骤顺序 / 逐步执行 / 发布时间口径
    - + const f_ZH_KEPT = ['先按检查规则检查', '依次执行 main 全量测试', '推送 main 与 dev 到 origin', '前一步成功才做下一步', '发布时间取置为已发布那一步的时点'];
    - + const f_EN_KEPT = ['checks run first', 'the actions run in order', 'Each step starts only after the previous one succeeds', 'The release time is taken when the plan is marked'];
    - + 
    - + // 私有：装配「已合并版本 + 九份已审核文档 + main/dev 同指向发布提交」，进入该版本的发布页签
    - + //（未发布空闲态：页签显示「尚未发布。点击「发布」…」流程说明段）。项目不带 npm 发布配置。
    - + async function f_openReleaseTab(t) {
    - +   const f = await i_openBuild(t, { git: false, versions: [f_version], seed(fs) {
    - +     for (const name of f_names) fs.writeFileSync(`${i_PROJECT_ROOT}/${name}`, `# ${name}\n`);
    - +     fs.writeFileSync(`${i_PROJECT_ROOT}/package.json`, JSON.stringify({ name: 'release-demo', version: '1.2.3' }));
    - +   }, async setup(env) {
    - +     t.after(i_installPublishRemote(i_createPublishRemote()));
    - +     assert.equal(env.git.i_run(['init', '-b', 'main']).status, 0, '发布夹具应初始化实际 main 分支');
    - +     assert.equal(env.git.i_run(['add', '--', ...f_names]).status, 0, '发布文档应实际暂存');
    - +     assert.equal(env.git.i_run(['commit', '-m', 'feat: 发布条目 REQ-20261008-001']).status, 0, '发布文档应实际提交');
    - +     const hash = env.git.i_log()[0].hash;
    - +     assert.equal(env.git.i_run(['branch', 'dev', hash]).status, 0, 'dev 应指向实际发布提交');
    - +     assert.equal(env.git.i_run(['switch', 'dev']).status, 0, '发布夹具应在 dev 分支');
    - +     const record = JSON.parse(env.fs.readTextFile(i_versionFile(i_VERSION.id)));
    - +     for (const item of record.items) item.commits = item.commits.map(value => value === '01'.repeat(20) ? hash : value);
    - +     if (record.docs.commitHash === '01'.repeat(20)) record.docs.commitHash = hash;
    - +     env.fs.writeTextFile(i_versionFile(i_VERSION.id), JSON.stringify(record));
    - +   } });
    - +   await f.page.locator(`[data-ver-id="${i_VERSION.id}"]`).click();
    - +   await f.page.locator('[data-step="release"]').click();
    - +   // 就绪信号：流程说明段渲染完成——该段在修复前后都含「前一步成功才做下一步」，不含发布结果态内容
    - +   await expect(f.page.locator('[data-rel-ver] p.muted.small'), '发布页签应显示未发布流程说明段').toContainText('前一步成功才做下一步');
    - +   return f;
    - + }
    - + 
    - + // 私有：等流程说明段文本稳定后读取（语言切换的就地翻译经 MutationObserver 定时器异步完成，
    - + // 主轮询重绘也会短暂带回中文原文；连续多帧一致才取值，到时返回最后一次读数交给用例断言判红灯）。
    - + function f_settledDescText(page) {
    - +   return page.evaluate(() => new Promise((resolve) => {
    - +     const read = () => (document.querySelector('[data-rel-ver] p.muted.small')?.textContent || '').replace(/\s+/g, ' ').trim();
    - +     let last = null;
    - +     let same = 0;
    - +     const deadline = Date.now() + 3000;
    - +     const step = () => {
    - +       const now = read();
    - +       same = now === last ? same + 1 : 0;
    - +       last = now;
    - +       if (same >= 3 || Date.now() > deadline) return resolve(now);
    - +       requestAnimationFrame(() => requestAnimationFrame(step));
    - +     };
    - +     step();
    - +   }));
    - + }
    - + 
    - + /**
    - +  * 场景：中文界面下打开已合并、尚未发布版本的发布页签，流程说明段不再出现「不构建产品源码、
    - +  * 不构建官网仓库」，其余说明内容保持原样（真实页面入口）。
    - +  * 输入：【文件】九份发布文档与无 npm 配置的 package.json 落盘；【Git】九份文档提交进 main、
    - +  * dev 指向同一提交、当前在 dev，版本计划为已合并未发布；【界面】发布模块选中该版本，切到
    - +  * 「发布」步骤页签，读取说明段文本。
    - +  * 预期：说明段不含「不构建产品源码」「不构建官网仓库」；检查说明、步骤顺序、逐步执行与发布
    - +  * 时间口径的原句片段保留。
    - +  * 单号：BUG-20261208-002（预期行为 EXPECT-01）
    - +  */
    - + test('SC-01 中文发布说明删除不构建字样且其余保留', async function testReleaseDescriptionDropsNoBuildPhrase(t) {
    - +   const f = await f_openReleaseTab(t);
    - +   const text = await f.page.locator('[data-rel-ver] p.muted.small').textContent();
    - +   // 预期 1：被删除的短语不再出现在流程说明里
    - +   assert.doesNotMatch(text, /不构建产品源码/, '发布说明不应再出现「不构建产品源码」');
    - +   assert.doesNotMatch(text, /不构建官网仓库/, '发布说明不应再出现「不构建官网仓库」');
    - +   // 预期 2：其余说明内容保持原样——只删短语，不改动其他文字
    - +   for (const kept of f_ZH_KEPT) assert.ok(text.includes(kept), `发布说明应保留原句片段「${kept}」`);
    - + });
    - + 
    - + /**
    - +  * 场景：同一发布页签切到英文界面，流程说明段以英文显示且同步删除「不构建产品源码、不构建官网
    - +  * 仓库」的英文对应句，其余英文内容保持（词典随中文文案同步更新，两语言一致，不得整段残留中文）。
    - +  * 输入：SC-01 同一夹具；【界面】点顶栏语言按钮切到英文，等说明段文本稳定后读取。
    - +  * 预期：英文说明段不再出现 product sources are not built / the website is not built，也不残留
    - +  * 中文原句；检查说明、步骤顺序、逐步执行与发布时间口径的英文句子保留。
    - +  * 单号：BUG-20261208-002（预期行为 EXPECT-02）
    - +  */
    - + test('SC-02 英文发布说明同步删除不构建句且其余保留', async function testEnglishDescriptionSyncedWithRemoval(t) {
    - +   const f = await f_openReleaseTab(t);
    - +   // 输入：点顶栏语言按钮切到英文（html lang 属性变化即切换完成的可观察信号；整页就地翻译随即完成）
    - +   await f.page.locator('#btnLang').click();
    - +   await expect(f.page.locator('html'), '切换后界面语言应为英文').toHaveAttribute('lang', 'en');
    - +   const text = await f_settledDescText(f.page);
    - +   // 预期 1：被删除短语的英文对应句不再出现
    - +   assert.doesNotMatch(text, /product sources are not built/, '英文发布说明不应再出现 product sources are not built');
    - +   assert.doesNotMatch(text, /the website is not built/, '英文发布说明不应再出现 the website is not built');
    - +   // 预期 2：词典与中文原句同步——键失同步时英文界面会整段显示中文，不得残留
    - +   assert.doesNotMatch(text, /不构建/, '英文发布说明不应残留中文原句');
    - +   // 预期 3：其余英文内容保持原样——只删对应短语，不改动其他英文文字
    - +   for (const kept of f_EN_KEPT) assert.ok(text.includes(kept), `英文发布说明应保留原句片段「${kept}」`);
    - + });

## 公开接口变更

- 本轮无

## 需求说明文档变更

- add1ce1 doc: 版本计划发布阶段描述优化 BUG-20261208-002
  - `agent-team-board/data/bugs/BUG-20261208-002/README.md`（修改文件）：行 +43 −5
    - + - 归属：独立 Bug
    - + - 引入来源：REQ-20261201-010（该条目整段改写发布说明句，把 REQ-20260929-002 时代的行为口径「不构建产品源码、不构建官网仓库」并进了长文案；提交 b9df4cca 经 git log -S 核验，条目经 atb list 核验在册）
    - + ## 问题现象
    - + 版本计划「发布」页签在版本尚未发布时显示一段流程说明（灰色小字）：「尚未发布。点击「发布」：先按检查规则检查……发布时间取置为已发布那一步的时点。」用户要求把其中的「不构建产品源码、不构建官网仓库」删掉——发布动作本身没有变化，只是这段说明里不需要这句话。
    - + 这是用户在登记单里直接引用界面原文提出的文字修改要求（用户报告）。现象必现：该段是固定文案，每次打开未发布版本的发布页签都会显示，与环境、数据无关。已在代码中核实位置：说明段由 `scripts/web/build.js` 的发布页签渲染（未发布空闲态分支），英文词典在 `scripts/web/i18n.js`。
    - + 
    - + 核实代码时发现一个相邻事实：英文界面下这一整段从来没有翻译过，始终显示中文。原因是页面把「尚未发布。」和后面的长句写在同一个文本节点里，而英文词典的键只有长句本身（还要求整段精确匹配才翻译），永远匹配不上。本单修改这句文案时词典键必须跟着改，顺带把这个匹配问题一起修正（见 EXPECT-02）。
    - + 
    - + 影响范围：仅界面文案。发布流程行为不受影响——发布仍然不构建产品源码与官网仓库（该口径由 REQ-20260929-002 确定），发布时间仍取置为已发布那一步的时点；本单不改任何发布动作。
    - + 
    - + 待确认线索（默认不改动，等人工确认后另行处理）：发布动作清单的第 4 步说明「将版本计划 … 状态更新为「已发布」（v…；发布时间取这一步完成的时点，不构建官网仓库）」也含「不构建官网仓库」字样（`scripts/lib/build-publish.mjs` 的发布计划步骤文本）。用户本次只引用了页签说明那句，未提及这一处，本单不改它。
    - + 
    - + 1. 准备环境与数据：打开看板 Web 界面，进入一个含「已合并、尚未发布」版本计划的项目。
    - + 2. 从真实入口操作：点顶栏「发布」进入发布模块 → 点选该版本 → 点「发布」步骤页签。
    - + 3. 记录出现问题的位置及结果：页签下方灰色说明段「尚未发布。点击「发布」：……」里出现「不构建产品源码、不构建官网仓库」；再点顶栏「EN」切到英文界面，该段仍整段显示中文原文（英文翻译从未生效，见问题现象）。
    - + ## 预期行为
    - + 
    - + ### EXPECT-01 中文说明删除「不构建产品源码、不构建官网仓库」，其余内容不变
    - + 
    - + - 前置条件：已合并、尚未发布的版本的发布页签（正常流程）。
    - + - 操作：打开该版本的发布页签，读取说明段文字。
    - + - 预期结果：说明段不再出现「不构建产品源码」「不构建官网仓库」；其余内容逐段保留原样——检查规则说明（「先按检查规则检查，有不通过项会明确提示且不进入发布」）、步骤顺序（「依次执行 main 全量测试、推送 main 与 dev 到 origin、把版本计划状态更新为「已发布」、发布到 npm（未配置 npm 时跳过）」）、逐步执行口径（「前一步成功才做下一步」）、发布时间口径（「发布时间取置为已发布那一步的时点」）。
    - + - 不可改变的行为：发布流程本身不变——仍然不构建产品源码与官网仓库，发布时间仍取置为已发布那一步的时点；发布动作、顺序、确认流程均不改，只改说明文字。
    - + - 异常与边界：「当前版本未合并，请先完成合并入 main。」的提示逻辑不变（未合并版本仍照常显示）；发布加载中、读取失败、执行中、成功、失败、npm 待核对等其他状态的面板文字不在本单范围，保持原样。
    - + 
    - + ### EXPECT-02 英文说明同步更新，两语言一致
    - + 
    - + - 前置条件：同 EXPECT-01；点顶栏「EN」把界面切到英文。
    - + - 预期结果：该说明段以英文显示，不再整段残留中文；英文里不出现 "product sources are not built"、"the website is not built"（被删短语的英文对应表述）；其余英文内容保留——检查先行（checks run first）、步骤顺序（the actions run in order…）、逐步执行（Each step starts only after the previous one succeeds）、发布时间口径（The release time is taken when the plan is marked "Published"）；切回中文后显示删除短语后的新句。
    - + - 约束：按中英文同步口径（界面文案集中在 scripts/web/i18n.js、两语言必须同步的既有规则，见 AGENTS.md 与 design.md），词典随新中文文案同步更新，且词典键要与页面实际文本精确匹配，使英文界面真正翻译该段（当前键与文本结构不匹配导致英文从未翻译，随本单一并修正）。
    - + 
    - + ### 界面设计
    - + 
    - + 纯文案修改，无布局与控件变化：
    - + 
    - + - 位置与样式不变：仍是发布页签内、发布按钮下方的灰色小字说明段，字号、颜色、位置均不动。
    - + - 正常态（未发布空闲）：中文显示删除短语后的新句；英文界面显示对应英文（修复前英文整段显示中文）。
    - + - 其他状态不受影响：加载中（「正在加载发布记录…」）、读取失败、执行中、发布成功、发布失败、npm 待核对各状态的面板文字本单都不改。
    - + - 对照演示：[ui-demo.html](./ui-demo.html)——左侧「修复前（缺陷现象）」、右侧「修复后（预期）」对照，可切换中文 / 英文查看两种语言下的说明文字。
    - + 
    - + #### 界面展示
    - + 
    - + [./ui-demo.html](./ui-demo.html)（单文件演示，浏览器直接打开可交互）：顶部按钮切换中文 / English；左右两栏对照同一发布页签空闲态的说明段——修复前中文含「不构建产品源码、不构建官网仓库」且英文界面错显中文原文，修复后中文只删该短语、英文正常显示且不含对应表述；其余布局（发布按钮、说明段位置与样式）两侧一致，体现「只改文字、不动布局」。
    - − - 归属：独立 Bug（引入来源见 design.md）
    - − ## 现象
    - − 尚未发布。点击「发布」：先按检查规则检查，有不通过项会明确提示且不进入发布；全部通过并二次确认后，依次执行 main 全量测试、推送 main 与 dev 到 origin、把版本计划状态更新为「已发布」、发布到 npm（未配置 npm 时跳过），前一步成功才做下一步；不构建产品源码、不构建官网仓库，发布时间取置为已发布那一步的时点。当前版本未合并，请先完成合并入 main。    这句话删除「不构建产品源码、不构建官网仓库」
    - − 1.
    - − ## 期望行为
  - `agent-team-board/data/bugs/BUG-20261208-002/design.md`（修改文件）：行 +20 −12
    - + - 引入来源：REQ-20261201-010（该条目目录已核验存在；其提交 b9df4cca「点击发布时先跑 main 全量测试并推送 main 和 dev 到远端……」把发布说明句整段改写，形成了现在含「不构建产品源码、不构建官网仓库」的形态，英文词典键同步写入）
    - + 说明句在 REQ-20261201-010 整段改写时，把 REQ-20260929-002 时代的行为口径「不构建产品源码、不构建官网仓库」并进了同一句长文案。行为本身仍然成立（发布确实不构建产品源码与官网），但作为界面说明属于冗余信息，用户要求删除。
    - + 
    - + 顺带核实的相邻缺陷：英文词典是「整段文本节点精确匹配」才翻译（scripts/web/i18n.js 的 f_translateTree / f_tEn 口径），而这段说明在页面上是「尚未发布。」＋长句连在同一个文本节点里，词典键只有长句本身——精确匹配永远不命中，所以英文界面该段从未翻译过，始终显示中文。旧词典键会随本次文案修改一起失效，正好借这次改文案把键与文本的匹配关系一并理顺。
    - + 
    - + 改两处、发布行为零变化：
    - + 1. **说明文案**（scripts/web/build.js `renderReleasePane` 未发布空闲态分支）：删除「不构建产品源码、不构建官网仓库，」共 16 字（含顿号与逗号），句子其余部分一字不动。
    - + 2. **英文词典**（scripts/web/i18n.js）：词典键随新中文文案同步更新，英文值删除 "product sources are not built and the website is not built." 对应表述；同时保证键与页面实际文本能精确匹配——具体方式开发自选（如把「尚未发布。」拆成独立文本节点/元素，或将词典键改为含前缀的整段文本），验收以 README 的 EXPECT-01 / EXPECT-02 页面断言为准，不绑定实现写法。
    - + 
    - + 明确不做：
    - + 
    - + - 不改发布动作、步骤顺序、确认流程与发布时间口径（REQ-20260929-002 / REQ-20261201-010 的行为口径原样保留）。
    - + - 不改发布动作清单步骤文本——「将版本计划 … 状态更新为「已发布」（…，不构建官网仓库）」这行含「不构建官网仓库」，但用户未提及，本单不动；是否一并删除已在 README 记为待确认线索，等人工决定。
    - + - 不改发布页其他状态（加载 / 失败 / 执行中 / 成功 / npm 待核对）的任何文字。
    - + 
    - + **开源选型（REQ-20260909-015）**：纯文案与词典修改，无新增依赖，不涉及开源库引入，不创建 licenses.md。
    - + 
    - + 
    - + - 文案是界面可观察行为，由 `scripts/tests/ui/build/release-desc-bug-20261208-002.test.mjs` 两个红灯用例守护（EXPECT-01 中文、EXPECT-02 英文）；实现后两例转绿即达标。
    - + - 词典匹配方式的调整只影响这一段的翻译路径；既有 i18n 守护用例（scripts/tests/ui/i18n/i18n-wiring.test.mjs、scripts/tests/ui/site/site-i18n.test.mjs 等）不引用本段文案，不受影响。
    - − 本 Bug 由哪个需求 / Bug 引入？登记时可暂空或写「未定位」，修复阶段必须归因（三选一，禁止编造）：
    - − - 引入来源：REQ-… / BUG-…（编号需经 `atb list` 核验真实存在）
    - − - 引入来源：未定位（排查过程：…）
    - − - （登记时暂空：尚未排查）
    - − 
    - − **开源选型（REQ-20260909-015）**：动手自研前先评估是否有成熟、维护中的开源库，优先复用——以依赖方式引入
    - − （Node/Web 项目走 npm，Apple 平台走 SPM / CocoaPods），禁止复制开源库源码进项目仓库；仅当库无包分发渠道
    - − 且确需使用时才允许 vendor（内嵌源码），须在 licenses.md 标注复制范围与原因。License 只用开源友好白名单：
    - − MIT / Apache-2.0 / BSD-2-Clause / BSD-3-Clause / ISC / 0BSD / Unlicense；GPL / LGPL / AGPL / SSPL 等
    - − 强传染许可及 License 不明的库禁止引入。自研须写明理由（三选一）：引用了哪些库 / 无合适库的原因 /
    - − 引入成本高于自研的原因。引入开源库须在条目目录维护 licenses.md（库名 / 版本 / 引入方式 / License / 仓库地址），
    - − 未使用开源库的条目不创建该文件。

## 本次合回的文件

- `scripts/web/build.js`
- `scripts/web/i18n.js`
- `scripts/tests/ui/build/release-desc-bug-20261208-002.test.mjs`
- `agent-team-board/data/bugs/BUG-20261208-002/README.md`
- `agent-team-board/data/bugs/BUG-20261208-002/design.md`

## 界面数据

```dev-changes-json
{"itemId":"BUG-20261208-002","commits":3,"excluded":0,"unreadable":[],"timeline":[{"short":"add1ce1","subject":"doc: 版本计划发布阶段描述优化 BUG-20261208-002","config":[],"tests":[],"api":[],"docs":[{"path":"agent-team-board/data/bugs/BUG-20261208-002/README.md","status":"M","lines":{"added":["- 归属：独立 Bug","- 引入来源：REQ-20261201-010（该条目整段改写发布说明句，把 REQ-20260929-002 时代的行为口径「不构建产品源码、不构建官网仓库」并进了长文案；提交 b9df4cca 经 git log -S 核验，条目经 atb list 核验在册）","## 问题现象","版本计划「发布」页签在版本尚未发布时显示一段流程说明（灰色小字）：「尚未发布。点击「发布」：先按检查规则检查……发布时间取置为已发布那一步的时点。」用户要求把其中的「不构建产品源码、不构建官网仓库」删掉——发布动作本身没有变化，只是这段说明里不需要这句话。","这是用户在登记单里直接引用界面原文提出的文字修改要求（用户报告）。现象必现：该段是固定文案，每次打开未发布版本的发布页签都会显示，与环境、数据无关。已在代码中核实位置：说明段由 \u0060scripts/web/build.js\u0060 的发布页签渲染（未发布空闲态分支），英文词典在 \u0060scripts/web/i18n.js\u0060。","","核实代码时发现一个相邻事实：英文界面下这一整段从来没有翻译过，始终显示中文。原因是页面把「尚未发布。」和后面的长句写在同一个文本节点里，而英文词典的键只有长句本身（还要求整段精确匹配才翻译），永远匹配不上。本单修改这句文案时词典键必须跟着改，顺带把这个匹配问题一起修正（见 EXPECT-02）。","","影响范围：仅界面文案。发布流程行为不受影响——发布仍然不构建产品源码与官网仓库（该口径由 REQ-20260929-002 确定），发布时间仍取置为已发布那一步的时点；本单不改任何发布动作。","","待确认线索（默认不改动，等人工确认后另行处理）：发布动作清单的第 4 步说明「将版本计划 … 状态更新为「已发布」（v…；发布时间取这一步完成的时点，不构建官网仓库）」也含「不构建官网仓库」字样（\u0060scripts/lib/build-publish.mjs\u0060 的发布计划步骤文本）。用户本次只引用了页签说明那句，未提及这一处，本单不改它。","","1. 准备环境与数据：打开看板 Web 界面，进入一个含「已合并、尚未发布」版本计划的项目。","2. 从真实入口操作：点顶栏「发布」进入发布模块 → 点选该版本 → 点「发布」步骤页签。","3. 记录出现问题的位置及结果：页签下方灰色说明段「尚未发布。点击「发布」：……」里出现「不构建产品源码、不构建官网仓库」；再点顶栏「EN」切到英文界面，该段仍整段显示中文原文（英文翻译从未生效，见问题现象）。","## 预期行为","","### EXPECT-01 中文说明删除「不构建产品源码、不构建官网仓库」，其余内容不变","","- 前置条件：已合并、尚未发布的版本的发布页签（正常流程）。","- 操作：打开该版本的发布页签，读取说明段文字。","- 预期结果：说明段不再出现「不构建产品源码」「不构建官网仓库」；其余内容逐段保留原样——检查规则说明（「先按检查规则检查，有不通过项会明确提示且不进入发布」）、步骤顺序（「依次执行 main 全量测试、推送 main 与 dev 到 origin、把版本计划状态更新为「已发布」、发布到 npm（未配置 npm 时跳过）」）、逐步执行口径（「前一步成功才做下一步」）、发布时间口径（「发布时间取置为已发布那一步的时点」）。","- 不可改变的行为：发布流程本身不变——仍然不构建产品源码与官网仓库，发布时间仍取置为已发布那一步的时点；发布动作、顺序、确认流程均不改，只改说明文字。","- 异常与边界：「当前版本未合并，请先完成合并入 main。」的提示逻辑不变（未合并版本仍照常显示）；发布加载中、读取失败、执行中、成功、失败、npm 待核对等其他状态的面板文字不在本单范围，保持原样。","","### EXPECT-02 英文说明同步更新，两语言一致","","- 前置条件：同 EXPECT-01；点顶栏「EN」把界面切到英文。","- 预期结果：该说明段以英文显示，不再整段残留中文；英文里不出现 \"product sources are not built\"、\"the website is not built\"（被删短语的英文对应表述）；其余英文内容保留——检查先行（checks run first）、步骤顺序（the actions run in order…）、逐步执行（Each step starts only after the previous one succeeds）、发布时间口径（The release time is taken when the plan is marked \"Published\"）；切回中文后显示删除短语后的新句。","- 约束：按中英文同步口径（界面文案集中在 scripts/web/i18n.js、两语言必须同步的既有规则，见 AGENTS.md 与 design.md），词典随新中文文案同步更新，且词典键要与页面实际文本精确匹配，使英文界面真正翻译该段（当前键与文本结构不匹配导致英文从未翻译，随本单一并修正）。","","### 界面设计","","纯文案修改，无布局与控件变化：","","- 位置与样式不变：仍是发布页签内、发布按钮下方的灰色小字说明段，字号、颜色、位置均不动。","- 正常态（未发布空闲）：中文显示删除短语后的新句；英文界面显示对应英文（修复前英文整段显示中文）。","- 其他状态不受影响：加载中（「正在加载发布记录…」）、读取失败、执行中、发布成功、发布失败、npm 待核对各状态的面板文字本单都不改。","- 对照演示：[ui-demo.html](./ui-demo.html)——左侧「修复前（缺陷现象）」、右侧「修复后（预期）」对照，可切换中文 / 英文查看两种语言下的说明文字。","","#### 界面展示","","[./ui-demo.html](./ui-demo.html)（单文件演示，浏览器直接打开可交互）：顶部按钮切换中文 / English；左右两栏对照同一发布页签空闲态的说明段——修复前中文含「不构建产品源码、不构建官网仓库」且英文界面错显中文原文，修复后中文只删该短语、英文正常显示且不含对应表述；其余布局（发布按钮、说明段位置与样式）两侧一致，体现「只改文字、不动布局」。"],"removed":["- 归属：独立 Bug（引入来源见 design.md）","## 现象","尚未发布。点击「发布」：先按检查规则检查，有不通过项会明确提示且不进入发布；全部通过并二次确认后，依次执行 main 全量测试、推送 main 与 dev 到 origin、把版本计划状态更新为「已发布」、发布到 npm（未配置 npm 时跳过），前一步成功才做下一步；不构建产品源码、不构建官网仓库，发布时间取置为已发布那一步的时点。当前版本未合并，请先完成合并入 main。    这句话删除「不构建产品源码、不构建官网仓库」","1.","## 期望行为"],"addedOmitted":0,"removedOmitted":0,"hunks":[{"start":1,"rows":[{"k":"ctx","t":"# BUG-20261208-002 版本计划发布阶段描述优化"},{"k":"ctx","t":""},{"k":"ctx","t":"- 状态：submitted（待人工接受）"},{"k":"del","t":"- 归属：独立 Bug（引入来源见 design.md）"},{"k":"add","t":"- 归属：独立 Bug"},{"k":"add","t":"- 引入来源：REQ-20261201-010（该条目整段改写发布说明句，把 REQ-20260929-002 时代的行为口径「不构建产品源码、不构建官网仓库」并进了长文案；提交 b9df4cca 经 git log -S 核验，条目经 atb list 核验在册）"},{"k":"ctx","t":"- 创建：2026-12-07T16:48:43.636Z"},{"k":"ctx","t":""},{"k":"del","t":"## 现象"},{"k":"add","t":"## 问题现象"},{"k":"ctx","t":""},{"k":"del","t":"尚未发布。点击「发布」：先按检查规则检查，有不通过项会明确提示且不进入发布；全部通过并二次确认后，依次执行 main 全量测试、推送 main 与 dev 到 origin、把版本计划状态更新为「已发布」、发布到 npm（未配置 npm 时跳过），前一步成功才做下一步；不构建产品源码、不构建官网仓库，发布时间取置为已发布那一步的时点。当前版本未合并，请先完成合并入 main。    这句话删除「不构建产品源码、不构建官网仓库」"},{"k":"add","t":"版本计划「发布」页签在版本尚未发布时显示一段流程说明（灰色小字）：「尚未发布。点击「发布」：先按检查规则检查……发布时间取置为已发布那一步的时点。」用户要求把其中的「不构建产品源码、不构建官网仓库」删掉——发布动作本身没有变化，只是这段说明里不需要这句话。"},{"k":"ctx","t":""},{"k":"add","t":"这是用户在登记单里直接引用界面原文提出的文字修改要求（用户报告）。现象必现：该段是固定文案，每次打开未发布版本的发布页签都会显示，与环境、数据无关。已在代码中核实位置：说明段由 \u0060scripts/web/build.js\u0060 的发布页签渲染（未发布空闲态分支），英文词典在 \u0060scripts/web/i18n.js\u0060。"},{"k":"add","t":""},{"k":"add","t":"核实代码时发现一个相邻事实：英文界面下这一整段从来没有翻译过，始终显示中文。原因是页面把「尚未发布。」和后面的长句写在同一个文本节点里，而英文词典的键只有长句本身（还要求整段精确匹配才翻译），永远匹配不上。本单修改这句文案时词典键必须跟着改，顺带把这个匹配问题一起修正（见 EXPECT-02）。"},{"k":"add","t":""},{"k":"add","t":"影响范围：仅界面文案。发布流程行为不受影响——发布仍然不构建产品源码与官网仓库（该口径由 REQ-20260929-002 确定），发布时间仍取置为已发布那一步的时点；本单不改任何发布动作。"},{"k":"add","t":""},{"k":"add","t":"待确认线索（默认不改动，等人工确认后另行处理）：发布动作清单的第 4 步说明「将版本计划 … 状态更新为「已发布」（v…；发布时间取这一步完成的时点，不构建官网仓库）」也含「不构建官网仓库」字样（\u0060scripts/lib/build-publish.mjs\u0060 的发布计划步骤文本）。用户本次只引用了页签说明那句，未提及这一处，本单不改它。"},{"k":"add","t":""},{"k":"ctx","t":"## 复现步骤"},{"k":"ctx","t":""},{"k":"del","t":"1."},{"k":"add","t":"1. 准备环境与数据：打开看板 Web 界面，进入一个含「已合并、尚未发布」版本计划的项目。"},{"k":"add","t":"2. 从真实入口操作：点顶栏「发布」进入发布模块 → 点选该版本 → 点「发布」步骤页签。"},{"k":"add","t":"3. 记录出现问题的位置及结果：页签下方灰色说明段「尚未发布。点击「发布」：……」里出现「不构建产品源码、不构建官网仓库」；再点顶栏「EN」切到英文界面，该段仍整段显示中文原文（英文翻译从未生效，见问题现象）。"},{"k":"ctx","t":""},{"k":"del","t":"## 期望行为"},{"k":"add","t":"## 预期行为"},{"k":"add","t":""},{"k":"add","t":"### EXPECT-01 中文说明删除「不构建产品源码、不构建官网仓库」，其余内容不变"},{"k":"add","t":""},{"k":"add","t":"- 前置条件：已合并、尚未发布的版本的发布页签（正常流程）。"},{"k":"add","t":"- 操作：打开该版本的发布页签，读取说明段文字。"},{"k":"add","t":"- 预期结果：说明段不再出现「不构建产品源码」「不构建官网仓库」；其余内容逐段保留原样——检查规则说明（「先按检查规则检查，有不通过项会明确提示且不进入发布」）、步骤顺序（「依次执行 main 全量测试、推送 main 与 dev 到 origin、把版本计划状态更新为「已发布」、发布到 npm（未配置 npm 时跳过）」）、逐步执行口径（「前一步成功才做下一步」）、发布时间口径（「发布时间取置为已发布那一步的时点」）。"},{"k":"add","t":"- 不可改变的行为：发布流程本身不变——仍然不构建产品源码与官网仓库，发布时间仍取置为已发布那一步的时点；发布动作、顺序、确认流程均不改，只改说明文字。"},{"k":"add","t":"- 异常与边界：「当前版本未合并，请先完成合并入 main。」的提示逻辑不变（未合并版本仍照常显示）；发布加载中、读取失败、执行中、成功、失败、npm 待核对等其他状态的面板文字不在本单范围，保持原样。"},{"k":"add","t":""},{"k":"add","t":"### EXPECT-02 英文说明同步更新，两语言一致"},{"k":"add","t":""},{"k":"add","t":"- 前置条件：同 EXPECT-01；点顶栏「EN」把界面切到英文。"},{"k":"add","t":"- 预期结果：该说明段以英文显示，不再整段残留中文；英文里不出现 \"product sources are not built\"、\"the website is not built\"（被删短语的英文对应表述）；其余英文内容保留——检查先行（checks run first）、步骤顺序（the actions run in order…）、逐步执行（Each step starts only after the previous one succeeds）、发布时间口径（The release time is taken when the plan is marked \"Published\"）；切回中文后显示删除短语后的新句。"},{"k":"add","t":"- 约束：按中英文同步口径（界面文案集中在 scripts/web/i18n.js、两语言必须同步的既有规则，见 AGENTS.md 与 design.md），词典随新中文文案同步更新，且词典键要与页面实际文本精确匹配，使英文界面真正翻译该段（当前键与文本结构不匹配导致英文从未翻译，随本单一并修正）。"},{"k":"add","t":""},{"k":"add","t":"### 界面设计"},{"k":"add","t":""},{"k":"add","t":"纯文案修改，无布局与控件变化："},{"k":"add","t":""},{"k":"add","t":"- 位置与样式不变：仍是发布页签内、发布按钮下方的灰色小字说明段，字号、颜色、位置均不动。"},{"k":"add","t":"- 正常态（未发布空闲）：中文显示删除短语后的新句；英文界面显示对应英文（修复前英文整段显示中文）。"},{"k":"add","t":"- 其他状态不受影响：加载中（「正在加载发布记录…」）、读取失败、执行中、发布成功、发布失败、npm 待核对各状态的面板文字本单都不改。"},{"k":"add","t":"- 对照演示：[ui-demo.html](./ui-demo.html)——左侧「修复前（缺陷现象）」、右侧「修复后（预期）」对照，可切换中文 / 英文查看两种语言下的说明文字。"},{"k":"add","t":""},{"k":"add","t":"#### 界面展示"},{"k":"add","t":""},{"k":"add","t":"[./ui-demo.html](./ui-demo.html)（单文件演示，浏览器直接打开可交互）：顶部按钮切换中文 / English；左右两栏对照同一发布页签空闲态的说明段——修复前中文含「不构建产品源码、不构建官网仓库」且英文界面错显中文原文，修复后中文只删该短语、英文正常显示且不含对应表述；其余布局（发布按钮、说明段位置与样式）两侧一致，体现「只改文字、不动布局」。"}]}]}},{"path":"agent-team-board/data/bugs/BUG-20261208-002/design.md","status":"M","lines":{"added":["- 引入来源：REQ-20261201-010（该条目目录已核验存在；其提交 b9df4cca「点击发布时先跑 main 全量测试并推送 main 和 dev 到远端……」把发布说明句整段改写，形成了现在含「不构建产品源码、不构建官网仓库」的形态，英文词典键同步写入）","说明句在 REQ-20261201-010 整段改写时，把 REQ-20260929-002 时代的行为口径「不构建产品源码、不构建官网仓库」并进了同一句长文案。行为本身仍然成立（发布确实不构建产品源码与官网），但作为界面说明属于冗余信息，用户要求删除。","","顺带核实的相邻缺陷：英文词典是「整段文本节点精确匹配」才翻译（scripts/web/i18n.js 的 f_translateTree / f_tEn 口径），而这段说明在页面上是「尚未发布。」＋长句连在同一个文本节点里，词典键只有长句本身——精确匹配永远不命中，所以英文界面该段从未翻译过，始终显示中文。旧词典键会随本次文案修改一起失效，正好借这次改文案把键与文本的匹配关系一并理顺。","","改两处、发布行为零变化：","1. **说明文案**（scripts/web/build.js \u0060renderReleasePane\u0060 未发布空闲态分支）：删除「不构建产品源码、不构建官网仓库，」共 16 字（含顿号与逗号），句子其余部分一字不动。","2. **英文词典**（scripts/web/i18n.js）：词典键随新中文文案同步更新，英文值删除 \"product sources are not built and the website is not built.\" 对应表述；同时保证键与页面实际文本能精确匹配——具体方式开发自选（如把「尚未发布。」拆成独立文本节点/元素，或将词典键改为含前缀的整段文本），验收以 README 的 EXPECT-01 / EXPECT-02 页面断言为准，不绑定实现写法。","","明确不做：","","- 不改发布动作、步骤顺序、确认流程与发布时间口径（REQ-20260929-002 / REQ-20261201-010 的行为口径原样保留）。","- 不改发布动作清单步骤文本——「将版本计划 … 状态更新为「已发布」（…，不构建官网仓库）」这行含「不构建官网仓库」，但用户未提及，本单不动；是否一并删除已在 README 记为待确认线索，等人工决定。","- 不改发布页其他状态（加载 / 失败 / 执行中 / 成功 / npm 待核对）的任何文字。","","**开源选型（REQ-20260909-015）**：纯文案与词典修改，无新增依赖，不涉及开源库引入，不创建 licenses.md。","","","- 文案是界面可观察行为，由 \u0060scripts/tests/ui/build/release-desc-bug-20261208-002.test.mjs\u0060 两个红灯用例守护（EXPECT-01 中文、EXPECT-02 英文）；实现后两例转绿即达标。","- 词典匹配方式的调整只影响这一段的翻译路径；既有 i18n 守护用例（scripts/tests/ui/i18n/i18n-wiring.test.mjs、scripts/tests/ui/site/site-i18n.test.mjs 等）不引用本段文案，不受影响。"],"removed":["本 Bug 由哪个需求 / Bug 引入？登记时可暂空或写「未定位」，修复阶段必须归因（三选一，禁止编造）：","- 引入来源：REQ-… / BUG-…（编号需经 \u0060atb list\u0060 核验真实存在）","- 引入来源：未定位（排查过程：…）","- （登记时暂空：尚未排查）","","**开源选型（REQ-20260909-015）**：动手自研前先评估是否有成熟、维护中的开源库，优先复用——以依赖方式引入","（Node/Web 项目走 npm，Apple 平台走 SPM / CocoaPods），禁止复制开源库源码进项目仓库；仅当库无包分发渠道","且确需使用时才允许 vendor（内嵌源码），须在 licenses.md 标注复制范围与原因。License 只用开源友好白名单：","MIT / Apache-2.0 / BSD-2-Clause / BSD-3-Clause / ISC / 0BSD / Unlicense；GPL / LGPL / AGPL / SSPL 等","强传染许可及 License 不明的库禁止引入。自研须写明理由（三选一）：引用了哪些库 / 无合适库的原因 /","引入成本高于自研的原因。引入开源库须在条目目录维护 licenses.md（库名 / 版本 / 引入方式 / License / 仓库地址），","未使用开源库的条目不创建该文件。"],"addedOmitted":0,"removedOmitted":0,"hunks":[{"start":4,"rows":[{"k":"ctx","t":""},{"k":"ctx","t":"## 引入来源（源单）"},{"k":"ctx","t":""},{"k":"del","t":"本 Bug 由哪个需求 / Bug 引入？登记时可暂空或写「未定位」，修复阶段必须归因（三选一，禁止编造）："},{"k":"add","t":"- 引入来源：REQ-20261201-010（该条目目录已核验存在；其提交 b9df4cca「点击发布时先跑 main 全量测试并推送 main 和 dev 到远端……」把发布说明句整段改写，形成了现在含「不构建产品源码、不构建官网仓库」的形态，英文词典键同步写入）"},{"k":"ctx","t":""},{"k":"del","t":"- 引入来源：REQ-… / BUG-…（编号需经 \u0060atb list\u0060 核验真实存在）"},{"k":"del","t":"- 引入来源：未定位（排查过程：…）"},{"k":"del","t":"- （登记时暂空：尚未排查）"},{"k":"del","t":""},{"k":"ctx","t":"## 根因分析"},{"k":"ctx","t":""},{"k":"add","t":"说明句在 REQ-20261201-010 整段改写时，把 REQ-20260929-002 时代的行为口径「不构建产品源码、不构建官网仓库」并进了同一句长文案。行为本身仍然成立（发布确实不构建产品源码与官网），但作为界面说明属于冗余信息，用户要求删除。"},{"k":"add","t":""},{"k":"add","t":"顺带核实的相邻缺陷：英文词典是「整段文本节点精确匹配」才翻译（scripts/web/i18n.js 的 f_translateTree / f_tEn 口径），而这段说明在页面上是「尚未发布。」＋长句连在同一个文本节点里，词典键只有长句本身——精确匹配永远不命中，所以英文界面该段从未翻译过，始终显示中文。旧词典键会随本次文案修改一起失效，正好借这次改文案把键与文本的匹配关系一并理顺。"},{"k":"add","t":""},{"k":"ctx","t":"## 方案"},{"k":"ctx","t":""},{"k":"del","t":"**开源选型（REQ-20260909-015）**：动手自研前先评估是否有成熟、维护中的开源库，优先复用——以依赖方式引入"},{"k":"del","t":"（Node/Web 项目走 npm，Apple 平台走 SPM / CocoaPods），禁止复制开源库源码进项目仓库；仅当库无包分发渠道"},{"k":"del","t":"且确需使用时才允许 vendor（内嵌源码），须在 licenses.md 标注复制范围与原因。License 只用开源友好白名单："},{"k":"del","t":"MIT / Apache-2.0 / BSD-2-Clause / BSD-3-Clause / ISC / 0BSD / Unlicense；GPL / LGPL / AGPL / SSPL 等"},{"k":"del","t":"强传染许可及 License 不明的库禁止引入。自研须写明理由（三选一）：引用了哪些库 / 无合适库的原因 /"},{"k":"del","t":"引入成本高于自研的原因。引入开源库须在条目目录维护 licenses.md（库名 / 版本 / 引入方式 / License / 仓库地址），"},{"k":"del","t":"未使用开源库的条目不创建该文件。"},{"k":"add","t":"改两处、发布行为零变化："},{"k":"ctx","t":""},{"k":"add","t":"1. **说明文案**（scripts/web/build.js \u0060renderReleasePane\u0060 未发布空闲态分支）：删除「不构建产品源码、不构建官网仓库，」共 16 字（含顿号与逗号），句子其余部分一字不动。"},{"k":"add","t":"2. **英文词典**（scripts/web/i18n.js）：词典键随新中文文案同步更新，英文值删除 \"product sources are not built and the website is not built.\" 对应表述；同时保证键与页面实际文本能精确匹配——具体方式开发自选（如把「尚未发布。」拆成独立文本节点/元素，或将词典键改为含前缀的整段文本），验收以 README 的 EXPECT-01 / EXPECT-02 页面断言为准，不绑定实现写法。"},{"k":"add","t":""},{"k":"add","t":"明确不做："},{"k":"add","t":""},{"k":"add","t":"- 不改发布动作、步骤顺序、确认流程与发布时间口径（REQ-20260929-002 / REQ-20261201-010 的行为口径原样保留）。"},{"k":"add","t":"- 不改发布动作清单步骤文本——「将版本计划 … 状态更新为「已发布」（…，不构建官网仓库）」这行含「不构建官网仓库」，但用户未提及，本单不动；是否一并删除已在 README 记为待确认线索，等人工决定。"},{"k":"add","t":"- 不改发布页其他状态（加载 / 失败 / 执行中 / 成功 / npm 待核对）的任何文字。"},{"k":"add","t":""},{"k":"add","t":"**开源选型（REQ-20260909-015）**：纯文案与词典修改，无新增依赖，不涉及开源库引入，不创建 licenses.md。"},{"k":"add","t":""},{"k":"ctx","t":"## 风险与边界"},{"k":"add","t":""},{"k":"add","t":"- 文案是界面可观察行为，由 \u0060scripts/tests/ui/build/release-desc-bug-20261208-002.test.mjs\u0060 两个红灯用例守护（EXPECT-01 中文、EXPECT-02 英文）；实现后两例转绿即达标。"},{"k":"add","t":"- 词典匹配方式的调整只影响这一段的翻译路径；既有 i18n 守护用例（scripts/tests/ui/i18n/i18n-wiring.test.mjs、scripts/tests/ui/site/site-i18n.test.mjs 等）不引用本段文案，不受影响。"}]}]}}],"entryFields":[]},{"short":"442a7a8","subject":"test: 版本计划发布阶段描述优化 BUG-20261208-002","config":[],"tests":[{"path":"scripts/tests/ui/build/release-desc-bug-20261208-002.test.mjs","status":"A","added":["SC-01 中文发布说明删除不构建字样且其余保留","SC-02 英文发布说明同步删除不构建句且其余保留"],"removed":[],"modified":[],"unchanged":[],"harness":false,"unknown":false,"lines":{"added":["// BUG-20261208-002 预期行为 EXPECT-01 / EXPECT-02：版本发布页签「尚未发布」流程说明删除","// 「不构建产品源码、不构建官网仓库」，并同步英文词典（两语言其余内容保持原样）。","// 浏览器黑盒用例：真实发布页 + 生产前后端，经 lite 链驱动；发布夹具与","// publish-npm-req-20261127-003.test.mjs 同口径（已合并版本 + 九份已审核文档 + main/dev 同指向","// 发布提交），不点「发布」——不需要 npm 命令替身，测试远端仅作发布链路环境夹具保留。","// 断言约定：页面就绪与语言切换等待用 expect（自动重试；装配问题表现为等待超时），本单新行为的","// 判定用 node:assert（红灯必须是断言失败）。","import assert from 'node:assert/strict';","import { createHash } from 'node:crypto';","import { test } from 'node:test';","import { expect } from '@playwright/test';","","import { i_openBuild, i_VERSION, i_versionFile } from '../../lib/lite-build-util.mjs';","import { i_PROJECT_ROOT } from '../../lib/lite-board.mjs';","import { i_createPublishRemote, i_installPublishRemote } from '../../lib/publish-remote.mjs';","","const f_names = ['README.md', 'CHANGELOG.md', 'FEATURES.md', 'AGENTS.md', 'README_en.md', 'CHANGELOG_en.md', 'FEATURES_en.md', 'AGENTS_en.md', 'LICENSE.md'];","const f_files = Object.fromEntries(f_names.map(name => [name, createHash('sha256').update(\u0060# ${name}\\n\u0060).digest('hex')]));","const f_reviewed = Object.fromEntries(Object.entries(f_files).map(([name, hash]) => [name, { hash, at: '2026-10-08T04:00:00.000Z' }]));","const f_version = { ...i_VERSION, version: '1.2.3', name: '发布版', status: 'merged', items: [{ itemId: 'REQ-20261008-001', commits: ['01'.repeat(20)] }], review: { files: f_reviewed }, docs: { commitHash: '01'.repeat(20), files: f_files, scopeFp: 'test-scope', scopeStale: false } };","// 描述段删除后必须保留的原句关键片段（中英文）：检查说明 / 步骤顺序 / 逐步执行 / 发布时间口径","const f_ZH_KEPT = ['先按检查规则检查', '依次执行 main 全量测试', '推送 main 与 dev 到 origin', '前一步成功才做下一步', '发布时间取置为已发布那一步的时点'];","const f_EN_KEPT = ['checks run first', 'the actions run in order', 'Each step starts only after the previous one succeeds', 'The release time is taken when the plan is marked'];","","// 私有：装配「已合并版本 + 九份已审核文档 + main/dev 同指向发布提交」，进入该版本的发布页签","//（未发布空闲态：页签显示「尚未发布。点击「发布」…」流程说明段）。项目不带 npm 发布配置。","async function f_openReleaseTab(t) {","  const f = await i_openBuild(t, { git: false, versions: [f_version], seed(fs) {","    for (const name of f_names) fs.writeFileSync(\u0060${i_PROJECT_ROOT}/${name}\u0060, \u0060# ${name}\\n\u0060);","    fs.writeFileSync(\u0060${i_PROJECT_ROOT}/package.json\u0060, JSON.stringify({ name: 'release-demo', version: '1.2.3' }));","  }, async setup(env) {","    t.after(i_installPublishRemote(i_createPublishRemote()));","    assert.equal(env.git.i_run(['init', '-b', 'main']).status, 0, '发布夹具应初始化实际 main 分支');","    assert.equal(env.git.i_run(['add', '--', ...f_names]).status, 0, '发布文档应实际暂存');","    assert.equal(env.git.i_run(['commit', '-m', 'feat: 发布条目 REQ-20261008-001']).status, 0, '发布文档应实际提交');","    const hash = env.git.i_log()[0].hash;","    assert.equal(env.git.i_run(['branch', 'dev', hash]).status, 0, 'dev 应指向实际发布提交');","    assert.equal(env.git.i_run(['switch', 'dev']).status, 0, '发布夹具应在 dev 分支');","    const record = JSON.parse(env.fs.readTextFile(i_versionFile(i_VERSION.id)));","    for (const item of record.items) item.commits = item.commits.map(value => value === '01'.repeat(20) ? hash : value);","    if (record.docs.commitHash === '01'.repeat(20)) record.docs.commitHash = hash;","    env.fs.writeTextFile(i_versionFile(i_VERSION.id), JSON.stringify(record));","  } });","  await f.page.locator(\u0060[data-ver-id=\"${i_VERSION.id}\"]\u0060).click();","  await f.page.locator('[data-step=\"release\"]').click();","  // 就绪信号：流程说明段渲染完成——该段在修复前后都含「前一步成功才做下一步」，不含发布结果态内容","  await expect(f.page.locator('[data-rel-ver] p.muted.small'), '发布页签应显示未发布流程说明段').toContainText('前一步成功才做下一步');","  return f;","}","","// 私有：等流程说明段文本稳定后读取（语言切换的就地翻译经 MutationObserver 定时器异步完成，","// 主轮询重绘也会短暂带回中文原文；连续多帧一致才取值，到时返回最后一次读数交给用例断言判红灯）。","function f_settledDescText(page) {","  return page.evaluate(() => new Promise((resolve) => {","    const read = () => (document.querySelector('[data-rel-ver] p.muted.small')?.textContent || '').replace(/\\s+/g, ' ').trim();","    let last = null;","    let same = 0;","    const deadline = Date.now() + 3000;","    const step = () => {","      const now = read();","      same = now === last ? same + 1 : 0;","      last = now;","      if (same >= 3 || Date.now() > deadline) return resolve(now);","      requestAnimationFrame(() => requestAnimationFrame(step));","    };","    step();","  }));","}","","/**"," * 场景：中文界面下打开已合并、尚未发布版本的发布页签，流程说明段不再出现「不构建产品源码、"," * 不构建官网仓库」，其余说明内容保持原样（真实页面入口）。"," * 输入：【文件】九份发布文档与无 npm 配置的 package.json 落盘；【Git】九份文档提交进 main、"," * dev 指向同一提交、当前在 dev，版本计划为已合并未发布；【界面】发布模块选中该版本，切到"," * 「发布」步骤页签，读取说明段文本。"," * 预期：说明段不含「不构建产品源码」「不构建官网仓库」；检查说明、步骤顺序、逐步执行与发布"," * 时间口径的原句片段保留。"," * 单号：BUG-20261208-002（预期行为 EXPECT-01）"," */","test('SC-01 中文发布说明删除不构建字样且其余保留', async function testReleaseDescriptionDropsNoBuildPhrase(t) {","  const f = await f_openReleaseTab(t);","  const text = await f.page.locator('[data-rel-ver] p.muted.small').textContent();","  // 预期 1：被删除的短语不再出现在流程说明里","  assert.doesNotMatch(text, /不构建产品源码/, '发布说明不应再出现「不构建产品源码」');","  assert.doesNotMatch(text, /不构建官网仓库/, '发布说明不应再出现「不构建官网仓库」');","  // 预期 2：其余说明内容保持原样——只删短语，不改动其他文字","  for (const kept of f_ZH_KEPT) assert.ok(text.includes(kept), \u0060发布说明应保留原句片段「${kept}」\u0060);","});","","/**"," * 场景：同一发布页签切到英文界面，流程说明段以英文显示且同步删除「不构建产品源码、不构建官网"," * 仓库」的英文对应句，其余英文内容保持（词典随中文文案同步更新，两语言一致，不得整段残留中文）。"," * 输入：SC-01 同一夹具；【界面】点顶栏语言按钮切到英文，等说明段文本稳定后读取。"," * 预期：英文说明段不再出现 product sources are not built / the website is not built，也不残留"," * 中文原句；检查说明、步骤顺序、逐步执行与发布时间口径的英文句子保留。"," * 单号：BUG-20261208-002（预期行为 EXPECT-02）"," */","test('SC-02 英文发布说明同步删除不构建句且其余保留', async function testEnglishDescriptionSyncedWithRemoval(t) {","  const f = await f_openReleaseTab(t);","  // 输入：点顶栏语言按钮切到英文（html lang 属性变化即切换完成的可观察信号；整页就地翻译随即完成）","  await f.page.locator('#btnLang').click();","  await expect(f.page.locator('html'), '切换后界面语言应为英文').toHaveAttribute('lang', 'en');","  const text = await f_settledDescText(f.page);","  // 预期 1：被删除短语的英文对应句不再出现","  assert.doesNotMatch(text, /product sources are not built/, '英文发布说明不应再出现 product sources are not built');","  assert.doesNotMatch(text, /the website is not built/, '英文发布说明不应再出现 the website is not built');","  // 预期 2：词典与中文原句同步——键失同步时英文界面会整段显示中文，不得残留","  assert.doesNotMatch(text, /不构建/, '英文发布说明不应残留中文原句');","  // 预期 3：其余英文内容保持原样——只删对应短语，不改动其他英文文字","  for (const kept of f_EN_KEPT) assert.ok(text.includes(kept), \u0060英文发布说明应保留原句片段「${kept}」\u0060);","});"],"removed":[],"addedOmitted":0,"removedOmitted":0,"hunks":[{"start":1,"rows":[{"k":"add","t":"// BUG-20261208-002 预期行为 EXPECT-01 / EXPECT-02：版本发布页签「尚未发布」流程说明删除"},{"k":"add","t":"// 「不构建产品源码、不构建官网仓库」，并同步英文词典（两语言其余内容保持原样）。"},{"k":"add","t":"// 浏览器黑盒用例：真实发布页 + 生产前后端，经 lite 链驱动；发布夹具与"},{"k":"add","t":"// publish-npm-req-20261127-003.test.mjs 同口径（已合并版本 + 九份已审核文档 + main/dev 同指向"},{"k":"add","t":"// 发布提交），不点「发布」——不需要 npm 命令替身，测试远端仅作发布链路环境夹具保留。"},{"k":"add","t":"// 断言约定：页面就绪与语言切换等待用 expect（自动重试；装配问题表现为等待超时），本单新行为的"},{"k":"add","t":"// 判定用 node:assert（红灯必须是断言失败）。"},{"k":"add","t":"import assert from 'node:assert/strict';"},{"k":"add","t":"import { createHash } from 'node:crypto';"},{"k":"add","t":"import { test } from 'node:test';"},{"k":"add","t":"import { expect } from '@playwright/test';"},{"k":"add","t":""},{"k":"add","t":"import { i_openBuild, i_VERSION, i_versionFile } from '../../lib/lite-build-util.mjs';"},{"k":"add","t":"import { i_PROJECT_ROOT } from '../../lib/lite-board.mjs';"},{"k":"add","t":"import { i_createPublishRemote, i_installPublishRemote } from '../../lib/publish-remote.mjs';"},{"k":"add","t":""},{"k":"add","t":"const f_names = ['README.md', 'CHANGELOG.md', 'FEATURES.md', 'AGENTS.md', 'README_en.md', 'CHANGELOG_en.md', 'FEATURES_en.md', 'AGENTS_en.md', 'LICENSE.md'];"},{"k":"add","t":"const f_files = Object.fromEntries(f_names.map(name => [name, createHash('sha256').update(\u0060# ${name}\\n\u0060).digest('hex')]));"},{"k":"add","t":"const f_reviewed = Object.fromEntries(Object.entries(f_files).map(([name, hash]) => [name, { hash, at: '2026-10-08T04:00:00.000Z' }]));"},{"k":"add","t":"const f_version = { ...i_VERSION, version: '1.2.3', name: '发布版', status: 'merged', items: [{ itemId: 'REQ-20261008-001', commits: ['01'.repeat(20)] }], review: { files: f_reviewed }, docs: { commitHash: '01'.repeat(20), files: f_files, scopeFp: 'test-scope', scopeStale: false } };"},{"k":"add","t":"// 描述段删除后必须保留的原句关键片段（中英文）：检查说明 / 步骤顺序 / 逐步执行 / 发布时间口径"},{"k":"add","t":"const f_ZH_KEPT = ['先按检查规则检查', '依次执行 main 全量测试', '推送 main 与 dev 到 origin', '前一步成功才做下一步', '发布时间取置为已发布那一步的时点'];"},{"k":"add","t":"const f_EN_KEPT = ['checks run first', 'the actions run in order', 'Each step starts only after the previous one succeeds', 'The release time is taken when the plan is marked'];"},{"k":"add","t":""},{"k":"add","t":"// 私有：装配「已合并版本 + 九份已审核文档 + main/dev 同指向发布提交」，进入该版本的发布页签"},{"k":"add","t":"//（未发布空闲态：页签显示「尚未发布。点击「发布」…」流程说明段）。项目不带 npm 发布配置。"},{"k":"add","t":"async function f_openReleaseTab(t) {"},{"k":"add","t":"  const f = await i_openBuild(t, { git: false, versions: [f_version], seed(fs) {"},{"k":"add","t":"    for (const name of f_names) fs.writeFileSync(\u0060${i_PROJECT_ROOT}/${name}\u0060, \u0060# ${name}\\n\u0060);"},{"k":"add","t":"    fs.writeFileSync(\u0060${i_PROJECT_ROOT}/package.json\u0060, JSON.stringify({ name: 'release-demo', version: '1.2.3' }));"},{"k":"add","t":"  }, async setup(env) {"},{"k":"add","t":"    t.after(i_installPublishRemote(i_createPublishRemote()));"},{"k":"add","t":"    assert.equal(env.git.i_run(['init', '-b', 'main']).status, 0, '发布夹具应初始化实际 main 分支');"},{"k":"add","t":"    assert.equal(env.git.i_run(['add', '--', ...f_names]).status, 0, '发布文档应实际暂存');"},{"k":"add","t":"    assert.equal(env.git.i_run(['commit', '-m', 'feat: 发布条目 REQ-20261008-001']).status, 0, '发布文档应实际提交');"},{"k":"add","t":"    const hash = env.git.i_log()[0].hash;"},{"k":"add","t":"    assert.equal(env.git.i_run(['branch', 'dev', hash]).status, 0, 'dev 应指向实际发布提交');"},{"k":"add","t":"    assert.equal(env.git.i_run(['switch', 'dev']).status, 0, '发布夹具应在 dev 分支');"},{"k":"add","t":"    const record = JSON.parse(env.fs.readTextFile(i_versionFile(i_VERSION.id)));"},{"k":"add","t":"    for (const item of record.items) item.commits = item.commits.map(value => value === '01'.repeat(20) ? hash : value);"},{"k":"add","t":"    if (record.docs.commitHash === '01'.repeat(20)) record.docs.commitHash = hash;"},{"k":"add","t":"    env.fs.writeTextFile(i_versionFile(i_VERSION.id), JSON.stringify(record));"},{"k":"add","t":"  } });"},{"k":"add","t":"  await f.page.locator(\u0060[data-ver-id=\"${i_VERSION.id}\"]\u0060).click();"},{"k":"add","t":"  await f.page.locator('[data-step=\"release\"]').click();"},{"k":"add","t":"  // 就绪信号：流程说明段渲染完成——该段在修复前后都含「前一步成功才做下一步」，不含发布结果态内容"},{"k":"add","t":"  await expect(f.page.locator('[data-rel-ver] p.muted.small'), '发布页签应显示未发布流程说明段').toContainText('前一步成功才做下一步');"},{"k":"add","t":"  return f;"},{"k":"add","t":"}"},{"k":"add","t":""},{"k":"add","t":"// 私有：等流程说明段文本稳定后读取（语言切换的就地翻译经 MutationObserver 定时器异步完成，"},{"k":"add","t":"// 主轮询重绘也会短暂带回中文原文；连续多帧一致才取值，到时返回最后一次读数交给用例断言判红灯）。"},{"k":"add","t":"function f_settledDescText(page) {"},{"k":"add","t":"  return page.evaluate(() => new Promise((resolve) => {"},{"k":"add","t":"    const read = () => (document.querySelector('[data-rel-ver] p.muted.small')?.textContent || '').replace(/\\s+/g, ' ').trim();"},{"k":"add","t":"    let last = null;"},{"k":"add","t":"    let same = 0;"},{"k":"add","t":"    const deadline = Date.now() + 3000;"},{"k":"add","t":"    const step = () => {"},{"k":"add","t":"      const now = read();"},{"k":"add","t":"      same = now === last ? same + 1 : 0;"},{"k":"add","t":"      last = now;"},{"k":"add","t":"      if (same >= 3 || Date.now() > deadline) return resolve(now);"},{"k":"add","t":"      requestAnimationFrame(() => requestAnimationFrame(step));"},{"k":"add","t":"    };"},{"k":"add","t":"    step();"},{"k":"add","t":"  }));"},{"k":"add","t":"}"},{"k":"add","t":""},{"k":"add","t":"/**"},{"k":"add","t":" * 场景：中文界面下打开已合并、尚未发布版本的发布页签，流程说明段不再出现「不构建产品源码、"},{"k":"add","t":" * 不构建官网仓库」，其余说明内容保持原样（真实页面入口）。"},{"k":"add","t":" * 输入：【文件】九份发布文档与无 npm 配置的 package.json 落盘；【Git】九份文档提交进 main、"},{"k":"add","t":" * dev 指向同一提交、当前在 dev，版本计划为已合并未发布；【界面】发布模块选中该版本，切到"},{"k":"add","t":" * 「发布」步骤页签，读取说明段文本。"},{"k":"add","t":" * 预期：说明段不含「不构建产品源码」「不构建官网仓库」；检查说明、步骤顺序、逐步执行与发布"},{"k":"add","t":" * 时间口径的原句片段保留。"},{"k":"add","t":" * 单号：BUG-20261208-002（预期行为 EXPECT-01）"},{"k":"add","t":" */"},{"k":"add","t":"test('SC-01 中文发布说明删除不构建字样且其余保留', async function testReleaseDescriptionDropsNoBuildPhrase(t) {"},{"k":"add","t":"  const f = await f_openReleaseTab(t);"},{"k":"add","t":"  const text = await f.page.locator('[data-rel-ver] p.muted.small').textContent();"},{"k":"add","t":"  // 预期 1：被删除的短语不再出现在流程说明里"},{"k":"add","t":"  assert.doesNotMatch(text, /不构建产品源码/, '发布说明不应再出现「不构建产品源码」');"},{"k":"add","t":"  assert.doesNotMatch(text, /不构建官网仓库/, '发布说明不应再出现「不构建官网仓库」');"},{"k":"add","t":"  // 预期 2：其余说明内容保持原样——只删短语，不改动其他文字"},{"k":"add","t":"  for (const kept of f_ZH_KEPT) assert.ok(text.includes(kept), \u0060发布说明应保留原句片段「${kept}」\u0060);"},{"k":"add","t":"});"},{"k":"add","t":""},{"k":"add","t":"/**"},{"k":"add","t":" * 场景：同一发布页签切到英文界面，流程说明段以英文显示且同步删除「不构建产品源码、不构建官网"},{"k":"add","t":" * 仓库」的英文对应句，其余英文内容保持（词典随中文文案同步更新，两语言一致，不得整段残留中文）。"},{"k":"add","t":" * 输入：SC-01 同一夹具；【界面】点顶栏语言按钮切到英文，等说明段文本稳定后读取。"},{"k":"add","t":" * 预期：英文说明段不再出现 product sources are not built / the website is not built，也不残留"},{"k":"add","t":" * 中文原句；检查说明、步骤顺序、逐步执行与发布时间口径的英文句子保留。"},{"k":"add","t":" * 单号：BUG-20261208-002（预期行为 EXPECT-02）"},{"k":"add","t":" */"},{"k":"add","t":"test('SC-02 英文发布说明同步删除不构建句且其余保留', async function testEnglishDescriptionSyncedWithRemoval(t) {"},{"k":"add","t":"  const f = await f_openReleaseTab(t);"},{"k":"add","t":"  // 输入：点顶栏语言按钮切到英文（html lang 属性变化即切换完成的可观察信号；整页就地翻译随即完成）"},{"k":"add","t":"  await f.page.locator('#btnLang').click();"},{"k":"add","t":"  await expect(f.page.locator('html'), '切换后界面语言应为英文').toHaveAttribute('lang', 'en');"},{"k":"add","t":"  const text = await f_settledDescText(f.page);"},{"k":"add","t":"  // 预期 1：被删除短语的英文对应句不再出现"},{"k":"add","t":"  assert.doesNotMatch(text, /product sources are not built/, '英文发布说明不应再出现 product sources are not built');"},{"k":"add","t":"  assert.doesNotMatch(text, /the website is not built/, '英文发布说明不应再出现 the website is not built');"},{"k":"add","t":"  // 预期 2：词典与中文原句同步——键失同步时英文界面会整段显示中文，不得残留"},{"k":"add","t":"  assert.doesNotMatch(text, /不构建/, '英文发布说明不应残留中文原句');"},{"k":"add","t":"  // 预期 3：其余英文内容保持原样——只删对应短语，不改动其他英文文字"},{"k":"add","t":"  for (const kept of f_EN_KEPT) assert.ok(text.includes(kept), \u0060英文发布说明应保留原句片段「${kept}」\u0060);"},{"k":"add","t":"});"}]}]}}],"api":[],"docs":[],"entryFields":[]},{"short":"93be80c","subject":"fix: 版本计划发布阶段描述优化 BUG-20261208-002","config":[],"tests":[],"api":[],"docs":[],"entryFields":[]}],"config":[],"deps":{"files":[],"added":[],"changed":[],"removed":[]},"tests":[],"api":[],"docs":[{"path":"agent-team-board/data/bugs/BUG-20261208-002/README.md","status":"M"},{"path":"agent-team-board/data/bugs/BUG-20261208-002/design.md","status":"M"}],"entryFields":[],"testBaseline":{"state":"ok"},"testCases":{"total":2,"invalidRefs":[],"added":0,"modified":0,"removed":0,"unknownFiles":0}}
```
