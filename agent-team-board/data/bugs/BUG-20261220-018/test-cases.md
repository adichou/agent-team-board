# BUG-20261220-018 用例文档

## 用例统计

- 总用例数：1，为本单新登记的红灯用例（实现前运行应失败，红灯即有效断言红灯）；无既有用例沿用或修改，无占位用例。
- 按预期行为分布：

  | 预期行为 | 用例 | 文件 / 方法 |
  | --- | --- | --- |
  | EXPECT-01 已配置凭据时区域不含「未检测到 ASC 凭据」字样 | SC-01 | scripts/tests/ui/setting/release-target-asc-copy-bug-20261220-018.test.mjs › testConfiguredCredentialsRegionOmitsMissingPhrase |
  | EXPECT-02 改写保留既有语义、结构与中英文同步 | 豁免专用用例（护栏，理由见该节） | — |

- 关联用例命令（实现完成后跑绿）：
  - `npm run lint`
  - `node --test scripts/tests/ui/setting/release-target-asc-copy-bug-20261220-018.test.mjs`
  - 回归随批：`node --test scripts/tests/ui/setting/settings.test.mjs scripts/tests/ui/setting/release-target-copy-bug-20261220-016.test.mjs scripts/tests/ui/setting/settings-release-target-bug-20261204-010.test.mjs`
- 用例影响（先说明、后修订的留档）：本单不改接口、不改行为，只消除一处静态文案里的字样冲突，没有受影响需修订的既有用例——SC-SETTING-18 的断言按本单要求保持原文不动。核查范围与依据：在 scripts/tests/ 全目录检索「未检测到 ASC 凭据」命中三处：settings.test.mjs:411（SC-SETTING-17，缺凭据时应出现，行为不变、保留）、settings.test.mjs:477（SC-SETTING-18，已配置时不应出现，即本单被破坏的断言，保留）、settings-release-target-bug-20261204-010.test.mjs:51（SC-RT-01，缺凭据时应出现，保留）。release-target-copy-bug-20261220-016.test.mjs 的 SC-01～SC-03 断言「十三步 / 本地版本包 / 13-step / 不含六步五步」等关键词、不断言句末措辞，改写不触碰它们。无需反查接口调用方——不改任何接口与函数签名。
- 分区与入口记录（入口检查口径）：用例放 `scripts/tests/ui/setting/`（ui 分区）；入口 = package.json `bin` 声明的 `atb`（夹具 spawn `atb serve`）+ 浏览器导航首页后进入设置页；helper 链 = `i_openSettings`（scripts/tests/lib/setting_util.mjs）→ `i_openBoard`（scripts/tests/lib/lite-board.mjs，spawn + goto + 等首轮轮询），均为实际调用的装配 helper，业务断言全部在用例体内。本单无时间行为，未冻结页面时钟。

## 场景登记

- SCEN-01 中文界面「上架目标」区域静态说明通道——凭据已配置的用户展开折叠区阅读 App Store 行说明，句末泄漏凭据缺失字样（对应：EXPECT-01 SC-01）。
- SCEN-02 凭据缺失警告条通道与英文词条通道——⚠ 警告条只在缺凭据时出现（SC-SETTING-17 / SC-RT-01 既有覆盖）、英文词条键随新中文同步（BUG-20261220-016 SC-03 既有覆盖）；本单只约束改写不破坏它们（处置：UC-01，见未覆盖范围）。

## 具体用例

### EXPECT-01 ASC 凭据已配置时「上架目标」区域不出现「未检测到 ASC 凭据」字样（主修复）

README 预期行为原文（完整规格文字）：「各目标的具体影响」折叠区 App Store 行的句末说明改写为不包含「未检测到 ASC 凭据」字样的等义表述（如「ASC 凭据缺失时需先完成配置」，具体措辞可在语义不变内调整），凭据缺失提醒语义保持完整：缺凭据时仍由 ⚠ 警告条提示（既有条件渲染行为不变）。1. 凭据已配置（~/.appstoreconnect/config.json 存在）时，`.release-target` 区域（含展开后的折叠区全文）不含「未检测到 ASC 凭据」字样。2. 不修改既有用例断言：SC-SETTING-18 的否定断言保持原文；凭据缺失警告条文案（「⚠ 未检测到 ASC 凭据……」）不改、不删、条件渲染行为不变。3. App Store 行仍保留「十三步」「本地版本包」语义（BUG-20261220-016 的修复成果不被本单回退），不含「六步」「ASC 上架状态」「上架区域」等退役描述。验收：播种已配置凭据后打开设置 → 上架目标 → 展开折叠区，`.release-target` 全文不含「未检测到 ASC 凭据」；App Store 行含「十三步」「本地版本包」；既有用例 SC-SETTING-17、SC-SETTING-18、SC-RT-01 全部通过（缺凭据时 ⚠ 警告条照常出现）。

#### 正常流程

##### SC-01 已配置 ASC 凭据时上架目标区域不含凭据缺失字样

- 对应预期行为：EXPECT-01。
- 前置数据：内存卷播种默认看板数据 + 未配置 npm 发布的 package.json + ~/.appstoreconnect/config.json（`{}`，视为已配置凭据）。
- 真实入口操作：浏览器打开看板 → 顶栏「设置」→ 左栏「上架目标」→ 等面板离开「正在读取上架目标…」加载骨架 → 点击展开「各目标的具体影响」折叠区 → 读取区域与折叠区的实际渲染文本。
- 明确预期与独立观测：先断语义基线——App Store 行含「十三步」「本地版本包」（BUG-20261220-016 修复成果不被回退）；再断主预期——`.release-target` 全文不含「未检测到 ASC 凭据」（实现前红灯）。观测位置为真实页面渲染文本（Playwright expect 定位断言），全部断言带中文诊断消息写在用例体内。
- 实际文件 / 方法：

```code-ref-js
{
  "path": "scripts/tests/ui/setting/release-target-asc-copy-bug-20261220-018.test.mjs",
  "method": "testConfiguredCredentialsRegionOmitsMissingPhrase"
}
```

### EXPECT-02 改写保留既有语义、结构与中英文同步（回归边界）

README 预期行为原文（完整规格文字）：本次只改折叠区 App Store 行的句末措辞与对应英文词条：面板布局、控件、三选项、读取 / 保存 / NPM 锁定 / 凭据警告条等既有交互与服务端接口行为均不变；scripts/web/i18n.js 中该句的词条键与新中文原文逐字同步（词典以中文原文全文为键，键不一致英文界面会兜底显示中文），英文译文保持「13-step」表述、不出现中文兜底。

豁免专用用例：回归护栏性质——本单新行为只有 EXPECT-01 的字样消除，语义保留与词条同步由既有用例覆盖：BUG-20261220-016 的 SC-01～SC-03（release-target-copy-bug-20261220-016.test.mjs，含英文词条渲染断言）、SC-SETTING-17（settings.test.mjs:411）与 SC-RT-01（settings-release-target-bug-20261204-010.test.mjs:51，缺凭据警告条照常出现）；护栏用例按登记合同不登记，开发收口时随「关联用例命令」的回归随批一并执行。

## 未覆盖范围

- UC-01（对应 SCEN-02 处置）：凭据缺失警告条的「应出现」断言与英文词条渲染属既有行为，本单不改、不新增断言（结论：不处理——非缺口：SC-SETTING-17 / SC-RT-01 / BUG-20261220-016 SC-03 已覆盖，本单 SC-01 内已含语义基线断言防回退；落实：实现后按「关联用例命令」跑新用例与回归随批）。
- 「凭据文件存在但内容非法」等异常形态：ascConfigured 的判定逻辑属既有行为、本单不改，「凭据已配置」形态按 SC-SETTING-18 既有播种口径（`{}`）即可，不在本单断言范围。
