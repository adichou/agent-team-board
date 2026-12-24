# REQ-20261224-004 package.json 改动内置转人工确认合回：先确认后验证、取消合回前暂换，锁文件随清单自动带入

- 状态：submitted（待人工接受）
- 创建：2026-12-24T08:44:11.756Z

## 描述

## 背景

合回前验证目前会把条目改动过的 package.json 临时换成「工作区版 + dev 版 lint / pretest 守卫键覆盖」的合成版再跑 lint（BUG-20261224-003 的口径），验证通过后工作区版原样合回。这带来两个问题：

- 验证用的和合进去的不是同一份文件。只要条目改动的正好是 scripts.lint / scripts.pretest，且有代码或用例依赖新声明，验证就会失败，人工确认也越不过去，条目卡死（今天 agent-team-board 一串单合不回的同类问题，见 BUG-20261224-001～003）。
- package.json 决定依赖与检查命令，却可以在无人过目的情况下自动合回；ESLint 配置已经是内置转人工确认（BUG-20261224-001），两者口径不一致。

用户决定（2026-12-24）：package.json 比照 eslint.config.mjs 处理，进入「默认需要人工确认合回」的内置范围。

## 期望

- EXPECT-01 取消 package.json 暂换：合回前验证不再替换或合成 package.json，全程使用工作区版。f_stageGuardConfigsForVerify 不再把 package.json 列为暂换对象，f_stagedManifestContentOf 及相关用例随之移除或改写。
- EXPECT-02 package.json 内置转人工确认，不依赖受保护路径清单：条目改动集含 package.json（任意层级，口径与 ESLint 配置判定一致）时，合回先转人工确认差异，确认前不写入 dev。
- EXPECT-03 先确认、后验证：对 EXPECT-02 的条目，人工确认发生在合回前验证之前。人工选择不合回（退回修改）则不跑验证、不写入 dev，条目退回开发、工作区现场保留；人工选择合回，则按工作区版 package.json 执行合回前验证与后续流程，其余核验照常。现有「受保护拦截排在验证之后」的顺序需要调整。
- EXPECT-04 package-lock.json 随 package.json 自动合回，不单独要求确认：条目同时改了 package.json 与 package-lock.json 时，确认弹窗只展示 package.json 的差异，锁文件作为普通改动整体带入；单独只改 package-lock.json 的条目不转人工确认。
- EXPECT-05 不改 package.json 的条目行为不变：版本号写入、依赖升级之外的普通条目照旧自动合回，不增加确认次数。

## 影响

- 发版检查需求（写版本号）与依赖升级条目每次合回多一次人工确认。
- 涉及 scripts/lib/worktree.mjs、scripts/lib/confirm-store.mjs、scripts/web/app.js 与对应测试；公共接口如有增改在分析阶段列出。
- 合回后需重启看板服务生效。

## 验收标准

- [ ] （待补充）
