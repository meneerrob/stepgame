// Beeld: laden van de wereld, materialen, licht en nabewerking.
import * as THREE from 'three';
import {EffectComposer} from 'three/addons/postprocessing/EffectComposer.js';
import {RenderPass} from 'three/addons/postprocessing/RenderPass.js';
import {ShaderPass} from 'three/addons/postprocessing/ShaderPass.js';
import {UnrealBloomPass} from 'three/addons/postprocessing/UnrealBloomPass.js';

const NL=6,KR=3.2;   // KR: hoeveel lichter dan de Blender-berekening
//   // aantal lampen dat per pixel glans en relief geeft
export const U={lp:{value:[]},lc:{value:[]},ld:{value:[]},lk:{value:[]},amb:{value:new THREE.Color()},t:{value:0},lmG:{value:null},gr:{value:new THREE.Vector4()},ls:{value:6}};
for(let i=0;i<NL;i++){U.lp.value.push(new THREE.Vector3(0,-99,0));U.lc.value.push(new THREE.Color(0,0,0));U.ld.value.push(new THREE.Vector3(0,-1,0));U.lk.value.push(new THREE.Vector2(-1,1))}

const LAMP=`
uniform vec3 lp[${NL}];uniform vec3 lc[${NL}];uniform vec3 ld[${NL}];uniform vec2 lk[${NL}];uniform vec3 uAmb;
vec3 lampE(int i,vec3 wp,out vec3 l){vec3 d=lp[i]-wp;float r2=max(dot(d,d),.05);l=d/sqrt(r2);return lc[i]*smoothstep(lk[i].x,lk[i].y,dot(-l,ld[i]))/r2;}
float lum(vec3 c){return dot(c,vec3(.3,.59,.11));}`;
/* soort: g = lichtkaart, v = licht per hoekpunt, n = blad, d = bewegend (step en handen) */
function patch(m,kind,L){
  m.onBeforeCompile=s=>{
    Object.assign(s.uniforms,{lp:U.lp,lc:U.lc,ld:U.ld,lk:U.lk,uAmb:U.amb,lmap:{value:L.lm}});
    const lm=kind==='g';
    s.vertexShader=s.vertexShader.replace('#include <common>',`#include <common>
      attribute vec4 aT;varying vec3 vT;varying vec3 vWP;varying vec3 vB;${lm?'attribute vec2 aL;varying vec2 vL;':'attribute vec4 aB;'}`)
      .replace('#include <begin_vertex>',`#include <begin_vertex>
      vT=aT.rgb*aT.rgb*1.6;vWP=(modelMatrix*vec4(position,1.)).xyz;${lm?'vL=aL;vB=vec3(1.);':`vB=aB.rgb*aB.rgb*${L.bm.toFixed(1)};`}`);
    s.fragmentShader=s.fragmentShader.replace('#include <common>',`#include <common>
      varying vec3 vT;varying vec3 vWP;varying vec3 vB;${lm?'varying vec2 vL;uniform sampler2D lmap;':''}${LAMP}`)
      .replace('#include <color_fragment>','diffuseColor.rgb*=vT;')
      .replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\ntotalEmissiveRadiance*=vT;')
      .replace('#include <roughnessmap_fragment>',`float roughnessFactor=roughness;
      #ifdef USE_NORMALMAP
        roughnessFactor*=texture2D(normalMap,vNormalMapUv).z;
      #endif`)
      .replace('#include <normal_fragment_maps>',`
      #ifdef USE_NORMALMAP_TANGENTSPACE
        vec3 mapN;mapN.xy=(texture2D(normalMap,vNormalMapUv).xy*2.-1.)*normalScale;mapN.z=sqrt(max(.04,1.-dot(mapN.xy,mapN.xy)));
        normal=normalize(tbn*mapN);
      #endif`)
      .replace('#include <lights_fragment_end>',`{
      vec3 B=${lm?`texture2D(lmap,vL).rgb;B*=B*${(L.ls*KR).toFixed(2)}`:kind==='d'?'vB':`vB*${KR.toFixed(1)}`};
      vec3 nw=inverseTransformDirection(normal,viewMatrix),ng=inverseTransformDirection(nonPerturbedNormal,viewMatrix);
      vec3 eN=vec3(1e-4),eG=vec3(1e-4),sp=vec3(0.);
      for(int i=0;i<${NL};i++){vec3 l;vec3 e=lampE(i,vWP,l);float a=max(dot(nw,l),0.),g=max(dot(ng,l),0.);eN+=e*a;eG+=e*g;
        vec3 lv=normalize((viewMatrix*vec4(l,0.)).xyz);sp+=e*a*BRDF_GGX(lv,geometryViewDir,normal,material);}
      iblIrradiance=vec3(0.);
      ${kind==='d'?`
        vec3 amb=uAmb*(.55+.45*(-nw.y))+vec3(.016,.026,.048)*(.6+.4*nw.y);
        irradiance+=(amb*vB.r+eN/PI*mix(.35,1.,vB.r))*PI;reflectedLight.directSpecular+=sp*vB.r;radiance*=(.35+.65*vB.r);`
      :`float dir=clamp(lum(eG)/PI/(lum(B)+1e-3),0.,1.);
        float rel=mix(1.,clamp(lum(eN)/lum(eG),.25,1.7),dir*${kind==='n'?'0.':'.85'});
        irradiance+=B*rel*PI;float sh=clamp(lum(B)*PI/(lum(eG)+1e-3)*1.4-.15,0.,1.);
        reflectedLight.directSpecular+=sp*sh;radiance*=clamp(lum(B)*2.5+.12,0.,1.);`}
      }
      #include <lights_fragment_end>`);
  };
  m.customProgramCacheKey=()=>'p'+kind;return m;
}

export async function laad(base,stap){
  const get=(u,t)=>fetch(base+u).then(r=>{if(!r.ok)throw Error(u+' '+r.status);return t==='j'?r.json():r.arrayBuffer()});
  const [W,geo]=await Promise.all([get('wereld.json','j'),get('geometrie.json','j')]);stap(.25);
  // geometrie: gzip in base64, in stukken van 4 miljoen tekens
  const stuk=geo.map(t=>atob(t)),by=new Uint8Array(stuk.reduce((n,t)=>n+t.length,0));let o=0;for(const t of stuk){for(let i=0;i<t.length;i++)by[o+i]=t.charCodeAt(i);o+=t.length}
  const bin=await new Response(new Blob([by]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();stap(.3);
  const TL=new THREE.TextureLoader(),names=['klinker','tegel','baksteen','dakpan','beton','hout','gras','haag','bast','stof','leer','grip'];let n=0;const tot=names.length*2+5;
  const tex=(f,srgb,wrap=true)=>new Promise((ok,no)=>TL.load(base+'tex/'+f+'.webp',t=>{if(srgb)t.colorSpace=THREE.SRGBColorSpace;if(wrap)t.wrapS=t.wrapT=THREE.RepeatWrapping;t.anisotropy=8;stap(.3+.7*++n/tot);ok(t)},undefined,()=>no(Error(f))));
  const licht=async f=>{const t=await tex(f,false,false);t.generateMipmaps=false;t.minFilter=THREE.LinearFilter;t.anisotropy=1;return t};
  const T={};await Promise.all([...names.flatMap(k=>[tex(k+'_c',true).then(t=>T[k]=t),tex(k+'_n',false).then(t=>T[k+'N']=t)]),
    tex('blad_c',true,false).then(t=>T.blad=t),tex('ramen',true,false).then(t=>T.ramen=t),tex('lucht',false).then(t=>T.lucht=t),
    licht('licht_g').then(t=>T.lg=t),licht('licht_w').then(t=>T.lw=t)]);
  
  return{W,bin,T};
}

export function bouw({W,bin,T},canvas,hoog,dist){
  const R=new THREE.WebGLRenderer({canvas,antialias:!hoog,stencil:true,powerPreference:'high-performance'});
  R.toneMapping=hoog?THREE.NoToneMapping:THREE.ACESFilmicToneMapping;R.toneMappingExposure=1.5;
  const scene=new THREE.Scene(),cam=new THREE.PerspectiveCamera(70,1,.06,420);cam.rotation.order='YXZ';
  scene.fog=new THREE.FogExp2(0x101726,.0062);
  // lucht
  const sky=new THREE.Mesh(new THREE.SphereGeometry(400,48,24),new THREE.ShaderMaterial({side:THREE.BackSide,depthWrite:false,fog:false,uniforms:{m:{value:T.lucht}},
    vertexShader:'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:`uniform sampler2D m;varying vec3 d;void main(){vec3 q=normalize(d);float u=atan(q.z,q.x)/6.2831853;vec2 a=vec2(fract(u),acos(clamp(q.y,-1.,1.))/3.1415927);a.y=1.-a.y;
      vec3 c=textureGrad(m,a,dFdx(vec2(u,a.y))*0.,vec2(0.)).rgb;gl_FragColor=vec4(c*c*.6*1.25,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`}));sky.frustumCulled=false;sky.renderOrder=-1;scene.add(sky);
  // materialen
  const S=(o)=>new THREE.MeshStandardMaterial(o),pbr=(k,o={})=>S({map:T[k],normalMap:T[k+'N'],roughness:1,metalness:0,...o}),em=(c,i)=>S({color:0x111111,emissive:c,emissiveIntensity:i});
  const def={klinker:()=>pbr('klinker',{roughness:.92}),tegel:()=>pbr('tegel'),baksteen:()=>pbr('baksteen'),dakpan:()=>pbr('dakpan'),beton:()=>pbr('beton',{roughness:1,color:0xb4b2ad}),hout:()=>pbr('hout',{color:0xd0c4b4}),gras:()=>pbr('gras'),haag:()=>pbr('haag'),bast:()=>pbr('bast'),
    stof:()=>pbr('stof',{roughness:.95,normalScale:new THREE.Vector2(.8,.8)}),leer:()=>pbr('leer',{roughness:1.15,color:0x8a8a8a,normalScale:new THREE.Vector2(.6,.6)}),grip:()=>pbr('grip'),
    blad:()=>S({map:T.blad,roughness:.62,alphaTest:.45,side:THREE.DoubleSide,alphaToCoverage:true}),
    raam:()=>S({color:0x040506,roughness:.05,emissive:0xffffff,emissiveMap:T.ramen,emissiveIntensity:1.0,envMapIntensity:1.3}),
    lampwit:()=>em(0xffb066,14),lampkoel:()=>em(0xfff0de,16),staal:()=>S({color:0xb9bcc0,roughness:.28,metalness:1}),velg:()=>S({color:0x8b8f94,roughness:.35,metalness:1}),antraciet:()=>S({color:0x15181a,roughness:.48,metalness:.3}),
    metaal:()=>S({color:0x17191c,roughness:.42,metalness:.75}),kozijn:()=>S({color:0xd9d9d3,roughness:.45}),verf:()=>S({color:0xffffff,roughness:.36}),autolak:()=>new THREE.MeshPhysicalMaterial({color:0xffffff,roughness:.42,metalness:.35,clearcoat:1,clearcoatRoughness:.04}),
    autoruit:()=>S({color:0x050607,roughness:.04,envMapIntensity:1.4}),rubber:()=>S({color:0x0b0b0c,roughness:.78}),plastic:()=>S({color:0xffffff,roughness:.5}),koplamp:()=>S({color:0xaeb4ba,roughness:.08,metalness:.6}),achterlicht:()=>S({color:0x5a0508,roughness:.12,emissive:0x400204,emissiveIntensity:.5}),
    kenteken:()=>S({color:0xd9a400,roughness:.5}),zonnepaneel:()=>S({color:0x0a1022,roughness:.12,metalness:.2}),display:()=>S({color:0x000000,roughness:.12,emissive:0xffffff,emissiveIntensity:1.6})};
  const M={},mat=(name,k)=>{const kk=k==='w'?'gw':k;const id=name+kk;if(!M[id]){const m=def[name]();patch(m,k==='w'||k==='g'?'g':k,{lm:k==='w'?T.lw:T.lg,ls:W.ls,bm:W.bm});M[id]=m}return M[id]};
  const G={w:new THREE.Group(),b:new THREE.Group(),f:new THREE.Group(),k:new THREE.Group()};let dispMat;
  const at=(A,o,n,s,norm)=>new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(new A(bin,o,n*s),s),s,0,norm);
  for(const q of W.meshes){
    const g=new THREE.BufferGeometry(),p=new Uint16Array(bin,q.P,q.n*4),P=new Float32Array(q.n*3);
    for(let i=0;i<q.n;i++)for(let c=0;c<3;c++)P[i*3+c]=q.lo[c]+p[i*4+c]/65535*q.sc[c];
    g.setAttribute('position',new THREE.BufferAttribute(P,3));g.setAttribute('normal',new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(new Int8Array(bin,q.N,q.n*4),4),3,0,true));
    g.setAttribute('uv',new THREE.BufferAttribute(new Float32Array(bin,q.U,q.n*2),2));g.setAttribute('aT',at(Uint8Array,q.T,q.n,4,true));
    if(q.L!==undefined)g.setAttribute('aL',new THREE.BufferAttribute(new Uint16Array(bin,q.L,q.n*2),2,true));else g.setAttribute('aB',at(Uint8Array,q.B,q.n,4,true));
    g.setIndex(new THREE.BufferAttribute(q.b?new Uint32Array(bin,q.I,q.i):new Uint16Array(bin,q.I,q.i),1));
    const m=new THREE.Mesh(g,mat(q.m,q.k));m.name=q.m;if(q.g==='w')m.matrixAutoUpdate=false;else m.frustumCulled=false;if(q.m==='display')dispMat=m.material;G[q.g].add(m);
  }
  scene.add(G.w);
  U.lmG.value=T.lg;U.gr.value.set(...W.gr);U.ls.value=W.ls*KR;
  const GR=gras(scene,W,hoog?.5:.11,dist);
  // donkere vlakte tot de horizon
  const ver=new THREE.Mesh(new THREE.PlaneGeometry(900,900),new THREE.MeshBasicMaterial({color:0x05080a}));ver.rotation.x=-Math.PI/2;ver.position.y=-.4;scene.add(ver);
  // silhouet van de stad aan de horizon
  {const c=document.createElement('canvas');c.width=4096;c.height=128;const x=c.getContext('2d');let s=11;const q=()=>(s=(s*16807)%2147483647)/2147483647;
    for(let i=0;i<4096;){const w=30+q()*110,h=16+q()*22;x.fillStyle='#0b101a';if(q()<.5){x.fillRect(i,128-h,w,h);x.beginPath();x.moveTo(i-3,128-h);x.lineTo(i+w*.5,128-h-12);x.lineTo(i+w+3,128-h);x.fill();x.fillStyle='#8a6a3c';for(let k=0;k<w/9;k++)if(q()<.3)x.fillRect(i+4+k*9,128-h+5+(q()<.5?9:0),3,3)}else for(let k=0;k<w/7;k++){x.beginPath();x.arc(i+k*7,126-h*.5,9+q()*13,0,7);x.fill();x.fillRect(i+k*7-9,126-h*.5,18,60)}i+=w*.9}
    const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.wrapS=THREE.RepeatWrapping;t.repeat.x=2;t.anisotropy=4;const m=new THREE.Mesh(new THREE.CylinderGeometry(265,265,26,64,1,true),new THREE.MeshBasicMaterial({map:t,transparent:true,side:THREE.BackSide,fog:false,depthWrite:false}));m.position.set(0,12.2,17);m.renderOrder=-.5;scene.add(m)}
  // gloed om lampen
  const gc=document.createElement('canvas');gc.width=gc.height=128;const gx=gc.getContext('2d'),gg=gx.createRadialGradient(64,64,0,64,64,64);for(let i=0;i<=40;i++){const t=i/40;gg.addColorStop(t,`rgba(255,255,255,${(.5*(1/(1+90*t*t))*(1-t)**1.5).toFixed(4)})`)};gx.fillStyle=gg;gx.fillRect(0,0,128,128);const gt=new THREE.CanvasTexture(gc);
  for(const l of W.la){if(l.k>1)continue;const s=new THREE.Sprite(new THREE.SpriteMaterial({map:gt,color:new THREE.Color(...l.c),blending:THREE.AdditiveBlending,depthWrite:false,transparent:true,fog:false,opacity:l.k?.85:.6}));s.scale.setScalar(l.k?7:3.2);s.userData.lamp=true;s.position.set(...l.p);scene.add(s)}
  // lampen kiezen bij de speler
  const lamps=W.la.map(l=>({p:new THREE.Vector3(...l.p),c:new THREE.Color(...l.c).multiplyScalar(l.w*KR/(4*Math.PI)),d:new THREE.Vector3(...l.d),k:l.k===2?[-2,-1.5]:l.k===1?[Math.cos(59*Math.PI/180),.82]:[Math.cos(79*Math.PI/180),.62],w:l.w,q:0}));
  function kies(x,z,fx,fz){
    for(const l of lamps){const dx=l.p.x-(x+fx*5),dz=l.p.z-(z+fz*5);l.q=Math.hypot(dx,dz)/Math.sqrt(l.w/640)}
    lamps.sort((a,b)=>a.q-b.q);const cut=lamps[NL].q;
    for(let i=0;i<NL;i++){const l=lamps[i];U.lp.value[i].copy(l.p);U.lc.value[i].copy(l.c).multiplyScalar(Math.min(1,Math.max(0,(cut-l.q)/4)));U.ld.value[i].copy(l.d);U.lk.value[i].set(...l.k)}
  }
  // lichtkaart van de grond uitlezen voor het licht op de step
  const lc=document.createElement('canvas'),lw=lc.width=T.lg.image.width>>2,lh=lc.height=T.lg.image.height>>2,lx=lc.getContext('2d',{willReadFrequently:true});lx.drawImage(T.lg.image,0,0,lw,lh);const ld=lx.getImageData(0,0,lw,lh).data;
  const licht=(x,z)=>{const i=Math.min(lw-1,Math.max(0,(x-W.gr[0])/(W.gr[1]-W.gr[0])*lw|0)),j=Math.min(lh-1,Math.max(0,(z-W.gr[2])/(W.gr[3]-W.gr[2])*lh|0)),o=(j*lw+i)*4,f=v=>(v/255)**2*W.ls*KR;return[f(ld[o]),f(ld[o+1]),f(ld[o+2])]};
  // omgeving voor weerspiegelingen: opname in de straat en in het park
  const pm=new THREE.PMREMGenerator(R),env=[];const tm=R.toneMapping;R.toneMapping=THREE.NoToneMapping;
  for(const[x,z]of[[0,52],[6,-28],[62,45],[62,-60],[0,-120],[-62,-60],[-62,45],[6,142],[0,164]]){const rt=new THREE.WebGLCubeRenderTarget(hoog?256:128,{type:THREE.HalfFloatType,generateMipmaps:true,minFilter:THREE.LinearMipmapLinearFilter}),cc=new THREE.CubeCamera(.1,400,rt);cc.position.set(x,1.5,z);kies(x,z,0,0);sky.position.copy(cc.position);scene.add(cc);cc.update(R,scene);scene.remove(cc);env.push({x,z,t:pm.fromCubemap(rt.texture).texture});rt.dispose()}
  const kiesEnv=(x,z)=>{if(z>158)return env[8].t;let b=env[0],m=1e9;for(let i=0;i<8;i++){const e=env[i],d=Math.hypot(e.x-x,e.z-z);if(d<m){m=d;b=e}}return b.t};
  R.toneMapping=tm;scene.environment=env[0].t;
  // koplamp van de step
  const head=new THREE.SpotLight(0xfff1dc,26,34,.52,.85,1.6);scene.add(head,head.target);
  // nabewerking
  let comp=null,fin=null,bloom;
  if(hoog){
    comp=new EffectComposer(R,new THREE.WebGLRenderTarget(4,4,{type:THREE.HalfFloatType,samples:4,stencilBuffer:true}));comp.addPass(new RenderPass(scene,cam));bloom=new UnrealBloomPass(new THREE.Vector2(4,4),.32,.65,1.0);comp.addPass(bloom);
    fin=new ShaderPass({uniforms:{tDiffuse:{value:null},v:{value:0},t:{value:0},ex:{value:1.5},c:{value:new THREE.Vector2(.5,.55)}},vertexShader:'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader:`uniform sampler2D tDiffuse;uniform float v,t,ex;uniform vec2 c;varying vec2 u;
      vec3 aces(vec3 x){const mat3 a=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777),b=mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602);x=a*x;x=(x*(x+.0245786)-.000090537)/(x*(.983729*x+.432951)+.238081);return clamp(b*x,0.,1.);}
      float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
      void main(){vec2 d=u-c;float r=dot(d,d);float k=v*smoothstep(.05,.42,r)*(u.y<.42?smoothstep(.0,.42,abs(d.x)):1.);float j=h(u+t);vec3 s=vec3(0.);
        for(int i=0;i<8;i++)s+=texture2D(tDiffuse,u-d*k*(float(i)+j)/8.).rgb;s/=8.;
        s=aces(s*ex/.6);s=pow(s,vec3(1./2.2));s=mix(s,s*s*(3.-2.*s),.12);s*=1.-.42*smoothstep(.12,.62,r);s+=(h(u*1.3+t)-.5)*.018;gl_FragColor=vec4(s,1.);}`});
    comp.addPass(fin);
  }
  const sch=schaduw(scene);let pr=0;
  function maat(w,h,p){pr=p;cam.aspect=w/h;cam.fov=Math.min(84,Math.max(66,2*Math.atan(.60/cam.aspect)*180/Math.PI));cam.updateProjectionMatrix();R.setPixelRatio(p);R.setSize(w,h,false);if(comp){comp.setPixelRatio(p);comp.setSize(w,h)}}
  function teken(t,snel){U.t.value=t;sky.position.copy(cam.position);scene.environment=kiesEnv(cam.position.x,cam.position.z);for(const g of GR)g.visible=Math.hypot(g.userData.x-cam.position.x,g.userData.z-cam.position.z)<(hoog?85:60);if(comp){fin.uniforms.v.value=snel;fin.uniforms.t.value=t%7;comp.render()}else R.render(scene,cam)}
  return{R,scene,cam,G,kies,licht,maat,teken,head,sch,lamps,dispMat,pr:()=>pr};
}

// grassprieten: kleur en licht komen uit de lichtkaart van de grond
function gras(scene,W,dens,dist){
  const vak=new Map(),r=(()=>{let s=7;return()=>(s=(s*16807)%2147483647)/2147483647})();
  for(const[x0,x1,z0,z1,y]of W.gras){
    const n=(x1-x0)*(z1-z0)*46*dens*(y<.05&&y>0?2:1)+r()|0;for(let i=0;i<n;i++){const x=x0+(x1-x0)*r(),z=z0+(z1-z0)*r();if(y>.05&&dist(x,z)<7.14&&Math.hypot(x,z-130)>6.5)continue;if(W.pad.some(p=>x>p[0]&&x<p[1]&&z>p[2]&&z<p[3]))continue;
      const k=Math.floor(x/42)+','+Math.floor(z/42);if(!vak.has(k))vak.set(k,[]);vak.get(k).push(x,y,z,r())}}
  const P=[],I=[];
  for(let k=0;k<4;k++){const a=k*1.7,cx=Math.cos(a*2.1)*.045,cz=Math.sin(a*2.7)*.045,o=P.length/3,h=.7+.3*Math.sin(k*5);P.push(cx-Math.cos(a)*.008,0,cz-Math.sin(a)*.008,cx+Math.cos(a)*.008,0,cz+Math.sin(a)*.008,cx+.025*Math.cos(a+1),.6*h,cz+.025*Math.sin(a+1),cx+.06*Math.cos(a+1),h,cz+.06*Math.sin(a+1));I.push(o,o+1,o+2,o,o+2,o+3)}
  const PA=new THREE.Float32BufferAttribute(P,3);
  const mt=new THREE.ShaderMaterial({side:THREE.DoubleSide,uniforms:{lmG:U.lmG,gr:U.gr,ls:U.ls,t:U.t},vertexShader:`attribute vec4 o;uniform sampler2D lmG;uniform vec4 gr;uniform float ls,t;varying vec3 c;varying float f;
    void main(){float a=o.w*40.,s=sin(a),q=cos(a),h=.055+.075*fract(o.w*7.3);vec3 p=vec3(position.x*q-position.z*s,position.y*h,position.x*s+position.z*q);p.x+=position.y*position.y*sin(t*1.7+o.x*1.3+o.z)*.012;p+=o.xyz;
    vec3 L=texture2D(lmG,vec2((o.x-gr.x)/(gr.y-gr.x),1.-(o.z-gr.z)/(gr.w-gr.z))).rgb;L*=L*ls;c=mix(vec3(.040,.058,.012),vec3(.125,.150,.045),position.y*(.6+.4*fract(o.w*13.)))*L*(.45+.85*position.y);vec4 mv=viewMatrix*vec4(p,1.);f=1.-exp(-mv.z*mv.z*.0000384);gl_Position=projectionMatrix*mv;}`,
    fragmentShader:`varying vec3 c;varying float f;void main(){gl_FragColor=vec4(mix(c,vec3(.0052,.0086,.0194),f),1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`});
  return[...vak].map(([k,pos])=>{const g=new THREE.InstancedBufferGeometry();g.setAttribute('position',PA);g.setIndex(I);g.setAttribute('o',new THREE.InstancedBufferAttribute(new Float32Array(pos),4));g.instanceCount=pos.length/4;
    const[a,c]=k.split(',').map(v=>(+v+.5)*42);g.boundingSphere=new THREE.Sphere(new THREE.Vector3(a,0,c),30);const m=new THREE.Mesh(g,mt);m.userData={x:a,z:c};scene.add(m);return m});
}

// schaduw van jou en je step, geprojecteerd vanaf de twee dichtstbijzijnde lampen
function schaduw(scene){
  const parts=[],add=(g,x,y,z,rx=0,rz=0)=>{g.rotateX(rx);g.rotateZ(rz);g.translate(x,y,z);parts.push(g.toNonIndexed())};
  add(new THREE.BoxGeometry(.18,.07,.6),0,.2,-.45);add(new THREE.CylinderGeometry(.125,.125,.07,20),0,.127,0,0,Math.PI/2);add(new THREE.CylinderGeometry(.125,.125,.07,20),0,.127,-.94,0,Math.PI/2);add(new THREE.CylinderGeometry(.025,.025,.95,8),0,.7,-.92);add(new THREE.CylinderGeometry(.02,.02,.65,8),0,1.18,-.92,0,Math.PI/2);
  add(new THREE.CapsuleGeometry(.17,.42,4,12),0,1.22,-.36);add(new THREE.CylinderGeometry(.06,.075,.2,10),0,1.56,-.37);add(new THREE.SphereGeometry(.125,16,12),0,1.70,-.38);add(new THREE.CapsuleGeometry(.075,.7,4,8),-.07,.62,-.30,.1);add(new THREE.CapsuleGeometry(.075,.7,4,8),.08,.62,-.52,-.1);
  for(const s of[-1,1])add(new THREE.CapsuleGeometry(.048,.52,4,8),s*.27,1.3,-.66,-1.15,s*-.1);
  const n=parts.reduce((a,g)=>a+g.attributes.position.count,0),P=new Float32Array(n*3);let o=0;for(const g of parts){P.set(g.attributes.position.array,o);o+=g.attributes.position.array.length}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(P,3));
  return[0,1].map(i=>{const u={L:{value:new THREE.Vector3(0,5,0)},q:{value:new THREE.Vector3()},n:{value:new THREE.Vector3(0,1,0)},a:{value:0}};
    const m=new THREE.Mesh(g,new THREE.ShaderMaterial({transparent:true,depthWrite:false,side:THREE.DoubleSide,uniforms:u,stencilWrite:true,stencilRef:i+1,stencilFunc:THREE.NotEqualStencilFunc,stencilZPass:THREE.ReplaceStencilOp,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-4,
      vertexShader:'uniform vec3 L,n,q;varying float d;void main(){vec3 w=(modelMatrix*vec4(position,1.)).xyz;float hw=max(dot(w-q,n),0.),hl=dot(L-q,n);vec3 p=L+(w-L)*(hl/max(hl-hw,.3))+n*.012;d=hw;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}',
      fragmentShader:'uniform float a;varying float d;void main(){gl_FragColor=vec4(0.,0.,0.,a*(1.-.35*clamp(d/1.8,0.,1.)));}'}));
    m.frustumCulled=false;m.renderOrder=5+i;m.matrixAutoUpdate=false;scene.add(m);return{m,u}});
}
