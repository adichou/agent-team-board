# 用例 — BUG-20261027-003 网络合同与子用例启动方式脱节

测试文件：`scripts/tests/bug-20261027-003.test.mjs`（新增，根层主链；单文件执行 `node scripts/tests/bug-20261027-003.test.mjs`）。

前置排查结论（验收说明第 4 条「先确认现有替代覆盖与适用入口」）：

- 原网络合同 `action-network-req-20261007-001.test.mjs` 已随 REQ-20261031-004 迁移提交（2f52e8f）整体删除，
  退役副本不在主链（`to-do/` 不被 run-all 扫描）；其中行为面 case 1 依赖的 `lib/action-fixture.mjs`
  （litenvi VM 世界）已不存在，不可原样复活。
- 现工作区无等价替代覆盖：根层测试文件中 `networkGuard` / `test-case-spawn` 仅出现在
  `action.test.mjs` 自身；blackbox 链的 network-guard 引用均为 lite 世界自身用途，不覆盖
  action 聚合入口的子用例启动合同。
- 网络守卫装配的真实出处现为 `scripts/tests/lib/test-case-spawn.mjs`（BUG-20261024-001 引入的
  统一 spawn 层），聚合入口解析 `litenvi-node/network-guard.cjs` 后传入 `spawnTestCase`。

## 用例清单

| 编号 | 场景 | 输入 | 预期 |
| ---- | ---- | ---- | ---- |
| C1 | 合同指向统一 spawn 出处 | `lib/test-case-spawn.mjs` 源码 | 匹配 `'--require', networkGuard` 守卫预载装配与 `spawnSync(` 落地；不再检查 `action.test.mjs` 内联写法（历史红路径：该断言指向 `action.test.mjs` 时必红，即本 Bug 的确定性红） |
| C2 | 聚合入口接线 | `action.test.mjs` 源码 | 解析 `litenvi-node/network-guard.cjs`；以 `spawnTestCase({ testFile, networkGuard })` 经统一层启动子用例；判读 `NETWORK_MOCK_SUMMARY` 且 `networkAudit?.attempts !== 0`（审计缺失或非零均判隔离失败） |
| U1 | 正常隔离执行 | 经 `spawnTestCase`（真实守卫）spawn 的零网络夹具子用例 | 退出 0；`NETWORK_MOCK_SUMMARY` 审计行齐全，`attempts=0`、`channels=[]` |
| U2 | 真实网络访问被识别 | 子用例内被 try/catch 吞掉的 9 类网络入口尝试（fetch / http.request / http.get / https.request / https.get / net.connect / net.createConnection / Socket.connect / Server.listen，目标均为 loopback 已关闭端口） | 退出 1（捕获错误不允许吞掉违规）；`attempts=9`，`channels` 与尝试一一对应；stderr 报「禁止真实网络调用」 |
| U3a | 守卫缺失被识别（行为面） | 绕过统一 spawn 层、内联 `spawnSync` 不带守卫的子用例发起 loopback fetch 尝试 | 不被拦截（退出 0）且不产出审计行——即聚合入口「未执行网络审计」判失败的输入面，说明接线合同不可缺 |
| U3b | 守卫缺失被识别（合同面） | 守卫预载参数被移除的 `test-case-spawn.mjs` 变异源码（内存字符串变异，不写真实文件） | 变异真实生效（与原源码不同）；合同断言对变异源码不匹配——守卫缺失回归必须被合同识别 |

## 红绿路径

- 红（复现 Bug）：C1 按历史写法断言 `action.test.mjs` 含 `'--require', networkGuard` → 必红
  （装配已迁至统一 spawn 层，断言目标源文件中不存在），与本 Bug 登记的确定性红一致。
- 绿（修复口径）：C1 改指 `lib/test-case-spawn.mjs` 真实出处，全套例（C1/C2/U1/U2/U3a/U3b）通过。
