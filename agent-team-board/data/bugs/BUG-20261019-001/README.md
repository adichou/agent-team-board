# BUG-20261019-001 插件安装缓存混入源仓库开发看板 data 与 runtime 数据

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-10-19T00:46:48.167Z

## 现象

## 现象
Codex 已安装的 agent-team-board 0.3.15 插件缓存中，存在开发本产品时使用的看板用户数据和运行数据：
`/Users/adichou/.codex/plugins/cache/personal/agent-team-board/0.3.15/agent-team-board/data/`
`/Users/adichou/.codex/plugins/cache/personal/agent-team-board/0.3.15/agent-team-board/runtime/`
这些历史数据属于源仓库项目，不应作为插件交付内容进入安装缓存。

## 检查证据
2026-10-19 对比缓存与源仓库 `/Users/adichou/Documents/src/agent-team-board`：
- 缓存 data/ 共 1,935 个文件，约 16.8 MB；其中 1,931 个与源仓库同路径文件逐字节一致，其余 4 个内容不同，无缓存独有文件。
- 缓存 runtime/ 共 12,431 个文件，约 124 MB；其中 12,422 个与源仓库同路径文件逐字节一致，8 个内容不同，1 个为缓存独有文件。
- 缓存 Git 索引中 data/ 有 1,918 个受跟踪文件，runtime/ 无受跟踪文件；.gitignore 已包含 agent-team-board/runtime/。
- runtime/ 中包含状态、设置、执行账本等真实历史记录，不只是初始化产生的空目录。
上述证据表明缓存带入了开发看板数据副本；具体由安装、打包、目录复制或其他环节带入，尚未定位，不能仅凭此确定根因。

## 复现步骤
1. 在本机检查上述 0.3.15 插件缓存目录。
2. 枚举 agent-team-board/data/ 与 agent-team-board/runtime/ 文件。
3. 与源仓库同路径文件进行内容比对，并检查 Git 跟踪与忽略规则。
4. 可看到大量与开发源仓库一致的历史条目及运行数据。重新安装是否稳定复现、具体安装来源与复制机制待修复阶段核实。

## 期望行为
插件分发和安装应排除开发本产品使用的 agent-team-board/data/ 与 agent-team-board/runtime/，插件缓存只包含插件运行所需内容；被管理项目的看板数据应落在该项目根目录的 agent-team-board/ 下。

## 影响
插件缓存无谓增加约 141 MB 和 14,366 个文件，混入开发项目历史数据，容易混淆插件资源与项目数据的边界，并可能让开发过程记录随插件分发。

## 验收标准
- 明确两类目录进入缓存的实际路径和原因，区分 Git 跟踪带入与非 Git 文件复制带入。
- 修复后，在包含开发看板数据的源目录场景下进行干净安装，插件缓存不携带这份开发 data/ 与 runtime/。
- 正常使用插件管理其他项目时，数据仍写入目标项目，已有项目数据不受影响。
- 排除规则与实际分发方式匹配，不能仅依赖 .gitignore 处理安装内容。
- 现有缓存清理若纳入修复，先确认没有独有的有效数据，避免误删项目数据。


## 复现步骤

1.

## 期望行为
