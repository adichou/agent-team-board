## 用例统计

本单共登记 1 个用例（SC-CLAUDE-01，对应 EXPECT-01），另有 2 个既有用例因本单规格被淘汰。本单不涉及界面改动。

| 项 | 内容 |
| --- | --- |
| EXPECT-01 移除 Claude 专用配置 | 1 例：SC-CLAUDE-01 |
| 涉及文件与方法 | `scripts/tests/bin/commands/plugin-publish-req-20261126-001.test.mjs` 的 `testClaudePackageOmitsWriteGuard` |
| 文件分区与入口 | `bin/` 分区。被测入口是模拟 `npm pack`（经 helper `i_packAtbSnapshot` 用 lite-child_process 启动 npm），以及 `f_setup` 调用的 `i_resetHookWorld`、`i_createMockAgent`（mock 项目根 `i_MOCK_PROJECT_ROOT`） |
| 当前红绿 | SC-CLAUDE-01 现在是绿灯：开发已按规格删除配置并停放在本条目分支（提交 104b4ff7），打包结果已符合预期。它首次登记时是红灯（旧配置仍在包内），本轮未改动该用例 |
| 未覆盖 | Claude Code 真机加载发行包后的实际行为；见 README「待确认」 |

### 用例影响（本轮交回分析补充）

开发交回的意见经核对成立：REQ-20261126-001 的规格曾要求新增 `hooks/claude.json` 并在 Claude 清单里接线，本单已确认的规格把这整块取消，所以只围绕这份旧配置做断言的用例都失去了被测对象。逐项如下。

| 用例编号与名称 | 实际文件/方法 | 对应预期行为变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| 「Claude hook 配置声明 command 型守卫并覆盖文件写入与 Bash」（REQ-20261126-001 开发新增、无 SC 编号，由 REQ-20261130-004 拆出登记） | `scripts/tests/config/claude.test.mjs`，`test_Claude_hook配置声明command型守卫并覆盖文件写入与Bash` | EXPECT-01：`hooks/claude.json` 不再存在 | 输入是仓库根真实的 `hooks/claude.json`；文件删除后用例读文件即 ENOENT（删除前实测 1 败），且该文件名不再对应任何已登记配置，lint 规则 `atb/no-undeclared-entry-in-test` 报 1 错 | 删除整份文件。被守护的配置已按确认规格取消，没有可以保留的断言；替代验证见下一行。REQ-20261130-004 的 design.md 也写明「该配置删除时再随那个条目一起处理」 | 删除前：`node --test scripts/tests/config/claude.test.mjs`（1 败，ENOENT）；`npx eslint scripts/tests/config/claude.test.mjs --max-warnings 0`（1 错）。删除后全仓 `npx eslint . --max-warnings 0` 0 错 0 警告 |
| 「Claude command hook 按配置执行守卫并拦截状态直写」（REQ-20261126-001 开发新增） | 原 `scripts/tests/bin/agent/claude.test.mjs` | EXPECT-01 | 它解析旧配置里的守卫命令再直接启动，旧配置取消后无从驱动 | 已由 REQ-20261130-004 删除整份文件，本轮未再改动 | 无（文件已不存在） |
| SC-NPM-01、SC-NPM-02（REQ-20261126-001，同在 plugin-publish 测试文件） | `testNpmPackageFiles`、`testNpmPackageVersions` | 不变：仍要求包内有 `.claude-plugin/plugin.json` 且版本与 npm 包一致 | 仅读取清单的 name/version，不依赖 hooks 字段 | 保留，未改动 | `node --test scripts/tests/bin/commands/plugin-publish-req-20261126-001.test.mjs`（12 过 0 败） |

守卫脚本本身的拦截行为没有变化，仍由 `scripts/tests/bin/agent/hooks.test.mjs` 和 `scripts/tests/config/` 下 `hooks.test.mjs`、`codex.test.mjs` 覆盖，本轮未改动。

说明：REQ-20261126-001 的 test-cases.md 里对这份 config 用例的登记不在本单可编辑范围内，需在该条目或 REQ-20261130-004 的文档里同步删除这条登记，否则那里的 code-ref-js 引用会指向不存在的文件。

## 具体用例

### EXPECT-01 移除 Claude 专用配置

#### 正常流程

##### SC-CLAUDE-01 发行包移除 Claude 专用写入守卫

- 对应预期行为：EXPECT-01。
- 前置数据：当前仓库真实文件（开发已删除 `hooks/claude.json` 与清单 hooks 字段）。
- 入口操作：模拟 `npm pack --json` 生成真实发行包并读取包内文件清单与文件内容。
- 预期：
  1. 打包命令退出码为 0。
  2. 包内仍有 `hooks/hooks.json`、`hooks/codex.json`、`scripts/state-guard.mjs`（其他宿主和共用脚本保留）。
  3. 包内文件清单不含 `hooks/claude.json`。
  4. 包内 `.claude-plugin/plugin.json` 没有 `hooks` 字段（不再显式接线）。
- 独立观测：npm 实际产出的包清单（`report.files[].path`）与包内读出的清单 JSON 内容，不是源码字符串检查。

```code-ref-js
{"path":"scripts/tests/bin/commands/plugin-publish-req-20261126-001.test.mjs","method":"testClaudePackageOmitsWriteGuard"}
```

验证命令 `node --test --test-name-pattern SC-CLAUDE-01 scripts/tests/bin/commands/plugin-publish-req-20261126-001.test.mjs`。首次登记时运行退出码 1（旧配置仍在包内）；本轮（2026-12-01 交回分析）运行通过，因为开发改动已在条目分支上。

#### 异常流程

本单是删除一份静态配置和一处清单字段，没有用户输入、网络、异步等待或可重试的失败路径，不适用取消、超时、竞态等异常用例。打包失败的情形已由 SC-NPM-01 的「退出码为 0」前置断言覆盖。
