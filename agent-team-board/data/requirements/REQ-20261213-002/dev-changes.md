## 概览

- 关联提交：3 条（其中纯报告留痕 0 条不计入本报告）
- 开发变更文件：4 个

## 配置变更

- 本轮无

## 测试用例变更

- 用例总数：2（test-cases.md 登记引用解析到的现存用例）
- 91eb45e test: 项目本身是 litenvi-xxx 的，默认litenvi.enabled === true REQ-20261213-002
  - `scripts/tests/bin/agent/litenvi-self-project-req-20261213-002.test.mjs`（新增文件）：行 +111 −0
    - + import assert from 'node:assert/strict';
    - + import { test } from 'node:test';
    - + import { fileURLToPath } from 'node:url';
    - + import fs from 'litenvi-node/lite-fs.mjs';
    - + import child from 'litenvi-node/lite-child_process.mjs';
    - + import { liteProcess } from 'litenvi-node/lite-process.mjs';
    - + import { i_createMockAgent, i_resetHookWorld } from '../../lib/mock-agent.mjs';
    - + 
    - + const f_ROOT = '/mock/library-checkout';
    - + const f_ID = 'REQ-20261213-101';
    - + const f_SOURCE = fileURLToPath(new URL('../../../../', import.meta.url));
    - + const f_LITENVI = fileURLToPath(new URL('.', import.meta.resolve('litenvi-node/lite-fs.mjs')));
    - + 
    - + // 私有：装配独立的内存项目，看板含一条可领取分析的需求。
    - + function f_seedProject(t, manifest, contents) {
    - +   i_resetHookWorld();
    - +   liteProcess.t_mock({ cwd: f_ROOT });
    - +   fs.t_mock({ exclude: [f_SOURCE, f_LITENVI] });
    - +   t.after(() => {
    - +     child.t_unmock();
    - +     fs.t_unmock();
    - +     liteProcess.t_unmock();
    - +   });
    - +   const board = `${f_ROOT}/agent-team-board`;
    - +   const item = `${board}/data/requirements/${f_ID}`;
    - +   fs.mkdirSync(item, { recursive: true });
    - +   fs.mkdirSync(`${board}/runtime/status`, { recursive: true });
    - +   fs.writeFileSync(`${f_ROOT}/${manifest}`, contents);
    - +   fs.writeFileSync(`${item}/README.md`, `# ${f_ID} 待完善需求\n`);
    - +   const createdAt = '2026-12-13T01:00:00.000Z';
    - +   fs.writeFileSync(`${board}/runtime/status/${f_ID}.json`, JSON.stringify({
    - +     id: f_ID, title: '待完善需求', type: 'requirement', status: 'accepted', createdAt, updatedAt: createdAt,
    - +   }));
    - +   return i_createMockAgent({ projectRoot: f_ROOT });
    - + }
    - + 
    - + // 私有：用 SwiftPM 的真实清单语法播种无依赖的库项目。
    - + function f_swiftManifest(name) {
    - +   return `// swift-tools-version: 6.0
    - + import PackageDescription
    - + 
    - + let package = Package(
    - +     name: "${name}",
    - +     products: [.library(name: "LiteProcess", targets: ["LiteProcess"])],
    - +     targets: [.target(name: "LiteProcess")]
    - + )
    - + `;
    - + }
    - + 
    - + /**
    - +  * 场景：Node 库自身收到 v2 指引。
    - +  * 输入：【清单】项目包名为 litenvi-node，依赖为空；【命令】loop prompt、refine next。
    - +  * 预期：两条命令均成功，分别指向开发与分析的 v2 技能，以及 Node 技术栈文件。
    - +  * 单号：REQ-20261213-002。
    - +  */
    - + test('SC-01 Node 库自身收到 v2 指引', async function testNodeSelfUsesV2(t) {
    - +   const agent = f_seedProject(t, 'package.json', JSON.stringify({
    - +     name: 'litenvi-node', version: '1.2.0', type: 'module',
    - +     exports: { './lite-fs.mjs': './scripts/lite-fs.mjs' },
    - +   }));
    - +   const dev = await agent.run(['loop', 'prompt', '--json']);
    - +   const refine = await agent.run(['refine', 'next', '--by', 'manifest-check', '--json']);
    - + 
    - +   // 预期 1：两阶段都完成正常的提示词生成。
    - +   assert.equal(dev.code, 0, `生成开发提示词失败：${dev.err || dev.out}`);
    - +   assert.equal(refine.code, 0, `领取分析失败：${refine.err || refine.out}`);
    - + 
    - +   // 预期 2：开发及分析提示词都给出 v2 和 Node 指引。
    - +   const devText = JSON.parse(dev.out).prompt;
    - +   const refineText = JSON.parse(refine.out).testingInstructions;
    - +   assert.match(devText, /atb-dev\/v2\.md/, '清单名为 litenvi-node 的库项目应使用 v2 开发指引');
    - +   assert.match(devText, /tech\/node\.md/, '开发提示词应指向 Node 技术栈文件');
    - +   assert.match(refineText, /atb-refine\/v2\.md/, '清单名为 litenvi-node 的库项目应使用 v2 分析指引');
    - +   assert.match(refineText, /tech\/node\.md/, '分析领取指引应指向 Node 技术栈文件');
    - + });
    - + 
    - + /**
    - +  * 场景：Swift 库自身仍收到 v2 指引。
    - +  * 输入：【清单】Swift 包名为 litenvi-swift，依赖为空；【命令】loop prompt。
    - +  * 预期：命令成功，开发提示词指向 v2 及 Swift 技术栈文件。
    - +  * 单号：REQ-20261213-002。
    - +  */
    - + test('Swift 库自身仍收到 v2 指引', async function testSwiftSelfUsesV2(t) {
    - +   const agent = f_seedProject(t, 'Package.swift', f_swiftManifest('litenvi-swift'));
    - +   const dev = await agent.run(['loop', 'prompt', '--json']);
    - + 
    - +   // 预期 1：开发提示词正常生成。
    - +   assert.equal(dev.code, 0, `生成 Swift 库开发提示词失败：${dev.err || dev.out}`);
    - + 
    - +   // 预期 2：确切的自身名称足以触发 v2。
    - +   const prompt = JSON.parse(dev.out).prompt;
    - +   assert.match(prompt, /atb-dev\/v2\.md/, '包名为 litenvi-swift 的库项目应使用 v2 开发指引');
    - +   assert.match(prompt, /tech\/swift\.md/, 'Swift 库的开发提示词应指向 Swift 技术栈文件');
    - + });
    - + 
    - + /**
    - +  * 场景：名称带相同前缀的 Swift 包仍用 v1。
    - +  * 输入：【清单】Swift 包名为 litenvi-swift-tools，依赖为空；【命令】loop prompt。
    - +  * 预期：命令成功，开发提示词指向 v1。
    - +  * 单号：REQ-20261213-002。
    - +  */
    - + test('SC-02 名称带相同前缀的 Swift 包仍用 v1', async function testSimilarNamesStayV1(t) {
    - +   const agent = f_seedProject(t, 'Package.swift', f_swiftManifest('litenvi-swift-tools'));
    - +   const dev = await agent.run(['loop', 'prompt', '--json']);
    - + 
    - +   // 预期 1：开发提示词正常生成。
    - +   assert.equal(dev.code, 0, `生成相似包名项目的开发提示词失败：${dev.err || dev.out}`);
    - + 
    - +   // 预期 2：相似名称不会触发 v2。
    - +   assert.match(JSON.parse(dev.out).prompt, /atb-dev\/v1\.md/, '名称为 litenvi-swift-tools 且未声明依赖时应使用 v1 开发指引');
    - + });

## 公开接口变更

- 本轮无

## 需求说明文档变更

- 31d74a4 doc: 项目本身是 litenvi-xxx 的，默认litenvi.enabled === true REQ-20261213-002
  - `agent-team-board/data/requirements/REQ-20261213-002/README.md`（修改文件）：行 +20 −6
    - + # REQ-20261213-002 litenvi 项目自身默认启用 v2
    - + ## 背景
    - + ATB 根据项目根目录的清单选择分析与开发提示词。v2 提示词指引分析人员编写可执行用例并验证红灯，也指引开发人员运行静态检查和本单相关测试。litenvi 库自身可以使用自己的测试能力，无需把自身列为依赖。
    - + ## 痛点
    - + 用户确认，在 litenvi-node 仓库生成的提示词目前走 v1。v1 指引没有走已引入 litenvi 的分析及开发流程，库自身因此拿不到应使用的 v2 指引。
    - + 
    - + ## 规格
    - + 
    - + ### 正常流程
    - + 
    - + - SPEC-01 Node 项目根目录的 package.json 中 name 精确等于 litenvi-node 时，即使没有声明 litenvi 依赖，ATB 生成的分析与开发提示词也默认采用 v2，并指向 Node 技术栈指引。
    - + - SPEC-02 Swift 项目根目录的 Package.swift 中 Package 的包名精确等于 litenvi-swift 时，即使没有声明 litenvi 依赖，ATB 也默认采用 v2 并指向 Swift 技术栈指引。仅有相似包名且没有引入 litenvi 依赖时，继续采用 v1。
    - + 
    - + ### 异常流程
    - + 
    - + Node 项目仅有相似包名且未引入 litenvi 时继续采用 v1。普通项目通过已有的依赖声明启用 litenvi 的行为照常。
    - + 
    - + ### 验收条件
    - + 
    - + 通过 ATB 生成开发调度提示词及领取分析，检查提示词中的模式与技能路径。用项目清单识别项目身份，目录名无需与包名一致，过程无需改写清单。
    - − # REQ-20261213-002 项目本身是 litenvi-xxx 的，默认litenvi.enabled === true
    - − - 状态：submitted（待人工接受）
    - − ## 描述
    - − （待补充）
    - − ## 验收标准
    - − - [ ] （待补充）
  - `agent-team-board/data/requirements/REQ-20261213-002/design.md`（修改文件）：行 +4 −14
    - + # 设计 — REQ-20261213-002
    - + 在项目共用的清单判定处识别库自身，避免不同提示词入口对同一项目作出不同判断。Node 读取项目根的 `package.json`，Swift 读取项目根的 `Package.swift`。Swift 需要辨别 `Package` 的包名与依赖声明。当前按整份文件查找字符串，因而会把相似的自身包名当成已启用。相应测试经真正的 ATB 入口检查两个阶段输出。
    - + ## 边界
    - + 已确认的自身名称为 `litenvi-node` 与 `litenvi-swift`。判断依据是清单声明，缺失或损坏的清单沿用现有容错。方案复用已有解析、提示词与测试依赖。
    - − # 设计 — REQ-20261213-002 项目本身是 litenvi-xxx 的，默认litenvi.enabled === true
    - − > 由 Agent 在 /dev 开发前补充，人可随时批注。
    - − 
    - − ## 背景
    - − 
    - − （技术选型、接口设计、影响面）
    - − **开源选型（REQ-20260909-015）**：动手自研前先评估是否有成熟、维护中的开源库，优先复用——以依赖方式引入
    - − （Node/Web 项目走 npm，Apple 平台走 SPM / CocoaPods），禁止复制开源库源码进项目仓库；仅当库无包分发渠道
    - − 且确需使用时才允许 vendor（内嵌源码），须在 licenses.md 标注复制范围与原因。License 只用开源友好白名单：
    - − MIT / Apache-2.0 / BSD-2-Clause / BSD-3-Clause / ISC / 0BSD / Unlicense；GPL / LGPL / AGPL / SSPL 等
    - − 强传染许可及 License 不明的库禁止引入。自研须写明理由（三选一）：引用了哪些库 / 无合适库的原因 /
    - − 引入成本高于自研的原因。引入开源库须在条目目录维护 licenses.md（库名 / 版本 / 引入方式 / License / 仓库地址），
    - − 未使用开源库的条目不创建该文件。
    - − ## 风险与边界

## 本次合回的文件

- `scripts/lib/litenvi-policy.mjs`
- `scripts/tests/bin/agent/litenvi-self-project-req-20261213-002.test.mjs`
- `agent-team-board/data/requirements/REQ-20261213-002/README.md`
- `agent-team-board/data/requirements/REQ-20261213-002/design.md`

## 界面数据

```dev-changes-json
{"itemId":"REQ-20261213-002","commits":3,"excluded":0,"unreadable":[],"timeline":[{"short":"31d74a4","subject":"doc: 项目本身是 litenvi-xxx 的，默认litenvi.enabled === true REQ-20261213-002","config":[],"tests":[],"api":[],"docs":[{"path":"agent-team-board/data/requirements/REQ-20261213-002/README.md","status":"M","lines":{"added":["# REQ-20261213-002 litenvi 项目自身默认启用 v2","## 背景","ATB 根据项目根目录的清单选择分析与开发提示词。v2 提示词指引分析人员编写可执行用例并验证红灯，也指引开发人员运行静态检查和本单相关测试。litenvi 库自身可以使用自己的测试能力，无需把自身列为依赖。","## 痛点","用户确认，在 litenvi-node 仓库生成的提示词目前走 v1。v1 指引没有走已引入 litenvi 的分析及开发流程，库自身因此拿不到应使用的 v2 指引。","","## 规格","","### 正常流程","","- SPEC-01 Node 项目根目录的 package.json 中 name 精确等于 litenvi-node 时，即使没有声明 litenvi 依赖，ATB 生成的分析与开发提示词也默认采用 v2，并指向 Node 技术栈指引。","- SPEC-02 Swift 项目根目录的 Package.swift 中 Package 的包名精确等于 litenvi-swift 时，即使没有声明 litenvi 依赖，ATB 也默认采用 v2 并指向 Swift 技术栈指引。仅有相似包名且没有引入 litenvi 依赖时，继续采用 v1。","","### 异常流程","","Node 项目仅有相似包名且未引入 litenvi 时继续采用 v1。普通项目通过已有的依赖声明启用 litenvi 的行为照常。","","### 验收条件","","通过 ATB 生成开发调度提示词及领取分析，检查提示词中的模式与技能路径。用项目清单识别项目身份，目录名无需与包名一致，过程无需改写清单。"],"removed":["# REQ-20261213-002 项目本身是 litenvi-xxx 的，默认litenvi.enabled === true","- 状态：submitted（待人工接受）","## 描述","（待补充）","## 验收标准","- [ ] （待补充）"],"addedOmitted":0,"removedOmitted":0,"hunks":[{"start":1,"rows":[{"k":"del","t":"# REQ-20261213-002 项目本身是 litenvi-xxx 的，默认litenvi.enabled === true"},{"k":"add","t":"# REQ-20261213-002 litenvi 项目自身默认启用 v2"},{"k":"ctx","t":""},{"k":"del","t":"- 状态：submitted（待人工接受）"},{"k":"ctx","t":"- 创建：2026-12-13T01:31:21.010Z"},{"k":"ctx","t":""},{"k":"del","t":"## 描述"},{"k":"add","t":"## 背景"},{"k":"ctx","t":""},{"k":"del","t":"（待补充）"},{"k":"add","t":"ATB 根据项目根目录的清单选择分析与开发提示词。v2 提示词指引分析人员编写可执行用例并验证红灯，也指引开发人员运行静态检查和本单相关测试。litenvi 库自身可以使用自己的测试能力，无需把自身列为依赖。"},{"k":"ctx","t":""},{"k":"del","t":"## 验收标准"},{"k":"add","t":"## 痛点"},{"k":"ctx","t":""},{"k":"del","t":"- [ ] （待补充）"},{"k":"add","t":"用户确认，在 litenvi-node 仓库生成的提示词目前走 v1。v1 指引没有走已引入 litenvi 的分析及开发流程，库自身因此拿不到应使用的 v2 指引。"},{"k":"add","t":""},{"k":"add","t":"## 规格"},{"k":"add","t":""},{"k":"add","t":"### 正常流程"},{"k":"add","t":""},{"k":"add","t":"- SPEC-01 Node 项目根目录的 package.json 中 name 精确等于 litenvi-node 时，即使没有声明 litenvi 依赖，ATB 生成的分析与开发提示词也默认采用 v2，并指向 Node 技术栈指引。"},{"k":"add","t":"- SPEC-02 Swift 项目根目录的 Package.swift 中 Package 的包名精确等于 litenvi-swift 时，即使没有声明 litenvi 依赖，ATB 也默认采用 v2 并指向 Swift 技术栈指引。仅有相似包名且没有引入 litenvi 依赖时，继续采用 v1。"},{"k":"add","t":""},{"k":"add","t":"### 异常流程"},{"k":"add","t":""},{"k":"add","t":"Node 项目仅有相似包名且未引入 litenvi 时继续采用 v1。普通项目通过已有的依赖声明启用 litenvi 的行为照常。"},{"k":"add","t":""},{"k":"add","t":"### 验收条件"},{"k":"add","t":""},{"k":"add","t":"通过 ATB 生成开发调度提示词及领取分析，检查提示词中的模式与技能路径。用项目清单识别项目身份，目录名无需与包名一致，过程无需改写清单。"}]}]}},{"path":"agent-team-board/data/requirements/REQ-20261213-002/design.md","status":"M","lines":{"added":["# 设计 — REQ-20261213-002","在项目共用的清单判定处识别库自身，避免不同提示词入口对同一项目作出不同判断。Node 读取项目根的 \u0060package.json\u0060，Swift 读取项目根的 \u0060Package.swift\u0060。Swift 需要辨别 \u0060Package\u0060 的包名与依赖声明。当前按整份文件查找字符串，因而会把相似的自身包名当成已启用。相应测试经真正的 ATB 入口检查两个阶段输出。","## 边界","已确认的自身名称为 \u0060litenvi-node\u0060 与 \u0060litenvi-swift\u0060。判断依据是清单声明，缺失或损坏的清单沿用现有容错。方案复用已有解析、提示词与测试依赖。"],"removed":["# 设计 — REQ-20261213-002 项目本身是 litenvi-xxx 的，默认litenvi.enabled === true","> 由 Agent 在 /dev 开发前补充，人可随时批注。","","## 背景","","（技术选型、接口设计、影响面）","**开源选型（REQ-20260909-015）**：动手自研前先评估是否有成熟、维护中的开源库，优先复用——以依赖方式引入","（Node/Web 项目走 npm，Apple 平台走 SPM / CocoaPods），禁止复制开源库源码进项目仓库；仅当库无包分发渠道","且确需使用时才允许 vendor（内嵌源码），须在 licenses.md 标注复制范围与原因。License 只用开源友好白名单：","MIT / Apache-2.0 / BSD-2-Clause / BSD-3-Clause / ISC / 0BSD / Unlicense；GPL / LGPL / AGPL / SSPL 等","强传染许可及 License 不明的库禁止引入。自研须写明理由（三选一）：引用了哪些库 / 无合适库的原因 /","引入成本高于自研的原因。引入开源库须在条目目录维护 licenses.md（库名 / 版本 / 引入方式 / License / 仓库地址），","未使用开源库的条目不创建该文件。","## 风险与边界"],"addedOmitted":0,"removedOmitted":0,"hunks":[{"start":1,"rows":[{"k":"del","t":"# 设计 — REQ-20261213-002 项目本身是 litenvi-xxx 的，默认litenvi.enabled === true"},{"k":"add","t":"# 设计 — REQ-20261213-002"},{"k":"ctx","t":""},{"k":"del","t":"> 由 Agent 在 /dev 开发前补充，人可随时批注。"},{"k":"del","t":""},{"k":"del","t":"## 背景"},{"k":"del","t":""},{"k":"ctx","t":"## 方案"},{"k":"ctx","t":""},{"k":"del","t":"（技术选型、接口设计、影响面）"},{"k":"add","t":"在项目共用的清单判定处识别库自身，避免不同提示词入口对同一项目作出不同判断。Node 读取项目根的 \u0060package.json\u0060，Swift 读取项目根的 \u0060Package.swift\u0060。Swift 需要辨别 \u0060Package\u0060 的包名与依赖声明。当前按整份文件查找字符串，因而会把相似的自身包名当成已启用。相应测试经真正的 ATB 入口检查两个阶段输出。"},{"k":"ctx","t":""},{"k":"del","t":"**开源选型（REQ-20260909-015）**：动手自研前先评估是否有成熟、维护中的开源库，优先复用——以依赖方式引入"},{"k":"del","t":"（Node/Web 项目走 npm，Apple 平台走 SPM / CocoaPods），禁止复制开源库源码进项目仓库；仅当库无包分发渠道"},{"k":"del","t":"且确需使用时才允许 vendor（内嵌源码），须在 licenses.md 标注复制范围与原因。License 只用开源友好白名单："},{"k":"del","t":"MIT / Apache-2.0 / BSD-2-Clause / BSD-3-Clause / ISC / 0BSD / Unlicense；GPL / LGPL / AGPL / SSPL 等"},{"k":"del","t":"强传染许可及 License 不明的库禁止引入。自研须写明理由（三选一）：引用了哪些库 / 无合适库的原因 /"},{"k":"del","t":"引入成本高于自研的原因。引入开源库须在条目目录维护 licenses.md（库名 / 版本 / 引入方式 / License / 仓库地址），"},{"k":"del","t":"未使用开源库的条目不创建该文件。"},{"k":"add","t":"## 边界"},{"k":"ctx","t":""},{"k":"del","t":"## 风险与边界"},{"k":"add","t":"已确认的自身名称为 \u0060litenvi-node\u0060 与 \u0060litenvi-swift\u0060。判断依据是清单声明，缺失或损坏的清单沿用现有容错。方案复用已有解析、提示词与测试依赖。"}]}]}}],"entryFields":[]},{"short":"91eb45e","subject":"test: 项目本身是 litenvi-xxx 的，默认litenvi.enabled === true REQ-20261213-002","config":[],"tests":[{"path":"scripts/tests/bin/agent/litenvi-self-project-req-20261213-002.test.mjs","status":"A","added":["SC-01 Node 库自身收到 v2 指引","Swift 库自身仍收到 v2 指引","SC-02 名称带相同前缀的 Swift 包仍用 v1"],"removed":[],"modified":[],"unchanged":[],"harness":false,"unknown":false,"lines":{"added":["import assert from 'node:assert/strict';","import { test } from 'node:test';","import { fileURLToPath } from 'node:url';","import fs from 'litenvi-node/lite-fs.mjs';","import child from 'litenvi-node/lite-child_process.mjs';","import { liteProcess } from 'litenvi-node/lite-process.mjs';","import { i_createMockAgent, i_resetHookWorld } from '../../lib/mock-agent.mjs';","","const f_ROOT = '/mock/library-checkout';","const f_ID = 'REQ-20261213-101';","const f_SOURCE = fileURLToPath(new URL('../../../../', import.meta.url));","const f_LITENVI = fileURLToPath(new URL('.', import.meta.resolve('litenvi-node/lite-fs.mjs')));","","// 私有：装配独立的内存项目，看板含一条可领取分析的需求。","function f_seedProject(t, manifest, contents) {","  i_resetHookWorld();","  liteProcess.t_mock({ cwd: f_ROOT });","  fs.t_mock({ exclude: [f_SOURCE, f_LITENVI] });","  t.after(() => {","    child.t_unmock();","    fs.t_unmock();","    liteProcess.t_unmock();","  });","  const board = \u0060${f_ROOT}/agent-team-board\u0060;","  const item = \u0060${board}/data/requirements/${f_ID}\u0060;","  fs.mkdirSync(item, { recursive: true });","  fs.mkdirSync(\u0060${board}/runtime/status\u0060, { recursive: true });","  fs.writeFileSync(\u0060${f_ROOT}/${manifest}\u0060, contents);","  fs.writeFileSync(\u0060${item}/README.md\u0060, \u0060# ${f_ID} 待完善需求\\n\u0060);","  const createdAt = '2026-12-13T01:00:00.000Z';","  fs.writeFileSync(\u0060${board}/runtime/status/${f_ID}.json\u0060, JSON.stringify({","    id: f_ID, title: '待完善需求', type: 'requirement', status: 'accepted', createdAt, updatedAt: createdAt,","  }));","  return i_createMockAgent({ projectRoot: f_ROOT });","}","","// 私有：用 SwiftPM 的真实清单语法播种无依赖的库项目。","function f_swiftManifest(name) {","  return \u0060// swift-tools-version: 6.0","import PackageDescription","","let package = Package(","    name: \"${name}\",","    products: [.library(name: \"LiteProcess\", targets: [\"LiteProcess\"])],","    targets: [.target(name: \"LiteProcess\")]",")","\u0060;","}","","/**"," * 场景：Node 库自身收到 v2 指引。"," * 输入：【清单】项目包名为 litenvi-node，依赖为空；【命令】loop prompt、refine next。"," * 预期：两条命令均成功，分别指向开发与分析的 v2 技能，以及 Node 技术栈文件。"," * 单号：REQ-20261213-002。"," */","test('SC-01 Node 库自身收到 v2 指引', async function testNodeSelfUsesV2(t) {","  const agent = f_seedProject(t, 'package.json', JSON.stringify({","    name: 'litenvi-node', version: '1.2.0', type: 'module',","    exports: { './lite-fs.mjs': './scripts/lite-fs.mjs' },","  }));","  const dev = await agent.run(['loop', 'prompt', '--json']);","  const refine = await agent.run(['refine', 'next', '--by', 'manifest-check', '--json']);","","  // 预期 1：两阶段都完成正常的提示词生成。","  assert.equal(dev.code, 0, \u0060生成开发提示词失败：${dev.err || dev.out}\u0060);","  assert.equal(refine.code, 0, \u0060领取分析失败：${refine.err || refine.out}\u0060);","","  // 预期 2：开发及分析提示词都给出 v2 和 Node 指引。","  const devText = JSON.parse(dev.out).prompt;","  const refineText = JSON.parse(refine.out).testingInstructions;","  assert.match(devText, /atb-dev\\/v2\\.md/, '清单名为 litenvi-node 的库项目应使用 v2 开发指引');","  assert.match(devText, /tech\\/node\\.md/, '开发提示词应指向 Node 技术栈文件');","  assert.match(refineText, /atb-refine\\/v2\\.md/, '清单名为 litenvi-node 的库项目应使用 v2 分析指引');","  assert.match(refineText, /tech\\/node\\.md/, '分析领取指引应指向 Node 技术栈文件');","});","","/**"," * 场景：Swift 库自身仍收到 v2 指引。"," * 输入：【清单】Swift 包名为 litenvi-swift，依赖为空；【命令】loop prompt。"," * 预期：命令成功，开发提示词指向 v2 及 Swift 技术栈文件。"," * 单号：REQ-20261213-002。"," */","test('Swift 库自身仍收到 v2 指引', async function testSwiftSelfUsesV2(t) {","  const agent = f_seedProject(t, 'Package.swift', f_swiftManifest('litenvi-swift'));","  const dev = await agent.run(['loop', 'prompt', '--json']);","","  // 预期 1：开发提示词正常生成。","  assert.equal(dev.code, 0, \u0060生成 Swift 库开发提示词失败：${dev.err || dev.out}\u0060);","","  // 预期 2：确切的自身名称足以触发 v2。","  const prompt = JSON.parse(dev.out).prompt;","  assert.match(prompt, /atb-dev\\/v2\\.md/, '包名为 litenvi-swift 的库项目应使用 v2 开发指引');","  assert.match(prompt, /tech\\/swift\\.md/, 'Swift 库的开发提示词应指向 Swift 技术栈文件');","});","","/**"," * 场景：名称带相同前缀的 Swift 包仍用 v1。"," * 输入：【清单】Swift 包名为 litenvi-swift-tools，依赖为空；【命令】loop prompt。"," * 预期：命令成功，开发提示词指向 v1。"," * 单号：REQ-20261213-002。"," */","test('SC-02 名称带相同前缀的 Swift 包仍用 v1', async function testSimilarNamesStayV1(t) {","  const agent = f_seedProject(t, 'Package.swift', f_swiftManifest('litenvi-swift-tools'));","  const dev = await agent.run(['loop', 'prompt', '--json']);","","  // 预期 1：开发提示词正常生成。","  assert.equal(dev.code, 0, \u0060生成相似包名项目的开发提示词失败：${dev.err || dev.out}\u0060);","","  // 预期 2：相似名称不会触发 v2。","  assert.match(JSON.parse(dev.out).prompt, /atb-dev\\/v1\\.md/, '名称为 litenvi-swift-tools 且未声明依赖时应使用 v1 开发指引');","});"],"removed":[],"addedOmitted":0,"removedOmitted":0,"hunks":[{"start":1,"rows":[{"k":"add","t":"import assert from 'node:assert/strict';"},{"k":"add","t":"import { test } from 'node:test';"},{"k":"add","t":"import { fileURLToPath } from 'node:url';"},{"k":"add","t":"import fs from 'litenvi-node/lite-fs.mjs';"},{"k":"add","t":"import child from 'litenvi-node/lite-child_process.mjs';"},{"k":"add","t":"import { liteProcess } from 'litenvi-node/lite-process.mjs';"},{"k":"add","t":"import { i_createMockAgent, i_resetHookWorld } from '../../lib/mock-agent.mjs';"},{"k":"add","t":""},{"k":"add","t":"const f_ROOT = '/mock/library-checkout';"},{"k":"add","t":"const f_ID = 'REQ-20261213-101';"},{"k":"add","t":"const f_SOURCE = fileURLToPath(new URL('../../../../', import.meta.url));"},{"k":"add","t":"const f_LITENVI = fileURLToPath(new URL('.', import.meta.resolve('litenvi-node/lite-fs.mjs')));"},{"k":"add","t":""},{"k":"add","t":"// 私有：装配独立的内存项目，看板含一条可领取分析的需求。"},{"k":"add","t":"function f_seedProject(t, manifest, contents) {"},{"k":"add","t":"  i_resetHookWorld();"},{"k":"add","t":"  liteProcess.t_mock({ cwd: f_ROOT });"},{"k":"add","t":"  fs.t_mock({ exclude: [f_SOURCE, f_LITENVI] });"},{"k":"add","t":"  t.after(() => {"},{"k":"add","t":"    child.t_unmock();"},{"k":"add","t":"    fs.t_unmock();"},{"k":"add","t":"    liteProcess.t_unmock();"},{"k":"add","t":"  });"},{"k":"add","t":"  const board = \u0060${f_ROOT}/agent-team-board\u0060;"},{"k":"add","t":"  const item = \u0060${board}/data/requirements/${f_ID}\u0060;"},{"k":"add","t":"  fs.mkdirSync(item, { recursive: true });"},{"k":"add","t":"  fs.mkdirSync(\u0060${board}/runtime/status\u0060, { recursive: true });"},{"k":"add","t":"  fs.writeFileSync(\u0060${f_ROOT}/${manifest}\u0060, contents);"},{"k":"add","t":"  fs.writeFileSync(\u0060${item}/README.md\u0060, \u0060# ${f_ID} 待完善需求\\n\u0060);"},{"k":"add","t":"  const createdAt = '2026-12-13T01:00:00.000Z';"},{"k":"add","t":"  fs.writeFileSync(\u0060${board}/runtime/status/${f_ID}.json\u0060, JSON.stringify({"},{"k":"add","t":"    id: f_ID, title: '待完善需求', type: 'requirement', status: 'accepted', createdAt, updatedAt: createdAt,"},{"k":"add","t":"  }));"},{"k":"add","t":"  return i_createMockAgent({ projectRoot: f_ROOT });"},{"k":"add","t":"}"},{"k":"add","t":""},{"k":"add","t":"// 私有：用 SwiftPM 的真实清单语法播种无依赖的库项目。"},{"k":"add","t":"function f_swiftManifest(name) {"},{"k":"add","t":"  return \u0060// swift-tools-version: 6.0"},{"k":"add","t":"import PackageDescription"},{"k":"add","t":""},{"k":"add","t":"let package = Package("},{"k":"add","t":"    name: \"${name}\","},{"k":"add","t":"    products: [.library(name: \"LiteProcess\", targets: [\"LiteProcess\"])],"},{"k":"add","t":"    targets: [.target(name: \"LiteProcess\")]"},{"k":"add","t":")"},{"k":"add","t":"\u0060;"},{"k":"add","t":"}"},{"k":"add","t":""},{"k":"add","t":"/**"},{"k":"add","t":" * 场景：Node 库自身收到 v2 指引。"},{"k":"add","t":" * 输入：【清单】项目包名为 litenvi-node，依赖为空；【命令】loop prompt、refine next。"},{"k":"add","t":" * 预期：两条命令均成功，分别指向开发与分析的 v2 技能，以及 Node 技术栈文件。"},{"k":"add","t":" * 单号：REQ-20261213-002。"},{"k":"add","t":" */"},{"k":"add","t":"test('SC-01 Node 库自身收到 v2 指引', async function testNodeSelfUsesV2(t) {"},{"k":"add","t":"  const agent = f_seedProject(t, 'package.json', JSON.stringify({"},{"k":"add","t":"    name: 'litenvi-node', version: '1.2.0', type: 'module',"},{"k":"add","t":"    exports: { './lite-fs.mjs': './scripts/lite-fs.mjs' },"},{"k":"add","t":"  }));"},{"k":"add","t":"  const dev = await agent.run(['loop', 'prompt', '--json']);"},{"k":"add","t":"  const refine = await agent.run(['refine', 'next', '--by', 'manifest-check', '--json']);"},{"k":"add","t":""},{"k":"add","t":"  // 预期 1：两阶段都完成正常的提示词生成。"},{"k":"add","t":"  assert.equal(dev.code, 0, \u0060生成开发提示词失败：${dev.err || dev.out}\u0060);"},{"k":"add","t":"  assert.equal(refine.code, 0, \u0060领取分析失败：${refine.err || refine.out}\u0060);"},{"k":"add","t":""},{"k":"add","t":"  // 预期 2：开发及分析提示词都给出 v2 和 Node 指引。"},{"k":"add","t":"  const devText = JSON.parse(dev.out).prompt;"},{"k":"add","t":"  const refineText = JSON.parse(refine.out).testingInstructions;"},{"k":"add","t":"  assert.match(devText, /atb-dev\\/v2\\.md/, '清单名为 litenvi-node 的库项目应使用 v2 开发指引');"},{"k":"add","t":"  assert.match(devText, /tech\\/node\\.md/, '开发提示词应指向 Node 技术栈文件');"},{"k":"add","t":"  assert.match(refineText, /atb-refine\\/v2\\.md/, '清单名为 litenvi-node 的库项目应使用 v2 分析指引');"},{"k":"add","t":"  assert.match(refineText, /tech\\/node\\.md/, '分析领取指引应指向 Node 技术栈文件');"},{"k":"add","t":"});"},{"k":"add","t":""},{"k":"add","t":"/**"},{"k":"add","t":" * 场景：Swift 库自身仍收到 v2 指引。"},{"k":"add","t":" * 输入：【清单】Swift 包名为 litenvi-swift，依赖为空；【命令】loop prompt。"},{"k":"add","t":" * 预期：命令成功，开发提示词指向 v2 及 Swift 技术栈文件。"},{"k":"add","t":" * 单号：REQ-20261213-002。"},{"k":"add","t":" */"},{"k":"add","t":"test('Swift 库自身仍收到 v2 指引', async function testSwiftSelfUsesV2(t) {"},{"k":"add","t":"  const agent = f_seedProject(t, 'Package.swift', f_swiftManifest('litenvi-swift'));"},{"k":"add","t":"  const dev = await agent.run(['loop', 'prompt', '--json']);"},{"k":"add","t":""},{"k":"add","t":"  // 预期 1：开发提示词正常生成。"},{"k":"add","t":"  assert.equal(dev.code, 0, \u0060生成 Swift 库开发提示词失败：${dev.err || dev.out}\u0060);"},{"k":"add","t":""},{"k":"add","t":"  // 预期 2：确切的自身名称足以触发 v2。"},{"k":"add","t":"  const prompt = JSON.parse(dev.out).prompt;"},{"k":"add","t":"  assert.match(prompt, /atb-dev\\/v2\\.md/, '包名为 litenvi-swift 的库项目应使用 v2 开发指引');"},{"k":"add","t":"  assert.match(prompt, /tech\\/swift\\.md/, 'Swift 库的开发提示词应指向 Swift 技术栈文件');"},{"k":"add","t":"});"},{"k":"add","t":""},{"k":"add","t":"/**"},{"k":"add","t":" * 场景：名称带相同前缀的 Swift 包仍用 v1。"},{"k":"add","t":" * 输入：【清单】Swift 包名为 litenvi-swift-tools，依赖为空；【命令】loop prompt。"},{"k":"add","t":" * 预期：命令成功，开发提示词指向 v1。"},{"k":"add","t":" * 单号：REQ-20261213-002。"},{"k":"add","t":" */"},{"k":"add","t":"test('SC-02 名称带相同前缀的 Swift 包仍用 v1', async function testSimilarNamesStayV1(t) {"},{"k":"add","t":"  const agent = f_seedProject(t, 'Package.swift', f_swiftManifest('litenvi-swift-tools'));"},{"k":"add","t":"  const dev = await agent.run(['loop', 'prompt', '--json']);"},{"k":"add","t":""},{"k":"add","t":"  // 预期 1：开发提示词正常生成。"},{"k":"add","t":"  assert.equal(dev.code, 0, \u0060生成相似包名项目的开发提示词失败：${dev.err || dev.out}\u0060);"},{"k":"add","t":""},{"k":"add","t":"  // 预期 2：相似名称不会触发 v2。"},{"k":"add","t":"  assert.match(JSON.parse(dev.out).prompt, /atb-dev\\/v1\\.md/, '名称为 litenvi-swift-tools 且未声明依赖时应使用 v1 开发指引');"},{"k":"add","t":"});"}]}]}}],"api":[],"docs":[],"entryFields":[]},{"short":"3662874","subject":"feat: 项目本身是 litenvi-xxx 的，默认litenvi.enabled === true REQ-20261213-002","config":[],"tests":[],"api":[],"docs":[],"entryFields":[]}],"config":[],"deps":{"files":[],"added":[],"changed":[],"removed":[]},"tests":[{"path":"scripts/tests/bin/agent/litenvi-self-project-req-20261213-002.test.mjs","status":"A","added":["SC-01 Node 库自身收到 v2 指引","Swift 库自身仍收到 v2 指引","SC-02 名称带相同前缀的 Swift 包仍用 v1"],"removed":[],"lines":{"added":["import assert from 'node:assert/strict';","import { test } from 'node:test';","import { fileURLToPath } from 'node:url';","import fs from 'litenvi-node/lite-fs.mjs';","import child from 'litenvi-node/lite-child_process.mjs';","import { liteProcess } from 'litenvi-node/lite-process.mjs';","import { i_createMockAgent, i_resetHookWorld } from '../../lib/mock-agent.mjs';","","const f_ROOT = '/mock/library-checkout';","const f_ID = 'REQ-20261213-101';","const f_SOURCE = fileURLToPath(new URL('../../../../', import.meta.url));","const f_LITENVI = fileURLToPath(new URL('.', import.meta.resolve('litenvi-node/lite-fs.mjs')));","","// 私有：装配独立的内存项目，看板含一条可领取分析的需求。","function f_seedProject(t, manifest, contents) {","  i_resetHookWorld();","  liteProcess.t_mock({ cwd: f_ROOT });","  fs.t_mock({ exclude: [f_SOURCE, f_LITENVI] });","  t.after(() => {","    child.t_unmock();","    fs.t_unmock();","    liteProcess.t_unmock();","  });","  const board = \u0060${f_ROOT}/agent-team-board\u0060;","  const item = \u0060${board}/data/requirements/${f_ID}\u0060;","  fs.mkdirSync(item, { recursive: true });","  fs.mkdirSync(\u0060${board}/runtime/status\u0060, { recursive: true });","  fs.writeFileSync(\u0060${f_ROOT}/${manifest}\u0060, contents);","  fs.writeFileSync(\u0060${item}/README.md\u0060, \u0060# ${f_ID} 待完善需求\\n\u0060);","  const createdAt = '2026-12-13T01:00:00.000Z';","  fs.writeFileSync(\u0060${board}/runtime/status/${f_ID}.json\u0060, JSON.stringify({","    id: f_ID, title: '待完善需求', type: 'requirement', status: 'accepted', createdAt, updatedAt: createdAt,","  }));","  return i_createMockAgent({ projectRoot: f_ROOT });","}","","// 私有：用 SwiftPM 的真实清单语法播种无依赖的库项目。","function f_swiftManifest(name) {","  return \u0060// swift-tools-version: 6.0","import PackageDescription","","let package = Package(","    name: \"${name}\",","    products: [.library(name: \"LiteProcess\", targets: [\"LiteProcess\"])],","    targets: [.target(name: \"LiteProcess\")]",")","\u0060;","}","","/**"," * 场景：Node 库自身收到 v2 指引。"," * 输入：【清单】项目包名为 litenvi-node，依赖为空；【命令】loop prompt、refine next。"," * 预期：两条命令均成功，分别指向开发与分析的 v2 技能，以及 Node 技术栈文件。"," * 单号：REQ-20261213-002。"," */","test('SC-01 Node 库自身收到 v2 指引', async function testNodeSelfUsesV2(t) {","  const agent = f_seedProject(t, 'package.json', JSON.stringify({","    name: 'litenvi-node', version: '1.2.0', type: 'module',","    exports: { './lite-fs.mjs': './scripts/lite-fs.mjs' },","  }));","  const dev = await agent.run(['loop', 'prompt', '--json']);","  const refine = await agent.run(['refine', 'next', '--by', 'manifest-check', '--json']);","","  // 预期 1：两阶段都完成正常的提示词生成。","  assert.equal(dev.code, 0, \u0060生成开发提示词失败：${dev.err || dev.out}\u0060);","  assert.equal(refine.code, 0, \u0060领取分析失败：${refine.err || refine.out}\u0060);","","  // 预期 2：开发及分析提示词都给出 v2 和 Node 指引。","  const devText = JSON.parse(dev.out).prompt;","  const refineText = JSON.parse(refine.out).testingInstructions;","  assert.match(devText, /atb-dev\\/v2\\.md/, '清单名为 litenvi-node 的库项目应使用 v2 开发指引');","  assert.match(devText, /tech\\/node\\.md/, '开发提示词应指向 Node 技术栈文件');","  assert.match(refineText, /atb-refine\\/v2\\.md/, '清单名为 litenvi-node 的库项目应使用 v2 分析指引');","  assert.match(refineText, /tech\\/node\\.md/, '分析领取指引应指向 Node 技术栈文件');","});","","/**"," * 场景：Swift 库自身仍收到 v2 指引。"," * 输入：【清单】Swift 包名为 litenvi-swift，依赖为空；【命令】loop prompt。"," * 预期：命令成功，开发提示词指向 v2 及 Swift 技术栈文件。"," * 单号：REQ-20261213-002。"," */","test('Swift 库自身仍收到 v2 指引', async function testSwiftSelfUsesV2(t) {","  const agent = f_seedProject(t, 'Package.swift', f_swiftManifest('litenvi-swift'));","  const dev = await agent.run(['loop', 'prompt', '--json']);","","  // 预期 1：开发提示词正常生成。","  assert.equal(dev.code, 0, \u0060生成 Swift 库开发提示词失败：${dev.err || dev.out}\u0060);","","  // 预期 2：确切的自身名称足以触发 v2。","  const prompt = JSON.parse(dev.out).prompt;","  assert.match(prompt, /atb-dev\\/v2\\.md/, '包名为 litenvi-swift 的库项目应使用 v2 开发指引');","  assert.match(prompt, /tech\\/swift\\.md/, 'Swift 库的开发提示词应指向 Swift 技术栈文件');","});","","/**"," * 场景：名称带相同前缀的 Swift 包仍用 v1。"," * 输入：【清单】Swift 包名为 litenvi-swift-tools，依赖为空；【命令】loop prompt。"," * 预期：命令成功，开发提示词指向 v1。"," * 单号：REQ-20261213-002。"," */","test('SC-02 名称带相同前缀的 Swift 包仍用 v1', async function testSimilarNamesStayV1(t) {","  const agent = f_seedProject(t, 'Package.swift', f_swiftManifest('litenvi-swift-tools'));","  const dev = await agent.run(['loop', 'prompt', '--json']);","","  // 预期 1：开发提示词正常生成。","  assert.equal(dev.code, 0, \u0060生成相似包名项目的开发提示词失败：${dev.err || dev.out}\u0060);","","  // 预期 2：相似名称不会触发 v2。","  assert.match(JSON.parse(dev.out).prompt, /atb-dev\\/v1\\.md/, '名称为 litenvi-swift-tools 且未声明依赖时应使用 v1 开发指引');","});"],"removed":[],"addedOmitted":0,"removedOmitted":0,"hunks":[{"start":1,"rows":[{"k":"add","t":"import assert from 'node:assert/strict';"},{"k":"add","t":"import { test } from 'node:test';"},{"k":"add","t":"import { fileURLToPath } from 'node:url';"},{"k":"add","t":"import fs from 'litenvi-node/lite-fs.mjs';"},{"k":"add","t":"import child from 'litenvi-node/lite-child_process.mjs';"},{"k":"add","t":"import { liteProcess } from 'litenvi-node/lite-process.mjs';"},{"k":"add","t":"import { i_createMockAgent, i_resetHookWorld } from '../../lib/mock-agent.mjs';"},{"k":"add","t":""},{"k":"add","t":"const f_ROOT = '/mock/library-checkout';"},{"k":"add","t":"const f_ID = 'REQ-20261213-101';"},{"k":"add","t":"const f_SOURCE = fileURLToPath(new URL('../../../../', import.meta.url));"},{"k":"add","t":"const f_LITENVI = fileURLToPath(new URL('.', import.meta.resolve('litenvi-node/lite-fs.mjs')));"},{"k":"add","t":""},{"k":"add","t":"// 私有：装配独立的内存项目，看板含一条可领取分析的需求。"},{"k":"add","t":"function f_seedProject(t, manifest, contents) {"},{"k":"add","t":"  i_resetHookWorld();"},{"k":"add","t":"  liteProcess.t_mock({ cwd: f_ROOT });"},{"k":"add","t":"  fs.t_mock({ exclude: [f_SOURCE, f_LITENVI] });"},{"k":"add","t":"  t.after(() => {"},{"k":"add","t":"    child.t_unmock();"},{"k":"add","t":"    fs.t_unmock();"},{"k":"add","t":"    liteProcess.t_unmock();"},{"k":"add","t":"  });"},{"k":"add","t":"  const board = \u0060${f_ROOT}/agent-team-board\u0060;"},{"k":"add","t":"  const item = \u0060${board}/data/requirements/${f_ID}\u0060;"},{"k":"add","t":"  fs.mkdirSync(item, { recursive: true });"},{"k":"add","t":"  fs.mkdirSync(\u0060${board}/runtime/status\u0060, { recursive: true });"},{"k":"add","t":"  fs.writeFileSync(\u0060${f_ROOT}/${manifest}\u0060, contents);"},{"k":"add","t":"  fs.writeFileSync(\u0060${item}/README.md\u0060, \u0060# ${f_ID} 待完善需求\\n\u0060);"},{"k":"add","t":"  const createdAt = '2026-12-13T01:00:00.000Z';"},{"k":"add","t":"  fs.writeFileSync(\u0060${board}/runtime/status/${f_ID}.json\u0060, JSON.stringify({"},{"k":"add","t":"    id: f_ID, title: '待完善需求', type: 'requirement', status: 'accepted', createdAt, updatedAt: createdAt,"},{"k":"add","t":"  }));"},{"k":"add","t":"  return i_createMockAgent({ projectRoot: f_ROOT });"},{"k":"add","t":"}"},{"k":"add","t":""},{"k":"add","t":"// 私有：用 SwiftPM 的真实清单语法播种无依赖的库项目。"},{"k":"add","t":"function f_swiftManifest(name) {"},{"k":"add","t":"  return \u0060// swift-tools-version: 6.0"},{"k":"add","t":"import PackageDescription"},{"k":"add","t":""},{"k":"add","t":"let package = Package("},{"k":"add","t":"    name: \"${name}\","},{"k":"add","t":"    products: [.library(name: \"LiteProcess\", targets: [\"LiteProcess\"])],"},{"k":"add","t":"    targets: [.target(name: \"LiteProcess\")]"},{"k":"add","t":")"},{"k":"add","t":"\u0060;"},{"k":"add","t":"}"},{"k":"add","t":""},{"k":"add","t":"/**"},{"k":"add","t":" * 场景：Node 库自身收到 v2 指引。"},{"k":"add","t":" * 输入：【清单】项目包名为 litenvi-node，依赖为空；【命令】loop prompt、refine next。"},{"k":"add","t":" * 预期：两条命令均成功，分别指向开发与分析的 v2 技能，以及 Node 技术栈文件。"},{"k":"add","t":" * 单号：REQ-20261213-002。"},{"k":"add","t":" */"},{"k":"add","t":"test('SC-01 Node 库自身收到 v2 指引', async function testNodeSelfUsesV2(t) {"},{"k":"add","t":"  const agent = f_seedProject(t, 'package.json', JSON.stringify({"},{"k":"add","t":"    name: 'litenvi-node', version: '1.2.0', type: 'module',"},{"k":"add","t":"    exports: { './lite-fs.mjs': './scripts/lite-fs.mjs' },"},{"k":"add","t":"  }));"},{"k":"add","t":"  const dev = await agent.run(['loop', 'prompt', '--json']);"},{"k":"add","t":"  const refine = await agent.run(['refine', 'next', '--by', 'manifest-check', '--json']);"},{"k":"add","t":""},{"k":"add","t":"  // 预期 1：两阶段都完成正常的提示词生成。"},{"k":"add","t":"  assert.equal(dev.code, 0, \u0060生成开发提示词失败：${dev.err || dev.out}\u0060);"},{"k":"add","t":"  assert.equal(refine.code, 0, \u0060领取分析失败：${refine.err || refine.out}\u0060);"},{"k":"add","t":""},{"k":"add","t":"  // 预期 2：开发及分析提示词都给出 v2 和 Node 指引。"},{"k":"add","t":"  const devText = JSON.parse(dev.out).prompt;"},{"k":"add","t":"  const refineText = JSON.parse(refine.out).testingInstructions;"},{"k":"add","t":"  assert.match(devText, /atb-dev\\/v2\\.md/, '清单名为 litenvi-node 的库项目应使用 v2 开发指引');"},{"k":"add","t":"  assert.match(devText, /tech\\/node\\.md/, '开发提示词应指向 Node 技术栈文件');"},{"k":"add","t":"  assert.match(refineText, /atb-refine\\/v2\\.md/, '清单名为 litenvi-node 的库项目应使用 v2 分析指引');"},{"k":"add","t":"  assert.match(refineText, /tech\\/node\\.md/, '分析领取指引应指向 Node 技术栈文件');"},{"k":"add","t":"});"},{"k":"add","t":""},{"k":"add","t":"/**"},{"k":"add","t":" * 场景：Swift 库自身仍收到 v2 指引。"},{"k":"add","t":" * 输入：【清单】Swift 包名为 litenvi-swift，依赖为空；【命令】loop prompt。"},{"k":"add","t":" * 预期：命令成功，开发提示词指向 v2 及 Swift 技术栈文件。"},{"k":"add","t":" * 单号：REQ-20261213-002。"},{"k":"add","t":" */"},{"k":"add","t":"test('Swift 库自身仍收到 v2 指引', async function testSwiftSelfUsesV2(t) {"},{"k":"add","t":"  const agent = f_seedProject(t, 'Package.swift', f_swiftManifest('litenvi-swift'));"},{"k":"add","t":"  const dev = await agent.run(['loop', 'prompt', '--json']);"},{"k":"add","t":""},{"k":"add","t":"  // 预期 1：开发提示词正常生成。"},{"k":"add","t":"  assert.equal(dev.code, 0, \u0060生成 Swift 库开发提示词失败：${dev.err || dev.out}\u0060);"},{"k":"add","t":""},{"k":"add","t":"  // 预期 2：确切的自身名称足以触发 v2。"},{"k":"add","t":"  const prompt = JSON.parse(dev.out).prompt;"},{"k":"add","t":"  assert.match(prompt, /atb-dev\\/v2\\.md/, '包名为 litenvi-swift 的库项目应使用 v2 开发指引');"},{"k":"add","t":"  assert.match(prompt, /tech\\/swift\\.md/, 'Swift 库的开发提示词应指向 Swift 技术栈文件');"},{"k":"add","t":"});"},{"k":"add","t":""},{"k":"add","t":"/**"},{"k":"add","t":" * 场景：名称带相同前缀的 Swift 包仍用 v1。"},{"k":"add","t":" * 输入：【清单】Swift 包名为 litenvi-swift-tools，依赖为空；【命令】loop prompt。"},{"k":"add","t":" * 预期：命令成功，开发提示词指向 v1。"},{"k":"add","t":" * 单号：REQ-20261213-002。"},{"k":"add","t":" */"},{"k":"add","t":"test('SC-02 名称带相同前缀的 Swift 包仍用 v1', async function testSimilarNamesStayV1(t) {"},{"k":"add","t":"  const agent = f_seedProject(t, 'Package.swift', f_swiftManifest('litenvi-swift-tools'));"},{"k":"add","t":"  const dev = await agent.run(['loop', 'prompt', '--json']);"},{"k":"add","t":""},{"k":"add","t":"  // 预期 1：开发提示词正常生成。"},{"k":"add","t":"  assert.equal(dev.code, 0, \u0060生成相似包名项目的开发提示词失败：${dev.err || dev.out}\u0060);"},{"k":"add","t":""},{"k":"add","t":"  // 预期 2：相似名称不会触发 v2。"},{"k":"add","t":"  assert.match(JSON.parse(dev.out).prompt, /atb-dev\\/v1\\.md/, '名称为 litenvi-swift-tools 且未声明依赖时应使用 v1 开发指引');"},{"k":"add","t":"});"}]}]}}],"api":[],"docs":[{"path":"agent-team-board/data/requirements/REQ-20261213-002/README.md","status":"M"},{"path":"agent-team-board/data/requirements/REQ-20261213-002/design.md","status":"M"}],"entryFields":[],"testCases":{"total":2,"invalidRefs":[]}}
```
