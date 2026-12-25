// The 3D pictures of the opening screen (src/landing/club-*.webp), as a three.js scene. Not part of the build.
// To draw them again: npm i three esbuild in an empty folder, bundle this file with esbuild, load it in a page in Chromium, and call
// shot('pawn', 960, 1122) for Training, shot('king', 960, 1122) for Just play and shot('clock', 960, 1122) for Other.
// Each returns a JPEG data URL; save it as WebP.
import * as T from 'three';
const W=1000,H=900;
const V=a=>a.map(([x,y])=>new T.Vector2(x,y));
const smooth=(pts,n=160)=>new T.SplineCurve(V(pts)).getPoints(n);
const foot=[[.01,0],[.62,0],[.64,.04],[.64,.14],[.6,.19],[.54,.21],[.56,.25],[.54,.31],[.44,.37]];
const pawn=[...foot,[.3,.52],[.22,.72],[.19,.9],[.2,.95],[.34,.99],[.35,1.03],[.24,1.07],[.2,1.09],[.29,1.17],[.34,1.3],[.32,1.42],[.22,1.54],[.1,1.6],[.005,1.61]];
const king=[...foot.map(([x,y])=>[x*1.18,y*1.15]),[.36,.66],[.27,1],[.22,1.45],[.215,1.68],[.23,1.72],[.4,1.76],[.41,1.81],[.29,1.85],[.3,1.89],[.35,1.92],[.34,1.96],[.24,2],[.26,2.1],[.33,2.35],[.38,2.52],[.37,2.55],[.3,2.58],[.16,2.68],[.09,2.72],[.1,2.76],[.07,2.82],[.005,2.83]];
const mat=c=>new T.MeshPhysicalMaterial({color:c,roughness:.32,clearcoat:.55,clearcoatRoughness:.25});
const piece=(p,c,x,z)=>{const g=new T.Group(),m=mat(c);const l=new T.Mesh(new T.LatheGeometry(smooth(p),96),m);g.add(l);if(p===king){const s=(w,h,y)=>{const b=new T.Mesh(new T.BoxGeometry(w,h,.09),m);b.position.y=y;g.add(b)};s(.1,.4,2.98);s(.32,.1,3.03)}g.traverse(o=>{o.castShadow=o.receiveShadow=true});g.position.set(x,0,z);return g};
// A wooden chess clock: two dials with brass rims, and a button for each player.
const clock=()=>{
 const g=new T.Group(),wood=mat('#5a2415'),brass=new T.MeshPhysicalMaterial({color:'#d9a552',metalness:.75,roughness:.3,clearcoat:.4}),ink=new T.MeshStandardMaterial({color:'#24121a',roughness:.6});
 const add=(geo,m,x,y,z,rx=0,rz=0)=>{const o=new T.Mesh(geo,m);o.position.set(x,y,z);o.rotation.set(rx,0,rz);g.add(o);return o};
 const w=1.55,h=1.42,c=.16,o=new T.Shape();o.moveTo(-w+c,0);o.lineTo(w-c,0);o.quadraticCurveTo(w,0,w,c);o.lineTo(w,h-c);o.quadraticCurveTo(w,h,w-c,h);o.lineTo(-w+c,h);o.quadraticCurveTo(-w,h,-w,h-c);o.lineTo(-w,c);o.quadraticCurveTo(-w,0,-w+c,0);
 add(new T.ExtrudeGeometry(o,{depth:.62,bevelEnabled:true,bevelSize:.05,bevelThickness:.05,bevelSegments:6,curveSegments:16}),wood,0,.14,-.31);
 for(const x of[-1.2,1.2])add(new T.CylinderGeometry(.12,.16,.16,32),brass,x,.07,0);
 [[-.76,10,8.6],[.76,10,2.2]].forEach(([x,hour,min],i)=>{
  const y=.85;
  add(new T.CylinderGeometry(.58,.58,.06,96),new T.MeshStandardMaterial({color:'#fff0d2',roughness:.55}),x,y,.36,Math.PI/2);
  add(new T.TorusGeometry(.59,.05,24,96),brass,x,y,.39);
  for(let k=0;k<12;k++){const a=k*Math.PI/6,l=k%3?.07:.13;add(new T.BoxGeometry(k%3?.022:.036,l,.012),ink,x+Math.sin(a)*(.5-l/2),y+Math.cos(a)*(.5-l/2),.397,0,-a)}
  for(const[t,l,b]of[[(hour+min/12)/12,.27,.045],[min/12,.42,.03]]){const a=t*2*Math.PI;add(new T.BoxGeometry(b,l,.014),ink,x+Math.sin(a)*l/2,y+Math.cos(a)*l/2,.41,0,-a)}
  add(new T.CylinderGeometry(.045,.045,.05,32),brass,x,y,.415,Math.PI/2);
  add(new T.CylinderGeometry(.07,.07,.3,32),brass,x,i?1.68:1.62,0);add(new T.CylinderGeometry(.17,.17,.09,48),brass,x,i?1.84:1.76,0);
 });
 g.traverse(m=>{m.castShadow=m.receiveShadow=true});return g};
window.shot=(kind,w,h)=>{
 const r=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});r.setSize(w,h);r.shadowMap.enabled=true;r.shadowMap.type=T.PCFSoftShadowMap;r.toneMapping=T.ACESFilmicToneMapping;r.toneMappingExposure=1.15;
 const s=new T.Scene(),bg=new T.Color({pawn:'#24121a',king:'#321722',clock:'#2b1a14'}[kind]);s.background=bg;s.fog=new T.Fog(bg,8.5,15);
 for(let i=-9;i<9;i++)for(let j=-12;j<4;j++){const m=new T.Mesh(new T.PlaneGeometry(1.6,1.6),new T.MeshStandardMaterial({color:(i+j)&1?'#c89c66':'#5b2f1e',roughness:.45}));m.rotation.x=-Math.PI/2;m.position.set(i*1.6+.8,0,j*1.6+.8);m.receiveShadow=true;s.add(m)}
 const iv='#ead3a8',dk='#3a1712';
 if(kind=='pawn')s.add(piece(pawn,iv,0.8,.8),piece(pawn,iv,-2.4,-.8),piece(pawn,iv,4,-.8),piece(pawn,dk,-.8,-5.6),piece(pawn,dk,2.4,-5.6));
 else if(kind=='clock'){const c=clock();c.position.set(.8,0,.1);c.rotation.y=-.2;s.add(c,piece(pawn,dk,3.4,-3.2),piece(pawn,iv,-2.4,-4))}
 else s.add(piece(king,iv,-.1,.7),piece(king,dk,1.9,-.9),piece(pawn,iv,-2.4,-.8),piece(pawn,dk,4,-4));
 const k=new T.SpotLight('#ffdcae',260,0,.62,.8,2);k.position.set(-5,8,5);k.target.position.set(.8,.6,0);k.castShadow=true;k.shadow.mapSize.set(2048,2048);k.shadow.radius=5;k.shadow.bias=-.0004;s.add(k,k.target);
 const rim=new T.DirectionalLight('#ff9a6a',1.1);rim.position.set(6,3,-5);s.add(rim,new T.HemisphereLight('#c9a0a8','#401a14',.55));
 const cam=new T.PerspectiveCamera(30,w/h,.1,60);
 if(kind=='pawn'){cam.position.set(.8,1.7,6.6);cam.lookAt(.8,.32,0)}else if(kind=='clock'){cam.position.set(.8,2.3,10.6);cam.lookAt(.8,.1,0)}else{cam.position.set(.9,2.4,9.6);cam.lookAt(.9,.75,0)}
 r.render(s,cam);return r.domElement.toDataURL('image/jpeg',.9)};
