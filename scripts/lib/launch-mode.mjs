// REQ-20261206-002 beta/默认双模式判定（判定口径见条目 README「模式判定口径」节，下游条目引用同一口径）：
//   · 命令启动（默认模式 default）：满足任一——① 入口脚本物理路径（解析符号链接后的真实路径）位于
//     名为 node_modules 的目录内（npm 安装产物里的 scripts/atb.mjs / scripts/server.mjs）；
//     ② 本次执行经 atb 安装命令入口（bin/atb Shell 包装器）发起——包装器在脚本参数首位注入
//     `--via-wrapper` 标记，源码检出目录里经自带 bin/atb 启动同按命令启动处理（口径边界）。
//   · 源码启动（beta 模式 beta）：以上都不满足——直接以 node 运行源码工作区的 atb.mjs / server.mjs
//    （路径不在 node_modules 内、不经安装包装器）。
// 判定在 serve 命令进程内完成；结论经环境变量 ATB_MODE 传给看板守护进程（守护进程未拿到有效
// ATB_MODE 时按同口径自行判定）。不新增配置项：模式只由启动环境决定，本文件不读用户配置。
// 判定失败（入口路径异常等极端情况）按默认模式兜底，不拒绝启动。
import fs from 'litenvi-node/lite-fs.mjs';
import path from 'node:path';

// bin/atb 包装器发起标记：包装器在脚本参数首位注入 `--via-wrapper`（非用户配置项），
// atb.mjs 进命令分发前剔除；不用环境变量传递——POSIX 下需 export 才进入子进程环境，
// 包装器保持极简脚本形态（兼容 lite os 命令集的启动脚本解释器）。
const WRAPPER_LAUNCH_FLAG = '--via-wrapper';

// 内部：剔除 bin/atb 注入的启动标记，返回业务参数（保序）——atb.mjs 装配命令行参数时用。
export function i_stripWrapperLaunchFlag(argv) {
  return (argv || []).filter((a) => a !== WRAPPER_LAUNCH_FLAG);
}

const f_inNodeModules = (entryPath) => {
  try {
    // ESM 加载器对 import.meta.url 已做 realpath（macOS /var → /private/var），仍按口径显式解析
    // 符号链接后按路径段判定，兼容调用方传入含链接组件的路径。
    const real = fs.realpathSync(entryPath);
    return String(real).split(path.sep).includes('node_modules');
  } catch {
    return null; // 路径无法解析：返回 null 交由兜底口径处理
  }
};

// 内部：beta/默认模式判定——供 atb.mjs（serve 命令进程）与 server.mjs（守护进程兜底）共用。
// entryPath 为本次执行的入口脚本路径（通常取 import.meta.url 的文件路径）；env 为进程环境；
// argv 为本次执行的脚本参数（atb.mjs 传 liteProcess.argv.slice(2)，供口径②识别包装器标记）。
// 返回 'beta' | 'default'；判定失败按默认模式兜底。
export function i_launchModeOf(entryPath, env = {}, argv = []) {
  try {
    if ((argv || []).includes(WRAPPER_LAUNCH_FLAG)) return 'default'; // 口径②：经 bin/atb 包装器发起
    const inNodeModules = f_inNodeModules(entryPath);
    if (inNodeModules === null) return 'default'; // 入口路径解析失败：按默认模式兜底
    return inNodeModules ? 'default' : 'beta'; // 口径①：入口真实路径位于 node_modules 内
  } catch {
    return 'default';
  }
}

// 内部：serve 传给看板守护进程的模式环境变量名与取值校验——atb.mjs 写、server.mjs 读，
// 双方共用同一名字与合法值集合，避免两侧字面量漂移。
export const i_MODE_ENV = 'ATB_MODE';
export function i_isValidMode(value) {
  return value === 'beta' || value === 'default';
}

// 内部：各模式缺省端口（--port / ATB_PORT 显式指定仍优先于缺省值，优先级在 serve 命令处理）。
export function i_modeDefaultPort(mode) {
  return mode === 'beta' ? 7777 : 8888;
}
