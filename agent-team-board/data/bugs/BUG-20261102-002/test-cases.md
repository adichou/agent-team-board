# 测试用例 — BUG-20261102-002 构建页子页签切换未写浏览快照，刷新不回离开前子页签

> 套件：`scripts/tests/bug-20261102-002.test.mjs`（`node scripts/tests/bug-20261102-002.test.mjs`；
> npm test 全量内含）。模式对齐 bug-20261102-001.test.mjs：V 组 vm 片段（真实 setTab
> 插桩装载）+ S 组接线静态守卫 + EV 组覆盖率套件内自证（与 HEAD 基线比对变更范围）。

## V 组 行为用例（vm 片段，真实 actions/build.mjs setTab）

| 编号 | 场景 | 输入 | 预期 | 状态 |
| ---- | ---- | ---- | ---- | ---- |
| V0 | 缺陷场景回归（README 复现） | repo 页（data.isRepo=true、branches 未加载）从「版本计划」setTab('branches') 再 setTab('versions') | 两次切换均即时派发浏览态通知（notifyState 携带切换后页签恰各一次）；首次进分支页顺带拉取分支一次；已拉取不重复拉取；render 逐次触发 | 通过 |
| V1 | 非法页签参数归一 | setTab('bogus')（初始在 branches） | state.tab 归一回 'versions'；归一后的真实浏览态同样即时派发通知（不落脏值） | 通过 |
| V2 | 分支数据已加载 | branches=[{name:'dev'}] 时 setTab('branches') | 不重拉分支；通知照常派发 | 通过 |
| V3 | 数据未就绪 | data=null 时 setTab('branches') | 不抛错、不拉取；通知不依赖数据就绪照常派发 | 通过 |
| V4 | 非 git 仓库项目 | data={isRepo:false} 时 setTab('branches') | 不拉取分支；页签浏览态照常落快照 | 通过 |
| V5 | View 未注入 notifyState | components 不含 notifyState 时 setTab('versions') | 静默跳过不抛错；页签功能不受注入缺席影响（测试环境直调兼容） | 通过 |

## S 组 接线静态守卫

| 编号 | 场景 | 预期 | 状态 |
| ---- | ---- | ---- | ---- |
| S1 | 视图注入与监听链在位 | build.js 向 createBuildActions 注入 `notifyState`（惰性转发 notify）；notify 派发 `atb:build-state`；app.js 存在 `atb:build-state` → saveViewSnapshot 统一监听（链路闭合，防将来误删接线） | 通过 |

## EV 组 覆盖率套件内自证

| 编号 | 场景 | 预期 | 状态 |
| ---- | ---- | ---- | ---- |
| EV1 | 变更函数与当前源码一致 | 插桩输入 = 磁盘 actions/build.mjs 的 setTab 逐字节切片（锚点重切片一致）；SHA-256 一致；提交状态自适应（收口前 HEAD 基线不含修复=红灯凭据；收口后两者一致） | 通过 |
| EV2 | 变更范围分支覆盖 100% | istanbul 插桩探针经 V 组矩阵驱动后：变更函数全部执行、变更范围分支 7/7 全覆盖、覆盖判定 complete、执行副本绑定插桩输入 SHA、执行期间生产源码不变 | 通过 |

## 端到端（真实浏览器，过程验证不入库）

真实点击路径（lite 黑盒基建 openBuild，一次性脚本于本地临时目录执行后删除）：
打开发布页（默认「版本计划」active）→ 真实点击「分支浏览」→ sessionStorage 浏览快照即时含
`build.tab=branches` → 整页刷新落回「分支浏览」（非默认页签）；再切回「版本计划」刷新落回
「版本计划」。通过（1/1）。

## 既有回归

- `scripts/tests/req-main-branch-fallback-20260916-005.test.mjs`（vm 装载整份 build.js 直调
  `window.ATBBuild.setTab('branches')`，sandbox 无 dispatchEvent 时可选链静默）：19/19 通过。
- 黑盒 SC-BUILD-FLOW-12（直写快照恢复链路）随 npm test 全量回归。
