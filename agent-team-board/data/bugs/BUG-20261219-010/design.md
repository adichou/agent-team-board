# 设计 — BUG-20261219-010 dev 基线全量 lint 失败：14 处页面全局入口未登记（atb/no-unregistered-browser-global-export）

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

本 Bug 由哪个需求 / Bug 引入？登记时可暂空或写「未定位」，修复阶段必须归因（三选一，禁止编造）：

- 引入来源：REQ-20261217-001（经 `atb show` 与 git log 核验真实存在：提交 2b6531fea / 3cef2d250）

说明：条目创建时（2026-12-19 13:01）曾怀疑 REQ-20261218-008（b2b22da16，lint 规则指引按技术栈通用化），经核查不成立——该提交只改 scripts/lib/eslint-policy.mjs 与 litenvi-policy.mjs（栈识别与规则指引），不涉及页面全局入口登记。真实引入链见根因分析。

## 根因分析

atb/no-unregistered-browser-global-export 规则由公共工厂在声明 browserDir（scripts/web）时自动以 error 接线（scripts/tests/config/eslint.config.test.mjs 第 1154 行起有对应守护）。页面全局入口的登记清单 browserGlobalEntries 在该规则生效后、2026-12-19 13:49（提交 2b6531fea）之前一直缺失，规则把 scripts/web 各经典脚本/模块对 window 与 globalThis 写自定义接口一律判为「未登记入口」，8 个页面源码文件报错；另 2 个测试文件（worktree-cleanup-cli-bug-20261218-018、worktree-reverify-async-bug-20261202-007）因测试代码对浏览器全局的写入方式不符合规则口径同期报错。

也就是说：报错是「规则已生效、登记清单未跟上」的窗口期基线红灯，而不是页面全局写入本身有问题。调用链核查：全仓对 window/globalThis 的自定义写入点即上述 10 个文件（REQ-20261217-001 盘点表），无其他遗漏使用点。

## 修复情况（已由 REQ-20261217-001 完成）

- 提交 2b6531fea：eslint.config.mjs 登记 9 条 browserGlobalEntries（i18n.js/ATBI18N、md-rich.js/ATBMdRich、case-ref.js/ATBCaseRef、diff-view.js/ATBDiffView、doc-view.js/ATBDocView、build.js/pkg_ATBBuild、commands.js/pkg_ATBCommands、actions/bridge.mjs/ATBActions、actions/http.mjs/boardPerf），并整改 actions/*.mjs 的模块间调用改具名导入。
- 提交 3cef2d250：整改上述 2 个测试文件的浏览器全局写入方式。
- 核验（2026-12-20）：dev 主仓与本单工作区 `npm run lint` 均 0 error 0 warning；清单完整性由 scripts/tests/config/eslint.config.test.mjs 既有守护用例保障（生效配置 error 接线 + scripts/web 实际 lint 该规则消息数为 0）。

## 方案

本单无需再改源码：基线红灯已消除，登记与守护均已就位。若后续再出现同类基线红灯（新增页面全局写入未登记），由 lint 报错与守护用例直接拦截，按报错文件补登记即可，不需要新机制。

**开源选型（REQ-20260909-015）**：本单不引入新依赖，无 licenses.md。

**开源选型（REQ-20260909-015）**：动手自研前先评估是否有成熟、维护中的开源库，优先复用——以依赖方式引入
（Node/Web 项目走 npm，Apple 平台走 SPM / CocoaPods），禁止复制开源库源码进项目仓库；仅当库无包分发渠道
且确需使用时才允许 vendor（内嵌源码），须在 licenses.md 标注复制范围与原因。License 只用开源友好白名单：
MIT / Apache-2.0 / BSD-2-Clause / BSD-3-Clause / ISC / 0BSD / Unlicense；GPL / LGPL / AGPL / SSPL 等
强传染许可及 License 不明的库禁止引入。自研须写明理由（三选一）：引用了哪些库 / 无合适库的原因 /
引入成本高于自研的原因。引入开源库须在条目目录维护 licenses.md（库名 / 版本 / 引入方式 / License / 仓库地址），
未使用开源库的条目不创建该文件。

## 风险与边界

- 登记清单靠人工维护：新增页面全局写入若漏登记，lint 会报 atb/no-unregistered-browser-global-export（fail-closed），不会静默漏出；风险是反向的——误删登记会让既有页面报错，属预期拦截行为。
- 本单现象复现依赖当时的 dev 版本（browserGlobalEntries 登记前的 2b6531fea^），当前 dev 已无法复现；复现步骤按历史版本描述，现状核验结论以 2026-12-20 的 lint 结果为准。
- 本单不涉及界面改动，无需 ui-demo.html。

