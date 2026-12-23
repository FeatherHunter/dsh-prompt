// Host 逻辑仿真 #20：lib/index.js 全路径（不依赖 DSH 运行时）
// 方法：源码级替换 host-only import（@deepseek-ai/dsh-storage-domain → 本地 stub），
// zod 用仓库真实依赖；storageDomain/webServer/ctx 全 fake；驱动 HTTP handler 跑 CRUD。
// 覆盖：路由注册、空快照、put 校验（body≤10000）、bump 原子计数+lastUsed、pinned 上限与对账、
// 删除同步清 pinned、未知路由 404、spec 形状（dsh_prompt/v0/三表/global）。
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const DIR = path.join(__dirname, '.rt-tmp');
fs.mkdirSync(DIR, { recursive: true });

function fail(msg) { console.log('FAIL: ' + msg); process.exit(1) }
function ok(msg) { console.log(' ok: ' + msg) }
function eq(a, b, msg) {
  if (JSON.stringify(a) !== JSON.stringify(b)) fail(msg + ' got=' + JSON.stringify(a) + ' want=' + JSON.stringify(b));
}

(async () => {
  // ── stub host-only 包（透传声明，供 fake open 检验） ──
  fs.writeFileSync(path.join(DIR, 'dsh-storage-domain-stub.mjs'),
    'export const defineDomain = (s) => s;\nexport const domainTable = (s) => ({ valueSchema: s });\n');
  const hostSrc = fs.readFileSync(path.join(__dirname, '..', '..', 'lib', 'index.js'), 'utf8')
    .split('from "@deepseek-ai/dsh-storage-domain"').join('from "./dsh-storage-domain-stub.mjs"');
  fs.writeFileSync(path.join(DIR, 'prompt-host.mjs'), hostSrc);

  const host = await import(pathToFileURL(path.join(DIR, 'prompt-host.mjs')).href);
  if (host.name !== 'dsh-prompt') fail('host name 应为 dsh-prompt');
  if (!Array.isArray(host.inject) || !host.inject.includes('storageDomain') || !host.inject.includes('webServer')) {
    fail('host inject 应含 storageDomain + webServer');
  }
  ok('host 导出形状（name/inject/apply）');

  // spec 形状
  const spec = host.promptDomainSpec;
  eq(spec.name, 'dsh_prompt', 'domain 名');
  eq(spec.version, 0, 'domain 版本');
  eq(Object.keys(spec.tables).sort(), ['customs', 'pinned', 'usage'], '三表');
  eq(spec.global.initial, { lastUsed: null, remoteEnabled: false, remoteSize: 5, remoteFont: 'large', remoteControl: 'large', remoteOrientation: 'auto', remoteDensity: 'a', hidePreset: true, hoverTrigger: true }, 'global 初值（含 #82 起远程面板的 6 个持久化键 + #165 屏蔽预置缺省 true + #179 触发方式缺省悬浮）');
  ok('domain spec（dsh_prompt v0 + 三表 + lastUsed）');

  // ── fake DSH host ──
  function makeTable() {
    const m = new Map();
    return {
      get: (k) => m.get(k),
      put: async (k, v) => { m.set(k, v) },
      delete: async (k) => { m.delete(k) },
      keys: function* () { for (const k of m.keys()) yield k },
    };
  }
  let globalVal = { lastUsed: null };
  const tables = { customs: makeTable(), usage: makeTable(), pinned: makeTable() };
  const fakeStorageDomain = {
    open: async (s) => {
      if (s !== spec) throw new Error('open 应传入 promptDomainSpec');
      return {
        table: (n) => tables[n],
        global: { get: () => ({ ...globalVal }), set: async (v) => { globalVal = { ...v } } },
        close: async () => undefined,
      };
    },
  };
  let registered = null;
  const fakeCtx = {
    storageDomain: fakeStorageDomain,
    webServer: { register: (route) => { registered = route; return () => undefined } },
    logger: { warn: () => undefined },
    effect: (fn) => fn(),
  };

  host.apply(fakeCtx, {});
  if (!registered || registered.kind !== 'prefix' || registered.path !== '/_dsh/dsh-prompt') {
    fail('应注册 prefix 路由 /_dsh/dsh-prompt');
  }
  ok('路由注册（prefix /_dsh/dsh-prompt §5-4 定位兑现）');

  // ── fake HTTP ──
  function req(method, url, body) {
    const chunk = body === undefined ? null : Buffer.from(JSON.stringify(body));
    return {
      method, url,
      headers: { host: '127.0.0.1:43120' },
      [Symbol.asyncIterator]: async function* () { if (chunk) yield chunk },
    };
  }
  async function call(method, url, body) {
    const r = req(method, url, body);
    let status = 200; let text = '';
    const res = {
      set statusCode(v) { status = v }, get statusCode() { return status },
      writeHead: (s) => { status = s }, end: (d) => { text = d },
      setHeader: () => undefined,
    };
    await registered.handler(r, res);
    return { status, json: JSON.parse(text) };
  }

  // 空快照（直接切换：旧数据不在此处）
  let out = await call('GET', '/_dsh/dsh-prompt/store');
  eq(out.status, 200, 'GET store 状态码');
  eq(out.json.value, { customs: [], usage: {}, pinned: [], lastUsed: null, remote: { enabled: false, size: 5, orientation: 'auto', density: 'a' }, hidePreset: true, hoverTrigger: true }, '空快照（含 #82 起远程面板的 remote 块 + #165 hidePreset 缺省 true + #179 hoverTrigger 缺省 true）');
  ok('GET store 空快照');

  // put 有效模板
  const tpl = { id: 'c1', name: 'T1', nameEn: '', domain: '执行', stage: '执行前', action: [], body: '正文', tag: '自定义', createdAt: 1 };
  out = await call('POST', '/_dsh/dsh-prompt/customs/put', { template: tpl });
  eq(out.status, 200, 'put 状态码');
  out = await call('GET', '/_dsh/dsh-prompt/store');
  eq(out.json.value.customs.length, 1, '快照含 1 模板');
  ok('customs/put + 快照可见');

  // put 边界（#72：10000 通过、10001 → 400）
  out = await call('POST', '/_dsh/dsh-prompt/customs/put', { template: { ...tpl, id: 'c10000', body: 'x'.repeat(10000) } });
  eq(out.status, 200, '10000 字 body 应通过');
  out = await call('POST', '/_dsh/dsh-prompt/customs/put', { template: { ...tpl, id: 'cbad', body: 'x'.repeat(10001) } });
  eq(out.status, 400, '超长 body 应 400');
  ok('schema 校验（body≤10000）拒绝非法写入');

  // bump 两次 → count 2 + lastUsed
  await call('POST', '/_dsh/dsh-prompt/usage/bump', { id: 'c1' });
  out = await call('POST', '/_dsh/dsh-prompt/usage/bump', { id: 'c1' });
  eq(out.json.value, { id: 'c1', count: 2 }, 'bump 返回');
  out = await call('GET', '/_dsh/dsh-prompt/store');
  eq(out.json.value.usage, { c1: 2 }, 'usage 计数');
  eq(out.json.value.lastUsed, 'c1', 'lastUsed 原子设置');
  ok('usage/bump 计数 + lastUsed 原子');

  // 回归（2026-09-30 线上事故）：宿主的 `domain.global.set()` 是**整体替换**而不是打补丁，
  // 所以两处写入必须各自带上既有键，否则互相冲掉：
  //   ① remote/set 只传 remote* → 把 lastUsed 写没 → desktop 端 0.1.14（schema 里 lastUsed 必填）
  //      打不开 domain → GET /store 恒 503 → 自定义模板全不见（真实事故就是这个）。
  //   ② usage/bump 只传 lastUsed → 把 remote* 偏好写没。
  // 下面用「假宿主 = 整体替换」把两条都钉住。
  out = await call('POST', '/_dsh/dsh-prompt/remote/set', { orientation: 'portrait', density: 'b' });
  eq(out.status, 200, 'remote/set 状态码');
  out = await call('GET', '/_dsh/dsh-prompt/store');
  eq(out.json.value.lastUsed, 'c1', '① remote/set 之后 lastUsed 必须还在（曾在这里被写没）');
  eq(out.json.value.remote.orientation, 'portrait', 'remote.orientation 落地');
  await call('POST', '/_dsh/dsh-prompt/usage/bump', { id: 'c10000' });
  out = await call('GET', '/_dsh/dsh-prompt/store');
  eq(out.json.value.remote.orientation, 'portrait', '② usage/bump 之后 remote 偏好必须还在（曾在这里被写没）');
  eq(out.json.value.remote.density, 'b', 'remote.density 仍在');
  eq(out.json.value.lastUsed, 'c10000', 'lastUsed 仍随 bump 更新');
  ok('global 整体替换下，两处写入互不冲掉对方的键');

  // pinned：超限 400，有效对账
  out = await call('POST', '/_dsh/dsh-prompt/pinned/set', { ids: ['a', 'b', 'c', 'd', 'e', 'f'] });
  eq(out.status, 400, '6 个置顶应 400');
  out = await call('POST', '/_dsh/dsh-prompt/pinned/set', { ids: ['c1'] });
  eq(out.status, 200, 'pinned set 状态码');
  out = await call('GET', '/_dsh/dsh-prompt/store');
  eq(out.json.value.pinned, ['c1'], 'pinned 对账');
  ok('pinned/set 上限 5 + 全量对账');

  // delete 同步清 pinned
  out = await call('POST', '/_dsh/dsh-prompt/customs/delete', { id: 'c1' });
  eq(out.status, 200, 'delete 状态码');
  out = await call('POST', '/_dsh/dsh-prompt/customs/delete', { id: 'c10000' });
  eq(out.status, 200, 'delete 边界模板状态码');
  out = await call('GET', '/_dsh/dsh-prompt/store');
  eq(out.json.value.customs, [], '模板已删');
  eq(out.json.value.pinned, [], 'pinned 同步清理');
  ok('customs/delete 同步清 pinned');

  // #201：客户端备份往返经过真实的宿主路由、schema 和存储队列。
  const { buildFlat } = require('../lib/transpile-client.cjs');
  buildFlat(DIR, [path.join(__dirname, '../../src/client/template-library.ts')], { suffix: '201' });
  const client = require(path.join(DIR, 'template-library201.cjs'));
  const original = {
    id: 'old', name: '小结', nameEn: '', body: '\n\n第 1 行{{cursor}}\n第 2 行\n',
    labels: ['学习', '复盘'], color: '#808080', outline: false, createdAt: 1, builtin: false,
  };
  const put = '/_dsh/dsh-prompt/customs/put';
  const snapshot = '/_dsh/dsh-prompt/store';
  await call('POST', put, { template: original });
  let writes = 0, failAt = 0, loseReplyAt = 0;
  globalThis.fetch = async (url, init = {}) => {
    if (url !== snapshot && url !== put) fail('备份不应访问其他路由');
    if (url === put && ++writes === failAt) return { ok: false, status: 503 };
    const result = await call(init.method || 'GET', url, init.body && JSON.parse(init.body));
    if (url === put && writes === loseReplyAt) throw new Error('connection closed after write');
    return { ok: result.status === 200, json: async () => result.json };
  };
  await client.ensureLoaded();
  const text = client.exportCustomTemplates();
  const backup = JSON.parse(text);
  const { id, builtin, ...fields } = original;
  eq(backup.templates.length, 1, '只导出自定义模板');
  const item = backup.templates[0];
  if ('id' in item || 'builtin' in item || 'usage' in backup || 'pinned' in backup) fail('备份不应含本机身份或偏好');
  for (const key of Object.keys(fields)) eq(item[key], fields[key], '往返字段 ' + key);
  const pack = (...templates) => JSON.stringify({ ...backup, templates });
  const second = { ...item, id, body: '同名不同内容' };
  const third = { ...item, body: '第三条', color: '#FFFFFF' };
  for (const invalid of ['{', '{}', JSON.stringify({ ...backup, version: 2 }),
    ...[{ builtin: true }, { name: ' ' }, { labels: ['一','二','三','四'] }, { labels: [42] },
        { body: 'x'.repeat(10001) }, { color: 'invalid' }, { outline: 1 }].map((bad) => pack(second, { ...item, ...bad }))]) {
    let rejected = false;
    try { await client.importCustomTemplates(invalid); } catch { rejected = true; }
    if (!rejected || writes) fail('无效文件必须在任何写入前整份拒绝');
  }
  const file = pack(item, second, second, third);
  failAt = 2;
  eq(await client.importCustomTemplates(file), { added: 1, skipped: 2, interrupted: true }, '中途失败只计入已确认记录');
  eq(client.loadCustoms().length, 2, '缓存不显示失败的写入');
  eq(await client.importCustomTemplates(file), { added: 1, skipped: 3, interrupted: false }, '同文件重试只补漏项');
  eq(await client.importCustomTemplates(file), { added: 0, skipped: 4, interrupted: false }, '重复导入无写入');
  eq(writes, 3, '两次成功，一次失败');
  const restored = (await call('GET', snapshot)).json.value.customs;
  eq(restored.length, 3, '同名不同内容均保留');
  eq(restored.find((t) => t.id === id).body, original.body, '文件中的 ID 不能覆盖原模板');
  for (const saved of restored) {
    eq(saved.labels, original.labels, '保留分类标签');
    eq([saved.color, saved.outline], [saved.body === third.body ? third.color : original.color, false], '保留颜色和描边');
  }
  eq(client.inkColorOf(restored.find((t) => t.body === third.body)), undefined, '带外色不用于渲染');
  loseReplyAt = writes + 1;
  const retryFile = pack({ ...item, body: '写入后断线' });
  eq(await client.importCustomTemplates(retryFile), { added: 0, skipped: 0, interrupted: true }, '丢失回执不报成功');
  eq(await client.importCustomTemplates(retryFile), { added: 0, skipped: 1, interrupted: false }, '重试读取最新快照避免重复');
  eq(client.loadCustoms().filter((t) => t.body === '写入后断线').length, 1, '已保存未收到回执的模板应立即可见');
  ok('#201 导出、校验、无覆盖合并、中断重试与持久化');

  // 未知路由 404
  out = await call('GET', '/_dsh/dsh-prompt/nope');
  eq(out.status, 404, '未知路由应 404');
  ok('未知路由 404');

  console.log('=== Test #20-host PASS ===');
  process.exit(0);
})().catch((e) => { console.log('HARNESS-ERROR: ' + (e && e.stack ? e.stack.split('\n').slice(0, 6).join(' | ') : String(e))); process.exit(3) });
