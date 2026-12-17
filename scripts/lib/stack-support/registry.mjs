// 内置语言登记表（REQ-20261218-002 SPEC-05 / SPEC-06）：栈目录根部的语言登记表——数组每项
// { language, files }，language 为语言名（js / ts / swift），files 为该语言登记的栈文件类型名
//（如 package-info / code-parser）。语言登记进这张表即纳入契约测试验收。
// 本单只搭骨架，内置表为空数组；各语言的栈文件由后续接入条目（REQ-20261218-003 ～ 007）登记。
export const LANGUAGES = [];
