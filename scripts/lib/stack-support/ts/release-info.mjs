// REQ-20261218-007 技术栈单文件接入：TS 栈的 release-info——与 js 目录同契约（TS 项目即声明
// 了 typescript 依赖的 Node 项目，本地打包与上架目标口径完全一致），实现复用 js 目录。契约
// 方法逐个具名再导出（REQ-20261218-011：模块导出统一 i_ 前缀，两目录导出名一致）；契约的
// 对外可观测结果经发布链路用例承接（分析轮处置：模块级契约断言入口随静态路由取消，见条目
// test-cases.md 前轮 SC-1 处置表与未覆盖范围 UC-03）。
export {
  i_version,
  i_pack,
  i_target,
} from '../js/release-info.mjs';
