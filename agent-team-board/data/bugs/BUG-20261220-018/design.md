# 设计 — BUG-20261220-018 BUG-20261220-016 新文案含「未检测到 ASC 凭据」字样，使已配置凭据场景的既有用例 SC-SETTING-18 转红

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

- 引入来源：BUG-20261220-016（经 `atb list` 核验真实存在；引入提交 0054910de「fix: 设置页上架目标选 App Store 的说明文案仍描述旧的六步发布流程，与十三步动作清单不一致 BUG-20261220-016」）

该单按其 EXPECT-01 内容要点第 3 条「保留凭据提示语义」改写折叠区 App Store 行时，把凭据提示语义写成了句末通用说明「……；未检测到 ASC 凭据时需先完成配置。」——该句随静态文案始终渲染、与凭据状态无关；而「未检测到 ASC 凭据」字样同时是凭据缺失警告条（`credentialsMissing` 条件渲染）的专用开头，既有用例 SC-SETTING-18 以该字样做「已配置凭据时不应出现」的否定断言。BUG-20261220-016 自己的三条用例与既有 SC-SETTING-18 各自都合理、互相冲突，合回 dev 后全量测试暴露（SC-SETTING-18 not ok 1810，重跑仍失败）。

## 根因分析

调用链（步骤四上下文核查）：

1. 字样的两个来源与到达路径：scripts/web/app.js `f_releaseTargetSettingsHtml()`（约 8160-8198 行）拼接上架目标面板 HTML——8180 行凭据缺失警告条「⚠ 未检测到 ASC 凭据（~/.appstoreconnect/config.json）……」由 `credentialsMissing`（scripts/web/actions/settings.mjs:139 `rt.loaded && !rt.ascConfigured`）条件渲染，仅缺凭据时出现；8188 行折叠区 App Store 行为静态文案，句末「未检测到 ASC 凭据时需先完成配置」不区分状态、始终渲染。英文界面由 i18n.js 运行时翻译层按中文原文全文键替换（该句词条键约在 184 行）。
2. 冲突点：SC-SETTING-18（scripts/tests/ui/setting/settings.test.mjs:477）在播种 ~/.appstoreconnect/config.json 后断言 `.release-target` 不含「未检测到 ASC 凭据」——该字样被视为凭据缺失警告专用标记；静态说明携带同字样后，断言在凭据已配置的常规形态下必失败。凭据警告条本身行为正确，由 SC-SETTING-17（settings.test.mjs:411）与 SC-RT-01（settings-release-target-bug-20261204-010.test.mjs:51）覆盖「缺凭据时出现」，不受本单影响。
3. 同族排查（不擅自扩大，逐点列明处置）：全仓检索「未检测到 ASC 凭据」，用户可见字样仅两处——8180 行警告条（条件渲染、行为正确，不修）与 8188 行静态说明（本单修）；scripts/web/i18n.js 184 行为 8188 行句子的词条键（随改写同步）、1855 行为警告条词条键（不修）；scripts/lib/beta-apple.mjs 的「ASC 凭据未配置：……」是服务端错误文案、不含该字样且不属于本区域（不修）。
4. 回归面核查：BUG-20261220-016 的 SC-01～SC-03 断言「十三步 / 本地版本包 / 13-step / 不含六步五步」等关键词，未断言句末措辞——按语义保留约束改写后继续通过；SC-SETTING-17 / SC-RT-01 / SC-SETTING-18 断言一律不改。

根因一句话：BUG-20261220-016 把凭据提示语义并入折叠区静态说明时复用了警告条的「未检测到 ASC 凭据」字样，静态文案始终渲染，破坏了「该字样只在缺凭据时出现」的既有断言前提。

## 方案

只改两处文件，纯文案与词条，不动任何逻辑：

1. scripts/web/app.js `f_releaseTargetSettingsHtml()` 折叠区 App Store 行（8188 行）：句末「未检测到 ASC 凭据时需先完成配置」改写为不含「未检测到 ASC 凭据」字样的等义表述（如「ASC 凭据缺失时需先完成配置」），句内其余语义（统一十三步动作清单、第⑬步本地版本包口径、上传随对应 Apple 项目另行验证）保留。硬约束：全句不含「未检测到 ASC 凭据」子串，且保留「十三步」「本地版本包」关键词（断言依据）。
2. scripts/web/i18n.js：按新中文原文全文更新该句词条（键与新原文逐字一致），英文译文同步措辞、保留「13-step」表述；不触碰其他词条（含警告条词条）。

实施细节：

- 凭据缺失警告条（8180 行）与其文案不改不删；SC-SETTING-18 断言原文不动。
- 中文为准，英文对照翻译；改动后跑 i18n 相关测试（scripts/tests/ui/i18n/、scripts/tests/ui/setting/i18n-toast.test.mjs）并随批 BUG-20261220-016 用例确认零回退。

**开源选型（REQ-20260909-015）**：本单为存量界面文案修订，不引入任何新依赖，无 licenses.md（未使用开源库的条目不创建该文件）。

## 风险与边界

- 风险：i18n 键必须与新中文原文逐字一致，错一字英文界面就兜底显示中文——改写后用英文界面打开该区域核验（BUG-20261220-016 SC-03 随批回归覆盖）。
- 风险：改写时顺手改到警告条或误删其条件渲染，会让缺凭据场景失去提醒——SC-SETTING-17 / SC-RT-01 随批回归兜底。
- 边界：不改凭据警告条与任何行为（选择 / 保存 / NPM 锁定 / 读取失败恢复）；不改 SC-SETTING-18 断言；不改服务端接口与发布流程；只动折叠区 App Store 行句末一处措辞与对应词条。
- 未覆盖范围：句末措辞的具体选型（如「ASC 凭据缺失时……」还是「尚未配置 ASC 凭据时……」）由开发按界面语感定，验收以「不含该字样 + 保留关键词」为准。

## 实施记录（开发阶段补充）

按方案实施，只动两处、纯文案与词条：

1. scripts/web/app.js（8188 行）：折叠区 App Store 行句末「未检测到 ASC 凭据时需先完成配置」改为「ASC 凭据缺失时需先完成配置」——选型取方案首例，句内其余语义（统一十三步动作清单、第⑬步本地版本包口径、上传随对应 Apple 项目另行验证）逐字保留；全句已不含「未检测到 ASC 凭据」子串。凭据缺失警告条（8180 行）未动。
2. scripts/web/i18n.js（184 行词条）：键同步为新中文原文全文（逐字一致），英文译文句末同步为「configure ASC credentials first when they are missing」，保留「13-step」表述；1856 行警告条词条未动。

改后全仓 scripts/web/ 与 scripts/lib/ 检索「未检测到 ASC 凭据」仅剩警告条正文与其词条两处（条件渲染、本单不修），静态说明通道已无该字样。

验证（litenvi v2 口径：lint + 本单关联用例，未跑全量）：

- `npm run lint`：通过，0 错误 0 警告（退出码 0）。
- 本单新用例 SC-01（release-target-asc-copy-bug-20261220-018.test.mjs）：实现前红灯复现（断言「区域不含未检测到 ASC 凭据」失败，actual true），实现后转绿。
- 回归随批：settings.test.mjs + release-target-copy-bug-20261220-016.test.mjs + settings-release-target-bug-20261204-010.test.mjs + i18n-toast.test.mjs 共 32 例全部通过；scripts/tests/ui/i18n/i18n-wiring.test.mjs 4 例通过——SC-SETTING-17 / SC-SETTING-18 / SC-RT-01 与 BUG-20261220-016 的 SC-01～SC-03 均在批内，零回退。
- 界面用例稳定性复核：SC-01 单跑循环 10 遍全部通过；与相邻同族 4 个测试文件 8 路并行跑一次 33 例全部通过。
