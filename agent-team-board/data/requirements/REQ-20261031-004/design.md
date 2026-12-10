# 设计 — REQ-20261031-004 blackbox扩展：部分覆盖缺口场景补齐

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 背景

覆盖差距分析（与 REQ-20261025-001 迁移台账、REQ-20261031-002「已覆盖」收编同口径延续）判定 123 个
顶层测试为「部分覆盖」：其守护的页面级断言（视觉/布局、文案与口径分支、build 文档/合并/发布中间态）
尚未全部进入 blackbox 场景组。本单把缺口按主题归并补进 blackbox 对应模块，随后按「已覆盖」同口径
退役原顶层测试文件。

## 方案

（技术选型、接口设计、影响面）

- **场景补齐**：缺口按 README 三大主题（视觉/布局断言、文案与口径分支、build 中间态）归并为
  56 个新增/扩展 SC 场景，落在 blackbox 的 build / requirements / tasks / confirms / dispatch /
  setting / project / commands 八个模块文件；每个场景遵循现有注释格式（「场景：」一行 +
  输入/预期标注），断言用真实页面（Playwright）行为表达，数据层 / 静态契约形态的顶层测试
  以「页面等价行为」重写，不照搬源码正则。
- **单号回填**：退役文件的 REQ-/BUG- 单号与来源按「已覆盖」口径回填到对应 SC 用例「场景」注释
  （`单号 X（来源 <文件名>.test.mjs）`），映射逐条留痕于 test-cases.md。
- **退役与防回潮**：123 个顶层测试文件退役删除（特例 build-snapshot-bug-20261026-003 已是黑盒
  形态，原样迁入 blackbox/build/build-snapshot.test.mjs）；退役台账
  `scripts/tests/lib/retired-partial-tests.json` 为唯一事实源，守卫套件
  `blackbox-retire-req-20261031-004.test.mjs` 承接台账完整性（G1）、防回潮（G2）、承接核验（G3）、
  回填核验（G4）、注释一致性（G5）、辅助模块单元矩阵（U1）与覆盖率套件内自证（EV1，
  selfverify-hook 插桩，分支 100%）。
- **存量解耦**：仍在存活的测试中对退役文件的存在性核对 / 源契约断言同步解除
  （bug-revert-held-notice-20260914-014 的 others 清单、bug-20260921-001 的 R2 源契约用例），
  防回潮统一由本单守卫 G2 承接。

**开源选型（REQ-20260909-015）**：本单为测试场景补齐与退役收编，复用既有 blackbox 基建
（Playwright、istanbul-lib-instrument 自证钩子），无新增开源依赖，未使用开源库故不创建 licenses.md。

## 风险与边界

- 本单只退役测试文件与补场景，不改业务源码、不改隐藏开关；「已覆盖」口径退役后条目保持
  in-progress 待人工确认。
- 页面等价行为对数据层测试是近似承接：纯数据规则（如 git 弹性降级、服务端分页细节）的深度
  分支守护随退役让位于页面级行为断言，若后续需要可在 blackbox 场景内以环境故障注入补强。
- 工作区存在同批其他条目（REQ-20261031-002/003）的未提交改动，本单不触碰、不回退、不提交。

## 2026-11-01 追加：旧浏览器装配清理

用户明确要求本轮归入 REQ-20261031-004，实施优化方案第 1、2、5 项。静态检查集中到
`static-constraints-req-20261031-004.test.mjs`，库通用浏览器测试集中到
`library-capabilities-req-20261031-004.test.mjs`；暂不引入 ESLint、不迁移库源码或整改库实现。
用户进一步确认：旧入口专属断言直接退役，其余检查合并保留，不新增待整改跳过项。

- ATB 页面行为统一由 blackbox/lite-board 装配；补齐空看板无隐式数据、扩展播种顺序、
  需求/Bug/文档与官网配置、只读刷新不重复写入、初始失败恢复等断言。
- 删除旧 blackbox/utils、baord-data、旧后端场景及仅服务该后端的历史覆盖率探针。
  库本身的成功桥接/来源拒绝用例保留原行为与现有 VM 排除口径，集中标记后等待另轮整改。
- 不撤销 run-all 的全局 VM/process 排除；新增纯静态集合显式加入静态白名单，避免 API 名称
  字符串误触排除。库测试仍被排除的事实在报告单独列明，不作为通过。
- 认领尝试被原 owner zcode-batch-124-1 拒绝；未更改 owner/锁/状态，按当前
  subcutaneous-refact 特性分支免锁规则实施用户明确授权的追加工作，收尾仍使用 report。
- 开始前已有 .npmrc、package-lock.json、BUG-20261101-001 与 REQ-20261031-001 文档及
  根级盘点文档改动，本轮不修改、不归入交付。
- 首次全量发现 SC-DISPATCH-10 用 dispatchEvent 人工派发事件绕过 disabled 的原生语义，
  导致请求数由 2 变 3；实际 View 已设置按钮 disabled，Action 不声明拦截人工派发事件。
  改为真实鼠标点击禁用按钮并显式断言禁用态，保留请求数必须为 2 的断言，不改业务实现。
- 旧 manual 认领快照仍为 reserved，保存了上一轮的黑盒脏路径，本轮实际涉及 6 个；这些文件在本轮开始时
  已干净。本轮 report 可能按旧快照将其识别为 dirtyTouched，不能手工改快照或绕过确认。

## 2026-11-01 追加：web-actions 页面场景迁移

用户要求将 web-actions 的页面场景迁入 Blackbox，并确认隐藏模块与无页面入口契约分类保留。
继续归入本单；不恢复隐藏产品入口、不通过直接调用 action 冒充浏览器测试。

- 改前复核见 web-actions-audit.md：82 文件、实际 373 注册场景；旧台账漏计 form-search
  循环生成的 req/ask 两例。逐文件核验 62 通过、19 失败、1 超时，不能把聚合跳过当作通过。
- 已有页面映射与独立内部契约分别处理：页面部分由现有/新增真实页面测试承接；有额外内部
  字段、非法输入、工厂与隐藏功能断言的旧测试按 contract- 文件名保留，不删除额外断言。
- build 编辑、回答应用、候选/合并与发布流程补齐在途保护、失败重试和后台读取保留草稿等
  页面缺口后，退役其三份旧 action 集成入口（编辑集两个内部 refresh 契约另存）；纯私有对象身份及直接调用禁用入口的断言
  不再作为这些页面工作流的验收面。纯解析器/非法输入矩阵仍作为契约保留。
- md-rich、diff-view、splitter 的 16 条静态检查集中到已有 static-constraints 测试文件，
  保持原 callback 正文，接口上下文仅适配文件位置；原文件其余动态契约继续分类保留。
- 保留非页面契约的现有执行排除；本轮不顺带修复旧夹具失败或扩大产品 UI。台账明确记录
  页面投影、契约保留、静态归并和完整页面替换，不把有目标编号等同完整替换。
- 原测试来源身份保持稳定，物理保留路径单独记录；相关来源与原断言守卫同步识别新路径。

## 2026-11-02 追加：contract 再分析首批页面迁移（app/application 域 9 条）

用户指定按 contract-blackbox-reassessment.md 实施并提交绑定本单。该文档明确退出条件：
「新页面测试通过后才更新机器台账及删除/拆分原例」——本轮严格先页面后核销。

- 范围取「第一批：逐项分析 app/application 的 46 条」中的页面候选与可现夹具承接项共 9 条
  （refineStart、itemVisibility、selectedVisible、selectionRules、previewBeforeInit、
  latePolicy、searchUsesRealDomain、creationUsesOneFactory、projectPreviewEligibility）；
  防抖时钟类（searchScheduling、searchDebounceDefault）、需宿主/命令边界类（stopCancellation、
  workspaceLink、gitSwitch）等「需补边界」项本轮不动，仍保留原例。
- 页面承接落点：既有 SC 扩展 6 处（TASK-02/LIST-03/LIST-05/BATCH-02/BATCH-07/CREATE-07）
  + 新建 3 个 SC（SC-REQ-POLICY-06、SC-PROJECT-09、SC-PROJECT-10）；逐断言比对原例业务点
  后增补，不按旧文件一例对一例机械新增。
- 两处首跑失败均按产品真实口径修正测试预期（不改产品源码）：commitVisible 实际要求
  in-progress 且已上报（原例输入本就带 agentCompletedAt）；迟到注册导入完成即切换当前项目
  （与 SC-PROJECT-07 导入即切换同口径），主项目数据与零 init 由 PROJECT-09 预期 2/3 守住。
- 核销与台账：4 个 contract 文件删 9 例（boundary 9/controls 5/composition 2/residual 10
  注册数经独立执行确认），orchestration 三例全退役删文件；机器台账 9 条 disposition→blackbox
  （targets+replacementNote，去 retainedReason）、4 文件 sha256 刷新、orchestration removed=true；
  总身份 379 不变，分布 blackbox 38 / contract 319 / static 16。
- 守卫核验：迁移守卫（8 旧文件完成替换）、static-constraints（23/23）、004 退役守卫（7/7，
  含 G5 全量用例注释一致性）全绿；未改业务源码与 litenvi-node。
- 追加修复 SC-REQ-DETAIL-08 时序缺陷：窄屏抽屉断言原读 `x > 380`，只有碰巧在 0.18s 右滑
  动画中途取 boundingBox 才成立；停稳后产品真实形态是停靠右缘（760 视口下 x≈202、宽≈558，
  `min(560px, 92vw)`）。改为 poll 等滑动结束断言 `x+width≈视口宽` 的停靠不变量，语义不变、
  与取值时机解耦（修复后单文件连跑 5 次全绿）。


## 2026-11-02 第二轮实施记录：合同全量迁移执行

用户指令「这次要做完所有的，不要又留一点」——按再分析合同实施顺序执行全部批次，页面断言先行、
核销后更新台账；隐藏/内部/退役组件按用户已确认范围保留并逐条写实理由（不作为「永久保留」结论）。

- **批次与规模**：B1 build-edit/confirm-lifecycle/commands → B2 app/application 全 46 条逐项处置 →
  B3 board/batch 域 14 条 → B4 confirms 域（verify 4 条经 npm 用户命令真实页面化）+ build 域复核 →
  B5 requirements/items 域（10 文件 14 例退役 + 拆分保留）→ B6 全域复核（上轮口径已齐，补 time-local
  夹具缺口写实）。台账终态 blackbox 117 / contract 240 / static 16，29 文件完成替换。
- **夹具增强**（scripts/tests 内，未动产品源码）：porcelain 函数式脚刻（补交后复验可见）、seedApi
  读接口、codex/npm 用户级命令（异步 pkg_run 面）——继承解析/模型目录/确认核验/测试失败链路
  全部真实页面化，未伪造任何成功回包。
- **真实行为核销**（测试按产品事实修正，未改产品码）：commitVisible 需已上报、迟到导入完成即切换、
  取消态详情仍可恢复/重试、无指纹 continue 为 legacy 兼容 200、任务搜索过滤渲染依赖轮询节奏
  （搜索不缩分页资格保留为前端过滤模型注记）。
- **新增与修复**：新增 SC 30+ 个、扩展既有 SC 10+ 处；修复 SC-REQ-DETAIL-08 动画竞态时序缺陷
  （0.18s 右滑中途读数的瞬态断言改为停稳后的停靠右缘不变量）。
- **验证**：三守卫全绿；npm test 全量结果见本轮报告（执行留痕以套件退出码为准）。
# 2026-11-02 补充：统一 P 与隐藏排除

本节记录最新用户范围，覆盖此前允许测试宿主或组件/协议黑盒承接的建议。
业务操作仅从正式产品页面触发；测试仍可准备隔离文件/Git/命令世界、故障和时钟，观察真实请求与持久化结果。
不为测试开放隐藏功能，不建设模块/组件/协议宿主，也不把直接请求换成浏览器 fetch 伪装成页面操作。

纯隐藏文件用 contract-hidden-* 标识；混合文件用 contract-mixed-hidden-* 标识，可见与隐藏分支通过 migrationScope 逐条区分。
26个改名文件原正文不变，同步两份迁移台账、保全清单及历史引用。
Blackbox 中四处直接 API 检查改为对应页面资格、载荷、排序与核验行为，不宣称新页面断言验证了旧非法请求的 HTTP 错误码。
统一静态集合补范围与 P 边界约束；现有379个历史身份仍保存。

本轮不改产品函数或夹具函数，不作新分支覆盖100%的声明；150条可见/混合旧例尚待后续按逐例 P 方案实施。

## 2026-11-02 应用边界文件迁移收尾

用户指定迁完并删除 `contract-app-boundary-completion.mjs`。文件仅余 `timelineAndAttemptRulesPreserveInputs`；此前9条映射继续保留，本轮将最后一条拆为两个正式页面场景：

- SC-REQ-HOLD-09：展开挂起时间线，收起再展开后仍按时间倒序，读取前后原始事件账本不变，且无POST请求。
- SC-TASK-15：装配真实开发批次与三份运行账本，未知取消类型的首次blocked记录和另条目的第二次blocked记录同屏展示。通过正式任务页的记录/概况切换、离开重进，核验精确“已取消”、第1/2次、取消行无重试入口、正常行有可用重试入口；两次读取不回写运行账本，也不发送POST请求。

原模型的默认attempt表达式改为完整后端计算、页面展示首次次数的产品后果，不宣称页面证明了私有表达式。旧文件实际删除，台账10条全部标为blackbox，并在统一静态集合断言文件不存在、映射齐全；不新增产品或夹具函数。本次不作新分支覆盖率声明，当前仍有149条可见/混合旧例待迁。

### contract 逐例迁移补充（2026-11-02）

可见行为经正式页面触发并观察页面、真实服务请求、隔离文件及 Git；外部时钟、文件、网络、剪贴板与命令进程仅在环境边界控制。派发运行由实际调度器创建，Git 差异使用真实 Git 格式；不构造测试专用产品页面。隐藏相关断言以文件名标识并保留，因已登记缺陷受阻的旧例保留；机器台账保留原用例身份和页面映射，逐例状态见 web-actions-case-migration-plan.md。
