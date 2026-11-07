// 条目界面演示文件判定（REQ-20261107-003）：条目目录内约定演示文件 ui-demo.html
// （REQ-20260908-021 引入的单文件演示约定）的只读存在性判定。
// 供 core.mjs getItemDetail 载荷打 uiDemo 标记（详情每次打开 / 刷新重新判定）；
// 独立成模块便于套件内 istanbul 自证（REQ-20261021-011）。demo-embed 内嵌路由
// （demo-embed-routes.mjs）按自身守卫链逐文件判定，不复用本判定（其服务任意白名单演示名）。
import fs from 'litenvi-node/lite-fs.mjs';
import path from 'node:path';

// 条目目录内约定演示文件名（单文件、内联 CSS/JS、无外网依赖——REQ-20260908-021）
export const ITEM_UI_DEMO_NAME = 'ui-demo.html';

// 只读判定条目目录是否存在 ui-demo.html 普通文件：目录缺失 / 文件缺失 / 同名目录 /
// 其他 stat 失败一律 false（只认普通文件，不给同名目录开内嵌口子）。
export function hasItemUiDemo(dir) {
  try {
    return fs.statSync(path.join(dir, ITEM_UI_DEMO_NAME)).isFile();
  } catch {
    return false;
  }
}
