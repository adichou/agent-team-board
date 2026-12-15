# REQ-20261215-008 插件瘦身：技能只留壳，正文随 atb init 复制到项目 agent-team-board/runtime/skills

- 状态：submitted（待人工接受）
- 创建：2026-12-15T12:34:14.596Z

## 描述

## 背景

现在技能正文（skills/ 下 20 个文档，约 188K，含 references/）只在插件里，路径随宿主和安装方式变化（例如 zcode 的插件缓存目录、全局 node_modules）。使用方项目里没有这些文件，所以 lint 报错想引导 Agent 去读某份文档时，写不出一个在所有项目都能读到的路径。

atb 已经有一个成熟做法可以沿用：skills/atb-req/batch.md 每次初始化都复制到项目的 agent-team-board/runtime/dispatch/worker-spec.md，提示词引用项目内路径，插件升级不会悬空（batch.mjs 里 f_ensureDispatch）。

hooks 不能代替技能：现有 hooks 全是 PreToolUse 守卫（拦状态直写、拦流程外提交），不负责让宿主发现技能；技能靠插件清单的 skills 注册和 description 自动触发。hooks 在各宿主之间差别最大（已有 hooks.json 和 hooks/codex.json 两套），技能和命令是三个宿主清单共用的。

## 规格

1. 插件里每个技能的 SKILL.md 改成壳：保留 frontmatter 的 name 和 description（触发条件不变），正文只写一句——读取项目内 agent-team-board/runtime/skills/<技能名>/SKILL.md 并执行；项目内文件不存在时先执行 atb init，仍读不到再读插件内同路径的源文件。
2. atb init 把插件内整个 skills/ 目录原样复制到 agent-team-board/runtime/skills/（含 references/ 和各技能的子文件，目录结构不变）；每次初始化（atb init、启动服务、refine 领取）都从插件当前版本刷新，与 worker-spec 的刷新行为一致。
3. 命令（/req、/bug、/dev、/board）、脚本和守卫 hooks 留在插件里不变；插件清单的 skills 注册保留。插件包内仍带完整的 skills/ 源文件，作为复制来源和兜底。
4. 技能正文里指向参考文档和兄弟技能的链接，改成项目内固定路径 agent-team-board/runtime/skills/…；atb 生成的各类提示词（loop prompt、refine 提示词、看板上复制的提示词）里引用技能文档的，同样改成项目内路径。
5. 项目根下进 git 的扩展技能（skills/atb-*-ext/）不变，通用技能仍在项目根下读取它们。
6. atb 本仓库自身：复制机制不做特例；但本仓库开发和修改技能的源头仍是版本库内的 skills/，源文件与 runtime 副本在开发期间可能不一致，atb 的扩展技能里指向 ../references/ 的链接继续指向源文件。
7. 项目内副本的保护：runtime/skills/ 不受认领锁保护，可能被就地修改。每次初始化刷新纠正之外，在守护用例或守卫里加一项检查：副本与插件源文件不一致时给出提示（是否阻断由分析阶段决定）。
8. 同步更新读取技能文件的守护用例（现有 config 分区里按 skillsDir 读取技能文件的用例），覆盖：壳文件只含指引、复制后项目内路径存在且与源文件一致、刷新后旧副本被替换。

## 未覆盖范围

- atb-swift-lint 的 Swift Checker 没有配置工厂，检查文案引用项目内路径的做法由该仓库自行决定。
- 方法体内的「// 输入：」「// 预期 N：」标注不在本单范围。

## 关联需求

- 本仓库 REQ-20261215-006（参考文档防忽略）：其第 6 项「文档下发到项目」被本单第 2 项包含，第 7 项「atb 自身处理」被本单第 6 项包含；其余各项（技能主干写明要求、检查文案引用文档、守护用例）与本单改的是同一批文件，是否合并待定。
- atb-eslint-plugin REQ-20261215-005、atb-swift-lint REQ-20261215-005（四要素逐项检查与报错文案）。

## 验收标准

- [ ] （待补充）
