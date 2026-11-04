# 设计 — BUG-20261102-008 切项目后续跑提示词卡复用旧项目获取态

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

- 引入来源：BUG-20260920-003（编号经 `atb list` 核验真实存在；提交 3c35f48 引入
  `state.confirms.resume` 续跑提示词卡状态——按 itemId 缓存、注明「保留至页面重载」，
  未提供按项目隔离的清理口径；彼时 `switchProject` 的按项目隔离重置清单尚未纳入该
  状态，后续 REQ-20261007-001（df891bd）下沉 action 层时原样保留，遗漏延续至今）

## 根因分析

`state.confirms` 是跨项目共享的单一容器：`resume`（itemId → { status, prompt, error }）
只按 itemId 作键、不区分项目；`resumeBusy` 是容器级忙标志（点击复制/重新复制/重新获取
时置 true，按钮禁用与防重入都依赖它）。`switchProject`
（scripts/web/actions/project.mjs）按项目隔离重置清单（acceptance/impl/plan/…/tasks/
reqFilter）遗漏 `confirms.resume` 与 `resumeBusy`，于是：

1. 项目 A 点击「复制续跑提示词」后 `resume.set(itemId, { status: 'fetching' })` 且
   `resumeBusy = true`，请求在途；
2. 切到项目 B（两项目存在同单号条目）打开确认面板，`confirmResumeModel` 仍按同一
   itemId 从共享 Map 读到 A 的 fetching 态——B 显示「正在获取」；`resumeBusy` 仍为
   true 使复制/重新获取按钮禁用（无复制入口）；
3. A 的在途回包虽被 `fetchAndCopyResumePrompt` 的 `mine()`（容器身份 + project 双凭据）
   拦截不写新项目状态，但脏值已在切换时带入 B；且 B 想自己获取也被残留的 `resumeBusy`
   防重入挡住——旧响应释放前 B 无法生成有效提示卡。

## 方案

**开源选型（REQ-20260909-015）**：本修复为既有前端状态隔离逻辑的单点缺陷修正，无引入
开源库必要（问题绑定本仓库 confirm 状态容器协议，无合适开源库；引入成本高于自研的一行
重置语句）。

修复：`switchProject` 隔离重置块新增（对齐 BUG-20261026-002 tasks「换新容器对象」口径）：

```js
state.confirms = { ...state.confirms, resume: new Map(), resumeBusy: false };
```

换新容器对象：新项目拿到空 `resume` Map 与非忙标志；旧项目在途复制回包凭
「容器身份 + project」双凭据失效——其状态写入与 finally 里的忙标志释放均落在被遗弃的
旧容器上，不再波及新项目（覆盖「新项目已在途复制时旧回包迟到释放不得提前解锁」的竞态）。
其余 confirms 字段（data / sig / error / busyId / detail）沿用既有切换行为，不随本单
扩大重置范围。

## 风险与边界

- 影响面收敛在 `switchProject` 一个函数内的一条重置语句；早退路径（空目标 / 同名）在
  重置块之前返回，不动 resume 状态。
- `resumeBusy` 由「未定义假值」显式化为 false，与既有动态布尔读法
  （`!!state.confirms.resumeBusy`）及 `resumeBusy` 残留为 true 的旧会话兼容。
- BUG-20260920-003 契约不回退：重开已确认面板仍走显式复制入口、不自动覆盖剪贴板；
  面板内卡渲染只按当前容器读状态，换容器后自动回落「显式复制」档（B 项目条目确认态
  可见、按钮可用）。
