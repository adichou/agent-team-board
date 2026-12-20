## 概览

- 关联提交：3 条（其中纯报告留痕 0 条不计入本报告）
- 开发变更文件：4 个
- 变更行数：新增 18 行 · 修改 0 行 · 删除 0 行

## 配置变更

- 本轮无

## 测试用例变更

- 用例总数：2（test-cases.md 登记引用解析到的现存用例）
- 95be71c test: 清单对比页面，左栏每次点击一个文件，滚动条都会自动滚动到顶部，不能停留在当前位置 BUG-20261219-005
  - `scripts/tests/ui/build/release-diff-scroll-bug-20261219-005.test.mjs`（新增文件）：行 +85 −0
    - + import assert from 'node:assert/strict';
    - + import { test } from 'node:test';
    - + import { expect } from '@playwright/test';
    - + import { i_openBuild, i_VERSION } from '../../lib/lite-build-util.mjs';
    - + import { i_boardData, i_PROJECT_ROOT } from '../../lib/lite-board.mjs';
    - + 
    - + const f_target = 'Sources/App/File35.swift';
    - + 
    - + async function f_openLongDiff(t) {
    - +   const fixture = await i_openBuild(t, {
    - +     versions: [{ ...i_VERSION, version: '2.0.2' }],
    - +     ...i_boardData({
    - +       seed(volume) {
    - +         volume.writeFileSync(`${i_PROJECT_ROOT}/Package.swift`, '// swift-tools-version: 5.9\nimport PackageDescription\nlet package = Package(name: "ReleaseSample", targets: [.executableTarget(name: "App")])\n');
    - +       },
    - +       setup(environment) {
    - +         for (let index = 1; index <= 55; index += 1) {
    - +           const name = String(index).padStart(2, '0');
    - +           environment.fs.writeTextFile(`${i_PROJECT_ROOT}/Sources/App/File${name}.swift`, `func example${name}() -> Int { ${index} }\n`);
    - +         }
    - +         const staged = environment.git.i_run(['add', '--', 'Sources/App']);
    - +         if (staged.status !== 0) throw new Error(`测试文件暂存失败：${staged.stderr}`);
    - +         const committed = environment.git.i_run(['commit', '-m', 'feat: 生成清单对比测试输入']);
    - +         if (committed.status !== 0) throw new Error(`测试文件提交失败：${committed.stderr}`);
    - +       },
    - +     }),
    - +   });
    - +   await fixture.page.getByRole('tab', { name: '清单对比' }).click();
    - +   const list = fixture.page.getByRole('navigation', { name: '发布文件清单' });
    - +   await list.waitFor();
    - +   return { fixture, list, file: list.locator(`[data-diff-file="${f_target}"]`) };
    - + }
    - + 
    - + function f_top(list) {
    - +   return list.evaluate((element) => element.scrollTop);
    - + }
    - + 
    - + /** 场景：清单对比长列表在点选文件并读取差异后保持滚动位置。
    - +  * 输入：真实分支差异包含 55 个文件，滚动左栏后点选其中一项。
    - +  * 预期：右栏成功呈现选中文件差异，左栏保持点选前的滚动位置。
    - +  * 单号：BUG-20261219-005
    - +  */
    - + test('SC-01 点选文件并加载差异后左栏不跳顶', async function testKeepsScrollOnSelection(t) {
    - +   // 输入：进入有 55 个文件的清单，滚动至中段。
    - +   const { fixture, file, list } = await f_openLongDiff(t);
    - +   await file.evaluate((element) => element.scrollIntoView({ block: 'center' }));
    - +   const before = await f_top(list);
    - +   // 预期 1：点击前左栏确实已滚动。
    - +   assert.ok(before > 0, `测试输入需产生非零滚动位置，实际为 ${before}`);
    - +   // 输入：点击当前可见文件，等待真正的差异行完成渲染。
    - +   await file.click();
    - +   await fixture.page.locator('.bld-diff-dd-body .dv-row').first().waitFor();
    - +   // 预期 2：选中正确文件，左栏保持原位。
    - +   await expect(fixture.page.locator('.bld-diff-dd-head'), '右栏差异应属于点选文件').toContainText('File35.swift');
    - +   assert.equal(await file.getAttribute('aria-selected'), 'true', '点选文件应处于选中状态');
    - +   assert.equal(await f_top(list), before, '读取差异成功后左栏应保持原滚动位置');
    - + });
    - + 
    - + /** 场景：右栏读取失败及重试时不影响左栏滚动。
    - +  * 输入：滚动长列表，点选文件触发一次失败，然后重试。
    - +  * 预期：错误和重试后的成功结果均保留点选时的左栏滚动位置。
    - +  * 单号：BUG-20261219-005
    - +  */
    - + test('SC-02 读取失败及重试保留左栏位置', async function testKeepsScrollOnErrorAndRetry(t) {
    - +   // 输入：将左栏滚动到中段，注入一次真实 GET 边界错误。
    - +   const { fixture, file, list } = await f_openLongDiff(t);
    - +   await file.evaluate((element) => element.scrollIntoView({ block: 'center' }));
    - +   const before = await f_top(list);
    - +   const remove = fixture.environment.http.injectFault({ method: 'GET', path: '/api/build/release-diff', once: true, status: 500, body: { error: '测试注入读取失败' } });
    - +   t.after(remove);
    - +   // 预期 1：已建立可观测滚动位置。
    - +   assert.ok(before > 0, `错误场景开始前左栏应已滚动，实际为 ${before}`);
    - +   // 输入：点击文件并等待错误可见。
    - +   await file.click();
    - +   await fixture.page.locator('.bld-diff-dd-err').waitFor();
    - +   // 预期 2：读取失败时仍保持原位。
    - +   const errorPosition = await f_top(list);
    - +   // 输入：重试当前文件。
    - +   remove();
    - +   await fixture.page.locator('[data-diff-retry-file]').click();
    - +   await fixture.page.locator('.bld-diff-dd-body .dv-row').first().waitFor();
    - +   // 预期 3：错误及恢复之后都不重置滚动。
    - +   assert.equal(errorPosition, before, '显示读取失败反馈时左栏应保持原滚动位置');
    - +   assert.equal(await f_top(list), before, '重试成功后左栏应保持原滚动位置');
    - + });

## 公开接口变更

- 本轮无

## 需求说明文档变更

- fad4078 doc: 清单对比页面，左栏每次点击一个文件，滚动条都会自动滚动到顶部，不能停留在当前位置 BUG-20261219-005
  - `agent-team-board/data/bugs/BUG-20261219-005/README.md`（修改文件）：行 +18 −4
    - + ## 问题现象
    - + 在版本计划的「清单对比」页签，左栏的文件列表可滚动。滚到中段后点击文件，右栏会切换到该文件的差异，但左栏跳回顶部。连续查看相邻文件时，每次都要重新找回原来的位置。
    - + 登记时提到的现场日志在工作区未找到。
    - + 
    - + 1. 准备一个版本计划，其清单对比有足够多的变更文件，使左栏出现滚动条。
    - + 2. 在发布模块打开该版本，进入「清单对比」。
    - + 3. 将左栏滚动至中段，点击此时可见的文件。
    - + 4. 查看右栏读取过程与最终差异，并核对左栏是否仍停留在原来的位置。当前版本会跳回顶部。
    - + ## 预期行为
    - + 
    - + - **SPEC-01 点选文件保留左栏位置**：在清单内容未变的情况下，点击左栏当前可见文件，左栏保留点击前的滚动位置，所选文件保持高亮。右栏加载并显示所选文件差异。
    - + - **SPEC-02 读取失败与重试保留左栏位置**：差异读取失败时，右栏显示错误与重试入口。重试读取当前文件，左栏位置在失败反馈及重试完成后均保持。
    - + 
    - + ### 界面展示
    - + 
    - + 左栏仍为可独立滚动的文件列表，右栏展示选中文件差异、加载反馈、错误或未选提示。演示可切换缺陷和修复后行为，点选文件时可直观看出列表是否跳顶。
    - + 
    - + [打开交互演示](./ui-demo.html)
    - − ## 现象
    - − 日志附件：logs/feedback-logs.log（看板服务日志与当前项目 perf 日志末尾内容，采集时间见附件头部）
    - − 1.
    - − ## 期望行为
  - `agent-team-board/data/bugs/BUG-20261219-005/design.md`（修改文件）：行 +7 −5
    - + REQ-20261216-016 的实现提交 `8957ce323` 首次加入独立滚动的清单左栏，可追溯到当前的滚动重置问题。
    - + 点选文件时，页面在开始读取和收到结果后都会调用发布视图渲染，开发者工具对应的代码是 `scripts/web/actions/build.mjs` 的 `selectDiffFile` 和 `loadDiffFile`。渲染代码会在 `scripts/web/build.js` 整体替换发布视图，包含左栏滚动容器。新容器从顶部开始显示；重试同样调用这一渲染路径。浏览器用例实测，成功与失败反馈后的左栏位置都从 887 像素变成 0。
    - + 
    - + 点选文件、显示差异反馈或重试时保持独立列表位置。可以局部更新详情，或在同一版本同一列表重绘时恢复滚动位置。以用户可观察的列表位置与右栏差异作为验收依据。
    - + 
    - + 
    - + 测试固定同一个版本和同一份清单；切换版本、分组折叠或列表内容变化的滚动行为沿用各自的既有操作。
    - − 本 Bug 由哪个需求 / Bug 引入？登记时可暂空或写「未定位」，修复阶段必须归因（三选一，禁止编造）：
    - − - 引入来源：REQ-… / BUG-…（编号需经 `atb list` 核验真实存在）
    - − - 引入来源：未定位（排查过程：…）
    - − - （登记时暂空：尚未排查）
    - − 
## 产品文档变更

- 本轮无

## 本次合回的文件

- `scripts/web/build.js`
- `scripts/tests/ui/build/release-diff-scroll-bug-20261219-005.test.mjs`
- `agent-team-board/data/bugs/BUG-20261219-005/README.md`
- `agent-team-board/data/bugs/BUG-20261219-005/design.md`

## 界面数据

```dev-changes-json
{"itemId":"BUG-20261219-005","commits":3,"excluded":0,"unreadable":[],"lineStats":{"added":18,"modified":0,"deleted":0},"timeline":[{"short":"fad4078","subject":"doc: 清单对比页面，左栏每次点击一个文件，滚动条都会自动滚动到顶部，不能停留在当前位置 BUG-20261219-005","config":[],"tests":[],"api":[],"docs":[{"path":"agent-team-board/data/bugs/BUG-20261219-005/README.md","status":"M","lines":{"added":["## 问题现象","在版本计划的「清单对比」页签，左栏的文件列表可滚动。滚到中段后点击文件，右栏会切换到该文件的差异，但左栏跳回顶部。连续查看相邻文件时，每次都要重新找回原来的位置。","登记时提到的现场日志在工作区未找到。","","1. 准备一个版本计划，其清单对比有足够多的变更文件，使左栏出现滚动条。","2. 在发布模块打开该版本，进入「清单对比」。","3. 将左栏滚动至中段，点击此时可见的文件。","4. 查看右栏读取过程与最终差异，并核对左栏是否仍停留在原来的位置。当前版本会跳回顶部。","## 预期行为","","- **SPEC-01 点选文件保留左栏位置**：在清单内容未变的情况下，点击左栏当前可见文件，左栏保留点击前的滚动位置，所选文件保持高亮。右栏加载并显示所选文件差异。","- **SPEC-02 读取失败与重试保留左栏位置**：差异读取失败时，右栏显示错误与重试入口。重试读取当前文件，左栏位置在失败反馈及重试完成后均保持。","","### 界面展示","","左栏仍为可独立滚动的文件列表，右栏展示选中文件差异、加载反馈、错误或未选提示。演示可切换缺陷和修复后行为，点选文件时可直观看出列表是否跳顶。","","[打开交互演示](./ui-demo.html)"],"removed":["## 现象","日志附件：logs/feedback-logs.log（看板服务日志与当前项目 perf 日志末尾内容，采集时间见附件头部）","1.","## 期望行为"],"addedOmitted":0,"removedOmitted":0,"hunks":[{"start":4,"rows":[{"k":"ctx","t":"- 归属：独立 Bug（引入来源见 design.md）"},{"k":"ctx","t":"- 创建：2026-12-18T17:19:26.287Z"},{"k":"ctx","t":""},{"k":"del","t":"## 现象"},{"k":"add","t":"## 问题现象"},{"k":"ctx","t":""},{"k":"del","t":"日志附件：logs/feedback-logs.log（看板服务日志与当前项目 perf 日志末尾内容，采集时间见附件头部）"},{"k":"add","t":"在版本计划的「清单对比」页签，左栏的文件列表可滚动。滚到中段后点击文件，右栏会切换到该文件的差异，但左栏跳回顶部。连续查看相邻文件时，每次都要重新找回原来的位置。"},{"k":"ctx","t":""},{"k":"add","t":"登记时提到的现场日志在工作区未找到。"},{"k":"add","t":""},{"k":"ctx","t":"## 复现步骤"},{"k":"ctx","t":""},{"k":"del","t":"1."},{"k":"add","t":"1. 准备一个版本计划，其清单对比有足够多的变更文件，使左栏出现滚动条。"},{"k":"add","t":"2. 在发布模块打开该版本，进入「清单对比」。"},{"k":"add","t":"3. 将左栏滚动至中段，点击此时可见的文件。"},{"k":"add","t":"4. 查看右栏读取过程与最终差异，并核对左栏是否仍停留在原来的位置。当前版本会跳回顶部。"},{"k":"ctx","t":""},{"k":"del","t":"## 期望行为"},{"k":"add","t":"## 预期行为"},{"k":"add","t":""},{"k":"add","t":"- **SPEC-01 点选文件保留左栏位置**：在清单内容未变的情况下，点击左栏当前可见文件，左栏保留点击前的滚动位置，所选文件保持高亮。右栏加载并显示所选文件差异。"},{"k":"add","t":"- **SPEC-02 读取失败与重试保留左栏位置**：差异读取失败时，右栏显示错误与重试入口。重试读取当前文件，左栏位置在失败反馈及重试完成后均保持。"},{"k":"add","t":""},{"k":"add","t":"### 界面展示"},{"k":"add","t":""},{"k":"add","t":"左栏仍为可独立滚动的文件列表，右栏展示选中文件差异、加载反馈、错误或未选提示。演示可切换缺陷和修复后行为，点选文件时可直观看出列表是否跳顶。"},{"k":"add","t":""},{"k":"add","t":"[打开交互演示](./ui-demo.html)"}]}]}},{"path":"agent-team-board/data/bugs/BUG-20261219-005/design.md","status":"M","lines":{"added":["REQ-20261216-016 的实现提交 \u00608957ce323\u0060 首次加入独立滚动的清单左栏，可追溯到当前的滚动重置问题。","点选文件时，页面在开始读取和收到结果后都会调用发布视图渲染，开发者工具对应的代码是 \u0060scripts/web/actions/build.mjs\u0060 的 \u0060selectDiffFile\u0060 和 \u0060loadDiffFile\u0060。渲染代码会在 \u0060scripts/web/build.js\u0060 整体替换发布视图，包含左栏滚动容器。新容器从顶部开始显示；重试同样调用这一渲染路径。浏览器用例实测，成功与失败反馈后的左栏位置都从 887 像素变成 0。","","点选文件、显示差异反馈或重试时保持独立列表位置。可以局部更新详情，或在同一版本同一列表重绘时恢复滚动位置。以用户可观察的列表位置与右栏差异作为验收依据。","","","测试固定同一个版本和同一份清单；切换版本、分组折叠或列表内容变化的滚动行为沿用各自的既有操作。"],"removed":["本 Bug 由哪个需求 / Bug 引入？登记时可暂空或写「未定位」，修复阶段必须归因（三选一，禁止编造）：","- 引入来源：REQ-… / BUG-…（编号需经 \u0060atb list\u0060 核验真实存在）","- 引入来源：未定位（排查过程：…）","- （登记时暂空：尚未排查）",""],"addedOmitted":0,"removedOmitted":0,"hunks":[{"start":4,"rows":[{"k":"ctx","t":""},{"k":"ctx","t":"## 引入来源（源单）"},{"k":"ctx","t":""},{"k":"del","t":"本 Bug 由哪个需求 / Bug 引入？登记时可暂空或写「未定位」，修复阶段必须归因（三选一，禁止编造）："},{"k":"add","t":"REQ-20261216-016 的实现提交 \u00608957ce323\u0060 首次加入独立滚动的清单左栏，可追溯到当前的滚动重置问题。"},{"k":"ctx","t":""},{"k":"del","t":"- 引入来源：REQ-… / BUG-…（编号需经 \u0060atb list\u0060 核验真实存在）"},{"k":"del","t":"- 引入来源：未定位（排查过程：…）"},{"k":"del","t":"- （登记时暂空：尚未排查）"},{"k":"del","t":""},{"k":"ctx","t":"## 根因分析"},{"k":"ctx","t":""},{"k":"add","t":"点选文件时，页面在开始读取和收到结果后都会调用发布视图渲染，开发者工具对应的代码是 \u0060scripts/web/actions/build.mjs\u0060 的 \u0060selectDiffFile\u0060 和 \u0060loadDiffFile\u0060。渲染代码会在 \u0060scripts/web/build.js\u0060 整体替换发布视图，包含左栏滚动容器。新容器从顶部开始显示；重试同样调用这一渲染路径。浏览器用例实测，成功与失败反馈后的左栏位置都从 887 像素变成 0。"},{"k":"add","t":""},{"k":"ctx","t":"## 方案"},{"k":"ctx","t":""},{"k":"ctx","t":"**开源选型（REQ-20260909-015）**：动手自研前先评估是否有成熟、维护中的开源库，优先复用——以依赖方式引入"}]},{"start":22,"rows":[{"k":"ctx","t":"引入成本高于自研的原因。引入开源库须在条目目录维护 licenses.md（库名 / 版本 / 引入方式 / License / 仓库地址），"},{"k":"ctx","t":"未使用开源库的条目不创建该文件。"},{"k":"ctx","t":""},{"k":"add","t":"点选文件、显示差异反馈或重试时保持独立列表位置。可以局部更新详情，或在同一版本同一列表重绘时恢复滚动位置。以用户可观察的列表位置与右栏差异作为验收依据。"},{"k":"add","t":""},{"k":"ctx","t":"## 风险与边界"},{"k":"add","t":""},{"k":"add","t":"测试固定同一个版本和同一份清单；切换版本、分组折叠或列表内容变化的滚动行为沿用各自的既有操作。"}]}]}}],"productDocs":[],"entryFields":[]},{"short":"95be71c","subject":"test: 清单对比页面，左栏每次点击一个文件，滚动条都会自动滚动到顶部，不能停留在当前位置 BUG-20261219-005","config":[],"tests":[{"path":"scripts/tests/ui/build/release-diff-scroll-bug-20261219-005.test.mjs","status":"A","added":["SC-01 点选文件并加载差异后左栏不跳顶","SC-02 读取失败及重试保留左栏位置"],"removed":[],"modified":[],"unchanged":[],"harness":false,"unknown":false,"lines":{"added":["import assert from 'node:assert/strict';","import { test } from 'node:test';","import { expect } from '@playwright/test';","import { i_openBuild, i_VERSION } from '../../lib/lite-build-util.mjs';","import { i_boardData, i_PROJECT_ROOT } from '../../lib/lite-board.mjs';","","const f_target = 'Sources/App/File35.swift';","","async function f_openLongDiff(t) {","  const fixture = await i_openBuild(t, {","    versions: [{ ...i_VERSION, version: '2.0.2' }],","    ...i_boardData({","      seed(volume) {","        volume.writeFileSync(\u0060${i_PROJECT_ROOT}/Package.swift\u0060, '// swift-tools-version: 5.9\\nimport PackageDescription\\nlet package = Package(name: \"ReleaseSample\", targets: [.executableTarget(name: \"App\")])\\n');","      },","      setup(environment) {","        for (let index = 1; index <= 55; index += 1) {","          const name = String(index).padStart(2, '0');","          environment.fs.writeTextFile(\u0060${i_PROJECT_ROOT}/Sources/App/File${name}.swift\u0060, \u0060func example${name}() -> Int { ${index} }\\n\u0060);","        }","        const staged = environment.git.i_run(['add', '--', 'Sources/App']);","        if (staged.status !== 0) throw new Error(\u0060测试文件暂存失败：${staged.stderr}\u0060);","        const committed = environment.git.i_run(['commit', '-m', 'feat: 生成清单对比测试输入']);","        if (committed.status !== 0) throw new Error(\u0060测试文件提交失败：${committed.stderr}\u0060);","      },","    }),","  });","  await fixture.page.getByRole('tab', { name: '清单对比' }).click();","  const list = fixture.page.getByRole('navigation', { name: '发布文件清单' });","  await list.waitFor();","  return { fixture, list, file: list.locator(\u0060[data-diff-file=\"${f_target}\"]\u0060) };","}","","function f_top(list) {","  return list.evaluate((element) => element.scrollTop);","}","","/** 场景：清单对比长列表在点选文件并读取差异后保持滚动位置。"," * 输入：真实分支差异包含 55 个文件，滚动左栏后点选其中一项。"," * 预期：右栏成功呈现选中文件差异，左栏保持点选前的滚动位置。"," * 单号：BUG-20261219-005"," */","test('SC-01 点选文件并加载差异后左栏不跳顶', async function testKeepsScrollOnSelection(t) {","  // 输入：进入有 55 个文件的清单，滚动至中段。","  const { fixture, file, list } = await f_openLongDiff(t);","  await file.evaluate((element) => element.scrollIntoView({ block: 'center' }));","  const before = await f_top(list);","  // 预期 1：点击前左栏确实已滚动。","  assert.ok(before > 0, \u0060测试输入需产生非零滚动位置，实际为 ${before}\u0060);","  // 输入：点击当前可见文件，等待真正的差异行完成渲染。","  await file.click();","  await fixture.page.locator('.bld-diff-dd-body .dv-row').first().waitFor();","  // 预期 2：选中正确文件，左栏保持原位。","  await expect(fixture.page.locator('.bld-diff-dd-head'), '右栏差异应属于点选文件').toContainText('File35.swift');","  assert.equal(await file.getAttribute('aria-selected'), 'true', '点选文件应处于选中状态');","  assert.equal(await f_top(list), before, '读取差异成功后左栏应保持原滚动位置');","});","","/** 场景：右栏读取失败及重试时不影响左栏滚动。"," * 输入：滚动长列表，点选文件触发一次失败，然后重试。"," * 预期：错误和重试后的成功结果均保留点选时的左栏滚动位置。"," * 单号：BUG-20261219-005"," */","test('SC-02 读取失败及重试保留左栏位置', async function testKeepsScrollOnErrorAndRetry(t) {","  // 输入：将左栏滚动到中段，注入一次真实 GET 边界错误。","  const { fixture, file, list } = await f_openLongDiff(t);","  await file.evaluate((element) => element.scrollIntoView({ block: 'center' }));","  const before = await f_top(list);","  const remove = fixture.environment.http.injectFault({ method: 'GET', path: '/api/build/release-diff', once: true, status: 500, body: { error: '测试注入读取失败' } });","  t.after(remove);","  // 预期 1：已建立可观测滚动位置。","  assert.ok(before > 0, \u0060错误场景开始前左栏应已滚动，实际为 ${before}\u0060);","  // 输入：点击文件并等待错误可见。","  await file.click();","  await fixture.page.locator('.bld-diff-dd-err').waitFor();","  // 预期 2：读取失败时仍保持原位。","  const errorPosition = await f_top(list);","  // 输入：重试当前文件。","  remove();","  await fixture.page.locator('[data-diff-retry-file]').click();","  await fixture.page.locator('.bld-diff-dd-body .dv-row').first().waitFor();","  // 预期 3：错误及恢复之后都不重置滚动。","  assert.equal(errorPosition, before, '显示读取失败反馈时左栏应保持原滚动位置');","  assert.equal(await f_top(list), before, '重试成功后左栏应保持原滚动位置');","});"],"removed":[],"addedOmitted":0,"removedOmitted":0,"hunks":[{"start":1,"rows":[{"k":"add","t":"import assert from 'node:assert/strict';"},{"k":"add","t":"import { test } from 'node:test';"},{"k":"add","t":"import { expect } from '@playwright/test';"},{"k":"add","t":"import { i_openBuild, i_VERSION } from '../../lib/lite-build-util.mjs';"},{"k":"add","t":"import { i_boardData, i_PROJECT_ROOT } from '../../lib/lite-board.mjs';"},{"k":"add","t":""},{"k":"add","t":"const f_target = 'Sources/App/File35.swift';"},{"k":"add","t":""},{"k":"add","t":"async function f_openLongDiff(t) {"},{"k":"add","t":"  const fixture = await i_openBuild(t, {"},{"k":"add","t":"    versions: [{ ...i_VERSION, version: '2.0.2' }],"},{"k":"add","t":"    ...i_boardData({"},{"k":"add","t":"      seed(volume) {"},{"k":"add","t":"        volume.writeFileSync(\u0060${i_PROJECT_ROOT}/Package.swift\u0060, '// swift-tools-version: 5.9\\nimport PackageDescription\\nlet package = Package(name: \"ReleaseSample\", targets: [.executableTarget(name: \"App\")])\\n');"},{"k":"add","t":"      },"},{"k":"add","t":"      setup(environment) {"},{"k":"add","t":"        for (let index = 1; index <= 55; index += 1) {"},{"k":"add","t":"          const name = String(index).padStart(2, '0');"},{"k":"add","t":"          environment.fs.writeTextFile(\u0060${i_PROJECT_ROOT}/Sources/App/File${name}.swift\u0060, \u0060func example${name}() -> Int { ${index} }\\n\u0060);"},{"k":"add","t":"        }"},{"k":"add","t":"        const staged = environment.git.i_run(['add', '--', 'Sources/App']);"},{"k":"add","t":"        if (staged.status !== 0) throw new Error(\u0060测试文件暂存失败：${staged.stderr}\u0060);"},{"k":"add","t":"        const committed = environment.git.i_run(['commit', '-m', 'feat: 生成清单对比测试输入']);"},{"k":"add","t":"        if (committed.status !== 0) throw new Error(\u0060测试文件提交失败：${committed.stderr}\u0060);"},{"k":"add","t":"      },"},{"k":"add","t":"    }),"},{"k":"add","t":"  });"},{"k":"add","t":"  await fixture.page.getByRole('tab', { name: '清单对比' }).click();"},{"k":"add","t":"  const list = fixture.page.getByRole('navigation', { name: '发布文件清单' });"},{"k":"add","t":"  await list.waitFor();"},{"k":"add","t":"  return { fixture, list, file: list.locator(\u0060[data-diff-file=\"${f_target}\"]\u0060) };"},{"k":"add","t":"}"},{"k":"add","t":""},{"k":"add","t":"function f_top(list) {"},{"k":"add","t":"  return list.evaluate((element) => element.scrollTop);"},{"k":"add","t":"}"},{"k":"add","t":""},{"k":"add","t":"/** 场景：清单对比长列表在点选文件并读取差异后保持滚动位置。"},{"k":"add","t":" * 输入：真实分支差异包含 55 个文件，滚动左栏后点选其中一项。"},{"k":"add","t":" * 预期：右栏成功呈现选中文件差异，左栏保持点选前的滚动位置。"},{"k":"add","t":" * 单号：BUG-20261219-005"},{"k":"add","t":" */"},{"k":"add","t":"test('SC-01 点选文件并加载差异后左栏不跳顶', async function testKeepsScrollOnSelection(t) {"},{"k":"add","t":"  // 输入：进入有 55 个文件的清单，滚动至中段。"},{"k":"add","t":"  const { fixture, file, list } = await f_openLongDiff(t);"},{"k":"add","t":"  await file.evaluate((element) => element.scrollIntoView({ block: 'center' }));"},{"k":"add","t":"  const before = await f_top(list);"},{"k":"add","t":"  // 预期 1：点击前左栏确实已滚动。"},{"k":"add","t":"  assert.ok(before > 0, \u0060测试输入需产生非零滚动位置，实际为 ${before}\u0060);"},{"k":"add","t":"  // 输入：点击当前可见文件，等待真正的差异行完成渲染。"},{"k":"add","t":"  await file.click();"},{"k":"add","t":"  await fixture.page.locator('.bld-diff-dd-body .dv-row').first().waitFor();"},{"k":"add","t":"  // 预期 2：选中正确文件，左栏保持原位。"},{"k":"add","t":"  await expect(fixture.page.locator('.bld-diff-dd-head'), '右栏差异应属于点选文件').toContainText('File35.swift');"},{"k":"add","t":"  assert.equal(await file.getAttribute('aria-selected'), 'true', '点选文件应处于选中状态');"},{"k":"add","t":"  assert.equal(await f_top(list), before, '读取差异成功后左栏应保持原滚动位置');"},{"k":"add","t":"});"},{"k":"add","t":""},{"k":"add","t":"/** 场景：右栏读取失败及重试时不影响左栏滚动。"},{"k":"add","t":" * 输入：滚动长列表，点选文件触发一次失败，然后重试。"},{"k":"add","t":" * 预期：错误和重试后的成功结果均保留点选时的左栏滚动位置。"},{"k":"add","t":" * 单号：BUG-20261219-005"},{"k":"add","t":" */"},{"k":"add","t":"test('SC-02 读取失败及重试保留左栏位置', async function testKeepsScrollOnErrorAndRetry(t) {"},{"k":"add","t":"  // 输入：将左栏滚动到中段，注入一次真实 GET 边界错误。"},{"k":"add","t":"  const { fixture, file, list } = await f_openLongDiff(t);"},{"k":"add","t":"  await file.evaluate((element) => element.scrollIntoView({ block: 'center' }));"},{"k":"add","t":"  const before = await f_top(list);"},{"k":"add","t":"  const remove = fixture.environment.http.injectFault({ method: 'GET', path: '/api/build/release-diff', once: true, status: 500, body: { error: '测试注入读取失败' } });"},{"k":"add","t":"  t.after(remove);"},{"k":"add","t":"  // 预期 1：已建立可观测滚动位置。"},{"k":"add","t":"  assert.ok(before > 0, \u0060错误场景开始前左栏应已滚动，实际为 ${before}\u0060);"},{"k":"add","t":"  // 输入：点击文件并等待错误可见。"},{"k":"add","t":"  await file.click();"},{"k":"add","t":"  await fixture.page.locator('.bld-diff-dd-err').waitFor();"},{"k":"add","t":"  // 预期 2：读取失败时仍保持原位。"},{"k":"add","t":"  const errorPosition = await f_top(list);"},{"k":"add","t":"  // 输入：重试当前文件。"},{"k":"add","t":"  remove();"},{"k":"add","t":"  await fixture.page.locator('[data-diff-retry-file]').click();"},{"k":"add","t":"  await fixture.page.locator('.bld-diff-dd-body .dv-row').first().waitFor();"},{"k":"add","t":"  // 预期 3：错误及恢复之后都不重置滚动。"},{"k":"add","t":"  assert.equal(errorPosition, before, '显示读取失败反馈时左栏应保持原滚动位置');"},{"k":"add","t":"  assert.equal(await f_top(list), before, '重试成功后左栏应保持原滚动位置');"},{"k":"add","t":"});"}]}]}}],"api":[],"docs":[],"productDocs":[],"entryFields":[]},{"short":"5f5c3bf","subject":"fix: 清单对比页面，左栏每次点击一个文件，滚动条都会自动滚动到顶部，不能停留在当前位置 BUG-20261219-005","config":[],"tests":[],"api":[],"docs":[],"productDocs":[],"entryFields":[]}],"config":[],"deps":{"files":[],"added":[],"changed":[],"removed":[]},"tests":[{"path":"scripts/tests/ui/build/release-diff-scroll-bug-20261219-005.test.mjs","status":"A","added":["SC-01 点选文件并加载差异后左栏不跳顶","SC-02 读取失败及重试保留左栏位置"],"removed":[],"lines":{"added":["import assert from 'node:assert/strict';","import { test } from 'node:test';","import { expect } from '@playwright/test';","import { i_openBuild, i_VERSION } from '../../lib/lite-build-util.mjs';","import { i_boardData, i_PROJECT_ROOT } from '../../lib/lite-board.mjs';","","const f_target = 'Sources/App/File35.swift';","","async function f_openLongDiff(t) {","  const fixture = await i_openBuild(t, {","    versions: [{ ...i_VERSION, version: '2.0.2' }],","    ...i_boardData({","      seed(volume) {","        volume.writeFileSync(\u0060${i_PROJECT_ROOT}/Package.swift\u0060, '// swift-tools-version: 5.9\\nimport PackageDescription\\nlet package = Package(name: \"ReleaseSample\", targets: [.executableTarget(name: \"App\")])\\n');","      },","      setup(environment) {","        for (let index = 1; index <= 55; index += 1) {","          const name = String(index).padStart(2, '0');","          environment.fs.writeTextFile(\u0060${i_PROJECT_ROOT}/Sources/App/File${name}.swift\u0060, \u0060func example${name}() -> Int { ${index} }\\n\u0060);","        }","        const staged = environment.git.i_run(['add', '--', 'Sources/App']);","        if (staged.status !== 0) throw new Error(\u0060测试文件暂存失败：${staged.stderr}\u0060);","        const committed = environment.git.i_run(['commit', '-m', 'feat: 生成清单对比测试输入']);","        if (committed.status !== 0) throw new Error(\u0060测试文件提交失败：${committed.stderr}\u0060);","      },","    }),","  });","  await fixture.page.getByRole('tab', { name: '清单对比' }).click();","  const list = fixture.page.getByRole('navigation', { name: '发布文件清单' });","  await list.waitFor();","  return { fixture, list, file: list.locator(\u0060[data-diff-file=\"${f_target}\"]\u0060) };","}","","function f_top(list) {","  return list.evaluate((element) => element.scrollTop);","}","","/** 场景：清单对比长列表在点选文件并读取差异后保持滚动位置。"," * 输入：真实分支差异包含 55 个文件，滚动左栏后点选其中一项。"," * 预期：右栏成功呈现选中文件差异，左栏保持点选前的滚动位置。"," * 单号：BUG-20261219-005"," */","test('SC-01 点选文件并加载差异后左栏不跳顶', async function testKeepsScrollOnSelection(t) {","  // 输入：进入有 55 个文件的清单，滚动至中段。","  const { fixture, file, list } = await f_openLongDiff(t);","  await file.evaluate((element) => element.scrollIntoView({ block: 'center' }));","  const before = await f_top(list);","  // 预期 1：点击前左栏确实已滚动。","  assert.ok(before > 0, \u0060测试输入需产生非零滚动位置，实际为 ${before}\u0060);","  // 输入：点击当前可见文件，等待真正的差异行完成渲染。","  await file.click();","  await fixture.page.locator('.bld-diff-dd-body .dv-row').first().waitFor();","  // 预期 2：选中正确文件，左栏保持原位。","  await expect(fixture.page.locator('.bld-diff-dd-head'), '右栏差异应属于点选文件').toContainText('File35.swift');","  assert.equal(await file.getAttribute('aria-selected'), 'true', '点选文件应处于选中状态');","  assert.equal(await f_top(list), before, '读取差异成功后左栏应保持原滚动位置');","});","","/** 场景：右栏读取失败及重试时不影响左栏滚动。"," * 输入：滚动长列表，点选文件触发一次失败，然后重试。"," * 预期：错误和重试后的成功结果均保留点选时的左栏滚动位置。"," * 单号：BUG-20261219-005"," */","test('SC-02 读取失败及重试保留左栏位置', async function testKeepsScrollOnErrorAndRetry(t) {","  // 输入：将左栏滚动到中段，注入一次真实 GET 边界错误。","  const { fixture, file, list } = await f_openLongDiff(t);","  await file.evaluate((element) => element.scrollIntoView({ block: 'center' }));","  const before = await f_top(list);","  const remove = fixture.environment.http.injectFault({ method: 'GET', path: '/api/build/release-diff', once: true, status: 500, body: { error: '测试注入读取失败' } });","  t.after(remove);","  // 预期 1：已建立可观测滚动位置。","  assert.ok(before > 0, \u0060错误场景开始前左栏应已滚动，实际为 ${before}\u0060);","  // 输入：点击文件并等待错误可见。","  await file.click();","  await fixture.page.locator('.bld-diff-dd-err').waitFor();","  // 预期 2：读取失败时仍保持原位。","  const errorPosition = await f_top(list);","  // 输入：重试当前文件。","  remove();","  await fixture.page.locator('[data-diff-retry-file]').click();","  await fixture.page.locator('.bld-diff-dd-body .dv-row').first().waitFor();","  // 预期 3：错误及恢复之后都不重置滚动。","  assert.equal(errorPosition, before, '显示读取失败反馈时左栏应保持原滚动位置');","  assert.equal(await f_top(list), before, '重试成功后左栏应保持原滚动位置');","});"],"removed":[],"addedOmitted":0,"removedOmitted":0,"hunks":[{"start":1,"rows":[{"k":"add","t":"import assert from 'node:assert/strict';"},{"k":"add","t":"import { test } from 'node:test';"},{"k":"add","t":"import { expect } from '@playwright/test';"},{"k":"add","t":"import { i_openBuild, i_VERSION } from '../../lib/lite-build-util.mjs';"},{"k":"add","t":"import { i_boardData, i_PROJECT_ROOT } from '../../lib/lite-board.mjs';"},{"k":"add","t":""},{"k":"add","t":"const f_target = 'Sources/App/File35.swift';"},{"k":"add","t":""},{"k":"add","t":"async function f_openLongDiff(t) {"},{"k":"add","t":"  const fixture = await i_openBuild(t, {"},{"k":"add","t":"    versions: [{ ...i_VERSION, version: '2.0.2' }],"},{"k":"add","t":"    ...i_boardData({"},{"k":"add","t":"      seed(volume) {"},{"k":"add","t":"        volume.writeFileSync(\u0060${i_PROJECT_ROOT}/Package.swift\u0060, '// swift-tools-version: 5.9\\nimport PackageDescription\\nlet package = Package(name: \"ReleaseSample\", targets: [.executableTarget(name: \"App\")])\\n');"},{"k":"add","t":"      },"},{"k":"add","t":"      setup(environment) {"},{"k":"add","t":"        for (let index = 1; index <= 55; index += 1) {"},{"k":"add","t":"          const name = String(index).padStart(2, '0');"},{"k":"add","t":"          environment.fs.writeTextFile(\u0060${i_PROJECT_ROOT}/Sources/App/File${name}.swift\u0060, \u0060func example${name}() -> Int { ${index} }\\n\u0060);"},{"k":"add","t":"        }"},{"k":"add","t":"        const staged = environment.git.i_run(['add', '--', 'Sources/App']);"},{"k":"add","t":"        if (staged.status !== 0) throw new Error(\u0060测试文件暂存失败：${staged.stderr}\u0060);"},{"k":"add","t":"        const committed = environment.git.i_run(['commit', '-m', 'feat: 生成清单对比测试输入']);"},{"k":"add","t":"        if (committed.status !== 0) throw new Error(\u0060测试文件提交失败：${committed.stderr}\u0060);"},{"k":"add","t":"      },"},{"k":"add","t":"    }),"},{"k":"add","t":"  });"},{"k":"add","t":"  await fixture.page.getByRole('tab', { name: '清单对比' }).click();"},{"k":"add","t":"  const list = fixture.page.getByRole('navigation', { name: '发布文件清单' });"},{"k":"add","t":"  await list.waitFor();"},{"k":"add","t":"  return { fixture, list, file: list.locator(\u0060[data-diff-file=\"${f_target}\"]\u0060) };"},{"k":"add","t":"}"},{"k":"add","t":""},{"k":"add","t":"function f_top(list) {"},{"k":"add","t":"  return list.evaluate((element) => element.scrollTop);"},{"k":"add","t":"}"},{"k":"add","t":""},{"k":"add","t":"/** 场景：清单对比长列表在点选文件并读取差异后保持滚动位置。"},{"k":"add","t":" * 输入：真实分支差异包含 55 个文件，滚动左栏后点选其中一项。"},{"k":"add","t":" * 预期：右栏成功呈现选中文件差异，左栏保持点选前的滚动位置。"},{"k":"add","t":" * 单号：BUG-20261219-005"},{"k":"add","t":" */"},{"k":"add","t":"test('SC-01 点选文件并加载差异后左栏不跳顶', async function testKeepsScrollOnSelection(t) {"},{"k":"add","t":"  // 输入：进入有 55 个文件的清单，滚动至中段。"},{"k":"add","t":"  const { fixture, file, list } = await f_openLongDiff(t);"},{"k":"add","t":"  await file.evaluate((element) => element.scrollIntoView({ block: 'center' }));"},{"k":"add","t":"  const before = await f_top(list);"},{"k":"add","t":"  // 预期 1：点击前左栏确实已滚动。"},{"k":"add","t":"  assert.ok(before > 0, \u0060测试输入需产生非零滚动位置，实际为 ${before}\u0060);"},{"k":"add","t":"  // 输入：点击当前可见文件，等待真正的差异行完成渲染。"},{"k":"add","t":"  await file.click();"},{"k":"add","t":"  await fixture.page.locator('.bld-diff-dd-body .dv-row').first().waitFor();"},{"k":"add","t":"  // 预期 2：选中正确文件，左栏保持原位。"},{"k":"add","t":"  await expect(fixture.page.locator('.bld-diff-dd-head'), '右栏差异应属于点选文件').toContainText('File35.swift');"},{"k":"add","t":"  assert.equal(await file.getAttribute('aria-selected'), 'true', '点选文件应处于选中状态');"},{"k":"add","t":"  assert.equal(await f_top(list), before, '读取差异成功后左栏应保持原滚动位置');"},{"k":"add","t":"});"},{"k":"add","t":""},{"k":"add","t":"/** 场景：右栏读取失败及重试时不影响左栏滚动。"},{"k":"add","t":" * 输入：滚动长列表，点选文件触发一次失败，然后重试。"},{"k":"add","t":" * 预期：错误和重试后的成功结果均保留点选时的左栏滚动位置。"},{"k":"add","t":" * 单号：BUG-20261219-005"},{"k":"add","t":" */"},{"k":"add","t":"test('SC-02 读取失败及重试保留左栏位置', async function testKeepsScrollOnErrorAndRetry(t) {"},{"k":"add","t":"  // 输入：将左栏滚动到中段，注入一次真实 GET 边界错误。"},{"k":"add","t":"  const { fixture, file, list } = await f_openLongDiff(t);"},{"k":"add","t":"  await file.evaluate((element) => element.scrollIntoView({ block: 'center' }));"},{"k":"add","t":"  const before = await f_top(list);"},{"k":"add","t":"  const remove = fixture.environment.http.injectFault({ method: 'GET', path: '/api/build/release-diff', once: true, status: 500, body: { error: '测试注入读取失败' } });"},{"k":"add","t":"  t.after(remove);"},{"k":"add","t":"  // 预期 1：已建立可观测滚动位置。"},{"k":"add","t":"  assert.ok(before > 0, \u0060错误场景开始前左栏应已滚动，实际为 ${before}\u0060);"},{"k":"add","t":"  // 输入：点击文件并等待错误可见。"},{"k":"add","t":"  await file.click();"},{"k":"add","t":"  await fixture.page.locator('.bld-diff-dd-err').waitFor();"},{"k":"add","t":"  // 预期 2：读取失败时仍保持原位。"},{"k":"add","t":"  const errorPosition = await f_top(list);"},{"k":"add","t":"  // 输入：重试当前文件。"},{"k":"add","t":"  remove();"},{"k":"add","t":"  await fixture.page.locator('[data-diff-retry-file]').click();"},{"k":"add","t":"  await fixture.page.locator('.bld-diff-dd-body .dv-row').first().waitFor();"},{"k":"add","t":"  // 预期 3：错误及恢复之后都不重置滚动。"},{"k":"add","t":"  assert.equal(errorPosition, before, '显示读取失败反馈时左栏应保持原滚动位置');"},{"k":"add","t":"  assert.equal(await f_top(list), before, '重试成功后左栏应保持原滚动位置');"},{"k":"add","t":"});"}]}]}}],"api":[],"docs":[{"path":"agent-team-board/data/bugs/BUG-20261219-005/README.md","status":"M"},{"path":"agent-team-board/data/bugs/BUG-20261219-005/design.md","status":"M"}],"productDocs":[],"entryFields":[],"testCases":{"total":2,"invalidRefs":[]}}
```
