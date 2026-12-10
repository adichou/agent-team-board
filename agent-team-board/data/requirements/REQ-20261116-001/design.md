# 设计与分析交接 — REQ-20261116-001

## 本轮结论

2026-11-24 使用 run-20261124-230353-0a12 承接人工第1轮确认。q1 已明确痛点与退役范围，q2 要求复验本地 litenvi 修复，q3 明确采用目录 npm install -g / uninstall -g，并要求补齐命令注册与 Node 转调后验证跨目录及卸载失效。三项已答，不再把旧问题列为未确认。

本轮只改条目文档和受规格影响的测试，不改业务或跨仓补库。当前实际 ATB 目录不能被模拟 npm 安装（生产依赖被拒），最小无依赖包安装后命令也不能执行（未登记）。因此不能提交完善完成回执。

## 确认后的实现方向

保留已有 bin.atb 与 shebang，删除旧安装器和 bin/atb。旧 cli 分发在文件操作之前非零退出，提示目录 npm install -g 和旧链接迁移。命令目录移除三条记录、双语同步；安装文档同步。沿用 npm 及现有依赖，无需新增第三方库，不写 npm 替代安装器。

以前 npm link 为唯一方案、npm install -g 目录必然走打包路线、核心安装可留人工补测等推断均已被本轮答复替代，不能继续作为规格依据。Node 对真实源目录的定位及完整依赖行为仍须通过实际入口验证。

## 环境复验（GAP）

复验通过本项目实际解析的 litenvi-node/lite-fs.mjs 与 lite-child_process.mjs，版本仍为0.1.0，本地源码未提交/发布；不虚构新版本或上游单号。既有 package.json 已声明 file:../litenvi-node，未新增依赖。命令输出留 /tmp/refine-req1116-gap02.log。

### GAP-01 已解决并复验

在 t_mock({exclude:[项目根]}) 中调用 lstatSync('/missing-req-20261116-001',{throwIfNoEntry:false}) 返回 undefined。原先 ENOENT 环境错误已解除。本轮继续跑旧入口用例，按实际失败位置识别业务红灯。

### GAP-02 命令入口注册及执行仍缺失

公开接口最小场景：t_mock 文件卷与子进程，lite-cmd-node.t_install() 安装命令集；播种无依赖 package.json（gap-demo@1.0.0，bin.gapcmd=cli.mjs），执行 npm install -g /mock/pkg --prefix /mock/npm-prefix，退出0；readlinkSync 确认 gapcmd 链接指向安装包入口。然后从 /mock/other，以 PATH 含 /mock/npm-prefix/bin 的环境执行 gapcmd help，以及绝对路径 /mock/npm-prefix/bin/gapcmd help，二者均 status:null、error.code:ENOENT。npm uninstall -g gap-demo 成功，链接被移除。

这是通用命令寻址/注册缺口，不是 ATB 业务红灯。上游草案：目录安装生成命令应接入命令分派，真实源码由已有 Node 执行机制运行；支持参数、cwd、PATH、退出/输出、卸载失效和卷复位，测试必须真实运行源码及相对导入，不注册假成功业务函数。上游可追踪位置/可用版本待补。

### GAP-03 实际 ATB 清单的目录安装被依赖检查拦截

直接对真实项目根执行模拟 npm install -g <项目根> --prefix /mock/actual-prefix，退出1：生产、可选及 peer 依赖安装未实现。实际清单含生产依赖 espree 和 litenvi-node；因此还没走到本项目 bin 链接建立。不能删减 ATB 清单或用无依赖假清单冒充安装成功。

上游草案：明确并支持“本地源码及其依赖已准备完成”的目录链接安装合同，在不联网、不解析下载新依赖的范围内验证实际源码目录依赖可用；缺失依赖明确失败。不得在消费项目 helper 中跳过依赖检查。需与 GAP-02 一同提供可复验能力，再用真实 ATB 清单重新分析。

## 复验及恢复要求

先记录 test-cases.md 中的影响，再把旧 npm link 指引断言改为 npm install -g；页面红灯与护栏不弱化。安装/跨目录用例暂不能登记为可交付业务红灯。上游能力可用后，完整跑目录安装→跨目录help及临时项目业务命令→卸载→命令失效，再恢复完善；不以库修复声明或仅建立链接判定已覆盖。

## 本轮实际检查结果

起始与末次 npm run lint 均退出0（零错误零警告）。`node --test scripts/tests/bin/commands/cli-bin-req-20261116-001.test.mjs scripts/tests/config/package.test.mjs`：5例中2过3个有效断言失败；02因help仍有旧命令，03因旧install退出0，04因旧uninstall退出0。`node --test --test-name-pattern='SC-CMD-09' scripts/tests/ui/commands/commands.test.mjs`：1例有效页面红灯，旧cli install数量1而预期0。原始日志 /tmp/refine-req1116-cli.log、/tmp/refine-req1116-ui.log、/tmp/refine-req1116-lint-final.log。未运行全量、未测覆盖率、未生成test-report、未实现业务或提交。
