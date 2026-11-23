// action 桥：把各域业务 action 挂到 window.ATBActions，供经典脚本 app.js（View 层）委托。
// 本文件经 index.html 以 type=module 加载——module 是 deferred，晚于 app.js 执行；
// 挂载完成后派发 atb:actions-ready，app.js 的 boot 等该事件再启动（见 app.js 启动段）。
// action 全部经自身通道（actions/http.mjs 的同源 fetch）调用看板服务端，浏览器原生可运行。
// 各域对象通过 i_ 具名导出在包内聚合，由桥接层挂载到既有页面通道。
import { i_appActions as app } from './app.mjs';
import { i_applicationActions as application } from './application.mjs';
import { i_filesActions as files } from './files.mjs';
import { i_projectActions as project } from './project.mjs';
import { i_boardActions as board } from './board.mjs';
import { i_itemsActions as items } from './items.mjs';
import { i_holdsActions as holds } from './holds.mjs';
import { i_tasksActions as tasks } from './tasks.mjs';
import { i_confirmsActions as confirms } from './confirms.mjs';
import { i_settingsActions as settings } from './settings.mjs';
import { i_gitActions as git } from './git.mjs';
import { i_releaseActions as release } from './release.mjs';
import { i_dispatchActions as dispatch } from './dispatch.mjs';
import { i_marketingActions as marketing } from './marketing.mjs';
import { i_buildActions as build } from './build.mjs';
import { i_commandsActions as commands } from './commands.mjs';
import { i_discussionActions as discussion } from './discussion.mjs';
import { i_reqDiscussionActions as reqDiscussion } from './reqDiscussion.mjs';

window.ATBActions = { application, app, files, project, board, items, holds, tasks, confirms, settings, git, release, dispatch, marketing, build, commands, discussion, reqDiscussion };
window.dispatchEvent(new Event('atb:actions-ready'));
