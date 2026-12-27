## 用例统计

本轮登记 1 例红灯，覆盖 EXPECT-01。检索 `i_openSourceFixture` 的调用处后确认，受影响的是 BUG-20261127-001 的 SC-ATB-01「分支切换重写脚本后全局 atb 仍可执行」，位于 `scripts/tests/bin/commands/cli-bin-bug-20261127-001.test.mjs`，方法 `test_SC_ATB_01_分支切换重写脚本后全局atb仍可执行`。保留安装、切换分支和列表的原有输入与预期，先独立验证真实 CLI 帮助成功，再启动列表命令，使依赖解析失败能在首个真实命令后立即定位。

执行命令为 `node --test scripts/tests/bin/commands/cli-bin-bug-20261127-001.test.mjs`。用例属于 bin 分区，经过 `i_openSourceFixture` 和 litenvi 的命令门面启动安装及全局 atb 命令。基线实测主仓通过，独立工作区在首次帮助退出码断言报红，子进程报 `ERR_MODULE_NOT_FOUND`。

## 具体用例

### EXPECT-01 全局安装后真实 CLI 在两种布局下均可运行

#### 正常流程

##### SC-01 从隔离源码根运行安装后的全局命令

准备两个可切换分支和一个含单条记录的独立项目。从临时源码根执行模拟全局安装，随后经安装生成的链接执行帮助和列表。切到另一分支后再切回，每次复用同一安装链接。两种依赖布局下，帮助均须退出 0 并输出命令用法，列表均须返回播种记录。

```code-ref-js
{"path":"scripts/tests/bin/commands/cli-bin-bug-20261127-001.test.mjs","method":"test_SC_ATB_01_分支切换重写脚本后全局atb仍可执行"}
```

## 场景登记

- SCEN-01 在独立工作区与主仓分别验证隔离安装与真实 CLI 启动（对应：EXPECT-01 SC-01）
