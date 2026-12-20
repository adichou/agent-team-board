// REQ-20261218-003 技术栈单文件接入：TS 栈的 package-info——与 js 目录同契约，同一份
// package.json 事实源（TS 项目即声明了 typescript 依赖的 Node 项目，清单读取、版本写回与
// lint 配置探测口径完全一致），实现复用 js 目录。契约方法逐个具名再导出（REQ-20261218-011：
// 模块导出统一 i_ 前缀，两目录导出名一致）；契约用例须分别覆盖 js 与 ts 两目录，防止后续
// 只改一份（design 风险与边界）。
export {
  i_version,
  i_getName,
  i_getVersion,
  i_getDependencies,
  i_setVersion,
  i_getLitenviDependency,
  i_getLintDependency,
  i_getLintConfigFile,
  i_hasManifest,
} from '../js/package-info.mjs';
