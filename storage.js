'use strict';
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
