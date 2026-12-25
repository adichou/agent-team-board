// 源码启动 serve 装配中继（REQ-20261219-004 测试装配，被 scripts/tests/lib/lite-board.mjs 以虚拟
// node spawn）：在 lite 世界内转启真实源码入口 scripts/atb.mjs serve——不经 bin/atb 安装包装器
//（包装器会在参数首位注入 --via-wrapper，serve 的模式判定（scripts/lib/launch-mode.mjs 口径②）
// 见到该标记即判 default 并把 ATB_MODE 覆写回传守护进程，装配注入的 beta 永远到不了 /api/health；
// 源码入口物理路径不在 node_modules 内、无包装器标记，serve 依口径自行判得 beta）。
// 本脚本只做中继，不含业务逻辑：stdout/stderr 原样转发（装配失败定位依赖 serve 的 stderr），
// 退出码透传（lite-board 按退出码非 0 判装配失败）。spawn 目标位于 scripts/tests/ 内，
// bin 分区入口检查（atb/no-undeclared-entry-in-test）按测试装配目标放行，不进生产源码驱动面。
import childProcess from 'litenvi-node/lite-child_process.mjs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const f_ROOT = path.resolve(fileURLToPath(new URL('../../../', import.meta.url))); // scripts/tests/lib → 真实仓库根
const child = childProcess.spawn('node', [path.join(f_ROOT, 'scripts', 'atb.mjs'), 'serve'], {
  env: { ...process.env }, // ATB_PORT / ATB_MODE / 装配注入 env 已由 lite-board 并入本进程环境
});
child.stdout.on('data', (chunk) => process.stdout.write(chunk));
child.stderr.on('data', (chunk) => process.stderr.write(chunk));
const closed = await childProcess.waitForClose(child);
process.exit(closed.code ?? 1);
