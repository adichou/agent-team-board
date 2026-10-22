// 测试专用预加载器，由父子进程共同继承。
import { register } from 'node:module';
register(new URL('./native-selfverify-hook.mjs', import.meta.url));
