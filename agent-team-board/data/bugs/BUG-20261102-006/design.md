# 设计 — BUG-20261102-006 上架目标保存中切项目后忙态残留

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

本 Bug 由哪个需求 / Bug 引入？登记时可暂空或写「未定位」，修复阶段必须归因（三选一，禁止编造）：

- 引入来源：REQ-20260929-004（编号经 `atb list` 核验存在，状态 in-progress）
- 说明：`git log -S 'rtSave'` 定位提交 23ef3d1（REQ-20260929-004）首次在上架目标保存实现中
  引入跨项目共用的单一 `rt.busy` 标志与保存完成 `rt.busy = false` 无条件释放形态；该保存
  请求本身按发起时项目归属（`{ state: { project } }`），但忙态未归属项目。REQ-20261007-001
  （提交 df891bd）View–Action 下沉到 `scripts/web/actions/settings.mjs` 时补了 `seq` / `mine()`
  迟到回写隔离，但 `loadReleaseTargetSettings` 重读不复位忙态、`finally` 无条件释放忙态两处
  归属缺口未随迁，同文件官网配置控制器（homepageRepo，BUG-20261026-002 口径）已有正确形态。
- 同型对照：BUG-20261102-004（holdSide 忙态残留）为本仓库同类「忙态孤儿」问题，本轮一并
  排期修复。

## 根因分析

1. **重读不复位忙态**：项目 A 保存中 `rt.busy = true`；切换项目 B 触发设置视图重渲染，
   `loadReleaseTargetSettings` 只递增 `seq`、清 `error`，不复位 `rt.busy`——B 的展示模型
   （`disabled: !rt.loaded || rt.busy`）直接继承 A 的忙态，控件与保存按钮持续禁用。
2. **旧保存 finally 无归属释放**：`saveReleaseTargetSettings` 的 `finally { rt.busy = false; }`
   无条件执行——A 的迟到响应即使经 `mine()` 隔离不回写值与反馈，仍会清掉 busy。若此时 B
   已发起自己的保存（busy 归 B），A 的迟到响应会提前解除 B 的保存中状态。
3. **忙态闸门误伤新项目**：`saveReleaseTargetSettings` 入口 `if (rt.busy) return;` 是全局
   单飞——A 在途时 busy 恒为真，B 独立发起保存会被静默拦截，与「旧保存只影响发起项目」
   期望冲突。

## 方案

对齐同文件官网配置控制器 homepageRepo 的既有口径（REQ-20261026-002 迟到隔离语义），两处
小改动，均在 `scripts/web/actions/settings.mjs`：

1. **重读复位**：`loadReleaseTargetSettings` 递增 seq 后置 `rt.busy = false`——切换项目 /
   重开设置即解除展示忙态，新项目从干净状态加载；切回仍在途的项目时会因后续保存入口的单飞
   语义与 seq 换代保持正确（重读后旧保存回调全部失效，不回写、不误释放）。
2. **忙态按代释放**：`saveReleaseTargetSettings` 的 `finally` 改为
   `if (rt.seq === seq) { rt.busy = false; paintSettingsView(); }`——仅当代号未被重读/新保存
   换代时才释放忙态；A 的迟到响应在 B 保存已接管（seq 已换代）时不再触碰 busy，也不触发
   无谓重绘。B 自己的响应到回时 seq 一致，正常释放 B 的忙态并展示结果。

`mine()` 值/反馈回写隔离与保存请求的项目归属（`{ state: { project } }`）不变；`rt.busy` 在
重读后的语义即「当前展示项目自己的保存中」，入口单飞闸门只拦同项目重复提交，不再误伤
新项目独立保存。

**开源选型（REQ-20260909-015）**：未引入第三方库。无合适库的原因：改动点是既有状态机内
忙态归属与释放时序的两处修正，属一次性逻辑修正，无成熟库可复用，引入库反而增加依赖面。

## 风险与边界

- **迟到旧响应不影响新项目**：值、反馈、忙态释放全部经 seq 归属；SC-SETTING-TARGET-01
  断言两项目保存请求分别归属、A 迟到响应不覆盖 B 选择、不提前解除 B 忙态，B 完成后才
  恢复可用。
- **同项目重开设置期间的重复提交窗口**：设置视图重读即复位 busy（与 homepageRepo 同口径）
  ——保存中切走再切回同项目时保存按钮会恢复可用，可再次提交；seq 换代使旧响应不回写，
  服务端幂等落盘，属既定迟到隔离语义，不另设项目级多飞。
- **无新增 UI 文案**：两处改动不新增界面文案，i18n 中英文无需同步。
- **新增分支**：`finally` 的 `if (rt.seq === seq)` 为唯一新分支（真/假两态均由激活的
  SC-SETTING-TARGET-01 覆盖：B 自己保存释放为真、A 迟到响应为假）；`rt.busy = false` 复位
  为无条件直线语句。
- **范围边界**：覆盖率开关 / 开发测试规范两组模型（saveBranchCoveragePolicy /
  saveDevelopmentTestingPolicy）的 `finally { b.busy = false; }` 为同型潜在缺口，但其重读
  路径与页面表现不在本单现象内（无复现步骤），如发现问题另行登记，不在本单扩散。
- **验证口径**：按批次指示未执行 `npm test` 全量与插桩覆盖率自证；本次运行激活用例
  SC-SETTING-TARGET-01（红→绿）与 setting 域同域回归（settings / homepage-repository /
  settings-layout-retry / i18n-toast 共 25/25），全量以人工后续 `npm test` 为准。
