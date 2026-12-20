// REQ-20261218-007 技术栈单文件接入：JS / TS 栈的 release-info——「本地怎么打包、往哪个上架
// 目标发布」的唯一入口。契约（README「文件与方法」）：导出 i_version（=1，与栈目录契约版本
// 口径一致）、i_pack()（返回本地打包命令模板 { command, args }，JS / TS 为 npm pack）、
// i_target()（返回上架目标名，JS / TS 为 npm；target() 只用于选择上传通道，是否上传仍由
// 调用方按项目清单的 publishConfig.registry 判定，分析轮人工作答 q2）。
// 两者是无入参的栈常量模板；打包命令模板只给基础命令，产物核对所需的参数（如 --json
// --pack-destination）由调用方按需要追加。
// REQ-20261218-011：模块导出统一 i_ 前缀（包内协作），由 lang-router 静态导入并装配成裸名
// 方法的栈对象，调用方经路由取栈对象使用，不直接导入契约文件取用 i_ 导出。
// Swift 目录本单不提供 release-info：纯 SwiftPM 项目在发布链路按 SPEC-04 在流程开始前拦阻
//（「当前技术栈未配置发布，无法发布」），不在中途某一步失败。

// 内部导出：release-info 接口版本（栈目录契约，REQ-20261218-002 SPEC-04 口径；REQ-20261218-011
// 起模块导出统一 i_ 前缀）。
export const i_version = 1;

// 内部导出：本地打包命令模板（SPEC-01）：JS / TS 项目用 npm pack 打出版本包；调用方按产物
// 核对需要追加参数，模板只给基础命令。
export function i_pack() {
  return { command: 'npm', args: ['pack'] };
}

// 内部导出：上架目标名（SPEC-01）：JS / TS 项目发布到 npm；ATB 尚未实现上传通道的目标由
// 发布链路按 SPEC-05 在流程开始前拦阻（「该上架目标暂不支持上传」）。
export function i_target() {
  return 'npm';
}
