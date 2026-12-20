# 设计 — REQ-20261220-012 2.0.2 发布检查第 3 次

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 背景

本条目是看板在版本 2.0.2 从不稳定变为稳定时自动创建的发布检查记录单（第 3 次，创建即置为已接受，
不阻塞版本稳定性与发布，口径见 REQ-20261218-013 与 REQ-20261219-002）。正文是发布动作清单，
依据是上次发布检查（REQ-20261220-007，2026-12-20T09:53:00.699Z）之后新建的 8 个 Bug
（BUG-20261220-010～BUG-20261220-017）。

## 方案

分析阶段只补全条目文档（README 验收标准、test-cases.md 的人工核对口径、本文件），不改产品源码。
发布动作（写版本号、核对发布文档、留痕）如需执行，由人工安排 AI 开发按清单处理，处理结论写进
本单 test-report.md；发布、推送与 npm 上传始终由人工在看板发起。无新增依赖，无开源选型
（不创建 licenses.md）。

## 风险与边界

- 版本号写回按栈目录 package-info 的 setVersion 定点口径，只替换 version 字符串值、保留文件原
  格式与其余内容；写回失败即停在该步如实说明，不跳过或伪造。
- 根目录许可证正文保持唯一：仓库现以 LICENSE（无扩展名）为许可证正文，沿用其原许可与版权信息，
  不因扩展名差异再生成 LICENSE.md 副本。
- 本单不执行远端推送、npm 上传与发布点击；发布动作清单之外的业务源码不属于本单改动范围。

## 实施记录（2026-12-20，AI 开发第 3 次处理）

### 一、版本号核对（无需写回）

工作区（同步 dev 后）实际核对 5 文件 6 处：package.json 顶层 version、package-lock.json 两处
（根与 packages[""]）、.claude-plugin/plugin.json、.codex-plugin/plugin.json、.zcode-plugin/plugin.json
均为 2.0.2 且已在 dev 提交（check #2 落账 ef587f578 / 4fb5f0d39）。本步无需改动，零差异。

### 二、发布文档逐份核对与优化

依据版本计划 BLD-20261220-001（152 项：47 需求 + 105 缺陷，全部已合入 dev）与 2.0.2 实际行为
（build-publish.mjs 十三步清单、build.js 版本计划四页签、release-stability 发布检查、
release-inspect 清单对比、REQ-20261215-003 已合入状态机）逐份核对：

- CHANGELOG.md / CHANGELOG_en.md：**缺 2.0.2 段落**（上一轮检查报告声称有，实际 dev 上最后一次
  CHANGELOG 提交是 BLD-20261211-001 的 2.0.1 段）——本轮补写「2.0.2 多技术栈、发布检查与清单对比」
  段落（中英），按状态与发布 / 多技术栈 / 看板与条目 / 工程与稳定性四组归纳，计数 47+105 取自版本计划。
- GUIDE.md / GUIDE_en.md：验收节还写「待测试」栏与已合入/未合入徽标（REQ-20261215-003 已取消）；
  「发一个版本」节还是旧五步流程（选择条目与提交→挑选合并→文档与翻译→文档合并→发布）与 App Store
  「多出内测一步」（REQ-20261215-004 已删除旧流程，LEGACY_STEP_KEY 把 beta 落回 release）——按四页签
  + 十三步 + 发布检查 + 清单对比重写；「取消已合入或已发布的条目」同步改口径；skills 死链
  skills/agent-team-board/SKILL.md 改为 skills/atb-req/SKILL.md（REQ-20261215-008 技能改名后残留）。
- FEATURES.md / FEATURES_en.md：「适用版本 2.0.1」→ 2.0.2；「待测试：已合入与未合入」节改为
  「已合入：发布候选」；AI 并发「最多 3 个子代理」改为设置可配（REQ-20261216-003）；版本发布节按
  四页签 + 发布检查 + 十三步 + 上架目标重写，删除内测 / ASC 上架检测等已随旧流程退场的描述；
  代码检视摘要补产品文档统计与增删改行数（REQ-20261215-005 / REQ-20261216-019 / BUG-20261217-002）；
  定时测试补「首轮失败重跑转通过也提 Bug」（REQ-20261215-001）；删除「beta 看板标题」句
  （REQ-20261216-010 / BUG-20261217-016 现仅显示项目名）。
- DESIGN.md / DESIGN_en.md：「发布管理」整节仍按旧五步 / cherry-pick 挑选合并 / 推送人工最后一道门 /
  product-release-store 五步门禁描述——按「版本号 + 稳定性」模型重写（范围由已合入事实定义、
  稳定性驱动发布检查、十三步清单、清单对比闸门、release-stability / release-inspect / build-publish /
  build-publish-store 技术方案与图）；设计原则「按认领时快照自动提交」与「提交可归因…快照归因」
  改为独立工作区口径；质量管理状态机兜底改为已合入 / 已完成系统自动置入。
- README.md / README_en.md / AGENTS.md / AGENTS_en.md：check #2 已按 2.0.2 更新，本轮仅修 README
  中英的同一处 skills 死链，其余无滞后。
- LICENSE：唯一（无扩展名 MIT，Copyright (c) 2026 adi chou），git ls-files 无 LICENSE.md，无需处理。

### 三、验证与提交通道

- `npm run lint` 0 错误 0 警告；本单关联用例 scripts/tests/bin/commands/plugin-publish-req-20261126-001.test.mjs
  与 scripts/tests/config/package.test.mjs 共 24 例全部通过（首次运行 2 例因工作区未装依赖红灯，
  `npm install` 后复跑全绿；依赖安装只补 node_modules，未改任何跟踪文件）。
- 根目录发布文档 10 文件由本单持锁按合规主题经 Bash 提交（doc: 2.0.2 发布检查第 3 次
  REQ-20261220-012），随收口 doc 组进 dev；条目目录文档随收口提交。
- 发布、推送与 npm 上传仍由人工在看板发起；本单处理完成不代表版本已发布。

## 发布文档核对记录（修订轮，2026-12-20）

上一轮合回因主仓存在另一份未提交的 2.0.2 发布文档（旧版）而失败；人工决定以本工作区分支版为底稿，
与旧版逐条核对后修订。以下核对全部以 dev 实际代码与看板运行数据取证（主仓 dev 分支，
`agent-team-board/runtime/builds/versions/BLD-20261220-001/version.json` 等），不凭文档叙述。

| 矛盾点 | 结论 | 取证位置（文件:行） |
| ---- | ---- | ---- |
| 1 版本标题：旧版「已合入独立状态与发布流程重构」vs 分支版「多技术栈、发布检查与清单对比」 | 两版各只覆盖一部分主题，改写为「2.0.2 已合入状态、发布流程重构与多技术栈」（中英同步） | 备份与分支 CHANGELOG.md 第 5 行；主题跨度见 scripts/lib/core.mjs:100-109（merged 状态机）、scripts/lib/build-publish.mjs:1-14（十三步 + 发布检查）、scripts/lib/stack-support/（多栈目录） |
| 2 条目数量 | 版本计划 BLD-20261220-001 共 152 项 = 47 需求 + 105 缺陷，152 项全部已合入（merged）、0 已完成（版本未发布）；分支版与旧版的「47 项需求与 105 项缺陷」都与统计一致（分支版实际已写两数，协调人描述与文件不符，以文件为准） | runtime/builds/versions/BLD-20261220-001/version.json（items 按 itemId 前缀统计 REQ=47 / BUG=105；152 项 status 均 merged） |
| 3 Agent 提交根目录产品文档 | 属实，但两版表述都要修正：无锁可改范围是产品文档全集（七类标准键 + 语言变体 + 无扩展名 LICENSE + customDocs + 引用的本地图片）；提交通道 = 主仓（免锁）+ 条目独立工作区（持本单认领锁，四条件）；已提交的随收口 doc 组进 dev、提交即视同已登记 | scripts/state-guard.mjs:139（PRODUCT_ROOT_DOC_RE）、:100-105（豁免与主仓通道扩全集）、:1181-1252（工作区通道 SPEC-03 四条件）、:216-250（引用图片）；scripts/lib/worktree.mjs:619-622（LICENSE 计根第一层文档）、:794-824 与 :839-861（已提交文档随收口进 doc 组） |
| 4 MEIT 开关与技术栈白名单废弃 | 属实（分支版正确）：随 REQ-20261218-009 废弃删除，存量 meit 字段读取时忽略、保存后不再写回 | scripts/lib/task-settings.mjs:272-273、scripts/lib/testing-policy.mjs:52、scripts/web/actions/settings.mjs:107、:338 |
| 5 发布检查触发与形态 | 属实（分支版正确）：版本从不稳定变为稳定时自动创建，创建即置为已接受（历史留痕「创建并接受」，操作者 release-check，REQ-20261218-013），发布检查需求不计入稳定性判定；发布动作不再写回版本号（第①步只核对，SPEC-23）；十三步确切步骤名与顺序见 f_STEP_KEYS / f_STEP_LABELS | scripts/lib/release-stability.mjs:10-11、:64-80、:146-173；scripts/lib/build-publish.mjs:10、:200-215、:524-557 |
| 6 清单对比「识别不到的文件可手动补充（跨版本沿用）」 | 属实（分支版正确）：三类识别规则 = 技术栈默认规则（读项目配置）+ 用户手动补充；补充路径按项目落盘 runtime/builds/release-diff-declares.json，跨版本沿用（REQ-20261216-018） | scripts/lib/release-inspect.mjs:5-7、:253-303、:413 |
| 7 dev 全量测试失败用例自动重跑一次 | 属实：dev-test 步失败用例按 test-name-pattern 只自动重跑一次，重跑通过该步即通过；main-test 步共用重跑模块（最多两轮、预算内），界面标签同为「失败用例自动重跑一次」——文档按界面标签口径写「自动重跑一次」 | scripts/lib/build-publish.mjs:206、:209、:635-690；scripts/lib/build-main-test.mjs:172-194；scripts/lib/test-rerun.mjs:25-26、:110-119 |
| 附加 版本计划四页签 | 属实（分支版正确）：基本信息 / 清单对比 / 发布 / 需求和 Bug | scripts/web/build.js:52、:498 |
| 附加 看板分栏 | 六档：待接受 / 已接受 / 已计划 / 开发中（含已上报未合回）/ 已合入 / 已完成；「开发中 \| 已合入 \| 已完成」是对 REQ-20261215-003 后三档的准确概括（待测试档与已合入/未合入徽标取消） | scripts/web/actions/board.mjs:23-54；scripts/web/app.js:288-291 |
| 附加 取消合入 | 属实（分支版正确）：人工专属，新建「回退全部提交」与「复制原条目内容」两条待接受需求；已合入无任何退回边 | scripts/lib/core.mjs:100-109、:887-931、:1150-1152 |
| 附加 npm 上传收口 | 分支版基本属实，但「登录凭证失效时先做登录态预检，看板内可直接登录」不实：十三步新流程只携带了凭证失效定性（E401/ENEEDAUTH 直接定性、404 补 whoami 佐证）与 script 启动失败分流，发布前登录态预检与看板内「登录 npm」面板随旧页签淘汰（提示终端登录后重试）；查询版本收口与补传属实；App Store 目标第⑬步跳过（随对应 Apple 项目验证，按本地版本包口径完成） | scripts/lib/build-publish.mjs:117-121（上传通道仅 npm）、:138-158（authRequired 与 whoami 定性）、:270-360（对账 / 查询 / 补传）、:968-995（App Store 跳过）；scripts/tests/ui/build/release-publish-auth-req-20261215-004.test.mjs:1-6（「原修复的用例驱动旧发布页签（随旧机制淘汰）」） |
| 附加 依赖库本地调试模式 | 属实（分支版正确）：js/ts 用 npm install --no-save 链接（清单与锁文件不变）、SwiftPM 用 swift package edit、xcode 工程不支持；合回依赖安装后自动恢复链接；发布 dev-test 步安装后同样恢复，恢复失败该步不通过；Node 栈开关按 node_modules 实际链接态显示——旧版「改动即时生效」表述不准，弃用 | scripts/lib/dep-debug.mjs:1-27；scripts/lib/worktree.mjs:49-50、:1158、:1279；scripts/lib/build-publish.mjs:637-690；scripts/web/i18n.js:2418-2423 |
| 附加 并发度设置范围 | 两版一致且正确：AI 分析 / AI 开发两路各 1～10、默认 3/3（REQ-20261216-003） | scripts/lib/task-settings.mjs:12、:374-376、:463-476 |
| 附加 litenvi 开关（修订轮新发现） | 分支版 FEATURES「是否引入 litenvi 依赖开关按项目保存：开启后…内存环境驱动完整生产逻辑」已过时：现为设置页「V1 / V2 模式」分区（跟随项目依赖（默认）/ V1 / V2 单选；V2 = 项目清单声明 litenvi 家族依赖，验证只跑 lint + 本单关联用例），MEIT 相关表述随 MEIT 废弃一并移除 | scripts/web/i18n.js:2403-2421 |
| 附加 旧五步发布退役 | 旧版「旧五步发布与文档与翻译页签随之退役」属实：发布模块现只有「版本计划 / 分支浏览」两页签，旧步骤键（含内测 beta）经 LEGACY_STEP_KEY 归并到新页签显示；文档核对与翻译随发布检查需求在 dev 上完成 | scripts/web/build.js:49、:54（LEGACY_STEP_KEY）；scripts/lib/scheduled-release.mjs（无旧五步）；REQ-20261220-012 README（发布检查清单） |
| 附加 强制删除带工作区条目 | 旧版「确认风险后也可强制删除」属实（分支版 CHANGELOG 已提），并入 FEATURES 正文 | scripts/lib/item-delete-cleanup.mjs；分支版 CHANGELOG.md:30 |
| 附加 发布检查含许可证唯一 | 旧版「根目录只保留一份许可证正文」属实（发布检查清单第三步），并入 FEATURES 发布检查节；许可证文件恒为无扩展名 LICENSE | agent-team-board/data/requirements/REQ-20261220-012/README.md:24-26；scripts/state-guard.mjs:96-97、:137-139 |
