# 测试报告 — REQ-20261220-012 2.0.2 发布检查第 3 次

- 时间：2026-12-20T14:29:09.657Z
- 执行者：worker-1
- 测试框架：litenvi-node v2：npm run lint + 本单关联用例（发布检查类条目，人工核对处理结论）

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261220-012
- 上报时工作区 HEAD：62b540e038e620f5eb45e61e323cf3f0bf5bad62

2.0.2 发布检查第 3 次收口：版本号 2.0.2 已在 dev 全部就位（package.json、package-lock.json、三个宿主插件清单共 5 文件 6 处一致，无需写回）；CHANGELOG 中英补上缺失的 2.0.2 段落（上一轮报告声称已有、实际 dev 无此段）；GUIDE/FEATURES/DESIGN 中英按 2.0.2 实际行为逐份更新（旧「待测试」栏、五步发布流程、App Store 六步与内测步、并发度、beta 标题等滞后描述按当前代码改写），README/AGENTS 中英核对到位并修复 skills 死链；LICENSE 保持唯一。npm run lint 0 错误 0 警告，本单关联用例 24 例全过。发布/推送/npm 上传由人工发起。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

## 处理依据（第 3 次）

本次是第 3 次发布检查，依据上次发布检查（REQ-20261220-007，2026-12-20T09:53:00.699Z）之后新建的 8 个 Bug：

- BUG-20261220-010 复制分析提示词移到添加文件按钮左边（submitted，未合入，不随本版写进文档）
- BUG-20261220-011 清单对比中的添加文件要改成弹层提示（submitted，未合入）
- BUG-20261220-012 清单对比添加文件到清单后自动滚动到第一个文件（submitted，未合入）
- BUG-20261220-013 清单对比默认规则识别不到 scripts/atb.mjs（submitted，未合入）
- BUG-20261220-014 清单对比左栏操作后刷新并滚动到顶部（submitted，未合入）
- BUG-20261220-015 版本检查保证清单对比中变更项都检查到（submitted，未合入）
- BUG-20261220-016 设置页上架目标 App Store 说明文案与十三步动作清单一致（已合入，修复已在 dev）
- BUG-20261220-017 设置页上架目标说明与 2.0.2 发布模块页签结构一致（开发中，另一执行者实施中）

口径：发布文档以实际已合入 dev 的行为为依据描述（8 个单中仅 BUG-016 的修复在 dev，其余不提前写进文档）；设置页界面文案类滞后由 BUG-016 修复、BUG-017 处理中，本单负责发布文档本身。

## 每份文档的处理结论

| 文档 | 结论 |
| --- | --- |
| CHANGELOG.md | 优化：补「2.0.2 多技术栈、发布检查与清单对比」段落（此前缺 2.0.2 段），按状态与发布 / 多技术栈 / 看板与条目 / 工程与稳定性归纳，共 47 项需求 + 105 项缺陷（取自版本计划 BLD-20261220-001） |
| CHANGELOG_en.md | 优化：同步英文 2.0.2 段落 |
| GUIDE.md | 优化：验收节按「已合入」独立状态改写（删「待测试」栏与徽标口径）；「发一个版本」按四页签（基本信息 / 清单对比 / 发布 / 需求和 Bug）+ 发布检查 + 十三步动作清单 + 查询版本 / 补传重写；App Store 段改为十三步统一、第⑬步本地版本包口径；skills 死链改为 skills/atb-req/SKILL.md |
| GUIDE_en.md | 优化：同步以上英文更新 |
| FEATURES.md | 优化：适用版本 2.0.1→2.0.2；「待测试：已合入与未合入」节改「已合入：发布候选」；并发度改设置可配（默认 3，1～10）；版本发布节整节重写（四页签 + 发布检查 + 十三步清单 + 上架目标三类口径），删除已退场的内测 / ASC 上架检测描述；代码检视摘要补产品文档统计与增删改行数；定时测试补首轮失败重跑转通过也提 Bug；删「beta 看板标题」句（现仅显示项目名） |
| FEATURES_en.md | 优化：同步以上英文更新 |
| DESIGN.md | 优化：「发布管理」整节从旧五步 / cherry-pick 挑选合并 / 推送人工最后一道门改为「版本号 + 稳定性」模型并更新技术方案与图（release-stability / release-inspect / build-publish / build-publish-store）；「认领时快照归因」改为独立工作区口径；状态机兜底改为已合入 / 已完成系统自动置入 |
| DESIGN_en.md | 优化：同步以上英文更新 |
| README.md | 微调：任务管理 skill 死链 skills/agent-team-board/SKILL.md → skills/atb-req/SKILL.md；其余 2.0.2 内容上一轮已核对到位 |
| README_en.md | 微调：同步死链修复 |
| AGENTS.md | 无需优化：上一轮已按 BLD-20261220-001（2.0.2）复核更新，本轮核对无滞后 |
| AGENTS_en.md | 无需优化：同上 |
| LICENSE | 无需处理：唯一许可证正文（无扩展名 MIT，Copyright (c) 2026 adi chou）；git ls-files 无 LICENSE.md 等重复副本，沿用原许可与版权信息，未新生成 |

## 验证明细

- 命令：`npm run lint` —— 通过（0 错误 0 警告，退出码 0），工作区 /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261220-012。
- 命令：`node --test scripts/tests/bin/commands/plugin-publish-req-20261126-001.test.mjs scripts/tests/config/package.test.mjs` —— 24 例全部通过（0 失败）。首次运行 2 例红灯（SC-NPM-04 / SC-NPM-05：工作区未装 node_modules，夹具依赖 cron-parser 未准备），`npm install` 后复跑全绿；依赖安装只补 node_modules，未改任何跟踪文件。
- 版本一致性由 SC-NPM-02「包入口存在且各清单版本一致」用例守护并在本轮通过；本单为发布检查记录单，无本单新行为、无新增用例（test-cases.md 声明不登记 code-ref 引用块）。

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-20T15:13:26.845Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261220-012 · 5b32537460949ebf6aabd716df0787c3a6d7333e · `npm run lint` · 通过（退出码 0）

## 合回后复验

依赖清单和锁文件无变更，无需安装。

关联用例尚未运行。

完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/REQ-20261220-012/1797779606717-e34c1d79`。
