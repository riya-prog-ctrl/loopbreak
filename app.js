'use strict';
const $=id=>document.getElementById(id), L=Loop;
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const icon=n=>n?`<svg viewBox="0 0 24 24" class="icon" aria-hidden="true">${ICONS[n]||''}</svg>`:'';
const btn=(act,label,ic='',cls='',id='',opts='')=>`<button class="${cls}" data-act="${act}" data-id="${esc(id)}" ${opts}>${icon(ic)}${label}</button>`;
const tiny=(a,label,i,id='',opts='')=>btn(a,'',i,'tiny',id,`title="${esc(label)}" aria-label="${esc(label)}" ${opts}`);
const field=(label,id,value='',ph='',area=false)=>`<label>${label}${area?`<textarea id="${id}" rows="4" spellcheck="false" placeholder="${esc(ph)}">${esc(value)}</textarea>`:`<input id="${id}" value="${esc(value)}" placeholder="${esc(ph)}">`}</label>`;
const select=(id,label,choices,value)=>`<label>${label}<select id="${id}">${Object.entries(choices).map(([k,v])=>`<option value="${esc(k)}" ${value===k?'selected':''}>${esc(v)}</option>`).join('')}</select></label>`;
const roles={auto:'Detect from text',user:'Me',helper:'Assistant or helper',log:'Error or log',fact:'Reported fact',attempt:'Attempt',cause:'Possible cause'};
const types={fact:'Facts',attempt:'Attempts',cause:'Possible causes',advice:'Advice',unclear:'Needs clarification'};
const captions={fact:'Fact',attempt:'Attempt',cause:'Possible cause',advice:'Advice only',unclear:'Unclear',decision:'Decision'};
const typeIcons={fact:'CircleCheck',attempt:'History',cause:'Lightbulb',advice:'MessageSquareText',unclear:'CircleHelp'};
const outcomes={'':'Detect from reply','Result reported':'Result reported','Helped':'Helped','No change':'No change','New error':'New error','Unknown':'Unknown','Blocked':'Access denied or blocked'};
const el=$('dialog'),box=$('prompt'),space=$('workspace');
let active=null,model=null,stack=[],savedRev=0,list=false,review=[],timer,uploadTarget='home',sheet='',busy=false;
const dirty=()=>!!(active&&savedRev!==active.rev);
const draft=()=>!!(box.value||review.length);
const buttons=html=>`<div class="actions">${html}</div>`;
const cancel=()=>btn('close','Cancel');
document.querySelectorAll('[data-icon]').forEach(e=>e.outerHTML=icon(e.dataset.icon));
function toast(text){
 clearTimeout(timer);const snack=$('snack');
 (el.open?el:document.body).append(snack);snack.textContent=text;snack.classList.add('on');timer=setTimeout(()=>snack.classList.remove('on'),4200)
}
function rescueSnack(){if(el.contains($('snack')))document.body.append($('snack'));$('snack').classList.remove('on')}
function modal(title,html,mode='',wide=false){
 rescueSnack();sheet=mode;
 el.className=wide?'wide':'';
 el.innerHTML=`<div class="modal-head"><h2 id="dialog-title">${esc(title)}</h2>${tiny('close','Close','X')}</div><div class="modal-body">${html}<div id="modalError" role="alert"></div></div>`;
 if(!el.open)el.showModal();el.scrollTop=0;
 (el.querySelector('textarea:not([readonly]),input:not([type=checkbox])'))?.focus({preventScroll:true})
}
function error(msg){const e=$('modalError');if(!e)return toast(msg);e.textContent=msg;e.scrollIntoView({block:'nearest'})}
function close(){rescueSnack();clearImg();pendingReply=null;options.yes=null;el.close();sheet=''}
el.oncancel=e=>{e.preventDefault();if(sheet==='image')cancelImg();else close()};
el.onclick=e=>{if(e.target===el){const b=el.getBoundingClientRect();if(e.clientX<b.x||e.clientX>b.right||e.clientY<b.y||e.clientY>b.bottom){if(sheet==='image')cancelImg();else close()}}};
function dirtyWarning(e){if(dirty()||draft()||imageFile||el.open&&el.querySelector('textarea')?.value){e.preventDefault();e.returnValue=''}}
window.addEventListener('beforeunload',dirtyWarning);
const options={};
function question(title,text,label,ok,danger=false){
 modal(title,`<p>${esc(text)}</p>`+buttons(cancel()+btn('yes',label,'',danger?'danger outline':'gold')));
 options.yes=ok
}
function guarded(run){
 if(dirty())return question('Leave this case?','Your most recent changes have not been saved on this device.','Discard changes',run,true);
 run()
}
function openCase(c,saved=false){
 close();panel='overview';active=c;stack=[];savedRev=saved?c.rev:0;list=false;
 paint();window.scrollTo(0,0);$('caseTitle').focus({preventScroll:true})
}
function goHome(){
 close();active=model=null;stack=[];paint();window.scrollTo(0,0);document.querySelector('.brand').focus({preventScroll:true})
}
function commit(change,focus=''){
 const next=structuredClone(active);change(next);
 stack.push(active);if(stack.length>40)stack.shift();
 next.rev++;next.updated=Date.now();active=next;close();paint();
 if(focus){$(focus)?.focus({preventScroll:true});window.scrollTo(0,0)}
}
function undo(){
 if(!stack.length)return;
 let prev=stack.pop();prev.rev=active.rev+1;prev.updated=Date.now();
 active=prev;paint();toast('Last change undone.')
}
function inspectDraft(){
 let len=box.value.length+review.reduce((n,x)=>n+x.text.length,0);
 $('count').textContent=len.toLocaleString('en-US')+' / 30,000';
 $('files').innerHTML=review.map((s,i)=>btn('review-img','Screenshot '+(i+1),'Image','outline',s.id)+tiny('remove-img','Remove screenshot '+(i+1),'X',s.id)).join('');
 $('warning').innerHTML=len>30000?'Remove '+(len-30000).toLocaleString('en-US')+' characters from your text or transcripts.':L.suspect(box.value)?'Possible private details. Detection can miss secrets. '+btn('mask','Mask details','EyeOff'):'';
 return len
}
box.oninput=inspectDraft;
box.onkeydown=e=>{if((e.ctrlKey||e.metaKey)&&e.key==='Enter'){e.preventDefault();analyseDraft()}};
function analyseDraft(){
 if(inspectDraft()>30000)return box.focus();
 if(!box.value.trim()&&!review.length){$('warning').textContent='Paste a chat or add a screenshot first. You can also try the sample case.';box.focus();return}
 if(L.suspect(box.value))return question('Review private details','Possible secrets or personal details were found. Mask the flagged text before creating the case. Automatic detection can miss sensitive information.','Mask and review',()=>{box.value=L.mask(box.value);inspectDraft();close();box.focus()});
 const src=[...L.splitInput(box.value),...review];
 if(!src.length)return toast('Include an observation or error message.');
 openCase(L.create(src));box.value='';review=[];inspectDraft()
}
function protect(input){
 const fields=input.map($);
 for(const f of fields){
  if(L.suspect(f.value)){f.value=L.mask(f.value);f.focus();error('Possible private information was masked. Review the change before continuing.');return false}
 }
 if(fields.reduce((a,f)=>a+f.value.length,0)>30000){error('Limit this submission to 30,000 characters.');return false}
 return true
}
function manual(extra=false){
 modal(extra?'Add evidence':'Enter a case manually',(!extra?field('Goal','goal','','What should work?')+field('Environment (optional)','env','','e.g. Windows · PowerShell'):'')+
 select('role',extra?'Source type':'First entry',extra?roles:{fact:'Fact or symptom',attempt:'Something I tried',helper:'A suggestion',cause:'Possible cause'},extra?'auto':'fact')+
 field(extra?'Chat, log or observation':'What happened?','entry','','Include the exact error or what you tried.',true)+
 '<p class="muted">Remove private details. You can edit each source later.</p>'+
 buttons((extra?btn('attach-extra','Screenshot','ImagePlus','outline'):cancel())+btn('add-entry',extra?'Add evidence':'Create case','Check','gold')),extra?'extra':'manual')
}
function addEntry(){
 const extra=sheet==='extra',text=$('entry').value.trim(),role=$('role').value;
 if(!text)return error('Please include an observation or a result.');
 if(!protect(extra?['entry']:['goal','env','entry']))return;
 const sources=role==='auto'?L.splitInput(text):[{id:L.uid(),role,text}];
 if(extra){panel='overview';commit(c=>c.sources.push(...sources),'caseTitle')}
 else {const c=L.create(sources);c.goal=$('goal').value.trim()||c.goal;c.env=$('env').value.trim()||c.env;openCase(c)}
}
function editDetails(){
 modal('Case details',field('Goal','goal',active.goal)+field('Environment','env',active.env,'Device, shell or project folder')+field('Symptom','symptom',active.symptom,'What happened?',true)+buttons(cancel()+btn('details-ok','Apply changes','Check','gold')))
}
function detailsOk(){
 if(!$('goal').value.trim())return error('Enter a goal.');
 if(protect(['goal','env','symptom']))commit(c=>{for(let k of ['goal','env','symptom'])c[k]=$(k).value.trim()})
}


const snip=(s,n=130)=>s.length>n?s.slice(0,n)+'…':s;
let panel='overview';
const rawText=s=>s.original??s.text;
function goToSection(id){
 closeMenu();
 const scroll=()=>{
  if(active)goHome();
  const target=$(id);
  target.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'instant':'smooth',block:'start'});
  if(id==='analyse')box.focus({preventScroll:true});
  if(id==='guide')$('guideHeading').focus({preventScroll:true})
 };
 if(id==='guide'&&active)return help();
 if(active)return guarded(scroll);
 scroll()
}
function closeMenu(){
 $('menu').setAttribute('aria-expanded','false');$('nav').classList.remove('open')
}
$('menu').onclick=()=>{
 const open=$('nav').classList.toggle('open');
 $('menu').setAttribute('aria-expanded',String(open))
};
document.addEventListener('click',e=>{if(!e.target.closest('#menu'))closeMenu()});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&$('nav').classList.contains('open')){closeMenu();$('menu').focus()}});
function privacy(){
 modal('Privacy on this device',`<p>LoopBreak analyses text and reads screenshots in this browser. Your troubleshooting content stays here unless you share it.</p>
 <p>Review passwords, tokens and personal details before continuing. Automatic masking can miss them.</p>
 <p>Only cases you choose to save are stored in this browser. A saved case includes confirmed screenshot text. Original images are discarded.</p>
 <p>Anyone using this browser profile could see saved cases. Delete a case from My cases to remove it here.</p>`+buttons(btn('close','Got it','Check','gold')))
}
function switchPanel(id){
 panel=id;paint();
 const sel=space.querySelector('[data-act="panel"][data-id="'+id+'"]');
 sel?.focus({preventScroll:true});
 if(sel?.getBoundingClientRect().top<0)sel.scrollIntoView({block:'start'})
}
function mapNode(n){
 return btn('inspect',`<span class="node-state">${icon(typeIcons[n.type])}${esc(n.state)}${n.count>1?' · '+n.count+' times':''}</span><span class="exact">${esc(n.label)}</span>`,'','node '+n.type,n.id)
}
function renderMap(){
 const groups=Object.keys(types).map(key=>{
  const nodes=model.items.filter(n=>n.type===key);
  if(!nodes.length)return '';
  const more=nodes.length>5?`<details><summary>${nodes.length-5} older items</summary>${nodes.slice(0,-5).map(mapNode).join('')}</details>`:'';
  return `<section class="branch"><h3>${types[key]} <small>${nodes.length}</small></h3><div class="nodes">${nodes.slice(-5).map(mapNode).join('')}${more}</div></section>`
 }).join('');
 return `<section class="mapview"><div class="line"><h2>Case map</h2><div class="segments">${btn('map','Map','Network',list?'':'selected')+btn('list','List','List',list?'selected':'')}</div></div>
 <p class="muted">Select an item to see its source and connections.${model.repeat?' Repeated steps are grouped together.':''}</p>
 <div class="${list?'list':'graph'}">${groups||'<p class="muted">Add evidence to start your map.</p>'}</div></section>`
}
function renderEvidence(){
 const sources=active.sources.filter(s=>s.kind!=='decision');
 return `<section class="evidence"><div class="line"><h2>Evidence</h2>${btn('extra','Add evidence','Plus','outline')}</div>
 <p class="muted">Select any entry to correct the text, change its type or move it.</p>
 <div class="sources">${sources.map((s,i)=>btn('src',`<span class="meta">${i+1} · ${s.image?'Screenshot':s.kind==='result'?'Result':s.role==='auto'?captions[L.roleOf(s)]:roles[s.role]||'Text'}</span><span class="exact">${esc(rawText(s))}</span>`,'','source',s.id)).join('')}</div>
 ${model.history.length?`<details open><summary>Skipped and blocked</summary>${model.history.map(s=>btn('restore',esc(s.state+' · '+s.text),'RotateCcw','small',s.id,'title="Make available again"')).join('')}</details>`:''}
 </section>`
}
function reportText(){
 const parts=active.sources.filter(s=>s.kind!=='decision'&&s.kind!=='result');
 if(!parts.length)return active.symptom||'';
 let previous;
 return parts.map(s=>{
  const sep=previous?(s.group&&previous.group===s.group?(s.line===previous.line?(s.gap??' '):('\n'.repeat(Math.max(1,Math.min(30000,(s.line||1)-(previous.end||previous.line||0)))))):'\n'):'';
  previous=s;return sep+rawText(s)
 }).join('')
}
function whatItMeans(){
 const n=model.next;
 const last=active.sources.findLast(s=>s.kind==='result');
 const content=active.sources.filter(s=>!['advice','decision'].includes(L.roleOf(s))).map(s=>s.text).join('\n');
 const observed=model.observed,old=model.priorFile.split(/[\\/]/).pop();
 if(active.resolved)return esc(active.resolution);
 if(model.conflict)return 'Two path checks disagree. Choose the result that applies now before trying another fix.';
 if(model.mismatch&&n.id==='address'){
  const extra=observed.startsWith(old)?esc(old)+'<mark>'+esc(observed.slice(old.length))+'</mark>':esc(observed);
  return `The page asks for <code>${esc(old)}</code>, but the folder lists <code>${extra}</code>. We still need to check whether the listed file plays in the browser.`
 }
 if(n.id==='list'&&/false/i.test(content))return 'PowerShell couldn’t find that exact path. The file may have a different name, or its folder may be empty or missing.';
 if(n.id==='explore'&&/access denied|permission denied/i.test(content))return 'The terminal couldn’t read the folder. This leaves the filename and folder contents unconfirmed.';
 if(n.id==='source'&&last?.check==='address')return 'The file works at its own address. The page may be asking for a different path.';
 if(n.id==='root'&&/404|not found/i.test(content))return 'The server couldn’t find the requested address. The file may be outside the folder the server is sharing.';
 if(n.id==='fresh')return 'A terminal that was open during installation can still have the old list of places to look for commands.';
 if(n.id==='location'&&/not recogni[sz]ed|command not found/i.test(content))return 'The terminal couldn’t find this program. It may be missing or installed outside the folders the terminal searches.';
 if(n.id==='clarify')return 'The case mentions an attempt without a clear result. Recording what happened will help avoid repeating it.';
 if(n.id==='filename')return 'To compare the file on disk with the page, we need the exact path requested by the page.';
 if(n.id==='symptom')return 'So far there is a suggestion, but no confirmed result. A suggestion alone doesn’t tell us what happened.';
 if(n.id==='detail'&&/permission denied|access (is )?denied/i.test(content))return 'The app was blocked from opening or changing something. The message alone doesn’t tell us which permission is missing.';
 if(n.id==='detail'&&/enoent|no such file or directory/i.test(content))return 'The app couldn’t find a file or folder at the path it received. A missing folder or a difference in spelling can both cause this.';
 if(n.id==='detail')return 'There isn’t a matching check for this report yet. LoopBreak currently covers Windows setup and local websites.';
 return esc(n.why)
}
function renderNext(){
 const n=model.next;
 if(active.resolved)return `<section class="next"><h2>${icon('CircleCheck')} Resolved</h2><p>${esc(active.resolution)}</p>${btn('reopen','Reopen case','RotateCcw','outline')}</section>`;
 return `<section class="next" aria-label="Next check">
 <div class="cap eyebrow">Next check</div>
 <h2 id="checkTitle" tabindex="-1">${esc(n.title)}</h2><p>${esc(n.where)}</p>
 ${n.command?`<div class="code"><code>${esc(n.command)}</code>${tiny('command','Copy command','Copy')}</div>`:''}
 ${n.results.length?`<details><summary>How to interpret the result</summary><ul>${n.results.map(t=>'<li>'+esc(t)+'</li>').join('')}</ul></details>`:''}
 ${n.id==='handoff'?btn('summary','Preview summary','FileText','gold'):
 buttons(btn('result','Add result','Plus','gold')+btn('tried','Already tried')+btn('blocked','Can’t do this')+btn('skip','Skip'))}
 </section>`
}
function renderOverview(){
 const raw=reportText(),last=active.sources.findLast(s=>s.kind==='result');
 const log=last?.text||raw;
 return `<section class="overview" aria-label="Case overview">
 <div class="line"><h2>${last?'Latest result':'What happened'}</h2>${log?tiny('copy-log','Copy full message','Copy'):''}</div>
 ${last?'<p class="muted">'+esc(last.action)+'</p>':''}
 ${log?`<pre id="full-log" tabindex="0" class="exact">${esc(log)}</pre>`:'<p class="muted">Add an error message in Evidence.</p>'}
 ${last&&raw?`<details><summary>Original report</summary><pre class="exact">${esc(raw)}</pre></details>`:''}
 ${active.resolved?'':`<p class="meaning"><strong>What it means</strong> ${whatItMeans()}</p>`}
 </section>${renderNext()}`
}
function toggleFullLog(){
 const log=$('full-log'), button=$('expand');
 const isFull=log.classList.toggle('expanded');
 button.textContent=isFull?'Collapse message':'Expand full message';
 button.setAttribute('aria-expanded',isFull);
 if(!isFull)log.scrollIntoView({block:'center'})
}
function paint(){
 document.body.classList.toggle('in-case',!!active);
 $('home').hidden=$('foot').hidden=!!active;space.hidden=!active;
 if(!active){space.innerHTML='';document.title='LoopBreak · Troubleshooting workspace';return}
 model=L.analyse(active);
 const a=active;
 document.title='LoopBreak · '+(a.resolved?'Resolved case':'Active case');
 space.innerHTML=`<div class="caseheader">
 <div class="case-meta">${a.sample?'<b>Sample case</b> · ':''}${a.resolved?'Resolved':'Open case'} · ${dirty()?'Unsaved':'Saved locally'}</div>
 <div class="case-tools">${btn('undo','Undo','Undo2','','',stack.length?'':'disabled')+btn('summary','Summary','FileText')+btn('save','Save','Save','outline','','title="Save on this device"')}</div></div>
 <div class="case-goal"><h1 id="caseTitle" tabindex="-1">${esc(a.goal)}</h1>${tiny('details','Edit case details','Pencil')}</div>
 ${a.env?'<div class="muted env">'+esc(a.env)+'</div>':''}
 <div class="tabs" role="group" aria-label="Case views">${Object.entries({overview:'Overview',map:'Case map',evidence:'Evidence'}).map(([id,label])=>btn('panel',label,'',panel===id?'current':'',id,'aria-pressed="'+(panel===id)+'"')).join('')}</div>
 <div class="reader">${panel==='overview'?renderOverview():panel==='map'?renderMap():renderEvidence()}</div>
 <div class="casefooter">${btn('delete','Delete','Trash2','danger',a.id)+(panel==='evidence'?'':btn('extra','Add evidence','Plus'))+btn(a.resolved?'reopen':'resolve',a.resolved?'Reopen':'Mark resolved',a.resolved?'RotateCcw':'CircleCheck','outline')}</div>`
 const log=$('full-log');
 if(log&&log.scrollHeight>log.clientHeight+1)log.insertAdjacentHTML('afterend','<button id="expand" data-act="expand" aria-expanded="false" aria-controls="full-log">Expand full message</button>');
}

function source(id){return active.sources.find(s=>s.id===id)}
function sourceEditor(id){
 const s=source(id),i=active.sources.indexOf(s);
 const order=btn('up','Move earlier','ChevronUp','',id,i===0?'disabled':'')+btn('down','Move later','ChevronDown','',id,i===active.sources.length-1?'disabled':'');
 modal('Review source',`<div class="muted">${s.image?'Confirmed image transcript':s.line?'Original line '+s.line:'Case entry'} · ${captions[L.roleOf(s)]}</div>`+
 (s.kind==='result'?`<p>${esc(s.action)}</p>`+select('outcome','Outcome',outcomes,s.outcome):select('role','Speaker or type',roles,s.role))+
 field('Evidence','entry',s.text,'',true)+buttons(order)+buttons(btn('remove-source','Remove','Trash2','danger',id)+btn('source-ok','Apply changes','Check','gold',id)))
}
function modifySource(action,id){
 let s=source(id),index=active.sources.indexOf(s);
 if(action==='source-ok'&&(!$('entry').value.trim()||!protect(['entry'])))return error('Review the evidence and confirm the change.');
 commit(c=>{
  if(action==='remove-source'){c.sources.splice(index,1);if([s.text,s.text.slice(0,200)].includes(c.symptom))c.symptom=L.context(c.sources).symptom}
  else{
   const newText=$('entry').value.trim(),item=c.sources[index];
   if(item.text!==newText){
    if([item.text,item.text.slice(0,200)].includes(c.symptom))c.symptom=newText;
    item.text=newText;delete item.line;delete item.original;delete item.group;delete item.gap
   }
   if(item.kind==='result')item.outcome=$('outcome').value;
   else item.role=$('role').value;
   if(action==='up'||action==='down')c.sources.splice(index+(action==='up'?-1:1),0,...c.sources.splice(index,1))
  }
  const dependent=new Set([id,...model.items.filter(n=>n.refs.includes(id)).map(n=>n.id)]);
  c.custom=c.custom.filter(m=>{if(!m.ids.some(x=>dependent.has(x)))return true;m.labels.forEach((_,i)=>dependent.add(m.id+'-'+i));return false});
 })
}
function nodeFor(id){return model.items.find(n=>n.id===id)}
function inspect(id){
 const n=nodeFor(id),links=model.items.filter(m=>m!==n&&m.refs.some(r=>n.refs.includes(r)));
 const editable=n.type!=='cause'&&n.refs.length===1;
 const siblings=model.items.filter(m=>m!==n&&m.type===n.type);
 modal(captions[n.type],`<div class="meta">${esc(n.state)}${n.count>1?' · '+n.count+' times':''}</div>
 <p class="exact">${esc(n.label)}</p>${n.why?'<p class="muted">'+esc(n.why)+'</p>':''}
 <h3>Linked evidence</h3>${n.refs.map(r=>btn('src',esc(source(r)?rawText(source(r)):''),'Pencil','source exact',r)).join('')}
 ${links.length?'<h3>Connected by this evidence</h3>'+links.map(m=>btn('inspect',esc(m.label),'Link','source',m.id)).join(''):''}
 ${buttons((editable?btn('src','Edit evidence','Pencil','',n.refs[0]):'')+btn('label','Edit label','SquarePen','',id)+btn('split','Split','Split','',id)+(siblings.length?btn('merge','Merge','GitMerge','',id):''))}`)
}
function nodeEdit(action,id){
 const n=nodeFor(id),merge=action==='merge',split=action==='split';
 const choices=Object.fromEntries(model.items.filter(m=>m.type===n.type&&m.id!==id).map(m=>[m.id,snip(m.label,100)]));
 const first=Object.keys(choices)[0];
 modal(merge?'Merge map items':split?'Split map item':'Edit map label',
 '<p class="muted">This changes the map and handoff. Edit the linked evidence to change which check is suggested.</p>'+
 (merge?select('mergeWith','Combine with',choices,first):'')+field(split?'One label per line':'Label','label',n.label+(merge?' · '+nodeFor(first).label:''),'',true)+buttons(cancel()+btn('apply-map','Apply changes','Check','gold',id)),action);
 if(merge)$('mergeWith').onchange=()=>{$('label').value=n.label+' · '+nodeFor($('mergeWith').value).label}
}
function applyMap(id){
 let labels=sheet==='split'?$('label').value.split('\n').map(x=>x.trim()).filter(Boolean):[$('label').value.trim()];
 if(!labels[0]||sheet==='split'&&labels.length<2)return error('Enter '+(sheet==='split'?'at least two lines.':'a label.'));
 if(!protect(['label']))return;
 commit(c=>c.custom.push({id:L.uid(),ids:sheet==='merge'?[id,$('mergeWith').value]:[id],labels}))
}


let pendingReply=null,replyImage=false;
function resultForm(already=false,value='',outcome='',image=false){
 const n=model.next;replyImage=image;
 modal(already?'Already tried':'Add result',`<p><b>${esc(n.title)}</b></p>`+
 field(image?'Confirmed screenshot text':'What happened?','reply',value,'Paste the exact result, an error, or a short description.',true)+
 (active.sample&&n.id==='list'?btn('example','Use sample result','Sparkles','outline'):'')+
 select('outcome','Outcome',outcomes,outcome)+buttons(btn('attach-reply','Add screenshot','Image')+btn('preview-reply','Preview update','Eye','gold')),already?'already':'result')
}
function previewReply(){
 if(!$('reply').value.trim())return error('Enter the result first. If this check is unavailable, use “Can’t do this”.');
 if(!protect(['reply']))return;
 const n=model.next,text=$('reply').value.trim();
 if(model.conflict&&(!/\b(?:true|false)\b/i.test(text)||!/\.[a-z0-9]{2,6}/i.test(text)))return error('Include the current filename and True or False, or correct the earlier sources.');

 const out=$('outcome').value||L.result(text);
 const s={id:L.uid(),role:'user',kind:'result',text,action:n.title,check:n.id,outcome:out==='Unknown'&&['list','address','folder','path'].includes(n.id)?'Result reported':out,image:replyImage,prior:sheet==='already'};
 const after=L.analyse({...active,sources:[...active.sources,s]});
 pendingReply={s,rev:active.rev,id:active.id};
 modal('Preview update',`<p class="muted">${esc(s.action)} · ${esc(s.outcome)}</p><p class="exact callout">${esc(s.text)}</p>
 ${after.notice?'<p class="warn">'+esc(after.notice)+'</p>':''}
 <h3>Next check</h3><p>${esc(after.next.title)}</p><p class="muted">${esc(after.next.why)}</p>`+
 buttons(btn('edit-reply','Edit result','Pencil')+btn('confirm-reply','Confirm update','Check','gold')),'preview-reply')
}
function confirmReply(){
 const p=pendingReply;
 if(!p||p.id!==active.id||p.rev!==active.rev)return error('This case has changed. Review the current check first.');
 pendingReply=null;commit(c=>c.sources.push(p.s),'checkTitle');toast('Result added. Your map is up to date.')
}
function skip(blocked){
 const n=model.next;
 commit(c=>c.sources.push({id:L.uid(),check:n.id,state:blocked?'Blocked':'Skipped',text:n.title,kind:'decision'}),'checkTitle');
 toast('Check '+(blocked?'blocked':'skipped')+'. Undo or restore it in Evidence.')
}
async function copy(text){
 try{await navigator.clipboard.writeText(text);toast('Copied to clipboard.')}
 catch{
  let t=document.createElement('textarea');t.value=text;(el.open?el:document.body).append(t);t.select();
  let ok=false;try{ok=document.execCommand('copy')}catch{}t.remove();
  if(ok)toast('Copied to clipboard.');else modal('Select and copy',field('Text','copyText',text,'',true));
 }
}
function getSummary(){
 let parts=['Goal — '+active.goal,'Context — '+(active.env||'Unspecified')];
 if(active.symptom)parts.push('Symptom — '+snip(active.symptom,260));
 for(let k of ['fact','attempt','cause']){
  let lines=model.items.filter(n=>n.type===k&&n.label!==active.symptom);
  if(lines.length)parts.push(types[k]+'\n'+lines.slice(-6).map(n=>'• '+snip(n.label.replace(/\s+/g,' '),160)+(n.count>1?' × '+n.count:'')+' ('+n.state+')').join('\n'))
 }
 if(model.history.length)parts.push('Unavailable checks\n'+model.history.map(s=>s.state+' — '+s.text).join('\n'));
 parts.push(active.resolved?'Resolved — '+active.resolution:'Open question — '+(model.next.id==='handoff'?'What other safe check could explain the remaining symptoms?':model.next.title+' · '+model.next.where));
 return L.mask(parts.join('\n\n'))
}
function summary(){
 modal('Handoff summary','<p class="muted">Only this text will be copied. Review it for personal details. Images and original chat threads are excluded.</p>'+field('Edit before copying','summary',getSummary(),'',true)+buttons(cancel()+btn('copy-summary','Copy summary','Copy','gold')),'summary',true)
}
function resolve(){
 modal('Mark resolved',field('What worked?','worked','','Describe the change that helped.',true)+'<label class="tick"><input id="unknown" type="checkbox"> Cause unknown</label>'+buttons(cancel()+btn('finish','Mark resolved','CircleCheck','gold')));
 $('unknown').onchange=()=>{$('worked').disabled=$('unknown').checked}
}
function finish(){
 if(!$('unknown').checked&&!$('worked').value.trim())return error('Describe what worked or select “Cause unknown”.');
 if(!protect(['worked']))return;
 commit(c=>{c.resolved=true;c.resolution=$('unknown').checked?'Cause unknown':$('worked').value.trim()});
 toast('Case resolved. Save to keep the change on this device.')
}
// A save is an explicit snapshot. No raw image, in-progress input or undo stack is stored.
function db(method,arg){
 return new Promise((resolve,reject)=>{
  const r=indexedDB.open('loopbreak-private',1);
  r.onupgradeneeded=()=>r.result.createObjectStore('cases',{keyPath:'id'});
  r.onerror=()=>reject(r.error);
  r.onsuccess=()=>{
   const db=r.result,tx=db.transaction('cases',method.startsWith('get')?'readonly':'readwrite');
   const store=tx.objectStore('cases'),op=arg===undefined?store[method]():store[method](arg);
   tx.oncomplete=()=>{db.close();resolve(op.result)};
   tx.onabort=()=>{db.close();reject(tx.error)}
  }
 })
}
async function save(){
 const snapshot=structuredClone(active);
 if(snapshot.sources.some(s=>L.suspect(s.text)))return toast('Check the highlighted private details before saving.');
 snapshot.selectedCheck={id:model.next.id,reason:model.next.why};
 await db('put',snapshot);
 if(active?.id===snapshot.id){savedRev=snapshot.rev;paint();toast('Saved in this browser on this device.')}
}
async function cases(){
 const records=(await db('getAll')).sort((a,b)=>b.updated-a.updated);
 modal('My cases',`<p class="muted">Cases are stored only in this browser. Clearing its site data removes them.</p>
 ${records.length?records.map(r=>`<div class="record">${btn('load',`<strong>${esc(r.goal)}</strong><span class="meta">${r.resolved?'Resolved':'Open'} · ${new Date(r.updated).toLocaleString()}</span>`,'','source',r.id)}${tiny('delete','Delete '+r.goal,'Trash2',r.id)}</div>`).join(''):
 '<div class="empty">'+icon('FolderOpen')+'<h3>No saved cases yet</h3><p>Select Save inside a case to return to it later.</p></div>'}`+
 buttons((active?btn('begin','New case','Plus','outline'):'')+btn('close','Done','Check','gold')),'cases')
}
function removeCase(id){
 const current=id===active?.id;
 question('Delete case?','Remove this case and its saved copy from this browser. This cannot erase a summary you already shared.','Delete case',async()=>{
  await db('delete',id);if(current)goHome();else await cases();toast('Case deleted.')
 },true)
}
function help(){
 modal('How it works',`<div class="guide">
 <h3>${icon('Paperclip')} Add what happened</h3><p>Paste a chat or log. Use “Me” and “Assistant” as speaker labels. You can also paste or upload up to three PNG or JPEG screenshots, 5 MB each. The total text limit is 30,000 characters.</p>
 <h3>${icon('Network')} Review your case map</h3><p>Local rules separate suggestions, reported attempts and possible causes. Select a source to correct its text or type. Use the map or list to inspect connections, split labels or group related items.</p>
 <h3>${icon('WandSparkles')} Try one check</h3><p>LoopBreak focuses on Windows setup and local websites. Read the suggested check, do it yourself, then add the result. Nothing runs on your computer automatically.</p>
 <h3>${icon('LockKeyhole')} Keep control of your data</h3><p>Analysis and English image recognition run in this browser. No AI service receives your input. Remove private details before analysis. Automatic masking can miss secrets. Only a case you explicitly save is kept, without the original screenshots.</p></div>`+
 buttons(btn('close','Got it','Check','gold')))
}


// Image review. Only pixels from the flattened masking canvas enter the local OCR worker.
let imageFile=null,ocrToken=0,imageDraft=null,queued=[],editingImage=null,ocrWorker=null,scriptReady;
function clearImg(){
 options.reset=null;busy=false;++ocrToken;ocrWorker?.terminate();ocrWorker=null;imageFile=null;imageDraft=null;queued=[];editingImage=null
}
function upload(target){
 uploadTarget=target;$('picker').multiple=target==='home';$('picker').value='';$('picker').click()
}
$('picker').onchange=e=>startFiles([...e.target.files],uploadTarget);
function startFiles(files,target){
 if(!files.length)return;
 if(target==='home'?files.length+review.length>3:files.length>1)return toast('Up to three screenshots per case submission or one per new result.');
 for(let file of files){
  if(!['image/png','image/jpeg'].includes(file.type)||file.size>5*1024*1024)return toast(file.name+' must be a PNG or JPEG up to 5 MB.')
 }
 uploadTarget=target;queued=files;
 if(target==='result')imageDraft={prior:sheet==='already',text:$('reply').value,outcome:$('outcome').value};
 if(target==='extra')imageDraft={text:$('entry').value,role:$('role').value};
 loadImg()
}
async function loadImg(){
 const token=++ocrToken;imageFile=queued.shift();editingImage=null;
 const file=imageFile;
 try{
  const b=new Uint8Array(await file.slice(0,8).arrayBuffer());
  if(file.type==='image/png'?![137,80,78,71,13,10,26,10].every((x,i)=>b[i]===x):!(b[0]===255&&b[1]===216&&b[2]===255))throw Error();
  const bitmap=await createImageBitmap(file);
  if(ocrToken!==token){bitmap.close();return}
  modal('Review screenshot',`<p>Drag over private areas to cover them, or crop the image before selecting it. Only the confirmed text becomes evidence.</p><p class="muted">PNG or JPEG · Up to 5 MB · English recognition runs on this device</p>
  <canvas id="maskCanvas" aria-label="Screenshot to redact. You can also type just the relevant text below."></canvas>
  ${buttons(btn('reset-mask','Reset masks','Undo2')+btn('read-img','Read text','ScanText','outline'))}
  <p class="muted" id="ocrStatus" role="status">Review recognition carefully or type the relevant text yourself.</p>
  ${field('Screenshot transcript','transcript','','Type the exact error or use Read text.',true)}
  ${buttons(btn('cancel-img','Remove','Trash2','danger')+btn('use-img','Confirm text','Check','gold'))}`,'image',true);
  const canvas=$('maskCanvas'),ctx=canvas.getContext('2d');
  const scale=Math.min(1,3000/Math.max(bitmap.width,bitmap.height));
  canvas.width=bitmap.width*scale;canvas.height=bitmap.height*scale;
  const rects=[];let start=null;
  function draw(){
   ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);ctx.fillStyle='black';for(let r of rects)ctx.fillRect(...r)
  }
  const pos=e=>{let r=canvas.getBoundingClientRect();return [(e.clientX-r.x)/r.width*canvas.width,(e.clientY-r.y)/r.height*canvas.height]};
  canvas.onpointerdown=e=>{if(busy)return;canvas.setPointerCapture(e.pointerId);start=pos(e);rects.push([...start,0,0])};
  canvas.onpointermove=e=>{
   if(!start)return;const [x,y]=pos(e);rects[rects.length-1]=[start[0],start[1],x-start[0],y-start[1]];draw()
  };
  canvas.onlostpointercapture=()=>{start=null;$('transcript').value='';$('ocrStatus').textContent='Mask changed. Read the image again or type the visible text.'};
  $('transcript').oninput=()=>{if(busy){++ocrToken;ocrWorker?.terminate();ocrWorker=null;busy=false;$('ocrStatus').textContent='Manual edit kept. Confirm the transcript when ready.'}};
  options.reset=()=>{if(!busy){rects.length=0;draw();$('transcript').value=''}};
  draw()
 }catch{imageFile=null;toast(file.name+' could not be opened. Use a clearer PNG or JPEG, or enter the text.')}
}
function loadOcr(){
 if(!scriptReady)scriptReady=new Promise((resolve,reject)=>{
  const s=document.createElement('script');s.src='tesseract.min.js';s.onload=resolve;s.onerror=()=>{scriptReady=null;reject(Error())};document.head.append(s)
 });
 return scriptReady
}
async function recognize(){
 if(busy)return;busy=true;
 const token=++ocrToken,stat=$('ocrStatus');
 stat.textContent='Reading the masked screenshot locally…';
 const root=new URL('./',location.href).href;
 let worker,timeout;
 try{
  const work=async()=>{
   await loadOcr();
   worker=await Tesseract.createWorker('eng',1,{workerPath:root+'worker.min.js',workerBlobURL:false,corePath:root+'tesseract-core-lstm.js',langPath:root,gzip:false,cacheMethod:'none',errorHandler:()=>{}});
   if(token!==ocrToken){worker.terminate();return}
   ocrWorker=worker;return worker.recognize($('maskCanvas'))
  };
  const data=await Promise.race([work(),new Promise((_,reject)=>timeout=setTimeout(()=>reject(Error()),30000))]);
  if(token!==ocrToken)return;
  const txt=data.data.text.trim();$('transcript').value=L.mask(txt);
  stat.textContent=(!txt||data.data.confidence<75?'Uncertain text. Type or correct the exact wording. ':'Check every filename and error before confirming. ')+(L.suspect(txt)?'Potential private details were masked.':'');
  stat.className='warn'
 }catch{if(token===ocrToken)stat.textContent='Could not read the image within 30 seconds. Retry or type the relevant lines. Your case is unchanged.'}
 finally{
  clearTimeout(timeout);worker?.terminate();
  if(token===ocrToken){ocrToken++;ocrWorker=null;busy=false}
 }
}
function cancelImg(){
 const prev=imageDraft,target=uploadTarget;close();busy=false;
 if(target==='result'&&prev)resultForm(prev.prior,prev.text,prev.outcome);
 if(target==='extra'&&prev){manual(true);$('entry').value=prev.text;$('role').value=prev.role}
}
function useImg(){
 const text=$('transcript').value.trim();
 if(!text)return error('Type or read the relevant text first.');
 if(!protect(['transcript']))return;
 const src={id:editingImage||L.uid(),role:'log',text,image:true};
 const prev=imageDraft;busy=false;
 if(uploadTarget==='result'){
  close();resultForm(prev.prior,[prev.text,text].filter(Boolean).join('\n'),prev.outcome,true)
 }else if(uploadTarget==='extra'){
  if((prev.text+text).length>30000)return error('Trim the entry or screenshot transcript to 30,000 characters.');
  if(L.suspect(prev.text)){prev.text=L.mask(prev.text);cancelImg();return error('Private details were masked. Check the updated entry before adding a screenshot.')}
  commit(c=>{if(prev.text.trim())c.sources.push(...L.splitInput(prev.text,prev.role));c.sources.push(src)})
 }else{
  if(editingImage)review[review.findIndex(s=>s.id===editingImage)]=src;else review.push(src);
  inspectDraft();if(queued.length){ocrWorker?.terminate();ocrWorker=null;loadImg()}else close()
 }
}
document.addEventListener('paste',e=>{
 const images=[...(e.clipboardData?.files||[])];
 if(!images.length)return;
 const target=el.open?['result','already'].includes(sheet)?'result':sheet==='extra'?'extra':'':!active?'home':'';
 if(target){e.preventDefault();startFiles(images,target)}
});
const composer=$('composer');
composer.ondragover=e=>{e.preventDefault();composer.classList.add('dropping')};
composer.ondragleave=()=>composer.classList.remove('dropping');
composer.ondrop=e=>{e.preventDefault();composer.classList.remove('dropping');startFiles([...e.dataTransfer.files],'home')};
const acts={
 expand:toggleFullLog,begin:()=>goToSection('analyse'),guide:()=>goToSection('guide'),privacy,panel:switchPanel,'copy-log':()=>copy($('full-log').textContent),
 home:()=>active?guarded(goHome):goHome(),help,cases,close,yes:()=>options.yes(),analyse:analyseDraft,
 sample:()=>openCase(L.create(L.splitInput(L.sample),{sample:true})),
 manual:()=>manual(),extra:()=>manual(true),'add-entry':addEntry,details:editDetails,'details-ok':detailsOk,
 map:()=>{list=false;paint();space.querySelector('[data-act=map]').focus({preventScroll:true})},
 list:()=>{list=true;paint();space.querySelector('[data-act=list]').focus({preventScroll:true})},
 mask:()=>{box.value=L.mask(box.value);inspectDraft();box.focus()},
 upload:()=>upload('home'),'attach-extra':()=>upload('extra'),'attach-reply':()=>upload('result'),
 'read-img':recognize,'reset-mask':()=>options.reset(),'use-img':useImg,'cancel-img':cancelImg,
 'remove-img':id=>{review=review.filter(s=>s.id!==id);inspectDraft()},
 'review-img':id=>{editingImage=id;uploadTarget='home';modal('Confirmed screenshot',field('Transcript','transcript',review.find(s=>s.id===id).text,'',true)+buttons(cancel()+btn('use-img','Confirm text','Check','gold')))},
 src:sourceEditor,inspect,'apply-map':applyMap,undo,
 result:()=>resultForm(),tried:()=>resultForm(true),example:()=>{$('reply').value='my-song.mp3.aac';$('reply').focus()},
 command:()=>copy(model.next.command),'preview-reply':previewReply,'confirm-reply':confirmReply,
 'edit-reply':()=>{let s=pendingReply.s;resultForm(s.prior,s.text,s.outcome,s.image)},
 skip:()=>skip(false),blocked:()=>skip(true),restore:id=>commit(c=>c.sources=c.sources.filter(s=>s.id!==id)),
 summary,'copy-summary':()=>{if(protect(['summary']))copy($('summary').value)},
 resolve,finish,reopen:()=>commit(c=>{c.resolved=false;delete c.resolution}),
 save,load:id=>guarded(async()=>{const c=await db('get',id);if(c)openCase(c,true);else toast('This case was deleted.')}),delete:removeCase
};
for(let a of ['up','down','remove-source','source-ok'])acts[a]=id=>modifySource(a,id);
for(let a of ['merge','split','label'])acts[a]=id=>nodeEdit(a,id);
document.addEventListener('click',async e=>{
 const b=e.target.closest('button[data-act]');if(!b||b.disabled)return;
 const a=b.dataset.act;
 try{if(a==='close'&&sheet==='image')cancelImg();else await acts[a]?.(b.dataset.id)}
 catch(err){toast(['cases','load','save','yes'].includes(a)?'Could not access browser storage. Keep a copied summary before leaving.':'Could not complete this step. Check the entry and retry.')}
});

