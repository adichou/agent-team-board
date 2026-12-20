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

- 575a512 doc: 合回后 4 处红灯：lint 配置被归入配置变更、白名单路径断言过期、技能文档残留条目编号 BUG-20261218-009
  - `agent-team-board/data/bugs/BUG-20261218-009/README.md`（修改文件）：行 +18 −21
    - + # BUG-20261218-009 发布清单误归类与随包技能文档残留编号
    - + ## 问题现象
    - + 历史 fix-timer 合回后的测试记录有四处失败。共享配置扩展名规则把未声明 atb-lintest 项目的 .atb-lintest.yml 和 .swiftlint.yml 列入「配置变更」。旧路径白名单用例仍把两个 JSON 配置文件当作未归类。发布技能文档守护还发现文档中留有完整条目编号。历史失败对应的具体提交待确认。
    - + 当前基线已有 BUG-20261218-007 的相关实现、测试和文档提交，复跑没有再出现上述失败。
    - + ## 复现步骤
    - + 1. 在发生问题的历史 fix-timer 合回版本的独立检出目录执行 `npm ci`。
    - + 2. 用含变更的 JS 与 Swift 项目夹具运行 `scripts/tests/ui/build/release-diff-rules-req-20261216-018.test.mjs` 中 SC-07 与 SC-13。用例启动真实看板服务，打开发布计划的「清单对比」页签。历史记录显示两个 lint 文件被误归类，两个 JSON 文件的旧断言与已确认规则冲突。
    - + 3. 运行 `scripts/tests/bin/commands/stack-support-doc-packaging-bug-20261217-006.test.mjs` 的 SC-01 和 `scripts/tests/config/package.test.mjs` 的 SC-PACK-01。历史报告显示有技能文件残留完整单号；子用例的原始诊断待确认。
    - + ## 预期行为
    - + - 配置扩展名规则应将 hooks/hooks.json 和 .claude-plugin/plugin.json 归入「配置变更」，其他不匹配任何规则的旧白名单路径仍保留为未归类。
    - + - Swift 项目声明 atb-lintest 时，两个 lint 配置仍按精确文件规则归类。未声明时，这两个文件均不可因通用 YAML 扩展名被归入配置变更。
    - + - 随包技能文档保留原操作规则，使用通用描述替换完整条目编号。
    - + - 验收时复跑四条关联用例，确保全绿且 lint 零错误零警告。沿用现有 lint 规则和 ESLint 配置；受影响的旧预期为 SC-13。
    - + ### 界面展示
    - + 
    - + [打开清单对比交互演示](./ui-demo.html)
    - + 
    - + 「清单对比」页签左侧继续显示配置变更和未归类候选，右侧点击文件行查看差异。演示可切换历史分类与修复后的分类，也可切换项目是否声明 atb-lintest。加载中显示进度提示，空列表显示空态，失败时提供重试。
    - − # BUG-20261218-009 合回后 4 处红灯：lint 配置被归入配置变更、白名单路径断言过期、技能文档残留条目编号
    - − - 状态：submitted（待人工接受）
    - − - 归属：独立 Bug（引入来源见 design.md）
    - − - 创建：2026-12-18T01:29:18.384Z
    - − ## 现象
    - − ## 现象
    - − dev 合回 fix-timer 后全量测试有 4 处红灯，修复已在主工作区完成并验证，但没有条目收纳，一直处于未提交状态：
    - − 1. release-diff-rules-req-20261216-018 SC-07：未声明 atb-lintest 的项目，.atb-lintest.yml / .swiftlint.yml 被归入配置变更。原因是 BUG-20261217-024 的共享扩展名清单把这两个文件无条件归为配置，违背 REQ-20261216-018 SPEC-04。
    - − 2. release-diff-rules-req-20261216-018 SC-13：仍断言 hooks/hooks.json、.claude-plugin/plugin.json 等旧白名单路径不归配置；按 BUG-20261217-023 / 024 已确认的口径（配置按扩展名判定、与目录无关），.json 文件进入配置分组是正确行为。
    - − 3. stack-support-doc-packaging-bug-20261217-006 SC-01 与 SC-PACK-01：随包技能文档正文含完整条目编号（atb-dev/core.md、atb-req/SKILL.md、atb-req/closeout.md）。
    - − ## 期望行为
    - − 1. release-inspect.mjs：共享扩展名规则为两个 lint 配置文件保留 SPEC-04 例外（项目声明 atb-lintest 时仍由 Swift 精确规则计入）。
    - − 2. SC-13 断言按已确认口径校准：.json 两个文件进配置分组；其余非配置扩展名路径不归类的主断言保留。
    - − 3. 三份技能文档去掉正文里的完整单号，改为不带单号的表述。
    - − ## 验收
    - − - 上述 4 条用例转绿，npm run lint 0 错 0 警。
    - − - 不改 lint 规则与 eslint 配置；除第 2 条外不改其他用例。
    - − - 现场已在主工作区 fix-timer 上（release-inspect.mjs、release-diff-rules-req-20261216-018.test.mjs、三份技能文档），认领后可直接复用。
    - − ## 复现步骤
    - − 1.
    - − ## 期望行为
  - `agent-team-board/data/bugs/BUG-20261218-009/design.md`（修改文件）：行 +11 −3
    - + - 引入来源：BUG-20261218-007（经 `atb list` 核验真实存在，状态已合入）。该单修复并合回了同一批问题（lint 配置归类例外、断言校准与技能文档残留单号），本条目登记的是同一批历史失败记录，验收内容为在当前基线复跑四条关联用例确认全绿。
    - + 四处历史红灯同源于 BUG-20261218-007 所描述的问题，已在合回的提交中修复：
    - + 
    - + 1. **lint 配置被误归入「配置变更」**：`scripts/lib/release-inspect.mjs` 的通用扩展名归类规则把未声明 atb-lintest 项目的 `.atb-lintest.yml` / `.swiftlint.yml` 也按 YAML 归入配置变更。修复见提交 `654e92ab5`（fix，8 行新增）。
    - + 2. **旧白名单路径断言过期**：SC-13 旧预期把 `hooks/hooks.json` 与 `.claude-plugin/plugin.json` 排除在归类之外，与已确认的「按扩展名归入配置变更」规则冲突。修复见提交 `1de533751`（test，修订 release-diff-rules 用例预期）。
    - + 3. **随包技能文档残留完整条目编号**：`skills/atb-dev/core.md`、`skills/atb-req/SKILL.md`、`skills/atb-req/closeout.md` 正文留有完整单号，与打包门禁（BUG-20261217-006 引入的扫描）冲突。修复见提交 `439ae64af`（doc，改用通用描述）。
    - + 
    - + 三个提交均属于 BUG-20261218-007 的收口提交，已包含在本条目工作区的基线中；本条目无需新的代码改动，只做复跑验收与归因留痕。
    - + 
    - + 不新写代码：在当前基线复跑 README 指定的四条关联用例（SC-07、SC-13、SC-01、SC-PACK-01）与项目 lint，确认全绿、lint 零错误零警告后上报。沿用现有 lint 规则与 ESLint 配置，不改用例、不改 lint 规则换取通过。
    - + 
    - − - 引入来源：REQ-… / BUG-…（编号需经 `atb list` 核验真实存在）
    - − - 引入来源：未定位（排查过程：…）
    - − - （登记时暂空：尚未排查）
## 产品文档变更

- 本轮无

## 本次合回的文件

- `agent-team-board/data/bugs/BUG-20261218-009/README.md`
- `agent-team-board/data/bugs/BUG-20261218-009/design.md`

## 界面数据

```dev-changes-json
{"itemId":"BUG-20261218-009","commits":1,"excluded":0,"unreadable":[],"lineStats":{"added":0,"modified":0,"deleted":0},"timeline":[{"short":"575a512","subject":"doc: 合回后 4 处红灯：lint 配置被归入配置变更、白名单路径断言过期、技能文档残留条目编号 BUG-20261218-009","config":[],"tests":[],"api":[],"docs":[{"path":"agent-team-board/data/bugs/BUG-20261218-009/README.md","status":"M","lines":{"added":["# BUG-20261218-009 发布清单误归类与随包技能文档残留编号","## 问题现象","历史 fix-timer 合回后的测试记录有四处失败。共享配置扩展名规则把未声明 atb-lintest 项目的 .atb-lintest.yml 和 .swiftlint.yml 列入「配置变更」。旧路径白名单用例仍把两个 JSON 配置文件当作未归类。发布技能文档守护还发现文档中留有完整条目编号。历史失败对应的具体提交待确认。","当前基线已有 BUG-20261218-007 的相关实现、测试和文档提交，复跑没有再出现上述失败。","## 复现步骤","1. 在发生问题的历史 fix-timer 合回版本的独立检出目录执行 \u0060npm ci\u0060。","2. 用含变更的 JS 与 Swift 项目夹具运行 \u0060scripts/tests/ui/build/release-diff-rules-req-20261216-018.test.mjs\u0060 中 SC-07 与 SC-13。用例启动真实看板服务，打开发布计划的「清单对比」页签。历史记录显示两个 lint 文件被误归类，两个 JSON 文件的旧断言与已确认规则冲突。","3. 运行 \u0060scripts/tests/bin/commands/stack-support-doc-packaging-bug-20261217-006.test.mjs\u0060 的 SC-01 和 \u0060scripts/tests/config/package.test.mjs\u0060 的 SC-PACK-01。历史报告显示有技能文件残留完整单号；子用例的原始诊断待确认。","## 预期行为","- 配置扩展名规则应将 hooks/hooks.json 和 .claude-plugin/plugin.json 归入「配置变更」，其他不匹配任何规则的旧白名单路径仍保留为未归类。","- Swift 项目声明 atb-lintest 时，两个 lint 配置仍按精确文件规则归类。未声明时，这两个文件均不可因通用 YAML 扩展名被归入配置变更。","- 随包技能文档保留原操作规则，使用通用描述替换完整条目编号。","- 验收时复跑四条关联用例，确保全绿且 lint 零错误零警告。沿用现有 lint 规则和 ESLint 配置；受影响的旧预期为 SC-13。","### 界面展示","","[打开清单对比交互演示](./ui-demo.html)","","「清单对比」页签左侧继续显示配置变更和未归类候选，右侧点击文件行查看差异。演示可切换历史分类与修复后的分类，也可切换项目是否声明 atb-lintest。加载中显示进度提示，空列表显示空态，失败时提供重试。"],"removed":["# BUG-20261218-009 合回后 4 处红灯：lint 配置被归入配置变更、白名单路径断言过期、技能文档残留条目编号","- 状态：submitted（待人工接受）","- 归属：独立 Bug（引入来源见 design.md）","- 创建：2026-12-18T01:29:18.384Z","## 现象","## 现象","dev 合回 fix-timer 后全量测试有 4 处红灯，修复已在主工作区完成并验证，但没有条目收纳，一直处于未提交状态：","1. release-diff-rules-req-20261216-018 SC-07：未声明 atb-lintest 的项目，.atb-lintest.yml / .swiftlint.yml 被归入配置变更。原因是 BUG-20261217-024 的共享扩展名清单把这两个文件无条件归为配置，违背 REQ-20261216-018 SPEC-04。","2. release-diff-rules-req-20261216-018 SC-13：仍断言 hooks/hooks.json、.claude-plugin/plugin.json 等旧白名单路径不归配置；按 BUG-20261217-023 / 024 已确认的口径（配置按扩展名判定、与目录无关），.json 文件进入配置分组是正确行为。","3. stack-support-doc-packaging-bug-20261217-006 SC-01 与 SC-PACK-01：随包技能文档正文含完整条目编号（atb-dev/core.md、atb-req/SKILL.md、atb-req/closeout.md）。","## 期望行为","1. release-inspect.mjs：共享扩展名规则为两个 lint 配置文件保留 SPEC-04 例外（项目声明 atb-lintest 时仍由 Swift 精确规则计入）。","2. SC-13 断言按已确认口径校准：.json 两个文件进配置分组；其余非配置扩展名路径不归类的主断言保留。","3. 三份技能文档去掉正文里的完整单号，改为不带单号的表述。","## 验收","- 上述 4 条用例转绿，npm run lint 0 错 0 警。","- 不改 lint 规则与 eslint 配置；除第 2 条外不改其他用例。","- 现场已在主工作区 fix-timer 上（release-inspect.mjs、release-diff-rules-req-20261216-018.test.mjs、三份技能文档），认领后可直接复用。","## 复现步骤","1.","## 期望行为"],"addedOmitted":0,"removedOmitted":0,"hunks":[{"start":1,"rows":[{"k":"del","t":"# BUG-20261218-009 合回后 4 处红灯：lint 配置被归入配置变更、白名单路径断言过期、技能文档残留条目编号"},{"k":"add","t":"# BUG-20261218-009 发布清单误归类与随包技能文档残留编号"},{"k":"ctx","t":""},{"k":"del","t":"- 状态：submitted（待人工接受）"},{"k":"del","t":"- 归属：独立 Bug（引入来源见 design.md）"},{"k":"del","t":"- 创建：2026-12-18T01:29:18.384Z"},{"k":"add","t":"## 问题现象"},{"k":"ctx","t":""},{"k":"del","t":"## 现象"},{"k":"add","t":"历史 fix-timer 合回后的测试记录有四处失败。共享配置扩展名规则把未声明 atb-lintest 项目的 .atb-lintest.yml 和 .swiftlint.yml 列入「配置变更」。旧路径白名单用例仍把两个 JSON 配置文件当作未归类。发布技能文档守护还发现文档中留有完整条目编号。历史失败对应的具体提交待确认。"},{"k":"ctx","t":""},{"k":"del","t":"## 现象"},{"k":"del","t":"dev 合回 fix-timer 后全量测试有 4 处红灯，修复已在主工作区完成并验证，但没有条目收纳，一直处于未提交状态："},{"k":"del","t":"1. release-diff-rules-req-20261216-018 SC-07：未声明 atb-lintest 的项目，.atb-lintest.yml / .swiftlint.yml 被归入配置变更。原因是 BUG-20261217-024 的共享扩展名清单把这两个文件无条件归为配置，违背 REQ-20261216-018 SPEC-04。"},{"k":"del","t":"2. release-diff-rules-req-20261216-018 SC-13：仍断言 hooks/hooks.json、.claude-plugin/plugin.json 等旧白名单路径不归配置；按 BUG-20261217-023 / 024 已确认的口径（配置按扩展名判定、与目录无关），.json 文件进入配置分组是正确行为。"},{"k":"del","t":"3. stack-support-doc-packaging-bug-20261217-006 SC-01 与 SC-PACK-01：随包技能文档正文含完整条目编号（atb-dev/core.md、atb-req/SKILL.md、atb-req/closeout.md）。"},{"k":"add","t":"当前基线已有 BUG-20261218-007 的相关实现、测试和文档提交，复跑没有再出现上述失败。"},{"k":"ctx","t":""},{"k":"del","t":"## 期望行为"},{"k":"del","t":"1. release-inspect.mjs：共享扩展名规则为两个 lint 配置文件保留 SPEC-04 例外（项目声明 atb-lintest 时仍由 Swift 精确规则计入）。"},{"k":"del","t":"2. SC-13 断言按已确认口径校准：.json 两个文件进配置分组；其余非配置扩展名路径不归类的主断言保留。"},{"k":"del","t":"3. 三份技能文档去掉正文里的完整单号，改为不带单号的表述。"},{"k":"add","t":"## 复现步骤"},{"k":"ctx","t":""},{"k":"del","t":"## 验收"},{"k":"del","t":"- 上述 4 条用例转绿，npm run lint 0 错 0 警。"},{"k":"del","t":"- 不改 lint 规则与 eslint 配置；除第 2 条外不改其他用例。"},{"k":"del","t":"- 现场已在主工作区 fix-timer 上（release-inspect.mjs、release-diff-rules-req-20261216-018.test.mjs、三份技能文档），认领后可直接复用。"},{"k":"add","t":"1. 在发生问题的历史 fix-timer 合回版本的独立检出目录执行 \u0060npm ci\u0060。"},{"k":"add","t":"2. 用含变更的 JS 与 Swift 项目夹具运行 \u0060scripts/tests/ui/build/release-diff-rules-req-20261216-018.test.mjs\u0060 中 SC-07 与 SC-13。用例启动真实看板服务，打开发布计划的「清单对比」页签。历史记录显示两个 lint 文件被误归类，两个 JSON 文件的旧断言与已确认规则冲突。"},{"k":"add","t":"3. 运行 \u0060scripts/tests/bin/commands/stack-support-doc-packaging-bug-20261217-006.test.mjs\u0060 的 SC-01 和 \u0060scripts/tests/config/package.test.mjs\u0060 的 SC-PACK-01。历史报告显示有技能文件残留完整单号；子用例的原始诊断待确认。"},{"k":"ctx","t":""},{"k":"del","t":"## 复现步骤"},{"k":"add","t":"## 预期行为"},{"k":"ctx","t":""},{"k":"del","t":"1."},{"k":"add","t":"- 配置扩展名规则应将 hooks/hooks.json 和 .claude-plugin/plugin.json 归入「配置变更」，其他不匹配任何规则的旧白名单路径仍保留为未归类。"},{"k":"add","t":"- Swift 项目声明 atb-lintest 时，两个 lint 配置仍按精确文件规则归类。未声明时，这两个文件均不可因通用 YAML 扩展名被归入配置变更。"},{"k":"add","t":"- 随包技能文档保留原操作规则，使用通用描述替换完整条目编号。"},{"k":"add","t":"- 验收时复跑四条关联用例，确保全绿且 lint 零错误零警告。沿用现有 lint 规则和 ESLint 配置；受影响的旧预期为 SC-13。"},{"k":"ctx","t":""},{"k":"del","t":"## 期望行为"},{"k":"add","t":"### 界面展示"},{"k":"add","t":""},{"k":"add","t":"[打开清单对比交互演示](./ui-demo.html)"},{"k":"add","t":""},{"k":"add","t":"「清单对比」页签左侧继续显示配置变更和未归类候选，右侧点击文件行查看差异。演示可切换历史分类与修复后的分类，也可切换项目是否声明 atb-lintest。加载中显示进度提示，空列表显示空态，失败时提供重试。"}]}]}},{"path":"agent-team-board/data/bugs/BUG-20261218-009/design.md","status":"M","lines":{"added":["- 引入来源：BUG-20261218-007（经 \u0060atb list\u0060 核验真实存在，状态已合入）。该单修复并合回了同一批问题（lint 配置归类例外、断言校准与技能文档残留单号），本条目登记的是同一批历史失败记录，验收内容为在当前基线复跑四条关联用例确认全绿。","四处历史红灯同源于 BUG-20261218-007 所描述的问题，已在合回的提交中修复：","","1. **lint 配置被误归入「配置变更」**：\u0060scripts/lib/release-inspect.mjs\u0060 的通用扩展名归类规则把未声明 atb-lintest 项目的 \u0060.atb-lintest.yml\u0060 / \u0060.swiftlint.yml\u0060 也按 YAML 归入配置变更。修复见提交 \u0060654e92ab5\u0060（fix，8 行新增）。","2. **旧白名单路径断言过期**：SC-13 旧预期把 \u0060hooks/hooks.json\u0060 与 \u0060.claude-plugin/plugin.json\u0060 排除在归类之外，与已确认的「按扩展名归入配置变更」规则冲突。修复见提交 \u00601de533751\u0060（test，修订 release-diff-rules 用例预期）。","3. **随包技能文档残留完整条目编号**：\u0060skills/atb-dev/core.md\u0060、\u0060skills/atb-req/SKILL.md\u0060、\u0060skills/atb-req/closeout.md\u0060 正文留有完整单号，与打包门禁（BUG-20261217-006 引入的扫描）冲突。修复见提交 \u0060439ae64af\u0060（doc，改用通用描述）。","","三个提交均属于 BUG-20261218-007 的收口提交，已包含在本条目工作区的基线中；本条目无需新的代码改动，只做复跑验收与归因留痕。","","不新写代码：在当前基线复跑 README 指定的四条关联用例（SC-07、SC-13、SC-01、SC-PACK-01）与项目 lint，确认全绿、lint 零错误零警告后上报。沿用现有 lint 规则与 ESLint 配置，不改用例、不改 lint 规则换取通过。",""],"removed":["- 引入来源：REQ-… / BUG-…（编号需经 \u0060atb list\u0060 核验真实存在）","- 引入来源：未定位（排查过程：…）","- （登记时暂空：尚未排查）"],"addedOmitted":0,"removedOmitted":0,"hunks":[{"start":6,"rows":[{"k":"ctx","t":""},{"k":"ctx","t":"本 Bug 由哪个需求 / Bug 引入？登记时可暂空或写「未定位」，修复阶段必须归因（三选一，禁止编造）："},{"k":"ctx","t":""},{"k":"del","t":"- 引入来源：REQ-… / BUG-…（编号需经 \u0060atb list\u0060 核验真实存在）"},{"k":"del","t":"- 引入来源：未定位（排查过程：…）"},{"k":"del","t":"- （登记时暂空：尚未排查）"},{"k":"add","t":"- 引入来源：BUG-20261218-007（经 \u0060atb list\u0060 核验真实存在，状态已合入）。该单修复并合回了同一批问题（lint 配置归类例外、断言校准与技能文档残留单号），本条目登记的是同一批历史失败记录，验收内容为在当前基线复跑四条关联用例确认全绿。"},{"k":"ctx","t":""},{"k":"ctx","t":"## 根因分析"},{"k":"ctx","t":""},{"k":"add","t":"四处历史红灯同源于 BUG-20261218-007 所描述的问题，已在合回的提交中修复："},{"k":"add","t":""},{"k":"add","t":"1. **lint 配置被误归入「配置变更」**：\u0060scripts/lib/release-inspect.mjs\u0060 的通用扩展名归类规则把未声明 atb-lintest 项目的 \u0060.atb-lintest.yml\u0060 / \u0060.swiftlint.yml\u0060 也按 YAML 归入配置变更。修复见提交 \u0060654e92ab5\u0060（fix，8 行新增）。"},{"k":"add","t":"2. **旧白名单路径断言过期**：SC-13 旧预期把 \u0060hooks/hooks.json\u0060 与 \u0060.claude-plugin/plugin.json\u0060 排除在归类之外，与已确认的「按扩展名归入配置变更」规则冲突。修复见提交 \u00601de533751\u0060（test，修订 release-diff-rules 用例预期）。"},{"k":"add","t":"3. **随包技能文档残留完整条目编号**：\u0060skills/atb-dev/core.md\u0060、\u0060skills/atb-req/SKILL.md\u0060、\u0060skills/atb-req/closeout.md\u0060 正文留有完整单号，与打包门禁（BUG-20261217-006 引入的扫描）冲突。修复见提交 \u0060439ae64af\u0060（doc，改用通用描述）。"},{"k":"add","t":""},{"k":"add","t":"三个提交均属于 BUG-20261218-007 的收口提交，已包含在本条目工作区的基线中；本条目无需新的代码改动，只做复跑验收与归因留痕。"},{"k":"add","t":""},{"k":"ctx","t":"## 方案"},{"k":"ctx","t":""},{"k":"add","t":"不新写代码：在当前基线复跑 README 指定的四条关联用例（SC-07、SC-13、SC-01、SC-PACK-01）与项目 lint，确认全绿、lint 零错误零警告后上报。沿用现有 lint 规则与 ESLint 配置，不改用例、不改 lint 规则换取通过。"},{"k":"add","t":""},{"k":"ctx","t":"**开源选型（REQ-20260909-015）**：动手自研前先评估是否有成熟、维护中的开源库，优先复用——以依赖方式引入"},{"k":"ctx","t":"（Node/Web 项目走 npm，Apple 平台走 SPM / CocoaPods），禁止复制开源库源码进项目仓库；仅当库无包分发渠道"},{"k":"ctx","t":"且确需使用时才允许 vendor（内嵌源码），须在 licenses.md 标注复制范围与原因。License 只用开源友好白名单："}]}]}}],"productDocs":[],"entryFields":[]}],"config":[],"deps":{"files":[],"added":[],"changed":[],"removed":[]},"tests":[],"api":[],"docs":[{"path":"agent-team-board/data/bugs/BUG-20261218-009/README.md","status":"M"},{"path":"agent-team-board/data/bugs/BUG-20261218-009/design.md","status":"M"}],"productDocs":[],"entryFields":[],"testCases":{"total":null,"invalidRefs":[]}}
```
