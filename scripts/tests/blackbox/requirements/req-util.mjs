// 需求页面公共方法：纯选择器与页面操作在 req-selectors.mjs（零环境依赖），本模块提供
// 路径/状态读取工具（lite 口径——BOARD_ROOT 绑 lite-board 假根，与 blackbox lite 骨架同源；
// 旧链 openReqBoard 包装随 lite 化退役，用例统一从 lite-board 取 openReqBoard/openBoard）。
export { SEL, drawerTab, drawerGoto, drawerAct, depOption, holdQuestion, holdQuestionNote, searchDocHit, rowOf, rowAcceptOf, lane, row, openItem } from './req-selectors.mjs';
import { BOARD_ROOT } from '../lite-board.mjs';

/** 界面选择器常量表：按语义命名，用例 locator(SEL.xxx) 直接可读；动态选择器见 req-selectors 工厂函数。 */
export function itemDirectory(it) {
  const folder = it.type === 'bug' ? 'bugs' : 'requirements';
  return `${BOARD_ROOT}/data/${folder}/${it.id}`;
}

export function readState(fixture, id) {
  return JSON.parse(fixture.environment.fs.readTextFile(`${BOARD_ROOT}/runtime/status/${id}.json`));
}

export function readItems(fixture) {
  return fixture.environment.fs.listDir(`${BOARD_ROOT}/runtime/status`).map(name =>
    JSON.parse(fixture.environment.fs.readTextFile(`${BOARD_ROOT}/runtime/status/${name}`)));
}
