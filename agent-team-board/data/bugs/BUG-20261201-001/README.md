# BUG-20261201-001 删除 hooks 目录下的 claud.josn

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-11-30T17:52:21.700Z
- 标题里的 `claud.josn` 是笔误，实际指 `hooks/claude.json`（人工在 2026-11-30 第 1 轮分析已确认）

## 问题现象

**用户报告**：Claude 插件清单里仍挂接着一份 Claude 专用的写入守卫配置（`.claude-plugin/plugin.json` 的 `hooks` 字段指向 `hooks/claude.json`），用户不需要它，希望删掉。

**已核实的事实（分析时对照代码）**：

- `hooks/claude.json` 由 REQ-20261126-001 引入，内容是两条 Claude Code 的 PreToolUse 钩子：文件写入（`Edit|Write`）和 Bash 命令各启动一次 `scripts/state-guard.mjs`。
- 这份配置和 Codex 的 `hooks/codex.json`、ZCode 的 `hooks/hooks.json` 作用相同，都是让宿主在 Agent 改文件、跑命令之前先过一遍看板守卫。区别只在宿主格式不同。
- 人工确认（第 1 轮作答）：删除后 Claude 不需要再执行这份守卫。

**后果**：用户在 Claude Code 里加载 ATB 插件时，会被这份多余的钩子配置要求信任和执行守卫；仓库里也要为一份不再需要的配置维护测试。

## 复现步骤

环境：本仓库 dev 分支，已安装依赖（`npm install`）。

1. 打开仓库根的 `hooks/` 目录，看到 `claude.json`、`codex.json`、`hooks.json` 三份配置。
2. 打开 `.claude-plugin/plugin.json`，看到 `"hooks": "./hooks/claude.json"`。
3. 在仓库根执行 `npm pack --json`，查看产出的文件清单，里面有 `hooks/claude.json`。

以上是修复前的状态。开发已在本条目分支上删除这两处（提交 104b4ff7），所以现在在条目工作区里照做会看到：`hooks/` 下只剩 `codex.json`、`hooks.json`，Claude 清单没有 `hooks` 字段，包内也没有 `hooks/claude.json`。

## 预期行为

### EXPECT-01 移除 Claude 专用配置

**正常流程**

- 操作：仓库删除 `hooks/claude.json`；`.claude-plugin/plugin.json` 删除 `hooks` 字段。
- 结果：`npm pack` 打出的发行包里不再有 `hooks/claude.json`，包内 Claude 清单没有 `hooks` 字段。
- 不改变的部分：
  - `.claude-plugin/plugin.json` 本身保留（Claude 插件仍然发布，技能和命令仍可用），`name`、`version` 不变。
  - `hooks/hooks.json`（ZCode）、`hooks/codex.json`（Codex）和共用脚本 `scripts/state-guard.mjs` 原样保留并在包内。
  - `package.json` 的 `files` 白名单不变（`hooks/`、`.claude-plugin` 仍在白名单内）。
- 验收条件：
  1. 打包成功（退出码 0）。
  2. 包内文件清单不含 `hooks/claude.json`。
  3. 包内 `.claude-plugin/plugin.json` 解析后没有 `hooks` 属性。
  4. 包内仍有 `hooks/hooks.json`、`hooks/codex.json`、`scripts/state-guard.mjs`。
  5. 全仓 lint（`npx eslint . --max-warnings 0`）0 错 0 警告；全量测试 `npm test` 通过。

**异常流程**

本单只删除一份静态配置和一处清单字段，没有运行时输入、网络请求、等待或重试路径，不涉及取消、超时、竞态和错误反馈。打包失败属于 REQ-20261126-001 的范围，这里只要求打包成功。

**待确认（不影响本单验收）**

Claude Code 会自动发现插件根下默认位置的 `hooks/hooks.json`。包内仍保留这份 ZCode 格式的配置（字段是 `type: "process"` 和 `${ZCODE_PLUGIN_ROOT}`），Claude Code 加载时是否会把它当钩子读、读到不认识的格式会不会报错，本次没有在 Claude Code 真机验证，查不到可靠依据。若真机上出现钩子加载报错，再另行登记。

### 界面设计

本单不涉及界面改动：删除的是插件配置文件和清单字段，看板网页和命令行输出均无变化，没有需要设计的控件、布局或状态反馈。

#### 界面展示

不涉及界面改动，不提供 ui-demo.html。
