# 设计 — REQ-20261210-009 设置模块的上架目标增加 NPM

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 背景

设置页「上架目标」此前只有 App Store / 不涉及两项；对 js 项目补第三项 NPM：`package.json` 已配置
npm 发布（`name` + `publishConfig.registry`，REQ-20261127-003 口径）时默认选中 NPM 并锁定其他选项；
未配置的项目选 NPM 时引导看板代建一条补配置的需求条目。本单不改版本计划页签与发布检查
（消费方只判 `=== 'app-store'`，npm 与不涉及同走五步现状）。

## 方案

自研实现，未引入新的开源依赖（复用项目内既有通道，无需 licenses.md）：

1. **服务端存储**（scripts/lib/build-publish-store.mjs）：`npm` 加入合法上架目标值
   （`f_RELEASE_TARGETS` / 标签映射）。落盘口径与既有值一致：映射按项目名存，`none` 仍清键。
2. **服务端接口**（scripts/lib/build-publish-api.mjs）：`/api/build-publish/config` GET / POST
   响应附带 `npmPublishConfigured`（`i_npmPublishConfigOf(root).configured`，读取失败按未配置，
   与 REQ-20261127-003 同口径）；无根上下文时恒 false。
3. **前端 action**（scripts/web/actions/settings.mjs）：
   - 分区模型补 `npmConfigured / creating / createError / createdId / npmPromptDismissed / createSeq`；
   - 读取与保存收敛时「npm 配置就绪优先于历史存储映射」（SC-02）：展示值恒为 npm；
   - 锁定态下 `updateReleaseTarget` 拒绝非 npm 值（界面禁用之外的动作层兜底）；
   - 新增 `createNpmRequirement()`（POST `/api/new`，`type:'req'`，走「新建需求」同一公开通道；
     失败保现场可重试、`createSeq` 归属防迟到结果跨项目串扰）与 `dismissNpmPrompt()`（只收起提示，
     NPM 草稿保留）；重读（切项目 / 重开设置）即重置代创建现场。
4. **前端视图**（scripts/web/app.js 上架目标分区）：选项排序 App Store → NPM → 不涉及；锁定态顶部
   弱化信息条（与 ASC 凭据提示同款式）说明原因并禁用未选两项、保存可用；未配置选 NPM 出现代创建
   提示区（`notice` 风格），在途「创建中…」禁用、成功显示单号、失败显示服务端原因且按钮恢复；
   折叠区补 NPM 影响说明（版本计划保持五步）。
5. **i18n**（scripts/web/i18n.js）：新增中文文案同步英文键——静态精确 7 条 + EN_DYNAMIC 3 条
   （`创建失败：◇`、`已创建需求条目 ◇`、成功反馈含单号句）。

## 风险与边界

- 非 js 项目（无 `package.json`）不出现 NPM 选项之外的变化：锁定只在 `npmPublishConfigured === true`
  时成立，接口对无 `package.json` 的项目返回 false，面板形态与现状一致（既有上架目标回归用例守护）。
- `npm` 目标对版本计划 / 发布检查零影响：全部消费分支只判 `app-store`。
- 代创建走公开通道 `/api/new`，服务端创建即留痕（既有行为），失败不落半截数据（服务端整单拒绝）。

## 实施与验证记录（2026-12-11，批量开发轮 run-20261211-931）

- 红灯先行：9 条用例实现前全部失败于「NPM 选项存在性」（0 !== 1，ERR_ASSERTION），与分析登记口径一致。
- 实现后：SC-01/02/03/04/06/07 六条跑绿；lint（`npm run lint`）0 错误 0 警告；关联既有用例零回归
  （settings-release-target-bug-20261204-010、settings、settings-target-project-isolation、
  settings-layout-req-20261031-001、i18n-wiring、i18n-toast 共 37 条全过；build-beta 四件 +
  homepage-repository 共 40 条全过）。
- **SC-05/SC-08/SC-09 未绿，原因不在实现而在用例期望值**：三条用例把新条目单号硬断言为
  `REQ-20261008-001`（依据「lite 计数器种子日期 20261008、初始 0」）。但生产单号由
  `scripts/lib/core.mjs` `f_reserveItemDir` 生成——`i_localDateStamp()` 取真实当天日期，
  计数器 `cfg.date !== today` 即重置（core.mjs「编号生成（按日重置的全局计数器）」节），
  播种的 20261008 计数器首次使用就滚到当天，今天必得 `REQ-20261211-001`。全仓检索确认：
  其他用例中 `REQ-20261008-001` 均为播种输入，创建类断言一律动态读 `created.id`
  （如 scripts/tests/ui/requirements/requirements-create.test.mjs），无硬断言生成单号的先例。
- 动态单号复验（一次性脚本，工作区外 /tmp）：SC-05/08/09 的全部其余断言通过——恰一次 / 两次
  创建请求、载荷 `type:'req'` 且含 npm 说明、条目目录 + README + 状态文件（submitted）真实落盘、
  面板反馈单号、失败反馈原因且目录不新增、重试恰一新条目、在途「创建中…」禁用防重复、放行后
  恰一次请求恰一条目。实现行为符合 SC-05/08/09 规格本身。

## 引入来源（源单）

本单为需求条目（REQ-20261210-009），无 Bug 引入来源。
