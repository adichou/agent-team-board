# 测试报告 — REQ-20261225-005 「对外接口文件」默认行读取 package.json 入口清单

- 时间：2026-12-25T06:44:59.089Z
- 执行者：worker-k7f2a
- 测试框架：node:test + Playwright（litenvi-node v2）

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261225-005
- 上报时工作区 HEAD：b2b1aecdeee05397b1d8269784f9620bfdb56930

复工完成：实现沿用停放工作区成果（project-dirs-store 读 package.json 入口清单 + release-inspect 清单对比按清单归组 + 面板默认行/说明句 + i18n），未改已确认用例。认领同步 dev 两处冲突按系统指引解决：store 注释块取本单 api 默认行说明+dev 七分类措辞；004 面板用例注释取 dev 七行输入+本单 SC-10 新文案；解方暂存后以 git merge --continue 完成系统同步合并（9921ff53b）。验证：npm run lint 0 错 0 警；本单 4 份用例 18 条与影响表点名 5 份回归 16 条全过；两份新增文件各单跑 5 遍全过、setting 同族 4 文件并行 20 条与 build 同族 3 文件并行 13 条全过。详见 design.md 复工实施记录。

## 明细

（过程证据口径：litenvi v2 下以 lint 退出码与本单关联用例退出码为证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

### 已验证（工作区同步 dev 后实测，2026-12-25）

- 静态检查：`npm run lint`（eslint . --max-warnings 0）退出码 0，0 错误 0 警告。
- 本单关联用例（9 份文件 34 条，全部通过）：
  - `scripts/tests/ui/setting/project-dirs-api-defaults-req-20261225-005.test.mjs` 7 条（SC-01 ～ SC-07）；
  - `scripts/tests/ui/build/release-diff-api-manifest-req-20261225-005.test.mjs` 2 条（SC-08 取分析修订后期望、SC-09）；
  - `scripts/tests/ui/setting/project-dirs-panel-req-20261221-004.test.mjs` 6 条（含 SC-10）；
  - `scripts/tests/ui/build/project-dirs-release-diff-req-20261221-004.test.mjs` 3 条（含 SC-11）；
  - 影响表点名「不修订」回归：017 提示词 2 条、declares 提示词 2 条、015 发布检查说明 3 条、
    021 已发布锚点 8 条、024 配置范围与排除 3 条，共 16 条。
- 新增界面用例稳定性复核（v2 要求）：两份新增文件各单跑 5 遍全部通过；与相邻同族文件并行各跑一次
  全部通过（setting 同族 4 文件并行 20 条、build 同族 3 文件并行 13 条）。单跑与并行均无失败。

### 未验证 / 阻塞项

- 无阻塞。全量回归不属本单验证范围（litenvi v2 只跑 lint 与本单关联用例），由收口合回前的系统
  自动复测与发布流程覆盖。
- 上报核对的两条提示按原样转述：① 用例登记未校验（撤单重排后无法机器区分被退回轮次改动，请人工
  核对开发新增用例是否都已登记——本单 11 条用例已在 test-cases.md 逐条登记 code-ref-js 引用块）；
  ② 已确认用例检查通过（1 个差异文件为认领基线已留存的 SC-08 分析修订，不算本单修改）。

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-25T08:07:02.805Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261225-005 · b2b1aecdeee05397b1d8269784f9620bfdb56930 · `npm run lint` · 通过（退出码 0）
- 2026-12-25T08:09:05.349Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261225-005 · b2b1aecdeee05397b1d8269784f9620bfdb56930 · `node --test --test-name-pattern ^(?:SC-01 四字段全形态识别入口清单|SC-02 通配按实际文件展开且空展开不产条目|SC-03 扩展名白名单存在性与目录条目过滤|SC-04 默认行只读展示且旧说明句下线|SC-05 无入口三态说明句与手动添加照常可用|SC-06 默认与手动重复面板只显示一次且保存不拒|SC-07 英文界面说明句中英文同步)$ scripts/tests/ui/setting/project-dirs-api-defaults-req-20261225-005.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 四字段全形态识别入口清单
ok 2 - SC-02 通配按实际文件展开且空展开不产条目
ok 3 - SC-03 扩展名白名单存在性与目录条目过滤
ok 4 - SC-04 默认行只读展示且旧说明句下线
ok 5 - SC-05 无入口三态说明句与手动添加照常可用
ok 6 - SC-06 默认与手动重复面板只显示一次且保存不拒
ok 7 - SC-07 英文界面说明句中英文同步
````

- 2026-12-25T08:09:09.185Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261225-005 · b2b1aecdeee05397b1d8269784f9620bfdb56930 · `node --test --test-name-pattern ^(?:SC-02 条目显示形态与默认手动两行)$ scripts/tests/ui/setting/project-dirs-panel-req-20261221-004.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-02 条目显示形态与默认手动两行
````

- 2026-12-25T08:09:10.437Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261225-005 · b2b1aecdeee05397b1d8269784f9620bfdb56930 · `node --test --test-name-pattern ^(?:SC-08 清单对比按入口清单归组且手动条目照旧优先|SC-09 已发布版本按版本标签侧当时清单归组)$ scripts/tests/ui/build/release-diff-api-manifest-req-20261225-005.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-08 清单对比按入口清单归组且手动条目照旧优先
ok 2 - SC-09 已发布版本按版本标签侧当时清单归组
````

- 2026-12-25T08:09:12.282Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261225-005 · b2b1aecdeee05397b1d8269784f9620bfdb56930 · `node --test --test-name-pattern ^(?:SC-09 页签四组按条目归组且测试代码不列入候选)$ scripts/tests/ui/build/project-dirs-release-diff-req-20261221-004.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-09 页签四组按条目归组且测试代码不列入候选
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-25T08:09:14.467Z · /Users/adichou/Documents/src/agent-team-board · 5e871b40d15a5c0406081d9bb500f887b8896648 · `node --test --test-name-pattern ^(?:SC-01 四字段全形态识别入口清单|SC-02 通配按实际文件展开且空展开不产条目|SC-03 扩展名白名单存在性与目录条目过滤|SC-04 默认行只读展示且旧说明句下线|SC-05 无入口三态说明句与手动添加照常可用|SC-06 默认与手动重复面板只显示一次且保存不拒|SC-07 英文界面说明句中英文同步)$ scripts/tests/ui/setting/project-dirs-api-defaults-req-20261225-005.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 四字段全形态识别入口清单
ok 2 - SC-02 通配按实际文件展开且空展开不产条目
ok 3 - SC-03 扩展名白名单存在性与目录条目过滤
ok 4 - SC-04 默认行只读展示且旧说明句下线
ok 5 - SC-05 无入口三态说明句与手动添加照常可用
ok 6 - SC-06 默认与手动重复面板只显示一次且保存不拒
ok 7 - SC-07 英文界面说明句中英文同步
````

- 2026-12-25T08:09:19.487Z · /Users/adichou/Documents/src/agent-team-board · 5e871b40d15a5c0406081d9bb500f887b8896648 · `node --test --test-name-pattern ^(?:SC-02 条目显示形态与默认手动两行)$ scripts/tests/ui/setting/project-dirs-panel-req-20261221-004.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-02 条目显示形态与默认手动两行
````

- 2026-12-25T08:09:21.128Z · /Users/adichou/Documents/src/agent-team-board · 5e871b40d15a5c0406081d9bb500f887b8896648 · `node --test --test-name-pattern ^(?:SC-08 清单对比按入口清单归组且手动条目照旧优先|SC-09 已发布版本按版本标签侧当时清单归组)$ scripts/tests/ui/build/release-diff-api-manifest-req-20261225-005.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-08 清单对比按入口清单归组且手动条目照旧优先
ok 2 - SC-09 已发布版本按版本标签侧当时清单归组
````

- 2026-12-25T08:09:23.298Z · /Users/adichou/Documents/src/agent-team-board · 5e871b40d15a5c0406081d9bb500f887b8896648 · `node --test --test-name-pattern ^(?:SC-09 页签四组按条目归组且测试代码不列入候选)$ scripts/tests/ui/build/project-dirs-release-diff-req-20261221-004.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-09 页签四组按条目归组且测试代码不列入候选
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/REQ-20261225-005/1798186022597-e6fa3e0e`。
