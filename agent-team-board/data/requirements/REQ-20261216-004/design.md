# 设计 — REQ-20261216-004 设置模块支持配置依赖库本地调试模式

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 背景

看板管理的项目依赖一批生态内三方库（npm / SwiftPM）。联调未发布依赖时要人工记命令、逐库手工切本地链接，
调试状态不可见也不可管理。本单在任务设置新增 depDebug 分区与「依赖库调试」设置分区，并提供 Agent 可编程
的 atb deps 命令组（规格与验收见 README）。

## 方案

（技术选型、接口设计、影响面）

**开源选型（REQ-20260909-015）**：本单未引入新的开源库——依赖识别与机制命令（npm / swift package）都是
对既有工具的受控调用，无成熟库可替代（理由：无合适库；Node 侧 child_process 调用经 litenvi-node 的
lite-child_process 门面装配，未复制任何库源码）。未使用开源库，不创建 licenses.md。

**核心模块 `scripts/lib/dep-debug.mjs`（服务与 CLI 共用，识别与开关唯一事实源）**：

- `i_depDebugView(projectRoot, dataDir)`：清单识别视图 `{ stacks, xcodeOnly, deps }`。Node 栈取
  package.json 的 dependencies + devDependencies（声明顺序，file:/link: 排除，同名去重）；SwiftPM 栈
  剔除注释后扫描 `.package(url: ...)`（末段去 .git 小写归一），path 声明排除；仅 .xcodeproj/.xcworkspace
  无清单时 xcodeOnly=true。开发目录 = `<父目录>/<库名>` 存在且其内有对应清单文件；父目录相对路径按
  项目根归一；识别结果现算不落盘。debug 取任务设置 depDebug.deps（缺键=关闭）。
- `i_setDepDebug(projectRoot, dataDir, name, on)`：前置校验（在清单中、已识别开发目录）→ 机制命令
  （Node：npm install --no-save <开发目录> / 无参数 npm install；SwiftPM：swift package edit --path /
  end-edit）→ 命令成功才落盘 depDebug.deps.<库名>（经 i_saveTaskSettings，与设置页同一存储）。失败抛
  i_AtbError（含库名与「失败」），开关保持原状；机制命令经 lite-child_process 门面，测试在命令边界装配替身。

**任务设置 depDebug 分区（`scripts/lib/task-settings.mjs`）**：默认 `{ parentDir: '', deps: {} }`；读取
整体合法（parentDir 字符串、deps 为「库名→布尔」）才采信，从未保存与损坏形态按缺省透出；保存子键局部
提交（deps 按库合并），parentDir 非字符串或开关值非布尔整体拒绝（400 说明指明 depDebug）；分区只在显式
提交或存量已保存时随保存落盘（与 concurrency 同口径，缺省不回写、不升格「未保存」）。

**服务路由（`scripts/server.mjs`）**：`GET /api/dep-debug/list`（视图 + ok）、`POST /api/dep-debug/toggle`
（载荷 { name, on }，成功 200；失败抛 i_AtbError 走统一 400 人话说明）。POST /api/tasks/settings 增加
depDebug 局部提交。

**CLI（`scripts/atb.mjs` + `scripts/lib/cli-registry.mjs`）**：`deps list [--json]`（--json 与 list 接口
同构）、`deps debug <库名> --on|--off`（与设置页同一通道；成功退出 0，失败人话说明非 0 退出）。deps 组已
登记进命令注册表（依赖库调试分组）。

**设置页（`scripts/web/app.js` + `actions/settings.mjs` + `web/i18n.js` + `web/style.css`）**：左栏
「任务流程/定时发布」之后新增「依赖库调试」分区（面板 #settings-deps）：机制说明、父目录配置行
（#depParentDir/#depSave/#depStatus）、依赖清单区（#depList/#depRefresh，逐库行：库名、栈标记、识别
结果、调试开关 aria-label「调试模式：<库名>」未识别禁用）。每次全新设置渲染（state.tasks.loading 置位
期间）复位分区模型并预取清单——打开面板时行内容即刻可用，打开面板与「刷新」仍实时重新识别；刷新保留
已展示内容到新数据到达；开关动作中禁用防重复提交；保存 / 开关失败就近红字（.dep-status-err）显示服务端
原因、已填值保留。文案中英文同步登记 i18n 词典（静态 EN + 动态 EN_DYNAMIC）。

## 实施记录（开发轮验证结果与遗留）

- `npm run lint` 通过；本单关联用例 12 例中 11 例绿灯（SC-01～SC-05、SC-06～SC-09、SC-11），护栏用例族
  （任务设置四分区 28 例、依赖一致性 7 例、i18n 7 例）全绿。
- **三处已确认用例文件的问题（开发不可改用例，交回分析修订）**：
  1. `dep-debug-cli-req-20261216-004.test.mjs` SC-10：`f_world` 第 2/3 个世界在上一卷未交还时调用
     `fs.mkdtempSync`（lite-fs 内存实现未覆盖 mkdtempSync，报「未覆盖根内操作」）——须先把 `fs.t_unmock()`
     挪到建卷之前再 `t_mock`（首世界正是这个顺序所以通过）。
  2. `dep-debug-settings-req-20261216-004.test.mjs` SC-12：npm 替身在本例 `i_openSettings`（卷复位）之前
     注册，注册随卷复位失效，服务端机制命令回退到 lite-cmd-node 内置 npm 报「--no-save 选项未实现」——
     替身须在本例开板之后注册（对照 CLI 侧 f_world 在 t_mock 之后注册替身、SC-07 等全绿）。
  3. `settings-layout-req-20261031-001.test.mjs` SC-SETTINGS-LAYOUT-01：分区计数断言恰好 5，与本规格
     SPEC-01 新增第六分区冲突，需按规格修订 5→6（本文件有先例：BUG-20261212-002 曾按 REQ-20261210-013
     把计数 4→5）。
- 开关动作的页面反馈按响应收敛判定成功 / 失败（薄壳 action 返回原始响应收敛，非 2xx 就近红字）。

## 交回分析后的用例修订（2026-12-16，分析轮）

开发轮交回的三处用例问题已由分析侧修订完成，实现侧代码零改动；修订明细（含反查新增的第四处）见
test-cases.md「用例修订记录」：

1. SC-10：`f_world` 把 `fs.t_unmock()` 挪到建卷之前——lite-fs 内存卷未覆盖 mkdtempSync，多世界
   用例第 2/3 世界须先交还上一卷再建卷（单世界用例该调用为空操作，行为不变）。
2. SC-12：npm 替身改在 `i_openSettings`（开板卷复位）之后注册——用户级命令替身落内存卷
   /mock/bin，卷复位即清，开板前注册会被清掉、机制命令回退内置 npm 报「--no-save 选项未实现」。
3. settings-layout-001：分区计数断言 5→6（SPEC-01 第六分区；先例 BUG-20261212-002 计数 4→5）。
4. 反查补充：settings-homepage-offline-req-20261210-006 的 HP-OFFLINE-01 同一外溢——计数、中英文清单
   deepEqual 与面板遍历均按五分区硬编码，一并修订 5→6（方法名保留，多处既有条目文档按名引用）。

修订后复核：本单 12 例单跑全绿；两份护栏文件合跑 7/7 绿；同族设置用例目录并行 92/92 绿（修订
UI 文件单跑 3 轮稳定）；`npm run lint` 0 错误 0 警告。

## 合回验证受阻的分析处置（2026-12-17，分析轮）

二次开发上报后合回前验证 12 例装配全红（非断言红），合回未执行、条目退回分析。根因是依赖声明与
检出区环境的时序差：dev 在上报窗口期合入 REQ-20261216-009（b50c7b29c），package.json dependencies
段新增 typescript 5.9.3；上一轮开发自测基线早于该合入（当时无此声明），收口同步 dev 后声明生效，
而条目工作区 node_modules 未更新——lite npm 门面的本地链接安装不联网下载，要求声明依赖已在本检出区
准备，统一装配入口 `i_installedAtbEnv` 报「npm 依赖未准备：typescript」。

处置（只动环境装配，实现与用例零改动）：条目工作区补 `npm install`（新增 typescript 一包，清单与
锁文件无变化）后复核——本单 12 例全绿；settings-layout + homepage-offline 护栏 7/7 绿；同族设置用例
96/96 绿；commands 注册表同步 14/14 绿；`npm run lint` 0 错误 0 警告。执行契约已写入 test-cases.md：
跑本单用例前检出区须先 `npm install` 准备 dependencies 段声明依赖；dev 相对本单分支新增提交均为其他
条目文档，与本单源码无冲突。

## 复工轮实现修订（2026-12-17，开发轮）

复工验证复跑中发现本单实现引入一处护栏回归并已修复（只改命令描述措辞，不动任何用例与断言）：
`deps debug` 的命令注册描述原写有机制命令原文「swift package edit」，其中 "package" 里的 "pack"
子串使命令页搜索「pack」命中该命令，BUG-20261201-003 的 SC-PK-01 护栏（搜已删命令应得到空结果
并出现「清除搜索」入口）红灯。已把该描述改为不含 "pack" 子串的措辞（「npm 本地链接装回与恢复、
SwiftPM 联调开关；命令原文见设置页机制说明」），机制命令原文仍由设置页机制说明承载；apidocs 组
的描述同样含 "package.json" 字样，但该组带 agentOnly 标记、看板命令页不下发，不受影响。修复后
SC-PK-01 与本单 12 例、布局 / 离线 / 注册表同步 / i18n 护栏全部复跑绿灯，明细见 test-report.md。

## 风险与边界

- 机制命令只在项目根执行 npm / swift package 两条固定形态命令，不拼接 shell；识别只读清单文件与父目录
  存在性，不写盘。调试态（node_modules 符号链接）与依赖一致性预检（BUG-20261215-004）的豁免口径不改动。
- 父目录未配置 / 不存在、无清单项目、xcode 项目、库不在清单、无开发目录、机制命令失败：清单照常展示或
  空态，开关禁用或动作拒绝，不报错、不产生半截状态（SPEC-09 口径）。

