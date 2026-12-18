## 概览

- 关联提交：3 条（其中纯报告留痕 0 条不计入本报告）
- 开发变更文件：4 个
- 变更行数：新增 3 行 · 修改 4 行 · 删除 0 行

## 配置变更

- 本轮无

## 测试用例变更

- 用例总数：1（test-cases.md 登记引用解析到的现存用例）
- 20b41d1 test: 版本发布检查需求应明确只保留一份许可证正文 BUG-20261219-002
  - `scripts/tests/ui/build/release-stability-req-20261215-004.test.mjs`（修改文件）：行 +32 −3
    - +  * 预期：说明包含第几次、依据的已合入条目、把版本号写入项目版本字段的要求、文档清单与翻译要求。
    - + 
    - + /**
    - +  * 场景：发布检查需求给出单一许可证正文的处理指引。
    - +  * 输入：已有 LICENSE 的项目创建新版本计划。
    - +  * 预期：说明分别覆盖沿用、去重、冲突确认及完全缺失。
    - +  * 单号：BUG-20261219-002。
    - +  */
    - + test('SC-01 发布检查需求区分许可文件场景', async function testPublishCheckLicenseInstructions(t) {
    - +   // 输入：项目已有许可，创建版本计划并读取生产生成的需求。
    - +   const merged = f_mergedItem();
    - +   const f = await i_openBoard(t, i_boardData({
    - +     items: [merged],
    - +     setup: async (env) => {
    - +       env.fs.writeTextFile(`${i_PROJECT_ROOT}/LICENSE`, 'MIT License\nCopyright (c) Demo\n');
    - +       await f_mergedItemSetup(merged)(env);
    - +     },
    - +   }));
    - +   const created = await f_createVersion(f, f_VERSION);
    - +   // 预期 1：生产入口成功生成一条发布检查需求。
    - +   assert.equal(created.status, 200, '应成功创建版本计划');
    - +   const reqs = await f_checkReqs(f);
    - +   assert.equal(reqs.length, 1, '应生成一条发布检查需求');
    - +   const readme = await f_itemDoc(f, reqs[0].id, 'README.md');
    - + 
    - +   // 预期 2：覆盖已有、重复、冲突及缺失许可，避免按扩展名错误补建。
    - +   assert.match(readme, /只保留[^。\n]*一份[^。\n]*许可证/, '发布检查应要求只保留一份许可证');
    - +   assert.match(readme, /沿用[^。\n]*(现有|原)[^。\n]*(许可|版权)/, '已有许可应沿用原许可或版权');
    - +   assert.match(readme, /(重复|副本)[^。\n]*(删除|移除|清理)/, '说明应覆盖重复副本清理');
    - +   assert.match(readme, /(差异|不同|冲突)[^。\n]*人工确认/, '条款冲突应先人工确认');
    - +   assert.match(readme, /(完全没有|均不存在|完全缺失)[^。\n]*(声明|MIT)/, '完全缺失才按项目声明或默认许可准备');
    - + });
    - −  * 预期：说明包含第几次、依据的已合入条目、把版本号写入项目版本字段的要求、文档清单与翻译要求、LICENSE.md 按 MIT 准备。
    - −   // 预期 4：LICENSE.md 不存在时按 MIT 准备（SPEC-13）
    - −   assert.ok(readme.includes('MIT'), `说明应写明 LICENSE.md 缺省按 MIT 准备，实得：${readme.slice(0, 800)}`);

## 公开接口变更

- 本轮无

## 需求说明文档变更

- 46fa4a6 doc: 版本发布检查需求应明确只保留一份许可证正文 BUG-20261219-002
  - `agent-team-board/data/bugs/BUG-20261219-002/README.md`（修改文件）：行 +9 −5
    - + ### 验收条件
    - + 经版本计划创建入口生成首轮发布检查需求。检查 README 是否分别给出现有许可沿用、重复正文清理及完全缺失时的处理指引，并要求条款不同时由人工确认。项目已有 `LICENSE` 时不得因缺少 `LICENSE.md` 就建议另建许可证。
    - + ## 界面展示
    - + 
    - + 不涉及界面改动。变更对象是自动生成的条目正文。
    - + 
    - + ## 规格
    - + 
    - + - EXPECT-01 发布检查需求说明只保留一份许可证正文，分别说明保留已有许可、清理重复副本、条款冲突待确认和缺失时准备许可证的条件。
    - − ## 现象
    - − 
    - − ## 复现步骤
    - − 1.
    - − ## 期望行为
  - `agent-team-board/data/bugs/BUG-20261219-002/design.md`（修改文件）：行 +15 −12
    - + - 引入来源：REQ-20261215-004（已经 `atb list` 核验真实存在，状态 merged）。该需求实现「发布检查需求」自动生成（`scripts/lib/release-stability.mjs` 的 `f_checkRequirementText`），其文档清单把 LICENSE.md 列为「不存在的自动创建」，并写有「LICENSE.md 不存在时，默认按 MIT 协议准备」——项目已有 LICENSE（无扩展名）时，这两句会引导执行者另建一份 LICENSE.md，形成重复许可证正文（实际案例见 README 问题现象：litenvi-node 曾同时出现 LICENSE 与 LICENSE.md 两份正文进 npm 打包清单）。
    - + 自动生成的发布检查需求正文把「许可证」当成一份普通发布文档处理：只认 LICENSE.md 这一个文件名，且把「文件不存在」直接等同于「需要按 MIT 新建」。它没有区分三种实际场景——已有合法许可证（应沿用）、存在多份重复正文（应清理）、完全缺失（才新建），于是许可证有但扩展名不同（如只有 LICENSE）时被误判为缺失。
    - + 
    - + 修改 `scripts/lib/release-stability.mjs` 中 `f_checkRequirementText` 生成的发布检查需求正文（纯文案变更，不改判定与创建流程）：
    - + 1. 发布文档「不存在的自动创建」清单里移除 LICENSE.md（README/GUIDE/CHANGELOG/FEATURES/AGENTS/DESIGN 及其语言变体保持原口径）。
    - + 2. 用三条专门指引替换原「LICENSE.md 不存在时，默认按 MIT 协议准备」：
    - +    - 根目录只保留一份许可证正文：先检查 LICENSE、LICENSE.md 等现有候选；已有合法许可证沿用其原许可与版权信息，不因文件扩展名再生成一份。
    - +    - 存在多份重复正文时，保留有效主文件、删除多余副本，同步更新发布文档清单与引用；候选文件许可条款有实质差异时先由人工确认有效许可再清理。
    - +    - 完全没有许可证文件时才准备一份：沿用项目清单已声明的许可协议；项目未声明时默认按 MIT 协议准备（保留原有缺省兜底，只收窄触发条件）。
    - + 
    - + 无界面改动，无 i18n 文案改动（生成正文只有中文原文）。不涉及开源库引入，未使用开源库，不创建 licenses.md。
    - + 
    - + 
    - + - 只影响新自动生成的发布检查需求正文；历史已生成的需求与既有用例 SC-01～SC-08（REQ-20261215-004）原断言不受影响（实测该测试文件 9 条全过）。
    - + - 「条款有实质差异时先人工确认」落在需求正文里，由执行发布检查的 AI 开发/人工按说明执行，本单不新增强制拦截逻辑，与现有发布检查需求的定位（例行检查说明）一致。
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
## 产品文档变更

- 本轮无

## 本次合回的文件

- `scripts/lib/release-stability.mjs`
- `scripts/tests/ui/build/release-stability-req-20261215-004.test.mjs`
- `agent-team-board/data/bugs/BUG-20261219-002/README.md`
- `agent-team-board/data/bugs/BUG-20261219-002/design.md`

## 界面数据

```dev-changes-json
{"itemId":"BUG-20261219-002","commits":3,"excluded":0,"unreadable":[],"lineStats":{"added":3,"modified":4,"deleted":0},"timeline":[{"short":"46fa4a6","subject":"doc: 版本发布检查需求应明确只保留一份许可证正文 BUG-20261219-002","config":[],"tests":[],"api":[],"docs":[{"path":"agent-team-board/data/bugs/BUG-20261219-002/README.md","status":"M","lines":{"added":["### 验收条件","经版本计划创建入口生成首轮发布检查需求。检查 README 是否分别给出现有许可沿用、重复正文清理及完全缺失时的处理指引，并要求条款不同时由人工确认。项目已有 \u0060LICENSE\u0060 时不得因缺少 \u0060LICENSE.md\u0060 就建议另建许可证。","## 界面展示","","不涉及界面改动。变更对象是自动生成的条目正文。","","## 规格","","- EXPECT-01 发布检查需求说明只保留一份许可证正文，分别说明保留已有许可、清理重复副本、条款冲突待确认和缺失时准备许可证的条件。"],"removed":["## 现象","","## 复现步骤","1.","## 期望行为"],"addedOmitted":0,"removedOmitted":0,"hunks":[{"start":4,"rows":[{"k":"ctx","t":"- 归属：独立 Bug（引入来源见 design.md）"},{"k":"ctx","t":"- 创建：2026-12-18T16:41:00.039Z"},{"k":"ctx","t":""},{"k":"del","t":"## 现象"},{"k":"del","t":""},{"k":"ctx","t":"## 问题现象"},{"k":"ctx","t":""},{"k":"ctx","t":"自动生成的版本发布检查需求将 LICENSE.md 写成必查文件，并要求不存在时默认准备 MIT。项目已有 LICENSE 时，这种表述会引导执行者另建 LICENSE.md。实际案例：litenvi-node 已有完整 MIT 正文 LICENSE，后来又出现保留版权占位符的 LICENSE.md，两份曾同时进入 npm 打包清单。"}]},{"start":22,"rows":[{"k":"ctx","t":"- 若存在多份重复正文，保留有效主文件，删除多余文件，并同步发布清单与引用。现有文件许可条款有实质差异时先人工确认有效许可。"},{"k":"ctx","t":"- 完全没有许可证时才准备一份，沿用项目已声明的许可；项目未声明时按现行默认流程处理。用已有 LICENSE、重复副本、完全缺失三种场景核对自动生成的需求文案。"},{"k":"ctx","t":""},{"k":"del","t":"## 复现步骤"},{"k":"add","t":"### 验收条件"},{"k":"ctx","t":""},{"k":"del","t":"1."},{"k":"add","t":"经版本计划创建入口生成首轮发布检查需求。检查 README 是否分别给出现有许可沿用、重复正文清理及完全缺失时的处理指引，并要求条款不同时由人工确认。项目已有 \u0060LICENSE\u0060 时不得因缺少 \u0060LICENSE.md\u0060 就建议另建许可证。"},{"k":"ctx","t":""},{"k":"del","t":"## 期望行为"},{"k":"add","t":"## 界面展示"},{"k":"add","t":""},{"k":"add","t":"不涉及界面改动。变更对象是自动生成的条目正文。"},{"k":"add","t":""},{"k":"add","t":"## 规格"},{"k":"add","t":""},{"k":"add","t":"- EXPECT-01 发布检查需求说明只保留一份许可证正文，分别说明保留已有许可、清理重复副本、条款冲突待确认和缺失时准备许可证的条件。"}]}]}},{"path":"agent-team-board/data/bugs/BUG-20261219-002/design.md","status":"M","lines":{"added":["- 引入来源：REQ-20261215-004（已经 \u0060atb list\u0060 核验真实存在，状态 merged）。该需求实现「发布检查需求」自动生成（\u0060scripts/lib/release-stability.mjs\u0060 的 \u0060f_checkRequirementText\u0060），其文档清单把 LICENSE.md 列为「不存在的自动创建」，并写有「LICENSE.md 不存在时，默认按 MIT 协议准备」——项目已有 LICENSE（无扩展名）时，这两句会引导执行者另建一份 LICENSE.md，形成重复许可证正文（实际案例见 README 问题现象：litenvi-node 曾同时出现 LICENSE 与 LICENSE.md 两份正文进 npm 打包清单）。","自动生成的发布检查需求正文把「许可证」当成一份普通发布文档处理：只认 LICENSE.md 这一个文件名，且把「文件不存在」直接等同于「需要按 MIT 新建」。它没有区分三种实际场景——已有合法许可证（应沿用）、存在多份重复正文（应清理）、完全缺失（才新建），于是许可证有但扩展名不同（如只有 LICENSE）时被误判为缺失。","","修改 \u0060scripts/lib/release-stability.mjs\u0060 中 \u0060f_checkRequirementText\u0060 生成的发布检查需求正文（纯文案变更，不改判定与创建流程）：","1. 发布文档「不存在的自动创建」清单里移除 LICENSE.md（README/GUIDE/CHANGELOG/FEATURES/AGENTS/DESIGN 及其语言变体保持原口径）。","2. 用三条专门指引替换原「LICENSE.md 不存在时，默认按 MIT 协议准备」：","   - 根目录只保留一份许可证正文：先检查 LICENSE、LICENSE.md 等现有候选；已有合法许可证沿用其原许可与版权信息，不因文件扩展名再生成一份。","   - 存在多份重复正文时，保留有效主文件、删除多余副本，同步更新发布文档清单与引用；候选文件许可条款有实质差异时先由人工确认有效许可再清理。","   - 完全没有许可证文件时才准备一份：沿用项目清单已声明的许可协议；项目未声明时默认按 MIT 协议准备（保留原有缺省兜底，只收窄触发条件）。","","无界面改动，无 i18n 文案改动（生成正文只有中文原文）。不涉及开源库引入，未使用开源库，不创建 licenses.md。","","","- 只影响新自动生成的发布检查需求正文；历史已生成的需求与既有用例 SC-01～SC-08（REQ-20261215-004）原断言不受影响（实测该测试文件 9 条全过）。","- 「条款有实质差异时先人工确认」落在需求正文里，由执行发布检查的 AI 开发/人工按说明执行，本单不新增强制拦截逻辑，与现有发布检查需求的定位（例行检查说明）一致。"],"removed":["本 Bug 由哪个需求 / Bug 引入？登记时可暂空或写「未定位」，修复阶段必须归因（三选一，禁止编造）：","- 引入来源：REQ-… / BUG-…（编号需经 \u0060atb list\u0060 核验真实存在）","- 引入来源：未定位（排查过程：…）","- （登记时暂空：尚未排查）","","**开源选型（REQ-20260909-015）**：动手自研前先评估是否有成熟、维护中的开源库，优先复用——以依赖方式引入","（Node/Web 项目走 npm，Apple 平台走 SPM / CocoaPods），禁止复制开源库源码进项目仓库；仅当库无包分发渠道","且确需使用时才允许 vendor（内嵌源码），须在 licenses.md 标注复制范围与原因。License 只用开源友好白名单：","MIT / Apache-2.0 / BSD-2-Clause / BSD-3-Clause / ISC / 0BSD / Unlicense；GPL / LGPL / AGPL / SSPL 等","强传染许可及 License 不明的库禁止引入。自研须写明理由（三选一）：引用了哪些库 / 无合适库的原因 /","引入成本高于自研的原因。引入开源库须在条目目录维护 licenses.md（库名 / 版本 / 引入方式 / License / 仓库地址），","未使用开源库的条目不创建该文件。"],"addedOmitted":0,"removedOmitted":0,"hunks":[{"start":4,"rows":[{"k":"ctx","t":""},{"k":"ctx","t":"## 引入来源（源单）"},{"k":"ctx","t":""},{"k":"del","t":"本 Bug 由哪个需求 / Bug 引入？登记时可暂空或写「未定位」，修复阶段必须归因（三选一，禁止编造）："},{"k":"add","t":"- 引入来源：REQ-20261215-004（已经 \u0060atb list\u0060 核验真实存在，状态 merged）。该需求实现「发布检查需求」自动生成（\u0060scripts/lib/release-stability.mjs\u0060 的 \u0060f_checkRequirementText\u0060），其文档清单把 LICENSE.md 列为「不存在的自动创建」，并写有「LICENSE.md 不存在时，默认按 MIT 协议准备」——项目已有 LICENSE（无扩展名）时，这两句会引导执行者另建一份 LICENSE.md，形成重复许可证正文（实际案例见 README 问题现象：litenvi-node 曾同时出现 LICENSE 与 LICENSE.md 两份正文进 npm 打包清单）。"},{"k":"ctx","t":""},{"k":"del","t":"- 引入来源：REQ-… / BUG-…（编号需经 \u0060atb list\u0060 核验真实存在）"},{"k":"del","t":"- 引入来源：未定位（排查过程：…）"},{"k":"del","t":"- （登记时暂空：尚未排查）"},{"k":"del","t":""},{"k":"ctx","t":"## 根因分析"},{"k":"ctx","t":""},{"k":"add","t":"自动生成的发布检查需求正文把「许可证」当成一份普通发布文档处理：只认 LICENSE.md 这一个文件名，且把「文件不存在」直接等同于「需要按 MIT 新建」。它没有区分三种实际场景——已有合法许可证（应沿用）、存在多份重复正文（应清理）、完全缺失（才新建），于是许可证有但扩展名不同（如只有 LICENSE）时被误判为缺失。"},{"k":"add","t":""},{"k":"ctx","t":"## 方案"},{"k":"ctx","t":""},{"k":"del","t":"**开源选型（REQ-20260909-015）**：动手自研前先评估是否有成熟、维护中的开源库，优先复用——以依赖方式引入"},{"k":"del","t":"（Node/Web 项目走 npm，Apple 平台走 SPM / CocoaPods），禁止复制开源库源码进项目仓库；仅当库无包分发渠道"},{"k":"del","t":"且确需使用时才允许 vendor（内嵌源码），须在 licenses.md 标注复制范围与原因。License 只用开源友好白名单："},{"k":"del","t":"MIT / Apache-2.0 / BSD-2-Clause / BSD-3-Clause / ISC / 0BSD / Unlicense；GPL / LGPL / AGPL / SSPL 等"},{"k":"del","t":"强传染许可及 License 不明的库禁止引入。自研须写明理由（三选一）：引用了哪些库 / 无合适库的原因 /"},{"k":"del","t":"引入成本高于自研的原因。引入开源库须在条目目录维护 licenses.md（库名 / 版本 / 引入方式 / License / 仓库地址），"},{"k":"del","t":"未使用开源库的条目不创建该文件。"},{"k":"add","t":"修改 \u0060scripts/lib/release-stability.mjs\u0060 中 \u0060f_checkRequirementText\u0060 生成的发布检查需求正文（纯文案变更，不改判定与创建流程）："},{"k":"ctx","t":""},{"k":"add","t":"1. 发布文档「不存在的自动创建」清单里移除 LICENSE.md（README/GUIDE/CHANGELOG/FEATURES/AGENTS/DESIGN 及其语言变体保持原口径）。"},{"k":"add","t":"2. 用三条专门指引替换原「LICENSE.md 不存在时，默认按 MIT 协议准备」："},{"k":"add","t":"   - 根目录只保留一份许可证正文：先检查 LICENSE、LICENSE.md 等现有候选；已有合法许可证沿用其原许可与版权信息，不因文件扩展名再生成一份。"},{"k":"add","t":"   - 存在多份重复正文时，保留有效主文件、删除多余副本，同步更新发布文档清单与引用；候选文件许可条款有实质差异时先由人工确认有效许可再清理。"},{"k":"add","t":"   - 完全没有许可证文件时才准备一份：沿用项目清单已声明的许可协议；项目未声明时默认按 MIT 协议准备（保留原有缺省兜底，只收窄触发条件）。"},{"k":"add","t":""},{"k":"add","t":"无界面改动，无 i18n 文案改动（生成正文只有中文原文）。不涉及开源库引入，未使用开源库，不创建 licenses.md。"},{"k":"add","t":""},{"k":"ctx","t":"## 风险与边界"},{"k":"add","t":""},{"k":"add","t":"- 只影响新自动生成的发布检查需求正文；历史已生成的需求与既有用例 SC-01～SC-08（REQ-20261215-004）原断言不受影响（实测该测试文件 9 条全过）。"},{"k":"add","t":"- 「条款有实质差异时先人工确认」落在需求正文里，由执行发布检查的 AI 开发/人工按说明执行，本单不新增强制拦截逻辑，与现有发布检查需求的定位（例行检查说明）一致。"}]}]}}],"productDocs":[],"entryFields":[]},{"short":"20b41d1","subject":"test: 版本发布检查需求应明确只保留一份许可证正文 BUG-20261219-002","config":[],"tests":[{"path":"scripts/tests/ui/build/release-stability-req-20261215-004.test.mjs","status":"M","added":["SC-01 发布检查需求区分许可文件场景"],"removed":[],"modified":["SC-07 第一次发布检查需求说明留痕"],"unchanged":["SC-01 有进行中条目时版本未稳定","SC-02 待接受已合入已完成不影响稳定","SC-03 稳定性随状态变化重判定并落盘","SC-04 创建即稳定同样触发第 1 次","SC-05 不稳定变稳定触发第 1 次","SC-06 再次触发时序号递增","SC-08 第二次发布检查只针对新建 Bug"],"harness":true,"unknown":false,"lines":{"added":[" * 预期：说明包含第几次、依据的已合入条目、把版本号写入项目版本字段的要求、文档清单与翻译要求。","","/**"," * 场景：发布检查需求给出单一许可证正文的处理指引。"," * 输入：已有 LICENSE 的项目创建新版本计划。"," * 预期：说明分别覆盖沿用、去重、冲突确认及完全缺失。"," * 单号：BUG-20261219-002。"," */","test('SC-01 发布检查需求区分许可文件场景', async function testPublishCheckLicenseInstructions(t) {","  // 输入：项目已有许可，创建版本计划并读取生产生成的需求。","  const merged = f_mergedItem();","  const f = await i_openBoard(t, i_boardData({","    items: [merged],","    setup: async (env) => {","      env.fs.writeTextFile(\u0060${i_PROJECT_ROOT}/LICENSE\u0060, 'MIT License\\nCopyright (c) Demo\\n');","      await f_mergedItemSetup(merged)(env);","    },","  }));","  const created = await f_createVersion(f, f_VERSION);","  // 预期 1：生产入口成功生成一条发布检查需求。","  assert.equal(created.status, 200, '应成功创建版本计划');","  const reqs = await f_checkReqs(f);","  assert.equal(reqs.length, 1, '应生成一条发布检查需求');","  const readme = await f_itemDoc(f, reqs[0].id, 'README.md');","","  // 预期 2：覆盖已有、重复、冲突及缺失许可，避免按扩展名错误补建。","  assert.match(readme, /只保留[^。\\n]*一份[^。\\n]*许可证/, '发布检查应要求只保留一份许可证');","  assert.match(readme, /沿用[^。\\n]*(现有|原)[^。\\n]*(许可|版权)/, '已有许可应沿用原许可或版权');","  assert.match(readme, /(重复|副本)[^。\\n]*(删除|移除|清理)/, '说明应覆盖重复副本清理');","  assert.match(readme, /(差异|不同|冲突)[^。\\n]*人工确认/, '条款冲突应先人工确认');","  assert.match(readme, /(完全没有|均不存在|完全缺失)[^。\\n]*(声明|MIT)/, '完全缺失才按项目声明或默认许可准备');","});"],"removed":[" * 预期：说明包含第几次、依据的已合入条目、把版本号写入项目版本字段的要求、文档清单与翻译要求、LICENSE.md 按 MIT 准备。","  // 预期 4：LICENSE.md 不存在时按 MIT 准备（SPEC-13）","  assert.ok(readme.includes('MIT'), \u0060说明应写明 LICENSE.md 缺省按 MIT 准备，实得：${readme.slice(0, 800)}\u0060);"],"addedOmitted":0,"removedOmitted":0,"hunks":[{"start":190,"rows":[{"k":"ctx","t":""},{"k":"ctx","t":"/** 场景：第一次发布检查需求的说明留痕（SPEC-13 / SPEC-15 / SPEC-16）。"},{"k":"ctx","t":" * 输入：【数据】一条已合入条目与一条待接受条目（创建即稳定）；【操作】创建版本计划，读第 1 次需求 README。"},{"k":"del","t":" * 预期：说明包含第几次、依据的已合入条目、把版本号写入项目版本字段的要求、文档清单与翻译要求、LICENSE.md 按 MIT 准备。"},{"k":"add","t":" * 预期：说明包含第几次、依据的已合入条目、把版本号写入项目版本字段的要求、文档清单与翻译要求。"},{"k":"ctx","t":" * 单号：REQ-20261215-004"},{"k":"ctx","t":" */"},{"k":"ctx","t":"test('SC-07 第一次发布检查需求说明留痕', async function testFirstCheckRequirementContent(t) {"}]},{"start":212,"rows":[{"k":"ctx","t":"  // 预期 3：文档清单与翻译要求（SPEC-13 / SPEC-15）"},{"k":"ctx","t":"  assert.ok(readme.includes('CHANGELOG'), \u0060说明应列出发布文档清单（含 CHANGELOG），实得：${readme.slice(0, 800)}\u0060);"},{"k":"ctx","t":"  assert.ok(readme.includes('翻译'), \u0060说明应写明翻译沿用文档与翻译流程，实得：${readme.slice(0, 800)}\u0060);"},{"k":"del","t":"  // 预期 4：LICENSE.md 不存在时按 MIT 准备（SPEC-13）"},{"k":"del","t":"  assert.ok(readme.includes('MIT'), \u0060说明应写明 LICENSE.md 缺省按 MIT 准备，实得：${readme.slice(0, 800)}\u0060);"},{"k":"ctx","t":"});"},{"k":"ctx","t":""},{"k":"ctx","t":"/** 场景：第二次发布检查需求只针对之后新建的 Bug（SPEC-14 / SPEC-16）。"}]},{"start":241,"rows":[{"k":"ctx","t":"  assert.match(readme, /第\\s*2\\s*次/, \u0060第 2 次说明应写明本次是第几次，实得：${readme.slice(0, 400)}\u0060);"},{"k":"ctx","t":"  assert.ok(readme.includes(newBug.json.id), \u0060第 2 次应写明依据的新建 Bug ${newBug.json.id}，实得：${readme.slice(0, 600)}\u0060);"},{"k":"ctx","t":"});"},{"k":"add","t":""},{"k":"add","t":"/**"},{"k":"add","t":" * 场景：发布检查需求给出单一许可证正文的处理指引。"},{"k":"add","t":" * 输入：已有 LICENSE 的项目创建新版本计划。"},{"k":"add","t":" * 预期：说明分别覆盖沿用、去重、冲突确认及完全缺失。"},{"k":"add","t":" * 单号：BUG-20261219-002。"},{"k":"add","t":" */"},{"k":"add","t":"test('SC-01 发布检查需求区分许可文件场景', async function testPublishCheckLicenseInstructions(t) {"},{"k":"add","t":"  // 输入：项目已有许可，创建版本计划并读取生产生成的需求。"},{"k":"add","t":"  const merged = f_mergedItem();"},{"k":"add","t":"  const f = await i_openBoard(t, i_boardData({"},{"k":"add","t":"    items: [merged],"},{"k":"add","t":"    setup: async (env) => {"},{"k":"add","t":"      env.fs.writeTextFile(\u0060${i_PROJECT_ROOT}/LICENSE\u0060, 'MIT License\\nCopyright (c) Demo\\n');"},{"k":"add","t":"      await f_mergedItemSetup(merged)(env);"},{"k":"add","t":"    },"},{"k":"add","t":"  }));"},{"k":"add","t":"  const created = await f_createVersion(f, f_VERSION);"},{"k":"add","t":"  // 预期 1：生产入口成功生成一条发布检查需求。"},{"k":"add","t":"  assert.equal(created.status, 200, '应成功创建版本计划');"},{"k":"add","t":"  const reqs = await f_checkReqs(f);"},{"k":"add","t":"  assert.equal(reqs.length, 1, '应生成一条发布检查需求');"},{"k":"add","t":"  const readme = await f_itemDoc(f, reqs[0].id, 'README.md');"},{"k":"add","t":""},{"k":"add","t":"  // 预期 2：覆盖已有、重复、冲突及缺失许可，避免按扩展名错误补建。"},{"k":"add","t":"  assert.match(readme, /只保留[^。\\n]*一份[^。\\n]*许可证/, '发布检查应要求只保留一份许可证');"},{"k":"add","t":"  assert.match(readme, /沿用[^。\\n]*(现有|原)[^。\\n]*(许可|版权)/, '已有许可应沿用原许可或版权');"},{"k":"add","t":"  assert.match(readme, /(重复|副本)[^。\\n]*(删除|移除|清理)/, '说明应覆盖重复副本清理');"},{"k":"add","t":"  assert.match(readme, /(差异|不同|冲突)[^。\\n]*人工确认/, '条款冲突应先人工确认');"},{"k":"add","t":"  assert.match(readme, /(完全没有|均不存在|完全缺失)[^。\\n]*(声明|MIT)/, '完全缺失才按项目声明或默认许可准备');"},{"k":"add","t":"});"}]}]}}],"api":[],"docs":[],"productDocs":[],"entryFields":[]},{"short":"1f95256","subject":"fix: 版本发布检查需求应明确只保留一份许可证正文 BUG-20261219-002","config":[],"tests":[],"api":[],"docs":[],"productDocs":[],"entryFields":[]}],"config":[],"deps":{"files":[],"added":[],"changed":[],"removed":[]},"tests":[{"path":"scripts/tests/ui/build/release-stability-req-20261215-004.test.mjs","status":"M","added":["SC-01 发布检查需求区分许可文件场景"],"removed":[],"lines":{"added":[" * 预期：说明包含第几次、依据的已合入条目、把版本号写入项目版本字段的要求、文档清单与翻译要求。","","/**"," * 场景：发布检查需求给出单一许可证正文的处理指引。"," * 输入：已有 LICENSE 的项目创建新版本计划。"," * 预期：说明分别覆盖沿用、去重、冲突确认及完全缺失。"," * 单号：BUG-20261219-002。"," */","test('SC-01 发布检查需求区分许可文件场景', async function testPublishCheckLicenseInstructions(t) {","  // 输入：项目已有许可，创建版本计划并读取生产生成的需求。","  const merged = f_mergedItem();","  const f = await i_openBoard(t, i_boardData({","    items: [merged],","    setup: async (env) => {","      env.fs.writeTextFile(\u0060${i_PROJECT_ROOT}/LICENSE\u0060, 'MIT License\\nCopyright (c) Demo\\n');","      await f_mergedItemSetup(merged)(env);","    },","  }));","  const created = await f_createVersion(f, f_VERSION);","  // 预期 1：生产入口成功生成一条发布检查需求。","  assert.equal(created.status, 200, '应成功创建版本计划');","  const reqs = await f_checkReqs(f);","  assert.equal(reqs.length, 1, '应生成一条发布检查需求');","  const readme = await f_itemDoc(f, reqs[0].id, 'README.md');","","  // 预期 2：覆盖已有、重复、冲突及缺失许可，避免按扩展名错误补建。","  assert.match(readme, /只保留[^。\\n]*一份[^。\\n]*许可证/, '发布检查应要求只保留一份许可证');","  assert.match(readme, /沿用[^。\\n]*(现有|原)[^。\\n]*(许可|版权)/, '已有许可应沿用原许可或版权');","  assert.match(readme, /(重复|副本)[^。\\n]*(删除|移除|清理)/, '说明应覆盖重复副本清理');","  assert.match(readme, /(差异|不同|冲突)[^。\\n]*人工确认/, '条款冲突应先人工确认');","  assert.match(readme, /(完全没有|均不存在|完全缺失)[^。\\n]*(声明|MIT)/, '完全缺失才按项目声明或默认许可准备');","});"],"removed":[" * 预期：说明包含第几次、依据的已合入条目、把版本号写入项目版本字段的要求、文档清单与翻译要求、LICENSE.md 按 MIT 准备。","  // 预期 4：LICENSE.md 不存在时按 MIT 准备（SPEC-13）","  assert.ok(readme.includes('MIT'), \u0060说明应写明 LICENSE.md 缺省按 MIT 准备，实得：${readme.slice(0, 800)}\u0060);"],"addedOmitted":0,"removedOmitted":0,"hunks":[{"start":190,"rows":[{"k":"ctx","t":""},{"k":"ctx","t":"/** 场景：第一次发布检查需求的说明留痕（SPEC-13 / SPEC-15 / SPEC-16）。"},{"k":"ctx","t":" * 输入：【数据】一条已合入条目与一条待接受条目（创建即稳定）；【操作】创建版本计划，读第 1 次需求 README。"},{"k":"del","t":" * 预期：说明包含第几次、依据的已合入条目、把版本号写入项目版本字段的要求、文档清单与翻译要求、LICENSE.md 按 MIT 准备。"},{"k":"add","t":" * 预期：说明包含第几次、依据的已合入条目、把版本号写入项目版本字段的要求、文档清单与翻译要求。"},{"k":"ctx","t":" * 单号：REQ-20261215-004"},{"k":"ctx","t":" */"},{"k":"ctx","t":"test('SC-07 第一次发布检查需求说明留痕', async function testFirstCheckRequirementContent(t) {"}]},{"start":212,"rows":[{"k":"ctx","t":"  // 预期 3：文档清单与翻译要求（SPEC-13 / SPEC-15）"},{"k":"ctx","t":"  assert.ok(readme.includes('CHANGELOG'), \u0060说明应列出发布文档清单（含 CHANGELOG），实得：${readme.slice(0, 800)}\u0060);"},{"k":"ctx","t":"  assert.ok(readme.includes('翻译'), \u0060说明应写明翻译沿用文档与翻译流程，实得：${readme.slice(0, 800)}\u0060);"},{"k":"del","t":"  // 预期 4：LICENSE.md 不存在时按 MIT 准备（SPEC-13）"},{"k":"del","t":"  assert.ok(readme.includes('MIT'), \u0060说明应写明 LICENSE.md 缺省按 MIT 准备，实得：${readme.slice(0, 800)}\u0060);"},{"k":"ctx","t":"});"},{"k":"ctx","t":""},{"k":"ctx","t":"/** 场景：第二次发布检查需求只针对之后新建的 Bug（SPEC-14 / SPEC-16）。"}]},{"start":241,"rows":[{"k":"ctx","t":"  assert.match(readme, /第\\s*2\\s*次/, \u0060第 2 次说明应写明本次是第几次，实得：${readme.slice(0, 400)}\u0060);"},{"k":"ctx","t":"  assert.ok(readme.includes(newBug.json.id), \u0060第 2 次应写明依据的新建 Bug ${newBug.json.id}，实得：${readme.slice(0, 600)}\u0060);"},{"k":"ctx","t":"});"},{"k":"add","t":""},{"k":"add","t":"/**"},{"k":"add","t":" * 场景：发布检查需求给出单一许可证正文的处理指引。"},{"k":"add","t":" * 输入：已有 LICENSE 的项目创建新版本计划。"},{"k":"add","t":" * 预期：说明分别覆盖沿用、去重、冲突确认及完全缺失。"},{"k":"add","t":" * 单号：BUG-20261219-002。"},{"k":"add","t":" */"},{"k":"add","t":"test('SC-01 发布检查需求区分许可文件场景', async function testPublishCheckLicenseInstructions(t) {"},{"k":"add","t":"  // 输入：项目已有许可，创建版本计划并读取生产生成的需求。"},{"k":"add","t":"  const merged = f_mergedItem();"},{"k":"add","t":"  const f = await i_openBoard(t, i_boardData({"},{"k":"add","t":"    items: [merged],"},{"k":"add","t":"    setup: async (env) => {"},{"k":"add","t":"      env.fs.writeTextFile(\u0060${i_PROJECT_ROOT}/LICENSE\u0060, 'MIT License\\nCopyright (c) Demo\\n');"},{"k":"add","t":"      await f_mergedItemSetup(merged)(env);"},{"k":"add","t":"    },"},{"k":"add","t":"  }));"},{"k":"add","t":"  const created = await f_createVersion(f, f_VERSION);"},{"k":"add","t":"  // 预期 1：生产入口成功生成一条发布检查需求。"},{"k":"add","t":"  assert.equal(created.status, 200, '应成功创建版本计划');"},{"k":"add","t":"  const reqs = await f_checkReqs(f);"},{"k":"add","t":"  assert.equal(reqs.length, 1, '应生成一条发布检查需求');"},{"k":"add","t":"  const readme = await f_itemDoc(f, reqs[0].id, 'README.md');"},{"k":"add","t":""},{"k":"add","t":"  // 预期 2：覆盖已有、重复、冲突及缺失许可，避免按扩展名错误补建。"},{"k":"add","t":"  assert.match(readme, /只保留[^。\\n]*一份[^。\\n]*许可证/, '发布检查应要求只保留一份许可证');"},{"k":"add","t":"  assert.match(readme, /沿用[^。\\n]*(现有|原)[^。\\n]*(许可|版权)/, '已有许可应沿用原许可或版权');"},{"k":"add","t":"  assert.match(readme, /(重复|副本)[^。\\n]*(删除|移除|清理)/, '说明应覆盖重复副本清理');"},{"k":"add","t":"  assert.match(readme, /(差异|不同|冲突)[^。\\n]*人工确认/, '条款冲突应先人工确认');"},{"k":"add","t":"  assert.match(readme, /(完全没有|均不存在|完全缺失)[^。\\n]*(声明|MIT)/, '完全缺失才按项目声明或默认许可准备');"},{"k":"add","t":"});"}]}]}}],"api":[],"docs":[{"path":"agent-team-board/data/bugs/BUG-20261219-002/README.md","status":"M"},{"path":"agent-team-board/data/bugs/BUG-20261219-002/design.md","status":"M"}],"productDocs":[],"entryFields":[],"testCases":{"total":1,"invalidRefs":[]}}
```
