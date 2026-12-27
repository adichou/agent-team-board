# 测试报告 — REQ-20261221-004 设置新增「项目目录」分区统一管理分类路径，发布清单对比与代码检视从该处读取

- 时间：2026-12-25T04:14:15.091Z
- 执行者：worker-7k3f
- 测试框架：node:test + @playwright/test（lite 装配）+ eslint

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261221-004
- 上报时工作区 HEAD：04785062b8ea518af3b1245d343c737c4f84ea0b

合回冲突解决轮：与 dev（至 f54e462c8，REQ-20261219-004 发布模块特性开关）的同步冲突按人工决定对冲突文件按删除解决（git rm；该文件 5 例对应分区已随 SPEC-05 下线，dev 改动只是辅助函数预置开关），git merge --continue 结论同步合并（88803fb51，非收口提交）；dev 对其余 12 个测试文件与 lite-build-util.mjs 的改动逐字保留。复核 app.js / i18n.js 自动合并为两单语义并集、无逻辑问题。叠加修正：① lite-board.mjs 新增 i_setDefaultStorageSeed 文件级缺省种子接口，本单页签测试文件模块顶层声明显式开启发布模块，解决 019-004 开关默认导致 SC-09/SC-11 打不开页签（沿 019-004 在 i_openBuild 的同款缺省口径，各用例标题与正文一字未动，用例保护核对通过）；② 本单分区去掉 task-settings 类（style.css 同组规则承载样式），恢复 settings.test.mjs SC-SETTING-03 的 .task-settings 全局唯一定位语义（实现侧修正）。已知失败如实留痕：003 面板 SC-01、settings-homepage-offline HP-OFFLINE-01、settings-layout SC-SETTINGS-LAYOUT-01 的七类入口断言与 019-004 新增第八分区冲突，dev 现网即红、非本单引入；本轮代为修订被用例保护拦下，已按系统指引逐字恢复认领版本，待 019-004 归属侧或分析阶段修订。npm run lint 退出码 0；本单 6 用例文件 19 例全绿；合并受影响 settings.test.mjs 全绿，003 面板其余用例、BUG-20261224-004、REQ-20261221-011、dev 带入 build-flag 两文件与 019-004 修订文件、i18n 守卫复跑通过

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

### 已验证（2026-12-25 第二轮：合回冲突解决后复验，worker-7k3f，v2 口径：lint + 本单关联用例）

上一轮上报后 `loop mergeback` 同步 dev（至 f54e462c8）时冲突：本单工作区分支已删除的
`release-diff-declare-settings-req-20261220-009.test.mjs` 被 dev 侧 REQ-20261219-004 修改（其改动只是在
该文件辅助函数预置发布模块开关，供已下线的「清单对比补充文件」分区使用；本单 SPEC-05 移除该分区后
该文件 5 例均无对应界面）。人工决定按删除解决：`git rm` 该文件后以 `git merge --continue` 结论同步
合并（合并提交 88803fb51，属工作区同步、非收口提交）。dev 对其余 12 个测试文件与 `lite-build-util.mjs`
的同类改动逐字保留（与 dev 版本逐一比对一致）。全部命令在条目工作区执行，退出码为真实退出码。

- 静态检查：`npm run lint`（eslint . --max-warnings 0）退出码 0（冲突解决与叠加修正后复跑仍为 0）。
- 本单 6 个用例文件（SC-01～SC-17 及两个既有守卫用例）：19 例全部通过、0 失败。
- 合并受影响的 settings.test.mjs：全绿（SC-SETTING-03 的 `.task-settings` 全局唯一定位随实现侧类名修正恢复恰一语义）。
- 合并保留 / 受影响用例随批复跑通过：003 面板骨架其余用例（SC-02～SC-08）、BUG-20261224-004 受保护路径迁位、REQ-20261221-011 清单对比受保护标记、dev 带入的 build-flag 两文件、019-004 修订的 site / board / build / tasks / project 用例文件、用例影响表点名的修订既有用例（024 / 014 / 017 两文件 / 015-004 / 021 / 005 / 018-017 / 001-018 / 012-001）、i18n 双语守卫 `i18n-wiring` 与 `site-i18n`。
- 稳定性复核（v2 口径）：本单 release-diff 页签文件单跑 + 并行两种跑法均 3/3 通过（其余 5 个用例文件上一轮已做 3 轮稳定性复核，本轮未改其用例正文）。

#### 本轮冲突带来的叠加修正

1. SC-09 / SC-11 打不开页签的装配缺省：019-004 合入后标准模式默认不渲染「发布」页签。走用例之外的装配层缺省——lite-board.mjs 新增 `i_setDefaultStorageSeed`（文件级 localStorage 缺省种子；用例显式传入 storageSeed 时以其为准；node:test 每文件独立进程，只影响声明它的文件），本测试文件模块顶层声明显式开启发布模块（沿 019-004 在 lite-build-util i_openBuild 的同款缺省口径）；各用例标题与正文一字未动，上报用例保护核对通过（539 个测试文件用例与认领基线一致，22 个差异文件与 dev 最新版逐字一致属同步带入）。
2. settings.test.mjs SC-SETTING-03 的 strict mode 撞车：本单分区此前同时带 `task-settings` 类。实现侧修正——分区去掉 `task-settings`（`ts-block` 间距经 style.css `.project-dirs-settings .ts-block` 同组规则承载），不改任何用例。

### 已知失败（非本单引入，如实留痕）

- 003 面板 SC-01、settings-homepage-offline HP-OFFLINE-01、settings-layout SC-SETTINGS-LAYOUT-01 三例失败：其「设置左栏恰七类入口」断言与 019-004 新增的「模块开关」第八分区冲突——019-004 合入时漏更，这三例在 dev 现网（f54e462c8 起）即为红，与本单改动无关。本轮曾按「新增分区由该单修订既有计数用例」惯例代为修订为八类，被上报用例保护检查拦下（已确认用例开发阶段不得修改，须走分析阶段），已按系统指引把三个用例逐字恢复认领时版本；待 019-004 归属侧或分析阶段修订。本单 6 个用例文件与合并受影响用例不受其影响。

### 未验证 / 不在本单范围

- 「所有代码」「构建代码」「界面代码」三个分类暂无消费方：本单只验证面板配置与展示（SC-01 / SC-05 / SC-06），未定义读取行为。
- 检视报告生成不改写 catalog（UC-01 负向口径）：按 test-cases.md 处置不做红灯；以 SC-13 的 catalog 独立观测与既有检视用例回归承担。
- 全量 `npm test`：v2 模式不要求本轮自跑；合回后由 `loop mergeback` 发起的全量测试统一验证，其结果以看板为准（上面「已知失败」三例预计同样在全量中出现，属 dev 现网既有债，非本单引入）。

### 阻塞项

无。

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-25T04:25:54.910Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261221-004 · 04785062b8ea518af3b1245d343c737c4f84ea0b · `npm run lint` · 通过（退出码 0）
- 2026-12-25T04:27:54.926Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261221-004 · 04785062b8ea518af3b1245d343c737c4f84ea0b · `node --test --test-name-pattern ^(?:SC-01 项目目录导航与八行分类表|SC-02 条目显示形态与默认手动两行|SC-03 保存才生效与取消回滚|SC-04 添加弹窗模式与路径校验|SC-05 eslint 配置优先与只读行|SC-06 跨分类重复被拒与范围重叠允许)$ scripts/tests/ui/setting/project-dirs-panel-req-20261221-004.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 项目目录导航与八行分类表
ok 2 - SC-02 条目显示形态与默认手动两行
ok 3 - SC-03 保存才生效与取消回滚
ok 4 - SC-04 添加弹窗模式与路径校验
ok 5 - SC-05 eslint 配置优先与只读行
ok 6 - SC-06 跨分类重复被拒与范围重叠允许
````

- 2026-12-25T04:27:58.698Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261221-004 · 04785062b8ea518af3b1245d343c737c4f84ea0b · `node --test --test-name-pattern ^(?:SC-07 旧数据首读迁移一次且旧文件保留|SC-08 任务流程面板移除分区与测试目录输入框)$ scripts/tests/ui/setting/project-dirs-migration-req-20261221-004.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-07 旧数据首读迁移一次且旧文件保留
ok 2 - SC-08 任务流程面板移除分区与测试目录输入框
````

- 2026-12-25T04:28:00.234Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261221-004 · 04785062b8ea518af3b1245d343c737c4f84ea0b · `node --test --test-name-pattern ^(?:SC-14 旧任务设置测试目录不再是来源|SC-12 检视五检查项按条目映射且未命中走现有规则|SC-13 设置保存后检视按新条目分类)$ scripts/tests/ui/requirements/project-dirs-review-req-20261221-004.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-12 检视五检查项按条目映射且未命中走现有规则
ok 2 - SC-13 设置保存后检视按新条目分类
ok 3 - SC-14 旧任务设置测试目录不再是来源
````

- 2026-12-25T04:28:02.391Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261221-004 · 04785062b8ea518af3b1245d343c737c4f84ea0b · `node --test --test-name-pattern ^(?:SC-09 页签四组按条目归组且测试代码不列入候选|SC-10 文件条目优先与目录最长匹配|SC-11 设置保存同步页签且页签移出回写存储)$ scripts/tests/ui/build/project-dirs-release-diff-req-20261221-004.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-09 页签四组按条目归组且测试代码不列入候选
ok 2 - SC-10 文件条目优先与目录最长匹配
ok 3 - SC-11 设置保存同步页签且页签移出回写存储
````

- 2026-12-25T04:28:04.853Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261221-004 · 04785062b8ea518af3b1245d343c737c4f84ea0b · `node --test --test-name-pattern ^(?:SC-01 提示词清单带手动条目归类且与页签一致|SC-02 已发布版本提示词同样带手动条目归类)$ scripts/tests/ui/build/release-diff-prompt-declares-bug-20261221-001.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 提示词清单带手动条目归类且与页签一致
ok 2 - SC-02 已发布版本提示词同样带手动条目归类
````

- 2026-12-25T04:28:06.077Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261221-004 · 04785062b8ea518af3b1245d343c737c4f84ea0b · `node --test --test-name-pattern ^(?:SC-03 无变更时说明如实表述)$ scripts/tests/ui/build/release-check-diff-coverage-bug-20261220-015.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-03 无变更时说明如实表述
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-25T04:28:08.029Z · /Users/adichou/Documents/src/agent-team-board · 4a31c4a9bc6c83fcf3ae1ab87767a2cd4cb1cc8a · `node --test --test-name-pattern ^(?:SC-01 项目目录导航与八行分类表|SC-02 条目显示形态与默认手动两行|SC-03 保存才生效与取消回滚|SC-04 添加弹窗模式与路径校验|SC-05 eslint 配置优先与只读行|SC-06 跨分类重复被拒与范围重叠允许)$ scripts/tests/ui/setting/project-dirs-panel-req-20261221-004.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 项目目录导航与八行分类表
ok 2 - SC-02 条目显示形态与默认手动两行
ok 3 - SC-03 保存才生效与取消回滚
ok 4 - SC-04 添加弹窗模式与路径校验
ok 5 - SC-05 eslint 配置优先与只读行
ok 6 - SC-06 跨分类重复被拒与范围重叠允许
````

- 2026-12-25T04:28:12.075Z · /Users/adichou/Documents/src/agent-team-board · 4a31c4a9bc6c83fcf3ae1ab87767a2cd4cb1cc8a · `node --test --test-name-pattern ^(?:SC-07 旧数据首读迁移一次且旧文件保留|SC-08 任务流程面板移除分区与测试目录输入框)$ scripts/tests/ui/setting/project-dirs-migration-req-20261221-004.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-07 旧数据首读迁移一次且旧文件保留
ok 2 - SC-08 任务流程面板移除分区与测试目录输入框
````

- 2026-12-25T04:28:13.999Z · /Users/adichou/Documents/src/agent-team-board · 4a31c4a9bc6c83fcf3ae1ab87767a2cd4cb1cc8a · `node --test --test-name-pattern ^(?:SC-14 旧任务设置测试目录不再是来源|SC-12 检视五检查项按条目映射且未命中走现有规则|SC-13 设置保存后检视按新条目分类)$ scripts/tests/ui/requirements/project-dirs-review-req-20261221-004.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-12 检视五检查项按条目映射且未命中走现有规则
ok 2 - SC-13 设置保存后检视按新条目分类
ok 3 - SC-14 旧任务设置测试目录不再是来源
````

- 2026-12-25T04:28:16.586Z · /Users/adichou/Documents/src/agent-team-board · 4a31c4a9bc6c83fcf3ae1ab87767a2cd4cb1cc8a · `node --test --test-name-pattern ^(?:SC-09 页签四组按条目归组且测试代码不列入候选|SC-10 文件条目优先与目录最长匹配|SC-11 设置保存同步页签且页签移出回写存储)$ scripts/tests/ui/build/project-dirs-release-diff-req-20261221-004.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-09 页签四组按条目归组且测试代码不列入候选
ok 2 - SC-10 文件条目优先与目录最长匹配
ok 3 - SC-11 设置保存同步页签且页签移出回写存储
````

- 2026-12-25T04:28:19.407Z · /Users/adichou/Documents/src/agent-team-board · 4a31c4a9bc6c83fcf3ae1ab87767a2cd4cb1cc8a · `node --test --test-name-pattern ^(?:SC-01 提示词清单带手动条目归类且与页签一致|SC-02 已发布版本提示词同样带手动条目归类)$ scripts/tests/ui/build/release-diff-prompt-declares-bug-20261221-001.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 提示词清单带手动条目归类且与页签一致
ok 2 - SC-02 已发布版本提示词同样带手动条目归类
````

- 2026-12-25T04:28:21.039Z · /Users/adichou/Documents/src/agent-team-board · 4a31c4a9bc6c83fcf3ae1ab87767a2cd4cb1cc8a · `node --test --test-name-pattern ^(?:SC-03 无变更时说明如实表述)$ scripts/tests/ui/build/release-check-diff-coverage-bug-20261220-015.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-03 无变更时说明如实表述
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/REQ-20261221-004/1798172754755-778a52ef`。
