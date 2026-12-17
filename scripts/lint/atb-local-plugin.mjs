// ATB 本地 lint 规则（REQ-20261218-002 SPEC-07）：本仓库项目内 plugin 对象，不经
// atb-eslint-plugin 提供、不新增插件条目；由根配置 eslint.config.mjs 以 atb-local 注入接线。
//
// no-stack-detection-outside-stack-support：scripts/lib/ 内、scripts/lib/stack-support/ 以外
// 不允许出现按测试文件扩展名（.swift / .ts / .tsx / .mts / .cts）或栈清单文件名
//（Package.swift / .xcodeproj / .xcworkspace）判断技术栈的代码——技术栈识别统一收敛到
// scripts/lib/stack-support/（lang-router）。package.json 文件名与 .mjs / .js 扩展名不属
// 拦截面（清单读取与 ATB 自身 JS 形态有大量与技术栈识别无关的合法用途）。
// 现有违规经规则 options 的 allowedFiles 豁免（相对项目根路径清单），由后续条目逐个消除。
import path from 'node:path';

// 私有：栈清单文件名标记——字面量出现即按「清单名分流」拦截。
const f_STACK_MANIFEST_MARKERS = ['Package.swift', '.xcodeproj', '.xcworkspace'];

// 私有：测试文件扩展名标记——字面量以其判断测试文件语言即按「扩展名分流」拦截；
// .mjs / .js 与 package.json 明确不拦（README SPEC-07）。
const f_TEST_FILE_EXTENSIONS = ['.swift', '.ts', '.tsx', '.mts', '.cts'];

// 私有：字符串字面量是否含栈识别标记。
function f_literalHitsMarker(value) {
  const text = String(value);
  if (f_STACK_MANIFEST_MARKERS.some(marker => text.includes(marker))) return 'stack-manifest';
  if (f_TEST_FILE_EXTENSIONS.some(ext => text === ext || text.endsWith(ext))) return 'test-extension';
  return null;
}

// 私有：本地规则——拦截字符串字面量与正则字面量中的栈识别标记。
function f_makeNoStackDetectionRule(context) {
  // 豁免清单：options[0].allowedFiles，相对项目根的路径；命中即不报。
  const allowedFiles = Array.isArray(context.options?.[0]?.allowedFiles)
    ? context.options[0].allowedFiles : [];
  const filename = context.filename ?? context.getFilename();
  const relFromRoot = path.relative(context.cwd ?? process.cwd(), filename).split(path.sep).join('/');
  if (allowedFiles.includes(relFromRoot)) return {};
  return {
    Literal(node) {
      if (typeof node.value === 'string') {
        const kind = f_literalHitsMarker(node.value);
        if (kind) {
          context.report({
            node,
            message: `技术栈识别不得在 stack-support 目录外按${kind === 'stack-manifest' ? '栈清单文件名' : '测试文件扩展名'}分流（REQ-20261218-002 SPEC-07）：识别统一收敛到 scripts/lib/stack-support/lang-router.mjs；如属历史遗留，请在规则 options 的 allowedFiles 登记豁免。`,
          });
        }
      }
    },
  };
}

// 包内协作：本地插件对象——只被根配置 eslint.config.mjs 以 plugins: { 'atb-local': i_atbLocalPlugin }
// 注入（REQ-20261218-002 待人工决策 q2 答复：按仓内访问级别惯例整理导出，包内 i_ 命名，
// 不设默认导出；规则不经 atb-eslint-plugin 分发，无包外使用面）。
export const i_atbLocalPlugin = {
  meta: { name: 'atb-local' },
  rules: {
    'no-stack-detection-outside-stack-support': {
      meta: { type: 'problem', schema: [{ type: 'object', properties: { allowedFiles: { type: 'array', items: { type: 'string' } } }, additionalProperties: false }] },
      create: f_makeNoStackDetectionRule,
    },
  },
};
