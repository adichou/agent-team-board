# BUG-20261220-016 用例文档

## 用例统计

- 总用例数：3，全部为本单新登记的红灯用例（实现前运行应失败，红灯即有效断言红灯）；无既有用例沿用或修改，无占位用例。
- 按预期行为分布：
  | 预期行为 | 用例 | 文件 / 方法 |
  | --- | --- | --- |
  | EXPECT-01 App Store 说明文案与当前发布流程一致 | SC-01 | scripts/tests/ui/setting/release-target-copy-bug-20261220-016.test.mjs › testFoldAppStoreCopyMatchesCurrentFlow |
  | EXPECT-02 NPM 与「不涉及」文案不再引用五步 | SC-02 | 同文件 › testFoldNpmNoneCopyMatchesCurrentFlow |
  | EXPECT-03 中英文文案同步更新 | SC-03 | 同文件 › testReleaseTargetCopyEnglishTranslationUpdated |
  | EXPECT-04 行为与结构不变 | 豁免专用用例（护栏，理由见该节） | — |
- 关联用例命令（实现完成后跑绿）：
  - `npm run lint`
  - `node --test scripts/tests/ui/setting/release-target-copy-bug-20261220-016.test.mjs`
- 用例影响（先说明、后修订的留档）：本单不新增行为、不改动接口，只改设置页展示文案与 i18n 词条，**没有受影响的既有用例**。核查范围与依据：在 scripts/tests/ 全目录检索「六步」「五步」「ASC 上架状态」「上架区域」「各目标的具体影响」，测试代码零命中（生产代码命中仅在 scripts/web/app.js `f_releaseTargetSettingsHtml()` 目标区域）；既有上架目标用例（settings-release-target-npm-req-20261210-009、settings-release-target-bug-20261204-010、settings-target-project-isolation）断言交互与落盘，不断言这批文案，文案修订不触碰它们。无需反查接口调用方——不改任何接口与函数签名。
- 分区与入口记录（入口检查口径）：用例放 `scripts/tests/ui/setting/`（ui 分区）；入口 = package.json `bin` 声明的 `atb`（夹具 spawn `atb serve`）+ 浏览器导航首页后进入设置页；helper 链 = `i_openSettings`（scripts/tests/lib/setting_util.mjs）→ `i_openBoard`（scripts/tests/lib/lite-board.mjs，spawn + goto + 等首轮轮询），均为实际调用的装配 helper，业务断言全部在各用例体内。本单无时间行为，未冻结页面时钟。

## 场景登记

- SCEN-01 中文界面「上架目标」折叠区与选项描述文案通道——用户展开折叠区阅读说明（对应：EXPECT-01 SC-01）。
- SCEN-02 同区域的 NPM /「不涉及」文案通道——与主修复同一折叠区、同一类过期描述，本单一并修正（对应：EXPECT-02 SC-02）。
- SCEN-03 英文界面翻译通道——词典按中文原文全文匹配，键必须随新中文同步，否则英文界面兜底显示中文或旧译文（对应：EXPECT-03 SC-03）。
- SCEN-04 行为层回归通道——文案改动不得改变选择 / 保存 / 锁定 / 凭据提示等任何行为（处置：UC-01，见未覆盖范围）。

## 具体用例

### EXPECT-01 App Store 的说明文案与当前发布流程一致（主修复）

README 预期行为原文（完整规格文字）：「上架目标」面板中 App Store 目标的两处文案——折叠区「各目标的具体影响」的 App Store 行、App Store 选项的简短描述——更新为描述当前实际行为：1. 内容要点（必须传达，关键词供断言）：发布对所有上架目标统一执行十三步动作清单，选 App Store 不改变清单结构；App Store 目标的差异在第⑬步「发布到上架目标（App Store）」——按本地版本包口径完成，App Store 上传随对应 Apple 项目另行验证。2. 不得再出现已退役描述：「六步」「五步」「ASC 上架状态」检测项、「发布页上架区域」均不得出现（已随 REQ-20261215-004 删除）。3. 保留凭据提示语义：未检测到 ASC 凭据（~/.appstoreconnect/config.json）时需先完成配置（该提示由既有逻辑渲染，本次不改其行为）。验收：打开设置 → 上架目标 → 展开折叠区，App Store 行含「十三步」与「本地版本包」表述且不含「六步」「ASC 上架状态」「上架区域」；App Store 选项描述不含「上架检查」表述。

#### 正常流程

##### SC-01 折叠区 App Store 行描述十三步清单与本地版本包口径

- 对应预期行为：EXPECT-01。
- 前置数据：内存卷播种默认看板数据 + 未配置 npm 发布的 package.json（三选项可自由切换的常规形态）。
- 真实入口操作：浏览器打开看板 → 顶栏「设置」→ 左栏「上架目标」→ 等面板离开「正在读取上架目标…」加载骨架 → 点击展开「各目标的具体影响」折叠区 → 读取三行说明与 App Store 选项描述的实际渲染文本。
- 明确预期与独立观测：App Store 行含「十三步」「本地版本包」，不含「六步」「ASC 上架状态」「上架区域」；App Store 选项描述不含「上架检查」。观测位置为真实页面渲染文本（`page.evaluate` 读取折叠区 `<p>` 与选项 label 的 textContent），全部断言带中文诊断消息写在用例体内。
- 实际文件 / 方法：

```code-ref-js
{
  "path": "scripts/tests/ui/setting/release-target-copy-bug-20261220-016.test.mjs",
  "method": "testFoldAppStoreCopyMatchesCurrentFlow"
}
```

### EXPECT-02 NPM 与「不涉及」的文案不再引用已退役的五步流程

README 预期行为原文（完整规格文字）：同一折叠区的 NPM 行、「不涉及」行，以及「不涉及」选项的简短描述（本单内一并修正：与主修复同一区域、同一类过期描述，处置理由见 design.md）：1. NPM 行：不再含「五步」；仍须说明 npm 发布按 package.json 的 npm 发布配置启用（对应第⑬步上传 npm 仓库；未配置仓库时按本地版本包完成、不上传）。关键词：package.json、npm 发布配置。2. 「不涉及」行：不再含「五步」；说明第⑬步跳过发布（其余步骤照常执行）。关键词：跳过发布。3. 「不涉及」选项描述：不再含「五步」，仍表达「默认目标」语义。验收：折叠区与三个选项描述全文不含「五步」「六步」；NPM 行含「package.json」与「npm 发布配置」；「不涉及」行含「跳过发布」。

#### 正常流程

##### SC-02 NPM 与不涉及行不再引用退役五步流程

- 对应预期行为：EXPECT-02。
- 前置数据：同 SC-01（默认看板数据 + 未配置 npm 发布的 package.json）。
- 真实入口操作：同一面板路径展开折叠区；分别读取折叠区全文、NPM 行、「不涉及」行与「不涉及」选项描述。
- 明确预期与独立观测：折叠区全文不含「五步 / 六步」；NPM 行含「package.json」与「npm 发布配置」；「不涉及」行含「跳过发布」；「不涉及」选项描述不含「五步」。观测同 SC-01（真实渲染文本 + 用例内断言）。
- 实际文件 / 方法：

```code-ref-js
{
  "path": "scripts/tests/ui/setting/release-target-copy-bug-20261220-016.test.mjs",
  "method": "testFoldNpmNoneCopyMatchesCurrentFlow"
}
```

### EXPECT-03 中英文文案同步更新（含退役词条清理）

README 预期行为原文（完整规格文字）：1. 新中文文案在 scripts/web/i18n.js 有对应英文词条（词典以中文原文全文为键，键必须与新中文原文逐字一致）；英文界面打开同一区域显示英文译文。2. 英文译文不再含退役流程描述（six steps / five steps / ASC release status），并含「13-step」表述。3. 词典中已无对应界面原文的退役词条（旧六步 / 五步句的无前缀变体键）一并清理，保持词典与界面一致。验收：顶栏语言按钮切英文后，同区域显示英文且满足上述关键词；不出现中文原文兜底（全文匹配未命中才兜底显示中文）。

#### 正常流程

##### SC-03 英文界面词条与当前流程同步

- 对应预期行为：EXPECT-03。
- 前置数据：同 SC-01；先在中文界面展开折叠区。
- 真实入口操作：点击顶栏语言按钮切换英文（真实点击 `#btnLang`），等 `html lang` 属性变为 `en`（翻译层同步重译已渲染面板）后读取折叠区文本。
- 明确预期与独立观测：折叠区文本含「13-step」，不含「six steps / five steps」与中文「六步 / 五步」兜底。观测位置为切换语言后的真实渲染文本，断言写在用例体内。
- 实际文件 / 方法：

```code-ref-js
{
  "path": "scripts/tests/ui/setting/release-target-copy-bug-20261220-016.test.mjs",
  "method": "testReleaseTargetCopyEnglishTranslationUpdated"
}
```

### EXPECT-04 行为与结构不变（回归边界）

README 预期行为原文（完整规格文字）：本次只改展示文案与词条：上架目标三选项（App Store / NPM / 不涉及）、读取 / 保存 / NPM 锁定 / 凭据提示等既有交互，以及服务端接口与十三步发布流程行为均不变。

豁免专用用例：行为不变属护栏性质的回归保障，按用例登记合同护栏用例不登记、不写进条目用例——由既有用例（scripts/tests/ui/setting/settings-release-target-npm-req-20261210-009.test.mjs、settings-release-target-bug-20261204-010.test.mjs、settings-target-project-isolation.test.mjs）与本单 SC-01 ～ SC-03 用例的装配前置断言（面板渲染、三选项存在）共同覆盖；开发收口时随本单关联用例一并回归。

## 未覆盖范围

- UC-01（对应 SCEN-04 处置）：行为与结构不变的回归护栏不在本单登记红灯用例——本单没有新行为可供红灯，护栏由既有用例与 SC-01 ～ SC-03 的结构前置断言承担。（结论：不处理——非缺口：护栏用例按登记合同不登记，行为不变已由既有上架目标用例与 SC-01 ～ SC-03 的装配前置断言覆盖；落实：实现后按「关联用例命令」执行 `npm run lint` 与新用例文件，并随批跑一次既有上架目标用例确认零回归。）
- 空 / 取不到内容状态不适用：上架目标恒有取值（缺省「不涉及」），无空态；读取失败态（「上架目标读取失败…」+「重新读取」）为既有行为，本单不改、不新增断言（SCEN-04 边界）。
