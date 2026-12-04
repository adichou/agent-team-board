// agent-team-board 的 ESLint 入口：接入 atb-eslint-plugin 公共工厂（仓库布局契约 v2）——
// 布局事实全部走默认（项目内全域受管，测试 scripts/tests、共享代码 scripts/lib、依赖
// node_modules、八层内置忽略），规则按模板逐条启用（当前已启用：通配符导入禁令）。
// 导出的 createConfig() 供内存夹具装配同一套配置。
import { createConfig as createLayoutConfig } from 'atb-eslint-plugin/config.mjs';
import globals from 'globals';

// REQ-20261203-002：未定义名字检查（no-undef）按运行环境分片接线——公共工厂没有
// no-undef 与全局声明的现成开关（评估结论见条目 design.md），故在本仓库配置里追加
// flat config 块，不动插件。分片口径：scripts/web 下两类文件（经典脚本与 actions/*.mjs
// 模块）都在浏览器运行，声明浏览器全局；其余受管 JS（仓库根、scripts 根目录脚本、
// scripts/lib、scripts/tests，以及今后出现在 hooks/、commands/ 下的脚本）声明 Node 全局。
// es2025 预设补齐语言内置对象（Promise、Map、Symbol 等）；目录通配让今后新增脚本自动纳入。
const f_noUndefBlock = (files, environmentGlobals) => ({
  files,
  languageOptions: { globals: environmentGlobals },
  rules: { 'no-undef': 'error' },
});
const f_browserSlice = f_noUndefBlock(
  ['scripts/web/**/*.js', 'scripts/web/**/*.mjs', 'scripts/web/**/*.cjs'],
  { ...globals.browser, ...globals.es2025 },
);
const f_nodeSlice = f_noUndefBlock(
  ['*.js', '*.mjs', '*.cjs', 'scripts/*.js', 'scripts/*.mjs', 'scripts/*.cjs', 'scripts/lib/**', 'scripts/tests/**', 'hooks/**', 'commands/**'],
  { ...globals.node, ...globals.es2025 },
);

// UI 用例与其页面夹具 helper（lite-board / req-selectors）的 page.evaluate 等回调跑在页面
// 环境：除 Node 全局外再声明浏览器全局与看板页面的自定义全局（app.js 顶层 binding，按
// scripts/web 现状如实声明，REQ-20261203-002 接线全量消化时核实）。
const f_pageGlobals = {
  state: 'readonly',
  f_applicationActions: 'readonly',
  f_renderDrawer: 'readonly',
  f_activateDrawerTab: 'readonly',
  f_showUiDemoLoading: 'readonly',
  f_showUiDemoFrame: 'readonly',
  f_showUiDemoFailed: 'readonly',
};
const f_uiTestSlice = f_noUndefBlock(
  ['scripts/tests/ui/**', 'scripts/tests/lib/lite-board.mjs', 'scripts/tests/lib/req-selectors.mjs'],
  { ...globals.node, ...globals.es2025, ...globals.browser, ...f_pageGlobals },
);

export function createConfig() {
  return [
    ...createLayoutConfig({
      // Agent hook 的 JSON 配置参与守护检查，其中声明的脚本作为 bin 测试入口。
      hooksDir: 'hooks',
      // 交付给 Agent 的开发技能文件登记为 config 分区可测配置（skills/<name>/SKILL.md → config/<name>.test.mjs 守护，不强制每个技能都有守护）。
      skillsDir: 'skills',
      // UI 分区接线：Status Board 服务经 atb serve 启动（入口文件 ∈ bin 声明）
      uiTest: { startup: 'atb serve' },
      // 测试用例紧邻注释必须带 REQ-/BUG- 条目编号（BUG-20261127-006 恢复迁移前检查）
      requireItemNumberInTest: true,
    }),
    // REQ-20261203-002：no-undef 环境分片块（浏览器 / Node / UI 用例页面片段），后置追加、不改工厂产出。
    f_browserSlice,
    f_nodeSlice,
    f_uiTestSlice,
  ];
}

export default createConfig();
