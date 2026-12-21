## 概览

- 关联提交：1 条（其中纯报告留痕 0 条不计入本报告）
- 开发变更文件：2 个
- 变更行数：无变更

## 配置变更

- 本轮无

## 测试用例变更

- 用例总数：无法统计——test-cases.md（或 testcase.md）无登记引用（code-ref-js），无法确定本条目登记用例
- 本轮无

## 公开接口变更

- 本轮无

## 需求说明文档变更

- 04645e4 doc: codex 的 marketplace.json 的描述中关于端口描述有误 BUG-20261221-007
  - `agent-team-board/data/bugs/BUG-20261221-007/README.md`（修改文件）：行 +54 −5
    - + - 状态：accepted（已接受）
    - + - 引入来源：未定位（排查过程见 design.md「引入来源」节）
    - + - 本轮修订：2026-12-21（完善轮：核实现行端口口径并落定修复方案）
    - + ## 问题现象
    - + 本机个人插件市场给 agent-team-board 写的插件简介里，把 Status Board 网页看板说成「端口 7736」。这个数字是老版本的缺省端口，现行缺省端口是 8888（源码启动的 beta 模式为 7777）。用户在宿主的插件市场/插件列表里看到这段简介时，会被引导去错误的地址打开看板。
    - + 登记时核实，同样的过时描述存在于**两份**市场注册文件（内容逐字一致）：
    - + 
    - + - `/Users/adichou/plugins/marketplace.json`（2026-08-29 写入，Codex 侧个人市场「personal」的注册文件）
    - + - `~/.zcode/cli/plugins/marketplaces/personal/marketplace.json`（2026-12-11 建立，ZCode 侧同一市场的注册副本）
    - + 
    - + 两份文件中 agent-team-board 的 description 均为：
    - + 
    - + > 智能体团队看板：需求与 Bug 的文件化管理、Agent TDD 开发流程、人工确认守卫与本地 Status Board 网页看板（端口 7736）。
    - + 
    - + 而仓库内各处描述都是对的，不随本 Bug 改动：
    - + 
    - + - `.codex-plugin/plugin.json` 的 longDescription 写的是「本地端口 8888」（正确）；
    - + - `.zcode-plugin/plugin.json` 的 description 不提端口号；
    - + - README.md / GUIDE.md 引导打开 `http://127.0.0.1:8888`。
    - + 
    - + 1. 准备环境：本机（macOS）已安装 agent-team-board 插件，个人市场注册文件在上述两处路径。
    - + 2. 查看注册文件内容：`cat /Users/adichou/plugins/marketplace.json`，再 `cat ~/.zcode/cli/plugins/marketplaces/personal/marketplace.json`；两份文件的 description 都含「（端口 7736）」。
    - + 3. 对照实际行为：按仓库口径启动看板（安装后的 atb 命令 `serve`，或源码 `node scripts/atb.mjs serve`），看板打开在 `http://127.0.0.1:8888`（源码启动为 7777），`GET /api/health` 返回的端口与 7736 不符——简介与事实对不上，问题确认。
    - + ## 预期行为
    - + 
    - + ### EXPECT-01 描述不再携带过时端口
    - + 
    - + 两份市场注册文件中 agent-team-board 的 description 都不再出现「7736」。推荐文案（与 `.zcode-plugin/plugin.json` 的表述风格一致，不写死端口号，避免端口再演进时描述再次过时）：
    - + 
    - + > 智能体团队看板：需求与 Bug 的文件化管理、Agent TDD 开发流程、人工确认守卫与本地 Status Board 网页看板。
    - + 
    - + 备选口径：保留端口提示但写成「（默认端口 8888）」——信息更直观，但源码启动的 beta 缺省 7777 与 `--port` / `ATB_PORT` 覆盖都会让固定数字再次失去意义，不推荐。
    - + 
    - + **验收**：两份文件的 description 均不含「7736」子串；采用推荐文案时与上文引文逐字一致。
    - + 
    - + ### EXPECT-02 注册信息其余字段不受影响
    - + 
    - + 修复只改 description 一处：两份文件的 `name`（personal / agent-team-board）、`source`（`./agent-team-board`）、`author`、`category`、`owner` 等其余字段保持原样，JSON 仍然合法。宿主按 source 安装插件的链路不变（该路径现指向 npm 全局安装目录 `/usr/local/lib/node_modules/agent-team-board`）。
    - + 
    - + **验收**：改前改后 diff 仅 description 一行；`node -e "JSON.parse(...)"` 两份文件均解析通过。
    - + 
    - + ### EXPECT-03 仓库侧清单与本 Bug 口径一致（不改仓库）
    - + 
    - + 本 Bug 的修复动作全部在仓库外的本机文件上，仓库源码、配置、文档均无改动。仓库侧现行描述已是正确口径，保持不动：`.codex-plugin/plugin.json`（本地端口 8888）、`.zcode-plugin/plugin.json`（不提端口）、README / GUIDE（8888）。今后若简介再提端口，必须与现行缺省端口口径一致：命令启动缺省 8888、源码启动（beta）缺省 7777、显式 `--port` 与环境变量 `ATB_PORT` 优先（REQ-20261206-002）。
    - + 
    - + **验收**：本轮修复不产生仓库内文件差异；`.codex-plugin/plugin.json` 的 8888 描述保持原样。
    - + 
    - + ### 界面设计
    - + 
    - + 不涉及界面改动——修复对象是市场注册文件里的简介文本，不改看板页面与任何控件。
    - + 
    - + #### 界面展示
    - + 
    - + 不涉及界面改动。
    - − - 状态：submitted（待人工接受）
    - − ## 现象
    - − （待补充）
    - − 1.
    - − ## 期望行为
  - `agent-team-board/data/bugs/BUG-20261221-007/design.md`（修改文件）：行 +47 −11
    - + 引入来源：未定位（排查过程如下）。
    - + 过时的「端口 7736」不是哪个需求或 Bug 单独把正确描述改错的，而是描述写死之后没跟着端口演进更新：
    - + 1. 市场注册文件 `/Users/adichou/plugins/marketplace.json` 建于 2026-08-29（文件 mtime），当时 Status Board 的缺省端口就是 7736，「（端口 7736）」在当时是正确的。
    - + 2. 缺省端口换成 8888 发生在 2026-09-12 之前：Git 历史里 `scripts/server.mjs` 最早出现 8888 的大批次提交为 6f2ead600（2026-09-12 合入，`DEFAULT_PORT = 8888`，其中 REQ-20260908-004 已按「`ATB_PORT` 环境变量 > 8888」恢复端口口径）；此后没有单独单据负责改市场简介这类仓库外文件。
    - + 3. 现行端口口径由 REQ-20260905-001 之后的发展与 REQ-20261206-002 固化：命令启动缺省 8888、源码启动（beta）缺省 7777、显式 `--port` 与环境变量 `ATB_PORT` 优先（`scripts/server.mjs`：`const PORT = Number(process.env.ATB_PORT) || (SERVER_MODE === 'beta' ? 7777 : 8888)`）。
    - + 4. 2026-12-11 ZCode 侧建立自己的市场注册副本（`~/.zcode/cli/plugins/marketplaces/personal/marketplace.json`，与 `/Users/adichou/plugins/marketplace.json` 逐字一致），把过时描述原样带了一份。两份都无人更新。
    - + 
    - + 引入编号核验：REQ-20260905-001（历史桌面壳需求，README 原文写 7736）经 `atb show` 核验真实存在（状态 done）；REQ-20261206-002 经条目目录核实存在。两者都不是「把描述改错」的单一引入单，故按规则归为「未定位（排查过程）」。
    - + 
    - + **直接原因**：市场注册文件的 description 是一段手工维护的静态文本，里面写死了当时的缺省端口号；端口演进（7736 → 8888/7777 双模式）只改仓库内代码与文档，没有任何机制覆盖仓库外的市场简介，于是简介停在了 2026-08-29。
    - + 
    - + **上下文调用链（谁读这个字段）**：
    - + 
    - + - 两个宿主（Codex、ZCode）在插件市场页/插件列表展示 marketplace.json 中各插件的 `description`；安装时按 `source`（`./agent-team-board`，现指向 npm 全局安装目录）取插件内容，与 description 无关。
    - + - 仓库内没有任何脚本生成或同步这两份文件（全仓检索无 marketplace 写出逻辑）；`.codex-plugin/plugin.json`、`.zcode-plugin/plugin.json` 是仓库内的宿主清单，各自描述已是正确口径，与市场注册文件互不联动。
    - + 
    - + **其他使用点核查（调用链反查结论）**：过时文本只存在于上述两份注册文件；仓库内（源码、清单、文档）检索不到把 7736 当作现行端口表述的残留——`scripts/state-guard.mjs` 的 `/(7736|8888)/` 正则是拦截规则里对两个历史/现行端口的 API 调用识别，属有意保留，不是过时描述，不在本单范围。
    - + 
    - + **修复动作（人工环境侧操作，一次性）**：把两份市场注册文件中 agent-team-board 的 description 里的「（端口 7736）」删掉，改为不写死端口的表述（推荐文案见 README EXPECT-01）。修复对象在本机用户目录、不属于任何工作区或仓库路径，按仓库边界由人工执行（先例：BUG-20261019-001 已确立「改 marketplace.json 属本机人工操作，不在本仓库代码与测试的可执行面内」）。
    - + 1. 编辑 `/Users/adichou/plugins/marketplace.json` 与 `~/.zcode/cli/plugins/marketplaces/personal/marketplace.json`：description 改为「智能体团队看板：需求与 Bug 的文件化管理、Agent TDD 开发流程、人工确认守卫与本地 Status Board 网页看板。」其余字段不动（EXPECT-02）。
    - + 2. 改后校验：两份文件 JSON 解析通过；description 不含「7736」；除该行外无其他差异。
    - + 3. 仓库侧不产生任何改动（EXPECT-03）；本单进入开发轮时无可执行代码改动，开发上报按「环境侧人工修复」口径留痕（同 BUG-20261019-001 的处置方式）。
    - + 
    - + **为什么不在仓库里加「描述一致性」自动校验**：两份文件在本机用户目录，路径依赖个人环境；把它写进仓库测试会在任何其他机器上失败（读不到文件），且文件本身没有规范来源（不是构建产物）。校验收益靠「简介不写死端口」这一文案约定即可达成，不引入机器依赖的测试。
    - + 
    - + **开源选型（REQ-20260909-015）**：本单无代码实现，不引入任何开源库，不创建 licenses.md。
    - + 
    - + 
    - + - **两份文件是独立副本**：内容当前逐字一致但无同步机制（inode 不同、mtime 不同）。只改一份会留下另一份的过时描述，验收按两份都改口径执行。
    - + - **宿主可能缓存简介**：改完注册文件后，宿主插件列表里的展示是否立即刷新取决于宿主实现，未测量；不影响注册文件本身的正确性。如需立即生效由人工决定是否重装插件，不属于本单验收。
    - + - **未来端口再演进**：推荐文案不写端口，天然免疫；若今后有人往简介里加回端口号，须按 EXPECT-03 的现行口径写，并接受它可能再次过时的风险。
    - + - **范围边界**：本单不改 `scripts/`、不改任何宿主清单、不触碰 `agent-team-board/data`、`runtime` 之外的看板数据；`state-guard.mjs` 的双端口正则不动。
    - + 
    - + ## 实施记录（2026-12-21，开发轮）
    - + 
    - + 开发轮（dev-9，run run-20261221-1324）进入时复核环境现状：**修复尚未执行**，两份市场注册文件的 description 仍是带「（端口 7736）」的过时文案（两份文件第 9–10 行，grep 核实）；两份文件 JSON 均解析通过（`JSON.parse` 核实）。仓库侧零改动：工作区 `atb/BUG-20261221-007` 上 `git status` 干净，EXPECT-03 的「本轮不产生仓库内差异」当前成立。
    - + 
    - + 按上文方案，这个编辑动作属人工环境侧操作（先例 BUG-20261019-001 口径），开发侧不代做、也不在 EXPECT-01 未达成时上报成功。已声明待人工决策（hold）：请人工选择——
    - + 
    - + 1. 人工按上文推荐文案直接编辑两份文件（只删「（端口 7736）」、其余字段不动），改完复工本单，开发轮复核后上报；或
    - + 2. 明确授权 AI 开发代为执行这一处编辑（授权范围仅这两份文件、仅 description 一行），复工后开发轮代改、复核并上报。
    - + 
    - + 决策与作答留痕见 `runtime/holds/decisions/BUG-20261221-007.md`（应用数据，本地留存）。
    - + 
    - + ### 本轮执行（2026-12-21，dev-15，run run-20261221-1330）
    - + 
    - + 复工后开发轮按人工授权（q1：授权 AI 开发代为执行，范围仅两份文件、仅 description 一行；q2：采用 EXPECT-01 推荐文案）完成修复：两份市场注册文件的 description 已逐字替换为推荐文案（删去「（端口 7736）」），其余字段不动。验收结果：两份文件 JSON 解析通过；description 均不含「7736」且与推荐文案逐字一致；`name`/`source`/`author`/`category`/`owner` 原样；两份文件仍逐字一致。仓库侧零改动（EXPECT-03 成立，工作区 `git status` 干净），`npm run lint` 退出码 0。
    - − 本 Bug 由哪个需求 / Bug 引入？登记时可暂空或写「未定位」，修复阶段必须归因（三选一，禁止编造）：
    - − - 引入来源：REQ-… / BUG-…（编号需经 `atb list` 核验真实存在）
    - − - 引入来源：未定位（排查过程：…）
    - − - （登记时暂空：尚未排查）
    - − **开源选型（REQ-20260909-015）**：动手自研前先评估是否有成熟、维护中的开源库，优先复用——以依赖方式引入
    - − （Node/Web 项目走 npm，Apple 平台走 SPM / CocoaPods），禁止复制开源库源码进项目仓库；仅当库无包分发渠道
    - − 且确需使用时才允许 vendor（内嵌源码），须在 licenses.md 标注复制范围与原因。License 只用开源友好白名单：
    - − MIT / Apache-2.0 / BSD-2-Clause / BSD-3-Clause / ISC / 0BSD / Unlicense；GPL / LGPL / AGPL / SSPL 等
    - − 强传染许可及 License 不明的库禁止引入。自研须写明理由（三选一）：引用了哪些库 / 无合适库的原因 /
    - − 引入成本高于自研的原因。引入开源库须在条目目录维护 licenses.md（库名 / 版本 / 引入方式 / License / 仓库地址），
    - − 未使用开源库的条目不创建该文件。
## 产品文档变更

- 本轮无

## 本次合回的文件

- `agent-team-board/data/bugs/BUG-20261221-007/README.md`
- `agent-team-board/data/bugs/BUG-20261221-007/design.md`

## 界面数据

```dev-changes-json
{"itemId":"BUG-20261221-007","commits":1,"excluded":0,"unreadable":[],"lineStats":{"added":0,"modified":0,"deleted":0},"timeline":[{"short":"04645e4","subject":"doc: codex 的 marketplace.json 的描述中关于端口描述有误 BUG-20261221-007","config":[],"tests":[],"api":[],"docs":[{"path":"agent-team-board/data/bugs/BUG-20261221-007/README.md","status":"M","lines":{"added":["- 状态：accepted（已接受）","- 引入来源：未定位（排查过程见 design.md「引入来源」节）","- 本轮修订：2026-12-21（完善轮：核实现行端口口径并落定修复方案）","## 问题现象","本机个人插件市场给 agent-team-board 写的插件简介里，把 Status Board 网页看板说成「端口 7736」。这个数字是老版本的缺省端口，现行缺省端口是 8888（源码启动的 beta 模式为 7777）。用户在宿主的插件市场/插件列表里看到这段简介时，会被引导去错误的地址打开看板。","登记时核实，同样的过时描述存在于**两份**市场注册文件（内容逐字一致）：","","- \u0060/Users/adichou/plugins/marketplace.json\u0060（2026-08-29 写入，Codex 侧个人市场「personal」的注册文件）","- \u0060~/.zcode/cli/plugins/marketplaces/personal/marketplace.json\u0060（2026-12-11 建立，ZCode 侧同一市场的注册副本）","","两份文件中 agent-team-board 的 description 均为：","","> 智能体团队看板：需求与 Bug 的文件化管理、Agent TDD 开发流程、人工确认守卫与本地 Status Board 网页看板（端口 7736）。","","而仓库内各处描述都是对的，不随本 Bug 改动：","","- \u0060.codex-plugin/plugin.json\u0060 的 longDescription 写的是「本地端口 8888」（正确）；","- \u0060.zcode-plugin/plugin.json\u0060 的 description 不提端口号；","- README.md / GUIDE.md 引导打开 \u0060http://127.0.0.1:8888\u0060。","","1. 准备环境：本机（macOS）已安装 agent-team-board 插件，个人市场注册文件在上述两处路径。","2. 查看注册文件内容：\u0060cat /Users/adichou/plugins/marketplace.json\u0060，再 \u0060cat ~/.zcode/cli/plugins/marketplaces/personal/marketplace.json\u0060；两份文件的 description 都含「（端口 7736）」。","3. 对照实际行为：按仓库口径启动看板（安装后的 atb 命令 \u0060serve\u0060，或源码 \u0060node scripts/atb.mjs serve\u0060），看板打开在 \u0060http://127.0.0.1:8888\u0060（源码启动为 7777），\u0060GET /api/health\u0060 返回的端口与 7736 不符——简介与事实对不上，问题确认。","## 预期行为","","### EXPECT-01 描述不再携带过时端口","","两份市场注册文件中 agent-team-board 的 description 都不再出现「7736」。推荐文案（与 \u0060.zcode-plugin/plugin.json\u0060 的表述风格一致，不写死端口号，避免端口再演进时描述再次过时）：","","> 智能体团队看板：需求与 Bug 的文件化管理、Agent TDD 开发流程、人工确认守卫与本地 Status Board 网页看板。","","备选口径：保留端口提示但写成「（默认端口 8888）」——信息更直观，但源码启动的 beta 缺省 7777 与 \u0060--port\u0060 / \u0060ATB_PORT\u0060 覆盖都会让固定数字再次失去意义，不推荐。","","**验收**：两份文件的 description 均不含「7736」子串；采用推荐文案时与上文引文逐字一致。","","### EXPECT-02 注册信息其余字段不受影响","","修复只改 description 一处：两份文件的 \u0060name\u0060（personal / agent-team-board）、\u0060source\u0060（\u0060./agent-team-board\u0060）、\u0060author\u0060、\u0060category\u0060、\u0060owner\u0060 等其余字段保持原样，JSON 仍然合法。宿主按 source 安装插件的链路不变（该路径现指向 npm 全局安装目录 \u0060/usr/local/lib/node_modules/agent-team-board\u0060）。","","**验收**：改前改后 diff 仅 description 一行；\u0060node -e \"JSON.parse(...)\"\u0060 两份文件均解析通过。","","### EXPECT-03 仓库侧清单与本 Bug 口径一致（不改仓库）","","本 Bug 的修复动作全部在仓库外的本机文件上，仓库源码、配置、文档均无改动。仓库侧现行描述已是正确口径，保持不动：\u0060.codex-plugin/plugin.json\u0060（本地端口 8888）、\u0060.zcode-plugin/plugin.json\u0060（不提端口）、README / GUIDE（8888）。今后若简介再提端口，必须与现行缺省端口口径一致：命令启动缺省 8888、源码启动（beta）缺省 7777、显式 \u0060--port\u0060 与环境变量 \u0060ATB_PORT\u0060 优先（REQ-20261206-002）。","","**验收**：本轮修复不产生仓库内文件差异；\u0060.codex-plugin/plugin.json\u0060 的 8888 描述保持原样。","","### 界面设计","","不涉及界面改动——修复对象是市场注册文件里的简介文本，不改看板页面与任何控件。","","#### 界面展示","","不涉及界面改动。"],"removed":["- 状态：submitted（待人工接受）","## 现象","（待补充）","1.","## 期望行为"],"addedOmitted":0,"removedOmitted":0,"hunks":[{"start":1,"rows":[{"k":"ctx","t":"# BUG-20261221-007 codex 的 marketplace.json 的描述中关于端口描述有误"},{"k":"ctx","t":""},{"k":"del","t":"- 状态：submitted（待人工接受）"},{"k":"add","t":"- 状态：accepted（已接受）"},{"k":"ctx","t":"- 归属：独立 Bug（引入来源见 design.md）"},{"k":"add","t":"- 引入来源：未定位（排查过程见 design.md「引入来源」节）"},{"k":"ctx","t":"- 创建：2026-12-21T00:43:58.338Z"},{"k":"add","t":"- 本轮修订：2026-12-21（完善轮：核实现行端口口径并落定修复方案）"},{"k":"ctx","t":""},{"k":"del","t":"## 现象"},{"k":"add","t":"## 问题现象"},{"k":"ctx","t":""},{"k":"del","t":"（待补充）"},{"k":"add","t":"本机个人插件市场给 agent-team-board 写的插件简介里，把 Status Board 网页看板说成「端口 7736」。这个数字是老版本的缺省端口，现行缺省端口是 8888（源码启动的 beta 模式为 7777）。用户在宿主的插件市场/插件列表里看到这段简介时，会被引导去错误的地址打开看板。"},{"k":"ctx","t":""},{"k":"add","t":"登记时核实，同样的过时描述存在于**两份**市场注册文件（内容逐字一致）："},{"k":"add","t":""},{"k":"add","t":"- \u0060/Users/adichou/plugins/marketplace.json\u0060（2026-08-29 写入，Codex 侧个人市场「personal」的注册文件）"},{"k":"add","t":"- \u0060~/.zcode/cli/plugins/marketplaces/personal/marketplace.json\u0060（2026-12-11 建立，ZCode 侧同一市场的注册副本）"},{"k":"add","t":""},{"k":"add","t":"两份文件中 agent-team-board 的 description 均为："},{"k":"add","t":""},{"k":"add","t":"> 智能体团队看板：需求与 Bug 的文件化管理、Agent TDD 开发流程、人工确认守卫与本地 Status Board 网页看板（端口 7736）。"},{"k":"add","t":""},{"k":"add","t":"而仓库内各处描述都是对的，不随本 Bug 改动："},{"k":"add","t":""},{"k":"add","t":"- \u0060.codex-plugin/plugin.json\u0060 的 longDescription 写的是「本地端口 8888」（正确）；"},{"k":"add","t":"- \u0060.zcode-plugin/plugin.json\u0060 的 description 不提端口号；"},{"k":"add","t":"- README.md / GUIDE.md 引导打开 \u0060http://127.0.0.1:8888\u0060。"},{"k":"add","t":""},{"k":"ctx","t":"## 复现步骤"},{"k":"ctx","t":""},{"k":"del","t":"1."},{"k":"add","t":"1. 准备环境：本机（macOS）已安装 agent-team-board 插件，个人市场注册文件在上述两处路径。"},{"k":"add","t":"2. 查看注册文件内容：\u0060cat /Users/adichou/plugins/marketplace.json\u0060，再 \u0060cat ~/.zcode/cli/plugins/marketplaces/personal/marketplace.json\u0060；两份文件的 description 都含「（端口 7736）」。"},{"k":"add","t":"3. 对照实际行为：按仓库口径启动看板（安装后的 atb 命令 \u0060serve\u0060，或源码 \u0060node scripts/atb.mjs serve\u0060），看板打开在 \u0060http://127.0.0.1:8888\u0060（源码启动为 7777），\u0060GET /api/health\u0060 返回的端口与 7736 不符——简介与事实对不上，问题确认。"},{"k":"ctx","t":""},{"k":"del","t":"## 期望行为"},{"k":"add","t":"## 预期行为"},{"k":"add","t":""},{"k":"add","t":"### EXPECT-01 描述不再携带过时端口"},{"k":"add","t":""},{"k":"add","t":"两份市场注册文件中 agent-team-board 的 description 都不再出现「7736」。推荐文案（与 \u0060.zcode-plugin/plugin.json\u0060 的表述风格一致，不写死端口号，避免端口再演进时描述再次过时）："},{"k":"add","t":""},{"k":"add","t":"> 智能体团队看板：需求与 Bug 的文件化管理、Agent TDD 开发流程、人工确认守卫与本地 Status Board 网页看板。"},{"k":"add","t":""},{"k":"add","t":"备选口径：保留端口提示但写成「（默认端口 8888）」——信息更直观，但源码启动的 beta 缺省 7777 与 \u0060--port\u0060 / \u0060ATB_PORT\u0060 覆盖都会让固定数字再次失去意义，不推荐。"},{"k":"add","t":""},{"k":"add","t":"**验收**：两份文件的 description 均不含「7736」子串；采用推荐文案时与上文引文逐字一致。"},{"k":"add","t":""},{"k":"add","t":"### EXPECT-02 注册信息其余字段不受影响"},{"k":"add","t":""},{"k":"add","t":"修复只改 description 一处：两份文件的 \u0060name\u0060（personal / agent-team-board）、\u0060source\u0060（\u0060./agent-team-board\u0060）、\u0060author\u0060、\u0060category\u0060、\u0060owner\u0060 等其余字段保持原样，JSON 仍然合法。宿主按 source 安装插件的链路不变（该路径现指向 npm 全局安装目录 \u0060/usr/local/lib/node_modules/agent-team-board\u0060）。"},{"k":"add","t":""},{"k":"add","t":"**验收**：改前改后 diff 仅 description 一行；\u0060node -e \"JSON.parse(...)\"\u0060 两份文件均解析通过。"},{"k":"add","t":""},{"k":"add","t":"### EXPECT-03 仓库侧清单与本 Bug 口径一致（不改仓库）"},{"k":"add","t":""},{"k":"add","t":"本 Bug 的修复动作全部在仓库外的本机文件上，仓库源码、配置、文档均无改动。仓库侧现行描述已是正确口径，保持不动：\u0060.codex-plugin/plugin.json\u0060（本地端口 8888）、\u0060.zcode-plugin/plugin.json\u0060（不提端口）、README / GUIDE（8888）。今后若简介再提端口，必须与现行缺省端口口径一致：命令启动缺省 8888、源码启动（beta）缺省 7777、显式 \u0060--port\u0060 与环境变量 \u0060ATB_PORT\u0060 优先（REQ-20261206-002）。"},{"k":"add","t":""},{"k":"add","t":"**验收**：本轮修复不产生仓库内文件差异；\u0060.codex-plugin/plugin.json\u0060 的 8888 描述保持原样。"},{"k":"add","t":""},{"k":"add","t":"### 界面设计"},{"k":"add","t":""},{"k":"add","t":"不涉及界面改动——修复对象是市场注册文件里的简介文本，不改看板页面与任何控件。"},{"k":"add","t":""},{"k":"add","t":"#### 界面展示"},{"k":"add","t":""},{"k":"add","t":"不涉及界面改动。"}]}]}},{"path":"agent-team-board/data/bugs/BUG-20261221-007/design.md","status":"M","lines":{"added":["引入来源：未定位（排查过程如下）。","过时的「端口 7736」不是哪个需求或 Bug 单独把正确描述改错的，而是描述写死之后没跟着端口演进更新：","1. 市场注册文件 \u0060/Users/adichou/plugins/marketplace.json\u0060 建于 2026-08-29（文件 mtime），当时 Status Board 的缺省端口就是 7736，「（端口 7736）」在当时是正确的。","2. 缺省端口换成 8888 发生在 2026-09-12 之前：Git 历史里 \u0060scripts/server.mjs\u0060 最早出现 8888 的大批次提交为 6f2ead600（2026-09-12 合入，\u0060DEFAULT_PORT = 8888\u0060，其中 REQ-20260908-004 已按「\u0060ATB_PORT\u0060 环境变量 > 8888」恢复端口口径）；此后没有单独单据负责改市场简介这类仓库外文件。","3. 现行端口口径由 REQ-20260905-001 之后的发展与 REQ-20261206-002 固化：命令启动缺省 8888、源码启动（beta）缺省 7777、显式 \u0060--port\u0060 与环境变量 \u0060ATB_PORT\u0060 优先（\u0060scripts/server.mjs\u0060：\u0060const PORT = Number(process.env.ATB_PORT) || (SERVER_MODE === 'beta' ? 7777 : 8888)\u0060）。","4. 2026-12-11 ZCode 侧建立自己的市场注册副本（\u0060~/.zcode/cli/plugins/marketplaces/personal/marketplace.json\u0060，与 \u0060/Users/adichou/plugins/marketplace.json\u0060 逐字一致），把过时描述原样带了一份。两份都无人更新。","","引入编号核验：REQ-20260905-001（历史桌面壳需求，README 原文写 7736）经 \u0060atb show\u0060 核验真实存在（状态 done）；REQ-20261206-002 经条目目录核实存在。两者都不是「把描述改错」的单一引入单，故按规则归为「未定位（排查过程）」。","","**直接原因**：市场注册文件的 description 是一段手工维护的静态文本，里面写死了当时的缺省端口号；端口演进（7736 → 8888/7777 双模式）只改仓库内代码与文档，没有任何机制覆盖仓库外的市场简介，于是简介停在了 2026-08-29。","","**上下文调用链（谁读这个字段）**：","","- 两个宿主（Codex、ZCode）在插件市场页/插件列表展示 marketplace.json 中各插件的 \u0060description\u0060；安装时按 \u0060source\u0060（\u0060./agent-team-board\u0060，现指向 npm 全局安装目录）取插件内容，与 description 无关。","- 仓库内没有任何脚本生成或同步这两份文件（全仓检索无 marketplace 写出逻辑）；\u0060.codex-plugin/plugin.json\u0060、\u0060.zcode-plugin/plugin.json\u0060 是仓库内的宿主清单，各自描述已是正确口径，与市场注册文件互不联动。","","**其他使用点核查（调用链反查结论）**：过时文本只存在于上述两份注册文件；仓库内（源码、清单、文档）检索不到把 7736 当作现行端口表述的残留——\u0060scripts/state-guard.mjs\u0060 的 \u0060/(7736|8888)/\u0060 正则是拦截规则里对两个历史/现行端口的 API 调用识别，属有意保留，不是过时描述，不在本单范围。","","**修复动作（人工环境侧操作，一次性）**：把两份市场注册文件中 agent-team-board 的 description 里的「（端口 7736）」删掉，改为不写死端口的表述（推荐文案见 README EXPECT-01）。修复对象在本机用户目录、不属于任何工作区或仓库路径，按仓库边界由人工执行（先例：BUG-20261019-001 已确立「改 marketplace.json 属本机人工操作，不在本仓库代码与测试的可执行面内」）。","1. 编辑 \u0060/Users/adichou/plugins/marketplace.json\u0060 与 \u0060~/.zcode/cli/plugins/marketplaces/personal/marketplace.json\u0060：description 改为「智能体团队看板：需求与 Bug 的文件化管理、Agent TDD 开发流程、人工确认守卫与本地 Status Board 网页看板。」其余字段不动（EXPECT-02）。","2. 改后校验：两份文件 JSON 解析通过；description 不含「7736」；除该行外无其他差异。","3. 仓库侧不产生任何改动（EXPECT-03）；本单进入开发轮时无可执行代码改动，开发上报按「环境侧人工修复」口径留痕（同 BUG-20261019-001 的处置方式）。","","**为什么不在仓库里加「描述一致性」自动校验**：两份文件在本机用户目录，路径依赖个人环境；把它写进仓库测试会在任何其他机器上失败（读不到文件），且文件本身没有规范来源（不是构建产物）。校验收益靠「简介不写死端口」这一文案约定即可达成，不引入机器依赖的测试。","","**开源选型（REQ-20260909-015）**：本单无代码实现，不引入任何开源库，不创建 licenses.md。","","","- **两份文件是独立副本**：内容当前逐字一致但无同步机制（inode 不同、mtime 不同）。只改一份会留下另一份的过时描述，验收按两份都改口径执行。","- **宿主可能缓存简介**：改完注册文件后，宿主插件列表里的展示是否立即刷新取决于宿主实现，未测量；不影响注册文件本身的正确性。如需立即生效由人工决定是否重装插件，不属于本单验收。","- **未来端口再演进**：推荐文案不写端口，天然免疫；若今后有人往简介里加回端口号，须按 EXPECT-03 的现行口径写，并接受它可能再次过时的风险。","- **范围边界**：本单不改 \u0060scripts/\u0060、不改任何宿主清单、不触碰 \u0060agent-team-board/data\u0060、\u0060runtime\u0060 之外的看板数据；\u0060state-guard.mjs\u0060 的双端口正则不动。","","## 实施记录（2026-12-21，开发轮）","","开发轮（dev-9，run run-20261221-1324）进入时复核环境现状：**修复尚未执行**，两份市场注册文件的 description 仍是带「（端口 7736）」的过时文案（两份文件第 9–10 行，grep 核实）；两份文件 JSON 均解析通过（\u0060JSON.parse\u0060 核实）。仓库侧零改动：工作区 \u0060atb/BUG-20261221-007\u0060 上 \u0060git status\u0060 干净，EXPECT-03 的「本轮不产生仓库内差异」当前成立。","","按上文方案，这个编辑动作属人工环境侧操作（先例 BUG-20261019-001 口径），开发侧不代做、也不在 EXPECT-01 未达成时上报成功。已声明待人工决策（hold）：请人工选择——","","1. 人工按上文推荐文案直接编辑两份文件（只删「（端口 7736）」、其余字段不动），改完复工本单，开发轮复核后上报；或","2. 明确授权 AI 开发代为执行这一处编辑（授权范围仅这两份文件、仅 description 一行），复工后开发轮代改、复核并上报。","","决策与作答留痕见 \u0060runtime/holds/decisions/BUG-20261221-007.md\u0060（应用数据，本地留存）。","","### 本轮执行（2026-12-21，dev-15，run run-20261221-1330）","","复工后开发轮按人工授权（q1：授权 AI 开发代为执行，范围仅两份文件、仅 description 一行；q2：采用 EXPECT-01 推荐文案）完成修复：两份市场注册文件的 description 已逐字替换为推荐文案（删去「（端口 7736）」），其余字段不动。验收结果：两份文件 JSON 解析通过；description 均不含「7736」且与推荐文案逐字一致；\u0060name\u0060/\u0060source\u0060/\u0060author\u0060/\u0060category\u0060/\u0060owner\u0060 原样；两份文件仍逐字一致。仓库侧零改动（EXPECT-03 成立，工作区 \u0060git status\u0060 干净），\u0060npm run lint\u0060 退出码 0。"],"removed":["本 Bug 由哪个需求 / Bug 引入？登记时可暂空或写「未定位」，修复阶段必须归因（三选一，禁止编造）：","- 引入来源：REQ-… / BUG-…（编号需经 \u0060atb list\u0060 核验真实存在）","- 引入来源：未定位（排查过程：…）","- （登记时暂空：尚未排查）","**开源选型（REQ-20260909-015）**：动手自研前先评估是否有成熟、维护中的开源库，优先复用——以依赖方式引入","（Node/Web 项目走 npm，Apple 平台走 SPM / CocoaPods），禁止复制开源库源码进项目仓库；仅当库无包分发渠道","且确需使用时才允许 vendor（内嵌源码），须在 licenses.md 标注复制范围与原因。License 只用开源友好白名单：","MIT / Apache-2.0 / BSD-2-Clause / BSD-3-Clause / ISC / 0BSD / Unlicense；GPL / LGPL / AGPL / SSPL 等","强传染许可及 License 不明的库禁止引入。自研须写明理由（三选一）：引用了哪些库 / 无合适库的原因 /","引入成本高于自研的原因。引入开源库须在条目目录维护 licenses.md（库名 / 版本 / 引入方式 / License / 仓库地址），","未使用开源库的条目不创建该文件。"],"addedOmitted":0,"removedOmitted":0,"hunks":[{"start":4,"rows":[{"k":"ctx","t":""},{"k":"ctx","t":"## 引入来源（源单）"},{"k":"ctx","t":""},{"k":"del","t":"本 Bug 由哪个需求 / Bug 引入？登记时可暂空或写「未定位」，修复阶段必须归因（三选一，禁止编造）："},{"k":"add","t":"引入来源：未定位（排查过程如下）。"},{"k":"ctx","t":""},{"k":"del","t":"- 引入来源：REQ-… / BUG-…（编号需经 \u0060atb list\u0060 核验真实存在）"},{"k":"del","t":"- 引入来源：未定位（排查过程：…）"},{"k":"del","t":"- （登记时暂空：尚未排查）"},{"k":"add","t":"过时的「端口 7736」不是哪个需求或 Bug 单独把正确描述改错的，而是描述写死之后没跟着端口演进更新："},{"k":"ctx","t":""},{"k":"add","t":"1. 市场注册文件 \u0060/Users/adichou/plugins/marketplace.json\u0060 建于 2026-08-29（文件 mtime），当时 Status Board 的缺省端口就是 7736，「（端口 7736）」在当时是正确的。"},{"k":"add","t":"2. 缺省端口换成 8888 发生在 2026-09-12 之前：Git 历史里 \u0060scripts/server.mjs\u0060 最早出现 8888 的大批次提交为 6f2ead600（2026-09-12 合入，\u0060DEFAULT_PORT = 8888\u0060，其中 REQ-20260908-004 已按「\u0060ATB_PORT\u0060 环境变量 > 8888」恢复端口口径）；此后没有单独单据负责改市场简介这类仓库外文件。"},{"k":"add","t":"3. 现行端口口径由 REQ-20260905-001 之后的发展与 REQ-20261206-002 固化：命令启动缺省 8888、源码启动（beta）缺省 7777、显式 \u0060--port\u0060 与环境变量 \u0060ATB_PORT\u0060 优先（\u0060scripts/server.mjs\u0060：\u0060const PORT = Number(process.env.ATB_PORT) || (SERVER_MODE === 'beta' ? 7777 : 8888)\u0060）。"},{"k":"add","t":"4. 2026-12-11 ZCode 侧建立自己的市场注册副本（\u0060~/.zcode/cli/plugins/marketplaces/personal/marketplace.json\u0060，与 \u0060/Users/adichou/plugins/marketplace.json\u0060 逐字一致），把过时描述原样带了一份。两份都无人更新。"},{"k":"add","t":""},{"k":"add","t":"引入编号核验：REQ-20260905-001（历史桌面壳需求，README 原文写 7736）经 \u0060atb show\u0060 核验真实存在（状态 done）；REQ-20261206-002 经条目目录核实存在。两者都不是「把描述改错」的单一引入单，故按规则归为「未定位（排查过程）」。"},{"k":"add","t":""},{"k":"ctx","t":"## 根因分析"},{"k":"ctx","t":""},{"k":"add","t":"**直接原因**：市场注册文件的 description 是一段手工维护的静态文本，里面写死了当时的缺省端口号；端口演进（7736 → 8888/7777 双模式）只改仓库内代码与文档，没有任何机制覆盖仓库外的市场简介，于是简介停在了 2026-08-29。"},{"k":"add","t":""},{"k":"add","t":"**上下文调用链（谁读这个字段）**："},{"k":"add","t":""},{"k":"add","t":"- 两个宿主（Codex、ZCode）在插件市场页/插件列表展示 marketplace.json 中各插件的 \u0060description\u0060；安装时按 \u0060source\u0060（\u0060./agent-team-board\u0060，现指向 npm 全局安装目录）取插件内容，与 description 无关。"},{"k":"add","t":"- 仓库内没有任何脚本生成或同步这两份文件（全仓检索无 marketplace 写出逻辑）；\u0060.codex-plugin/plugin.json\u0060、\u0060.zcode-plugin/plugin.json\u0060 是仓库内的宿主清单，各自描述已是正确口径，与市场注册文件互不联动。"},{"k":"add","t":""},{"k":"add","t":"**其他使用点核查（调用链反查结论）**：过时文本只存在于上述两份注册文件；仓库内（源码、清单、文档）检索不到把 7736 当作现行端口表述的残留——\u0060scripts/state-guard.mjs\u0060 的 \u0060/(7736|8888)/\u0060 正则是拦截规则里对两个历史/现行端口的 API 调用识别，属有意保留，不是过时描述，不在本单范围。"},{"k":"add","t":""},{"k":"ctx","t":"## 方案"},{"k":"ctx","t":""},{"k":"del","t":"**开源选型（REQ-20260909-015）**：动手自研前先评估是否有成熟、维护中的开源库，优先复用——以依赖方式引入"},{"k":"del","t":"（Node/Web 项目走 npm，Apple 平台走 SPM / CocoaPods），禁止复制开源库源码进项目仓库；仅当库无包分发渠道"},{"k":"del","t":"且确需使用时才允许 vendor（内嵌源码），须在 licenses.md 标注复制范围与原因。License 只用开源友好白名单："},{"k":"del","t":"MIT / Apache-2.0 / BSD-2-Clause / BSD-3-Clause / ISC / 0BSD / Unlicense；GPL / LGPL / AGPL / SSPL 等"},{"k":"del","t":"强传染许可及 License 不明的库禁止引入。自研须写明理由（三选一）：引用了哪些库 / 无合适库的原因 /"},{"k":"del","t":"引入成本高于自研的原因。引入开源库须在条目目录维护 licenses.md（库名 / 版本 / 引入方式 / License / 仓库地址），"},{"k":"del","t":"未使用开源库的条目不创建该文件。"},{"k":"add","t":"**修复动作（人工环境侧操作，一次性）**：把两份市场注册文件中 agent-team-board 的 description 里的「（端口 7736）」删掉，改为不写死端口的表述（推荐文案见 README EXPECT-01）。修复对象在本机用户目录、不属于任何工作区或仓库路径，按仓库边界由人工执行（先例：BUG-20261019-001 已确立「改 marketplace.json 属本机人工操作，不在本仓库代码与测试的可执行面内」）。"},{"k":"ctx","t":""},{"k":"add","t":"1. 编辑 \u0060/Users/adichou/plugins/marketplace.json\u0060 与 \u0060~/.zcode/cli/plugins/marketplaces/personal/marketplace.json\u0060：description 改为「智能体团队看板：需求与 Bug 的文件化管理、Agent TDD 开发流程、人工确认守卫与本地 Status Board 网页看板。」其余字段不动（EXPECT-02）。"},{"k":"add","t":"2. 改后校验：两份文件 JSON 解析通过；description 不含「7736」；除该行外无其他差异。"},{"k":"add","t":"3. 仓库侧不产生任何改动（EXPECT-03）；本单进入开发轮时无可执行代码改动，开发上报按「环境侧人工修复」口径留痕（同 BUG-20261019-001 的处置方式）。"},{"k":"add","t":""},{"k":"add","t":"**为什么不在仓库里加「描述一致性」自动校验**：两份文件在本机用户目录，路径依赖个人环境；把它写进仓库测试会在任何其他机器上失败（读不到文件），且文件本身没有规范来源（不是构建产物）。校验收益靠「简介不写死端口」这一文案约定即可达成，不引入机器依赖的测试。"},{"k":"add","t":""},{"k":"add","t":"**开源选型（REQ-20260909-015）**：本单无代码实现，不引入任何开源库，不创建 licenses.md。"},{"k":"add","t":""},{"k":"ctx","t":"## 风险与边界"},{"k":"add","t":""},{"k":"add","t":"- **两份文件是独立副本**：内容当前逐字一致但无同步机制（inode 不同、mtime 不同）。只改一份会留下另一份的过时描述，验收按两份都改口径执行。"},{"k":"add","t":"- **宿主可能缓存简介**：改完注册文件后，宿主插件列表里的展示是否立即刷新取决于宿主实现，未测量；不影响注册文件本身的正确性。如需立即生效由人工决定是否重装插件，不属于本单验收。"},{"k":"add","t":"- **未来端口再演进**：推荐文案不写端口，天然免疫；若今后有人往简介里加回端口号，须按 EXPECT-03 的现行口径写，并接受它可能再次过时的风险。"},{"k":"add","t":"- **范围边界**：本单不改 \u0060scripts/\u0060、不改任何宿主清单、不触碰 \u0060agent-team-board/data\u0060、\u0060runtime\u0060 之外的看板数据；\u0060state-guard.mjs\u0060 的双端口正则不动。"},{"k":"add","t":""},{"k":"add","t":"## 实施记录（2026-12-21，开发轮）"},{"k":"add","t":""},{"k":"add","t":"开发轮（dev-9，run run-20261221-1324）进入时复核环境现状：**修复尚未执行**，两份市场注册文件的 description 仍是带「（端口 7736）」的过时文案（两份文件第 9–10 行，grep 核实）；两份文件 JSON 均解析通过（\u0060JSON.parse\u0060 核实）。仓库侧零改动：工作区 \u0060atb/BUG-20261221-007\u0060 上 \u0060git status\u0060 干净，EXPECT-03 的「本轮不产生仓库内差异」当前成立。"},{"k":"add","t":""},{"k":"add","t":"按上文方案，这个编辑动作属人工环境侧操作（先例 BUG-20261019-001 口径），开发侧不代做、也不在 EXPECT-01 未达成时上报成功。已声明待人工决策（hold）：请人工选择——"},{"k":"add","t":""},{"k":"add","t":"1. 人工按上文推荐文案直接编辑两份文件（只删「（端口 7736）」、其余字段不动），改完复工本单，开发轮复核后上报；或"},{"k":"add","t":"2. 明确授权 AI 开发代为执行这一处编辑（授权范围仅这两份文件、仅 description 一行），复工后开发轮代改、复核并上报。"},{"k":"add","t":""},{"k":"add","t":"决策与作答留痕见 \u0060runtime/holds/decisions/BUG-20261221-007.md\u0060（应用数据，本地留存）。"},{"k":"add","t":""},{"k":"add","t":"### 本轮执行（2026-12-21，dev-15，run run-20261221-1330）"},{"k":"add","t":""},{"k":"add","t":"复工后开发轮按人工授权（q1：授权 AI 开发代为执行，范围仅两份文件、仅 description 一行；q2：采用 EXPECT-01 推荐文案）完成修复：两份市场注册文件的 description 已逐字替换为推荐文案（删去「（端口 7736）」），其余字段不动。验收结果：两份文件 JSON 解析通过；description 均不含「7736」且与推荐文案逐字一致；\u0060name\u0060/\u0060source\u0060/\u0060author\u0060/\u0060category\u0060/\u0060owner\u0060 原样；两份文件仍逐字一致。仓库侧零改动（EXPECT-03 成立，工作区 \u0060git status\u0060 干净），\u0060npm run lint\u0060 退出码 0。"}]}]}}],"productDocs":[],"entryFields":[]}],"config":[],"deps":{"files":[],"added":[],"changed":[],"removed":[]},"tests":[],"api":[],"docs":[{"path":"agent-team-board/data/bugs/BUG-20261221-007/README.md","status":"M"},{"path":"agent-team-board/data/bugs/BUG-20261221-007/design.md","status":"M"}],"productDocs":[],"entryFields":[],"testCases":{"total":null,"invalidRefs":[]}}
```
