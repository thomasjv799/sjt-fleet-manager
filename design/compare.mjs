import {demo} from '../tests/demo.mjs'
import fs from 'node:fs'
export async function compare(){
const style=fs.readFileSync('design/themes.css','utf8')
const frame=(await demo()).replace('</style>',style+'</style>').replace('</body>','')+
`<script>
const observer=new MutationObserver(()=>{
 const btn=document.querySelector(".login button")
 if(btn){observer.disconnect();btn.click()}
})
observer.observe(document.body,{subtree:true,childList:true})
function decorate(){
 if(!window.document)return
 const title=document.querySelector('header h1')
 if(title?.textContent==='Overview')title.textContent='Welcome back, Thomas'
 const label=document.querySelector('aside .brand small')
 if(label&&!label.dataset.since){label.dataset.since='yes';label.insertAdjacentHTML('afterend','<span class="since">SINCE 1999</span>')}
}
new MutationObserver(decorate).observe(document.body,{childList:true,subtree:true})
</script>`
return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>SJT · Design review</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#dadde3;font:14px -apple-system,BlinkMacSystemFont,Arial,sans-serif;color:#101b30;display:flex;flex-direction:column;height:100dvh}header,div{display:flex;align-items:center;gap:5px}header{background:#fff;padding:12px 2vw;justify-content:space-between;box-shadow:0 1px 10px #14234914;z-index:1}small{display:block;color:#667082;margin-top:3px}button{background:#f4f6fa;color:inherit;border:0;padding:11px 15px;font:600 13px Arial;border-radius:24px;cursor:pointer}button[aria-pressed=true]{background:#11274a;color:white}main{flex:1;min-height:0;overflow:auto;display:flex}iframe{border:0;display:block;width:100%;height:100%;margin:auto;background:#fff}main.phone iframe{width:min(390px,100%);max-height:844px;border-radius:24px;box-shadow:0 12px 35px #1a26462b}main.phone{padding:12px 0}main.desktop iframe{min-width:1180px}@media(max-width:850px){header{flex-wrap:wrap;justify-content:center;gap:7px}strong{display:none}button{font-size:11px;padding:9px 8px}}
</style><header><strong>St Joseph’s<small>Design review · Sample data</small></strong>
<div id="theme"><button data-value="heritage">Heritage</button><button data-value="glass">Liquid Glass</button><button data-value="auto">Automotive Premium</button></div>
<div id="size"><button data-value="fit">Fit</button><button data-value="desktop">Desktop</button><button data-value="phone">Mobile</button></div></header>
<main><iframe title="Interactive fleet dashboard"></iframe></main><script>
const frame=document.querySelector('iframe'), main=document.querySelector('main')
let theme='heritage'
function choose(b){
 for(const item of b.parentElement.children)item.setAttribute('aria-pressed',String(item===b))
 if(b.parentElement.id==='theme'){
 theme=b.dataset.value
 frame.contentDocument.documentElement.dataset.look=theme
 }else main.className=b.dataset.value
}
document.querySelectorAll('button').forEach(b=>b.onclick=()=>choose(b))
choose(document.querySelector('#size button'))
choose(document.querySelector('#theme button'))
frame.onload=()=>frame.contentDocument.documentElement.dataset.look=theme
frame.srcdoc=new TextDecoder().decode(Uint8Array.from(atob('${Buffer.from(frame).toString("base64")}'),x=>x.charCodeAt(0)))
</script></html>`
}
if(process.argv[2]==='export')fs.writeFileSync('dist-demo.html',await compare())
