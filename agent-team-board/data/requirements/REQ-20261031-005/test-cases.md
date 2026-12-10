# 测试用例 — REQ-20261031-005 blackbox扩展：六模块真缺口补齐与site布局场景组

> TDD 流程：先在这里列出用例并跑红，再实现代码跑绿。
> 本单为测试场景补齐与退役收编（与 REQ-20261031-002/004 同口径）：「跑红」= 守卫套件
> `blackbox-retire-req-20261031-005.test.mjs` 在补场景 / 回填注释 / 退役文件前红
> （SC 缺失、注释缺回填、退役未执行）；「跑绿」= 补齐并退役后守卫与 `npm test` 全量绿。

## 新增 SC 用例

| # | 用例 | 落点 | 来源（退役文件） | 优先级 | 结果 |
| -- | ---- | ---- | ---- | ------ | ---- |
| 1 | SC-REQ-DETAIL-14 认领者会话名展示（详情全名、列表短名截断、无认领 em dash） | blackbox/requirements/requirements-detail.test.mjs | actor-name.test.mjs | P1 | 已通过 |
| 2 | SC-SETTING-13 一键迁移成功与冲突如实反馈 | blackbox/setting/settings.test.mjs | bug-20260924-001.test.mjs | P1 | 已通过 |
| 3 | SC-SETTING-14 界面语言切换（手动切换记忆、优先于系统语言、往返一致、用户数据不误翻） | blackbox/setting/settings.test.mjs | i18n-lang.test.mjs | P1 | 已通过 |
| 4 | SC-BUILD-BETA-01 内测页签布局（What's New 区不渲染、版本信息只读与下一步指引保留、推送入口保留） | blackbox/build/build-beta.test.mjs（新建） | bug-20260930-008.test.mjs | P1 | 已通过 |
| 5 | SC-TASK-10 会话入口状态机与深链（检测中→就绪、未检测到禁用、检测失败可重试、深链 href 与项目路径 title） | blackbox/tasks/tasks.test.mjs | session-entry-20260910-005.test.mjs、workspace-entry-20260910-002.test.mjs | P1 | 已通过 |
| 6 | SC-TASK-11 会话入口点击取材复制（分析/开发取材口径、失败不静默、先复制后跳转） | blackbox/tasks/tasks.test.mjs | session-entry-copy-20260911-008.test.mjs、workspace-entry-20260910-002.test.mjs | P1 | 已通过 |
| 7 | SC-TASK-12 任务二级页签分组与独立记忆（四页签结构、切换零请求、启动态无页签、提示词分区无会话入口） | blackbox/tasks/tasks.test.mjs | tasks-tabs-20260909-008.test.mjs、workspace-entry-20260910-002.test.mjs、session-entry-20260910-005.test.mjs | P1 | 已通过 |
| 8 | SC-SITE-01 窄窗口顶栏降级（省略号规则生效、按钮组不遮挡、≤640 换行与路径隐藏、连接指示保留） | blackbox/site/site-layout.test.mjs（新建目录） | topbar-overflow.test.mjs（静态契约保留顶层） | P1 | 已通过 |
| 9 | SC-SITE-02 窄屏单列列表与详情覆盖抽屉（setViewportSize 驱动宽→窄→宽，遮罩关闭，桌面 1:2 双栏） | blackbox/site/site-layout.test.mjs | portrait-board.test.mjs（静态契约保留顶层） | P1 | 已通过 |

## 缺口归并映射表（顶层文件 → 新增/扩展 SC，8 项退役 + 2 项静态契约保留）

| 顶层文件 | 单号 | 判定 | 承接 SC | 页面等价近似说明 |
| ---- | ---- | ---- | ---- | ---- |
| actor-name.test.mjs | REQ-20260901-005 | 真缺口（模块内） | SC-REQ-DETAIL-14 | N1–N5 为认领名生成与锁同源（agent/CLI 侧行为，无页面入口）；页面缺口=认领者展示口径（列表 shortOwner 截断、详情全名），N6 文档静态契约属 SKILL/dev 文档守卫，非页面断言，随退役让位 |
| bug-20260924-001.test.mjs | BUG-20260924-001 | 真缺口（模块内） | SC-SETTING-13 | B1–B5 数据层合并/冲突细节以设置页迁移入口的成功/冲突两态承接（冲突文案、双方保留、续迁成功）；B6 CLI/API 等价、B7 i18n 词典键断言为非页面形态，随退役让位（i18n 中英同步仍由 i18n-coverage 等存量套件守护） |
| i18n-lang.test.mjs | REQ-20260911-005 | 真缺口（模块内） | SC-SETTING-14 | L1/L2/L3 为 i18n 运行时函数级语义；页面缺口=切换按钮真实渲染与翻译应用、存储记忆、刷新优先级、用户数据不误翻；t() 未命中降级经「用户数据原样」页面断言近似 |
| bug-20260930-008.test.mjs | BUG-20260930-008 | 真缺口（模块内） | SC-BUILD-BETA-01 | G1/G2/G3 页面断言承接（容器/按钮/文案不渲染、版本信息与下一步指引保留、推送入口保留）；G4 词典键清单、G5 服务端路由正则为非页面形态，随退役让位（服务端行为由 publish/内测流程用例与上线链路守护） |
| session-entry-20260910-005.test.mjs | BUG-20260910-005 | 真缺口（模块内） | SC-TASK-10、SC-TASK-12 | H1/H2/H4/H5/H6/H7 状态机经真实探测通道承接（lite 卷内无宿主 app=未检测到、fs 种子=检测到、故障注入=检测失败重试）；H3/H8/H9 点击与口径并入 SC-TASK-11；H10 不干扰页签并入 SC-TASK-12；H11 旧入口清除经提示词分区断言承接；vm 沙箱源码契约随退役让位 |
| session-entry-copy-20260911-008.test.mjs | REQ-20260911-008 | 真缺口（模块内） | SC-TASK-11 | C1/C3/C4/C6 取材与失败反馈承接（分析取材不请求接口、开发取材恰一次请求、先复制后跳转经剪贴板与 toast 断言）；C5 剪贴板拒绝（无页面驱动手段）、C9 防重复竞态（真实点击时序不可稳定驱动）、C15 词典键清单为非页面形态，随退役让位 |
| workspace-entry-20260910-002.test.mjs | REQ-20260910-002 | 真缺口（模块内） | SC-TASK-10、SC-TASK-11、SC-TASK-12 | W7/W8/W9 状态与深链并入 SC-TASK-10/11；W4/W5/W6 提示词分区与空态并入 SC-TASK-12；W1 lib 纯函数、W2 探测注入矩阵、W3 服务端路由、W10 状态机沙箱、W11 源码契约为非页面形态，随退役让位 |
| tasks-tabs-20260909-008.test.mjs | REQ-20260909-008 | 真缺口（模块内） | SC-TASK-12 | N1–N5/N7–N10 页面结构、切换与归组承接；N6 activateTaskPane 单元矩阵、N11/N12 源码契约为非页面形态，随退役让位 |
| topbar-overflow.test.mjs | BUG-20260830-001 | 真缺口（全局布局） | SC-SITE-01 | 静态契约文件保留顶层作快速回归层；真实渲染缺口（省略号生效、按钮不遮挡、≤640 换行降级）由 SC-SITE-01 以计算样式与包围盒承接 |
| portrait-board.test.mjs | BUG-20260830-001（REQ-20260903-002/REQ-20260907-004 布局重构延续） | 真缺口（全局布局） | SC-SITE-02 | 静态契约文件保留顶层作快速回归层；真实渲染缺口（窄屏单列、覆盖抽屉、遮罩关闭、桌面 1:2 双栏）由 SC-SITE-02 以 setViewportSize 驱动承接 |

> topbar-overflow / portrait-board 两文件不退役：按 README 口径保留在 scripts/tests/ 顶层作静态契约快速回归层，与 blackbox/site/ 真实渲染场景组形成双层守护。
