// REQ-20261218-004 Swift 栈 code-parser：测试源码的统一用例定位合同（SPEC-01）。
// 导出 i_version、i_locate(source, method)、i_listMethods(source)、i_extensions()（模块导出统一
// i_ 前缀，REQ-20261218-011；lang-router.mjs 静态导入后在栈对象上装配为裸名方法）：
//   - extensions：Swift 测试文件扩展名（.swift）；
//   - locate：注释与字符串感知的结构掩码扫描 + 括号深度配对（Swift 块注释支持嵌套、三引号
//     字符串按整体跳过）；目标必须唯一，0 个报「未找到方法」、多个报「方法不唯一」；成功返回
//     ok 与 start / end 偏移（切片自声明所在行首到方法体闭花括号，展示型——Swift 方法无需
//     Node test()/it() 注册形态，caseName 恒 null、runnable 恒 false）；
//   - listMethods：func 声明中方法名以 test 开头（XCTest 与 Swift Testing 惯例）或紧邻上一非空
//     行以 @Test 属性开头的方法名；辅助方法不列入；同一方法只出现一次。
// 本文件是栈目录契约文件（lang-router.mjs 静态导入，调用方经路由取栈对象使用，不直接导入本
// 文件），保持无副作用、无文件访问。
import { i_maskStructure, i_scanDeclarations } from '../../code-scan.mjs';

export const i_version = 1;

export function i_extensions() {
  return ['.swift'];
}

// locate 主实现：返回 { ok, start, end, caseName, runnable, comments } 或 { ok:false, error }。
export function i_locate(source, method) {
  const comments = [];
  const masked = i_maskStructure(String(source ?? ''), comments, 'swift');
  const found = i_scanDeclarations(masked, method, true);
  if (!found.length) return { ok: false, error: `未找到方法：${method}` };
  if (found.length > 1) return { ok: false, error: `方法不唯一：${method}（${found.length} 处）` };
  return { ok: true, start: found[0].start, end: found[0].end, caseName: null, runnable: false, comments };
}

// Swift 测试方法名清单（方法名以 test 开头，或紧邻上一非空行以 @Test 属性开头）；解析恒成功
//（结构扫描无语法解析失败路径）。
export function i_listMethods(source) {
  const masked = i_maskStructure(String(source ?? ''), [], 'swift');
  const lines = masked.split('\n');
  const methods = [];
  for (let i = 0; i < lines.length; i++) {
    const m = /\bfunc\s+([A-Za-z_$][A-Za-z0-9_$]*)\s*\(/.exec(lines[i]);
    if (!m) continue;
    const name = m[1];
    let isTest = /^test/.test(name);
    if (!isTest) {
      for (let j = i - 1; j >= 0 && i - j <= 4; j--) {
        const prev = lines[j].trim();
        if (!prev) continue;
        if (prev.startsWith('@Test')) isTest = true;
        break;
      }
    }
    if (isTest && !methods.includes(name)) methods.push(name);
  }
  return methods;
}
