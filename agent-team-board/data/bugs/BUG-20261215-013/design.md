# 设计 — BUG-20261215-013 定时测试失败：SC-NPM-02 包入口存在且各清单版本一致

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

- 引入来源：REQ-20261212-005（编号已经 `atb list` 核验真实存在，状态 done）
- 排查过程：失败用例 SC-NPM-02 断言三份插件清单 version 等于 package.json version；核对仓库得到包 2.0.1 / 清单 2.0.0。沿「谁最后一次写这些文件」回溯：清单 2.0.0 由 REQ-20261208-001 手工改定；2026-12-15 发布 2.0.1 时，REQ-20261212-005 引入的「写回版本号并提交」（scripts/lib/build-publish.mjs 的 f_writeBackVersions）只替换 package.json 与 package-lock.json 的 version，没有任何更新插件清单的代码路径，于是包升清单不升，红灯由此引入。
- 关联：BUG-20261215-012（同一根因的用户可见形态，登记机制修复——写回更新插件清单 + 发布前检查提醒，已排入计划；其 README 明确「存量清单对齐、先恢复绿灯」不在其范围，由本单承接）。

## 根因分析

调用链（自现象向根因）：

1. 定时全量测试挂 SC-NPM-02（scripts/tests/bin/commands/plugin-publish-req-20261126-001.test.mjs 的具名用例 testNpmPackageVersions）。
2. 该用例经 i_packAtbSnapshot（scripts/tests/lib/npm-atb-snapshot.mjs）把真实仓库模拟 npm pack，读包内 package.json 与三份插件清单，逐份断言 version 相等——仓库与发行包两处状态一次覆盖。
3. 版本分叉的写入点：REQ-20261212-005 的 f_writeBackVersions（build-publish.mjs）只读改写 package.json / package-lock.json 两个文件，2.0.1 发布时把包版本写成 2.0.1；三份插件清单不在其文件清单里，停在 REQ-20261208-001 手工写定的 2.0.0。
4. 结论：清单版本数据落后于包版本，属存量数据不一致；「写回不覆盖插件清单」的机制缺口是 BUG-20261215-012 的修复对象，本单不重复修机制。

影响通道核对（分析四道检查·步骤一）：

- 通道一：dev 全量测试 SC-NPM-02 稳定红灯（本单现象）；只要清单不对齐，之后每次合回的全量测试都会继续挂这一例。
- 通道二：发行包内容——三份清单随包分发（SC-NPM-01 断言收录），包内清单版本同样是旧号；外部宿主（ZCode 插件管理、插件市场）按清单版本识别插件，这是 012 登记的用户可见后果。本单对齐后，仓库与下次打包内容即恢复正确。
- 通道三：生产代码不读清单版本（全仓检索 scripts/ 无读取点），无内部消费方受影响；清单版本的真实消费方是外部宿主与 npm 包内容。

调用链其他使用点反查（步骤四）：全仓检索测试对 plugin.json 的引用只有 plugin-publish-req-20261126-001.test.mjs 一个文件——把清单改为 2.0.1 只影响该文件：SC-NPM-02 转绿（即本单验收）；SC-NPM-01 只断言收录、SC-NPM-03 只断言依赖来源、SC-NPM-04 不涉清单，均不受影响。scripts/tests/ui/build 各文件出现的「2.0.0」是发布表单夹具字面量，与真实清单无关。

## 方案

把 `.zcode-plugin/plugin.json`、`.claude-plugin/plugin.json`、`.codex-plugin/plugin.json` 三份清单的 `"version"` 从 `"2.0.0"` 改为 `"2.0.1"`（与 package.json 一致）：只替换 version 字段值，不改其余内容与格式；不新增文件、不改发布流程代码（机制修复归 BUG-20261215-012）。修复后 SC-NPM-02 转绿，即本单验收。

**开源选型（REQ-20260909-015）**：本单是版本号数据对齐，不引入任何依赖，无 licenses.md。

## 风险与边界

- 时间窗：在 012 合入前若再做下次发布，写回仍只升包版本，清单会再次落后（全量测试会再次挂 SC-NPM-02）——短期靠发布前人工核对清单版本，根治在 012。
- npm 已发布的 2.0.1 包内清单仍是 2.0.0，本单不重发 npm 包（是否补发由人工决定）；仓库与之后的打包从修复起即正确。
- 修复提交应只含三份清单，便于人工核对与回退。

## 实施记录（dev-16，2026-12-16，run-20261216-1059）

按方案执行，只改数据不改代码：

1. 红灯基线实测：在条目工作区跑 `node --test --test-name-pattern '^SC-NPM-02 包入口存在且各清单版本一致$' scripts/tests/bin/commands/plugin-publish-req-20261126-001.test.mjs`，失败于 `.codex-plugin` 断言处，ERR_ASSERTION `'2.0.0' !== '2.0.1'`，与分析登记一致。
2. 修复：`.zcode-plugin/plugin.json`、`.claude-plugin/plugin.json`、`.codex-plugin/plugin.json` 三份清单的 `"version"` 由 `"2.0.0"` 改为 `"2.0.1"`（每份一处、仅替换该字段值，git diff 核对其余内容零变化）。
3. 验证（v2 口径）：
   - `npm run lint`（eslint . --max-warnings 0）：退出码 0，0 错误 0 警告。
   - 本单关联用例 SC-NPM-02（上述命令）：pass 1 / fail 0，退出码 0，转绿即 EXPECT-01 验收达成。
4. 未新增用例、未改动任何测试文件与已确认用例；`package.json` / `package-lock.json` / CHANGELOG / 发布文档均未触碰（README「不可改变的边界」核实）。工作区改动仅三份清单，与「修复提交只含三份清单」的范围约束一致。

## 复工复核记录（dev-l1，2026-12-16，run-20261216-1089）

上一轮上报后被人工退回已计划，本轮按停放现场复工：工作分支 `atb/BUG-20261215-013` 已含修复（三份清单 2.0.1，保存在「上报前保存现场」提交），dev 同步合并后差异仅三份清单与条目文档，未发现新的不一致，无需改码，重新验证：

1. 依赖装配：工作区无 node_modules（停放后未保留），按 package-lock `npm ci` 安装 130 包（node_modules 在 .gitignore，不进提交）。
2. `npm run lint`（eslint . --max-warnings 0）：退出码 0，0 错误 0 警告。
3. 本单关联用例 SC-NPM-02（README 复现步骤 2 命令）：pass 1 / fail 0，退出码 0，转绿维持，EXPECT-01 验收达成。
4. 改动范围复核：与 dev 的差异仅三份插件清单版本号与条目文档，符合「修复提交只含三份清单」边界；未触碰 package.json / package-lock.json / CHANGELOG / 发布文档，未新增或修改用例。

