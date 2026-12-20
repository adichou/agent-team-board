# 测试报告 — REQ-20261216-018 清单对比的文件识别规则改为：技术栈默认规则读项目配置 + 接入者补充声明，补充项跨版本沿用

- 时间：2026-12-16T18:49:26.270Z
- 执行者：dev-conflict-5
- 测试框架：node

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261216-018
- 上报时工作区 HEAD：d7cdfc9c7bf618d885d0599a0c2bc50c71d105e7

二次合回冲突解决（dev-conflict-5）：合回时与 dev 新合入的 BUG-20261216-017（stabilityChip 已发布固化稳定徽标、renderInfoPane 改 meta-grid 三列网格）及 REQ-20261216-015（goto-item 移出写锁清单、改走 f_applicationActions 通路）在 scripts/web/build.js 再冲突，按原整合契约解决，dev 侧改动与本单添加面板八个事件绑定全部保留，合并提交 9c73e9e62；复测 npm run lint 0 错 0 警，登记 18 例+既有 2 例=20/20 绿（合跑+单跑循环 3 遍），同族六文件并行 31 例 27 绿，4 例失败与上轮同一集合（016 SC-01+BUG-20261216-018 三例旧白名单断言，纯 dev 快照复跑证明非本轮引入，跨单遗留待对应条目修订），BUG-017 自带 4 例并行全绿证明并存。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

### 二次冲突怎么解的（两侧功能都保留）

上一轮上报（run-20261217-1158）后合回 dev 再次同步冲突：期间 dev 又合入 BUG-20261216-017（基本信息
stabilityChip 对已发布版本固化稳定徽标、renderInfoPane 改 .meta-grid 三列网格）与 REQ-20261216-015
（[data-goto-item] 详情入口移出已发布写锁清单 VERSION_WRITE_CONTROLS、改走 app.js 顶层
f_applicationActions 通路），与本单停放分支在 `scripts/web/build.js` 再冲突（release-inspect.mjs 与
actions/build.mjs 本轮 dev 无新增改动，自动合并成功）。按 design.md 原整合契约解决，只此一处冲突块：
本单添加面板八个事件绑定（data-diff-addopen / data-diff-addgroup / data-diff-add-file / bldDiffAddCat /
#bldDiffAddManual / data-diff-add-cancel / data-diff-add-go / data-diff-remove）与 dev 侧
REQ-20261216-015 注释更新双方并集保留，行为代码两侧零回退；合并提交 9c73e9e62，工作区干净，
全仓无残留冲突标记，node --check 语法通过。

### 复测结果（验收合同不变，仍为登记 18 例 + 既有 2 例）

- `npm run lint`（eslint . --max-warnings 0）：退出码 0，0 错误 0 警告。
- 本单 18 例登记用例（release-diff-rules-req-20261216-018 13 例 + release-diff-add-files-req-20261216-018
  5 例）+ 既有修订 2 例（release-diff-req-20261215-004）：合并后三文件合跑 20/20 绿；页面用例单跑循环
  3 遍，每遍均 20/20 绿。
- 同族并行：六文件（上三文件 + release-diff-layout-req-20261216-016 4 例 + release-diff-bug-20261216-018
  3 例 + release-info-layout-bug-20261216-017 4 例）并行 31 例，27 绿 4 失败。4 例失败与上一轮记录完全
  同一集合（016 布局 SC-01 + BUG-20261216-018 SC-01～03，仍按旧白名单断言「四类变更共列 4 个文件」），
  并用纯 dev 快照（96a5ae10a 临时工作区）复跑对照：同 7 例在 dev 上全绿——失败非本轮整合引入，而是本单
  SPEC-09 删除写死路径表的预期行为变更所致，仍属跨单遗留（不属本单合同，待对应条目分析修订用例）。
  BUG-017 自带 4 例与 016 其余 3 例在并行中全绿，证明本轮合并后 BUG-017 / REQ-015 / 016 布局与本单
  功能真实并存。未删改任何已确认用例，未调整 lint 规则。

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-16T19:00:46.468Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261216-018 · 5bb485681db5c819a99ba06bb0964d59fa31d975 · `npm run lint` · 通过（退出码 0）
- 2026-12-16T19:02:11.321Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261216-018 · 5bb485681db5c819a99ba06bb0964d59fa31d975 · `node --test --test-name-pattern ^(?:SC-01 三来源合并且用户分类优先|SC-08 多栈并存时两种默认规则都适用|SC-02 JS 默认规则读 bin main exports 与配置名单|SC-03 JS 文档优先取 files 里的 Markdown|SC-04 无 files 文档时回退 npm 默认与七类文档名|SC-05 SwiftPM 默认规则读目标目录与库产品|SC-06 声明 atb-lintest 时 lint 配置计入配置变更|SC-07 未声明 atb-lintest 时 lint 配置不进配置变更|SC-11 补充声明校验与未入库路径标注|SC-12 补充跨版本沿用、改判与移出|SC-09 未识别技术栈时如实提示并只列手动添加|SC-13 旧白名单路径不再默认归类|SC-10 清单解析失败时规则不生效并保留手动结果)$ scripts/tests/ui/build/release-diff-rules-req-20261216-018.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 三来源合并且用户分类优先
ok 2 - SC-02 JS 默认规则读 bin main exports 与配置名单
ok 3 - SC-03 JS 文档优先取 files 里的 Markdown
ok 4 - SC-04 无 files 文档时回退 npm 默认与七类文档名
ok 5 - SC-05 SwiftPM 默认规则读目标目录与库产品
ok 6 - SC-06 声明 atb-lintest 时 lint 配置计入配置变更
ok 7 - SC-07 未声明 atb-lintest 时 lint 配置不进配置变更
ok 8 - SC-08 多栈并存时两种默认规则都适用
ok 9 - SC-09 未识别技术栈时如实提示并只列手动添加
ok 10 - SC-10 清单解析失败时规则不生效并保留手动结果
ok 11 - SC-11 补充声明校验与未入库路径标注
ok 12 - SC-12 补充跨版本沿用、改判与移出
ok 13 - SC-13 旧白名单路径不再默认归类
````

- 2026-12-16T19:02:13.525Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261216-018 · 5bb485681db5c819a99ba06bb0964d59fa31d975 · `node --test --test-name-pattern ^(?:SC-14 添加文件面板勾选候选并添加到指定分组|SC-15 分组旁加号预选该组分类|SC-18 面板空态与手填路径的未入库标注|SC-16 补充标记悬停说明与行上移出|SC-17 未识别技术栈时页签顶部提示)$ scripts/tests/ui/build/release-diff-add-files-req-20261216-018.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-14 添加文件面板勾选候选并添加到指定分组
ok 2 - SC-15 分组旁加号预选该组分类
ok 3 - SC-16 补充标记悬停说明与行上移出
ok 4 - SC-17 未识别技术栈时页签顶部提示
ok 5 - SC-18 面板空态与手填路径的未入库标注
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-16T19:02:16.969Z · /Users/adichou/Documents/src/agent-team-board · 67ad07bdf18d6d74f15fda70cb660ef1bc4022b3 · `node --test --test-name-pattern ^(?:SC-01 三来源合并且用户分类优先|SC-08 多栈并存时两种默认规则都适用|SC-02 JS 默认规则读 bin main exports 与配置名单|SC-03 JS 文档优先取 files 里的 Markdown|SC-04 无 files 文档时回退 npm 默认与七类文档名|SC-05 SwiftPM 默认规则读目标目录与库产品|SC-06 声明 atb-lintest 时 lint 配置计入配置变更|SC-07 未声明 atb-lintest 时 lint 配置不进配置变更|SC-11 补充声明校验与未入库路径标注|SC-12 补充跨版本沿用、改判与移出|SC-09 未识别技术栈时如实提示并只列手动添加|SC-13 旧白名单路径不再默认归类|SC-10 清单解析失败时规则不生效并保留手动结果)$ scripts/tests/ui/build/release-diff-rules-req-20261216-018.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 三来源合并且用户分类优先
ok 2 - SC-02 JS 默认规则读 bin main exports 与配置名单
ok 3 - SC-03 JS 文档优先取 files 里的 Markdown
ok 4 - SC-04 无 files 文档时回退 npm 默认与七类文档名
ok 5 - SC-05 SwiftPM 默认规则读目标目录与库产品
ok 6 - SC-06 声明 atb-lintest 时 lint 配置计入配置变更
ok 7 - SC-07 未声明 atb-lintest 时 lint 配置不进配置变更
ok 8 - SC-08 多栈并存时两种默认规则都适用
ok 9 - SC-09 未识别技术栈时如实提示并只列手动添加
ok 10 - SC-10 清单解析失败时规则不生效并保留手动结果
ok 11 - SC-11 补充声明校验与未入库路径标注
ok 12 - SC-12 补充跨版本沿用、改判与移出
ok 13 - SC-13 旧白名单路径不再默认归类
````

- 2026-12-16T19:02:19.160Z · /Users/adichou/Documents/src/agent-team-board · 67ad07bdf18d6d74f15fda70cb660ef1bc4022b3 · `node --test --test-name-pattern ^(?:SC-14 添加文件面板勾选候选并添加到指定分组|SC-15 分组旁加号预选该组分类|SC-18 面板空态与手填路径的未入库标注|SC-16 补充标记悬停说明与行上移出|SC-17 未识别技术栈时页签顶部提示)$ scripts/tests/ui/build/release-diff-add-files-req-20261216-018.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-14 添加文件面板勾选候选并添加到指定分组
ok 2 - SC-15 分组旁加号预选该组分类
ok 3 - SC-16 补充标记悬停说明与行上移出
ok 4 - SC-17 未识别技术栈时页签顶部提示
ok 5 - SC-18 面板空态与手填路径的未入库标注
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/REQ-20261216-018/1797447646290-d490957b`。
