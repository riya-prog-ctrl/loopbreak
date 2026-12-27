/* Local, deterministic evidence and triage rules. No code in a source is executed.
   Commands are limited to fixed strings or validated arguments from the allowlist. */
const Loop = (() => {
const sample=String.raw`My page loads on localhost, but music/my-song.mp3 won’t play. I refreshed twice. At the project root in PowerShell, Test-Path .\music\my-song.mp3 returned False. The assistant told me to reload again.`;
const uid=()=>globalThis.crypto.randomUUID();
const clean=s=>s.replace(/[“”]/g,'"').replace(/[’]/g,"'");
const masks=[
 /-----BEGIN [^\n-]*PRIVATE KEY-----[\s\S]*?(?:-----END [^\n-]*PRIVATE KEY-----|$)/gi,
 /(?:["']?(?:api[-_ ]?key|access[-_ ]?token|refresh[-_ ]?token|token|secret|password|passwd|authorization|cookie|client_secret)["']?\s*[:=]\s*)(?:"[^"\n]*"|'[^'\n]*'|[^\n,;]+)/gi,
 /\b(?:bearer\s+\S+|sk-[A-Za-z0-9_-]{8,}|gh[pousr]_[A-Za-z0-9_]{8,}|github_pat_\S+|AKIA[A-Z0-9]{16}|eyJ[\w-]+\.[\w-]+\.[\w-]+)\b/gi,
 /[\w.+-]+@[\w.-]+\.[a-z]{2,}/gi, /(?:[a-z]:[\\/]Users[\\/]|\/(?:home|Users)\/)[^\\/\n]+/gi
];
function mask(s){return masks.reduce((v,re)=>v.replace(re,'[masked]'),String(s||''))}
const suspect=s=>mask(s)!==s;
function splitInput(value,role='auto'){
 const out=[],group=uid();let who=role;
 for(let [index,line] of value.split(/\r?\n/).entries()){
  const original=line;
  let prefix=role==='auto'&&line.match(/^\s*(?:\*\*)?(user|me|student|you|assistant|chatgpt|ai|helper|log|output|error|gemini|claude)\s*:(?:\*\*)?\s*/i);
  if(prefix){who=/user|student|you|^me$/i.test(prefix[1])?'user':/log|output|error/i.test(prefix[1])?'log':'helper';line=line.slice(prefix[0].length)}
  let pieces=(who==='log'||role!=='auto')?[line]:line.split(/(?<=[.?!])\s+(?=[A-Z“"'0-9])/);
  let offset=0;
  for(const piece of pieces){
   const start=line.indexOf(piece,offset);
   const gap=line.slice(offset,start);
   offset=start+piece.length;
   const text=piece.trim();if(!text)continue;
   const prev=out.at(-1);
   if(prev&&/^(?:true|false)\.?$/i.test(text)&&/test-path/i.test(prev.text)&&who!=='helper'&&prev.role!=='helper'){prev.text+='\n'+text;prev.original=(prev.original??prev.text.slice(0,-text.length-1))+'\n'+original;prev.end=index+1;continue}
   out.push({id:uid(),text,role:who,line:index+1,group,gap,original:pieces.length===1?original:((start===0&&prefix)?prefix[0]:'')+piece})
  }
 }
 return out
}
const audioRe=/\b(?:audio|music|song|silent|sound|playback|mp3|wav|aac|ogg|m4a)\b/i;
const mediaRe=/(?:[a-z]:[\\/]|\.?[\\/])?(?:[\w.-]+[\\/])*[\w.-]+\.(?:mp3|aac|ogg|m4a|wav|mp4|webm|jpg|jpeg|png|css|js|html|svg|woff2)(?![\w.]*\w)/ig;
const assets=s=>s.match(mediaRe)||[];
const norm=s=>s.replaceAll('\\','/').replace(/^\.\//,'').toLowerCase();
const file=s=>s.split(/[\\/]/).at(-1);
const toolNames={node:'node',nodejs:'node',npm:'npm',python:'python',python3:'python3',pip:'pip',git:'git',java:'java',flutter:'flutter',dart:'dart',gcc:'gcc','g++':'g++',code:'code',npx:'npx',py:'py'};
function toolName(s){const key=s.match(/\b(node(?:js)?|npm|npx|python3?|pip|git|java|flutter|dart|gcc|g\+\+|py)(?!\w)/i)?.[1]?.toLowerCase();return toolNames[key]||''}
const missing=/not found|not recognized|does not exist|isn't recognized|is not recognised|not installed|no such file|cannot find|commandnotfound/i;
const blocked=/access (?:is )?denied|permission denied|unauthorizedaccess/i;
const unknown=/\bi (?:already )?(?:tried|did) (?:it|that|this|them|those)\b/i;
function detect(source){
 const s=clean(source.text), r=source.role;
 if(r==='helper'||r==='advice')return 'advice';
 if(['fact','cause','attempt'].includes(r))return r;
 if(/(?:told|asked|suggested|recommended) (?:me|that)|(?:assistant|helper|chatgpt|ai) (?:said|suggests?|recommends?|told)|^(?:please |you (?:can|could|should|must) |now )?(?:try|reinstall|refresh|reload|run|check|execute|ignore|open|restart|install|delete|change|use|type|enter|paste|do not)\b/i.test(s))return 'advice';
 if(unknown.test(s))return 'unclear';
 if(/^(?:maybe|possibly|perhaps|could it|i suspect|i think)\b/i.test(s))return 'cause';
 if(/\b(?:never|haven't|didn't|have not|did not|not yet|hasn't)\s+(?:tried|run|reinstall|refresh|reload|install|restart|open|check|test)/i.test(s))return 'fact';
 if(/\b(?:tried|refreshed|reloaded|renamed|installed|reinstalled|checked|tested|restarted|ran|opened|listed|moved|cleared|updated|pressed|clicked)\b|\btest-path\b.*(?:false|true)|get-childitem.*(?:returned|shows|gave)/is.test(s))return 'attempt';
 if(/^(?:test-path|get-childitem|[a-z]+ (?:-v|--version))\b/i.test(s)&&r!=='log')return 'advice';
 return 'fact'
}
function result(s){
 if(blocked.test(s))return 'Blocked';
 if(/still|didn.t (?:help|work|change)|no (?:luck|change|difference)|nothing (?:happened|changed)|same (?:issue|error|result)/i.test(s))return 'No change';
 if(/\b(?:fixed|worked|helped|solved|plays now|now works)\b/i.test(s))return 'Helped';
 if(/new error|different error/i.test(s))return 'New error';
 if(/\b(?:true|false|returns?|returned|shows?|lists?|found|output|error|404)\b/i.test(s))return 'Result reported';
 return 'Unknown'
}
function action(s){
 if(/\b(refresh|reload)(ing|ed)?\b/i.test(s))return 'Refresh page';
 if(/test-path/i.test(s))return 'Check file path';
 if(/get-childitem|list(?:ed|ing)? (?:the )?(?:folder|directory|files)/i.test(s))return 'List files';
 if(/\brenamed\b/i.test(s))return 'Rename file';
 if(/\b(?:new|fresh|reopened) (?:powershell|terminal|window)/i.test(s))return 'Check a fresh terminal';
 return ''
}
function roleOf(s){return s.kind==='decision'?'decision':s.kind==='result'?'attempt':detect(s)}
function context(src){
 const facts=src.filter(s=>['fact','attempt'].includes(roleOf(s)));
 const text=clean(facts.map(x=>x.text).join('\n'));
 const audio=audioRe.test(text),tool=toolName(text),setup=/terminal|install|command |recognised|powershell|windows/i.test(text);
 const web=/website|localhost|local server|browser|web page|127\.0\.0\.1|html|http|404|css/i.test(text);
 const pushConflict=/\b(?:fetch first|non-fast-forward|remote contains work)\b/i.test(text)&&/rejected|git push|failed to push/i.test(text);
 const goal=pushConflict?'Understand the rejected Git push':audio?'Get website audio playing':tool&&setup?'Check '+tool+' setup':web?'Get the local website working':setup?'Troubleshoot Windows setup':'Diagnose the issue';
 const env=[/windows|powershell/i.test(text)?'Windows':'',/powershell/i.test(text)?'PowerShell':'',/localhost|127\.0\.0\.1/.test(text)?'localhost':'',/project root/i.test(text)?'project root':''].filter(Boolean).join(' · ');
 return {goal,env,pushConflict,symptom:facts[0]?.text||'',audio,tool,web,setup,text}
}
function create(sources,overrides={}){
 const {goal,env,symptom}=context(sources);
 return {id:uid(),created:Date.now(),updated:Date.now(),rev:1,goal,symptom,env,sources,custom:[],resolved:false,...overrides}
}
function rank(checks,omitted=new Set()){
 return checks.filter(c=>!omitted.has(c.id)).map(c=>{
  let score=0;
  for(let i=0;i<c.predict.length;i++)for(let j=0;j<i;j++)
   if(c.predict[i]&&c.predict[j]&&c.predict[i]!==c.predict[j])score++;
  return {...c,score}
 }).sort((a,b)=>b.score-a.score||a.effort-b.effort||a.needs-b.needs||a.id.localeCompare(b.id))[0]
}
function check(id,title,where,why,results=[],command='',predict=[],effort=1,needs=0){
 return {id,title,where,why,results,command,predict,effort,needs}
}
function analyse(c){
 const src=c.sources,ct=context(src),items=[],seen=new Map(),omitted=new Set(),history=[],facts=[],attempts=[];
 let lastRename=-1,recentTarget='',renames=0,repeat=0,unresolved=false,latestPath=null,listing=null,requested='',paths=[],observed='',fresh=false,currentSession=0;
 for(const s of src){
  const type=roleOf(s), txt=clean(s.text),id=s.id,fs=assets(txt);
  if(s.check)omitted.add(s.check);
  if(type==='decision'){history.push(s);continue}
  const node={id,type,label:s.text,refs:[id],state:type==='advice'?'Suggestion only':type==='cause'?'Open':type==='unclear'?'Needs detail':s.role==='log'?'Observed':'Reported'};
  if(type==='unclear')unresolved=true;
  if(s.check==='clarify')unresolved=false;
  if(type==='fact'||type==='attempt'){
   facts.push(s);
   if(/(?:new|fresh|reopened) (?:powershell|terminal|command prompt|window)|reopened (?:the )?terminal/i.test(txt)){fresh=true;currentSession++}
   let rename=/\brenamed\b/i.test(txt);
   const isList=['list','explore','folder','clarify-name'].includes(s.check)||/get-childitem|listing|folder (?:contains|shows|has)|listed files/i.test(txt);
   if(rename){
    lastRename=facts.length-1;renames++;latestPath=null;listing=null;paths=[];observed='';
    const old=recentTarget||requested;
    requested=fs.at(-1)||'';
    if(requested&&!/[\\/]/.test(requested)&&/[\\/]/.test(old))requested=old.slice(0,-file(old).length)+requested;
    recentTarget=requested;
    for(const key of ['path','list','explore','address','root','player','source','folder','clarify-name'])omitted.delete(key)
   }else if(isList){
    if(!blocked.test(txt)&&s.outcome!=='Blocked'){
     listing=s;const wanted=file(latestPath?.path||requested).toLowerCase();
     observed=fs.find(f=>file(f).toLowerCase()===wanted)||fs.find(f=>file(f).toLowerCase().startsWith(wanted+'.'))||(fs.length===1?fs[0]:'');
    }
   }else if(/test-path/i.test(txt)||s.check==='path'||s.check==='conflict'){
    const value=txt.match(/\b(false|true)\b/i)?.[1]?.toLowerCase();
    if(fs[0]){recentTarget=fs[0];requested=requested||fs[0]}
    if(value){
     latestPath={value,path:fs[0]||recentTarget,ref:id};paths.push(latestPath);
     omitted.add('path')
    }
   }else if(fs.length){
    if(latestPath?.value==='false'&&fs.some(a=>norm(file(a))!==norm(file(requested)))&&!/request|source|expected|src=|page uses/i.test(txt)){
      listing=s;observed=fs.at(-1);omitted.add('list')
    }else if(!requested||/request|page uses|src=/i.test(txt))requested=fs[0]
    recentTarget=fs[0]
   }
  }
  if(type==='attempt'){
   let act=s.action||action(txt);
   let times=/\btwice\b|\b2 (times|x)\b/i.test(txt)?2:/\bthree times\b/i.test(txt)?3:Math.min(9999,Number(txt.match(/\b(\d{1,4}) times\b/i)?.[1])||1);
   const key=[act,act==='Check file path'?(txt.match(/\b(?:true|false)\b/i)?.[0]?.toLowerCase()||''):'' ,norm(fs[0]||''),txt.match(/https?:\/\/[^\s]+|localhost:\d+|\b(?:firefox|edge|chrome|safari)\b/i)?.[0]||'',txt.match(/(?:[a-z]:\\[^\s]+|-[a-z]\w+|\bv\d+\.\d+)\b/ig)?.join()||'',renames,currentSession,s.check||''].join('|');
   node.check=s.check;node.count=times;node.state=s.outcome||result(txt);node.action=act;node.label=act==='Refresh page'?act:act&&s.check?act+' · '+s.text:s.text;
   if(act==='Refresh page'&&node.state==='Unknown'&&ct.audio&&/won't play|still silent|still no sound/i.test(ct.text))node.state='No change';
   if(act==='List files'&&node.state!=='Unknown')omitted.add('list');
   if(act==='Refresh page')repeat+=times-1;
   let prev=seen.get(key);
   if(act&&prev&&prev.state===node.state&&!s.separate&&!prev.separate&&['Refresh page','Check file path','List files'].includes(act)){
    prev.count+=times;prev.refs.push(id);repeat++;continue
   }
   node.separate=s.separate;seen.set(key,node);attempts.push(node)
  }
  items.push(node)
 }


 const own=key=>facts.findLast((s,i)=>i>lastRename&&s.check===key),ref=facts.at(-1)?.id;
 const cause=(id,label,why,state='Open',refs=[ref])=>items.push({id:'cause-'+id,type:'cause',label,why,state,refs:refs.filter(Boolean)});
 const choose=(...options)=>rank(options,omitted);
 let next=null,conflict=false,notice='',mismatch=false;
 let corrected=own('conflict');
 if(corrected&&paths.some(p=>p.ref===corrected.id))paths=paths.slice(paths.findIndex(p=>p.ref===corrected.id));
 conflict=paths.some(p=>p.value!==latestPath?.value||p.path&&latestPath?.path&&norm(p.path)!==norm(latestPath.path));
 const handoff=check('handoff','Share the open question','Preview a handoff summary for a mentor or another assistant.','No other useful check is available for the current evidence. Include the exact result you still need.');
 const clarify=check('clarify','Which step did you try?','Tell us exactly what you did and what happened. Include the command or filename if you have it.','Several actions could match. A specific result will help avoid an unnecessary repeat.');
 const priorFile=latestPath?.path||requested;
 const allowed=/^(?:[\w-][\w.-]*[\\/])*[\w-][\w.-]*\.[a-z0-9]{2,6}$/i;
 const safeFile=priorFile.replace(/^\.[\\/]/,'');
 const dir=safeFile.split(/[\\/]/).slice(0,-1).join('\\');
 const canUse=allowed.test(safeFile)&&safeFile.length<160&&!safeFile.includes('..')&&safeFile.split(/[\\/]/).every(x=>!x.endsWith('.'));
 const ps=/powershell|test-path|get-childitem/i.test(ct.text+' '+c.env);
 const absDir=dir&&canUse?'.\\'+dir:'.';
 const folderName=dir&&canUse?dir:'project';
 const inFolder='In '+(ps?'PowerShell':'File Explorer')+', start at the project root.';
 const pathCheck=check('path',renames?'Check the renamed file':'Check the requested file path',inFolder+' Check whether '+(canUse?safeFile:'the exact requested filename')+' exists.',''+(renames?'The filename changed, so the earlier result applies only to the old name.':'This separates a missing file from a playback or loading problem.'),['True or present — the path exists locally.','False or missing — compare the directory contents.'],ps&&canUse?"Test-Path -LiteralPath '.\\"+safeFile.replaceAll('/','\\')+"'":'');
 const explore=check('explore','Look in File Explorer','Open the project folder and look for the '+folderName+' folder. Read the filenames, including extensions.','This checks what is visible without needing terminal access.',['A file is listed — note its complete name.','Empty or missing — note which one you see.']);
 const mismatchName=observed&&priorFile&&norm(file(observed))!==norm(file(priorFile));
 const hasWebFile=ct.audio||priorFile||latestPath||renames;
 const freshAnswer=own('fresh');
 const address=own('address');
 const webResponse=own('network');
 const listBlocked=own('list')?.outcome==='Blocked'||history.some(s=>s.check==='list'&&s.state==='Blocked');
 const pending=attempts.find(a=>a.state==='Unknown'&&!a.check);
 const direct=check('address','Open the full file address','In the same browser, use the same local server and port as the page. Open '+(observed||priorFile?'“'+(dir&&canUse?dir.replaceAll('\\','/')+'/':'')+file(observed||priorFile)+'”':'the exact file path')+' directly'+(ct.audio?' and press Play.':'.'),'This checks whether the server can deliver the file independently of the page.'+(ct.audio?' Playback is still unconfirmed.':''),['It works — compare the page source with this address.','404 — check which folder the server serves.',...(ct.audio?['It loads silently — inspect the player error.']:[])]);
 const root=check('root','Check the server folder','Read the server startup message and the folder it was started in. Compare it with your project root.','A different document root can explain why an existing file returns 404.',['Different folder — the requested path may be outside the server root.','Same folder — compare the exact URL and spelling.']);
 const source=check('source','Compare the working address','In your editor, compare the page’s src or href value with the working file address, character by character.','This distinguishes a stale reference from an issue in how the page loads it.',['Different — record both paths.','Same — look for the browser’s exact error.']);
 const player=check('player','Read the browser error','Open the browser developer tools and read the first related error in Console. Copy only the message.','A playback restriction, an unsupported format and a missing resource leave different messages.',['NotAllowedError — playback may require a user gesture.','NotSupportedError — the format may be unsupported.','404 — the resource address is missing.']);
 if(conflict){
  notice='Conflicting path reports. Both versions are in Evidence. Edit a source or identify the current result before continuing.';
  next=history.some(s=>s.check==='conflict')?handoff:check('conflict','Which path result applies now?','Enter the exact current filename and whether Test-Path returned True or False.','The existing path checks disagree. Other advice is paused.');
 }else if(unresolved)next=choose(clarify);
 else if(!facts.length)next=choose(check('symptom','What did you observe?','Describe the actual error or symptom, and what you expected instead.','Advice alone does not confirm that a step was tried.'));
 else if(ct.pushConflict){
  cause('remote','Different branch histories','Git rejected the push to keep remote work from being overwritten.','Supported',facts.filter(s=>/rejected|fetch first|non-fast-forward|remote contains work/i.test(s.text)).map(s=>s.id));
  next=choose(check('branch','Check the branch you’re pushing','In the project folder, read the current branch name. Compare it with the destination shown in the rejection.','The remote branch contains work that this push would overwrite. Check the branch name before deciding how to bring the histories together.',['Same branch — review its latest commits on the remote.','Different branch — check the intended destination before trying another push.'],'git branch --show-current'))
 }
 else if(renames&&!latestPath&&!listing)next=choose(pathCheck)||choose(explore);
 else if(address||webResponse){
  const res=clean(address?.text||webResponse?.text||'');
  if(/404|not found/i.test(res)){
   cause('server','Wrong server folder','The server returned a missing resource error.','Supported',[address?.id||webResponse.id]);next=choose(root)||choose(source)
  }else if(/silent|muted|no sound|can.t play|doesn.t play|won.t play|fail|error|not play/i.test(res)){
   cause('play','Playback restriction or file format','The file loads, but playback has not succeeded.');next=choose(player)||choose(source)
  }else if(/\b(play(s|ed)?|works?|loaded|200|success)\b/i.test(res)){
   cause('reference','Page reference differs','The direct request worked. Comparing both references can confirm a difference.');next=choose(source)||choose(player)
  }else next=choose(player)||choose(root)
 }else if(hasWebFile&&(listing||latestPath?.value==='false'||/folder is empty/i.test(ct.text))){
  const reason='The requested path was not found. A directory listing distinguishes these possibilities.';
  let r=[latestPath?.ref||ref];
  if(listing&&observed){
   if(mismatchName){
    mismatch=true;notice='Filename mismatch. The requested and listed names differ.';
    cause('name','Different filename',file(priorFile)+' was requested. The listing shows '+file(observed)+'.','Supported',[...r,listing.id]);
   }else cause('delivery','File delivery or playback','A file appears in the listing. The server response is still unknown.','Open',[listing.id]);
   next=choose(direct)||choose(root)
  }else if(listing&&/empty|no files|no entries|nothing|not exist|missing|cannot find|not found/i.test(listing.text)){
   const empty=/empty|no files|no entries|nothing/i.test(listing.text);
   cause('folder',empty?'Folder is empty':'Folder may be missing','The listing did not show a usable file.','Supported',[listing.id]);next=choose(root)||choose(explore)
  }else{
   cause('name','Different filename',reason,'Open',r);
   cause('empty','Empty folder',reason,'Open',r);
   cause('missing','Missing folder',reason,'Open',r);
   const list=check('list','List the files in '+folderName,inFolder+' Read the exact filenames, including extensions.','A single listing shows whether the filename differs, the folder is empty or the folder is missing.',['A filename appears — compare the full extension.','No entries — the folder may be empty.','Path not found — the folder may be missing.','Access denied — try File Explorer.'],ps&&canUse?'Get-ChildItem -LiteralPath '+absDir+' -Force -Name':'',['other','empty','missing']);
   const exists=check('folder','Look for the folder','In File Explorer, look for the folder inside the project root.','This separates a missing folder from an existing one.',['Present — its contents still matter.','Missing — confirm the project root.'],'',['yes','yes','no']);
   next=listing?choose(check('clarify-name','What did the listing show?','Enter the exact filename, “empty” or “folder missing”.','The previous reply did not identify a file or folder state.')):blocked.test(ct.text)||listBlocked?choose(explore):choose(list,exists)
  }
 }else if(ct.tool&&(ct.setup||missing.test(ct.text))&&!ct.audio){
  const tool=ct.tool,installed=/installed|after install/i.test(ct.text);
  const location=check('location','Check the installation location','In File Explorer, look in the installation folder for the '+tool+' program. Record the folder and whether the executable is present.','This separates a missing installation from a command lookup problem.',['Present — check how the terminal finds the program.','Missing — the installation location is unconfirmed.']);
  const lookup=check('lookup','Check which copy Windows finds','In PowerShell, read the program path Windows reports.','The terminal may be finding a different copy.',['One path — compare it with the installation folder.','No path — the terminal cannot locate it.'],'where.exe '+tool);
  if(!fresh&&!freshAnswer&&installed){
   cause('session','Terminal opened before installation','An older terminal can still be using its previous environment.');
   next=choose(check('fresh','Check a fresh terminal','Open a new PowerShell window and ask it to locate '+tool+'.','A new session tests the environment after installation. This changes the conditions of the earlier check.',['A path appears — the older session may be stale.','Still missing — inspect the installation folder.'],'where.exe '+tool))
  }
  cause('setup','Program location or search path','The program may be missing or outside the terminal’s search path.');
  if(!next)next=freshAnswer&&!missing.test(freshAnswer.text)&&/found|[a-z]:\\|works/i.test(freshAnswer.text)?choose(check('version','Read the version','In the same fresh terminal, read the installed version.','This verifies which version the terminal now uses.',['Compare the reported version with your intended version.'],tool+' --version')):choose(location)||choose(lookup)
 }else if(hasWebFile){
  cause('path','Incorrect file reference','The file path and the page reference may differ.');
  if(ct.audio)cause('media','Browser playback issue','A browser restriction or unsupported format may prevent sound.');
  if(latestPath?.value==='true')next=choose(direct)||choose(player);
  else if(pending&&!own('clarify'))next=choose(clarify)||choose(player);
  else if(!priorFile&&!own('filename'))next=choose(check('filename','Which file does the page request?','Read the exact src or href from the page in your editor. Include the extension.','A specific path lets us compare the requested file with the actual one.'));
  else next=choose(pathCheck)||choose(direct)||choose(player)
 }else if(pending&&!own('clarify'))next=choose(clarify);
 else if(ct.web||/web|site/i.test(c.goal)){
  cause('web','Page or resource loading issue','A request status will help distinguish a server issue from a page error.');
  next=/404/i.test(ct.text)?choose(root)||choose(player):choose(check('network','Read the failed request','In the browser’s developer tools, open Network. Look at the relevant request’s status and path.','The status distinguishes a missing resource from a successful response.',['404 — compare the file path with the server folder.','200 — inspect the page reference or browser console.','Connection refused — check the local server address.']))||choose(player)
 }else{
  const hasError=facts.some(s=>s.role==='log'||/(?:error|failed|exception|traceback|denied|fatal|cannot find|refused|not found)/i.test(s.text));
  next=hasError?choose(check('detail','What triggered the error?','Add the action or command immediately before the error and the name of the app you used. Remove personal details.','This error alone doesn’t identify the cause. Knowing what you were doing helps narrow it down.')):choose(check('detail','What is the exact error?','Copy the first error line and say which app or terminal displayed it. Remove private details.','The first error helps narrow the problem to one step. This catalogue covers Windows setup and local websites.'))
 }
 next=next||handoff;
 if(mismatchName&&address){mismatch=true;notice='Filename mismatch recorded.';cause('name','Different filename','The earlier folder listing differs from the requested file.','Supported',[latestPath?.ref,listing.id])}
 for(const edit of c.custom||[]){
  const selected=items.filter(i=>edit.ids.includes(i.id));
  if(selected.length!==edit.ids.length)continue;
  const k=items.indexOf(selected[0]);
  for(const node of selected)items.splice(items.indexOf(node),1);
  if(!edit.remove)items.splice(k,0,...edit.labels.map((label,i)=>({...selected[0],id:edit.id+'-'+i,label,refs:[...new Set(selected.flatMap(n=>n.refs))],count:edit.labels.length>1?1:selected.reduce((t,n)=>t+(n.count||0),0)})))
 }
 return {items,history,next,repeat,notice,conflict,mismatch,priorFile,observed}
}
return {sample,uid,mask,suspect,splitInput,create,analyse,rank,context,result,roleOf};
})();
if(typeof module!=='undefined')module.exports=Loop;
