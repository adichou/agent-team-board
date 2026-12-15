// REQ-20261215-002 Swift 关联用例的运行装配（纯函数，无外部依赖）。
// code-ref-swift 引用块登记的是「测试文件 + 方法」，运行时据此构造 swift test --filter 命令：
//   · 测试目标名从文件路径推导——SwiftPM 缺省约定 Tests/<Target>/<File>.swift；任务设置
//     testing.testDirs 声明了测试目录时以声明为准（目录下第一段即目标名，文件直接位于
//     声明目录时无目标段）。
//   · 过滤表达式以测试目标限定（Target/method，正则字面量转义），不同目标的同名方法
//     得到互不相同的表达式，同名方法不混淆、不合并（SPEC-02-2）。
//   · 执行记录判定沿用看板对 swift test 输出的既有识别口径（与 confirm-store 一致）：
//     `✔ 用例行` / `✘ 用例行`，行内含登记方法名才算该方法确实被执行（SPEC-02-3）。

// 内部：包内协作——从测试文件路径推导 Swift 测试目标名；推导不出返回 null（过滤表达式
// 退化为仅方法名）。testDirs 为任务设置 testing.testDirs 声明的测试目录（仓库根相对路径）。
export function i_swiftTestTargetOf(relPath, testDirs = []) {
  const norm = String(relPath ?? '').replace(/\\/g, '/');
  for (const dir of Array.isArray(testDirs) ? testDirs : []) {
    const prefix = `${String(dir ?? '').replace(/\\/g, '/').replace(/\/+$/, '')}/`;
    if (!norm.startsWith(prefix)) continue;
    const seg = norm.slice(prefix.length).split('/')[0];
    return seg && !seg.endsWith('.swift') ? seg : null;
  }
  const m = /^Tests\/([^/]+)\//.exec(norm); // SwiftPM 缺省测试目录约定
  return m ? m[1] : null;
}

// 内部：包内协作——.swift 文件是否位于测试目录（登记检查判定 Swift 测试文件用）：
// 任务设置 testing.testDirs 声明的目录，或 SwiftPM 缺省约定目录 Tests/。
export function i_isSwiftTestFilePath(relPath, testDirs = []) {
  const norm = String(relPath ?? '').replace(/\\/g, '/');
  if (!/\.swift$/i.test(norm)) return false;
  if (norm.startsWith('Tests/')) return true;
  return (Array.isArray(testDirs) ? testDirs : []).some((dir) => {
    const prefix = `${String(dir ?? '').replace(/\\/g, '/').replace(/\/+$/, '')}/`;
    return norm.startsWith(prefix);
  });
}

// 内部：包内协作——swift test --filter 的过滤表达式（正则）：以测试目标限定并转义字面量，
// 多个方法合并为一条表达式（每个测试目标一条命令）。
export function i_swiftFilterExpr(target, methods) {
  const parts = [...methods].map((method) => `${target ? `${target}/` : ''}${method}`.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  return `^(?:${parts.join('|')})$`;
}

// 内部：包内协作——swift test 输出里有没有该方法的执行记录（✔ / ✘ 用例行且行内含方法名）。
export function i_swiftCaseExecuted(output, method) {
  return String(output ?? '').split('\n').some((line) => /^\s*[✔✘]\s+/.test(line) && line.includes(method));
}
