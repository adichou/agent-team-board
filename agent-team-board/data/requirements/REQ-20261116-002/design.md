# 实施设计

要解决的问题：lite-cmd-eslint 已从 litenvi-node 退役，但看板覆盖率页面的「真实规则源码归属」
验证在现行 dev 上是 mock 输出回显，名存实亡。本设计把它迁回官方 ESLint API 与真实执行，同时
保持报告、留痕与页面行为零变化。

## 夹具（SPEC-01）

夹具 `scripts/tests/lib/fixtures/coverage-rule-attribution.fixture.mjs` 是一个可直接执行的测
试文件：原生 import 真实 `eslint.config.mjs` 的公共工厂 `createConfig()`，以官方 `Linter` 对内
存卷受检项目（`/mock/coverage-attribution`）执行真实规则——合法样例断言零诊断，空 catch 样例
断言 `atb/no-silent-catch`（swallowedError、severity 2），从行为上证明引擎与规则真实执行。仓
库根按夹具自身位置上溯（AGENTS.md 判别），复制进临时项目时经 BroadcastChannel 输入通道获取；
规则模块由 Node 原生加载器按真实路径加载，V8 覆盖率不经临时副本或源码转换，直接按真实源码文
件归属。原命令接口的退出码、管道 JSON 与临时配置断言随命令退役，改为直接检查引擎诊断。

## 页面用例装配（SPEC-02）

SC-CASES-TAB-07 恢复真实执行：模块加载时经 lite-fs 门面（未 mock 即原生透传）创建真实临时项
目——夹具副本与 node_modules 逐包软链镜像（按 realpath）；该用例把 `projectRoot` 指到临时项
目、`sourceDirectories` 开放其 scripts/tests 子树（真实盘，可被原生加载器执行），看板、Git 与
报告数据仍由 lite-fs 写入内存卷。覆盖率命令不经 t_onRun 回放：cwd 为临时项目根时不命中现有
钩子（钩子只拦内存项目根），经 lite-cmd-node 在 Worker 内真实执行夹具；真实仓库根经
BroadcastChannel 输入通道提供给夹具。真实归属断言取自 `/api/testing/case-report` 路由响应的
原始 stdout（公开接口观测）：原生覆盖率表含 atb-eslint-plugin 目录行与 no-silent-catch.mjs 行
覆盖数据，litenvi-node 按命令排除项不进表。报告生成、Git 留痕、页面展示断言组全部保留——未
覆盖行清单为真实数据（未被调用的探针函数体两行），顶部汇总按临时项目真实历史计算（基线不含
夹具，整文件计入本单新增，44/46）。

为什么磁盘操作走 lite-fs 而不是 node:fs：项目 lint 规则 atb/no-blacklist-module-imports 禁止
测试直接 import node:fs（环境能力应走 lite 门面）；lite-fs 未 mock 时原生透传，语义等价且合规。
这也是 11-18 分区迁移时旧真实装配被改掉的原因之一（旧代码直接 import node:fs 命中黑名单）——
本设计以门面方式恢复，不再违规。

## 模块退役与文档（SPEC-03/04）

litenvi-node 已删除整个 ESLint 命令模块、专属用例、helper 与六个专属夹具，原生对照的 Git 场
景改用套件内仓库根常量（已提交于 main）。真实 ESLint 仍用于仓库 lint，开发依赖保留。三个项目
现行文档与技能已完成清理；遗留两处看板技能口径（litenvi-refine/references/node.md、
litenvi-dev/SKILL.md 的「ESLint 异步命令」表述）在开发阶段按认领流程改为官方 API 口径。

## 实施结果（本轮 refine 实测）

- 夹具直跑：1/1 通过；带 `--experimental-test-coverage` 与管线排除项直跑：原生表含
  atb-eslint-plugin 目录、no-silent-catch.mjs / no-out-of-level-access.mjs / eslint.config.mjs
  行覆盖数据，不含 litenvi-node 条目。
- req-detail-testcase.test.mjs 全文件：9/9 通过（含真实执行版 SC-CASES-TAB-07）；相邻
  coverage-report-date-req-20261110-001.test.mjs 的 3 个失败为该单执行日期行的预期实现红灯
  （测试先行、功能未实现），与本单无关。
- 改动文件 lint（eslint）零诊断；临时目录无泄漏。

## 本轮分析补齐（2026-11-24，refine-8）

RUN 为 run-20261124-172901-7432。保留领取前已存在的夹具、页面用例和条目改动；本轮只新增独立技能分发测试与更新本条目文档，没有改业务源码或技能正文。

两处技能旧指引仍实际存在。新增测试从 Agent 的 pack 命令运行完整分发逻辑，输出由生产逻辑生成在内存卷，再独立读取包内技能指引两次。两例均成功完成 pack，随后分别在“旧 ESLint 异步命令指引不得残留”的内容断言产生 ERR_ASSERTION；不是装配失败、超时或人为失败。

实际回归页面文件 9/9，官方 Linter 夹具覆盖率运行 1/1；原生覆盖率表包含真实 atb-eslint-plugin/no-silent-catch.mjs 等规则路径，排除了 litenvi-node。退役模块导入得到 ERR_MODULE_NOT_FOUND。新增文件的 ESLint 单独扫描零诊断；全范围 lint 在新增前已通过，交付前再次执行。未重跑外部仓库套件，不声明它们本轮通过。
