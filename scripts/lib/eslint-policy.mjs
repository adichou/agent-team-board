// lint 规则指引——代码规范去配置化（REQ-20261031-001）后按技术栈通用化（REQ-20261218-008）：
// 为任务提示词提供指向项目自身事实源的快照说明。规则明细不再由看板设置存储或枚举，
// 唯一事实源是项目实际的 lint 配置文件；语言识别与配置文件位置经 lang-router 静态路由取
// 当前主栈的 package-info（REQ-20261218-002 / 003 / 011 口径：调用方不直接导入栈目录契约
// 文件取用 i_ 导出），是否引入 litenvi 依赖由 litenvi-policy 按项目清单推导。
// 主栈取不到 lint 配置（如 Swift 栈，REQ-20261218-008 人工作答 q2）或未识别技术栈时不输出。
import { i_getLanguage, i_stackOf } from './stack-support/lang-router.mjs';

// 私有：语言名到提示词显示名的映射（008 SPEC-02：js → JS、ts → TypeScript）。swift 不会到达
// 模板——Swift 栈 getLintConfigFile 恒返回空，在取配置一步已提前返回；映射补齐只为兜底不出现
// 「undefined 项目规范」。
const f_LANGUAGE_DISPLAY_NAMES = { js: 'JS', ts: 'TypeScript', swift: 'Swift' };

// 内部：单项与批量共用的 lint 规则快照——只指路不枚举：枚举会与项目配置漂移，
// 实际生效规则以项目 lint 配置文件的接线为准，执行前必须运行真实 lint 核验。
// 主栈语言经 i_getLanguage 取得（空 = 未识别，返回空数组，008 SPEC-05）；lint 配置文件经
// 静态路由栈对象 package-info 组的裸名方法 getLintConfigFile 取得（空 = 无配置，返回空数组，
// 008 SPEC-04；不回落其他栈）；取到则按模板拼两句话（008 SPEC-02，括注逐字保留）。
export function i_lintRuleInstructions(root) {
  if (!root) return [];
  const language = i_getLanguage(root);
  if (!language) return [];
  const stack = i_stackOf(language);
  const configFile = stack?.['package-info']?.getLintConfigFile?.(root) || '';
  if (!configFile) return [];
  const displayName = f_LANGUAGE_DISPLAY_NAMES[language] || language;
  return [
    `${displayName} 项目规范（任务创建时快照）：`,
    `检测规则以项目 ${configFile}（atb-eslint-plugin createConfig 工厂接线）为准；执行前先运行实际 lint，不得修改规则、配置或忽略项来消除诊断。`,
  ];
}
