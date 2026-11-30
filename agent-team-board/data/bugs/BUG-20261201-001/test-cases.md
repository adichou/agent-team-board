## 用例统计

EXPECT-01 登记一个新增红灯用例。既有用例「Claude command hook 按配置执行守卫并拦截状态直写」（REQ-20261126-001，scripts/tests/bin/agent/claude.test.mjs，test_Claude_command_hook_按配置执行守卫并拦截状态直写）原本通过旧配置启动守卫并断言拦截。因原宿主行为已取消，以发行包检验替代，旧用例已移除。其他宿主的原断言保留。

## 具体用例

### EXPECT-01 移除 Claude 专用配置

SC-CLAUDE-01 经模拟 npm pack 生成实际包，核对旧配置不在文件清单，Claude 清单不声明显式接线，其他宿主及共用脚本仍在包内。

```code-ref-js
{"path":"scripts/tests/bin/commands/plugin-publish-req-20261126-001.test.mjs","method":"testClaudePackageOmitsWriteGuard"}
```

验证命令 `node --test --test-name-pattern SC-CLAUDE-01 scripts/tests/bin/commands/plugin-publish-req-20261126-001.test.mjs`。已运行，退出码 1，在旧配置仍在包内的断言处失败。未覆盖 Claude 真机加载。
