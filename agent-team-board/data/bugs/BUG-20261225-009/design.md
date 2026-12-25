# 设计 — BUG-20261225-009 检视归类先走项目目录 catalog 配置默认行，看板数据目录附件 JSON 重新漏进配置变更

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

- 引入来源：REQ-20261221-004（状态 merged，经 `atb list` 核验存在）。

引入提交：`4a31c4a9b`（feat: 设置新增「项目目录」分区统一管理分类路径，发布清单对比与代码检视从该处读取 REQ-20261221-004，2026-12-25 12:28 +0800）。`git show 4a31c4a9b -- scripts/lib/case-dev-changes.mjs` 显示：归类从 `declares[p]?.category === 'config'`（release-declares-store 显式声明，release-declares-store.mjs 在本提交被删）改为 `const categoryHit = f_catalogHit(p)`（i_projectDirsCatalog + i_matchProjectDir），聚合与逐笔两条路径都把 catalogHit 分支插在既有自动规则之前。

### 证据链

1. **谓词命中任意目录 .json**：`scripts/lib/project-dirs-store.mjs` f_configDefaultPredicate 的兜底分支 `if (f_isSharedConfigLoose(p)) return true;` → config-scope.mjs `i_isSharedConfigPath`（REQ-20261213-005 口径：JSON/YAML/TOML 等共享扩展名不限目录）。`agent-team-board/data/requirements/<ID>/attachments/extra.json` 命中。同文件 f_SKIP_DIRS（默认行**枚举**的跳过目录）含 `agent-team-board`——枚举与谓词 match 口径不一致，match 对未枚举的看板路径照常生效。
2. **顺序缺口**：`scripts/lib/case-dev-changes.mjs` 聚合路径 `if (categoryHit === 'config') { groups.config.push(rec); … continue; }`（约 433 行）先于逐笔路径 `if (itemRel && p.startsWith(\`${itemRel}/\`)) continue;`（约 670 行「条目目录其余文件（看板数据）」排除）执行；逐笔 config 分支（约 629 行）同样在前。附件 JSON 命中 config 即 continue，排除行永远轮不到。旧代码 config 只认显式 declares 与固定规则，此缺口不存在。
3. **对照先例**：`scripts/lib/release-inspect.mjs` f_releaseDiff 在 i_matchProjectDir 之前显式 `if (f_isBoardDataPath(p)) continue;`（REQ-20261218-017 SPEC-01）——清单对比不受影响，检视路径（case-dev-changes）没有对应前置排除。
4. **失败事实**：`agent-team-board/runtime/dispatch/fulltest-2026-12-25T05-06-00-919Z.log` 行 7296（`not ok 1349`）actual 含附件路径；主仓单跑 2 遍稳定复现；上一轮（04-25 轮，合回前）无此失败。
5. **定性为产品回归**：REQ-20261213-005 SPEC-03（看板数据目录与未提交文件不进配置变更）与 REQ-20261218-017 SPEC-01 是已验收边界；project-dirs-store 注释自述「条目数据不属项目源码面，不进配置 / 文档默认行」。用例 config-classify-req-20261212-005→005 的 SC-04 断言与既定规格一致，不应用例迁就实现。

### 修复落点

`scripts/lib/case-dev-changes.mjs`（聚合 + 逐笔）或 `scripts/lib/project-dirs-store.mjs`（i_matchProjectDir / config 默认谓词）二选一或双管齐下，恢复看板数据目录排除先于 catalogHit；验收跑 config-classify-req-20261213-005 全绿 + project-dirs-review-req-20261221-004 全绿（不误伤手动登记条目）。
