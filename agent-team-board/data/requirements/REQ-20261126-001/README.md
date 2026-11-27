# REQ-20261126-001：通过一个 npm 包交付 ATB 与所有宿主插件

- 创建时间：2026-11-26T08:29:48.584Z
- 条目状态以看板为准。

## 背景

用户希望执行一次 npm 安装，就拿到 ATB 命令行、看板，以及 Codex、ZCode、Claude Code 的插件文件。新增宿主支持后，用户安装新版 ATB 即可获得新增宿主的插件文件。

2026-11-27 用户确认由 `npm pack` 统一打包、`npm install` 统一解包安装。这次答复取代了早期「npm 包加三个单独交付的插件产物」的分发方案。各宿主仍负责插件启用和钩子信任。

### 已核实的现状

以下来自仓库代码、本机配置、官方文档和实际执行，用来说明「现在发布要经过什么、卡在哪里」。它们是事实核对，不是用户意图。第 1 至 7 项由第 2 轮分析实测；本轮（第 3 轮）复核了其中的版本号与清单事实，并补了第 8、9 项。

**1. 本仓库是一个多宿主插件，用户侧要用的东西分四类。**（宿主指加载插件的 Agent 应用，这里是 ZCode、Codex、Claude Code。）

| 类别 | 仓库位置 | 宿主怎么用 |
| --- | --- | --- |
| 技能 | `skills/`（agent-team-board、litenvi-dev、litenvi-refine） | ZCode 清单 `.zcode-plugin/plugin.json` 与 Codex 清单 `.codex-plugin/plugin.json` 都声明 `skills: ./skills` |
| 命令 | `commands/`（req、bug、dev、board） | 只有 ZCode 清单声明 `commands: ./commands`；Codex 清单不声明命令 |
| 钩子 | `hooks/hooks.json`（ZCode，变量 `${ZCODE_PLUGIN_ROOT}`）、`hooks/codex.json`（Codex，变量 `$PLUGIN_ROOT`），各自三条 `PreToolUse`，都调用 `scripts/state-guard.mjs` | 两份清单各自声明 |
| 终端命令与看板服务 | `scripts/atb.mjs`（经 `package.json` 的 `bin` 成为 `atb` 命令）、`scripts/server.mjs`、`scripts/lib/`、`scripts/web/` | 技能和命令文档里都写 `node <插件根>/scripts/atb.mjs …` |

仓库里目前只有 ZCode 和 Codex 两份插件清单，没有 Claude Code 的清单和钩子配置。

**2. 现有打包命令 `atb pack <输出目录>` 只做「整仓拷贝加排除」。** 来自 REQ-20260916-007 和 REQ-20261104-001：把整个仓库拷到输出目录，不拷看板数据 `agent-team-board/`、`AGENTS.md`、`node_modules/`、`.git`、`scripts/tests/` 等；输出目录必须不存在或为空，不能原地刷新；不接收版本号，也不做安装验证。第 2 轮在分析工作区实跑一次：产物 169 个文件，约 8.5 MB。

**3. 打包产物离开开发仓库就跑不起来。** 在产物目录里执行 `node scripts/atb.mjs help` 和钩子脚本 `node scripts/state-guard.mjs file`，都在启动时报 `Cannot find package 'litenvi-node'`。原因是产物不带依赖：`package.json` 的运行依赖是 litenvi-node、cron-parser、diff、espree，其中 litenvi-node 写的是本机相对路径 `file:../litenvi-node`，开发仓库的 `node_modules/litenvi-node` 是指向 `/Users/adichou/Documents/src/litenvi-node` 的链接。看板服务 `scripts/server.mjs` 同样引用 litenvi-node（未单独运行）。

**4. 依赖的发布情况：npm 上的 litenvi-node 与本机源码不是同一份。** npm 公共仓库上的 `litenvi-node` 只有 0.1.0 一个正式版本，发布于 2026-11-23；本机源码版本号也是 0.1.0，但此后还有 2026-11-26 的提交和未提交改动。两者接口是否兼容没有核对。磁盘占用（2026-11-27 用 `du` 量本机已安装的目录，不含浏览器下载）：playwright-core 13 MB、playwright 4.9 MB、diff 968 KB、cron-parser 240 KB、espree 96 KB、litenvi-node 的 `scripts/` 1.0 MB；本仓库 `scripts/` 约 7.9 MB，其中网页文件 `scripts/web` 5.8 MB。

**5. 本机真实的安装链路没有经过 `atb pack`。** 个人插件市场 `/Users/adichou/plugins/marketplace.json` 把本插件的源写成 `./agent-team-board`，这是指向开发仓库 `/Users/adichou/Documents/src/agent-team-board` 的符号链接（2026-08-29 建立）。ZCode 的安装路径 `~/.zcode/cli/plugins/cache/personal/agent-team-board/0.3.15` 本身是指向开发仓库的链接；Codex 安装时把开发仓库整目录复制到 `~/.codex/plugins/cache/personal/agent-team-board/0.3.15`（含 `.git`、`node_modules`、看板数据），其中的 `node_modules/litenvi-node` 是指向本机 litenvi-node 源码的绝对路径链接。design.md 记录的「Codex 跳过全部三条守卫钩子（`failed to fingerprint plugin contents`）」就出在这条链接上；第 2 轮未重新运行 Codex `hooks/list`。

**6. 版本号分散，互不一致。** `.zcode-plugin/plugin.json` 与 `.codex-plugin/plugin.json` 都是 0.3.15；`package.json` 是 0.1.0；个人市场条目没有 `version` 字段；根 README 写的产品版本是 1.0.1。锁文件 `package-lock.json` 里版本号出现在两处：顶层 `version` 和 `packages[""].version`。

**7. 打包产物混着开发专用的内容。** 第 2 轮实跑的 `atb pack` 产物里有：开发本产品写测试用的技能 `.codex/skills/atb-test-writing`、`.trae/skills/atb-test-writing`；工作区配置 `.zcode/config.json` 与 `.vscode/settings.json`；`eslint.config.mjs`、`.npmrc`、`package-lock.json`；`AGENTS_en.md`（中文 `AGENTS.md` 被排除了，英文版却进了包）。REQ-20261104-001 曾把这些列为「待人工拍板是否排除」，至今未定。

**8. Claude Code 的插件格式（2026-11-27 查官方文档 code.claude.com/docs/en/plugins-reference 与 /hooks）。** 清单放在插件根的 `.claude-plugin/plugin.json`，只有 `name` 必填，`version` 是版本字符串；`skills/`（每个技能一个目录加 `SKILL.md`）、`commands/`（平铺的 Markdown 命令文件）、`hooks/hooks.json` 都按默认位置自动发现。钩子配置里每个处理器是 `type: "command"` 加一条命令字符串，`timeout` 单位是秒；`${CLAUDE_PLUGIN_ROOT}` 会展开成插件安装后的绝对路径。拦截用退出码 2，原因取标准错误输出。内置工具名是 `Edit`、`Write`、`Bash`。官方文档没有说明符号链接是否允许，也没有说明钩子信任步骤的具体形式——这两点需要在真实环境验收时确认。

**9. 自动化测试环境的边界（2026-11-27 实际执行）。** 本仓库的用例跑在 litenvi-node 的内存世界里：不启动真实进程、不联网，npm 由 litenvi-node 模拟。当前实际解析到的 litenvi-node 0.1.0 对 `npm pack`、从 `.tgz` 安装、安装依赖都是明确拒绝并且不产生文件。这直接决定了本单哪些行为能写成自动化用例，详见「自动化验收」。

## 痛点

开发仓库里的本地依赖链接在离开仓库后无法解析，已导致 Codex 跳过守卫钩子。现有 `atb pack` 产物也未进入 npm 安装链路。用户需要一个可从 npm 安装的版本，安装完成后就有 CLI、看板及所需插件文件。

## 规格

### 正常流程

#### SPEC-01 维护者用 npm 打包

- 维护者准备同一版本的 npm 包清单和三个宿主插件清单，从发布包目录运行标准 `npm pack`，得到一个 `.tgz`。
- 该安装包包含 CLI、看板及三个宿主的插件文件。分发入口使用 npm，独立的 `atb plugin publish` 命令退出本单验收范围。
- 维护者可用同一个安装包验证本地安装。正式 npm 包名仍待确认，正式发布由维护者执行。

#### SPEC-02 用户通过一次 npm 安装取得全部文件

- 用户运行 `npm install -g <包名>@<版本>`。安装本地交付包时，使用 `npm install -g <安装包路径>`。
- 在没有 ATB 和依赖源码仓库的环境中，安装完成后可执行 `atb help`，并按文档启动看板、访问首页。
- 同一次安装提供 Codex、ZCode、Claude Code 的插件文件。用户按各宿主的指引定位这些文件，从本机安装位置启用插件，并完成必要的钩子信任操作。安装和升级说明应提供能实际定位插件文件的方法。
- 用户安装新版 ATB 后，可在该版本的 npm 安装位置找到新增宿主的插件文件。已启用的宿主如何重新加载或更新按其指引处理。

#### SPEC-03 宿主插件可用

- 插件文件包括对应宿主的清单、钩子配置、技能、宿主支持的命令，以及守卫所需的运行文件。Codex、ZCode、Claude Code 均应能发现 ATB 技能，ZCode 与 Claude Code 提供适用的命令入口。
- 若宿主将插件文件复制到自己的目录，复制后的守卫仍能解析运行依赖。宿主加载到的插件树不得引用开发者本机源码，守卫所需文件须满足宿主的加载要求。
- 启用后，通过宿主工具调用验证持锁写入放行、无锁写入拦截。Codex 的验收还包括用 `hooks/list` 确认三条 ATB `PreToolUse` 钩子已加载，无插件内容指纹错误。

#### SPEC-04 文件范围和版本

- 收录 `package.json`、`bin/atb`、`scripts/` 中的运行文件（包含 `scripts/web/`）、三个宿主的插件文件、用户文档以及所引用的截图。用户文档范围为中英文 README、CHANGELOG、FEATURES、DESIGN 和 LICENSE。
- 排除看板数据、测试和测试辅助文件、开发技能、工作区专用配置、`AGENTS` 各语言版本及 Git 元数据。
- 安装包的版本与三个宿主插件清单的版本一致。构建使用的 npm 锁文件保留在构建或仓库侧，最终安装包内容按 npm 的文件收录规则核对。
- 运行依赖使用安装环境可解析的来源。发布清单中的运行依赖须可在没有开发者相邻源码目录的环境中解析。

#### SPEC-05 删除旧的目录导出和安装命令

- 用户确认目前没有调用方依赖 `atb pack`。统一 npm 包交付时一并删除 `atb pack` 的 CLI 入口和专用目录导出实现。
- 删除整个旧 `atb cli` 命令分支，包括 `install`、`uninstall`、`status` 的退役提示和专用处理函数。
- CLI 帮助和当前使用文档移除旧用法。发布、安装和卸载指引统一使用 `npm pack`、`npm install` 与 `npm uninstall`。
- 执行这些旧命令按 CLI 既有的未知命令行为退出，原有目录、文件和链接保持原样。

### 异常流程

- 必需文件缺失、版本不一致、依赖无法解析或安装后的入口无法运行时，发布验证失败并指出具体原因。
- 宿主加载路径无效、钩子未启用或有依赖无法解析时，验收应能区分故障发生在插件发现、启用还是执行环节。

### 自动化验收

2026-11-28 用户确认先自动化验收打包结果。检查发布包的文件清单，以及包内清单的内容。核对 CLI 入口指向存在的文件、看板和三个宿主的插件文件齐全、版本一致，运行依赖声明没有指向开发机的本地路径。由 `litenvi-node` 的 REQ-20261127-001 提供模拟 `npm pack` 和可检查的输出。

第一阶段通过的条件是 SC-NPM-01 至 SC-NPM-05 全部通过：用例还要验证旧命令进入未知命令分支，且没有目录或链接副作用。一次 npm 安装后取得所有文件仍是交付目标。安装与启动、升级以及各宿主实际加载放到后续自动化验证。安装测试可评估使用隔离磁盘临时目录和标准 npm，人工操作不作为替代验收。

随着 `atb pack` 退役，旧命令的原地刷新退出交付范围。BUG-20261019-001 涉及的旧缓存清理仍独立跟踪。
