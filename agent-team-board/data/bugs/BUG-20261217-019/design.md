# 设计 — BUG-20261217-019 开发代码变更报告写死 scripts/tests/，不认项目声明的测试目录

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

- 引入来源：REQ-20261203-001（提交 e0ba8f16b 引入「项目声明测试目录」`testing.testDirs`，提交分组、确认复验、worktree 归组改成了「`scripts/tests/` 前缀或声明目录」，但生成开发代码变更报告的 `case-dev-changes.mjs` 没有跟进，仍只认写死的前缀；编号经 `atb list` 核验存在）

## 根因分析

测试目录的判定现在有三份，口径不一致：

| 位置 | 口径 | 问题 |
| --- | --- | --- |
| `scripts/lib/test-baseline.mjs:33` `f_TEST_DIR = 'scripts/tests'`，`i_isTestFilePath` | 只认写死前缀 | 不读任何声明 |
| `scripts/lib/case-dev-changes.mjs:310` 报告分类 | `i_isTestFilePath(p)` 或条目目录下的 `test-cases.md` | 用的是上一行，所以报告不认声明目录 |
| `scripts/lib/commit-store.mjs` `i_isTestPath(p, testDirs)` | 写死前缀或 `i_declaredTestDirs` | 认设置模块，但写死前缀仍是缺省，也不读项目配置文件 |

另外 `test-baseline.mjs` 留存基线时用 `git ls-files -- scripts/tests` 列文件，`item-delete-cleanup.mjs` 清理时也写死了 `scripts/tests`。

结果：idiom-defense 的测试在 `tests/` 下，报告把它们归到「其它代码」，「测试用例变更」为空。

## 方案

**开源选型（REQ-20260909-015）**：动手自研前先评估是否有成熟、维护中的开源库，优先复用——以依赖方式引入
（Node/Web 项目走 npm，Apple 平台走 SPM / CocoaPods），禁止复制开源库源码进项目仓库；仅当库无包分发渠道
且确需使用时才允许 vendor（内嵌源码），须在 licenses.md 标注复制范围与原因。License 只用开源友好白名单：
MIT / Apache-2.0 / BSD-2-Clause / BSD-3-Clause / ISC / 0BSD / Unlicense；GPL / LGPL / AGPL / SSPL 等
强传染许可及 License 不明的库禁止引入。自研须写明理由（三选一）：引用了哪些库 / 无合适库的原因 /
引入成本高于自研的原因。引入开源库须在条目目录维护 licenses.md（库名 / 版本 / 引入方式 / License / 仓库地址），
未使用开源库的条目不创建该文件。

- 抽出单一的测试目录解析函数，按顺序收集并合并：项目配置文件（`eslint.config.mjs` 的 `testDir`、`Package.swift` 的 `testTarget` 路径）→ 设置模块 `testing.testDirs`。
- 报告分类、提交分组、确认复验、worktree 归组、基线留存与清理全部改用这一个函数。
- 写死的 `scripts/tests/` 只保留为「两处都解析不到」时的缺省值，集中在一处，不再散落在各判定点。
- 解析实现上优先复用已有能力：atb-eslint-plugin 已能读 `createConfig` 的 `testDir`，atb-swift-lint 已能读 `Package.swift` 清单；能否直接复用它们的解析、还是在本项目内各自读取，开发阶段评估后定。

## 已确认

- **两处都解析不到时退回 `scripts/tests/`。** 项目配置文件和设置模块都没有声明测试目录时，按 `scripts/tests/` 认定（现状的缺省目录）。写死目录只作为最后的缺省值，不再优先于项目声明。
- **「其它代码变更」暂不需要在报告里查看**（人工确认）：其它代码变更在报告和弹层里没有栏目，本单不处理。

## 风险与边界

- `Package.swift` 解析依赖清单文件可读；`eslint.config.mjs` 是可执行模块，读取 `testDir` 需要静态解析或受控加载，不能有副作用。
- 解析结果带缓存时，设置模块改动后要能失效。
- 发布包内的同一问题随下次发布带上。
