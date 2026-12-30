// Het spel: besturing, natuurkunde en spelregels. Het beeld zit in beeld.js.
const $=id=>document.getElementById(id);
const fout=(t,e)=>{$('go').textContent=t;console.error(e);throw e};
let hoog=!matchMedia('(pointer:coarse)').matches;try{const q=localStorage.getItem('step-mooi');if(q!==null)hoog=q==='1'}catch{}
let BD;try{BD=await import('./beeld.js')}catch(e){fout('3D laden lukt niet',e)}
let data;try{data=await BD.laad('./',p=>{$('go').style.setProperty('--p',(p*100).toFixed(0)+'%');$('go').textContent='Laden '+(p*100).toFixed(0)+'%'})}catch(e){fout('Laden lukt niet, ververs de pagina',e)}
const {W}=data,{table:F1,bank:F2,kick:F3,pyr:F4,bump:F5,kerb:F6}=W.fe;

// ---------- Afstellen: alles wat het gevoel bepaalt ----------
const T={
  vmax:7, accel:4.4, brake:10, roll:.7, turn:1.7, g:13,       // m/s, m/s²
  balance:.73, crashAt:1.32, zone:[.5,.96],                    // wheeliehoek in radialen
  fall:2.4, pull:4, release:2.6, gasLift:.3, brakeDrop:8, damp:2.8,
  airPull:1.1, airDrop:.6, perfect:.2, noseDive:-.8, bar:.94
};
const cl=(v,a,b)=>v<a?a:v>b?b:v;
// Afstand tot het hart van de dichtstbijzijnde weg. Zelfde formules als net.py.
const KN=W.kn;
function prim(p,x,z){
  if(p[0]===0){const dx=p[3]-p[1],dz=p[4]-p[2],t=cl(((x-p[1])*dx+(z-p[2])*dz)/(dx*dx+dz*dz),0,1);return Math.hypot(x-p[1]-t*dx,z-p[2]-t*dz)}
  if(p[0]===2)return Math.abs(Math.hypot(x-p[1],z-p[2])-p[3]);
  return (x-p[1])*p[4]>=0&&(z-p[2])*p[5]>=0?Math.abs(Math.hypot(x-p[1],z-p[2])-p[3]):1e3;
}
function dist(x,z){let d=1e9;for(const g of W.net){let e=1e9;for(const p of g)e=Math.min(e,prim(p,x,z));const h=Math.max(KN-Math.abs(d-e),0)/KN;d=Math.min(d,e)-h*h*KN/4}return d}
const SCH=[[F3.x,F3.z,-1],...W.fe.kicks];
// Hoogte van de grond
function ground(x,z){
  const ax=Math.abs(x);let h=0;
  const park=ax<27&&z<4&&z>-80;
  if(!(park&&(z<-10.6||ax<=22))&&z<157.2){
    let k=4.94;for(const q of W.zones)if(x>q[0]&&x<q[1]&&z>q[2]&&z<q[3])k=3.06;
    const d=dist(x,z);if(d>k)h=F6.h*cl((d-k)/.35,0,1)*cl((157.2-z)/.6,0,1)*Math.max(cl((z-4)/.5,0,1),cl((ax-22)/.5,0,1));
  }
  if(park){
    if(Math.abs(x-F1.x)<=F1.w){const t=cl(1-(Math.abs(z-F1.z)-F1.deck)/F1.len,0,1);h=Math.max(h,F1.h*(t+t*t)/2)}
    if(ax<=F2.w){const t=cl((F2.z-z)/F2.len,0,1);h=Math.max(h,F2.h*(t*.75+t*t*.25))}
    h=Math.max(h,F4.h*cl((F4.r-Math.max(Math.abs(x-F4.x),Math.abs(z-F4.z)))/(F4.r-F4.top),0,1));
    if(Math.abs(x-F5.x)<=F5.w&&z<=F5.z0&&z>=F5.z1)h=Math.max(h,F5.h*Math.sin(Math.PI*(z-F5.z0)/F5.p)**2);
  }else for(const[cx,cz,dr]of SCH){
    const a=dr===2?z-cz:x-cx,t=(dr===2?x-cx:(z-cz)*dr)/F3.len;if(Math.abs(a)<=F3.w&&t>=0&&t<=1)h=Math.max(h,F3.h*(t+t*t)/2);
  }
  return h;
}
const RR=.34;
// Hoe ver je buiten het berijdbare gebied bent (negatief = binnen)
const PB=[25.9,-79.5,3.06];
function buiten(x,z){
  const qx=Math.abs(x)-PB[0],qz=Math.max(PB[1]-z,z-PB[2]),p=Math.hypot(Math.max(qx,0),Math.max(qz,0))+Math.min(0,Math.max(qx,qz));
  return Math.min(dist(x,z)-7.12+RR,p);
}
function bots(x,z,fx,fz){
  let r=null;const zet=(nx,nz,into,w)=>{if(into>0||!r)r={x:nx,z:nz,into:Math.max(into,r?r.into:0),w:r&&r.into>into?r.w:w};x=nx;z=nz};
  for(let i=0;i<2;i++){const d=buiten(x,z);if(d<=0)break;const e=.02;let gx=buiten(x+e,z)-buiten(x-e,z),gz=buiten(x,z+e)-buiten(x,z-e);const l=Math.hypot(gx,gz)||1;gx/=l;gz/=l;zet(x-gx*(d+.004),z-gz*(d+.004),fx*gx+fz*gz,'De heg in')}
  if(z<-76.1&&z>-80&&Math.abs(x)<12.2)zet(x,-76.1,Math.abs(fz),'Tegen het hek');
  for(const o of W.ob){const dx=x-o[0],dz=z-o[1],px=o[2]+RR-Math.abs(dx),pz=o[3]+RR-Math.abs(dz);
    if(px>0&&pz>0){if(ground(x,z)<S.y-1.1)continue;if(px<pz)zet(x+Math.sign(dx||1)*px,z,-Math.sign(dx||1)*fx,'Au!');else zet(x,z+Math.sign(dz||1)*pz,-Math.sign(dz||1)*fz,'Au!')}}
  return r;
}
// Dichtstbijzijnde punt op het hart van een weg, met rijrichting
function opWeg(x,z){
  let b=null;for(const g of W.net)for(const p of g){const d=prim(p,x,z);if(b&&d>=b.d)continue;let q;
    if(p[0]===0){const dx=p[3]-p[1],dz=p[4]-p[2],L=Math.hypot(dx,dz),t=cl(((x-p[1])*dx+(z-p[2])*dz)/(L*L),Math.min(.5,5/L),1-Math.min(.5,5/L));q=[p[1]+t*dx,p[2]+t*dz,dx/L,dz/L]}
    else{const a=Math.atan2(z-p[2],x-p[1]);q=[p[1]+Math.cos(a)*p[3],p[2]+Math.sin(a)*p[3],-Math.sin(a),Math.cos(a)]}
    b={d,q}}
  return b.q;
}
// Veilige plek na een val
function plek(){
  const terug=Math.cos(S.yaw)<0;
  if(Math.abs(S.x)<22&&S.z<-6&&S.z>-80){
    if(Math.abs(S.x)<6&&S.z<-24&&S.z>-54)return terug?[-58,Math.PI,0]:[-14,0,0];
    return[cl(S.z,-58,-8),terug?Math.PI:0,cl(S.x,-5,5)];
  }
  if(S.z>157)return[164,0,0];
  let[x,z,dx,dz]=opWeg(S.x,S.z);if(dx*-Math.sin(S.yaw)+dz*-Math.cos(S.yaw)<0){dx=-dx;dz=-dz}
  const yaw=Math.atan2(-dx,-dz);
  for(const o of[0,-1.5,1.5]){const px=x-dz*o,pz=z+dx*o;let ok=true;for(let i=-1;i<7&&ok;i++){const a=px+dx*i,b=pz+dz*i;if(ground(a,b)>.05||(i<4&&bots(a,b,0,0)))ok=false}if(ok)return[pz,yaw,px]}
  return[z,yaw,x];
}

// ---------- Invoer ----------
const keys={},touch={};
const map={KeyW:'gas',ArrowUp:'gas',KeyS:'brake',ArrowDown:'brake',KeyA:'left',ArrowLeft:'left',KeyD:'right',ArrowRight:'right',Space:'pull'};
let touchMode=matchMedia('(pointer:coarse)').matches;
const inp=k=>!!(keys[k]||touch[k]||(k==='gas'&&touch.pull));   // op de telefoon geeft Wheelie ook gas: dat lukt met een duim
addEventListener('keydown',e=>{
  if(mode==='menu')return;
  if(mode==='shop'){if(e.code==='Escape')sluitWinkel();return}
  if(map[e.code]){e.preventDefault();keys[map[e.code]]=true;if(touchMode){touchMode=false;$('touch').hidden=true}}
  else if(e.repeat)return;
  else if(e.code==='KeyR')reset();
  else if(e.code==='Escape')openMenu();
});
addEventListener('keyup',e=>{if(map[e.code])keys[map[e.code]]=false});
// Vingers mogen over de knoppen schuiven, bijvoorbeeld van Gas naar Wheelie
const vingers=new Map(),knop=[...document.querySelectorAll('#touch [data-k]')];
function vinger(){for(const b of knop){const v=[...vingers.values()].includes(b.dataset.k);touch[b.dataset.k]=v;b.classList.toggle('on',v)}}
for(const b of knop){
  b.addEventListener('touchstart',e=>e.preventDefault(),{passive:false});
  b.addEventListener('pointerdown',e=>{e.preventDefault();b.setPointerCapture(e.pointerId);vingers.set(e.pointerId,b.dataset.k);vinger()});
  b.addEventListener('pointermove',e=>{if(!vingers.has(e.pointerId))return;const q=document.elementFromPoint(e.clientX,e.clientY)?.closest?.('#touch [data-k]');if(q&&q.dataset.k!==vingers.get(e.pointerId)){vingers.set(e.pointerId,q.dataset.k);vinger()}});
  for(const n of['pointerup','pointercancel','lostpointercapture'])b.addEventListener(n,e=>{vingers.delete(e.pointerId);vinger()});
}
const letGo=()=>{vingers.clear();vinger();for(const k in keys)keys[k]=false};
addEventListener('blur',letGo);
document.addEventListener('visibilitychange',()=>{if(document.hidden){letGo();if(mode==='ride'||mode==='crash')openMenu()}});
addEventListener('contextmenu',e=>e.preventDefault());

// ---------- Credits en upgrades ----------
const SNEL=[25,30,35,40,45,50,55,60],PRIJS=[0,60,120,200,320,480,700,1000],BARPRIJS=300;
const save={v:1,credits:0,totaal:0,snel:0,bar:false,barAan:true};
try{const q=JSON.parse(localStorage.getItem('step-save')||'null');if(q&&q.v===1){save.credits=Math.max(0,+q.credits||0);save.totaal=+q.totaal||0;save.snel=cl(q.snel|0,0,SNEL.length-1);save.bar=!!q.bar;save.barAan=q.barAan!==false}}catch{}
const bewaar=()=>{try{localStorage.setItem('step-save',JSON.stringify(save))}catch{}};
const barAan=()=>save.bar&&save.barAan;
function pasToe(){
  T.accel=4.4+.3*save.snel;T.vmax=SNEL[save.snel]/3.6/Math.sqrt(1-T.roll*.2/T.accel);
  const e=barAan()?.90:T.zone[1],m=barAan()?T.bar+.02:T.crashAt;$('zone').style.left=T.zone[0]/m*100+'%';$('zone').style.width=(e-T.zone[0])/m*100+'%';$('red').style.width=barAan()?(m-e)/m*100+'%':'14%';$('red').className=barAan()?'steun':'';
}

// ---------- Spelstaat ----------
const S={}; let mode='menu',started=false,winkelKlaar=false;
const stat={time:0,first:null,tries:0,longest:0,jumps:0,perfect:0,crashes:0};
function place(z=99,yaw=0,x=0){Object.assign(S,{x,y:ground(x,z),z,yaw,v:0,vy:0,steer:0,air:false,slope:0,th:0,om:0,trauma:0,dip:0,crashT:0,crashDir:1,
  wDist:0,wPts:0,airT:0,airD:0,lift:false});S.px=S.x;S.py=S.y;S.pz=S.z}
place();
function reset(){place();mode='ride';say('Terug bij het begin')}
let msgT=0;
function say(a,b=''){$('msg').textContent=a;if(b){const s=document.createElement('small');s.textContent=b;$('msg').append(s)}msgT=1.8}
const cr=p=>Math.max(1,Math.round(p));
function add(p){p=cr(p);save.credits+=p;save.totaal+=p;bewaar();return p}
function endWheelie(){
  if(S.wDist>3){const p=add(S.wPts);stat.longest=Math.max(stat.longest,S.wDist);say(`Wheelie ${S.wDist.toFixed(0)} m`,`+${p} credits`)}
  S.wDist=S.wPts=0;
}
function crash(why){
  const lost=S.wPts>2; mode='crash';S.crashT=0;S.crashDir=S.steer<0?-1:1;S.trauma=1;S.wDist=S.wPts=0;stat.crashes++;
  say(why,lost?'Credits van deze wheelie kwijt':'');
}

// ---------- Simulatie, vaste stap ----------
function step(dt){
  S.px=S.x;S.py=S.y;S.pz=S.z;
  if(mode==='crash'){S.crashT+=dt;S.v*=1-3*dt;
    if(S.crashT>1.15){const p=plek();place(...p);mode='ride'}
    if(mode==='crash'){S.y=Math.max(ground(S.x,S.z),S.y-6*dt)}return}
  stat.time+=dt;
  const gas=inp('gas'),brake=inp('brake'),pull=inp('pull');
  S.steer+=((inp('right')?1:0)-(inp('left')?1:0)-S.steer)*(1-Math.exp(-8*dt));
  if(!S.air){
    // stilstaan en de rem vasthouden: langzaam achteruit lopen
    S.stil=brake&&S.v<=.05?(S.stil||0)+dt:0;
    if(S.stil>.25||(brake&&S.v<0))S.v=Math.max(-1.5,S.v-3*dt);
    else if(S.v<0)S.v=Math.min(0,S.v+6*dt);
    else{
      if(brake)S.v=Math.max(0,S.v-T.brake*dt);
      else if(gas)S.v+=T.accel*(1-(S.v/T.vmax)**2)*dt;
      S.v=Math.max(0,S.v-T.roll*dt*(gas?.2:1)-T.g*Math.sin(S.slope)*.45*dt);
    }
    S.yaw-=S.steer*T.turn/(1+Math.abs(S.v)*.06)*cl(S.v/2,-1,1)*(S.th>.2?.45:1)*dt;
  }else S.yaw-=S.steer*.35*dt;
  const fx=-Math.sin(S.yaw),fz=-Math.cos(S.yaw),hv=S.v*Math.cos(S.air?0:S.slope);
  let nx=S.x+fx*hv*dt,nz=S.z+fz*hv*dt;
  // randen en obstakels
  const hit=bots(nx,nz,fx,fz);
  if(hit){
    if(S.v*hit.into>4.2)return crash(hit.w);
    nx=hit.x;nz=hit.z;S.v*=1-2*dt;
  }
  const h=ground(nx,nz);
  if(h-S.y>.4){if(S.v>3.5)return crash('Te hoge rand');S.v=0;return}
  S.x=nx;S.z=nz;
  if(!S.air){
    const need=(h-S.y)/dt;
    if(need<S.vy-T.g*dt-.6){                       // de grond valt sneller weg dan de zwaartekracht
      S.air=true;S.airT=S.airD=0;S.th+=S.slope;S.slope=0;S.om*=.3;S.lift=S.vy>1.5;if(S.wDist)endWheelie();
    }else{S.vy=Math.min(need,Math.abs(S.v)*.6+.2);S.y=h;
      const s=Math.atan2(ground(nx+fx*.5,nz+fz*.5)-ground(nx-fx*.5,nz-fz*.5),1);
      S.slope+=(s-S.slope)*(1-Math.exp(-30*dt));
    }
  }
  if(S.air){
    S.vy-=T.g*dt;S.y+=S.vy*dt;S.airT+=dt;S.airD+=S.v*dt;
    S.th=Math.max(S.th+(pull?T.airPull:brake?-T.airPull:-T.airDrop)*dt,brake?-9:Math.min(S.th,-.32));
    if(S.y<=h)land(h,fx,fz);
    return;
  }
  // garage: stilstaan in het oranje vak opent de winkel
  if(S.z<158.5)winkelKlaar=false;
  else if(!winkelKlaar&&Math.abs(S.x)<4.5&&S.z>160.2){if(Math.abs(S.v)<1.2&&S.th===0){openWinkel();return}else if(msgT<=0)say('Stop hier om te sleutelen')}
  // wheelie: omgekeerde slinger om het achterwiel
  const canPull=pull&&S.v>1.2;
  if(canPull&&S.th<=0&&!S.trying){S.trying=true;stat.tries++;if(stat.first===null)stat.first=stat.time}
  if(!pull)S.trying=false;
  if(S.th>0||canPull){
    let a=T.fall*(S.th-T.balance)+(canPull?T.pull:-T.release)+(gas?T.gasLift:0)-(brake?T.brakeDrop:0)-T.damp*S.om;
    if(S.v<1.2)a-=4;
    S.om+=a*dt;S.th+=S.om*dt;
    if(S.th<=0){S.trauma=Math.max(S.trauma,Math.min(.4,-S.om*.18));S.dip=Math.min(.09,-S.om*.04);S.th=S.om=0;endWheelie()}
    else if(barAan()&&S.th>T.bar){S.th=T.bar;if(S.om>.5)S.trauma=Math.max(S.trauma,.18);S.om=0}
    else if(S.th>T.crashAt)return crash('Achterover!');
    if(S.th>.22){const good=S.th>T.zone[0]&&S.th<(barAan()?.90:T.zone[1]);S.wDist+=S.v*dt;S.wPts+=S.v*dt*(good?1:.4)}
  }
}
function land(h,fx,fz){
  const slope=Math.atan2(ground(S.x+fx*.5,S.z+fz*.5)-ground(S.x-fx*.5,S.z-fz*.5),1);
  const hit=S.v*Math.tan(slope)-S.vy,m=S.th-slope,real=S.lift&&S.airT>.35;
  S.y=h;S.air=false;S.slope=slope;S.vy=S.v*Math.sin(slope);
  if(m<T.noseDive)return crash('Over het stuur!');
  if(m>(barAan()?1.5:1.15))return crash('Achterover!');
  S.trauma=Math.max(S.trauma,Math.min(.75,hit*.07));S.dip=Math.min(.22,hit*.03);
  S.th=Math.max(0,m);S.om=m>.22?-.4:-1.5;
  if(real){stat.jumps++;const good=Math.abs(m)<T.perfect,p=cr((S.airT*10+S.airD)*(good?1.5:1));if(good){stat.perfect++;stopT=.07}
    add(p);say(good?'Perfecte landing':m>.22?'Doorrijden op één wiel':'Geland',`${S.airD.toFixed(1)} m ver, ${S.airT.toFixed(1)} s los, +${p} credits`)}
}

// ---------- Beeld ----------
let B;try{B=BD.bouw(data,$('c'),hoog,dist)}catch(e){fout('Deze browser kan het 3D-beeld niet tonen',e)}
const {cam,G}=B;let PR=Math.min(devicePixelRatio,hoog?1.5:1.25);
const resize=()=>B.maat(innerWidth,innerHeight,PR);addEventListener('resize',resize);resize();
// display op het stuur
const dc=document.createElement('canvas');dc.width=512;dc.height=316;const dx=dc.getContext('2d');let tex,shown='';
const THREE=await import('three');tex=new THREE.CanvasTexture(dc);tex.colorSpace=THREE.SRGBColorSpace;tex.anisotropy=8;B.dispMat.emissiveMap=tex;B.dispMat.needsUpdate=true;
function display(){
  const k=Math.round(Math.abs(S.v)*3.6),accu=Math.max(12,96-stat.time/30|0),id=k+'|'+accu;if(id===shown)return;shown=id;
  dx.fillStyle='#020406';dx.fillRect(0,0,512,316);dx.strokeStyle='#16202b';dx.lineWidth=14;dx.beginPath();dx.arc(256,178,142,Math.PI*.86,Math.PI*2.14);dx.stroke();
  dx.strokeStyle='#ff6a2b';dx.beginPath();dx.arc(256,178,142,Math.PI*.86,Math.PI*(.86+1.28*Math.min(1,k/SNEL[save.snel])));dx.stroke();
  dx.fillStyle='#fff';dx.textAlign='center';dx.font='700 138px system-ui,sans-serif';dx.fillText(k,256,222);dx.font='500 32px system-ui,sans-serif';dx.fillStyle='#93a4b5';dx.fillText('km/u',256,268);
  dx.textAlign='left';dx.font='600 34px system-ui,sans-serif';dx.fillStyle='#dfe7ee';dx.fillText('S',28,54);dx.textAlign='right';dx.fillText(accu+'%',486,54);tex.needsUpdate=true}
const V={th:0,roll:0,pitch:0,fall:0,y:0,wa:0};let shakeT=0,tt=0;const wielen=[];
const v3=new THREE.Vector3(),nrm=new THREE.Vector3();
G.b.rotation.order=G.f.rotation.order='YXZ';const rig=new THREE.Group(),sc=new THREE.Group(),voor=new THREE.Group();rig.rotation.order='YXZ';rig.add(sc);sc.position.y=.127;G.b.position.y=-.127;sc.add(G.b);
voor.position.set(0,-.127,-.92);G.f.position.z=.92;voor.add(G.f);sc.add(voor);G.k.position.y=-.127;sc.add(G.k);B.scene.add(rig);
const lijf=G.f.children.filter(m=>m.name==='leer'||m.name==='stof');
function draw(dt,al){
  const calm=$('calm').checked,ez=r=>1-Math.exp(-r*dt);tt+=dt;
  let x=S.px+(S.x-S.px)*al,y=S.py+(S.y-S.py)*al,z=S.pz+(S.z-S.pz)*al;
  V.th+=(S.th-V.th)*ez(28);V.pitch+=(S.slope-V.pitch)*ez(16);
  V.roll+=(-S.steer*Math.min(1,S.v/6)*(calm?.05:.17)-V.roll)*ez(9);
  V.fall+=((mode==='crash'?1:0)-V.fall)*(mode==='crash'?ez(6):1);
  S.trauma=Math.max(0,S.trauma-1.6*dt);S.dip*=Math.exp(-7*dt);shakeT+=dt*30;
  const buzz=S.air?0:S.v*(z>-4?.00016:.00005),sh=(S.trauma**2)*(calm?.25:1);
  const phi=V.th*.6;
  rig.position.set(x,y,z);rig.rotation.set(0,S.yaw,V.roll*.8+V.fall*S.crashDir*-1.1);
  sc.rotation.x=V.pitch+phi;voor.rotation.y=-S.steer*.2;
  const back=.10-.92*Math.max(0,phi),look=-.17+V.pitch*(calm?.35:.7)+phi*(calm?.3:.78);
  const s=Math.sin(S.yaw),c=Math.cos(S.yaw),pf=back+Math.sin(V.pitch)*-.9;
  const ey=1.64+Math.sin(V.pitch)*.1-S.dip-V.fall*1.15+Math.sin(shakeT*2.3)*(sh*.05+buzz);
  const side=V.roll*-.9+V.fall*S.crashDir*.5;
  cam.position.set(x-s*pf+c*side,Math.max(y+ey,ground(x,z)+.3),z-c*pf-s*side);
  cam.rotation.set(look+sh*.05*Math.sin(shakeT*1.7),S.yaw,V.roll+V.fall*S.crashDir*-(calm?.35:.9)+sh*.05*Math.sin(shakeT*1.1));
  const winkel=mode==='shop';for(const m of lijf)m.visible=!winkel;G.k.visible=barAan();
  if(winkel){ // camera draait langzaam om de step
    winkelT+=dt;const a=2.5+Math.sin(winkelT*.22)*1.15,hoogte=innerHeight>innerWidth,d=hoogte?3.1:2.7;
    cam.position.set(Math.sin(a)*d,1.35,163.55+Math.cos(a)*d);cam.lookAt(0,.62,163.55);
    cam.setViewOffset(innerWidth,innerHeight,hoogte?0:innerWidth*.2,hoogte?innerHeight*.24:0,innerWidth,innerHeight);
  }else if(cam.view)cam.clearViewOffset();
  // licht op de step
  B.kies(x,z,-s,-c);const L=B.licht(x-s*.5,z-c*.5);const a=BD.U.amb.value,e=ez(14);a.r+=(L[0]-a.r)*e;a.g+=(L[1]-a.g)*e;a.b+=(L[2]-a.b)*e;
  // koplamp
  rig.updateMatrixWorld();v3.set(0,.95,-.15).applyMatrix4(voor.matrixWorld);B.head.position.copy(v3);v3.set(0,.15,-9).applyMatrix4(voor.matrixWorld);B.head.target.position.copy(v3);
  // schaduwen op de grond
  const gy=ground(x,z),g1=ground(x-s*.4,z-c*.4),g2=ground(x+s*.4,z+c*.4);nrm.set(s*(g1-g2)/.8,1,c*(g1-g2)/.8).normalize();
  B.sch.forEach(({m,u},i)=>{const l=B.lamps[i];m.matrix.copy(rig.matrixWorld).multiply(sc.matrix).multiply(m0);m.matrixWorld.copy(m.matrix);u.L.value.copy(l.p);v3.set(x,gy,z);u.q.value.copy(v3);
    u.n.value.copy(nrm);const d2=l.p.distanceToSquared(v3),E=l.c.g/d2*Math.abs(l.p.y-gy)/Math.sqrt(d2)/Math.PI;v3.sub(l.p).normalize();const cone=cl((v3.dot(l.d)-l.k[0])/(l.k[1]-l.k[0]),0,1);
    u.a.value=mode==='crash'||winkel?0:Math.min(.66,E*cone/(L[1]+.01)*.66)});
  display();B.teken(tt,calm||winkel?0:cl((S.v-6)/7,0,1)*.10);
}
const m0=new THREE.Matrix4().makeTranslation(0,-.127,0);
let hs='',winkelT=0,kt=0;
function hud(dt){
  const nu=mode==='ride'?Math.round(S.wPts):0,vol=save.snel===SNEL.length-1,p=PRIJS[save.snel+1],k=[save.credits,nu,save.snel,save.bar].join();
  if(k!==hs){hs=k;$('score').textContent=save.credits;$('erbij').textContent=nu?'+'+nu:'';
    $('best').textContent=vol?(save.bar?'Alles gekocht':save.credits>=BARPRIJS?'Genoeg voor de wheeliebar':`Wheeliebar: ${BARPRIJS} credits`):save.credits>=p?`Genoeg voor ${SNEL[save.snel+1]} km/u: rijd naar de garage`:`Nog ${p-save.credits} voor ${SNEL[save.snel+1]} km/u`}
  const on=mode==='ride'&&!S.air&&S.th>.05;$('bal').hidden=!on;
  if(on){const m=barAan()?T.bar+.02:T.crashAt;$('pin').style.left=Math.min(98.5,S.th/m*100)+'%';$('balTxt').textContent=barAan()&&S.th>.9?'Je steunt op de bar: minder credits':S.wDist>1?S.wDist.toFixed(0)+' m':'Houd hem in het groen'}
  if(msgT>0){msgT-=dt;if(msgT<=0)$('msg').textContent=''}
  if((kt+=dt)>.05){kt=0;kaart()}
}
// kaartje: jouw rijrichting wijst omhoog
const kc=$('kaart'),kx=kc.getContext('2d');
function kaart(){
  const n=kc.width,m=n/2,sch=n/150;kx.setTransform(1,0,0,1,0,0);kx.clearRect(0,0,n,n);kx.save();kx.beginPath();kx.arc(m,m,m-2,0,7);kx.fillStyle='#0c1220c9';kx.fill();kx.clip();
  kx.translate(m,m*1.15);kx.rotate(S.yaw);kx.scale(sch,sch);kx.translate(-S.x,-S.z);
  kx.fillStyle='#5b6472';kx.fillRect(-22,-78,44,82);kx.strokeStyle='#aeb7c2';kx.lineWidth=8;kx.lineCap='round';
  for(const g of W.net)for(const p of g){kx.beginPath();if(p[0]===0){kx.moveTo(p[1],p[2]);kx.lineTo(p[3],p[4])}else if(p[0]===2)kx.arc(p[1],p[2],p[3],0,7);else{const a=p[4]>0?(p[5]>0?0:-Math.PI/2):(p[5]>0?Math.PI/2:Math.PI);kx.arc(p[1],p[2],p[3],a,a+Math.PI/2)}kx.stroke()}
  kx.fillStyle='#c98f4e';for(const[a,b]of SCH)kx.fillRect(a-2.5,b-2.5,5,5);
  kx.restore();
  // garage: aan de rand als hij ver weg is
  const dx=-S.x,dz=164-S.z,c=Math.cos(S.yaw),s=Math.sin(S.yaw);let gx=(dx*c-dz*s)*sch,gy=(dx*s+dz*c)*sch+m*.15;const l=Math.hypot(gx,gy),R=m-n*.09;if(l>R){gx*=R/l;gy*=R/l}
  kx.fillStyle='#ff6a2b';kx.beginPath();kx.arc(m+gx,m+gy,n*.075,0,7);kx.fill();kx.fillStyle='#1a0c05';kx.font=`700 ${n*.1}px system-ui,sans-serif`;kx.textAlign='center';kx.textBaseline='middle';kx.fillText('G',m+gx,m+gy+n*.006);
  kx.fillStyle='#fff';kx.beginPath();kx.moveTo(m,m*1.15-n*.06);kx.lineTo(m+n*.04,m*1.15+n*.045);kx.lineTo(m-n*.04,m*1.15+n*.045);kx.fill();
}
let last=performance.now(),acc=0,stopT=0,fr=.016,traag=0;const DT=1/120;
B.R.setAnimationLoop(()=>{
  const now=performance.now(),raw=(now-last)/1000,dt=Math.min(.1,Math.max(0,raw));last=now;
  if(raw<.5)fr+=(raw-fr)*.04;
  // te traag: resolutie omlaag
  if(mode!=='menu'&&fr>.024&&PR>.62){traag+=dt;if(traag>1.5){traag=0;PR=Math.max(.6,PR*.82);resize()}}else traag=0;
  if(mode==='ride'||mode==='crash'){if(stopT>0)stopT-=dt;else{acc+=dt;while(acc>=DT){acc-=DT;step(DT);if(mode!=='ride'&&mode!=='crash')break}}hud(dt)}
  draw(dt,Math.min(1,acc/DT));
});

// ---------- Menu ----------
function rows(el,list){el.replaceChildren(...list.flatMap(([a,b])=>{const t=document.createElement('dt'),d=document.createElement('dd');t.textContent=a;d.textContent=b;return[t,d]}))}
function openMenu(){letGo();mode='menu';$('menu').hidden=false;$('hud').hidden=$('touch').hidden=true;$('go').textContent=started?'Verder':'Rijden';
  rows($('keys'),touchMode?[['Gas','vasthouden om te rijden'],['Wheelie','schuif je duim omhoog vanaf Gas, laat los in het groen'],['Rem','remt en redt je wheelie, stilstaand: achteruit'],['Tip','houd je telefoon dwars']]
    :[['W of ↑','gas'],['A D of ← →','sturen'],['Spatie','wheelie: vasthouden, loslaten in het groen'],['S of ↓','rem, redt ook je wheelie, stilstaand: achteruit'],['R','terug naar het begin']]);
  $('stats').hidden=$('naarG').hidden=!started;
  if(started)rows($('stats'),[['Totaal verdiend',save.totaal+' credits'],['Langste wheelie',stat.longest.toFixed(0)+' m'],['Sprongen',`${stat.jumps}, waarvan ${stat.perfect} perfect`],['Gevallen',stat.crashes]]);
}
$('mooi').checked=hoog;$('mooi').onchange=()=>{try{localStorage.setItem('step-mooi',$('mooi').checked?'1':'0')}catch{}location.reload()};
function spelen(){$('menu').hidden=$('winkel').hidden=true;$('hud').hidden=false;$('touch').hidden=!touchMode;last=performance.now();acc=0;msgT=0;$('msg').textContent='';document.activeElement?.blur?.()}
$('naarG').onclick=()=>{place(151,Math.PI,0);mode='ride';spelen()};
// ---------- Winkel in de garage ----------
function openWinkel(){letGo();place(164,0,0);mode='shop';winkelKlaar=true;winkelT=0;$('hud').hidden=$('touch').hidden=true;$('winkel').hidden=false;toonWinkel();$('weg').focus({preventScroll:true})}
function sluitWinkel(){if(winkelT<.5)return;   // geen naklik van de remknop
  mode='ride';spelen()}
$('weg').onclick=sluitWinkel;
function toonWinkel(){
  const vol=save.snel===SNEL.length-1,p=PRIJS[save.snel+1];$('beurs').textContent=save.credits+' credits';
  $('snelNu').textContent=vol?`${SNEL[save.snel]} km/u, sneller kan niet`:`Nu ${SNEL[save.snel]} km/u, wordt ${SNEL[save.snel+1]} km/u`;
  $('trap').replaceChildren(...SNEL.map((v,i)=>{const e=document.createElement('i');e.textContent=v;e.className=i<=save.snel?'aan':'';return e}));
  const b=$('koopSnel');b.hidden=vol;b.disabled=save.credits<p;b.textContent=save.credits<p?`Nog ${p-save.credits} nodig (${p})`:`Koop voor ${p}`;
  const q=$('koopBar');q.disabled=!save.bar&&save.credits<BARPRIJS;q.textContent=save.bar?(save.barAan?'Haal eraf':'Zet erop'):save.credits<BARPRIJS?`Nog ${BARPRIJS-save.credits} nodig (${BARPRIJS})`:`Koop voor ${BARPRIJS}`;
  $('barNu').textContent=save.bar?(save.barAan?'Zit op je step. Je kunt niet meer achterover vallen.':'Ligt in de garage.'):'Vangt je op, zodat je niet achterover valt. Steunen op de bar levert minder credits op.';
}
$('koopSnel').onclick=()=>{const p=PRIJS[save.snel+1];if(p===undefined||save.credits<p)return;save.credits-=p;save.snel++;bewaar();pasToe();toonWinkel()};
$('koopBar').onclick=()=>{if(save.bar)save.barAan=!save.barAan;else{if(save.credits<BARPRIJS)return;save.credits-=BARPRIJS;save.bar=save.barAan=true}bewaar();pasToe();toonWinkel()};
let calm=matchMedia('(prefers-reduced-motion:reduce)').matches;try{const c=localStorage.getItem('step-calm');if(c!==null)calm=c==='1'}catch{}
$('calm').checked=calm;$('calm').onchange=()=>{try{localStorage.setItem('step-calm',$('calm').checked?'1':'0')}catch{}};
$('go').onclick=()=>{mode=S.crashT>0?'crash':'ride';started=true;spelen()};
$('menuBtn').onclick=openMenu;
pasToe();openMenu();$('go').disabled=false;
window.stepState=()=>({mode,...save,vmax:T.vmax,...S,...stat,fps:Math.round(1/fr),pr:B.pr()});  // alleen lezen, voor de testen
