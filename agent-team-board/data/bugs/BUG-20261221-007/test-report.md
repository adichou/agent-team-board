# 测试报告 — BUG-20261221-007 codex 的 marketplace.json 的描述中关于端口描述有误

- 时间：2026-12-21T14:53:26.883Z
- 执行者：dev-15
- 测试框架：人工核对 + npm run lint（本单无可执行用例，仓库零代码改动）

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261221-007
- 上报时工作区 HEAD：fc4a3e6cd7a432b4ab22851b71a95a2253b1cdba

按 hold 人工授权（范围仅两份市场注册文件、仅 description 一行；文案用 EXPECT-01 推荐口径）执行环境侧修复：/Users/adichou/plugins/marketplace.json 与 ~/.zcode/cli/plugins/marketplaces/personal/marketplace.json 的 description 已删去「（端口 7736）」，替换为推荐文案。验收：两文件 JSON 解析通过、description 与推荐文案逐字一致且不含 7736、其余字段原样；仓库侧零改动（EXPECT-03 成立），工作区 npm run lint 退出码 0。引入来源：未定位（排查过程见 design.md）。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

### 已验证（2026-12-21，dev-15，按 hold 授权代为执行）

修复对象是本机用户目录下两份市场注册文件（仓库外），无仓库代码改动，故本单验证为环境事实核对 + 仓库 lint，无可执行用例（test-cases.md 已声明 0 用例的理由）：

- EXPECT-01 描述不再携带过时端口：`grep -n "7736"` 两份文件均无命中（退出码 1）；description 与 README 推荐文案逐字一致（Node 脚本逐字比对，两份均 `true`）。
  - `/Users/adichou/plugins/marketplace.json`
  - `~/.zcode/cli/plugins/marketplaces/personal/marketplace.json`
- EXPECT-02 其余字段不受影响：两份文件 `JSON.parse` 均通过；`name`（agent-team-board）、`category`（Productivity）、`source`（./agent-team-board）、`author`、`owner` 原样；编辑仅替换 description 一行，两份文件改后仍逐字一致（`diff` 无差异）。
- EXPECT-03 仓库侧零改动：条目工作区 `git status --short` 无输出（0 项差异）；`.codex-plugin/plugin.json` 等仓库内描述未触碰。
- 仓库验证：工作区 `npm run lint`（eslint . --max-warnings 0）退出码 0。
- 引入来源：未定位（排查过程见 design.md「引入来源（源单）」节）。

### 未验证 / 不在本单范围

- 宿主插件列表 UI 是否立即刷新简介：宿主行为，未测量（design.md 风险与边界已说明）。
- 多机/他人环境的市场注册文件：不在本单范围。

### 阻塞项

无。

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-21T16:18:47.159Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261221-007 · b907239fe12836e2672cdb3bbf240569671247f6 · `npm run lint` · 通过（退出码 0）

## 合回后复验

依赖清单和锁文件无变更，无需安装。

关联用例尚未运行。

完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261221-007/1797869926983-162dd6ed`。
