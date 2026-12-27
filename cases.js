'use strict';
(() => {
 const pane=document.getElementById('saved'),dialog=document.getElementById('confirmDelete');
 const notice=document.getElementById('notice');
 let selected='',refresh=0;
 const svg=name=>`<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">${ICONS[name]||''}</svg>`;
 function record(c){
  const item=document.createElement('div');
  item.className='record';
  const link=document.createElement('a');
  link.className='source';
  link.href='analyse.html#case='+encodeURIComponent(c.id);
  const title=document.createElement('strong'),meta=document.createElement('span');
  title.textContent=c.goal||'Untitled case';meta.className='meta';
  meta.textContent=(c.resolved?'Resolved':'Open')+' · '+new Date(c.updated).toLocaleString();
  link.append(title,meta);
  const trash=document.createElement('button');
  trash.type='button';trash.className='tiny danger';trash.innerHTML=svg('Trash2');
  trash.setAttribute('aria-label','Delete '+title.textContent);
  trash.onclick=()=>{
   selected=c.id;
   document.getElementById('deleteName').textContent=title.textContent;
   dialog.returnValue='cancel';dialog.showModal()
  };
  item.append(link,trash);return item
 }
 async function display(){
  const id=++refresh;
  try{
   const rows=(await db('getAll')).sort((a,b)=>b.updated-a.updated);
   if(id!==refresh)return;
   if(rows.length)pane.replaceChildren(...rows.map(record));
   else pane.innerHTML=`<div class="empty">${svg('FolderOpen')}<h2>No saved cases yet</h2>
    <p>Choose Save in a case to come back to it here.</p>
    <div class="guide-actions"><a class="gold" href="analyse.html">Start a case <span class="arrow" aria-hidden="true">→</span></a>
    <a class="plain" href="analyse.html?sample=1">Try a sample case</a></div></div>`
  }catch{pane.textContent='Your browser couldn’t open local storage. Check that site storage is enabled.'}
 }
 dialog.addEventListener('close',async()=>{
  if(dialog.returnValue!=='delete'||!selected)return;
  try{await db('delete',selected);notice.textContent='Case deleted.';await display()}
  catch{notice.textContent='Could not delete this case. Please try again.'}
 });
 window.addEventListener('pageshow',()=>{notice.textContent='';display()})
})();
