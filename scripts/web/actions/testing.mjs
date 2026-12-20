// 测试证据域 action（REQ-20261007-001，AM-05～07）：条目测试用例与覆盖率证据的读取、
// 展示模型与刷新编排。证据由服务端受控读取（/api/testing/evidence），View 只渲染展示模型。
// 合同要点（TAB-02 / CASE-01～05 / COV 展示）：
//   - 按「项目 | 条目」键控证据缓存：切项目/条目后旧证据丢弃，迟到响应不写入（CASE-05）
//   - 读取失败保留上次可读数据并标记错误，不显示为通过（TAB-02 / CASE-05）
//   - 展示模型（testCasesPresentation / coveragePresentation）不触碰 DOM，由 View 渲染

// REQ-20261217-001 SPEC-03：application 装配适配器（f_createTestingDomain）经具名导入取本域
// 对象，不再经 window.ATBActions 全局。本域 action 尚未落地（文件只有合同注释），导出空聚合
// 占位——适配器 getter 被调用时的失败形态与此前一致（域缺失即抛错，属既有死代码路径）；
// 真实 action 落地时在此聚合导出。
export const i_testingActions = {};



