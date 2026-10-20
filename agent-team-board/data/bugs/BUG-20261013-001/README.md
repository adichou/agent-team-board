# BUG-20261013-001 收口自动提交/补交撞 index.lock 失败时归类不区分形态，非瞬时形态重试永远无效

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 引入来源：未定位（排查过程见 design.md「引入来源（源单）」节）
- 创建：2026-10-13T01:33:55.997Z

## 现象

其他用户仓库现场（2026-10-13 排查截图确证，Windows）：收口自动提交 / 授权补交的 git 命令报

```
fatal: Unable to create 'C:/Users/Administrator/Documents/Codex/2026-08-04/https-winsmarthome-com/.git/index.lock': Permission denied
```

人工看板「确认并继续」授权后重试仍失败，Agent 被迫撤回本轮改动（无 commit、无 hash）。

排查四步结论（人工已确证）：

1. 完整报错为 **Permission denied**（权限类），不是 `File exists`；
2. 现场 `.git/index.lock` 不存在、`Get-Process -Name git` 为 0 个进程——无锁可清，清锁方案不适用；
3. 该 ATB 源码已含 BUG-20260918-001 修复（只读扫描 `--no-optional-locks`），排除 serve 轮询持锁一侧；
4. 执行身份 `CodexSandboxOffline`；仓库目录属主 `Administrator`、`.git` 属主为另一沙箱身份 `CodexSandboxOnline`；`.git` ACL 存在**显式写入拒绝规则**（Windows 拒绝 ACE 优先于允许 ACE）→ 该身份创建 index.lock 必然失败，**重试永远无效**。

配套问题（产品侧）：`classifySuspendReason`（scripts/web/actions/confirms.mjs）用 `/index\.lock/i` 匹配报错文本，把「Permission denied 撞 index.lock」也归为「git 索引被并发进程占用（瞬时冲突，可重试）」，提示重新核验/确认并继续即可——对权限形态该提示永远无效；残留锁形态（`File exists`、持锁进程已死、git 不自动清理，如 spawnSync 60s 超时强杀、IDE 后台 git 崩溃遗留）同样重试无效（补交链路原样重跑 git 命令，「照常上抛、不吞错」，全仓无残留锁检测/清理逻辑）。归类与指引需按失败形态区分。

## 复现步骤

形态 A（本现场，权限类）：

1. `.git` 目录对执行身份加显式写入拒绝：`icacls .git /deny "<执行身份>:(OI)(CI)W"`；
2. 触发收口自动提交 / 补交：git 报 `Unable to create '.git/index.lock': Permission denied`；
3. 看板卡片归「瞬时冲突可重试」，按提示重试 → 同样失败（权限不因重试改变）。

形态 B（残留锁）：

1. `echo stale > .git/index.lock`（模拟 git 进程被杀遗留）；
2. 触发提交：报 `Unable to create '.git/index.lock': File exists`；
3. 按提示重试 → 原样重跑 git 命令仍失败，人工 `rm .git/index.lock` 后才成功。

## 期望行为

- `classifySuspendReason` 按失败形态区分归类与指引：
  - `File exists` + 存在活动 git 进程 → 维持现有「瞬时冲突可重试」口径；
  - `File exists` + 无活动 git 进程 → 归「残留锁」：给出处置（提示人工清理，或授权口径内自动清理后重试），处置留痕；
  - `Permission denied`（无论报错是否含 index.lock 字样）→ 归「权限/身份类，重试无效」：指引改由有权限身份执行（如人工终端补本单文件 + 看板「重新核验」识别人工补交闭环）或修 `.git` ACL，不再承诺「重试即可」。
- 安全底线：绝不删除有活动 git 进程持有的锁；不自动改仓库 ACL（越权面大，只做归类与指引）。

## 验收标准

1. 形态 A 现场：卡片/回执归类为权限类，指引含「换有权限身份执行 / 修 ACL」，不出现「可重试」承诺；
2. 形态 B 现场（无活动 git 进程）：按处置后补交成功，不要求人工先手动 `rm`；存在活动 git 进程时不清理、不误删活动锁，行为与现状一致；
3. 清理/处置动作有日志或账本留痕；
4. 新增及修改函数分支覆盖率 100%（工具实测），`npm test` 全量通过。

## 关联

- BUG-20260915-004：引入 index-lock 挂起原因归类与关键段保留（现场 run-20260914-250）；本单指出其 `/index\.lock/i` 单一归类覆盖不了权限与残留锁形态，需形态细分。
- BUG-20260918-001：修掉 serve 轮询（只读 git 命令注入 `--no-optional-locks`）与终端提交互相撞锁的一侧；本现场已含该修复，说明剩余问题在归类与处置，不在轮询。
- REQ-20260911-009：收口自动提交链路（doc/test/业务三组提交、`run receipt` 核验后自动 commit）。
