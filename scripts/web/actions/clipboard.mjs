// 复制域 action：页面生产代码统一经 lite-browser 剪贴板门面写剪贴板（REQ-20261208-005）。
// 门面透传时等价于直接写 navigator.clipboard（原生 Promise 语义与报错一致）；内存剪贴板
// 只由测试经门面的 t_mock 装配，生产代码不使用任何 t_ 接口。
// 两个入口的口径（与迁移前 app.js 既有行为逐一对齐）：
// - copyText：通用复制——门面写入失败（含非安全上下文无 navigator.clipboard、权限被拒）时
//   降级 execCommand；execCommand 抛错也要清理临时文本域（REQ-20260906-011）。返回布尔。
// - writeText：直写门面（无降级）——调用方自带失败语义（toast / 手动复制框等），失败形态
//   与迁移前各调用点直写 navigator.clipboard 一致。
import clipboard from 'litenvi-node/lite-browser-clipboard.mjs';

// 私有：门面写入。透传时按调用时查找 navigator.clipboard 原样转发；页面自己的能力探测
//（如确认面板复制 Git 错误的 navigator.clipboard?.writeText 判断）仍看真实全局。
function f_writeText(text) {
  return clipboard.writeText(text);
}

// 私有：通用复制——门面写入失败时 execCommand 降级（原 app.js f_copyPlain 的完整逻辑迁移）。
async function f_copyText(text) {
  try {
    await clipboard.writeText(text);
    return true;
  } catch {
    let ok = false;
    let ta; // execCommand 抛错也要清理临时文本域（REQ-20260906-011）
    try {
      ta = document.createElement('textarea');
      ta.value = text;
      ta.style.cssText = 'position:fixed;opacity:0';
      document.body.appendChild(ta);
      ta.select();
      ok = document.execCommand('copy');
    } catch (error) { console.debug('execCommand 复制回退失败，按复制失败处理', error); } finally {
      ta?.remove();
    }
    return ok;
  }
}

// 内部：聚合本域 action，供同包桥接层通过具名导入使用（bridge.mjs 挂到 window.ATBActions，
// 经典脚本 app.js 经该通道调用）。
export const i_clipboardActions = { writeText: f_writeText, copyText: f_copyText };
