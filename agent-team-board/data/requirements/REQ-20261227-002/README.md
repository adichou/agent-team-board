# REQ-20261227-002 2.0.3 发布检查第 4 次

- 状态：submitted（待人工接受）
- 创建：2026-12-27T03:36:43.016Z

## 描述

本需求由看板在版本从不稳定变为稳定时自动创建，创建即置为已接受，仅作本次发布检查的留痕记录，不阻塞版本稳定性与发布；发布动作清单如下，如需执行可交 AI 开发按说明处理，处理结论写进本需求的 test-report.md。

## 发布检查（第 4 次）

- 版本计划：BLD-20261226-001 · 2.0.3
- 本次是第 4 次发布检查。
- 依据上一条发布检查（2026-12-26T16:08:02.732Z）之后新建的 Bug（3 个）：BUG-20261227-002（dev 全量测试稳定红灯：REQ-20260916-008 用例 1.5 断言的拦截文案与 BUG-20261226-004 新行为冲突（坏引用块现在被更早拦下并提示正确写法））、BUG-20261227-003（全量测试红灯：引用块缺 method 字段时只报写法不合规，不再写明规格编号与不可解析，回退 REQ-20260916-008 SPEC-1 拦下契约）、BUG-20261227-004（测试夹具按「相对测试文件向上数四级」定位仓库 node_modules，在条目独立工作区内运行时链到不存在的路径，致 ESLint 无法启动、用例批量误报失败）

### 一、把版本号写入 dev 并提交

- 把版本号 2.0.3 写入项目里所有带版本字段的位置（package.json、package-lock.json、存在的插件清单等），并提交到 dev 分支。其中 package.json 的顶层 version 字段按栈目录 package-info 的定点写回口径（setVersion：只替换 version 字符串值、保留文件原格式与其余内容）写入；写回失败（清单读不到、没有可写回的 version 字段等）即停在这里如实说明，不得跳过或伪造，后续发布动作不再执行。

### 二、本次发布变更清单（清单对比）

- 以下变更清单与清单对比页同源（未发布版本以 main 为基准比较 dev），按 SKILLS 文件 / 配置文件 / 产品使用文档 / 对外接口文件四组逐项列出，每个变更项都要检查到。
- 对外接口与配置文件逐项核对路径可达性：文件在仓库里真实存在，package.json（bin、exports 等声明入口）等清单声明能找到它。
- 产品使用文档逐项核对描述准确性：文档内容与这一版实际行为一致。
#### SKILLS 文件

- 修改 skills/atb-dev/tech/node.md

#### 配置文件

- 修改 .claude-plugin/plugin.json
- 修改 .codex-plugin/plugin.json
- 修改 .zcode-plugin/plugin.json
- 新增 arch/protected-paths.json
- 新增 arch/stack-public-api.json
- 修改 eslint.config.mjs
- 修改 package-lock.json
- 修改 package.json

#### 产品使用文档

- 修改 AGENTS_en.md
- 修改 AGENTS.md
- 修改 API-bin_en.md
- 修改 API-bin.md
- 修改 CHANGELOG_en.md
- 修改 CHANGELOG.md
- 修改 DESIGN_en.md
- 修改 DESIGN.md
- 修改 FEATURES_en.md
- 修改 FEATURES.md
- 修改 GUIDE_en.md
- 修改 GUIDE.md
- 修改 README_en.md
- 修改 README.md

#### 对外接口文件

- 修改 scripts/atb.mjs
- 修改 skills/atb-dev/SKILL.md
- 修改 skills/atb-refine/SKILL.md
- 修改 skills/atb-refine/v2.md
- 修改 skills/atb-req/batch.md
- 修改 skills/atb-req/closeout.md
- 修改 skills/atb-req/SKILL.md
- 修改 skills/references/stack-support.md

### 三、逐份核对发布文档是否需要优化

- 逐份核对以下发布文档是否需要随本版内容优化（不存在的自动创建）：README.md、GUIDE.md、CHANGELOG.md、FEATURES.md、AGENTS.md、DESIGN.md 及其语言变体。
- CHANGELOG.md 需要有版本 2.0.3 对应的变更记录段落。
- 根目录只保留一份许可证正文：许可证文件恒为根目录无扩展名的 LICENSE（REQ-20261220-007 口径）；先检查 LICENSE 是否已存在，已有合法许可证时沿用其原许可与版权信息，不再另生成一份。
- 存在多份重复许可证正文时，保留有效主文件并删除多余副本，同步更新发布文档清单与引用；候选文件许可条款有实质差异时，先由人工确认有效许可再清理。
- 完全没有许可证文件时才准备一份：沿用项目清单已声明的许可协议；项目未声明时默认按 MIT 协议准备。
- 需要优化的文档随本需求的 AI 开发完成修改，并完成各语言翻译；翻译沿用「文档与翻译」页签的翻译流程。

### 四、处理结论留痕

- 开发完成后在本需求 test-report.md 写明：本次是第几次、依据了哪些条目或 Bug、每份文档的处理结论，以及本次发布变更清单里每个变更项的检查结论（路径可达性 / 描述准确性，按变更项逐项留痕；四组均无变更时写明已按既有清单复查）。

## 验收标准

- [ ] （待补充）
