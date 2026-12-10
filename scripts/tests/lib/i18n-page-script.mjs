// 内部：加载页面 i18n 层（scripts/web/i18n.js）供 Node 侧数据用例直接核对词典与翻译引擎。
// 该页面文件对 Node 导入有显式契约（见其文件头注释）：导入时只把词典与引擎挂到
// globalThis.ATBI18N、跳过 DOM 接线（f_init 由 typeof document 守卫），不触碰页面全局。
import '../../../scripts/web/i18n.js';

export function i_pageI18n() {
  const i18n = globalThis.ATBI18N;
  if (!i18n) throw new Error('页面 i18n 层未挂载 globalThis.ATBI18N：scripts/web/i18n.js 应在导入时挂载词典与引擎');
  return i18n;
}
