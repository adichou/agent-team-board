// action 桥：把各域业务 action 挂到 window.ATBActions，供经典脚本 app.js（View 层）委托。
// 本文件经 index.html 以 type=module 加载——module 是 deferred，晚于 app.js 执行；
// 挂载完成后派发 atb:actions-ready，app.js 的 boot 等该事件再启动（见 app.js 启动段）。
// action 全部经自身通道（actions/http.mjs 的同源 fetch）调用看板服务端，浏览器原生可运行。
// 各域对象经各模块默认导出聚合（R8：不再使用命名空间导入，见 REQ-20261031-001）。
import app from './app.mjs';
import application from './application.mjs';
import files from './files.mjs';
import project from './project.mjs';
import board from './board.mjs';
import items from './items.mjs';
import holds from './holds.mjs';
import tasks from './tasks.mjs';
import confirms from './confirms.mjs';
import settings from './settings.mjs';
import git from './git.mjs';
import release from './release.mjs';
import dispatch from './dispatch.mjs';
import marketing from './marketing.mjs';
import build from './build.mjs';
import commands from './commands.mjs';
import discussion from './discussion.mjs';
import reqDiscussion from './reqDiscussion.mjs';

window.ATBActions = { application, app, files, project, board, items, holds, tasks, confirms, settings, git, release, dispatch, marketing, build, commands, discussion, reqDiscussion };
window.dispatchEvent(new Event('atb:actions-ready'));
