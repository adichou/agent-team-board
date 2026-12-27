# 设计 — REQ-20261226-006 升级依赖 litenvi-node 与 atb-eslint-plugin 到 1.4.0（清单、锁文件、登记键同步，并修订冻结旧版本的用例）

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 背景

本仓声明的 litenvi-node、atb-eslint-plugin 都还是 1.3.0，npm 上与本地调试目录里都已是 1.4.0。事实与依据见 README「描述」；1.4.0 的变化内容与对本仓的影响核对结论见 README「背景」。

## 方案

- 不另起做法，照 `package.json`「//」登记键「升级依赖版本」一节的五步执行，两个包都升到精确版本 1.4.0（登记键第 2 步 `npm install <包名>@<精确版本> --save-exact` 逐包重装，不裸安装），登记键「当前写法登记」两行与锁文件一起同步。
- 同步修订 `scripts/tests/config/package.test.mjs` 里冻结 1.3.0 的断言：`REGISTERED_VERSION` 常量改为 1.4.0（分析阶段已完成），REQ-20261217-001 SPEC-01 用例的字面断言改为 1.4.0（分析阶段已完成）；其余出现 1.3.0 的测试文件已逐个反查（11 个，结论见 test-cases.md 影响表：其余 10 个均为夹具数据或历史注释，不受影响，不修订）。
- 本单新增 4 个红灯用例（SC-01～SC-03 在 package.test.mjs、SC-06 在 eslint.config.test.mjs，均已写入并实测红灯）：升级合入前红（清单 1.3.0、1.3.0 工厂无范围政策接线），合入后转绿。
- 验证必须跑在 npm 版 1.4.0 上，不能跑在本地调试目录上（本地目录有未提交改动）。分析阶段的红绿分布全部来自条目工作区 `npm ci` 安装的 npm 版 1.3.0；开发阶段按登记键第 2 步重装 npm 版 1.4.0 后复跑 `node --test scripts/tests/config/package.test.mjs`、`node --test scripts/tests/config/eslint.config.test.mjs` 与 `npm run lint`，应全绿。
- 1.4.0 变化核对结论（2026-12-26，依据 npm 发布包 CHANGELOG 与升级预演实测）：
  - litenvi-node 1.4.0：纯新增（swift 命令替身、页面请求账本、Windows 支持、TS 声明），无移除、无破坏性运行时变更——本仓代码不调整。
  - atb-eslint-plugin 1.4.0：用 npm 版 1.4.0 按本仓 `eslint.config.mjs` 同一套参数与附加块对本仓 727 个受管文件预演 lint，0 错误 0 警告——本仓 lint 接线不调整；`atb/no-missing-bin-tests` 保持 off（1.4.0 命名口径变化不改变「本仓 bin 用例文件名不以命令名开头」的事实，恢复该规则仍须插件侧或本仓另立条目）；`no-undeclared-env-vars` 移除无影响（本仓与 1.3.0 工厂均未接线），`envEntries` 迁移不在本单范围。
- 提交与合回：`package.json` 与 `package-lock.json` 一起由系统收口提交（主题带本单编号）；因改了 `package.json`，合回时会按既有规则转人工确认差异（REQ-20261224-004）。不涉及公共接口（`arch/stack-public-api.json` 清单）的增删改。不创建 licenses.md（自家生态库升级，非第三方开源引入；先例 REQ-20261214-014、REQ-20261217-001 均未创建）。

影响面：`package.json`、`package-lock.json`、`scripts/tests/config/package.test.mjs`、`scripts/tests/config/eslint.config.test.mjs`（新增 SC-06 与 REQ-20261215-007 过时注释更新）。合回 dev 后 2.0.3 发布检查会看到清单差异，变更记录是否提及由人工决定（README「待确认」保留）。

**开源选型（REQ-20260909-015）**：动手自研前先评估是否有成熟、维护中的开源库，优先复用——以依赖方式引入
（Node/Web 项目走 npm，Apple 平台走 SPM / CocoaPods），禁止复制开源库源码进项目仓库；仅当库无包分发渠道
且确需使用时才允许 vendor（内嵌源码），须在 licenses.md 标注复制范围与原因。License 只用开源友好白名单：
MIT / Apache-2.0 / BSD-2-Clause / BSD-3-Clause / ISC / 0BSD / Unlicense；GPL / LGPL / AGPL / SSPL 等
强传染许可及 License 不明的库禁止引入。自研须写明理由（三选一）：引用了哪些库 / 无合适库的原因 /
引入成本高于自研的原因。引入开源库须在条目目录维护 licenses.md（库名 / 版本 / 引入方式 / License / 仓库地址），
未使用开源库的条目不创建该文件。

## 风险与边界

- 风险：镜像源同步延迟可能导致 `npm install <包名>@1.4.0 --save-exact` 报 404——按登记键「常见报错」处置（单次加 `--registry=https://registry.npmjs.org`），不改 npm 配置、不用 dist-tag 或版本范围绕过。
- 风险：本地调试模式的 `node_modules` 链接如果混进升级目录，裸安装会保留链接——一律走 `npm install <包名>@1.4.0 --save-exact`（SC-03 用例守护锁形态）。
- 边界：不改依赖库本身；不改本地调试模式开关；不把链接写进清单与锁文件；不动 `arch/` 公共接口；不涉及界面。

## 实施记录（2026-12-27，开发阶段）

按登记键五步在条目工作区执行完毕，全部通过：

1. **核对版本**：`npm view litenvi-node versions` 与 `npm view atb-eslint-plugin versions` 均含 1.4.0（未遇 404，未需加 `--registry`）。
2. **改写法并重装**：在工作区依次执行 `npm install litenvi-node@1.4.0 --save-exact`（added 48 packages）与 `npm install atb-eslint-plugin@1.4.0 --save-exact`（changed 1 package），均退出码 0。认领时被自动同步进工作区的两个本地调试链接被换回 npm 安装的普通目录（`ls -ld` 显示普通目录，非 `->` 链接；`node_modules/<包名>/package.json` 版本均为 1.4.0）。
3. **核对锁文件**：`package-lock.json` 的 `packages[""]` 两条声明与清单一致（1.4.0）；顶层 `node_modules/litenvi-node`、`node_modules/atb-eslint-plugin` 条目版本 1.4.0、非 link、`resolved` 指向注册表；`packages` 无 `../` 开头键、无 `link: true` 条目；插件自带嵌套 `node_modules/atb-eslint-plugin/node_modules/litenvi-node` 1.2.0 照常保留。
4. **同步登记**：清单「//」登记键「当前写法登记」两行改为 `devDependencies.atb-eslint-plugin=1.4.0`、`dependencies.litenvi-node=1.4.0`，与真实依赖分组逐字相同，键仍为合法 JSON 字符串。
5. **提交**：留给系统收口（`package.json` 与 `package-lock.json` 一起，主题带本单编号）。

验证结果（npm 版 1.4.0，均在条目工作区执行）：

- `node --test scripts/tests/config/package.test.mjs`：15 过 0 败（含 SC-01 / SC-02 / SC-03 新用例与 SPEC-05 修订的 4 个既有用例，分析时 7 红全部转绿）。
- `node --test scripts/tests/config/eslint.config.test.mjs`：43 过 0 败（含 SC-06 新用例与 REQ-20261215-007 SC-01 / SC-02 按设计转绿）。
- `npm run lint`：0 错误 0 警告（`eslint . --max-warnings 0`，退出码 0）。
- SPEC-04 全新目录还原：临时新目录只放本单 `package.json` 与 `package-lock.json` 执行 `npm ci`，退出码 0；`ls -ld` 两个生态包均为普通目录非链接，包内 `package.json` 版本均为 1.4.0；验证后临时目录已删除。

分析阶段已完成的用例修订（停放提交 4818552f0 随本单合回）：`package.test.mjs` 的 `REGISTERED_VERSION` 改 1.4.0 与 REQ-20261217-001 字面断言改 1.4.0；`eslint.config.test.mjs` 新增 SC-06 与过时注释更新。开发阶段未新增用例，未改 `arch/` 公共接口。`package.json` 改动合回时按既有规则转人工确认差异，属预期。
