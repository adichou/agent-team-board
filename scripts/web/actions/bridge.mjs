// action 桥：把各域业务 action 挂到 window.ATBActions，供经典脚本 app.js（View 层）委托。
// 本文件经 index.html 以 type=module 加载——module 是 deferred，晚于 app.js 执行；
// 挂载完成后派发 atb:actions-ready，app.js 的 boot 等该事件再启动（见 app.js 启动段）。
// action 全部经自身通道（actions/http.mjs 的同源 fetch）调用看板服务端，浏览器原生可运行。
import * as app from './app.mjs';
import * as application from './application.mjs';
import * as files from './files.mjs';
import * as project from './project.mjs';
import * as board from './board.mjs';
import * as items from './items.mjs';
import * as holds from './holds.mjs';
import * as tasks from './tasks.mjs';
import * as confirms from './confirms.mjs';
import * as settings from './settings.mjs';
import * as git from './git.mjs';
import * as release from './release.mjs';
import * as dispatch from './dispatch.mjs';
import * as marketing from './marketing.mjs';
import * as build from './build.mjs';
import * as commands from './commands.mjs';
import * as discussion from './discussion.mjs';
import * as reqDiscussion from './reqDiscussion.mjs';

window.ATBActions = { application, app, files, project, board, items, holds, tasks, confirms, settings, git, release, dispatch, marketing, build, commands, discussion, reqDiscussion };
window.dispatchEvent(new Event('atb:actions-ready'));
