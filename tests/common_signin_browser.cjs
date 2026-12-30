
const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const source=fs.readFileSync(process.argv[2],'utf8');
function browser(common){
 const calls=[],messages=[],store={'sellbird-dashboard-token':'T'.repeat(43)};
 const context=vm.createContext({URL,URLSearchParams,Headers,Promise,
  document:{querySelector:selector=>({content:common?(selector.includes('shared-signin')?'linkedgrow':selector.includes('sellbird-linkedin')?'native':'off'):'off'})},
  window:{location:{origin:'http://localhost:5555',pathname:'/',search:'',hash:''},addEventListener(){}},
  history:{replaceState(){}},sessionStorage:{getItem:k=>store[k]||null,setItem:(k,v)=>store[k]=v,removeItem:k=>delete store[k]},
  BroadcastChannel:class{postMessage(message){messages.push(message)}close(){}},
  fetch:async(url,options)=>{calls.push({url,options});return {ok:true,json:async()=>({csrfToken:'test-csrf'})};},
 });
 vm.runInContext(source+';globalThis.testAPI={authFetch,signOutCITSession};',context);
 return {context,calls,messages,store};
}
(async()=>{
 const legacy=browser(false);
 await legacy.context.testAPI.authFetch('/api/companies');
 assert.equal(legacy.calls[0].options.headers.get('Authorization'),'Bearer '+'T'.repeat(43));
 assert.equal(legacy.calls[0].options.credentials,'omit');
 const common=browser(true);
 await common.context.testAPI.authFetch('/api/companies',{method:'POST'});
 assert.equal(common.calls[0].options.headers.get('Authorization'),null);
 assert.equal(common.calls[0].options.credentials,'same-origin');
 await common.context.testAPI.signOutCITSession();
 assert.equal(common.calls[1].url,'/api/auth/csrf');
 assert.equal(common.calls[2].url,'/api/auth/signout');
 assert.equal(common.calls[2].options.body.get('csrfToken'),'test-csrf');
 assert.equal(common.calls[2].options.credentials,'same-origin');
 assert.equal(common.store['sellbird-dashboard-token'],undefined);
 assert.equal(common.messages[0].data.trigger,'signout');
 console.log('Common sign-in cookie, legacy token, CSRF sign-out and cross-tab checks passed.');
})().catch(error=>{console.error(error);process.exit(1)});
