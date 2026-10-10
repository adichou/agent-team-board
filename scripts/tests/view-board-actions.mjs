// 视图测试共享助手：把真实前端 action 源码（web/actions/http.mjs + board.mjs）注入 app.js
// 视图沙箱，挂载 window.ATBActions.board。背景：View 已无条件委托 board action（app.js
// 「桥未就绪降级实现」已删除），视图用例沙箱不再享有 View 内置降级，必须自带桥——这里
// 加载生产源码而非行为桩，保证测试口径与 action 单一事实源一致（完整生产代码 + 假环境边界）。
// 用法：vm.createContext(sandbox) 之后、加载 app.js 源码之前调用 installBoardActions(sandbox)。
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const actionsDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'web', 'actions');

// ESM → 沙箱脚本：剥掉 import 声明与 export 关键字，导出变沙箱全局。
// 仅支持「同目录相对导入 + 顶层 export const/function」形态；action 模块新增其他依赖导入时，
// 对应符号在沙箱中未定义会显式报错（不会静默错口径）。
function toSandboxScript(file) {
  const source = fs.readFileSync(path.join(actionsDir, file), 'utf8');
  const names = [];
  const body = source
    .replace(/^import\s[^;]*?from\s*['"][^'"]*['"];\s*$/gm, '')
    .replace(/^export\s+(async\s+function|const|function|let|var)\s+([A-Za-z_$][\w$]*)/gm, (_, kind, name) => {
      names.push(name);
      return `${kind} ${name}`;
    });
  return { body, names };
}

// 注入真实 board action：http.mjs（fetchApi 通道）先落沙箱全局，board.mjs 随后；再按记录的
// 导出名收敛成 board 对象挂到 window.ATBActions（保留沙箱已注入的其他域）。无 window 的
// 沙箱（非 app.js 视图世界）跳过，调用方无须区分上下文用途。
export function installBoardActions(sandbox) {
  if (!sandbox?.window) return null;
  const http = toSandboxScript('http.mjs');
  const board = toSandboxScript('board.mjs');
  vm.runInContext(http.body, sandbox, { filename: 'actions/http.mjs' });
  vm.runInContext(board.body, sandbox, { filename: 'actions/board.mjs' });
  const boardActions = vm.runInContext(`({ ${board.names.join(', ')} })`, sandbox, { filename: 'actions/board.mjs' });
  sandbox.window.ATBActions = { ...sandbox.window.ATBActions, board: boardActions };
  return boardActions;
}
