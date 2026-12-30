import {loadDuePosts} from '../publish/store.ts';
import {publishPass} from '../publish/pass.ts';
const jobs=await loadDuePosts();
if(jobs.some(job=>job.id!=='E2LtSV_VnztcOe6vvuw4d'))throw Error('Another post is queued; this diagnostic only retries the approved article.');
await publishPass();
await import('./article-verify.ts');
