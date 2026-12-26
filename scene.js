// A tiny software 3D renderer. The wings and brass ribs share a rotating coordinate frame.
(()=>{
const el=id=>document.getElementById(id), orb=el('orb'),dust=el('embers'),sky=el('sky'),button=el('motion');
const g=orb.getContext('2d'),d=dust.getContext('2d'), {cos,sin,PI,random}=Math, tau=2*PI;
let paused=matchMedia('(prefers-reduced-motion: reduce)').matches,t=0,last=0,frame=0;
let mx=0,my=0,px=0,py=0,drag=null,yaw=0,pitch=0,vel=0,W,H;
orb.width=1040;orb.height=400;
const sparks=Array.from({length:108},()=>[random(),random(),random(),random()]);
function glow(ctx,x,y,r,col){
 const grad=ctx.createRadialGradient(x,y,0,x,y,r);
 grad.addColorStop(0,col);grad.addColorStop(1,'rgba(255,155,40,0)');
 ctx.fillStyle=grad;ctx.fillRect(x-r,y-r,2*r,2*r);
}
function dot(ctx,x,y,r,col){ctx.beginPath();ctx.arc(x,y,r,0,tau);ctx.fillStyle=col;ctx.fill()}
function star(ctx,x,y,r){
 ctx.beginPath();ctx.moveTo(x,y-r);
 for(let i=0;i<4;i++){let a=i*PI/2;ctx.quadraticCurveTo(x+.09*r*(sin(a)+cos(a)),y+.09*r*(sin(a)-cos(a)),x+r*cos(a)*.76,y+r*sin(a))}
 ctx.fillStyle='#ffedb2';ctx.fill()
}
function paintCharm(){
 g.setTransform(4,0,0,4,520,200);g.clearRect(-130,-50,260,100);g.translate(0,6+sin(t*1.65)*2.6);
 const Y=yaw+px*.26+.065*sin(t),X=pitch-py*.2+.08*cos(t*.9),Z=.065*sin(t*1.25);
 function project(x,y,z){
  let a=x*cos(Y)+z*sin(Y),b=z*cos(Y)-x*sin(Y),c=y*cos(X)-b*sin(X),depth=b*cos(X)+y*sin(X),s=330/(330-depth);
  return [(a*cos(Z)-c*sin(Z))*s,(a*sin(Z)+c*cos(Z))*s,depth]
 }
 function path(p,color,w=1,fill){
  g.beginPath();g.moveTo(p[0][0],p[0][1]);for(let a of p.slice(1))g.lineTo(a[0],a[1]);
  if(fill){g.fillStyle=fill;g.fill()}g.lineWidth=w;g.strokeStyle=color;g.stroke();
 }
 glow(g,0,0,46,'#ffb94462');
 for(let i=0;i<38;i++){
  const [a,b,c]=sparks[i],x=(a-.5)*222,y=(b-.54)*63,r=.65+.33*sin(t*2+c*29);
  g.globalAlpha=r;
  if(i%6===1){glow(g,x,y,8,'#ffc04450');star(g,x,y,2.8*r+1)}
  else dot(g,x,y,.2+.64*c,'#ffd986')
 }
 g.globalAlpha=1;
 // Each lamella bends from a hinge at the edge of the sphere.
 function wing(side){
  const beat=.13*sin(t*4.3)+.06*sin(t*8.6);
  function vertex(u,v){
   let l=(82-48*v)*u, f=beat*u;
   return project(side*(14+l*cos(f)), -4+13*v - (27-33*v)*u-6*sin(u*PI) +l*f*.65, -1+7*sin(u*PI)+10*v+l*sin(f))
  }
  for(let i=11;i>=0;i--){
   const v=i/12,A=vertex(0,v),B=vertex(1,v),pts=[],mid=[];
   const grd=g.createLinearGradient(A[0],A[1],B[0],B[1]);
   ['#70431a','#f5ca77','#b98540','#ffe9ac','#d5aa61','#fff2be'].forEach((c,j)=>grd.addColorStop(j/5,c));
   for(let j=0;j<=18;j++){const u=j/18;pts.push(vertex(u,v));mid.push(vertex(u*.94,v+.035))}
   for(let j=18;j>=0;j--)pts.push(vertex(j/18,v+.105*(1-(j/18)**6)));
   path(pts,'#714516',.55,grd);path(mid,'#fff4c88a',.38)
  }
  path(Array.from({length:40},(_,j)=>vertex(j/39,0)),'#ffe6a5',1.15);
 }
 const front=[-1,1].filter(s=>project(s*30,0,0)[2]>13);
 for(const s of [-1,1])if(!front.includes(s))wing(s);
 const metal=g.createRadialGradient(-6,-9,0,0,0,20);
 ['#fffacb','#ffdd78','#cca047','#ab6525','#67360f','#df9c39','#98601c'].forEach((c,i)=>metal.addColorStop([0,.22,.53,.69,.85,.96,1][i],c));
 dot(g,0,0,19.5,'#ffe595');dot(g,0,0,19,metal);
 function rib(fn,width){
  let prev;
  for(let i=0;i<=96;i++){
   const pt=project(...fn(i*tau/96));
   if(prev&&prev[2]>-.2&&pt[2]>-.2){
    path([prev,pt],'#673613',width+1.2);
    path([prev,pt],pt[1]<-1?'#ffeab2':'#e6aa4d',width);
    if(i%8===0)dot(g,pt[0],pt[1],.76,'#fff1ae')
   }
   prev=pt
  }
 }
 g.lineCap='round';
 const spin=t*.25;
 rib(a=>[19*cos(a),4*sin(3*a+spin),19*sin(a)],1.4);
 for(let n=0;n<4;n++)rib(a=>{
  const p=n*PI/4+spin+.35*sin(a);
  return [19*cos(a)*cos(p),19*sin(a),19*cos(a)*sin(p)]
 },.76);
 for(const n of [-1,1]){
  const [x,y,z]=project(0,0,19*n);
  if(z>4){g.save();g.translate(x,y);g.scale(z/19,1);dot(g,0,0,5.3,'#7a4517');dot(g,0,0,4.35,'#ffd272');dot(g,0,0,3.3,'#182537');star(g,0,0,3.15);g.restore()}
 }
 for(const s of front)wing(s);
 glow(g,-8,-10,10,'#ffe593a6');star(g,-8,-10,2.5+.95*sin(t*2.5))
}
function paint(){
 d.clearRect(0,0,W,H);
 for(const [a,b,c,e] of sparks){
  const depth=1.2+c*2.5,phase=t*(.2+e*.35)+b*tau;
  const x=W*a+10*sin(phase)+px*10*depth,y=H-((H*b+t*(4+e*8)+py*depth*4+H)%(H+20));
  const r=(.25+1.15*c)*(.89+.24*sin(phase*3));
  d.globalAlpha=.42+.4*cos(phase*3);glow(d,x,y,6*r,'#ffb737a0');dot(d,x,y,r,'#ffd78b');
  if(e>.958)star(d,x,y,3*r)
 }
 d.globalAlpha=1;
 if(W/H>1.12)for(const [x,y] of [[.118,.51],[.145,.645],[.889,.713],[.919,.647],[.969,.56]]){
  glow(d,W*x,H*y,W*.066,'rgba(255,147,38,'+(.132+.04*sin(t*7+x*152)+.02*cos(t*14))+')')
 }
 sky.style.transform='translate3d('+px*4+'px,'+py*3+'px,0) scale(1.015)';
 if(!el('home').hidden)paintCharm()
}
function loop(now){
 let dt=Math.min(.06,(now-last)/1000);last=now;
 if(!paused&&!document.hidden){
  t+=dt;px+=(mx-px)*dt*4;py+=(my-py)*dt*4;
  if(!drag){yaw+=vel*dt;vel*=Math.exp(-dt*3);pitch*=Math.exp(-dt*3);yaw-=Math.sin(yaw)*dt*2.8}
  paint()
 }
 if(!paused)frame=requestAnimationFrame(loop)
}
function resize(){
 W=innerWidth;H=innerHeight;const scale=Math.min(devicePixelRatio,1.5);
 dust.width=W*scale;dust.height=H*scale;d.setTransform(scale,0,0,scale,0,0);paint()
}
function toggle(){
 cancelAnimationFrame(frame);let title=paused?'Resume motion':'Pause motion';
 button.title=title;button.setAttribute('aria-label',title);
 button.innerHTML='<svg viewBox="0 0 24 24" class="icon" aria-hidden="true">'+ICONS[paused?'Play':'Pause']+'</svg>';
 if(!paused)frame=requestAnimationFrame(loop)
}
button.onclick=()=>{paused=!paused;toggle()};
addEventListener('resize',resize);
addEventListener('pointermove',e=>{mx=e.clientX/W*2-1;my=e.clientY/H*2-1});
orb.onpointerdown=e=>{orb.setPointerCapture(e.pointerId);drag=[e.clientX,e.clientY];vel=0};
orb.onpointermove=e=>{
 if(!drag)return;
 const dx=(e.clientX-drag[0])*.026;yaw+=dx;vel=dx*23;
 pitch=Math.max(-1.1,Math.min(1.1,pitch+(e.clientY-drag[1])*.016));
 drag=[e.clientX,e.clientY];if(paused)paint()
};
orb.onlostpointercapture=()=>{drag=null};
resize();toggle();
})();
