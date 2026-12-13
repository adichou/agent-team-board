# BUG-20261019-001 插件安装缓存混入源仓库开发看板 data 与 runtime 数据

- 状态：accepted（已接受）
- 归属：独立 Bug（引入来源见 design.md）
- 引入来源：未定位（排查过程见 design.md「引入来源」节）
- 创建：2026-10-19T00:46:48.167Z
- 本轮修订：2026-12-14（完善轮：按 npm 交付切换后的现状复核并落定处置）

## 问题现象

在宿主里安装 agent-team-board 插件后，插件安装缓存中出现了开发本产品时使用的看板数据（条目文档、状态、锁、执行账本等）。这些数据属于源仓库项目，不应作为插件内容进入安装缓存。当时确认的两个宿主缓存：

- Codex：`~/.codex/plugins/cache/personal/agent-team-board/0.3.15/`（真实副本）
- ZCode：`~/.zcode/cli/plugins/cache/personal/agent-team-board/0.1.0/`（本身是指向开发仓库的符号链接）

**2026-12-14 现状**：问题在本机已不再成立。个人市场源已改指向 npm 全局安装目录（2026-12-11），两个宿主的缓存都已按新来源重建，旧污染副本已删除。核实结果见下文「现状复核」。

### 登记时证据（2026-10-19，Codex 0.3.15，对比源仓库逐字节核对）

- 缓存 `data/` 共 1,935 个文件，约 16.8 MB；其中 1,931 个与源仓库同路径文件逐字节一致，其余 4 个内容不同，无缓存独有文件。
- 缓存 `runtime/` 共 12,431 个文件，约 124 MB；其中 12,422 个与源仓库逐字节一致，8 个内容不同，1 个为缓存独有文件。
- 缓存自带 Git 索引：`data/` 有 1,918 个受跟踪文件，`runtime/` 无受跟踪文件；`.gitignore` 已包含 `agent-team-board/runtime/`。
- `runtime/` 中包含状态、设置、执行账本等真实历史记录，不只是初始化产生的空目录。

### 复查证据（2026-11-24 修订：两个宿主的形态不同）

先说结论：真正被复制出来、占空间并带出开发数据的只有 Codex 这一份。ZCode 那边没有副本，它的「缓存」路径本身就是一条指向开发仓库的链接。

**Codex —— 真实副本**

- 路径 `~/.codex/plugins/cache/personal/agent-team-board/0.3.15` 是真实目录，建立于 2026-10-13；2026-11-24 实测约 1.2 GB。
- 含 `.git/`、`node_modules/` 和 `agent-team-board/`（看板数据目录）：安装时把插件源目录整目录复制了一份。`.gitignore` / `.zcodeignore` 列出的路径同样在副本里，说明复制不读忽略文件。

**ZCode —— 链接，不是副本**

- 路径 `~/.zcode/cli/plugins/cache/personal/agent-team-board/0.1.0` 本身是符号链接，目标当时是开发仓库 `/Users/adichou/Documents/src/agent-team-board`。建立于 2026-08-29 22:41。
- 顺着这个路径看到的 `.git/`、`node_modules/`、`coverage/`、`agent-team-board/` 都是开发仓库自己的内容。没有第二份拷贝，也不额外占空间。
- 另一面：ZCode 里「已安装」的插件就是开发仓库的工作区，包括未提交的改动——技能、命令和钩子都直接读工作区里的文件。

> **更正说明**：本条目 2026-11-24 分析轮的初版把两个宿主都写成「整目录原样复制进缓存」，并给出「ZCode 侧看板数据约 1.3 GB、缓存自带 Git 索引」等复查证据。这些对 ZCode 不成立：它们都是顺着链接量到的开发仓库本身。上文按实测更正；登记时针对 Codex 的证据不受影响。

### 带入机制（2026-11-24 修订；2026-12-14 补现状）

登记时的链路（问题成因）：

1. 个人插件市场的注册文件 `/Users/adichou/plugins/marketplace.json` 把本插件的源声明为 `./agent-team-board`。
2. `/Users/adichou/plugins/agent-team-board` 当时是指向源仓库的符号链接（2026-08-29 建立，2026-12-11 改指 npm 安装目录）。
3. 宿主安装时对插件源的处理因宿主而异：
   - ZCode：安装结果是一条链接，缓存路径直接指向插件源目录，没有发生复制；
   - Codex：把插件源目录整个复制进版本化缓存目录，不读 `.gitignore` / `.zcodeignore`，也不区分文件是否被 Git 跟踪。
4. 因此当时 Codex 副本里两类目录都进入：`data/` 是 Git 跟踪内容；`runtime/` 是非 Git、已被忽略文件列出的本地数据（忽略文件对整目录复制无效）。
5. 当时的 `atb pack` 打包命令虽有排除口径，但市场源从未指向打包产物，安装链路完全绕过了它。

现状链路（2026-12-14 核实）：

1. `marketplace.json` 的 source 声明未变（仍为 `./agent-team-board`），但该路径现在指向 npm 全局安装目录 `/usr/local/lib/node_modules/agent-team-board`（2026-12-11 10:05 变更）。这个目录由 npm 包安装产生，按 `package.json` 的 `files` 白名单收录文件，不含看板数据 `agent-team-board/`、不含 `.git/`。
2. ZCode 缓存 `~/.zcode/cli/plugins/cache/personal/agent-team-board/2.0.0` 是指向 npm 安装目录的符号链接（2026-12-11 10:18 建立）；旧 `0.1.0` 链接已不在。
3. Codex 缓存 `~/.codex/plugins/cache/personal/agent-team-board/2.0.0` 是宿主按其复制语义重建的真实目录（2026-12-12 17:30 更新），内容与 npm 安装目录一致，无 `agent-team-board/`、无 `.git/`；旧 `0.3.15` 副本（约 1.2 GB，含看板数据）已不在。

### 现状复核（2026-12-14，本机实测）

| 核对点 | 结果 |
| --- | --- |
| `/Users/adichou/plugins/agent-team-board` | 符号链接 → `/usr/local/lib/node_modules/agent-team-board`（2026-12-11 10:05 起） |
| npm 安装目录内容 | bin、scripts、skills、commands、hooks、三宿主清单、文档与 package.json；无 `agent-team-board/` 目录，无 `.git/` |
| ZCode 缓存 `2.0.0` | 符号链接 → npm 安装目录；旧 `0.1.0` 链接已不存在 |
| Codex 缓存 `2.0.0` | 真实目录（复制语义重建），顶层内容与 npm 安装目录一致；无 `agent-team-board/`、无 `.git/`；旧 `0.3.15` 已不存在 |
| 仓库侧使能 | REQ-20261126-001（2026-12-01 完成）交付改为 npm 包：`package.json` `files` 白名单不含看板数据；`atb pack` 命令与 `scripts/lib/plugin-pack.mjs` 已删除 |

### 后果（登记时成立；现状已消除）

- Codex：副本无谓膨胀（登记时约 141 MB / 14,366 个文件，2026-11-24 约 1.2 GB）；开发过程记录（条目文档、状态、锁、执行账本）随插件进入宿主缓存，混淆插件资源与项目数据的边界，并可能随插件分发扩散。→ 旧副本已删除，新缓存不再含看板数据。
- ZCode：「已安装插件」直接指向某个目录，目录内容即时生效。→ 现指向 npm 安装目录：插件内容随 npm 发版更新，开发工作区的未提交改动不再直接暴露给宿主。

## 复现步骤

以下步骤在**登记时的环境**成立（2026-10-19 记录，2026-11-24 复核）。2026-12-14 起环境已按修复路径变更（市场源改指 npm 目录、宿主缓存重建），本组步骤不再复现问题，保留作为缺陷成因的过程记录。

1. 准备环境与数据：macOS 本机；源仓库开发目录 `/Users/adichou/Documents/src/agent-team-board`，其中已有真实开发看板数据（`agent-team-board/data/` 与 `agent-team-board/runtime/`）；个人插件市场的登记在 `/Users/adichou/plugins`——`marketplace.json` 中本插件 source 为 `./agent-team-board`，而 `/Users/adichou/plugins/agent-team-board` 是指向源仓库的符号链接。
2. 从实际入口执行操作：在宿主的插件管理中安装或更新 agent-team-board（个人市场来源）。
3. 记录出现问题的位置及结果（按宿主分别查看）：
   - Codex：`~/.codex/plugins/cache/personal/agent-team-board/<版本>/` 是真实副本，可见 `agent-team-board/data/`（条目文档、`requirements/`、`bugs/`）与 `agent-team-board/runtime/`（`status/`、`.locks/`、`config.json`、执行账本等），并含 `.git/`、`node_modules/` 等整仓内容；`.gitignore` / `.zcodeignore` 列出的路径同样存在（复制不读忽略文件）。
   - ZCode：`~/.zcode/cli/plugins/cache/personal/agent-team-board/<版本>` 本身是指向源仓库的符号链接（`ls -ld` 可见），安装路径下看到的就是开发仓库工作区。
4. 稳定性与时序：Codex 副本是当次复制时点插件源的快照，每次安装 / 更新都会重现，并随开发数据继续增长；ZCode 侧因是链接，内容与链接目标实时相同。

### 现状核验步骤（2026-12-14，确认问题不再成立）

1. `ls -ld /Users/adichou/plugins/agent-team-board`——确认指向 npm 全局安装目录而非开发仓库。
2. `ls /usr/local/lib/node_modules/agent-team-board/`——确认无 `agent-team-board/` 目录。
3. `ls -ld ~/.zcode/cli/plugins/cache/personal/agent-team-board/*`——确认是链接且指向 npm 安装目录。
4. `ls ~/.codex/plugins/cache/personal/agent-team-board/2.0.0/`——确认副本内容与 npm 安装目录一致，无 `agent-team-board/`、无 `.git/`。

## 预期行为

修复后，边界应当是：插件安装缓存只包含插件运行所需内容；开发本产品用的看板数据留在源仓库；被管理项目的看板数据落在各自项目根目录的 `agent-team-board/` 下。对其他项目的正常管理行为不变。原「验收标准」清单已逐项并入以下预期。

**修复路径落定（2026-12-14）**：本单按环境问题处置，仓库侧使能由 REQ-20261126-001 承担——分发改为 npm 包，`package.json` `files` 白名单不含看板数据，`atb pack` 命令删除；环境侧由人工把市场源改指 npm 安装目录并重建宿主缓存（2026-12-11 / 12-12 完成）。原候选方向「扩展 pack 支持原地刷新」随 `atb pack` 退役作废（见 design.md）。

### EXPECT-01 干净安装的插件缓存不携带开发看板数据

- 预期：插件源目录不含看板数据时，宿主按其安装方式（链接或整目录复制）完成安装后，缓存中不存在 `agent-team-board/data/` 与 `agent-team-board/runtime/` 的任何内容；插件运行所需内容（双宿主清单、`scripts/` 入口、`skills/`、`commands/`、`hooks/`、`package.json`）在缓存中可用。
- 落点：npm 包 `files` 白名单排除看板数据（REQ-20261126-001 SPEC-04）；包内不含 `agent-team-board/` 由其用例 SC-NPM-01 断言（`scripts/tests/bin/commands/plugin-publish-req-20261126-001.test.mjs` / `testNpmPackageFiles`）。
- 现状核验（2026-12-14）：npm 安装目录、ZCode 缓存、Codex 缓存均无 `agent-team-board/`（见「现状复核」表）——已满足。

### EXPECT-02 排除规则与实际分发方式匹配，不依赖 .gitignore

- 预期：排除发生在安装源形成之前（分发 / 打包环节），不依赖宿主不读取的忽略文件；分发过程对来源只读，不修改、不移动、不删除源仓库的开发看板数据。
- 落点：npm 打包按 `package.json` `files` 白名单收录，白名单机制不读 `.gitignore` / `.zcodeignore`，排除与忽略文件天然解耦；npm 安装到全局目录是复制解包，不改源仓库。
- 现状核验（2026-12-14）：源仓库 `agent-team-board/` 数据完好（本单文档即在其中修订）；npm 安装目录为独立副本——已满足。

### EXPECT-03 开发仓库与被管理项目的数据不受影响

- 预期：分发 / 安装环节不改动源仓库 `agent-team-board/` 的任何文件；用安装后的插件管理其他项目时，`atb init` 的看板数据落在被管理项目根目录的 `agent-team-board/`，不写入安装缓存或分发目录。
- 落点：npm 安装只写全局前缀目录；`atb init` 落点行为为既有正确行为（原 SC-PK-03 护栏已验证，该护栏文件随 `atb pack` 退役删除，行为本身未变）。
- 现状核验（2026-12-14）：本单文档在工作区内修订未受安装影响；插件 2.0.0 安装后持续管理本仓库看板（本完善轮即经看板派发）——已满足。

### EXPECT-04 既有缓存清理先核验独有数据（已执行，核验结果待确认）

- 预期：清理既有缓存前先与源仓库比对，确认缓存中没有「源仓库不存在」的独有有效数据；不得误删任何项目数据。
- 执行情况：旧 `Codex 0.3.15` 副本（含 `data/`、`runtime/` 看板数据与约 1.2 GB 整仓内容）与旧 ZCode `0.1.0` 链接已不存在（2026-12-14 核实）。复查时曾发现 0.3.15 缓存 `runtime/` 有 1 个独有文件，清理前须人工确认其内容与去留——该核验是否做过、文件内容是什么，现有留痕无法追溯。
- 待确认：若那份独有内容还有用，需从备份渠道找回；确认无用则本项闭环。除此之外缓存已回到干净状态。

### 界面展示

不涉及界面改动：本 Bug 的问题出在插件安装链路与本机市场配置，修复不触碰任何用户可见界面，无界面设计要求，也不提供 ui-demo.html 演示。

## 待确认事项（2026-12-14 更新）

原「本 Bug 定位二选一（环境问题 / 扩展 pack）」已被事实落定为环境问题路径：`atb pack` 已随 REQ-20261126-001 退役，「扩展 pack」选项消失；人工已于 2026-12-11 把市场源切到 npm 安装目录并重建宿主缓存。原「ZCode 对真实目录源是复制还是链接」已实测：ZCode 2.0.0 缓存是指向 npm 安装目录（真实目录）的符号链接，即链接安装；插件更新走 npm 发版后链接目标内容随之更新。当前仅剩：

- EXPECT-04 的独有文件核验结果无法追溯（见上）。
- 宿主对目录型市场源的安装行为属宿主机制，本仓库代码不改变该行为本身；本单结论（缓存是否干净）依赖「市场源指向 npm 安装目录」这一本机配置，若未来改回指向含看板数据的目录，问题会复现——复现判定步骤见「现状核验步骤」。

## 关联

- REQ-20261126-001：npm 单包交付（`files` 白名单、`atb pack` 退役）——本单仓库侧使能与排除口径承接方。
- REQ-20260916-007 / REQ-20261104-001：历史 `atb pack` 打包命令及其排除口径（命令已退役，留作成因与历史参考）。
- REQ-20261124-002：完善回执核验口径（护栏用例不登记、登记的用例必须为红灯、无红灯需声明）。
- BUG-20261211-004：ZCode 插件详情页钩子文件重复登记警告——在把插件来源切到 npm 目录的过程中发现，与本单同属 npm 切换后的插件安装链路问题。
- ZCode 官方 plugin-creator 技能文档（0.1.1）：本地市场的安装、更新模型与「不要编辑已安装缓存」的要求，见 design.md。
