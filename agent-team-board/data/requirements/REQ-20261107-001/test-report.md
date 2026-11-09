# 测试报告 — REQ-20261107-001 条目详情测试用例页签支持 Markdown、方法源码引用与 JS 单用例运行

- 时间：2026-11-09T16:30:00.000Z
- 执行者：zcode（blackbox 化修复轮）
- 覆盖率：以 `npm run test:coverage` 内置报告为准，仅作参考，不设门槛（原套件内 istanbul 自证口径已随仓库口径退役，依赖已移除）

## 总结

`scripts/tests/cases/` 下两个用例文件由直调/替身形态修复为 blackbox 用例（本分支皮下重构口径）：

- `case-source.test.mjs`（SC-CASES-API-01~12）：原直测 `scripts/lib` 生产模块 + 原生 fs 临时目录 + 手写 req/res 替身，改为经 lite-board 装配的真实看板服务（内存卷 + 进程内 loopback socket）驱动公共 HTTP 合同（GET /api/testing/case-source、POST /api/testing/case-run）；源码文件全部播种在 lite 内存卷，EACCES / spawn 启动失败经 lite-fs `t_inject` 故障注入在边界构造，node --test 经 lite-cmd 用户命令替身按 --test-name-pattern 模式回放真实 TAP 形态，命令形态以回包与替身收到的 argv 双向印证；文件不再 import 生产模块（原 eslint `contract` 角色登记同步移除，归入 `page-test` 角色）。
- `case-tab.test.mjs`（SC-CASES-TAB-01~03）：对齐 blackbox 用例规范——用例改 SC- 编号命名，node 替身回放序列化，原固定 250ms 延迟改 Promise 闸门稳定呈现「运行中」中间态（等待可观察条件，不依赖固定时长），再次运行以新结果替换旧结果的断言随之消除时序竞态。

未覆盖（blackbox 公共入口无法构造或超出用例预算，如实声明，见 test-cases.md）：runCase 的 120s
超时强杀、spawn 同步抛出/非法参数等注入替身专用分支、walkAstNodes/firstLine 合成节点防御分支——
原直调套件经 deps 注入覆盖，blackbox 化后公共入口无法构造对应输入。

## 明细

- 两文件单跑：`node --test scripts/tests/cases/*.test.mjs` 15/15 通过（12 API + 3 页面）。
- `npm run lint` 全量 0 错 0 警（含重写文件与 eslint.config.mjs 角色登记调整）。
- `npm test` 全量 763 用例：709 通过，54 失败全部来自 `scripts/tests/lint/roles-req-20261031-001.test.mjs`
  的 `assert.ok(false)` 必红占位（REQ-20261031-001 在办 TDD 红阶段，非本单范围）；本单两文件及
  其余全部套件通过。生产源码零改动（scripts/lib/case-source.mjs、case-run.mjs、case-routes.mjs
  与页面层未动，仅测试形态修复）。

## 2026-11-09 第二轮：运行全部与失败导航（合入本单）

- 时间：2026-11-09 · 执行者：zcode-runall-nav
- 改动面：`scripts/web/app.js`（头部标题行加工具栏宿主、页签激活清空；`stripCasesDocTitle`
  剥除 test-cases.md 文档自带的首个一级标题，避免与页签名/条目标题重复——TAB-01/03 覆盖）、
  `scripts/web/case-ref.js`（工具栏 / 逐卡串行运行全部 / 失败导航，后端零改动——逐卡复用
  POST /api/testing/case-run）、
  `scripts/web/i18n.js`（3 静态 + 4 动态词条）、`scripts/web/style.css`（标题行 / 宿主 / 工具栏与
  高亮样式）、`scripts/tests/requirements/req-detail-testcase.test.mjs`（新增 TAB-04/05，既有回调
  改具名函数表达式以支持 code-ref 引用）。工具栏位于条目详情头部需求标题右侧（靠右对齐），
  页签切换清空、切回随重渲染恢复（TAB-04 预期 4 覆盖生命周期）。按钮样式对齐站点 .btn 规范：
  「运行」用 .btn.small、「运行全部」用 .btn.accent（次级强调口径）、导航箭头用 .btn.small，
  运行中/禁用态统一走 .btn:disabled，深浅色随主题变量自适应；工具栏容器不带框线背景，
  按钮组直接融入头部标题行。
- TDD：SC-CASES-TAB-04/05 先行跑红（工具栏缺失确认），实现后本套件 5/5 通过（TAB-01～03 无回退）；
  i18n 三套件 18/18 通过（新增文案中英覆盖卡点）；`npm run lint` 全量 0 错 0 警。断言规范
  （人工评审两轮修正）：页签激活后先经 `awaitCasesRendered` 渲染屏障——用
  `waitFor({ state: 'detached' })` 纯等待「加载中…」占位从 DOM 消失（占位消失是渲染完成的
  可观察条件而非被测规格，等待不冒充断言、断言全部留在用例体内）；其后再做内容断言——
  否定断言（元素不存在类）不在占位空 DOM 阶段假通过，断言结果不依赖断言顺序。
  该规范已固化到 atb-test-writing skill「设计铁律 · 渲染落定后再断言」。
- 全量基线：`npm test` 754 用例 699 通过、55 失败——失败全部为 REQ-20261031-001 在办 TDD 红灯
  （54 个 `assert.ok(false)` 占位 + SC-LINT-ROLE-059 待实现红灯），与本单无关；本单相关套件在全量
  运行中全部通过，零回归。
- 用例文档：test-cases.md 按两段式口径重写（统计段 + code-ref 具体用例），5 个引用经真实
  resolveCaseRef 核验全部可解析且 runnable。
- 收口说明：本轮**未触发** `atb report` 系统自动收口——当前工作区混有同分支其他在途改动
  （REQ-20261031-001 重构流等 25 个左右非本单源码路径在认领快照后变脏），按快照差集归因会把
  它们一并卷入本单提交；本单改动清单已单独列出，提交方式待人工定夺（终端按清单提交或待其他
  流收口后再走系统收口）。
