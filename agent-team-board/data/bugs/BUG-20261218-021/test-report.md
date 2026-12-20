# 测试报告 — BUG-20261218-021 已发布版本在「清单对比」里显示无变更，看不到当时随版本发布的差异

- 时间：2026-12-18T19:42:47.224Z
- 执行者：dev-loop-30
- 测试框架：node

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261218-021
- 上报时工作区 HEAD：29cdaecdbbf48752802d177b2a9af0d50421628f

已发布版本清单对比改按发布锚点还原：新增 i_releaseAnchorsOf（精确=发布前 main 提交→版本标签；近似=相邻版本标签+页面标注；无法还原=明确提示不静默），清单对比三组/单文件差异/分析提示词三消费口同源接线，未发布版本口径不变；说明行按锚点显示并同步 EN 词条。本单 8 例全绿，受影响既有 017/020 共 8 例全绿，护栏族 32 例全绿，i18n 接线 4 例过，lint 0 错 0 警；界面用例单跑 5 遍全过、同族并行 20 例全过。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-18T20:43:04.792Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261218-021 · 7ff72c7b419f864cb78effccd69067b8302aa518 · `npm run lint` · 通过（退出码 0）
- 2026-12-18T20:45:43.086Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261218-021 · 7ff72c7b419f864cb78effccd69067b8302aa518 · `node --test --test-name-pattern ^(?:SC-01 已发布版本清单对比按发布锚点还原差异且不随后续提交变化|SC-02 已发布版本单文件差异按同一锚点返回内容|SC-03 已发布版本分析提示词按同一锚点生成非空清单|SC-04 缺发布前 main 锚点时按相邻版本标签近似对比并携带标注|SC-05 近似标注在清单对比页面可见且分组正常显示|SC-06 版本标签缺失时明确提示无法还原且提示词接口报错|SC-07 首个版本无相邻标签时明确提示无法还原|SC-08 无法还原提示在清单对比页面可见)$ scripts/tests/ui/build/release-diff-released-bug-20261218-021.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 已发布版本清单对比按发布锚点还原差异且不随后续提交变化
ok 2 - SC-02 已发布版本单文件差异按同一锚点返回内容
ok 3 - SC-03 已发布版本分析提示词按同一锚点生成非空清单
ok 4 - SC-04 缺发布前 main 锚点时按相邻版本标签近似对比并携带标注
ok 5 - SC-05 近似标注在清单对比页面可见且分组正常显示
ok 6 - SC-06 版本标签缺失时明确提示无法还原且提示词接口报错
ok 7 - SC-07 首个版本无相邻标签时明确提示无法还原
ok 8 - SC-08 无法还原提示在清单对比页面可见
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-18T20:45:46.831Z · /Users/adichou/Documents/src/agent-team-board · 41ffe4e8759dacc130ed04baa62652e6f8e9530e · `node --test --test-name-pattern ^(?:SC-01 已发布版本清单对比按发布锚点还原差异且不随后续提交变化|SC-02 已发布版本单文件差异按同一锚点返回内容|SC-03 已发布版本分析提示词按同一锚点生成非空清单|SC-04 缺发布前 main 锚点时按相邻版本标签近似对比并携带标注|SC-05 近似标注在清单对比页面可见且分组正常显示|SC-06 版本标签缺失时明确提示无法还原且提示词接口报错|SC-07 首个版本无相邻标签时明确提示无法还原|SC-08 无法还原提示在清单对比页面可见)$ scripts/tests/ui/build/release-diff-released-bug-20261218-021.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 已发布版本清单对比按发布锚点还原差异且不随后续提交变化
ok 2 - SC-02 已发布版本单文件差异按同一锚点返回内容
ok 3 - SC-03 已发布版本分析提示词按同一锚点生成非空清单
ok 4 - SC-04 缺发布前 main 锚点时按相邻版本标签近似对比并携带标注
ok 5 - SC-05 近似标注在清单对比页面可见且分组正常显示
ok 6 - SC-06 版本标签缺失时明确提示无法还原且提示词接口报错
ok 7 - SC-07 首个版本无相邻标签时明确提示无法还原
ok 8 - SC-08 无法还原提示在清单对比页面可见
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261218-021/1797626300325-23aa25a5`。
