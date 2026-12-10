# BUG-20261019-001 插件安装缓存混入源仓库开发看板 data 与 runtime 数据

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-10-19T00:46:48.167Z

## 问题现象

在宿主里安装 agent-team-board 插件后，插件安装缓存中出现了开发本产品时使用的看板数据（条目文档、状态、锁、执行账本等）。这些数据属于源仓库项目，不应作为插件内容进入安装缓存。已确认的两个宿主缓存：

- Codex：`~/.codex/plugins/cache/personal/agent-team-board/0.3.15/`（真实副本）
- ZCode：`~/.zcode/cli/plugins/cache/personal/agent-team-board/0.1.0/`（本身是指向开发仓库的符号链接）

### 登记时证据（2026-10-19，Codex 0.3.15，对比源仓库逐字节核对）

- 缓存 `data/` 共 1,935 个文件，约 16.8 MB；其中 1,931 个与源仓库同路径文件逐字节一致，其余 4 个内容不同，无缓存独有文件。
- 缓存 `runtime/` 共 12,431 个文件，约 124 MB；其中 12,422 个与源仓库逐字节一致，8 个内容不同，1 个为缓存独有文件。
- 缓存自带 Git 索引：`data/` 有 1,918 个受跟踪文件，`runtime/` 无受跟踪文件；`.gitignore` 已包含 `agent-team-board/runtime/`。
- `runtime/` 中包含状态、设置、执行账本等真实历史记录，不只是初始化产生的空目录。

### 复查证据（2026-11-24 修订：两个宿主的形态不同）

先说结论：真正被复制出来、占空间并带出开发数据的只有 Codex 这一份。ZCode 那边没有副本，它的「缓存」路径本身就是一条指向开发仓库的链接。

**Codex —— 真实副本**

- 路径 `~/.codex/plugins/cache/personal/agent-team-board/0.3.15` 是真实目录，建立于 2026-10-13；2026-11-24 实测约 1.2 GB。
- 含 `.git/`、`node_modules/` 和 `agent-team-board/`（看板数据目录）：安装时把开发仓库整目录复制了一份。`.gitignore` / `.zcodeignore` 列出的路径同样在副本里，说明复制不读忽略文件。

**ZCode —— 链接，不是副本**

- 路径 `~/.zcode/cli/plugins/cache/personal/agent-team-board/0.1.0` 本身是符号链接，目标就是开发仓库 `/Users/adichou/Documents/src/agent-team-board`。建立于 2026-08-29 22:41，与 `installed_plugins.json` 记录的安装时间一致。
- 顺着这个路径看到的 `.git/`、`node_modules/`、`coverage/`、`agent-team-board/` 都是开发仓库自己的内容。没有第二份拷贝，也不额外占空间。
- 另一面：ZCode 里「已安装」的插件就是开发仓库的工作区本身，包括未提交的改动——技能、命令和钩子都直接读工作区里的文件。

> **更正说明**：本条目 2026-11-24 分析轮的初版把两个宿主都写成「整目录原样复制进缓存」，并给出「ZCode 侧看板数据约 1.3 GB、缓存自带 Git 索引」等复查证据。这些对 ZCode 不成立：它们都是顺着链接量到的开发仓库本身。上文按实测更正；登记时针对 Codex 的证据不受影响。

### 带入机制（2026-11-24 修订）

1. 个人插件市场的注册文件 `/Users/adichou/plugins/marketplace.json` 把本插件的源声明为 `./agent-team-board`。
2. `/Users/adichou/plugins/agent-team-board` 是一个指向源仓库 `/Users/adichou/Documents/src/agent-team-board` 的**符号链接**，建立于 2026-08-29 16:19。
3. 宿主安装时对插件源的处理因宿主而异：
   - ZCode：安装结果是一条链接，缓存路径直接指向开发仓库，没有发生复制；
   - Codex：把插件源目录整个复制进版本化缓存目录，不读 `.gitignore` / `.zcodeignore`，也不区分文件是否被 Git 跟踪。
4. 因此 Codex 副本里两类目录都进入：`data/` 是 Git 跟踪内容（克隆或整目录复制都会带入）；`runtime/` 是非 Git、已被忽略文件列出的本地数据（仅因整目录复制带入，忽略文件对这种复制无效）。
5. `atb pack`（REQ-20260916-007）的产物已排除 `agent-team-board/`、`.git/`、`node_modules/` 等，但市场源从未指向 pack 产物，安装链路完全绕过了 pack。

### 为什么市场源是一条指向开发仓库的链接

仓库里没有记录当时的理由。下面标「事实」的是实测结果，标「推断」的是根据时间线做的分析。

事实（时间线）：

- 2026-08-29 16:19 建立链接；同日 21:30 写入 `marketplace.json`；22:41 在 ZCode 添加市场并安装。
- 开发仓库里最早的看板条目 REQ-20260829-001 也是这天建的。
- 2026-09-16 至 09-18 才做出 `atb pack`（REQ-20260916-007）。建立链接时，打包命令还不存在。

推断：

1. **当时只有这一种装法。** 官方要求市场根目录下放 `marketplace.json`，插件源是它旁边的一个目录。仓库在 `~/Documents/src` 下，用一条链接接到 `~/plugins/agent-team-board`，布局就合规了，仓库也不用搬。当时没有 pack，也就没有一个「干净目录」可以指。
2. **改完代码立即生效。** 按官方流程，改完源码要升版本号、刷新市场、点更新；用链接这些步骤都省了。这与本机 skills 的管理方式是同一思路：真身只有一份，其余都是软链接。

当时没觉得有问题：建立链接时，仓库里的看板数据最多只有一个条目，「插件目录里带着看板数据」几乎看不见。三个月后长到两万多个文件才成为问题。

### 后果

- Codex：副本无谓膨胀（登记时约 141 MB / 14,366 个文件，2026-11-24 约 1.2 GB）；开发过程记录（条目文档、状态、锁、执行账本）随插件进入宿主缓存，混淆插件资源与项目数据的边界，并可能随插件分发扩散。
- ZCode：没有额外副本，不占额外空间；但「已安装插件」就是开发工作区，未提交或未完成的改动会立即成为 ZCode 实际加载的插件内容。

### 待确认

- **本 Bug 的定位（二选一，待人工决定）**：
  - 当作环境问题：人工把市场源改指向干净目录、清掉 Codex 旧副本后关闭。仓库侧没有代码可改，也就没有红灯用例，按 REQ-20261124-002 的口径回执时需声明「本单没有红灯用例」。
  - 扩展 `atb pack`：把「pack 能刷新自己上次的产物目录」纳入本单，使其成为有红灯用例的开发项。
- ZCode 对「真实目录」形态的插件源是复制还是链接，未验证。这决定了换源之后是否还能保持改完即生效。
- 宿主对目录型市场源的安装行为属宿主机制，本仓库代码无法改变该行为本身；是否存在其他安装形态未逐一验证。
- 修复载体（市场源改指向 pack 产物、pack 支持刷新既有输出、缓存清理工具化等）属设计决策，见 design.md，待人工拍板。

## 复现步骤

1. 准备环境与数据：macOS 本机；源仓库开发目录 `/Users/adichou/Documents/src/agent-team-board`，其中已有真实开发看板数据（`agent-team-board/data/` 与 `agent-team-board/runtime/`）；个人插件市场的登记在 `/Users/adichou/plugins`——ZCode 侧 `~/.zcode/cli/plugins/known_marketplaces.json` 中 `personal` 市场的 source 为 directory `/Users/adichou/plugins`，`/Users/adichou/plugins/marketplace.json` 中本插件 source 为 `./agent-team-board`，而 `/Users/adichou/plugins/agent-team-board` 是指向源仓库的符号链接。
2. 从实际入口执行操作：在宿主的插件管理中安装或更新 agent-team-board（个人市场来源）。
3. 记录出现问题的位置及结果（按宿主分别查看）：
   - Codex：`~/.codex/plugins/cache/personal/agent-team-board/<版本>/` 是真实副本，可见 `agent-team-board/data/`（条目文档、`requirements/`、`bugs/`）与 `agent-team-board/runtime/`（`status/`、`.locks/`、`config.json`、执行账本等），并含 `.git/`、`node_modules/` 等整仓内容；`.gitignore` / `.zcodeignore` 列出的路径同样存在（复制不读忽略文件）。
   - ZCode：`~/.zcode/cli/plugins/cache/personal/agent-team-board/<版本>` 本身是指向源仓库的符号链接（`ls -ld` 可见），安装路径下看到的就是开发仓库工作区。
4. 稳定性与时序：Codex 副本是当次复制时点开发工作区的快照，每次安装 / 更新都会重现，并随开发数据继续增长；ZCode 侧因是链接，内容与开发仓库实时相同。

## 预期行为

修复后，边界应当是：插件安装缓存只包含插件运行所需内容；开发本产品用的看板数据留在源仓库；被管理项目的看板数据落在各自项目根目录的 `agent-team-board/` 下。对其他项目的正常管理行为不变。原「验收标准」清单已逐项并入以下预期。

### EXPECT-01 干净安装的插件缓存不携带开发看板数据

- 正常流程：在插件根（源目录）包含开发看板数据（`agent-team-board/data/` 与 `agent-team-board/runtime/`）的场景下，经仓库分发流程产出安装源，宿主按其安装方式（对安装源整目录复制）完成干净安装后，缓存中不存在 `agent-team-board/data/` 与 `agent-team-board/runtime/` 的任何内容（条目文档、状态、锁、账本、config 均不得出现）；插件运行所需内容在缓存中可用（双宿主清单 `.zcode-plugin/` / `.codex-plugin/`、`scripts/` 入口、`skills/`、`commands/`、`hooks/`、`package.json`）。
- 可观察判定：对安装缓存做目录枚举，`agent-team-board` 路径不存在；分发命令的排除报告（如 `atb pack` 的「排除：」清单）能观察到 `agent-team-board` 被显式排除。ZCode 侧先看安装路径本身是不是链接：无论它是链接还是副本，其最终指向的目录里都不得出现 `agent-team-board`（2026-11-24 修订补充）。
- 当前可执行载体：`atb pack <输出目录>`（REQ-20260916-007 既有的分发命令）产物作为安装源；黑盒用例 SC-PK-01 按宿主「整目录复制」语义模拟安装验证（见 test-cases.md）。

### EXPECT-02 排除规则与实际分发方式匹配，不依赖 .gitignore

- 正常流程：实际安装方式是「对安装源整目录复制」，不读 Git 元数据、不读忽略文件，因此排除必须发生在安装源形成之前（分发 / 打包环节）；当 `.gitignore` 与 `.zcodeignore` 都不包含 `agent-team-board/` 相关条目时，分发产物仍不得包含该目录（排除与忽略文件解耦）。
- 异常与边界：不得以「补写 .gitignore」作为修复——`runtime/` 本就被 `.gitignore` 列出仍进入了缓存，忽略文件对整目录复制无效；分发过程对源目录只读，不修改、不移动、不删除源仓库的开发看板数据。
- 可观察判定：忽略文件不含相关条目的源树打包后，产物无 `agent-team-board/`，且产物内忽略文件内容与源保持一致（未被读取改写）；黑盒用例 SC-PK-02。

### EXPECT-03 开发仓库与被管理项目的数据不受影响

- 正常流程：分发 / 安装环节不改动源仓库 `agent-team-board/` 的任何文件（排除是复制侧过滤，不是删除）；用安装后的插件管理其他项目时，`atb init` 的看板数据落在**被管理项目根目录**的 `agent-team-board/`（`data/requirements`、`data/bugs`、`runtime/status`、`runtime/.locks`、`runtime/config.json`），不写入安装缓存或分发目录；已有被管理项目的数据不受影响。
- 可观察判定：初始化后枚举被管理项目根与安装缓存，数据只出现在前者；源仓库开发数据内容逐字节不变；黑盒用例 SC-PK-03。

### EXPECT-04 既有缓存清理先核验独有数据（是否纳入修复待确认）

- 若修复包含清理既有缓存：清理前必须先与源仓库比对，确认缓存中没有「源仓库不存在」的独有有效数据（登记时已核查到 Codex 0.3.15 缓存 `runtime/` 有 1 个独有文件，清理前须人工确认其内容与去留）；不得误删任何项目数据；缓存按 EXPECT-01 重建后应回到干净状态。
- 范围待确认：缓存清理是人工操作还是工具化（工具化则需实现上述「独有数据比对 + 不误删」行为并配套用例）由设计与人工拍板，本轮分析不预设、不实现。

### 界面展示

不涉及界面改动：本 Bug 的问题出在插件安装链路与本机市场配置，修复不触碰任何用户可见界面，无界面设计要求，也不提供 ui-demo.html 演示。

## 关联

- REQ-20260916-007：`atb pack` 打包命令及其分发排除口径。
- REQ-20261124-002：完善回执核验口径（护栏用例不登记、登记的用例必须为红灯、无红灯需声明）。
- ZCode 官方 plugin-creator 技能文档（0.1.1）：本地市场的安装、更新模型与「不要编辑已安装缓存」的要求，见 design.md。
