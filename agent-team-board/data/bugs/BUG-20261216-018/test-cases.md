# 用例 — BUG-20261216-018 清单对比：配置变更漏列 .codex-plugin/plugin.json，产品文档漏列 API-bin*.md 与 plugin/skills 文档

> v2（已引入 litenvi）开发口径：本单 3 例全部为开发阶段新增的用例（分析阶段未登记红灯），黑盒驱动真实看板服务，直接请求生产 HTTP 接口 `GET /api/build/release-diff` 观察，不开页面。每例登记 code-ref-js 引用（path + method，测试回调具名）。

## 用例统计

- **总数：3 例**（本单开发阶段新增 3，保留 0 / 修改 0 / 删除 0；护栏用例不登记、不写进本文档）。
- 按测试文件：
  - `scripts/tests/ui/build/release-diff-bug-20261216-018.test.mjs`（3 例）：清单对比白名单归类（.codex-plugin 插件清单入配置组、plugin/skills 与根 skills 技能文档入产品文档组、根目录 API-bin 接口文档入公开接口组）。
- **用例影响**：本单只放宽 `scripts/lib/release-inspect.mjs` 的两处白名单（f_isConfigPath 追加 `.codex-plugin/plugin.json`、f_isDocsPath 追加 `plugin/skills/` 前缀），不收紧任何既有归类。受影响既有用例反查：清单对比的登记用例只有 `release-diff-req-20261215-004.test.mjs` 2 例（同一模块直接关联），修复后实测仍全绿；`release-info-tabs` 等页面结构用例不走路径归类，不受影响。
- **红灯与绿灯记录**（真实执行，命令 `node --test scripts/tests/ui/build/release-diff-bug-20261216-018.test.mjs`）：
  - 修复前（2026-12-16）：SC-01 红（配置变更只列 `.zcode-plugin/plugin.json`，缺 `.codex-plugin/plugin.json`）、SC-02 红（产品文档变更只有 `skills/atb-req/SKILL.md`，缺 plugin/skills 两行）、SC-03 绿（API-bin*.md 本就由公开接口白名单覆盖，属固定既有行为）——3 例 1 过 2 败，失败均为断言失败（`ERR_ASSERTION`），无加载错误、无跳过。
  - 修复后（2026-12-16）：3 例全绿（pass 3 / fail 0，退出码 0）；同文件相邻的 `release-diff-req-20261215-004.test.mjs` 2 例同轮复测全绿。
- **验证范围记录**：`npm run lint`（eslint . --max-warnings 0）通过，0 错误 0 警告；按 v2 只跑 lint 与本单关联用例，未跑全量。

## 具体用例

### SC-01 配置变更列入 .codex-plugin 插件清单

场景：dev 相对 main 同时修改 .codex-plugin/plugin.json 与 .zcode-plugin/plugin.json，创建版本计划后请求清单对比接口。
输入：两份宿主插件清单各一处版本字段改动，随基线提交进 main 与 dev。
预期：配置变更分组列出两行「M .codex-plugin/plugin.json」「M .zcode-plugin/plugin.json」；插件清单不串到产品文档或公开接口分组。修复前红灯：配置变更只列出 .zcode-plugin 一行。

```code-ref-js
{"path":"scripts/tests/ui/build/release-diff-bug-20261216-018.test.mjs","method":"testReleaseDiffListsCodexPluginConfig"}
```

### SC-02 产品文档变更列入 plugin/skills 与根 skills 技能文档

场景：dev 相对 main 修改 plugin/skills/atb-req/SKILL.md 与 skills/atb-req/SKILL.md，并新增 plugin/skills/atb-dev/SKILL.md，创建版本计划后请求清单对比接口。
输入：两份技能文档修改、一份新增（覆盖 M 与 A 两种变更类型），随基线提交进 main 与 dev。
预期：产品文档变更分组列出三行——「A plugin/skills/atb-dev/SKILL.md」「M plugin/skills/atb-req/SKILL.md」「M skills/atb-req/SKILL.md」；技能文档不串到配置或公开接口分组。修复前红灯：产品文档变更只有根目录 skills 一行，plugin/skills 两行缺失。

```code-ref-js
{"path":"scripts/tests/ui/build/release-diff-bug-20261216-018.test.mjs","method":"testReleaseDiffListsPluginSkillsDocs"}
```

### SC-03 公开接口变更列入根目录 API-bin 文档

场景：dev 相对 main 修改 API-bin.md 与 API-bin_en.md，创建版本计划后请求清单对比接口。
输入：两份根目录接口文档各一处内容改动，随基线提交进 main 与 dev。
预期：公开接口变更分组列出两行「M API-bin.md」「M API-bin_en.md」；接口文档归公开接口组，不重复列入产品文档或配置分组。本例钉住既有公开接口白名单行为（README 现象里 API-bin*.md 的归属核实结论），修复前后均应通过。

```code-ref-js
{"path":"scripts/tests/ui/build/release-diff-bug-20261216-018.test.mjs","method":"testReleaseDiffListsApiBinDocsInApiGroup"}
```
