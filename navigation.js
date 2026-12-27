'use strict';
(()=>{
const $=id=>document.getElementById(id);
function closeMenu(){
 $('menu').setAttribute('aria-expanded','false');$('nav').classList.remove('open')
}
$('menu').onclick=()=>{
 const open=$('nav').classList.toggle('open');
 $('menu').setAttribute('aria-expanded',String(open))
};
document.addEventListener('click',e=>{if(!e.target.closest('#menu'))closeMenu()});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&$('nav').classList.contains('open')){closeMenu();$('menu').focus()}});
window.addEventListener('pageshow',closeMenu)
})();
