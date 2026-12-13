import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import assert from 'node:assert/strict';
import test from 'node:test';

const code = readFileSync(new URL('../../assets/js/analytics.js', import.meta.url), 'utf8');
const formCode = readFileSync(new URL('../../assets/js/site.js', import.meta.url), 'utf8');
const id = 'G-FGH510692N';
const prod = 'https://vendoplus.eu';
const key = 'vendoplus:analytics-consent:v1';

function fixture({ origin = prod, saved = null, throws = false } = {}) {
  const mock = (values = {}) => ({ handlers: {}, addEventListener(type, cb) { this.handlers[type] = cb; }, ...values });
  const button = (choice) => mock({ dataset: { cookieChoice: choice }, focus() {} });
  const accept = button('allow'), decline = button('deny');
  const panel = mock({ hidden: true, querySelectorAll: () => [accept, decline], querySelector: () => decline });
  const settings = mock({ hidden: true, getBoundingClientRect: () => ({bottom: 900}), focus() {} });
  const appended = [], cookies = [];
  let reloads = 0, choice = saved;
  const document = mock({ currentScript: { dataset: { ga4Id: id, ga4Origin: prod } }, referrer: 'https://example.test/a?private=1',
    querySelector(s) { return s.includes('settings') ? settings : panel; }, createElement: () => ({}), head: { append: s => appended.push(s) },
    get cookie() { return '_ga=abc; _ga_FGH510692N=def; unrelated=1'; }, set cookie(v) { cookies.push(v); } });
  const window = mock();
  runInNewContext(code, {window, document, URL, location: { origin, hostname: 'vendoplus.eu', pathname: '/kontakt/', reload: () => reloads++ },
    localStorage: { getItem: () => choice, setItem: (k,v) => {if (throws) throw Error(); assert.equal(k,key); choice=v;} }, innerHeight: 812 });
  return {window, panel, appended, cookies, settings, accept, decline,
    reloads: () => reloads, choice: () => choice, lead: () => document.handlers['vendoplus:enquiry-sent']?.(),
    commands: () => Array.from(window.dataLayer || [], x => Array.from(x))};
}

test('no tag or lead without consent; rejection persists without breaking local UI', () => {
  const f = fixture();
  assert.equal(f.panel.hidden, false);
  f.lead();
  f.decline.handlers.click();
  f.lead();
  assert.equal(f.appended.length, 0);
  assert.equal(f.commands().length, 0);
  assert.equal(JSON.parse(f.choice()).value, 'deny');
  assert.equal(fixture({saved:f.choice()}).panel.hidden, true);
});

test('accept loads one tag; withdrawal disables it, clears only GA cookies and reloads', () => {
  const f = fixture();
  f.accept.handlers.click();
  f.accept.handlers.click();
  f.lead();
  assert.equal(f.appended.length, 1);
  assert.ok(f.appended[0].src.endsWith(id));
  assert.equal(f.commands().find(x=>x[0]==='config')[2].page_location, prod+'/kontakt/');
  assert.equal(f.commands().find(x=>x[0]==='config')[2].page_referrer, 'https://example.test');
  assert.equal(f.commands().find(x=>x[0]==='event')[1], 'generate_lead');
  assert.deepEqual(Object.keys(f.commands().find(x=>x[0]==='event')[2]), ['send_to']);
  f.decline.handlers.click();
  f.lead();
  assert.equal(f.window['ga-disable-'+id], true);
  assert.equal(f.reloads(),1);
  assert.equal(f.commands().filter(x=>x[0]==='event').length,1);
  assert.ok(f.cookies.every(x=>x.startsWith('_ga')));
});

test('wrong origin and storage denial fail closed without an explicit click', () => {
  const f = fixture({origin:'https://staging.example.test', saved:JSON.stringify({value:'allow',until:Date.now()+10000})});
  assert.equal(f.appended.length, 0);
  assert.equal(f.settings.hidden, true);
  const none = fixture({throws:true});
  none.decline.handlers.click();
  none.lead();
  assert.equal(none.appended.length, 0);
});

function formFixture({status=200, preview=false, trap=false, invalid=false, netlify=true, processed=false}={}) {
  const commands = [];
  const statusEl = {focus(){}};
  const button = {textContent:'Odeslat'};
  const handlers = {};
  const field = {id:'email', value:'', getAttribute(){return null;}, removeAttribute(){}, setAttribute(){}, insertAdjacentElement(){}, focus(){}, addEventListener(){}, type:'text', required:true, validity:{valid:false}};
  const form = {
    querySelectorAll:()=>invalid?[field]:[],
    querySelector:s=>s==='.form-status'?statusEl:button,
    addEventListener:(type,fn)=>handlers[type]=fn,
    hasAttribute:a=>a==='data-preview'?preview:((a==='data-netlify'&&!processed)||(a==='data-enquiry-netlify'))&&netlify,
    replaceChildren:()=>commands.push('done'),
    action:'/dekujeme/',
    dataset:{},
  };
  const doc = {querySelectorAll:s=>s==='form[data-enquiry]'?[form]:[],dispatchEvent:e=>commands.push(e.type),
    createElement:()=>({classList:{add(){}},focus(){},setAttribute(){}}),getElementById:()=>null};
  class FakeFormData extends URLSearchParams { constructor(){ super(trap ? {'firma-web':'spam'} : {}); } }
  const marker = formCode.indexOf('/* ---------- photos');
  assert.ok(marker>0);
  runInNewContext(formCode.slice(0,marker), {document:{...doc,querySelector:()=>null},
    window:{}, URLSearchParams, FormData:FakeFormData, Event,
    fetch:async()=>{commands.push('post'); return {ok:status===200,status};}});
  return {commands,submit:()=>handlers.submit({preventDefault(){}})};
}

test('normal form handler emits only after a successful Netlify response and ignores double submit', async () => {
  const f=formFixture();
  await Promise.all([f.submit(),f.submit()]);
  assert.deepEqual(f.commands,['post','done','vendoplus:enquiry-sent']);
  for (const [flags,want] of [[{status:500},['post']],[{trap:true},['done']],[{preview:true},[]],[{invalid:true},[]],[{netlify:false},['post','done']]]) {
    const x=formFixture(flags);
    await x.submit();
    assert.deepEqual(x.commands,want);
  }
});

test('Netlify-processed forms keep lead tracking after data-netlify is removed', async () => {
  const f = formFixture({processed: true});
  await f.submit();
  assert.deepEqual(f.commands, ['post', 'done', 'vendoplus:enquiry-sent']);
});
