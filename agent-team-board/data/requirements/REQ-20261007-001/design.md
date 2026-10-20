# 设计 — REQ-20261007-001 View–Action、Action tests 与两阶段 TDD

- 当前版本：2026-10-13
- 依据：[README.md](./README.md) 的最新用户要求
- 性质：已验证架构的归纳 + 待实现产品能力的设计；不表示已验收

## 当前测试入口与职责

本节归纳 ATB 已有实践；向被管理项目应用时，新增 View–Action/皮下 TDD 要求由该项目皮下 TDD 开关控制，新增模拟环境要求由 MEIT 开关控制。二者关闭不撤销项目已有严格规则。

使用完整生产 View–Action 的公开方法测试。业务行为调用 Action；显示、输入采集和事件接线调用 View 方法并注入 Mock 组件。测试保留生产业务实现和确认/取消合同，可以准备组件初态和数据种子，不能通过手改业务结果或替换方法制造通过。直接服务端/CLI 单测保留其层级，不单独计作 Action 链路验证。

View 负责 HTML、DOM、事件、焦点、滚动与浏览器适配；Action 负责所有前端业务规则、资格、默认值、输入归一、业务状态、API 编排、单飞、取消、重试和过期结果隔离。通过显式输入/展示回调连接，允许 Action 发布反馈而不触碰 DOM。application action 统一组装业务域并保持需要稳定闭包的实例。

保留 View 文件，不机械以行数衡量完成。原 Server/Core 的持久化、状态机、权限和锁继续作为权威校验。

## 测试环境与语义保留

litenvi-node 提供服务器模式的 VM、文件/进程/Git/时钟/存储与 HTTP mock。主入口建立内存服务；客户端以流调用生产路由，不绑定端口、不产生真实请求。成功结果由生产代码执行生成；延迟、断连、400–599、超时和持久化错误在环境边界注入，失败不回退真实环境。

network-guard.cjs 在专用测试进程封锁原生网络，聚合逐文件检查零尝试记录，两个项目助手保证单独执行同样受保护。未知环境调用、审计缺失和资源残留判失败。普通 VM 装配本身不修改宿主网络函数。

原纯业务测试移入 action 层，混合用例保留 View 显示和接线断言，CLI/服务端/守卫测试维持各自职责。119 + 9 条历史断言保持；合法编号、提示词与指纹使用实际 mock 结果精确核对，不能削弱原行为。

## AI 分析的 Action 方法计划

分析需求和 Bug 时，README 的“Action 方法计划”必须包含稳定方法编号、代码路径、模块/工厂/方法、新增或调整类型、现状与目标规则、参数/输出/副作用及对应测试 ID。公共入口、业务辅助方法和跨域编排入口均检查；无变更需明确说明并列复用方法。

清单与用例元数据一并版本化。refine 完成核验新增方法清单检查，缺清单、缺关联或空表无说明时拒绝完成。开发收口对照实际差异，新增的辅助方法和遗漏的函数仍纳入覆盖率；不能只计算计划声明的少数方法。分析计划错误或新增业务范围走挂起/重新分析版本，不由开发直接改冻结规格。

## 项目配置与任务策略

复用项目 runtime/tasks/settings.json，拟增加 quality.enforceChangedBranch100，缺省 false；保存沿现有任务设置 API，由 settings action 完成归一、保存、忙态和跨项目隔离，View 只采集开关和展示状态。

覆盖率开关只控制变更分支 100% 门槛，不联动皮下 TDD 或 MEIT。测试冻结与全量通过不随开关解除；MEIT 启用范围和本仓库既有 Action 测试继续封锁真实网络。认领/启动开发冻结策略、测试命令和验证配置；当前运行不因中途关开关而降低门槛。新产品能力实施时将相关无条件覆盖率文档同步为项目配置口径；本次需求整理不改变现行执行代码。

## 皮下 TDD 与 MEIT 的配置设计（待实现）

拟在同一项目 `runtime/tasks/settings.json` 增加 `developmentTesting`：

```json
{
  "developmentTesting": {
    "subcutaneousTdd": { "enabled": false },
    "meit": {
      "enabled": false,
      "stack": "node-js",
      "library": {
        "name": "litenvi-node",
        "source": "local",
        "location": "",
        "revision": ""
      }
    }
  }
}
```

字段为拟定合同，尚未实施。缺失字段归一为关闭；布尔字段严格校验而非字符串真值转换。MEIT 关闭允许空库地址，并保留合法草稿；开启必须核验技术栈、来源、实际库和版本/能力。来源支持 local/github，本地地址仅留本地配置；GitHub 仓库及版本由用户确认，不虚构 URL、不在保存时隐式下载安装。与已有模型/refine/quality 设置合并保存，不能丢字段。

设置 Action 承接归一、草稿、校验、单飞、保存与文档同步状态；View 仅渲染并传输入。服务端负责项目范围、依赖解析、许可、真实能力检查和文档文件写入。混合栈绑定明确的 Node.js 应用子目录并纳入项目路径校验，不能仅见 package.json 就认为整个项目均适配。

MEIT 适配器通过统一接口声明环境创建/释放、完整生产模块加载、时钟、HTTP/网络审计、文件/进程/存储替身及故障能力。自定义库须经适配并核验应用实际所需边界；不要求采用 litenvi 私有 API，不支持的能力明确失败，不能回退真实设施。使用 litenvi-node 时服务器入口必须在内存服务模式运行，不允许无服务器替代业务链路。

新增测试登记清单标识模拟运行和库/策略版本。聚合及单文件入口统一装配环境与审计，捕获原生网络错误也仍失败；新增纯函数等不涉及外部设施的用例同样在环境容器中执行。既有未迁移用例单独统计，不修改冻结用例、不把旧测试在真实设施上的运行声明为 MEIT 达标。

## 项目规范生成、同步与 AI 读取（待实现）

拟增加服务端项目规范服务，生成 `docs/testing-policy.md` 并在根 `AGENTS.md` 的标记区块维护入口和策略摘要；只有受管理内容由系统更新，保留人工段落、换行和其他工具规则。已有同名文件不属于系统时先返回冲突与差异，不直接覆盖。首次启用、修改库、关闭选项都同步更新，重复保存幂等；关闭仅移除该选项新增的强制要求，保留其他独立选项和人工规则。

规范记录 schema/版本、两个开关和独立覆盖率策略、适用应用范围、新增代码/用例边界、存量处理、职责与方法计划、实际核验的测试命令、环境能力、故障与清理合同。依赖描述使用可迁移标识/版本，运行快照另存本地解析路径及库内容指纹。本地库即使版本号未改，源码变化也使能力验证和测试证据失效。

保存前读取配置与文档版本并检查可写/冲突；受控写入原子替换单文件，整体失败须恢复原版本或明确记录待恢复/不同步，不能把半成功显示为成功。配置响应返回配置保存和文档同步的独立状态。项目切换时 Action 丢弃迟到响应；文档生成属于生产服务职责，在对应 Action 测试中使用模拟文件系统验证。

单项分析/开发、批量 refine/develop 和续跑入口统一使用规范解析器，核对配置、文档与依赖能力的一致版本，输出实际规范路径，不能仅把规则临时拼进提示词。分析快照冻结后开发复用同一策略，设置变化只用于后续新分析；需调整当前任务走重新分析/基线版本流程。文档缺失、冲突、库变更未核验或不一致时阻止启动并定位原因。

现有分析流程禁止写测试的规则与本需求“分析产出可执行测试”的新规则需要在实施时统一调整阶段权限；只放行受控测试与项目规范路径，不放宽人工状态或任意业务源码权限。文档生成时避免将本仓库已有零网络策略无条件复制给关闭 MEIT 的其他项目。

## 两阶段执行与证据状态

```mermaid
flowchart LR
  A[基础环境与既有回归核验] --> B[AI 分析方法计划和新增用例]
  B --> C[系统执行并核验有效红灯]
  C --> D[系统冻结测试与策略]
  D --> E[AI 开发实现并补充用例]
  E --> F[系统全量测试和覆盖率]
  F --> G{完成门禁}
  G -->|通过| H[归档和系统提交，待人工验收]
  G -->|未通过| E
```

证据状态与条目业务状态分开，采用 draft / analysis-running / valid-red / frozen / develop-running / verified / failed / stale 等内部状态；不得因此直接设置 accepted/planned/done。

分析期允许受控的新测试路径写入，不能扩展为任意生产源码权限。用例以稳定 ID 和结构化场景/输入/预期登记，保持中文规范注释；系统输出每例开始、完成、错误类别和日志，以及总量统计。新增未实现行为必须全部有效红灯；语法、加载/环境错误、错误模块路径、skip/todo/only、未执行或人为造红不构成有效证据。纯重构或已有行为按回归合同记录，不强造红，零新增用例不伪装成“全部红灯”。

分析冻结范围包括既有测试与分析新增测试。开发只新增文件/用例，登记后追加冻结。需修改规格时经明确授权重新分析，保留基线历史。分析红灯阶段不能作为开发完成，也不把失败测试自动合入稳定开发分支；开发全绿后再随代码和证据系统收口。

## 钩子、执行器与最终门禁

- 通用冻结策略、快照和校验逻辑放在共享核心；ZCode/Codex 等宿主钩子只适配实际工具输入和写目标。
- PreToolUse 覆盖 Edit/Write/patch/Shell/exec，校验规范路径、symlink、删除、改名与间接覆盖。不可安全分析的写命令拒绝；钩子未安装或关键写通道未生效时禁止启动受保护开发。
- 冻结的测试入口、用例注册/断言和关键验证配置也受保护，禁止修改 runner、skip/only、排除规则或执行结果绕过。新增依赖不自动视为可修改冻结的测试命令。
- 钩子保护判断优先于特性分支免认领锁规则。系统证据与报告禁止 Agent 手写；只允许受控执行器原子归档。
- 新增用例写入后由系统登记实际内容和哈希；执行前后及所有收口入口再核验，覆盖 report、批量 receipt、重试收口与异步执行器结算。
- 测试/覆盖率基础设施本身作为本次被测源码需调整时，使用独立可信验证器或先完成依赖阶段，不能靠开发自行改当前门禁来解除保护。

完成须满足：测试基线完整；冻结用例全部实际执行且通过；项目全量通过；证据绑定本次项目/条目/运行/源码/测试/配置；报告有效；启用覆盖率门槛时变更分支全部覆盖。门禁在更新完成标记和系统提交之前执行，不由 --coverage 的手填数字证明通过。

## 覆盖率采集和变更范围

首版验证 Node/JS/TS 项目，提供工具适配接口。拟采用 Istanbul 的 ESM 插桩、源码映射与 HTML/JSON 报告体系：litenvi 在完整模块加载处接入探针，收集独立 VM 和子进程结果，不替换业务函数。优先复用工具，不自制 HTML 覆盖报表。候选工具尚未引入，实施时核验版本/许可并更新 licenses.md。

参考：[Istanbul 插桩接口](https://github.com/istanbuljs/istanbuljs/blob/main/packages/istanbul-lib-instrument/api.md)、[报告格式与生成](https://istanbul.js.org/docs/advanced/alternative-reporters/)。

变更基线采用开发开始的源码内容快照及 Git 信息，包含开始时已有未提交内容；不能只用 HEAD diff 把此前改动算成本单。AST 比对新增/修改函数，核验完整函数内所有分支；新增文件核验全部函数，顶层变更分支同样计入。重命名、移动和嵌套函数需映射并去重；未识别源码/丢失 source map 不作为已覆盖。

固定生产源码纳入范围，未加载文件仍计入分母；覆盖率测量定义、工具版本和排除规则随任务冻结。门禁使用 covered === total 的实际计数，99.996% 四舍五入显示 100% 仍失败。无分支函数标注 N/A 并核验执行；文档-only 修改标明无代码变更，不捏造百分比。

同时输出 changed 和 all 两套统计，只有 changed 执行 100% 门槛。缺工具、缺基线、缺源码映射、缺文件或过期报告均明确显示；开启门槛时拒绝完成。未适配项目不能承诺通用 100% 能力。

## 数据、归档和报告服务

```text
agent-team-board/data/{requirements|bugs}/<ID>/
  README.md / design.md / test-cases.md / test-report.md
  tests/
    manifest.json
    analysis-red.json
    develop-results.json
    full-results.json
  coverage/
    summary.json
    coverage-final.json
    html/index.html + CSS/JS 等资源
agent-team-board/runtime/
  运行、日志、临时计数器、受保护的基线和冻结账本
```

以上目录为待实现格式。最终 manifest 包含方法/用例 ID、路径及哈希、基线版本、运行和策略关联。摘要记录分支总数/命中、函数范围、未覆盖位置、工具/时间/命令、源码/测试/配置及报告内容指纹。单次全量执行同时生成用例结果和覆盖率；只读 API 返回这些实测数据。

工作区、测试或配置变更后旧报告 stale，不能复用旧任务的 green 或 HTML 达标。生成的 JSON 和 HTML 一并受校验，不让可编辑报告替代执行账本。

HTML 归档完整资源，由项目/条目/运行绑定的只读资源路径提供，确保 iframe 的相对资源不会丢失 project 参数或读取默认项目。隔离 iframe 保留工具报告交互，限制访问父页面和外部网络；路径校验防越界。最终条目报告随系统收口提交 Git，临时日志留 runtime，不自动 push。

## 详情与设置的 View–Action 接线

settings action 负责开关模型和 API；items action 负责页签资格及旧快照/深链映射；拟新增 testing action 负责测试/覆盖率证据读取、展示模型、刷新与过期结果隔离；application action 负责装配。Server/CLI 受控执行器负责运行、采集、冻结和门禁。

现有 test-cases.md 标签升级为结构化测试用例页签并保留原文说明；新增固定“测试覆盖率”页签，无证据有明确空态。原测试报告和许可页签保持。View 只渲染字段、日志与 iframe，不解析 HTML 数字判断是否完成。中英文同步集中在 i18n。

测试用例按稳定 ID 展示分析与开发结果及全量汇总；覆盖率展示 changed/all、计数、未覆盖函数、策略、版本和嵌入报告。网络错误保留旧数据并标记；切项目/条目丢弃迟到结果，忙态和轮询由 Action 持有。

## 实施分期与验收

1. 用例元数据/执行证据和覆盖率工具适配；先验证 ESM、VM、子进程、未加载文件、源码映射与函数范围。
2. 分析方法计划核验、有效红灯、阶段权限和测试冻结；再贯通所有收口门禁。
3. 三个独立项目设置、MEIT Node.js 适配/库校验、项目规范生成与 AI 全入口策略版本接入。
4. 两页签、HTML 服务与归档 Git；最后核验默认关闭、四组合、存量边界、兼容、i18n、项目隔离和全量回归。

逐阶段测试先红、实现到绿、重构、补覆盖分支、全量验证。详细验收编号见 test-cases.md；README 的 Action 方法计划需在正式分析时与可执行用例关联。

## 历史事实与当前未完成项

历史迁移、Mock 和网络封锁的验证见 test-report.md，详细留痕见 design-history.md、test-cases-history.md。架构迁移曾取得 406 根文件、83 action 文件/360 场景和 128 条断言保留的通过记录；分支覆盖率尚未实测。

本次只整理需求。三个独立开关、MEIT 适配/库校验、项目规范同步与 AI 读取、结构化页签、自动分析/冻结、函数覆盖率工具与证据收口仍待实现；不变更 submitted 状态，不手工提交或推送。

## 2026-10-13 复工后的独立准备阶段（run-20261013-425）

已读取人工答复“按现有钩子配置执行，测试冻结和覆盖率要求照常”，保留两项门槛，没有改写宿主信任配置。本轮新增的覆盖率/冻结代码属于准备阶段草稿，不表示完整产品验收通过。

- `testing-coverage.mjs` 使用官方 Istanbul 映射与 Babel AST，以认领时内容基线识别完整函数；新增文件及未加载文件保留分母，changed/all 独立，N/A 核验函数执行。
- `testing-probes.cjs` 在 Node.js 24 的公开 ESM 和 SourceTextModule 加载边界插入完整生产源码探针，独立 VM 共用探针，真实子进程分别归档。没有复制/修改 litenvi-node，没有截取或替换业务函数。
- `testing-freeze.mjs` 提供内容哈希、项目绑定、symlink 归一、父目录删除保护、新文件与证据路径判定；`testing-hook.mjs` 适配文件、patch、Shell 输入。state-guard 在实际存在冻结账本时先运行该检查；无账本的存量测试夹具不要求新增依赖文件，冻结账本存在但检查器缺失时仍拒绝。
- `hooks/codex.json` / `hooks/hooks.json` 补直接 apply_patch/exec_command 输入。此为仓库配置草稿，不能冒充当前安装已生效。

实际安装的 0.3.15 缓存守卫与仓库新守卫在同一隔离冻结 canary 上比较：旧守卫对 file_path、patch command、Shell command 和 exec cmd 四种载荷均退出 0；新守卫均退出 2，canary 内容未改。证据在 `agent-team-board/runtime/dispatch/runs/run-20261013-425/installed-freeze-probe.json`。该实验直接核验守卫语义，**不是宿主实际 PreToolUse 调用的自检证明**。

因此现有已安装实现不能执行本需求的新冻结规则。受保护产品开发还需把新守卫安装到实际执行宿主并由人工确认信任，然后完成真实写通道拦截自检。三个项目开关、规范同步、分析/红灯系统、完成门禁及结构化页签尚未实施，不上报完成，不自行更新 installed cache 或 trusted_hash。


## 2026-10-13 受控执行通道与结果合同准备（run-20261013-426）

已读取人工复工答复“新钩子已信任，真实写通道自检通过”和上一 run 的 host-selfcheck.json。普通 patch/exec 写拒绝已有真实宿主证据；旧文档中的“尚未信任”不再是本轮阻塞。

正式冻结之前的新发现：上一轮守卫仅放行有限只读命令，所有 Node/npm/CLI 验证命令均被拒绝。通过同一隔离冻结世界比较真实安装和源码守卫，记录在 installed-command-probe.json；临时工作区已清理，没有在活项目登记或删除冻结账本。

补充 testing-command.mjs 的独立合同：完整命令必须已登记于每份生效基线；只允许绝对 Node 运行时与实际冻结脚本。按真实 cwd 解析脚本入口，支持安全单/双引号；拒绝 Shell 元字符、变量、二次求值、反斜线绕行、参数变体、无关文件绑定和目录错绑。运行时与项目外工具依赖必须具有实际内容哈希，缺失/漂移拒绝。testing-freeze.mjs 保护外部工具及父目录；testing-hook.mjs 在原只读规则之前核验。没有宽泛放行 node/npm，也没有解除旧基线保护。

结果合同验证元数据、稳定身份、执行完整性、有效断言红灯、回归和开发全量计数。纯重构返回 regression；无界面项目明确“无 Action 方法新增或调整”，不虚构 DOM。该模块只核验输入合同，不宣称输入已经由系统采集。采集器、源码防伪检查、注册器、正式基线、证据归档和完成门禁仍待接入。

开源选型：复用既有 litenvi-node、Istanbul 与 Node 内置文件/路径/哈希设施。方法计划和冻结命令属于本项目协议，没有成熟库能直接替代此合同，故以小型共享模块实现。没有增加依赖、复制库源码或修改 litenvi-node。

红灯日志：results-red.log、command-entry-red.log、command-runtime-red.log；对应 green 日志与覆盖报告同 run 保存。首版命令清单草稿未先跑红，不追溯伪造正式分析证据。本轮仅在新增、尚未登记冻结的测试草稿中扩充实际运行时内容和路径输入；所有原有测试断言保持。

四模块按全文件保守测量 187 / 187 分支，未覆盖 0，包括新增 results/command 和调整 hook/freeze 的全部函数。本轮不修改 hooks manifest，但安装中的 helper 仍是上一轮内容。新增执行授权语义需真实宿主重新加载并自检，旧版拒绝写入的证据不证明新版执行许可已生效。不自行改缓存或信任哈希，不上报整单完成。

本轮还在真实安装的只读白名单发现 Git --output / rg --pre 副作用旁路，已登记 BUG-20261013-002（submitted）；本单冻结合同内已收紧源码规则，未认领或代替人工接受该 Bug。readonly-red.log / readonly-green.log 记录先红后绿过程。Git 内容检查需显式 --no-ext-diff --no-textconv 且使用允许的展示选项；rg 外部预处理参数保持拒绝。

## 2026-10-13 执行器事件采集设计（run-20261013-428）

补齐 run-20261013-427 中断留下的采集器占位：testing-observer.mjs 的 observeNodeTests 把官方 Node 测试执行器事件流转换为结果合同输入。设计依据本机 Node 26.3.1 实测事件合同：test:fail 的错误包装为 {code:'ERR_TEST_FAILURE', failureType, cause:{code,operator,message}}，cause 缺失时保持包装层错误码；每文件一份 test:summary 后跟总摘要（无 file 字段），counts.tests 只计用例、suite 单独计数；跳过/todo 用例在事件层 details.type 仍为 'test'，无独立标记。

关键取舍：跳过与未执行只能由摘要计数暴露，因此采集器要求摘要、逐例事件、计数三方一致（总数=逐例数、失败数=逐例失败数、通过+失败=总数、skipped/todo/cancelled 为 0），不一致即拒绝采信——事件层的“绿色 pass 文本”与伪造摘要都不能构成证据。suite 是结构容器，先于清单关联排除；未登记用例、项目外文件、非官方事件类型、重复执行、损坏输入全部拒绝。stdout/stderr 文本仅进日志通道，不参与判定。多份摘要保留最后一份（官方总口径）。跨 VM realm 的对象经 JSON 归一后再 deepEqual。

开源选型不变：复用既有 litenvi-node 装配与 Istanbul 插桩探针，无新增依赖。本机默认 node 为 17.8（无 registerHooks），插桩测量用 Node 26.3.1 运行；两运行时下测试均通过。源码防伪检查、注册器、正式基线与完成门禁仍待接入。

## 2026-10-13 用例注册器与源码防伪设计（run-20261013-429）

testing-registrar.mjs 补齐 run-428 待接入清单的第一项：用例清单与实际测试源码内容的绑定合同。设计把「注册」与「落账」分离——registerCaseBaseline / appendRegisteredCases / verifyRegisteredSources 只产出与核验记录，写入 runtime/testing/frozen 仍属受控系统职责（frozenWriteReason 继续禁止直接写账本）。

- 注册记录 `{schema:1, projectRoot, itemId, files, cases, fingerprint}`：files 为项目相对路径→内容哈希（canonical 与冻结合同同口径，新文件归一到最近存在父目录防 symlink 别名）；cases 为用例 ID→文件绑定；fingerprint=digest(JSON.stringify(files))，只覆盖文件哈希，账本手改任一哈希后指纹即不自洽。
- 防伪绑定双向核验：清单内每个用例文件必须实际纳入注册（用例文件未纳入注册即拒绝）；执行清单与注册记录的用例集合必须完全一致（缺少已注册用例、含未注册用例、改绑执行文件均拒绝）——对应 LOCK-09 执行前后核验与 CASE-04 旧版本拒绝。
- 追加冻结语义（LOCK-04）：开发补充用例只能登记到新文件；追加前先复核既有注册内容未漂移、既有用例未移除或改绑（向已注册文件添加用例会先被内容漂移复核拒绝）；追加返回新记录且不改动原记录；hashFiles 合并时重复登记（含 ./ 别名归一后同键）拒绝。
- 兼容性：注册记录直接可被冻结合同 assertFrozenBaseline 复核、其 files 被 frozenWriteReason 保护，系统装配 authorizedCommands/toolFiles 时可原样扩展（追加以展开保留未知字段）。

选型不变：无新增依赖，复用 Node 内置 fs/path/crypto 与既有 istanbul 探针测量。测试采用真实临时目录（模块合同依赖 realpath/canonical 语义，与冻结合同测试同口径），不产生任何网络访问。证据归档与完成门禁为下一阶段。

## 2026-10-13 详情与设置的 View–Action 接线设计（run-20261013-430）

七阶段实施（存储 → 校验 → 规范文档 → 证据读取 → 服务端路由 → 设置 action → 页签与 testing 域），全部先红后绿。关键结构取舍（均为覆盖率门槛与既有单体的冲突解）：

- **服务端路由不经 handleApi**：实测全量插桩下 handleApi 730 分支弧中 129 未覆盖（server-coverage-analysis.json）；按本单「修改函数 100%」门槛不可改动。新路由收在 scripts/lib/testing-routes.mjs，server.mjs 仅 createServer 回调（跨站防护之后、handleApi 之前）加分派两行——该回调全部分支（含静态/405/403/400/500 与模块顶层缺省环境弧）由 testing-routes-req-20261007-001.test.mjs 真实子进程覆盖（69/69）。动态导入方案被否决：litenvi VM（vm.SourceTextModule）不支持动态 import 回调，会破坏全部 in-VM 服务装配。
- **quality/developmentTesting 保存走 POST /api/tasks/quality**：MEIT 开启前服务端核验（本地库解析版本与真实路径回填，不采信客户端自报 revision），成功后同步规范文档并返回独立状态（synced/conflict/failed），冲突/失败不回滚配置但如实上报；GET /api/tasks/settings 不变（loadTaskSettings 归一后自然含新组）。
- **testing 域键控隔离**：evidence 按「项目根|条目」键控，seq+key 双重迟到丢弃；读取失败保留上次可读数据并标记（CASE-05）。域经 application.mjs 模块级 createTestingDomain 延迟实例化适配——不改 createApplicationActions（其工厂文本任何改动会把 148 个委托函数整体拖入重测口径，action 级测试不可达）。
- **页签升级**：DRAWER_FIXED_DOC_TABS = README/design/cases/coverage；licenses 仍插设计后、test-report 末位；旧 test-cases.md 快照/深链经 LEGACY_TAB_ALIASES 归一 cases（drawerTabValid 内归一，View 恢复路径直接受益）。REQ-20260909-006/013/015 三份既有契约测试随升级同步（断言改为新序列，H7 片段抽取补归一助手）。
- **规范文档防篡改**：AGENTS.md 托管区块带 version 行与 body-sha256 行（哈希口径不含这两行）；人工编辑/缺结束标记判冲突且原文不动；docs/testing-policy.md 非系统同名文件判冲突；第二目标写失败回滚第一目标（新建删除/替换还原）。内容确定性输出（无时间戳）保证幂等。
- **证据展示状态机**：coveragePresentation 门禁 off（未开启）/unmeasured（缺证据，不显示 0%/100%）/passed（changed.complete===true 实际计数）/failed/stale（runId 不符保留可读摘要）；testCasesPresentation 红绿两阶段 + 未执行如实标记。

未能实施部分的根因：app.js 为经典脚本（app 级测试 vm.runInContext 装配），现有 registerHooks/SourceTextModule 探针测不到，改 View 无法出具实测覆盖（需先扩展探桩工具——属「覆盖率工具适配」分期自身）；执行器编排（基线落账/红灯门禁/归档/完成门禁）与 AI 入口策略版本读取的产品面未在本条目定约（命令、触发方、证据 runId 关联），不宜由开发代替设计作答。
