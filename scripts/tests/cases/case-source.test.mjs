// REQ-20261107-001 测试用例页签服务端契约单测：case-source 方法源码解析（espree AST + Java/Swift
// 结构扫描）、case-run 单用例真实运行与 TAP 判定、case-routes 路由合同。套件内以 istanbul 插桩
// 执行三份生产源码并断言分支覆盖 100% 与 SHA-256 一致（REQ-20261021-011 套件内自证口径）。
// 插桩产物写入 coverage/cases-cov/（git 忽略，lint 分区忽略）。
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { createInstrumenter } from 'istanbul-lib-instrument';

const REPO_ROOT = fileURLToPath(new URL('../../..', import.meta.url));
const COV_DIR = path.join(REPO_ROOT, 'coverage', 'cases-cov');
const SOURCE_FILES = [
  'scripts/lib/case-source.mjs',
  'scripts/lib/case-run.mjs',
  'scripts/lib/case-routes.mjs',
];
const sha256 = (text) => createHash('sha256').update(text).digest('hex');

// ---------- 引导：插桩写入 → 导入插桩副本（同目录平铺，互相引用命中插桩版） ----------
rmSync(COV_DIR, { recursive: true, force: true });
mkdirSync(COV_DIR, { recursive: true });
const sourceShaBefore = {};
for (const rel of SOURCE_FILES) {
  const abs = path.join(REPO_ROOT, rel);
  const source = readFileSync(abs, 'utf8');
  sourceShaBefore[rel] = sha256(source);
  const instrumented = new createInstrumenter({ esModules: true, compact: false }).instrumentSync(source, abs);
  writeFileSync(path.join(COV_DIR, path.basename(rel)), instrumented);
}
const caseSource = await import('../../../coverage/cases-cov/case-source.mjs');
const caseRun = await import('../../../coverage/cases-cov/case-run.mjs');
const caseRoutes = await import('../../../coverage/cases-cov/case-routes.mjs');

// ---------- 夹具：真实临时项目根 ----------
function makeProject() {
  const root = mkdtempSync(path.join(tmpdir(), 'atb-case-'));
  const src = path.join(root, 'scripts', 'tests');
  mkdirSync(src, { recursive: true });
  return { root, src, cleanup: () => rmSync(root, { recursive: true, force: true }) };
}

const JS_TEST_FILE = [
  '// 文件头注释：不属于任何方法',
  'import { test } from "node:test";',
  'import assert from "node:assert/strict";',
  '',
  '/**',
  ' * 目标：定位准确',
  ' * 场景：具名回调（自动）',
  ' */',
  'test("受管源码均进入检查", function testManagedFilesAreChecked() {',
  '  // 输入：一个断言',
  '  assert.ok(true, "预期 1：通过");',
  '});',
  '',
  'test("相近用例", function testManagedFilesAreCheckedNearby() {',
  '  assert.ok(true, "预期 1：相近名不误选");',
  '});',
  '',
  '/**',
  ' * 普通函数的紧邻注释',
  ' */',
  'function f_helper(value) {',
  '  return value + 1;',
  '}',
  '',
].join('\n');

/** 场景：JS 具名 test() 回调按 AST 唯一定位并返回紧邻注释、完整注册语句与实际用例名。
 * 单号：REQ-20261107-001。 */
test('case-source 定位 JS 具名测试回调', () => {
  // 输入：含具名 test() 回调、相近名回调与普通函数的测试文件；method 指向具名回调
  const p = makeProject();
  try {
    const file = path.join('scripts', 'tests', 'sample.test.mjs');
    writeFileSync(path.join(p.root, file), JS_TEST_FILE);
    // 预期 1：解析成功，code 含紧邻注释与完整注册语句，caseName 取首参字符串且 runnable
    const r = caseSource.resolveCaseRef({ root: p.root, path: file, method: 'testManagedFilesAreChecked', lang: 'js' });
    assert.equal(r.ok, true, `解析应成功：${JSON.stringify(r)}`);
    assert.equal(r.caseName, '受管源码均进入检查', '实际用例名应取 test() 首参字符串，不得用方法标识符冒充');
    assert.equal(r.runnable, true, '具名 test() 回调应可运行');
    assert.match(r.code, /目标：定位准确/, 'code 应含紧邻方法级注释');
    assert.match(r.code, /^\/\*\*[\s\S]*test\("受管源码均进入检查", function testManagedFilesAreChecked\(\) \{[\s\S]*\}\);$/m, 'code 应为注释 + 完整注册语句');
    assert.ok(!r.code.includes('testManagedFilesAreCheckedNearby') && !r.code.includes('f_helper'), '不得串入相邻方法');
    // 预期 2：普通函数同样唯一定位且无 caseName；相近名回调按全名唯一定位不误选
    const fn = caseSource.resolveCaseRef({ root: p.root, path: file, method: 'f_helper', lang: 'js' });
    assert.equal(fn.ok, true, '普通函数应解析成功');
    assert.equal(fn.runnable, false, '普通函数不应提供运行能力');
    assert.equal(fn.caseName, null, '普通函数无实际用例名');
    assert.match(fn.code, /普通函数的紧邻注释/, '普通函数也应带紧邻注释');
    const near = caseSource.resolveCaseRef({ root: p.root, path: file, method: 'testManagedFilesAreCheckedNearby', lang: 'js' });
    assert.equal(near.ok, true, '相近名回调应按全名唯一定位');
    assert.equal(near.caseName, '相近用例', '相近名不应误取其他用例名');
  } finally { p.cleanup(); }
});

/** 场景：JS 函数声明、类方法与字段、对象方法、变量绑定、it() 注册多形态定位；缺失与同名歧义报错。
 * 单号：REQ-20261107-001。 */
test('case-source JS 多形态定位与唯一性强制', () => {
  // 输入：文件内同名调用 obj.runCase(...)、字符串与注释中的伪声明，以及 runCase 的函数声明；
  // 对照文件含多处同名定义；再对照多形态文件逐一定位
  const p = makeProject();
  try {
    const unique = path.join('scripts', 'tests', 'unique.mjs');
    writeFileSync(path.join(p.root, unique), [
      'const text = "function runCase() { /* 字符串内伪声明 */ }";',
      '// function runCase() { 注释内伪声明 }',
      'export function runCase(input) {',
      '  return obj.runCase(input); // 调用不作为候选',
      '}',
    ].join('\n'));
    // 预期 1：声明唯一定位；字符串/注释伪声明与调用不作为候选
    const r = caseSource.resolveCaseRef({ root: p.root, path: unique, method: 'runCase', lang: 'js' });
    assert.equal(r.ok, true, `声明应唯一定位：${JSON.stringify(r)}`);
    assert.match(r.code, /function runCase\(input\)/, 'code 应为真实声明');
    assert.ok(!r.code.includes('字符串内伪声明'), '字符串内伪声明不得进入候选');
    // 输入：同一文件存在函数声明、对象方法与类方法三处同名定义
    const dup = path.join('scripts', 'tests', 'dup.mjs');
    writeFileSync(path.join(p.root, dup), [
      'const holder = { twice() { return 1; } };',
      'class Service { twice() { return 2; } }',
      'export function twice(v) { return v; }',
    ].join('\n'));
    const ambiguous = caseSource.resolveCaseRef({ root: p.root, path: dup, method: 'twice', lang: 'js' });
    assert.equal(ambiguous.ok, false, '同名多处应报错');
    assert.match(ambiguous.error, /不唯一/, '歧义错误应说明不唯一');
    // 输入：多形态文件（类字段箭头、存取器、字符串键方法、私有方法、计算键、it 注册、非函数绑定）
    const multi = path.join('scripts', 'tests', 'multi.mjs');
    writeFileSync(path.join(p.root, multi), [
      'import { it } from "node:test";',
      'export function plain(v) { return v; }',
      'const arrow = (v) => v;',
      'const notFn = 7;',
      'class Service {',
      '  run() { return 1; }',
      '  build = () => 2;',
      '  get dbl() { return 4; }',
      '  #hidden() { return 9; }',
      '}',
      'const obj = {',
      '  method() { return 3; },',
      '  fn: function named() { return 5; },',
      '  "quoted"() { return 6; },',
      '  ["skip" + 1]() { return 7; },',
      '};',
      'it("迭代用例", function itCase() {});',
      'test("匿名注册", function elsewhere() {});',
    ].join('\n'));
    const expectOk = ['plain', 'arrow', 'run', 'build', 'dbl', 'method', 'fn', 'quoted', 'itCase'];
    for (const name of expectOk) {
      const one = caseSource.resolveCaseRef({ root: p.root, path: multi, method: name, lang: 'js' });
      assert.equal(one.ok, true, `${name} 应唯一定位：${JSON.stringify(one)}`);
    }
    assert.equal(caseSource.resolveCaseRef({ root: p.root, path: multi, method: 'itCase', lang: 'js' }).runnable, true, 'it() 具名注册同样可运行');
    // 预期 2：缺失方法、非函数绑定与语法错误分别报「未找到」与「解析失败」
    const missing = caseSource.resolveCaseRef({ root: p.root, path: unique, method: 'nope', lang: 'js' });
    assert.equal(missing.ok, false, '缺失应报错');
    assert.match(missing.error, /未找到方法/, '缺失错误应说明未找到');
    const notFunction = caseSource.resolveCaseRef({ root: p.root, path: multi, method: 'notFn', lang: 'js' });
    assert.match(notFunction.error, /未找到方法/, '非函数绑定不作为候选');
    const brokenFile = path.join('scripts', 'tests', 'broken.mjs');
    writeFileSync(path.join(p.root, brokenFile), 'function {{{ 残源码');
    const broken = caseSource.resolveCaseRef({ root: p.root, path: brokenFile, method: 'x', lang: 'js' });
    assert.equal(broken.ok, false, '语法错误应报错');
    assert.match(broken.error, /源码解析失败/, '语法错误应说明解析失败');
    // 输入：单行文件（行索引零迭代路径）
    const single = path.join('scripts', 'tests', 'single.mjs');
    writeFileSync(path.join(p.root, single), 'const q = () => 1;');
    const oneLiner = caseSource.resolveCaseRef({ root: p.root, path: single, method: 'q', lang: 'js' });
    assert.equal(oneLiner.ok, true, '单行文件应解析成功');
  } finally { p.cleanup(); }
});

/** 场景：case-source 输入守卫——语言白名单、路径越界、文件缺失与扩展名匹配。
 * 单号：REQ-20261107-001。 */
test('case-source 输入守卫与路径边界', () => {
  // 输入：项目根外文件、不存在文件、目录目标、超限文件与语言/扩展名不符组合
  const p = makeProject();
  try {
    const inside = path.join('scripts', 'tests', 'a.mjs');
    writeFileSync(path.join(p.root, inside), 'export const a = 1;\n');
    // 预期 1：非法语言、空/非字符串 path/method、绝对路径、.. 段与越界路径均拒绝
    assert.equal(caseSource.resolveCaseRef({ root: p.root, path: inside, method: 'a', lang: 'python' }).ok, false, '不支持的语言应拒绝');
    assert.equal(caseSource.resolveCaseRef({ root: p.root, path: '', method: 'a', lang: 'js' }).ok, false, '空 path 应拒绝');
    assert.equal(caseSource.resolveCaseRef({ root: p.root, path: null, method: 'a', lang: 'js' }).ok, false, '非字符串 path 应拒绝');
    assert.equal(caseSource.resolveCaseRef({ root: p.root, path: inside, method: '', lang: 'js' }).ok, false, '空 method 应拒绝');
    assert.equal(caseSource.resolveCaseRef({ root: p.root, path: inside, method: null, lang: 'js' }).ok, false, '非字符串 method 应拒绝');
    assert.equal(caseSource.resolveCaseRef({ root: p.root, path: '/etc/passwd', method: 'a', lang: 'js' }).ok, false, '绝对路径应拒绝');
    assert.equal(caseSource.resolveCaseRef({ root: p.root, path: '../outside.mjs', method: 'a', lang: 'js' }).ok, false, '.. 段应拒绝');
    writeFileSync(path.join(p.root, 'outside.mjs'), 'export const b = 1;\n');
    assert.equal(caseSource.resolveCaseRef({ root: p.root, path: 'outside.mjs', method: 'b', lang: 'js' }).ok, false, '根内文件应可解析');
    assert.equal(caseSource.resolveCaseRef({ root: `${p.root}${path.sep}`, path: 'outside.mjs', method: 'b', lang: 'js' }).ok, false, '根路径带尾分隔符同口径');
    // 预期 2：缺失/目录/超限/不可读/扩展名不符均报错且信息可理解
    assert.match(caseSource.resolveCaseRef({ root: p.root, path: 'scripts/tests/missing.mjs', method: 'a', lang: 'js' }).error, /未找到文件/, '缺失文件应报未找到');
    assert.match(caseSource.resolveCaseRef({ root: p.root, path: 'scripts/tests', method: 'a', lang: 'js' }).error, /不是常规文件/, '目录目标应报错');
    writeFileSync(path.join(p.root, 'big.mjs'), 'x'.repeat(2 * 1024 * 1024 + 1));
    assert.match(caseSource.resolveCaseRef({ root: p.root, path: 'big.mjs', method: 'x', lang: 'js' }).error, /2MB/, '超限文件应报错');
    const locked = path.join(p.root, 'locked.mjs');
    writeFileSync(locked, 'export const c = 1;\n');
    chmodSync(locked, 0o000);
    assert.match(caseSource.resolveCaseRef({ root: p.root, path: 'locked.mjs', method: 'c', lang: 'js' }).error, /不可读/, '无权限文件应报不可读');
    chmodSync(locked, 0o644);
    assert.match(caseSource.resolveCaseRef({ root: p.root, path: 'scripts/tests/a.mjs', method: 'a', lang: 'java' }).error, /扩展名与语言不符/, '扩展名与语言不符应报错');
  } finally { p.cleanup(); }
});

/** 场景：JS 方法前增删代码行后仍定位同一方法且注释随声明移动。
 * 单号：REQ-20261107-001。 */
test('case-source 方法位移后定位跟随当前源码', () => {
  // 输入：同一方法在文件头部与插入 10 行注释后的两个版本
  const p = makeProject();
  try {
    const file = path.join('scripts', 'tests', 'shift.mjs');
    const before = ['/** 方法注释 */', 'function target() {', '  return 1;', '}', ''].join('\n');
    writeFileSync(path.join(p.root, file), before);
    const first = caseSource.resolveCaseRef({ root: p.root, path: file, method: 'target', lang: 'js' });
    assert.equal(first.ok, true, '插入前应解析成功');
    writeFileSync(path.join(p.root, file), `${'// 预置占位行\n'.repeat(10)}${before}`);
    const second = caseSource.resolveCaseRef({ root: p.root, path: file, method: 'target', lang: 'js' });
    // 预期 1：文档引用不变仍定位同一方法，code 含注释且不因行号位移失效
    assert.equal(second.ok, true, '插入行后应仍解析成功');
    assert.equal(second.code, first.code, '方法位移后解析内容应与原文一致');
    assert.match(second.code, /方法注释[\s\S]*function target\(\)/, '注释与方法应一体返回');
  } finally { p.cleanup(); }
});

/** 场景：Java 与 Swift 方法经结构扫描唯一定位，含注释与完整方法体；歧义与缺失报错。
 * 单号：REQ-20261107-001。 */
test('case-source Java 与 Swift 结构定位', () => {
  // 输入：Java 类（字符串/注释内含同名、调用形态）与 Swift 结构体（含插值字符串与嵌套块注释）
  const p = makeProject();
  try {
    const java = path.join('src', 'ExampleTest.java');
    mkdirSync(path.join(p.root, 'src'), { recursive: true });
    writeFileSync(path.join(p.root, java), [
      'public class ExampleTest {',
      '  // 调用形态 service.testSave(x) 不作为候选',
      '  void run() { service.testSave(1); System.out.println("testSave 伪声明"); }',
      '',
      '  /** 保存用例：唯一目标 */',
      '  public void testSave() {',
      '    doSave("name with \\" quote");',
      '  }',
      '',
      '  void helper() {}',
      '}',
      '',
    ].join('\n'));
    // 预期 1：Java 方法唯一定位，code 含注释与完整方法体，调用与字符串伪声明不入候选
    const j = caseSource.resolveCaseRef({ root: p.root, path: java, method: 'testSave', lang: 'java' });
    assert.equal(j.ok, true, `Java 应解析成功：${JSON.stringify(j)}`);
    assert.match(j.code, /保存用例：唯一目标[\s\S]*public void testSave\(\) \{[\s\S]*\n  \}/, 'Java code 应为注释 + 完整方法');
    assert.ok(!j.code.includes('伪声明'), 'Java 字符串/调用伪声明不得进入候选');
    assert.match(caseSource.resolveCaseRef({ root: p.root, path: java, method: 'missing', lang: 'java' }).error, /未找到方法/, 'Java 缺失应报错');
    // 输入：Java 同名重载两处
    writeFileSync(path.join(p.root, java), [
      'public class ExampleTest {',
      '  public void testSave() {}',
      '  public void testSave(int x) {}',
      '}',
      '',
    ].join('\n'));
    const dup = caseSource.resolveCaseRef({ root: p.root, path: java, method: 'testSave', lang: 'java' });
    assert.equal(dup.ok, false, 'Java 重载应报歧义');
    assert.match(dup.error, /不唯一/, 'Java 歧义错误应说明不唯一');
    // 预期 2：Swift func 唯一定位，插值字符串与嵌套注释不影响定位
    const swift = path.join('Tests', 'ExampleTests.swift');
    mkdirSync(path.join(p.root, 'Tests'), { recursive: true });
    writeFileSync(path.join(p.root, swift), [
      'class ExampleTests {',
      '  /* 块注释 testSave 伪声明 /* 嵌套 */ 仍在注释内 */',
      '  let label = "func testSave() 伪声明 \\(1 + 1)"',
      '',
      '  /// 保存用例：唯一目标',
      '  func testSave() {',
      '    print("done")',
      '  }',
      '',
      '  func helper() {}',
      '}',
      '',
    ].join('\n'));
    const s = caseSource.resolveCaseRef({ root: p.root, path: swift, method: 'testSave', lang: 'swift' });
    assert.equal(s.ok, true, `Swift 应解析成功：${JSON.stringify(s)}`);
    assert.match(s.code, /保存用例：唯一目标[\s\S]*func testSave\(\) \{[\s\S]*\n  \}/, 'Swift code 应为注释 + 完整方法');
    assert.ok(!s.code.includes('伪声明'), 'Swift 字符串/注释伪声明不得进入候选');
    assert.match(caseSource.resolveCaseRef({ root: p.root, path: swift, method: 'missing', lang: 'swift' }).error, /未找到方法/, 'Swift 缺失应报错');
    // 输入：Java 跨行块注释、调用点形态、new 匿名类形态、行尾注释、截断文件（无闭括号/无方法体/抽象方法）
    writeFileSync(path.join(p.root, java), [
      'public class ExampleTest {',
      '  /* 跨行块注释',
      '     testSave 伪声明仍在注释内 */',
      '  Object factory() { return new Thing() { public void inner() {} }; }',
      '  void caller() { handle(testSave(1)); } // 行尾备注',
      '  public void plainTarget() {}',
      '',
      '  /** 目标注释 */',
      '  public void testSave() {}',
      '',
      '  abstract void pending();',
      '',
      '  void truncated(',
    ].join('\n'));
    const jTarget = caseSource.resolveCaseRef({ root: p.root, path: java, method: 'testSave', lang: 'java' });
    assert.equal(jTarget.ok, true, '跨行块注释后仍应唯一定位');
    assert.match(jTarget.code, /目标注释[\s\S]*public void testSave\(\) \{\}/, '行尾备注不得替代紧邻方法级注释');
    const jPlain = caseSource.resolveCaseRef({ root: p.root, path: java, method: 'plainTarget', lang: 'java' });
    assert.equal(jPlain.ok, true, '调用点形态不阻断后续方法定位');
    assert.ok(!jPlain.code.includes('行尾备注'), '非行首的行尾备注不得作为紧邻注释入选');
    assert.match(caseSource.resolveCaseRef({ root: p.root, path: java, method: 'Thing', lang: 'java' }).error, /未找到方法/, 'new 构造不作为方法候选');
    assert.match(caseSource.resolveCaseRef({ root: p.root, path: java, method: 'pending', lang: 'java' }).error, /未找到方法/, '无方法体的抽象声明不作为候选');
    assert.match(caseSource.resolveCaseRef({ root: p.root, path: java, method: 'truncated', lang: 'java' }).error, /未找到方法/, '无闭括号的截断声明不作为候选');
    assert.equal(caseSource.resolveCaseRef({ root: p.root, path: java, method: 'factory', lang: 'java' }).ok, true, 'new 匿名类体内的方法不影响宿主定位');
    // 输入：Swift 三引号多行字符串（内含换行与伪声明）与截断声明
    writeFileSync(path.join(p.root, swift), [
      'class Doc {',
      '  let doc = """',
      '  func fake() {}',
      '  """',
      '',
      '  /// 目标',
      '  func real() { print(1) }',
      '',
      '  func ghost',
      '}',
      '',
    ].join('\n'));
    const doc = caseSource.resolveCaseRef({ root: p.root, path: swift, method: 'real', lang: 'swift' });
    assert.equal(doc.ok, true, `三引号字符串不影响定位：${JSON.stringify(doc)}`);
    assert.ok(!doc.code.includes('fake'), '三引号字符串内容不得进入候选');
    assert.match(doc.code, /目标[\s\S]*func real\(\)/, 'Swift 目标方法应含紧邻注释');
    assert.match(caseSource.resolveCaseRef({ root: p.root, path: swift, method: 'ghost', lang: 'swift' }).error, /未找到方法/, '无参数表的截断声明不作为候选');
    // 输入：Java 方法体括号不配对（截断）与续行字符串
    writeFileSync(path.join(p.root, java), [
      'public class Broken {',
      '  void half() {',
      '  String cont = "第一行\\',
      '第二行";',
    ].join('\n'));
    assert.match(caseSource.resolveCaseRef({ root: p.root, path: java, method: 'half', lang: 'java' }).error, /未找到方法/, '括号不配对与续行字符串应安全拒绝');
  } finally { p.cleanup(); }
});

/** 场景：case-run 真实运行通过用例并按 TAP 精确判定成功。
 * 单号：REQ-20261107-001。 */
test('case-run 通过用例真实运行判定成功', async () => {
  // 输入：真实临时项目内的测试文件（一个通过用例与一个相近名用例）
  const p = makeProject();
  try {
    const file = path.join('scripts', 'tests', 'pass.test.mjs');
    writeFileSync(path.join(p.root, file), [
      'import { test } from "node:test";',
      'import assert from "node:assert/strict";',
      'test("通过用例", function passCase() { assert.ok(true, "预期 1：通过"); });',
      'test("通过用例扩展", function passCaseExtended() { assert.ok(true, "预期 1：相近名"); });',
      '',
    ].join('\n'));
    // 预期 1：exit 0 且顶层 ok 行与用例名精确相等 → passed；相近名未运行
    const r = await caseRun.runCase({ root: p.root, path: file, method: 'passCase' });
    assert.equal(r.ok, true, `运行应成功发起：${JSON.stringify(r)}`);
    assert.equal(r.passed, true, `真实通过应判定成功：${JSON.stringify(r)}`);
    assert.equal(r.exitCode, 0, '通过运行退出码应为 0');
    assert.equal(r.caseName, '通过用例', '实际用例名应来自源码解析');
    assert.match(r.command, /^node --test --test-name-pattern \^通过用例\$ .*pass\.test\.mjs$/, '命令形态应为 node --test + 精确转义模式 + 测试文件');
    assert.match(r.stdout, /ok 1 - 通过用例/, 'stdout 应含目标 ok 行');
  } finally { p.cleanup(); }
});

/** 场景：失败、未匹配、skip/todo 与模块加载失败均不得判定成功。
 * 单号：REQ-20261107-001。 */
test('case-run 非有效通过均判定失败', async () => {
  // 输入：断言失败用例、无匹配模式（方法与注册名不一致）、skip 与 todo 用例、模块加载即失败文件
  const p = makeProject();
  try {
    const failFile = path.join('scripts', 'tests', 'fail.test.mjs');
    writeFileSync(path.join(p.root, failFile), [
      'import { test } from "node:test";',
      'import assert from "node:assert/strict";',
      'test("失败用例", function failCase() { assert.equal(1, 2, "断言失败说明"); });',
      '',
    ].join('\n'));
    // 预期 1：断言失败 → passed=false，exitCode 非 0，输出含失败说明
    const fail = await caseRun.runCase({ root: p.root, path: failFile, method: 'failCase' });
    assert.equal(fail.passed, false, '断言失败不得显示成功');
    assert.notEqual(fail.exitCode, 0, '失败运行退出码非 0');
    assert.match(fail.stdout + fail.stderr, /断言失败说明/, '失败详情应随输出返回');
    // 输入：注册用例名与引用方法不一致（解析成功但模式无命中）
    const stale = path.join('scripts', 'tests', 'stale.test.mjs');
    writeFileSync(path.join(p.root, stale), [
      'import { test } from "node:test";',
      'import assert from "node:assert/strict";',
      'test("现在的名字", function oldName() { assert.ok(true, "预期 1：不应被运行"); });',
      '',
    ].join('\n'));
    const nomatch = await caseRun.runCase({ root: p.root, path: stale, method: 'ghostCase' });
    assert.equal(nomatch.ok, false, '方法不存在应解析失败不误跑');
    // 输入：skip 与 todo 用例（解析名存在但未形成有效通过）
    const skipFile = path.join('scripts', 'tests', 'skip.test.mjs');
    writeFileSync(path.join(p.root, skipFile), [
      'import { test } from "node:test";',
      'import assert from "node:assert/strict";',
      'test("跳过用例", { skip: true }, function skipCase() { assert.ok(true, "预期 1：跳过"); });',
      'test("待办用例", { todo: true }, function todoCase() { assert.ok(true, "预期 1：待办"); });',
      '',
    ].join('\n'));
    const skip = await caseRun.runCase({ root: p.root, path: skipFile, method: 'skipCase' });
    assert.equal(skip.passed, false, 'skip 不得判定成功');
    const todo = await caseRun.runCase({ root: p.root, path: skipFile, method: 'todoCase' });
    // 预期 2：模块加载失败文件 → 无有效 ok 行，passed=false 且带错误输出
    assert.equal(todo.passed, false, 'todo 不得判定成功');
    const loadFile = path.join('scripts', 'tests', 'loadfail.test.mjs');
    writeFileSync(path.join(p.root, loadFile), [
      'import { test } from "node:test";',
      'import "./不存在的依赖模块.mjs";',
      'test("占位", function holderCase() {});',
      '',
    ].join('\n'));
    const loadFail = await caseRun.runCase({ root: p.root, path: loadFile, method: 'holderCase' });
    assert.ok(loadFail.ok, '加载失败仍应有结构化结果');
    assert.equal(loadFail.passed, false, '未形成有效通过不得显示成功');
    assert.match(loadFail.stdout + loadFail.stderr, /Cannot find module|ERR_MODULE_NOT_FOUND/, '加载失败原因应随输出返回');
  } finally { p.cleanup(); }
});

/** 场景：用例名含正则特殊字符与 TAP 转义字符时精确匹配不误跑；普通方法拒绝运行。
 * 单号：REQ-20261107-001。 */
test('case-run 特殊字符精确匹配与非用例方法拒绝', async () => {
  // 输入：名称含 ( ) [ ] . * # \ 的用例及相近名用例；对照普通函数
  const p = makeProject();
  try {
    const file = path.join('scripts', 'tests', 'special.test.mjs');
    writeFileSync(path.join(p.root, file), [
      'import { test } from "node:test";',
      'import assert from "node:assert/strict";',
      'test("边界(1+1)*[x]#y\\\\z", function specialCase() { assert.ok(true, "预期 1：特殊名通过"); });',
      'test("边界(1+1)*[x]#y\\\\z2", function nearbyCase() { assert.ok(true, "预期 1：相近名") })',
      'function helperCase() { return 1; }',
      '',
    ].join('\n'));
    // 预期 1：特殊字符用例按转义模式精确命中自身，相近名不被运行
    const r = await caseRun.runCase({ root: p.root, path: file, method: 'specialCase' });
    assert.equal(r.passed, true, `特殊字符用例应精确命中并通过：${JSON.stringify(r)}`);
    assert.ok(r.stdout.includes('ok 1 - 边界(1+1)*[x]\\#y\\\\z'), 'stdout 应含 TAP 转义形态的用例名');
    assert.ok(!r.stdout.includes('specialCase'), '模式不得用方法标识符冒充用例名');
    const nearby = caseSource.resolveCaseRef({ root: p.root, path: file, method: 'nearbyCase', lang: 'js' });
    assert.equal(nearby.ok, true, '无分号注册语句也应解析成功');
    assert.equal(nearby.caseName, '边界(1+1)*[x]#y\\z2', '无分号注册语句同样取首参用例名');
    // 预期 2：普通函数解析成功但无可运行用例 → 拒绝执行
    const plain = await caseRun.runCase({ root: p.root, path: file, method: 'helperCase' });
    assert.equal(plain.ok, false, '普通函数应拒绝运行');
    assert.match(plain.error, /无法对应/, '拒绝信息应说明无法对应 Node 用例');
  } finally { p.cleanup(); }
});

/** 场景：命令启动失败（异步 error、同步抛出）与超时按失败反馈且不显示成功。
 * 单号：REQ-20261107-001。 */
test('case-run 启动失败与超时分支', async () => {
  // 输入：注入立即报错与同步抛出的 spawn 替身；注入不退出的 spawn 替身并手动触发极短超时
  const p = makeProject();
  try {
    const file = path.join('scripts', 'tests', 'ok.test.mjs');
    writeFileSync(path.join(p.root, file), [
      'import { test } from "node:test";',
      'test("通过用例", function okCase() {});',
      '',
    ].join('\n'));
    // 预期 1：spawn error 事件与同步抛出 → passed=false 且 spawnError 说明启动失败
    const spawnFail = { on(event, handler) { if (event === 'error') handler(new Error('spawn node ENOENT')); }, kill() {} };
    const err = await caseRun.runCase({ root: p.root, path: file, method: 'okCase' }, { spawn: () => spawnFail });
    assert.equal(err.ok, true, '启动失败仍应返回结构化结果');
    assert.equal(err.passed, false, '启动失败不得显示成功');
    assert.match(err.spawnError, /ENOENT/, '结果应携带启动失败原因');
    const boom = () => { throw new Error('spawn 同步失败'); };
    const sync = await caseRun.runCase({ root: p.root, path: file, method: 'okCase' }, { spawn: boom });
    assert.equal(sync.passed, false, '同步抛出不得显示成功');
    assert.match(sync.spawnError, /同步失败/, '同步抛出应携带失败原因');
    const rawThrow = () => { throw '裸字符串失败'; };
    const raw = await caseRun.runCase({ root: p.root, path: file, method: 'okCase' }, { spawn: rawThrow });
    assert.match(raw.spawnError, /裸字符串失败/, '非 Error 抛出同样归入失败原因');
    const throwsOnKill = { on(event, handler) { this.handlers[event] = handler; }, handlers: {}, kill() { throw new Error('kill 失败'); }, stdout: { on() {} }, stderr: { on() {} } };
    const killFired = [];
    const killPromise = caseRun.runCase({ root: p.root, path: file, method: 'okCase' }, {
      spawn: () => throwsOnKill,
      timeoutMs: 10,
      timers: { set: (fn) => { killFired.push(fn); return killFired.length; }, clear: () => {} },
    });
    killFired[0]();
    const killed = await killPromise;
    assert.equal(killed.timedOut, true, 'kill 抛错不阻断超时收口');
    // 预期 2：超时强杀 → timedOut 且 passed=false
    const fired = [];
    const hanging = { on(event, handler) { this.handlers[event] = handler; }, handlers: {}, kill() { this.killed = true; this.handlers.close?.(null, 'SIGKILL'); }, stdout: { on() {} }, stderr: { on() {} } };
    const slowPromise = caseRun.runCase({ root: p.root, path: file, method: 'okCase' }, {
      spawn: () => hanging,
      timeoutMs: 10,
      timers: { set: (fn) => { fired.push(fn); return fired.length; }, clear: () => {} },
    });
    assert.equal(fired.length, 1, '超时定时器应在启动时注册');
    fired[0]();
    const slow = await slowPromise;
    assert.equal(slow.passed, false, '超时不得显示成功');
    assert.equal(slow.timedOut, true, '结果应标记超时');
    assert.equal(hanging.killed, true, '超时应强杀子进程');
  } finally { p.cleanup(); }
});

/** 场景：TAP 名称反转义还原 # 与 \ 字面量且未知转义保持原样。
 * 单号：REQ-20261107-001。 */
test('case-run TAP 名称反转义规则', () => {
  // 输入：TAP 转义形态的用例名（\\#、\\\\ 与普通文本混合）
  // 预期 1：\# 还原为 #，\\ 还原为 \，未知转义原样保留
  assert.equal(caseRun.unescapeTapName('名称\\#含井号\\\\反斜'), '名称#含井号\\反斜', 'TAP 转义应按单趟扫描还原');
  assert.equal(caseRun.unescapeTapName('普通名称'), '普通名称', '无转义名称应原样返回');
  assert.equal(caseRun.unescapeTapName('\\x保留'), '\\x保留', '未知转义不得误吞');
  // 预期 2：null/undefined 输入按空串处理
  assert.equal(caseRun.unescapeTapName(null), '', '空输入应返回空串');
});

/** 场景：公开纯函数 walkAstNodes 与 firstLine 的防御分支（合成节点直测）。
 * 单号：REQ-20261107-001。 */
test('walkAstNodes 与 firstLine 纯函数分支', () => {
  // 输入：含 null 数组项、非节点对象、元属性键与嵌套数组的合成 AST；多行与空错误文本
  const visited = [];
  caseSource.walkAstNodes({
    type: 'Program',
    loc: { type: 'shouldSkip' },
    range: [0, 1],
    regex: { pattern: 'x' },
    empty: null,
    direct: { type: 'Direct' },
    body: [null, { nope: 1 }, { type: 'Identifier', name: 'a' }],
    meta: { type: 'Meta', nested: { type: 'Inner', deep: [{ type: 'Deep' }] } },
  }, (node) => visited.push(node.type));
  // 预期 1：仅真实 AST 节点入访，元属性与 null/无类型项跳过
  assert.deepEqual(visited, ['Program', 'Direct', 'Identifier', 'Meta', 'Inner', 'Deep'], '遍历应只含节点');
  // 预期 2：firstLine 取首行，无换行原样返回，null 归空串
  assert.equal(caseSource.firstLine('第一行\n第二行'), '第一行', '多行应取首行');
  assert.equal(caseSource.firstLine('单行'), '单行', '单行应原样返回');
  assert.equal(caseSource.firstLine(null), '', '空输入应返回空串');
});

/** 场景：case-routes 路由合同——参数守卫、未注册项目与成功载荷。
 * 单号：REQ-20261107-001。 */
test('case-routes 参数守卫与载荷', async () => {
  // 输入：临时注册表与项目根；缺失/非法参数请求与合法请求
  const p = makeProject();
  mkdirSync(path.join(p.root, 'agent-team-board', 'data'), { recursive: true });
  const registry = path.join(p.root, 'registry.json');
  writeFileSync(registry, JSON.stringify({ projects: [p.root], removed: [] }));
  process.env.ATB_REGISTRY = registry;
  try {
    const file = path.join('scripts', 'tests', 'route.test.mjs');
    writeFileSync(path.join(p.root, file), [
      'import { test } from "node:test";',
      'test("路由用例", function routeCase() {});',
      '',
    ].join('\n'));
    // 预期 1：缺参 / 未注册项目 / 未匹配路径 / 缺文件 / 注册表损坏按合同拒绝或放行
    const missing = await f_get('/api/testing/case-source', {});
    assert.equal(missing.code, 400, '缺少 project 应 400');
    assert.match(missing.body.error, /project/, '缺参错误应指明参数');
    const unregistered = await f_get('/api/testing/case-source', { project: '/no/such/root', path: file, method: 'routeCase', lang: 'js' });
    assert.equal(unregistered.code, 400, '未注册项目应 400');
    assert.match(unregistered.body.error, /未注册/, '未注册错误应可理解');
    assert.equal((await f_get('/api/other', { project: p.root })).handled, false, '未匹配路径应放行返回 false');
    const noParams = await f_get('/api/testing/case-source', { project: p.root });
    assert.match(noParams.body.error, /缺少 path\/method\/lang/, '缺 path/method/lang 应明确报错');
    const missingFile = await f_get('/api/testing/case-source', { project: p.root, path: 'scripts/tests/gone.mjs', method: 'x', lang: 'js' });
    assert.match(missingFile.body.error, /未找到文件/, '目标文件缺失应透出解析错误');
    writeFileSync(registry, '{broken');
    const broken = await f_get('/api/testing/case-source', { project: p.root, path: file, method: 'routeCase', lang: 'js' });
    assert.match(broken.body.error, /注册表不可读/, '注册表损坏应明确报错');
    writeFileSync(registry, JSON.stringify({ projects: [p.root, '/ghost/project'], removed: [] }));
    const ghost = await f_get('/api/testing/case-source', { project: '/ghost/project', path: file, method: 'routeCase', lang: 'js' });
    assert.equal(ghost.code, 400, '注册表内路径不可 realpath 应 400');
    // 预期 2：合法 case-source 返回解析载荷；case-run 返回真实运行结果载荷
    const ok = await f_get('/api/testing/case-source', { project: p.root, path: file, method: 'routeCase', lang: 'js' });
    assert.equal(ok.code, 200, '合法请求应 200');
    assert.equal(ok.body.ok, true, 'case-source 应返回解析载荷');
    assert.equal(ok.body.caseName, '路由用例', '载荷应含实际用例名');
    const run = await f_post('/api/testing/case-run', { project: p.root }, { path: file, method: 'routeCase' });
    assert.equal(run.code, 200, 'case-run 合法请求应 200');
    assert.equal(run.body.ok, true, 'case-run 应返回运行载荷');
    assert.equal(run.body.passed, true, '空断言用例真实通过应判定成功');
    assert.equal(run.body.caseName, '路由用例', '运行载荷应含实际用例名');
    // 预期 3：case-run 缺参 / 非法 body / 非用例方法按合同 400
    const noBody = await f_post('/api/testing/case-run', { project: p.root }, {});
    assert.match(noBody.body.error, /缺少 path\/method/, '缺 body 字段应明确报错');
    const badJson = await f_rawPost('/api/testing/case-run', { project: p.root }, 'not-json');
    assert.equal(badJson.code, 400, '非法 JSON body 应按合同 400');
    const plainFile = path.join('scripts', 'tests', 'plain.mjs');
    writeFileSync(path.join(p.root, plainFile), 'export function plainCase() { return 1; }\n');
    const notCase = await f_post('/api/testing/case-run', { project: p.root }, { path: plainFile, method: 'plainCase' });
    assert.equal(notCase.code, 400, '非用例方法应 400');
    assert.match(notCase.body.error, /无法对应/, '非用例方法错误应可理解');
    const errored = f_stubRes();
    await caseRoutes.handleCaseApiRoutes(f_errorReq('POST', '/api/testing/case-run?project=x'), errored, new URL('http://x/api/testing/case-run?project=x'), '/api/testing/case-run');
    assert.equal(errored.code, 400, '请求流错误应按合同 400 不挂起');
    const emptyBody = await f_rawPost('/api/testing/case-run', { project: p.root }, '');
    assert.match(emptyBody.body.error, /缺少 path\/method/, '空 body 按缺参处理');
    const emptyFields = await f_post('/api/testing/case-run', { project: p.root }, { path: '', method: '' });
    assert.match(emptyFields.body.error, /缺少 path\/method/, '空字段按缺参处理');
    assert.equal((await f_rawGet('/api/testing/case-source', { project: p.root })).handled, false, 'GET 之外的方法不匹配应放行');
    // 预期 4：未设 ATB_REGISTRY 时按 HOME 下的默认注册表路径解析
    const fakeHome = path.join(p.root, 'home');
    mkdirSync(path.join(fakeHome, '.agent-team-board'), { recursive: true });
    writeFileSync(path.join(fakeHome, '.agent-team-board', 'projects.json'), JSON.stringify({ projects: [p.root], removed: [] }));
    delete process.env.ATB_REGISTRY;
    const savedHome = process.env.HOME;
    process.env.HOME = fakeHome;
    try {
      const byDefault = await f_get('/api/testing/case-source', { project: p.root, path: file, method: 'routeCase', lang: 'js' });
      assert.equal(byDefault.code, 200, '默认注册表路径应命中已注册项目');
      assert.equal(byDefault.body.ok, true, '默认注册表解析应返回载荷');
    } finally {
      process.env.HOME = savedHome;
      process.env.ATB_REGISTRY = registry;
    }
    // 预期 5：注册表缺 projects 数组与查询对象异常均按合同 400
    writeFileSync(registry, JSON.stringify({ version: 1 }));
    const noProjects = await f_get('/api/testing/case-source', { project: p.root, path: file, method: 'routeCase', lang: 'js' });
    assert.equal(noProjects.code, 400, '缺 projects 数组应按未注册拒绝');
    assert.match(noProjects.body.error, /未注册/, '缺 projects 数组错误应可理解');
    const evilRes = f_stubRes();
    const evilUrl = { searchParams: { get: () => { throw '裸错误'; } } };
    await caseRoutes.handleCaseApiRoutes(f_stubReq('GET', '/api/testing/case-source', ''), evilRes, evilUrl, '/api/testing/case-source');
    assert.equal(evilRes.code, 400, '查询对象抛出的非 Error 也应按合同 400');
    assert.match(evilRes.body.error, /裸错误/, '非 Error 异常应转为字符串信息');
  } finally {
    delete process.env.ATB_REGISTRY;
    p.cleanup();
  }
});

// ---------- 路由请求替身：极简 req/res，走真实 handleCaseApiRoutes ----------
function f_stubReq(method, url, payload) {
  return {
    method,
    url,
    headers: {},
    on(event, handler) {
      if (event === 'data' && payload) handler(payload);
      if (event === 'end') handler();
      return this;
    },
  };
}
function f_errorReq(method, url) {
  return {
    method,
    url,
    headers: {},
    on(event, handler) {
      if (event === 'error') handler(new Error('连接中断'));
      return this;
    },
  };
}
function f_stubRes() {
  const res = { code: 0, body: null, headers: null };
  res.writeHead = (code, headers) => { res.code = code; res.headers = headers; };
  res.end = (text) => { res.body = JSON.parse(text || 'null'); };
  return res;
}
async function f_get(pathname, params) {
  const q = new URLSearchParams(params);
  const res = f_stubRes();
  const handled = await caseRoutes.handleCaseApiRoutes(f_stubReq('GET', `${pathname}?${q}`, ''), res, new URL(`http://x${pathname}?${q}`), pathname);
  return { ...res, handled };
}
async function f_post(pathname, params, body) {
  const q = new URLSearchParams(params);
  const res = f_stubRes();
  await caseRoutes.handleCaseApiRoutes(f_stubReq('POST', `${pathname}?${q}`, JSON.stringify(body)), res, new URL(`http://x${pathname}?${q}`), pathname);
  return res;
}
async function f_rawPost(pathname, params, raw) {
  const q = new URLSearchParams(params);
  const res = f_stubRes();
  await caseRoutes.handleCaseApiRoutes(f_stubReq('POST', `${pathname}?${q}`, raw), res, new URL(`http://x${pathname}?${q}`), pathname);
  return res;
}
async function f_rawGet(pathname, params) {
  const q = new URLSearchParams(params);
  const res = f_stubRes();
  const handled = await caseRoutes.handleCaseApiRoutes(f_stubReq('DELETE', `${pathname}?${q}`, ''), res, new URL(`http://x${pathname}?${q}`), pathname);
  return { ...res, handled };
}

// ---------- 套件内自证：三份生产源码分支覆盖 100% + SHA-256 一致 ----------
/** 场景：套件内自证三份生产源码分支覆盖 100% 且执行期间源码 SHA-256 一致。
 * 单号：REQ-20261107-001。 */
test('生产源码分支覆盖与 SHA 自证', () => {
  // 输入：istanbul 三份插桩源码在本套件全部用例执行后的覆盖数据与当前磁盘源码
  const data = globalThis.__coverage__ || {};
  const gaps = [];
  const nowSha = {};
  for (const rel of SOURCE_FILES) {
    const key = Object.keys(data).find((k) => k.endsWith(path.basename(rel)));
    assert.ok(key, `${rel} 应产生插桩覆盖数据`);
    const entry = data[key];
    for (const [id, branch] of Object.entries(entry.branchMap)) {
      const counts = entry.b[id] || [];
      if (counts.some((c) => c === 0)) {
        const paths = counts.map((c, i) => `路径${i + 1}=${c}`).join(' ');
        gaps.push(`${rel} ${branch.type} @${branch.loc.start.line}:${branch.loc.start.column}（${paths}）`);
      }
    }
    nowSha[rel] = sha256(readFileSync(path.join(REPO_ROOT, rel), 'utf8'));
  }
  // 预期 1：未覆盖分支清零；预期 2：执行前后源码 SHA-256 一致
  assert.deepEqual(gaps, [], `分支覆盖必须 100%：\n${gaps.join('\n')}`);
  for (const rel of SOURCE_FILES) {
    assert.equal(nowSha[rel], sourceShaBefore[rel], `${rel} 执行期间源码不得变化`);
  }
});
