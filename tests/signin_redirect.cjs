// Execute the real sign-in component handlers with browser/Auth.js boundaries
// stubbed. TypeScript is provided by the existing Next.js build dependencies.
const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const { test } = require('node:test');
const ts = require('typescript');

const component = fs.readFileSync(process.argv[2], 'utf8');
const urlSource = fs.readFileSync(process.argv[3], 'utf8');
function evaluate(source, dependencies, globals = {}) {
  const module = { exports: {} };
  const code = ts.transpileModule(source, { compilerOptions: {
    module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022,
  }}).outputText;
  vm.runInNewContext(code, {
    module, exports: module.exports, URL, URLSearchParams, ...globals,
    require(name) {
      assert.ok(Object.hasOwn(dependencies, name), `Unexpected import ${name}`);
      return dependencies[name];
    },
  });
  return module.exports;
}

function harness({ callback, registered, result = { ok: true }, google2fa = false, googleResult = {}, loginError } = {}) {
  const params = new URLSearchParams();
  if (callback !== undefined) params.set('callbackUrl', callback);
  if (registered) params.set('registered', '1');
  if (google2fa) params.set('google2fa', '1');
  const navigations = [], signIns = [], changes = [], listeners = {};
  const sanitize = evaluate(urlSource, { '@/lib/app-url': { getAppUrl: () => 'https://cit.example.com' }}).sanitizeCallbackUrl;
  const jsx = (type, props) => ({ type, props: props || {} });
  const window = {
    location: { origin: 'https://cit.example.com', replace: path => navigations.push(path) },
    screenX: 0, screenY: 0, outerWidth: 1200, outerHeight: 900,
    open: () => ({ closed: false }),
    addEventListener: (event, callback) => { listeners[event] = callback; },
    removeEventListener() {},
  };
  const exported = evaluate(component + '\nexport { SignInForm as TestSignInForm };', {
    react: { useState: initial => [typeof initial === 'function' ? initial() : initial, value => changes.push(value)], Suspense: 'Suspense' },
    'react/jsx-runtime': { jsx, jsxs: jsx, Fragment: 'Fragment' },
    'next-auth/react': { signIn: async (provider, options) => {
      signIns.push({ provider, options });
      if (loginError) throw new Error('test network error');
      return result;
    } },
    'next/navigation': { useSearchParams: () => params },
    'next/link': { default: 'Link' },
    '@/components/ui/button': { Button: 'Button' },
    'lucide-react': {},
    '@/components/pwa/install-app': { InstallApp: 'InstallApp' },
    '@/lib/edition': { isCloud: () => false },
    '@/lib/url': { sanitizeCallbackUrl: sanitize },
  }, { window, setInterval: () => 1, clearInterval() {}, fetch: async () => ({ ok: true, json: async () => googleResult }) });
  const tree = exported.TestSignInForm({ googleEnabled: true });
  function find(node, predicate) {
    if (!node || typeof node !== 'object') return undefined;
    if (predicate(node)) return node;
    for (const child of [node.props?.children].flat(Infinity)) {
      const match = find(child, predicate);
      if (match) return match;
    }
  }
  return { navigations, signIns, changes, listeners,
    submit: () => find(tree, node => node.type === 'form').props.onSubmit({ preventDefault() {} }),
    google: () => find(tree, node => node.type === 'button' && node.props.className?.includes('h-12 w-full')).props.onClick(),
  };
}

test('successful credentials login requests a fresh authenticated document without manual reload', async () => {
  const h = harness();
  await h.submit();
  assert.deepEqual(h.navigations, ['/dashboard']);
  assert.equal(h.signIns[0].options.redirect, false);
});
test('workspace root, deep link, and registration callback are preserved', async () => {
  for (const callback of ['/', '/dashboard/studio?mode=article', 'https://cit.example.com/dashboard/calendar']) {
    const h = harness({ callback });
    await h.submit();
    assert.equal(h.navigations[0], callback.startsWith('https:') ? '/dashboard/calendar' : callback);
  }
  const h = harness({ registered: true });
  await h.submit();
  assert.deepEqual(h.navigations, ['/dashboard/agents/new']);
});
test('untrusted callback origins are refused', async () => {
  for (const callback of ['https://evil.example/', '//evil.example/', '/\\evil.example/', '/\n/evil.example/', 'javascript:alert(1)']) {
    const h = harness({ callback });
    await h.submit();
    assert.deepEqual(h.navigations, ['/dashboard']);
  }
});
test('invalid password, required 2FA and network failures never navigate', async () => {
  for (const options of [
    { result: { ok: false, error: 'CredentialsSignin' } },
    { result: { ok: false, error: 'CredentialsSignin', code: '2FA_REQUIRED' } },
    { loginError: true },
  ]) {
    const h = harness(options);
    await h.submit();
    assert.deepEqual(h.navigations, []);
  }
});
test('successful Google two-factor completion uses the same fresh navigation', async () => {
  const h = harness({ google2fa: true, googleResult: { callbackUrl: '/dashboard/calendar' } });
  await h.submit();
  assert.deepEqual(h.navigations, ['/dashboard/calendar']);
  assert.equal(h.signIns.length, 0);
});
test('Google popup success uses fresh navigation and ignores untrusted messages', async () => {
  const h = harness();
  h.google();
  await h.listeners.message({ origin: 'https://evil.example', data: { type: 'google-success' } });
  assert.deepEqual(h.navigations, []);
  await h.listeners.message({ origin: 'https://cit.example.com', data: { type: 'google-success', callbackUrl: '/dashboard/studio' } });
  assert.deepEqual(h.navigations, ['/dashboard/studio']);
});
