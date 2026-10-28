// 需求页面公共方法：旧链绑定项（openReqBoard/itemDirectory/readState/readItems——根与
// 装配依赖 utils.mjs）。纯选择器与页面操作已拆至 req-selectors.mjs（零环境依赖），
// 此处原样转发保持既有导入兼容。
export { SEL, drawerTab, drawerGoto, drawerAct, depOption, holdQuestion, holdQuestionNote, searchDocHit, rowOf, rowAcceptOf, lane, row, openItem } from './req-selectors.mjs';
import { expect } from '@playwright/test';
import { openBoard, BOARD_ROOT } from '../utils.mjs';

/** requirements 用例统一入口：process 后端（REQ-20261024-001，根治 vm SIGSEGV）。 */
export async function openReqBoard(t, provided = {}) {
  return openBoard(t, { backend: 'process', ...provided });
}

/** 界面选择器常量表：按语义命名，用例 locator(SEL.xxx) 直接可读；动态选择器见下方工厂函数。 */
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
