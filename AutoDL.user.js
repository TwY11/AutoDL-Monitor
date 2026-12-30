// ==UserScript==
// @name         AutoDL 实例与自动租赁
// @namespace    AutoDL-Monitor
// @version      2.0.7
// @homepageURL  https://github.com/TwY11/AutoDL-Monitor
// @updateURL    https://raw.githubusercontent.com/TwY11/AutoDL-Monitor/main/AutoDL.user.js
// @downloadURL  https://raw.githubusercontent.com/TwY11/AutoDL-Monitor/main/AutoDL.user.js
// @description  从实例列表克隆或使用基础镜像新租，一次一台，按量单卡。
// @match        https://www.autodl.com/*
// @grant        GM_notification
// @noframes
// @run-at       document-idle
// ==/UserScript==
(() => {
'use strict';
const LIST='/console/instance/list', NEW='/create', CLONE='/cloneInstance';
const KEY='adl-v2-order', S=sessionStorage, L=localStorage, sleep=n=>new Promise(r=>setTimeout(r,n));
const all=(q,p=document)=>Array.from(p.querySelectorAll(q)), txt=e=>e?.innerText?.trim()||'';
const visible=e=>!!e?.getClientRects().length && getComputedStyle(e).visibility!=='hidden';
const exact=(q,s,p)=>all(q,p).find(e=>visible(e)&&txt(e)===s);
const labels=()=>all('label').filter(e=>visible(e)&&e.querySelector('input'));
const input=e=>e?.querySelector('input'), yes=e=>!!input(e)?.checked;
const checked=s=>labels().some(e=>txt(e)===s&&yes(e));
const q=()=>new URLSearchParams(location.search);
const path=()=>location.pathname.replace(/\/$/,'');
const busy=()=>all('.el-loading-mask,.el-message-box__wrapper,[role=dialog]').some(visible);
const read=(store,k)=>JSON.parse(store.getItem(k)||'null');
const order=()=>read(L,KEY);
const err=s=>{throw Error(s)};
const notify=s=>{try{GM_notification({title:'AutoDL 自动租赁',text:s,timeout:20000})}catch{document.title=s}};
function instances(){
 return all('tr').flatMap(r=>{
   let c=r.cells;if(c.length<4||!visible(r))return [];
   let [host,id,...name]=txt(c[0]).split(/\n+/).map(x=>x.trim());
   if(!/^[\w]+-[\w]+$/.test(id||'')||!host.includes('/'))return [];
   return [{r,id,host,name:name.join(' '),state:txt(c[1]).replace(/\n/g,' · '),gpu:txt(c[2]).split('\n')[0]}];
 });
}
function models(){
 return labels().flatMap(l=>{
   let m=txt(l).match(/^(.+?)\s*[（(](\d+)\s*\/\s*(\d+)[）)]$/);
   return m&&input(l).type==='checkbox'&&!/^CPU/i.test(m[1])?[{l,name:m[1].trim(),free:+m[2],total:+m[3]}]:[];
 });
}
const area=()=>labels().find(l=>yes(l)&&/区$/.test(txt(l))&&input(l).type==='radio');
const imageBox=()=>all('input').find(e=>visible(e)&&e.placeholder?.includes('框架名称'));
const parts=s=>s.split('/').map(v=>v.trim());
const image=()=>parts(imageBox()?.value||'').join(' / ');
function config(){
 const clone=path()===CLONE,p=q(),zone=txt(area()),id=clone?p.get('id'):'';
 if(!zone||!checked('按量计费')||!checked('1')||(!clone&&path()!==NEW))return null;
 if(clone&&(!id||!document.body.innerText.includes(id)||p.get('copy_data_disk')!=='1'||p.get('expand_size')!=='0'))return null;
 if(!clone&&(!checked('基础镜像')||parts(image()).length!==4||!parts(image()).every(Boolean)))return null;
 let img=clone?p.get('image_cuda'):image().split('/').pop().trim();
 if(!/^\d+\.\d+$/.test(img||''))return null;
 return {zone,id,im:clone?location.search:image(),cuda:img};
}
function version(s){let [a,b]=s.split('.');return +a*1000+ +b}
function hosts(model,cuda,cap){
 return all('tr').flatMap(r=>{
  const c=r.cells;if(!visible(r)||c.length!==9||txt(c[2]).split('\n')[0].trim()!==model)return [];
  const radio=r.querySelector('input[type=radio]'),m=txt(c[7]).match(/CUDA\s*[:：]\s*(\d+\.\d+)/i);
  const price=Number(txt(c[8]).match(/[￥¥]\s*([\d.]+)\s*\/时/)?.[1]);
  if(!radio||radio.disabled||!/^\s*[1-9]\d*\s*\//.test(txt(c[3]))||!m||version(m[1])<version(cuda)||!(price>0&&price<=cap))return [];
  return [{r,radio,id:txt(c[0]),price,model}];
 }).sort((a,b)=>a.price-b.price);
}
const panel=document.createElement('div');
panel.style.cssText='position:fixed;right:14px;top:74px;z-index:1999;max-width:94vw';
const root=panel.attachShadow({mode:'open'}), $=id=>root.getElementById(id);
root.innerHTML=`<style>
*{box-sizing:border-box}section{font:14px/1.5 system-ui,sans-serif;width:340px;max-width:94vw;background:white;color:#183045;border:1px solid #c6d9df;box-shadow:0 5px 28px #14364829;border-radius:14px;overflow:hidden}
main{padding:14px;max-height:min(72vh,calc(100vh - 66px));overflow:auto}
#fold{display:flex;align-items:center;justify-content:space-between;gap:8px;border:none;border-radius:0;margin:0;padding:11px 15px;background:#103747;color:white;cursor:grab;font-weight:600;touch-action:none;user-select:none;white-space:nowrap}
#fold:active{cursor:grabbing}#fold:focus-visible{outline:2px solid #69ead1;outline-offset:-4px}
#fold span{font-size:12px;color:#bde2e5;font-weight:400}
#shell.mini{width:max-content;border:0;border-radius:24px;box-shadow:0 3px 12px #10374735}
#shell.mini #fold{padding:8px 15px;background:#076857}
#shell.mini #fold span{display:none}
select,input,button{font:inherit;padding:7px;border:1px solid #b4c7cc;border-radius:7px;background:white;color:#103747;width:100%;margin:3px 0 8px}
button{cursor:pointer}button.go{background:#007763;color:white;border:none}button:disabled{opacity:.55;cursor:default}
small,output{display:block;white-space:pre-line;overflow-wrap:anywhere;padding:5px 0 10px}output{font-size:13px;color:#065949;background:#edf7f4;padding:9px;border-radius:6px}
nav{display:flex;gap:6px}[hidden]{display:none!important}</style>
<section id="shell"><button id="fold" type="button" aria-controls="main" aria-expanded="true">自动租赁<span>v2.0.7　收起 −</span></button><main id="main">
<nav><button id="list">我的实例 / 克隆</button><button id="new">租用新实例</button></nav>
<div id="sources"><select id="source"></select><small id="info"></small><button id="clone" class="go">克隆所选实例 · 复制数据盘</button><button id="refresh">刷新实例状态</button></div>
<div id="rent"><small id="summary"></small>目标显卡<select id="gpu"></select>备选显卡<select id="alt"></select>
最高单价（元 / 小时）<input id="cap" type="number" min="0.01" step="0.01" placeholder="必填，不超过此价格">
<small>按量 · 单卡 · 一台 · 不扩容。先选好地区和镜像。每轮约 5 秒，发现合适主机自动付费创建。</small>
<button class="go" id="start">开始监控并自动租赁</button></div>
<button id="stop" hidden>停止监控</button><output id="msg">正在读取页面…</output>
<button id="reset" hidden>已核对实例列表，解除提交锁</button></main></section>`;
const say=s=>$('msg').textContent=s;
function mountFloat(){
 const key='adl-float-v1',handle=$('fold'),body=$('main'),shell=$('shell');
 let saved={},drag=null,suppress=false;
 try{saved=read(L,key)||{}}catch{}
 function saveFloat(){try{L.setItem(key,JSON.stringify(saved))}catch{}}
 function place(){
  if(!panel.isConnected)return;
  const w=document.documentElement.clientWidth,h=document.documentElement.clientHeight;
  const box=panel.getBoundingClientRect();
  const x=Number.isFinite(saved.x)?saved.x:w-box.width-14;
  const y=Number.isFinite(saved.y)?saved.y:74;
  panel.style.right='auto';
  panel.style.left=Math.max(6,Math.min(x,w-box.width-6))+'px';
  panel.style.top=Math.max(6,Math.min(y,h-box.height-6))+'px';
 }
 function fold(){
  body.hidden=saved.mini===true;
  shell.classList.toggle('mini',body.hidden);
  handle.setAttribute('aria-expanded',String(!body.hidden));
  place();
 }
 handle.onpointerdown=e=>{
  if(e.button!==0||e.isPrimary===false||drag)return;
  suppress=false;
  const rect=panel.getBoundingClientRect();
  handle.setPointerCapture(e.pointerId);
  drag={id:e.pointerId,x:e.clientX,y:e.clientY,left:rect.left,top:rect.top};
 };
 handle.onpointermove=e=>{
  if(!drag||drag.id!==e.pointerId)return;
  const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
  if(!suppress&&Math.hypot(dx,dy)<5)return;
  suppress=true;saved.x=drag.left+dx;saved.y=drag.top+dy;place();
 };
 handle.onpointerup=handle.onpointercancel=handle.onlostpointercapture=e=>{
  if(!drag||drag.id!==e.pointerId)return;
  drag=null;
  if(suppress){saved.x=parseFloat(panel.style.left);saved.y=parseFloat(panel.style.top);saveFloat()}
 };
 handle.onclick=e=>{
  if(suppress&&e.detail!==0){suppress=false;return}
  saved.mini=!body.hidden;fold();saveFloat();
 };
 window.addEventListener('resize',place);
 if(typeof ResizeObserver!=='undefined')new ResizeObserver(place).observe(panel);
 fold();
}
let task=null, running=false, current='',deadline=0;
// 面板按标签页、模式和地区保留选择，运行中的订单优先。
function prefKey(){
 const zone=txt(area());
 return zone?'adl-gpu-v1:'+path()+':'+zone:'';
}
function listedGPU(names){return names.every(name=>models().some(m=>m.name===name))}
function rememberGPU(){
 const key=prefKey();
 if(key&&key===$('gpu').dataset.zone&&$('gpu').value&&!order())
  S.setItem(key,JSON.stringify([$('gpu').value,$('alt').value]));
}
function drawGPU(o,ms,items){
 const key=prefKey(),active=o&&o.url===location.href?o:null;
 const saved=key&&read(S,key);
 const has=name=>ms.some(m=>m.name===name);
 const [primary,backup='']=active?.models||saved||[
  has('RTX 3090')?'RTX 3090':ms[0]?.name||'',
  has('RTX 3080 Ti')&&has('RTX 3090')?'RTX 3080 Ti':''
 ];
 const missing=[primary,backup].filter(n=>n&&!has(n));
 for(const name of new Set(missing))items.push([name,name+'（当前列表未显示）']);
 $('gpu').dataset.zone=key;
 options($('gpu'),items,primary);
 options($('alt'),[['','无'],...items],backup);
 if(active)$('cap').value=String(active.cap);
 return !!key&&!!primary&&!missing.length;
}
for(const id of ['gpu','alt'])$(id).onchange=()=>{rememberGPU();render()};
function render(){
 let p=path(),list=p===LIST, rent=[NEW,CLONE].includes(p);
 if(!list&&!rent){panel.remove();return}
 if(!panel.isConnected)document.body.append(panel);
 $('sources').hidden=!list;$('rent').hidden=!rent;
 let o=order(),locked=!!o;
 $('stop').hidden=o?.state!=='watch';
 $('reset').hidden=!(o&&(o.state==='submit'||Date.now()-o.time>90000)&&list);
 for(const id of ['start','alt','gpu','cap','clone','new','source'])$(id).disabled=locked;
 if(locked&&(!running||o.state==='submit'))say(o.state==='submit'?'已尝试提交 '+o.model+'。请在实例列表核实，未确认前禁止重复下单。':'监控任务已锁定：'+o.models.join(' / ')+'。可在此停止。');
 if(list){
  let rows=instances(),sel=$('source'),old=sel.value||S.getItem('adl-last');
  let items=rows.map(i=>[i.id,i.host+' · '+i.name+' · '+i.state]);
  options(sel,items,old);
  let i=rows.find(x=>x.id===sel.value);
  $('info').textContent=i?[i.id,i.state,i.gpu].join('\n'):'当前页无可识别实例';
  $('source').disabled=locked||openingClone;
  $('clone').disabled=locked||openingClone||!i||!i.state.startsWith('已关机');
  if(!locked)say('读取当前列表页。仅对已关机实例发起克隆，不自动关机。');
 }else{
  let c=config(),ms=models(),items=ms.map(x=>[x.name,x.name+'　'+x.free+'/'+x.total]);
  const ready=drawGPU(o,ms,items);
  $('summary').textContent=c?(c.id?'克隆 · '+c.id+' · 复制数据盘':'新租 · '+c.im)+'\n'+c.zone+' · CUDA '+c.cuda:'请核对单卡、按量、基础镜像或克隆参数';
  if(p===NEW){
   const target=o?.url===location.href?o:c;
   $('summary').textContent=target?'新租 · '+target.zone+' · 按量单卡\n基础镜像 · '+target.im:
     '新租 · '+(txt(area())||'未选地区')+'\n'+(baseIssue()||'请在页面选择完整的基础镜像（框架、版本、Python、CUDA）');
  }
  $('start').disabled=locked||!c||!ms.length||!ready;
  if(!locked&&ms.length&&!ready){say('已选型号不在当前列表，请重新选择或将备选设为无。');return}
  if(!locked&&!deadline)say('待启动。只在一个标签页运行，先停用旧脚本。');
 }
}
function options(el,items,want){
 let sig=JSON.stringify([items,want]);
 if(el.dataset.sig===sig)return;
 el.dataset.sig=sig;el.replaceChildren(...items.map(([v,t])=>new Option(t,v)));
 if(items.some(([v])=>v===want))el.value=want;
}
$('source').onchange=()=>{S.setItem('adl-last',$('source').value);render()};
$('refresh').onclick=()=>location.reload();
$('list').onclick=()=>{if(!order()||order().state!=='watch'||confirm('离开本页将中断本页监控，继续？'))location.assign(LIST)};
$('new').onclick=()=>{if(!order())location.assign(NEW)};
let openingClone=false;
async function waitClone(find,ms=4000){
 const end=Date.now()+ms;
 do{const el=find();if(el)return el;await sleep(80)}while(Date.now()<end);
 return null;
}
function cloneItem(more){
 const wrapper=more.closest('.el-dropdown');
 const ids=[more.getAttribute('aria-controls'),wrapper?.getAttribute('aria-describedby')];
 for(const id of ids){
  const menu=id&&document.getElementById(id);
  if(!menu||!visible(menu)||menu.closest('[aria-hidden="true"]'))continue;
  const items=all('li,[role=menuitem]',menu).filter(el=>visible(el)&&
    /^克隆实例(新)?$/.test(txt(el).replace(/\s+/g,''))&&
    !el.matches('[aria-disabled=true],.is-disabled,[disabled]'));
  if(items.length===1)return items[0];
 }
 return null;
}
function cloneDialog(){
 return all('.el-dialog,[role=dialog]').find(e=>visible(e)&&txt(e).includes('克隆实例')&&exact('label','系统盘',e)&&exact('label','数据盘',e));
}
$('clone').onclick=async()=>{
 if(openingClone||order())return;
 const id=$('source').value;
 const selected=()=>instances().find(v=>v.id===id&&v.state.startsWith('已关机'));
 const i=selected();if(!i)return;
 openingClone=true;render();
 try{
  if(busy()||cloneDialog())err('请先关闭已打开的弹窗，再点击克隆');
  const more=exact('button','更多',i.r);
  if(!more)err('所选行未找到更多按钮，请刷新实例列表');
  const check=()=>{
   if(order()||path()!==LIST||$('source').value!==id||selected()?.r!==i.r||!i.r.contains(more))
    err('源实例或页面已改变，已取消本次操作');
  };
  S.setItem('adl-last',id);
  say('正在打开所选实例的克隆菜单…');
  more.scrollIntoView({block:'nearest',inline:'nearest'});
  const drop=more.closest('.el-dropdown');
  if(!cloneItem(more)){
   // Element 的悬停菜单可能将事件绑定在外层或按钮上。
   for(const target of [drop,more].filter(Boolean)){
    target.dispatchEvent(new MouseEvent('mouseenter'));
   }
   more.dispatchEvent(new MouseEvent('mouseover',{bubbles:true}));
  }
  let item=await waitClone(()=>cloneItem(more),1300);
  if(!item){
   check();more.click();
   item=await waitClone(()=>cloneItem(more));
  }
  check();
  if(!item||item!==cloneItem(more))err('所选实例的克隆菜单未展开或不可用，请检查关机状态后重试');
  item.click();
  const d=await waitClone(cloneDialog);
  if(!d)err('未检测到克隆弹窗，请检查页面提示');
  check();
  const disk=exact('label','数据盘',d);
  if(!yes(disk))disk.click();
  const next=await waitClone(()=>{
   const b=exact('button','继续',d);
   return visible(d)&&yes(exact('label','数据盘',d))&&yes(exact('label','系统盘',d))&&b&&!b.disabled&&b;
  });
  check();
  if(!next)err('未确认两个磁盘均已勾选，请检查克隆弹窗');
  next.click();
 }catch(e){alert(e.message)}
 finally{openingClone=false;render()}
};
function atomic(fn){
 if(!navigator.locks)return err('浏览器不支持跨标签锁，未下单');
 return navigator.locks.request(KEY,fn);
}
function clear(s){
 running=false;task=null;S.removeItem(KEY);deadline=1;say(s);render();
}
$('stop').onclick=()=>atomic(()=>{if(order()?.state==='watch'){L.removeItem(KEY);clear('已停止监控')}});
$('reset').onclick=()=>{
 if(path()!==LIST||!confirm('已核查订单和实例，确定解除锁？此操作不会取消已提交的订单。'))return;
 let before=L.getItem(KEY);
 atomic(()=>{if(before===L.getItem(KEY)){L.removeItem(KEY);clear('已解锁')}})
};
function save(t){L.setItem(KEY,JSON.stringify(t))}
function valid(){
 let o=order();return task&&o?.token===task.token&&o.state==='watch'&&S.getItem(KEY)===task.token&&location.href===task.url;
}
function guard(){
 if(!valid())err('任务已停止或页面已改变');
 if(/操作频繁|请求频繁|访问过于频繁|验证码|请先登录|登录已过期|Too Many Requests/i.test(document.body.innerText))err('登录或限流异常');
}
async function pause(msg){
 await atomic(()=>{if(task&&order()?.token===task.token&&order().state==='watch')L.removeItem(KEY)});
 clear(msg);notify(msg);
}
$('start').onclick=async()=>{
 try{
  let c=config(),cap=+$('cap').value,models=[...new Set([$('gpu').value,$('alt').value].filter(Boolean))];
  if(Object.keys(S).some(k=>/^autodl_monitor_\d+$/.test(k)&&S.getItem(k)==='1'))return alert('请先停止旧版监控并关闭旧标签页，重新打开租赁页');
  if(!c||!models.length||!Number.isFinite(cap)||cap<=0)return alert('请填写最高时价并核对配置');
  if(prefKey()!==$('gpu').dataset.zone||!$('gpu').value||!listedGPU(models))return alert('请重新核对地区和显卡型号');
  rememberGPU();
  if(!confirm([c.id?'克隆 '+c.id+'，复制数据盘':'新租 · 基础镜像 '+c.im,c.zone+' · '+models.join(' / '),'单卡按量，最高 ￥'+cap+'/时，不扩容。','自动提交一台，开机后持续计费，确认启动？'].join('\n')))return;
  await atomic(()=>{
   if(order())return err('已有任务或未核实的提交');
   task={...c,cap,models,url:location.href,token:crypto.randomUUID(),state:'watch',time:Date.now()};
   S.setItem(KEY,task.token);save(task);
  });
  if(c.id)location.reload();else startCycle();
 }catch(e){alert(e.message)}
};
const same=()=>{let c=config();return c&&['zone','id','im','cuda'].every(k=>task[k]===c[k])};
function baseIssue(expected){
 const z=txt(area());
 if(!z)return '未读取到地区';
 if(expected&&z!==expected)return '地区未恢复，要求 '+expected+'，当前 '+z;
 if(!checked('按量计费'))return '请选按量计费';
 if(!checked('1'))return '请将 GPU 数量设为 1';
 return '';
}
async function waitSetting(fn,reason,rounds=32){
 for(let i=0;i<rounds;i++){
  guard();const result=fn();if(result)return result;
  await sleep(150);
 }
 guard();err(typeof reason==='function'?reason():reason);
}
async function prepareNew(){
 if(path()!==NEW)err('新租页面已改变');
 if(txt(area())!==task.zone){
  const z=await waitSetting(()=>labels().find(l=>txt(l)===task.zone&&input(l).type==='radio'&&!input(l).disabled),'目标地区不可选：'+task.zone);
  if(!yes(z))z.click();
  await settle(700);
 }
 await waitSetting(()=>!baseIssue(task.zone)&&models().some(m=>task.models.includes(m.name))&&!busy(),
  ()=>baseIssue(task.zone)||'目标地区未加载所选显卡，请核对型号',60);
}
async function restoreImage(){
 if(same())return;
 if(baseIssue(task.zone))err(baseIssue(task.zone));
 const wanted=parts(task.im);
 if(wanted.length!==4||!wanted.every(Boolean)||wanted[3]!==task.cuda)err('启动时的基础镜像不完整，请重新选择');
 say('正在恢复基础镜像：'+task.im);
 if(!checked('基础镜像')){
  const radio=await waitSetting(()=>exact('label','基础镜像'),'未找到基础镜像选项');
  if(!input(radio)||input(radio).disabled)err('基础镜像不可选');
  radio.click();await settle();
 }
 const box=await waitSetting(()=>checked('基础镜像')&&imageBox(),'基础镜像选择框未加载');
 if(same())return;
 const columns=()=>all('.el-cascader-menu[role=menu]').filter(visible);
 if(!columns().length)box.click();
 const keys=['框架名称','框架版本','Python版本','CUDA版本'];
 for(let k=0;k<4;k++){
  if(same())return;
  const item=await waitSetting(()=>{
   const col=columns()[k];if(!col)return null;
   const matches=all('[role=menuitem]',col).filter(e=>visible(e)&&
    !e.matches('[aria-disabled=true],.is-disabled')&&
    txt(e).replace(/^(框架名称|框架版本|Python版本|CUDA版本)\s*/,'').trim()===wanted[k]);
   return matches.length===1&&matches[0];
  },'无法恢复'+keys[k]+'：'+wanted[k]+'，未提交订单');
  if(k===3||item.getAttribute('aria-expanded')!=='true')item.click();
  await sleep(180);guard();
 }
 await waitSetting(same,()=>'镜像不一致，要求 '+task.im+'，当前 '+(image()||'空'));
 await settle(350);
}
async function settle(ms=450){
 await sleep(ms);guard();
 for(let n=0;n<16&&busy();n++){await sleep(250);guard()}
 if(busy())err('页面有弹窗或未加载完成，已暂停');
}
async function choose(name){
 let get=()=>models().find(x=>x.name===name);
 let g=get();if(!g||input(g.l).disabled)return false;
 if(!yes(g.l)){g.l.click();await settle()}
 for(const m of models()){
  if(m.name!==name&&yes(m.l)){m.l.click();await settle()}
 }
 return yes(get()?.l)&&models().filter(m=>yes(m.l)).length===1;
}
function verify(h){
 guard();
 const s=document.body.innerText,model=models().filter(m=>yes(m.l));
 if(!same()||busy()||!task.id&&!document.body.innerText.replace(/\s+/g,'').includes(h.model.replace(/\s+/g,'')+'*1卡')||model.length!==1||model[0].name!==h.model||!model[0].free)err('配置已变化，已停止');
 const picked=hosts(h.model,task.cuda,task.cap).find(x=>x.radio.checked&&x.id===h.id&&x.price===h.price);
 const price=Number(s.match(/配置费用[：:]\s*[￥¥]\s*([\d.]+)\s*\/时/)?.[1]);
 if(!picked||!h.id||price!==h.price||price>task.cap)err('主机或价格未能核实');
 const exp=all('input').find(e=>visible(e)&&e.placeholder?.includes('容量范围'));
 if(!labels().some(l=>txt(l)==='需要扩容')||checked('需要扩容')||exp&&Number(exp.value)!==0)err('数据盘扩容未关闭');
 const daily=s.match(/日常费用[：:]\s*[￥¥]\s*([\d.]+)/);
 if(daily&&Number(daily[1])!==0)err('发现额外日费');
 const buttons=all('button').filter(b=>visible(b)&&txt(b)==='创建并开机');
 if(buttons.length!==1||buttons[0].disabled||buttons[0].matches('.is-disabled,.is-loading,[aria-disabled=true]'))err('创建按钮不可用');
 return buttons[0];
}
// 只认本轮提交后显示的明确库存拒绝提示，不能用页面库存数字判断订单失败。
function stockRejection(){
 const notices=[...all('[role=dialog],.el-message-box,.el-message'),
  ...all('[role=alert],[role=alertdialog],.el-notification,.el-message-box__message,.el-message__content,.el-notification__content')];
 for(const n of notices){
  if(!visible(n))continue;
  const msg=txt(n).replace(/\s+/g,'').replace(/,/g,'，');
  if(/当前主机已满租，?请更换其[它他]主机/.test(msg))return '当前主机已满租';
  if(/该主机空闲GPU数量不足，?请更换主机/i.test(msg))return '该主机空闲GPU数量不足';
 }
 return '';
}
async function submit(h){
 const sent=await atomic(()=>{
  let btn=verify(h);
  if(stockRejection())return false;
  task={...task,state:'submit',model:h.model,host:h.id,price:h.price,time:Date.now()};
  save(task);
  if(order()?.state!=='submit'||order()?.token!==task.token)err('提交锁写入失败');
  say('已锁定 '+h.model+'，提交中…');btn.click();return true;
 });
 if(sent===false)return retry('刷新过期库存提示',true);
 for(let i=0;i<80;i++){
  await sleep(150);
  if(path()===LIST||location.href!==task.url)break;
  const refusal=stockRejection();
  if(refusal){
   await atomic(()=>{
    const currentOrder=order();
    if(currentOrder?.token!==task.token||currentOrder.state!=='submit'||currentOrder.time!==task.time||
       currentOrder.host!==h.id||S.getItem(KEY)!==task.token||location.href!==task.url)return;
    task={...task,state:'watch',time:Date.now()};save(task);
   });
   if(valid())return retry(refusal+'，继续监控',true);
   break;
  }
 }
 S.removeItem(KEY);running=false;
 notify('已尝试创建 '+h.model+'，请核对实例列表。自动下单已锁定。');render();
}
async function retry(reason,stockDenied=false){
 guard();say(reason+'，等待刷新…');
 await sleep(Math.max(600,5000-performance.now()));
 if(valid()&&(task.id?same():path()===NEW&&!baseIssue(task.zone))&&!busy())location.reload();
 else if(valid()&&stockDenied)location.reload();
 else err('页面或配置已改变');
}
async function cycle(){
 running=true;render();say('正在读取实例和库存…');
 for(let n=0;n<60;n++){
  guard();
  if(area()&&models().length&&checked('按量计费')&&checked('1')&&!busy())break;
  await sleep(250);
 }
 guard();
 if(task.id){
  await waitSetting(same,()=>baseIssue(task.zone)||'克隆源、数据盘或镜像参数已改变',50);
 }else await prepareNew();
 const available=models().filter(m=>task.models.includes(m.name)&&m.free>0&&m.total>=m.free);
 if(!models().some(m=>task.models.includes(m.name)))err('页面中没有指定型号');
 const candidates=[];
 for(const m of available){
  guard();say('核对 '+m.name+' 的实际可租主机…');
  if(await choose(m.name)){
   await settle(350);candidates.push(...hosts(m.name,task.cuda,task.cap));
  }
 }
 let best=candidates.sort((a,b)=>a.price-b.price)[0];
 if(!best)return retry(available.length?'暂时无符合条件的主机':'暂无空闲');
 if(!await choose(best.model))return retry('主机已变化');
 let h=hosts(best.model,task.cuda,task.cap)[0];
 if(!h)return retry('主机已变化');
 if(!h.radio.checked){(h.radio.closest('label')||h.radio).click();await settle(650)}
 if(!task.id)await restoreImage();
 if(checked('需要扩容')){
  const exp=all('input').find(e=>visible(e)&&e.placeholder?.includes('容量范围'));
  if(!exp||Number(exp.value)!==0)err('发现数据盘扩容，请手动核对');
  exact('label','需要扩容').click();await settle();
 }
 await settle(350);await submit(h);
}
// 手动点创建时停止本标签页的自动循环，避免两次提交。
document.addEventListener?.('click',e=>{
 if(!e.isTrusted||!valid()||txt(e.target.closest?.('button'))!=='创建并开机')return;
 task={...task,state:'submit',model:'手动创建',time:Date.now()};
 save(task);S.removeItem(KEY);running=false;
},true);
function startCycle(){
 const o=order();
 if(o?.state==='watch'&&o.token===S.getItem(KEY)&&o.url===location.href){
  task=o;
  cycle().catch(e=>{
   if(order()?.state==='submit'){S.removeItem(KEY);running=false;render();notify('未确认订单，请检查实例列表');return}
   pause(e.message);
  });
 }
}
setInterval(()=>{
 if(current!==location.href){current=location.href;deadline=0}
 render();
},1000);
mountFloat();render();startCycle();
})();
