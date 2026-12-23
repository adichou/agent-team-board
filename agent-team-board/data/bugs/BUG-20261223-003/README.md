# BUG-20261223-003 合回前验证把 package.json 暂换成 dev 版，新增 npm 依赖的条目必报未声明依赖而无法自动合回

- 状态：accepted（分析中，run-20261223-163013-20eb）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-23T07:22:00.494Z

## 问题现象

条目一旦新增 npm 依赖（如 BUG-20261222-014 引入 node-diff3），上报后自动合回必失败，报 atb/no-undeclared-dependencies-imports 与 atb/no-business-imports-in-lib「未声明依赖的导入」两类错误。同一提交在工作区手工跑 npm run lint 全绿；重试自动合回两次，报错逐字一致。验证结束后系统把文件还原，所以现象只在自动验证那一刻出现，人工复查时一切正常，只能反复收到合回失败。

出现条件与频率：确定性复现——凡改动集含 package.json（新增依赖必改清单）且源码 import 该依赖的条目，自动合回 100% 失败；不新增依赖的条目不受影响。受影响对象：新增 npm 依赖的条目的自动合回（同步 CLI 与看板异步两条路径）；后果是这类条目无法自动合回，反复挂起，需要人工干预，而依赖登记本身完全合规。

根因（已实测复现，机制见 design.md）：合回前验证按 REQ-20261220-004 SPEC-06，会用 f_stageGuardConfigsForVerify 把本单改动过的守卫配置临时换成 dev 版再跑 lint，而 f_guardConfigPathOf 把 package.json 也列为守卫配置；dev 清单里没有新依赖，所以 lint 必然报未声明。实测佐证（2026-12-23，本单工作区）：把 package.json 临时换成不含 litenvi-node 声明的版本（模拟 dev 版暂换效果）后 npm run lint 立即报出与登记现象措辞一致的两类错误；还原后全绿。

## 复现步骤

1. 准备环境与数据：在 dev 基线上认领一个需要新增 npm 依赖的条目（参照 BUG-20261222-014 引入 node-diff3 的场景），完成开发：package.json 的 dependencies 新增依赖、package-lock.json 同步、源码 import 该依赖，并在条目工作区手工确认 npm run lint 全绿。
2. 从实际入口执行操作：执行 `node scripts/atb.mjs report <条目ID> --framework node:test --summary "…" --by <owner>` 上报（批量路径为 run receipt 后 loop mergeback），系统自动收口提交并触发自动合回，合回前验证把工作区 package.json 暂换成 dev 版后跑收口 lint。
3. 记录出现问题的位置及结果：合回前验证 lint 报「未声明依赖的导入：包 <新依赖> 未在所属包 package.json 的 dependencies、peerDependencies 匹配…」（atb/no-undeclared-dependencies-imports；scripts/lib 下文件另有 atb/no-business-imports-in-lib 同义报错），lint 退出码非 0，合回失败挂起，条目停在开发中、dev 无新提交；重试合回报错逐字一致。此时在工作区手工再跑 npm run lint 却全绿——暂换已被 finally 还原。

## 预期行为

### EXPECT-01 正常流程：新增 npm 依赖的条目自动合回成功

前置：条目开发中，改动集含 package.json（新增依赖声明）与 import 该依赖的源码；依赖已正确写入 package.json 与锁文件；同一提交在工作区手工 npm run lint 通过。操作：report（或批量 receipt + loop mergeback）触发自动合回。预期：合回前验证期间依赖声明按工作区清单核对（暂换版清单 = dev 版整体 + 工作区的 dependencies / devDependencies / optionalDependencies / peerDependencies 依赖段，scripts 等其余字段仍按 dev 版），lint 通过，自动合回成功——dev 快进本单新提交、条目自动置为已合入（merged）、提交里含本单新增的依赖声明与源码。验收：自动化夹具断言 dev 新提交存在、条目状态 merged、验证时点 lint 读到的清单含本单依赖声明。

### EXPECT-02 守卫语义不回退：暂换期间 scripts 等非依赖字段仍按 dev 版生效

场景：同一工作区把 package.json 的 scripts.lint 改松（如改成空命令）。预期：收口 lint 实际读到的 scripts.lint 为 dev 版（暂换口径对依赖段之外的字段不变），改松守卫不能让收口检查放水——REQ-20261220-004 SPEC-06 对 package.json 的守卫属性（lint 脚本声明）保持原样。验收：lint 替身账本记录验证时点清单的 scripts.lint 等于 dev 版声明。

### EXPECT-03 现场还原：验证后工作区不留暂换痕迹

预期：合回前验证无论通过或失败，工作区 package.json 与暂存区都恢复为本单工作区版本（快照还原机制不变）；合回失败挂起时工作区保留现场且 package.json 内容与暂换前逐字一致；合回成功时 dev 新提交的 package.json 为本单工作区版本。验收：挂起路径断言工作区 package.json 内容未被暂换污染。

### EXPECT-04 边界：异常清单按既有口径处理，不引入新行为

边界一：dev 版 package.json 本身无法解析（JSON 损坏）时，无法合成暂换版，退回现状整文件暂换口径（守卫优先），lint 结果如实反映 dev 版损坏——修复前后行为一致。边界二：目标分支上没有 package.json（本单从零新增整个清单）时，维持既有「dev 版语义 = 文件不存在」的暂移口径，本单不改变。

## 修法（分析阶段定案）

三选一：① 并集判定——改 atb-eslint-plugin 规则、需要把 dev 清单传进规则配置，跨仓改动且「并集」会放过工作区删除依赖的场景，排除；② **保留依赖声明节（选定）**——暂换 package.json 时用「dev 版整体 + 工作区依赖段」合成暂换版：守卫属性（scripts、ESLint 无关字段）仍按 dev，依赖声明按工作区事实核对——依赖声明是环境事实而非守卫松紧，本单新增依赖有锁文件与登记审核约束，不属于 SPEC-06 防的「改松守卫」，实现只改 f_stageGuardConfigsForVerify 一处、同步/异步两体共用自动生效；③ 不暂换 package.json——工作区可把 scripts.lint 改成空命令放水，重新打开 SPEC-06 要堵的洞，排除。
