/* Koi. The school of points lives on a 3D surface in spine coordinates.
   Each slice bends towards the next, so the fins stay anchored as the tail beats. */
(()=>{
'use strict';
const pond=document.getElementById('pond'),canvas=document.getElementById('koi'),
      motion=document.getElementById('motion'),touch=document.getElementById('touch');
const {sin,cos,PI,pow,sqrt,exp,max,min,hypot}=Math,T=PI*2;
const clamp=(v,a=0,b=1)=>min(b,max(a,v));
let seed=82733;
function rand(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
const noise=()=>rand()+rand()+rand()-1.5;
const dust=document.createElement('canvas');
dust.className='depth';dust.setAttribute('aria-hidden','true');canvas.before(dust);
const d=dust.getContext('2d');
const stars=Array.from({length:1040},()=>[rand(),rand(),rand(),rand(),rand()]);
const orbs=[[.476,.236,37],[.32,.342,29],[.69,.655,37],[.687,.72,29],[.015,.88,36],[.485,.553,9]];
let w,h,px,unit,phone,time=0,last=0,mouseX=0,mouseY=0,lookX=0,lookY=0,turn=0,turnGoal=0;
let paused=matchMedia('(prefers-reduced-motion: reduce)').matches,shown=true,raf,beat=0;
const ripples=[],cloud=[];
function add(u,y,z,size,lum,kind=0,bend=0){
 const glint=rand();
 cloud.push({u,y,z,size:size*(.38+1.15*glint**2+.9*(glint>.959)),lum:lum*(.4+rand()*.9),kind,bend,phase:T*rand(),j:Math.round((u+.06)*440)})
}
// Smooth cross sections give the koi a wide forehead, a tapering belly and a narrow caudal peduncle.
const contour=[[0,.008],[.009,.031],[.035,.061],[.08,.091],[.17,.124],[.28,.142],[.39,.143],[.54,.128],[.67,.103],[.81,.069],[.92,.045],[1,.037]];
function radius(u){
 for(let i=1;i<contour.length;i++)if(u<=contour[i][0]){
  let [a,x]=contour[i-1],[b,y]=contour[i];return x+(y-x)*(u-a)/(b-a)
 }
 return .037
}
for(let i=0;i<11200;i++){
 const u=rand(),a=T*rand(),r=radius(u);
 if(rand()>.26+5.1*r)continue;
 const y=cos(a)*r,z=sin(a)*r*(.85-.48*u*u);
 // Clusters of stardust are denser along the dorsal ridge, operculum and koi markings.
 const band=sin(u*25+2*sin(a*2.8)+sin(30*u+a))+.63*cos(u*44-a*3.9);
 let gain=.63+.63*max(0,-cos(a))**3+.56*(band>.7)+.28*(u<.16);
 if(Math.abs(u-.216-.021*cos(a*2))<.005)gain+=.94;
 const ruff=.0025+.002*(band>.8);
 add(u,y+noise()*ruff,z+noise()*ruff,3.58,gain)
}
// Bright outlines of scales and the lateral line, broken up like reflected light.
for(let i=0;i<755;i++){
 const u=.1+rand()*.88,a=PI+noise()*.5,r=radius(u);
 add(u,r*cos(a)+noise()*.003,r*.8*sin(a),2.91,1.15)
}
for(let side of [-1,1]){
 for(let i=0;i<310;i++){
  let u=.19+rand()*.78,r=radius(u);
  add(u,-r*(.13+sin(6*u)*.13)+noise()*.003,r*side*(.839-.48*u*u),1.9,.96)
 }
 // Barbels bow away from the mouth.
 for(let n=0;n<2;n++)for(let i=0;i<56;i++){
  const v=i/56;
  add(.018-.055*v+.008*n,.017+.062*v*v-.008*n+noise()*.001,side*(.03+.031*v),1.52,.9-v*.5)
 }
 // Delicate radiating fin rays and translucent membrane between them.
 function fin(start,len,span,count,k){
  for(let i=0;i<count;i++){
   let f=i/(count-1),b=.84+.16*sin(PI*f);
   for(let j=0;j<58;j++){
    const v=j/58,g=f+noise()*.016;
    add(start+len*(g*.18+v*(.04+g*.85)-.11*sin(v*PI)),
      .018+v*b*span*(.77+.07*sin(g*PI))+.003*noise(),
      side*(radius(start)*.56+v*b*span*(1-.45*g)+.004*noise()),2.74,.7+.72*v,k,v)
   }
  }
 }
 fin(.206,.151,.266,15,1);
 fin(.525,.095,.159,10,1);
 // Forked tail. Each ray curves a little differently towards its tip.
 for(let row=0;row<20;row++){
  const q=(row+.5)/20,r=.192+.126*q**1.4+(side<0?.041*q:0);
  for(let j=0;j<64;j++){
   const f=j/64;
   add(.946+r*f+.004*noise(),side*(.038*q+(.159*q+.023)*pow(f,1.38))+.004*noise(),
      .011*sin(f*PI+q*3)+.006*noise(),2.39,.63+q*.31+f*.21,2,f)
  }
 }
}
// Long comb-like dorsal fin.
for(let i=0;i<30;i++){
 let q=i/29,u=.28+q*.425;
 for(let j=0;j<36;j++){
  const f=j/36;
  add(u+f*(.067+.023*q),-radius(u)+.007-f*(.097*(1-q)**2+.014)+.003*noise(),noise()*.005,2.68,1.52,3,f)
 }
}
// Distinct eye rings on both sides.
for(let side of [-1,1])for(let i=0;i<96;i++){
 const a=i/96*T,u=.091+.013*cos(a),y=-.031+.012*sin(a);
 add(u,y,side*sqrt(radius(u)**2-y*y)*.86,1.95,1.1,4);
}
const N=cloud.length,stream=new Float32Array((N+2)*4);
const frames=Array.from({length:640},()=>new Float32Array(10));
let gl=canvas.getContext('webgl',{alpha:true,antialias:false,premultipliedAlpha:true,powerPreference:'low-power'});
let render;
if(gl){
 // Additive point sprites with a sharp core, a pale blue halo and a wide bloom.
 const program=gl.createProgram();
 function shader(type,src){
  const s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);
  gl.attachShader(program,s)
 }
 shader(gl.VERTEX_SHADER,'attribute vec4 pt;uniform vec2 screen;varying float light;void main(){gl_Position=vec4(pt.xy/screen*vec2(2.,-2.)+vec2(-1.,1.),0.,1.);gl_PointSize=pt.z;light=pt.w;}');
 shader(gl.FRAGMENT_SHADER,'precision mediump float; varying float light; void main(){vec2 p=gl_PointCoord-.5;float r=dot(p,p);float c=exp(-135.*r);float b=.21*exp(-28.*r)+.048*exp(-13.*r);float a=light*(c+b);gl_FragColor=vec4(light*(vec3(.88,.91,1.)*c+vec3(.43,.5,1.)*b),a);}');
 gl.linkProgram(program);gl.useProgram(program);
 const point=gl.getAttribLocation(program,'pt'),screen=gl.getUniformLocation(program,'screen');
 gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());gl.enableVertexAttribArray(point);
 gl.vertexAttribPointer(point,4,gl.FLOAT,false,0,0);
 gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE);
 render=()=>{
  gl.viewport(0,0,canvas.width,canvas.height);gl.uniform2f(screen,w,h);
  gl.clear(gl.COLOR_BUFFER_BIT);gl.bufferData(gl.ARRAY_BUFFER,stream,gl.DYNAMIC_DRAW);
  gl.drawArrays(gl.POINTS,0,N)
 }
}else{
 // Software fallback uses the same projected vertices when WebGL is unavailable.
 const g=canvas.getContext('2d'),sprite=document.createElement('canvas');
 sprite.width=sprite.height=56;
 const sg=sprite.getContext('2d'),grad=sg.createRadialGradient(28,28,0,28,28,28);
 [[0,'#fafbff'],[.1,'#e2e7ffc9'],[.23,'#a9b9ff54'],[.48,'#677cff13'],[1,'#6873ff00']].forEach(([k,c])=>grad.addColorStop(k,c));
 sg.fillStyle=grad;sg.fillRect(0,0,56,56);
 render=()=>{
  g.setTransform(px,0,0,px,0,0);g.clearRect(0,0,w,h);g.globalCompositeOperation='lighter';
  for(let j=0;j<N*4;j+=4){let s=stream[j+2]/px;
   g.globalAlpha=min(1,stream[j+3]);g.drawImage(sprite,stream[j]-s/2,stream[j+1]-s/2,s,s)
  }
 }
}


function project(){
 const fl=unit*3.3;
 const scroll=clamp(window.scrollY/h);
 const L=unit*(1-.10*scroll);
 const x0=w*(phone?.915:.742)+L*(lookX*.058+.014*sin(time*.64)+.16*scroll),
       y0=h*(phone?.273:.325)+L*(lookY*.062+.013*sin(time*.97)+.21*scroll);
 const roll=-.47+.14*sin(beat-.62)+lookY*.25+turn*.28,
       head=.10*lookX+.092*sin(beat*.57)+turn*.68;
 const yawCos=cos(head),yawSin=sin(head);
 const lift=phone?.335:clamp(.24*h/L,.28,.46);
 for(let i=0;i<frames.length;i++){
  const u=i/440-.06,q=clamp(u),f=frames[i];
  const tail=clamp((u-.76)/.55),wave=beat-5.6*u;
  const x=-u;
  const y=lift*(q*q*(3-2*q))+.021*sin(5*u-.35)+.06*u*u*sin(wave)*(.35+.65*tail)-max(0,u-1)*.21;
  const z=(.012+.068*u*u+.075*tail)*sin(wave+.5);
  const slope=6*lift*q*(1-q)+.1*cos(5*u-.35)-.17*tail;
  const angle=Math.atan(slope),a=roll+.11*sin(wave);
  f[0]=x*yawCos-z*yawSin;f[1]=y;f[2]=x*yawSin+z*yawCos;
  f[3]=cos(angle);f[4]=sin(angle);f[5]=cos(a);f[6]=sin(a);
  f[7]=.02*sin(beat*1.36-u*5);f[8]=.012*cos(beat*1.65-u*3);f[9]=.054*sin(wave)
 }
 const scale=clamp(unit/665,.443,1.7)*px;
 for(let i=0,j=0;i<N;i++,j+=4){
  const p=cloud[i],f=frames[p.j];
  const y=p.y+(p.kind===1?f[7]*p.bend:p.kind===2?f[8]*p.bend:0);
  const z=p.z+(p.kind===3?f[8]*p.bend:p.kind===2?f[9]*p.bend:0);
  const Y=f[5]*y-f[6]*z,Z=f[6]*y+f[5]*z;
  const X=f[0]+f[4]*Y*yawCos-Z*yawSin,depth=f[2]+f[4]*Y*yawSin+Z*yawCos;
  const s=fl/(fl-depth*L);
  let ax=x0+L*X*s,ay=y0+L*(Y*f[3]+f[1])*s;
  for(const ripple of ripples){
   const dx=ax-ripple.x,dy=ay-ripple.y,dist=hypot(dx,dy)+.1;
   let reach=(dist-ripple.r)/35;
   if(Math.abs(reach)<3){
    const force=(1-ripple.life)*exp(-reach*reach)*12/dist;
    ax+=force*dx;ay+=force*dy;
   }
  }
  const sparkle=sin(p.phase+time*2.2);
  let light=p.lum*(.64+sparkle*.145+.36*max(0,sparkle)**14)*(Z<-.01?.62:1);
  if(p.kind===0&&p.u<.109&&p.u>.07&&(p.u-.091)**2+(p.y+.031)**2<.00012)light*=.12;
  stream[j]=ax;stream[j+1]=ay;
  stream[j+2]=max(2.4,s*p.size*scale*3.64*(1+.18*sparkle));stream[j+3]=light
 }
 render()
}
function atmosphere(){
 d.clearRect(0,0,w,h);
 for(let [a,b,c,e,v] of stars){
  const p=time*.6+T*v;
  const x=a*w+sin(p*.52+e)*10-lookX*(4+c*18),
        y=(b*h+time*(.8+c*1.5)+e*12)%(h+20)-10+lookY*16*c;
  const r=(.53+.53*c+max(0,(e-.977)*70))*clamp(w/1520,.94,1.5);
  d.globalAlpha=(.37+.50*v+.19*sin(p))*(e>.95?.87:.68);
  if(e>.975){
   let a=d.createRadialGradient(x,y,0,x,y,3*r);
   a.addColorStop(0,'#fff');a.addColorStop(.25,'#e1e7ff94');a.addColorStop(1,'#a3b5fc00');
   d.fillStyle=a;d.fillRect(x-3*r,y-3*r,6*r,6*r)
  }else{d.fillStyle='#c5cdf6';d.fillRect(x,y,r,r)}
 }
 d.globalAlpha=1;
 for(const [a,b,c] of orbs){
  let x=w*a+cos(time*.33+c)*7+lookX*c*.64,y=h*b+sin(time*.52+c)*8+lookY*c*.74,r=c*clamp(w/1780,.58,1.45);
  let grad=d.createRadialGradient(x,y,0,x,y,r*1.19);
  grad.addColorStop(0,'#829bf433');grad.addColorStop(.69,'#778feb23');grad.addColorStop(.85,'#6f88e91d');grad.addColorStop(1,'#758ee600');
  d.fillStyle=grad;d.fillRect(x-2*r,y-2*r,4*r,4*r)
 }
 for(let i=ripples.length-1;i>=0;i--){
  const wave=ripples[i];wave.life=(performance.now()-wave.born)/1550;wave.r=wave.life*min(404,w*.31);
  if(wave.life>=1){ripples.splice(i,1);continue}
  for(let j=0;j<3;j++){
   const r=wave.r-14*j;if(r<0)continue;
   d.beginPath();d.ellipse(wave.x,wave.y,r,r*.73,0,0,T);
   d.strokeStyle='rgba(174,198,255,'+(.55*(1-wave.life)**2/(j+1))+')';d.stroke()
  }
 }
}
function draw(){atmosphere();project()}
function size(){
 const box=pond.getBoundingClientRect();if(!box.width)return;
 w=box.width;h=box.height;px=min(2,devicePixelRatio||1,2250/w);
 phone=w<720||w/h<.95;unit=phone?w*.635:min(w*.354,h*.754);
 for(let c of [canvas,dust]){c.width=Math.round(w*px);c.height=Math.round(h*px)}
 d.setTransform(px,0,0,px,0,0);draw()
}
function loop(now){
 raf=0;if(!shown||document.hidden)return;
 const delta=now-last;
 if(delta>=1000/42){
  let dt=min(.052,delta*.001);last=now;
  if(!paused){
   time+=dt;beat+=dt*1.58;
   lookX+=(mouseX-lookX)*dt*2.6;lookY+=(mouseY-lookY)*dt*2.6;
   turn+=(turnGoal-turn)*dt*3.5
  }
  draw()
 }
 if(!paused||ripples.length)raf=requestAnimationFrame(loop)
}
function wake(){if(!raf&&shown&&!document.hidden)raf=requestAnimationFrame(loop)}
function toggle(){
 const label=paused?'Resume motion':'Pause motion';
 motion.title=label;motion.setAttribute('aria-label',label);
 motion.innerHTML='<svg viewBox="0 0 24 24" class="icon" aria-hidden="true">'+ICONS[paused?'Play':'Pause']+'</svg>';
 wake()
}
motion.onclick=()=>{paused=!paused;toggle()};
function ripple(x,y){
 if(ripples.length===3)ripples.shift();
 ripples.push({x,y,born:performance.now(),life:0,r:0});wake()
}
let start=null;
pond.addEventListener('pointermove',e=>{
 let b=pond.getBoundingClientRect();
 mouseX=clamp((e.clientX-b.x)/w)*2-1;mouseY=clamp((e.clientY-b.y)/h)*2-1;
 if(start!==null)turnGoal=clamp((e.clientX-start)/unit*3,-1,1)
});
pond.addEventListener('pointerdown',e=>{
 if(e.target.closest('button'))return;
 let b=pond.getBoundingClientRect();
 start=e.clientX;ripple(e.clientX-b.x,e.clientY-b.y)
});
function release(){turnGoal=0;start=null}
window.addEventListener('pointerup',release);pond.addEventListener('pointerleave',()=>{release();mouseX=mouseY=0});
touch.onclick=()=>ripple(touch.getBoundingClientRect().x+touch.offsetWidth/2,touch.getBoundingClientRect().y-pond.getBoundingClientRect().y+touch.offsetHeight/2);
new IntersectionObserver(([entry])=>{shown=entry.isIntersecting;if(shown){size();wake()}}).observe(pond);
new ResizeObserver(size).observe(pond);
document.addEventListener('visibilitychange',wake);
size();toggle();
})();
