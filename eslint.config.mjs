// agent-team-board 的 ESLint 入口：接入 atb-eslint-plugin 公共工厂（仓库布局契约 v2）——
// 布局事实全部走默认（root 下全域受管，测试 scripts/tests、共享代码 scripts/lib、依赖
// node_modules、八层内置忽略），规则按模板逐条启用（当前已启用：通配符导入禁令）。
// 导出的 createConfig(root) 供内存夹具按指定根目录装配同一套配置。
import { createConfig as createLayoutConfig } from 'atb-eslint-plugin/config.mjs';
import pluginPackageJson from 'eslint-plugin-package-json';

export function createConfig(root = import.meta.dirname) {
  return createLayoutConfig({
    root,
    // package.json 清单面（JSON parser 自备依赖）：未使用运行时依赖 + 入口面指向核验 + dist-tag 禁令
    packageJson: { parser: pluginPackageJson.configs.recommended.languageOptions.parser },
    // Agent hook 的 JSON 配置参与守护检查，其中声明的脚本作为 bin 测试入口。
    hooksDir: 'hooks',
    // UI 分区接线：Status Board 服务经 atb serve 启动（入口文件 ∈ bin 声明）
    uiTest: { startup: 'scripts/atb.mjs serve' },
  });
}

export default createConfig();
