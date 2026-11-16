// agent-team-board 的 ESLint 入口：接入 atb-eslint-plugin 公共工厂（仓库布局契约 v2）——
// 布局事实全部走默认（root 下全域受管，测试 scripts/tests、共享代码 scripts/lib、依赖
// node_modules、八层内置忽略），规则按模板逐条启用（当前已启用：通配符导入禁令）。
// 本仓专属排除：dispatch 运行数据与 bin 垫片目录（调用方 ignores 追加面）。
// 导出的 createConfig(root) 供内存夹具按指定根目录装配同一套配置。
import { createConfig as createLayoutConfig } from 'atb-eslint-plugin/config.mjs';
import pluginPackageJson from 'eslint-plugin-package-json';
import pluginPlaywright from 'eslint-plugin-playwright';

export function createConfig(root = import.meta.dirname) {
  return createLayoutConfig({
    root,
    ignores: ['dispatch/**', 'bin/**'],
    // playwright 插件注册：测试文件内联 eslint-disable 引用所需（规则接线随工厂/本仓后续块启用）
    plugins: { playwright: pluginPlaywright },
    // package.json 清单面（JSON parser 自备依赖）：未使用运行时依赖 + 入口面指向核验 + dist-tag 禁令
    packageJson: { parser: pluginPackageJson.configs.recommended.languageOptions.parser },
    // UI 分区接线（测试三分区模型）：Status Board 服务经 atb serve 启动（入口文件 ∈ bin 声明）
    uiTest: { startup: 'scripts/atb.mjs serve' },
  });
}

export default createConfig();
