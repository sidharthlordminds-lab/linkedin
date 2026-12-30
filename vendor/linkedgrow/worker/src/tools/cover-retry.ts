import {loadDuePosts} from '../publish/store.ts';
import {publishPass} from '../publish/pass.ts';
const jobs=await loadDuePosts();
if(jobs.some(job=>job.id!=='scBhFc_-OU9w5pQ5hFGyt'))throw Error('Another post is queued; this diagnostic only retries the approved article.');
await publishPass();
await import('./cover-verify.ts');
