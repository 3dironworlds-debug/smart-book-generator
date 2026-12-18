import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { BookGenerator } from '../app.js';
import API from '../api.js';
const boot = readFileSync(new URL('../interface-language.js', import.meta.url), 'utf8');
const key = 'bookGeneratorInterfaceLanguage';
function launch({page='en', search='', saved, blocked=false}={}) {
    let redirect, written;
    const storage = { getItem(k){assert.equal(k,key);if(blocked)throw Error('Storage disabled');return saved;}, setItem(k,v){assert.equal(k,key);if(blocked)throw Error('Storage disabled');written=v;} };
    vm.runInNewContext(boot,{URLSearchParams,document:{documentElement:{lang:page}},location:{search,replace(v){redirect=v;}},localStorage:storage});
    return {redirect,written};
}
test('first visit defaults to English',()=>assert.deepEqual(launch(),{redirect:undefined,written:'en'}));
test('saved Persian selection is restored on the default page',()=>assert.deepEqual(launch({saved:'fa'}),{redirect:'fa.html?ui=fa',written:'fa'}));
test('explicit English link overrides a saved Persian selection',()=>assert.deepEqual(launch({search:'?ui=en',saved:'fa'}),{redirect:undefined,written:'en'}));
test('opening Persian page remembers Persian without a redirect loop',()=>assert.deepEqual(launch({page:'fa',saved:'en'}),{redirect:undefined,written:'fa'}));
test('unknown stored language and query are safely ignored',()=>assert.deepEqual(launch({saved:'xx',search:'?ui=xx'}),{redirect:undefined,written:'en'}));
test('language links still work when local storage is unavailable',()=>assert.deepEqual(launch({page:'fa',search:'?ui=fa',blocked:true}),{redirect:undefined,written:undefined}));
test('both actual pages expose explicit language links and direction',()=>{for(const [file,lang,dir] of [['index.html','en','ltr'],['fa.html','fa','rtl']]){const html=readFileSync(new URL('../'+file,import.meta.url),'utf8');assert.ok(html.includes(`<html lang="${lang}" dir="${dir}">`));assert.ok(html.includes('src="interface-language.js"'));assert.ok(html.includes('href="index.html?ui=en" data-ui-lang="en"'));assert.ok(html.includes('href="fa.html?ui=fa" data-ui-lang="fa"'));}});
test('switch warns about draft, cancels navigation, preserves settings when confirmed',()=>{const oldDoc=globalThis.document,oldWindow=globalThis.window;let allowed=false,confirmations=0,prevented=0,saved=0,aborted=0;globalThis.document={documentElement:{lang:'fa'}};globalThis.window={confirm(message){confirmations++;assert.match(message,/پیش‌نویس/);return allowed;}};const g=Object.assign(Object.create(BookGenerator.prototype),{isGenerating:true,currentMarkdown:'draft',elements:{topic:{value:''},customPrompt:{value:''}},saveSettings(){saved++;},controller:{abort(){aborted++;}}});const event={button:0,preventDefault(){prevented++;}};try{g.handleLanguageSwitch(event,'fa');assert.equal(prevented,1);assert.equal(confirmations,0);g.handleLanguageSwitch(event,'en');assert.equal(prevented,2);assert.equal(saved,0);assert.equal(aborted,0);allowed=true;g.handleLanguageSwitch(event,'en');assert.equal(saved,1);assert.equal(aborted,1);}finally{globalThis.document=oldDoc;globalThis.window=oldWindow;}});
test('exported code-copy labels follow the output language, not the interface',()=>{for(const [lang,copy,copied] of [['fa','📋 کپی','✓ کپی شد'],['en','📋 Copy','✓ Copied'],['ar','📋 نسخ','✓ تم النسخ']]){const g=Object.assign(Object.create(BookGenerator.prototype),{bookLanguage:lang});const html=g.generateFullHTML('```js\nconst x=1;\n```','Title');assert.ok(html.includes(`>${copy}</button>`));assert.ok(html.includes(copied));}});
test('built-in API errors are localized without changing the model request',async()=>{const oldDoc=globalThis.document;try{globalThis.document={documentElement:{lang:'fa'}};await assert.rejects(API.generateCompletion({prompt:''}),/پرامپت خالی/);globalThis.document.documentElement.lang='en';await assert.rejects(API.generateCompletion({prompt:''}),/Prompt is empty/);}finally{globalThis.document=oldDoc;}});
