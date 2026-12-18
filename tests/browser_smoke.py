"""Browser smoke test with in-memory assets and mocked fetch (no network).
Requires pip install playwright; playwright install chromium.
Run from the repository root. --screenshots saves actual UI with fixture data.
"""
import argparse, json, os, re
from pathlib import Path
from playwright.sync_api import sync_playwright
parser=argparse.ArgumentParser();parser.add_argument('--screenshots',action='store_true');args=parser.parse_args()
root=Path(__file__).resolve().parents[1]
fixtures={
'en':['Practical JavaScript','Getting started','Variables','## Chapter 1: Getting started\n\n### Variables\n\nA variable stores a value.\n\n```js\nconst title = "Hello, world!";\nconsole.log(title);\n```\n\n| Concept | Example |\n| --- | --- |\n| Constant | `const` |\n\n**Review:** What does a variable store?'],
'fa':['آموزش جاوااسکریپت','شروع کار','متغیرها','## فصل ۱: شروع کار\n\n### متغیرها\n\nمتغیر یک مقدار را ذخیره می‌کند.\n```js\nconst x = 1;\n```'],
'ar':['تعلم جافاسكريبت','البداية','المتغيرات','## الفصل 1: البداية\n\n### المتغيرات\n\nيخزن المتغير قيمة.\n```js\nconst x = 1;\n```']}
mock_js='''globalThis.state={lang:'en',requests:[],empty:false}; globalThis.downloads=[];
const fixtures=FIXTURES;
window.fetch=async function(url,opts={}){
 if(opts.method==='GET') return new Response('{"status":"ok"}',{headers:{'content-type':'application/json'}});
 const data=JSON.parse(opts.body);state.requests.push(data);const [title,chapter,section,body]=fixtures[state.lang];
 const text=state.empty?'':data.messages[0].content.includes('outline editor')?JSON.stringify({title,chapters:[{number:1,title:chapter,sections:[section]}]}):body;
 const stream=Array.from(text).map(c=>'data: '+JSON.stringify({choices:[{delta:{content:c}}]})+'\\n\\n').join('')+'data: [DONE]\\n\\n';
 return new Response(stream,{headers:{'content-type':'text/event-stream'}});
};
const realCreate=URL.createObjectURL.bind(URL); URL.createObjectURL=(blob)=>{downloads.push({type:blob.type,promise:blob.text()});return realCreate(blob);};
HTMLAnchorElement.prototype.click=function(){if(this.download&&downloads.length) downloads.at(-1).name=this.download;};
'''.replace('FIXTURES',json.dumps(fixtures,ensure_ascii=False))
def source(file):
    s=(root/file).read_text(encoding='utf-8')
    s=re.sub(r'^import .*?;\s*$', '',s,flags=re.M);s=re.sub(r'^export (?:default API;|\{[^}]*\};)\s*$', '',s,flags=re.M);s=s.replace('export const ','const ')
    return s
# app.js contains a literal closing script inside its export template; injecting via add_script_tag avoids HTML parsing it.
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH') or None,headless=True,args=['--no-sandbox'])
    page=browser.new_page(viewport={'width':1440,'height':1000},reduced_motion='reduce');errors=[];page.on('pageerror',lambda err: errors.append(str(err)))
    def load(file):
        html=(root/file).read_text(encoding='utf-8');html=re.sub(r'<link[^>]+>','',html);html=re.sub(r'<script[^>]*src=[^>]+></script>','',html)
        page.set_content(html);page.add_style_tag(content=(root/'style.css').read_text());page.add_script_tag(content=mock_js+'\n'+source('locales.js')+'\n'+source('api.js')+'\n'+source('app.js')+'\nnew BookGenerator();');page.add_script_tag(content=(root/'atoms.js').read_text())
    for lang,ui,expected in [('en','index.html','Completed'),('fa','fa.html','تکمیل شد'),('ar','index.html','Completed')]:
        page.close();page=browser.new_page(viewport={'width':1440,'height':1000},reduced_motion='reduce');page.on('pageerror',lambda err:errors.append(str(err)));load(ui);page.evaluate('(lang)=>state.lang=lang',lang)
        page.locator('#topic').fill(fixtures[lang][0]);page.locator('#language').select_option(lang);page.locator('#chapters').fill('1');page.locator('#sections').fill('1');page.locator('#pages').fill('5')
        assert page.locator('html').get_attribute('dir')==('rtl' if ui=='fa.html' else 'ltr')
        page.locator('#testConnectionBtn').click();page.locator('#connectionStatus.connected').wait_for(timeout=5000)
        if args.screenshots and lang in ('en','fa'):
            page.evaluate('window.scrollTo(0,0)');page.screenshot(path=str(root/'assets'/f'interface-{lang}.png'))
        page.locator('#generateBtn').click();page.locator('#statusText.success').wait_for(timeout=5000);assert page.locator('#statusText').inner_text()==expected
        assert page.evaluate('state.requests.length')==2;assert fixtures[lang][2] in page.locator('#bookPreview').inner_text()
        assert page.locator('#bookPreview').get_attribute('dir')==('ltr' if lang=='en' else 'rtl')
        for button,extension in [('downloadHtmlBtn','html'),('downloadMdBtn','md')]:
            page.locator('#'+button).click();result=page.evaluate('async()=>({name:downloads.at(-1).name,content:await downloads.at(-1).promise})');assert result['name'].endswith('.'+extension);assert fixtures[lang][2] in result['content']
            if extension=='html':assert f'lang="{lang}"' in result['content']
        if args.screenshots and lang=='en':page.locator('#previewContainer').screenshot(path=str(root/'assets'/'preview-example.png'))
        print(f'PASS: {lang} output, {ui} interface, connection, streaming, both export blobs')
    page.locator('#topic').fill('');page.locator('#customPrompt').fill('Write a small example');page.locator('#language').select_option('en');page.evaluate("state.lang='en';state.requests=[]");page.locator('#generateBtn').click();page.locator('#statusText.success').wait_for(timeout=5000);assert page.evaluate('state.requests.length')==1;print('PASS: custom-only mode')
    page.evaluate('state.empty=true');page.locator('#generateBtn').click();page.locator('#statusText.error').wait_for(timeout=5000);assert page.locator('#downloadHtmlBtn').is_disabled();print('PASS: empty response rejected')
    page.set_viewport_size({'width':390,'height':844});assert page.evaluate('document.documentElement.scrollWidth <= window.innerWidth');assert page.locator('a[data-ui-lang="fa"]').count()==1;print('PASS: mobile layout and language link present')
    assert not errors, errors
    browser.close()
