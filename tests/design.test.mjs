import {compare} from '../design/compare.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import {JSDOM} from 'jsdom'
const tick=()=>new Promise(r=>setTimeout(r,110))
test('design controls select three styles and both viewport presets without changing records',async()=>{
 const outer=new JSDOM(await compare(),{runScripts:'dangerously',beforeParse(w){w.TextDecoder=TextDecoder}})
 const doc=outer.window.document
 const frame=doc.querySelector('iframe')
 const app=new JSDOM(frame.srcdoc,{url:'https://example.test/',runScripts:'dangerously',beforeParse(w){w.structuredClone=structuredClone;w.scrollTo=()=>{}}})
 try{
 await tick()
 const root=app.window.document
 assert.equal(root.querySelector('header h1').textContent,'Welcome back, Thomas')
 const sum=root.querySelector('.hero h1').textContent
 for(const theme of ['heritage','glass','auto']){
 doc.querySelector('[data-value='+theme+']').click()
 assert.equal(frame.contentDocument.documentElement.dataset.look,theme)
 root.documentElement.dataset.look=theme
 for(const size of ['desktop','phone']){
 doc.querySelector('[data-value='+size+']').click()
 assert.equal(doc.querySelector('main').className,size)
 assert.equal(root.querySelector('.hero h1').textContent,sum)
 }
 }
 const sections=[...root.querySelectorAll('main section h2')].map(x=>x.textContent)
 assert.ok(sections.findIndex(t=>t.startsWith('Fleet documents'))>sections.indexOf('Upcoming trips'))
 const navButton=(label)=>[...root.querySelectorAll('nav button')].find(b=>b.textContent.trim().startsWith(label))
 assert.ok(navButton('Drivers'))
 navButton('Drivers').click();await tick()
 assert.equal(root.querySelector('header h1').textContent,'Drivers')
 assert.ok([...root.querySelectorAll('main button')].some(b=>b.textContent.includes('Create driver account')))
 assert.equal(root.querySelector('button[aria-label="Sign out"]').textContent.trim(),'Sign out')
 assert.ok(navButton('PitStop'))
 navButton('PitStop').click();await tick()
 assert.equal(root.querySelector('header h1').textContent,'PitStop')
 }finally{app.window.close();outer.window.close()}
})
