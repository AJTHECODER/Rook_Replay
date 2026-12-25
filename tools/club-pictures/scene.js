// The 3D pictures of the opening screen (src/landing/club-*.webp), as a three.js scene. Not part of the build.
// To draw them again: npm i three esbuild in an empty folder, bundle this file with esbuild, load it in a page in Chromium, and call
// shot('pawn', 960, 1122) for School, shot('king', 1200, 980) for Just play and shot('king', 960, 1122) for its phone picture.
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
window.shot=(kind,w,h)=>{
 const r=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});r.setSize(w,h);r.shadowMap.enabled=true;r.shadowMap.type=T.PCFSoftShadowMap;r.toneMapping=T.ACESFilmicToneMapping;r.toneMappingExposure=1.15;
 const s=new T.Scene(),bg=new T.Color(kind=='pawn'?'#24121a':'#321722');s.background=bg;s.fog=new T.Fog(bg,8.5,15);
 for(let i=-9;i<9;i++)for(let j=-12;j<4;j++){const m=new T.Mesh(new T.PlaneGeometry(1.6,1.6),new T.MeshStandardMaterial({color:(i+j)&1?'#c89c66':'#5b2f1e',roughness:.45}));m.rotation.x=-Math.PI/2;m.position.set(i*1.6+.8,0,j*1.6+.8);m.receiveShadow=true;s.add(m)}
 const iv='#ead3a8',dk='#3a1712';
 if(kind=='pawn')s.add(piece(pawn,iv,0.8,.8),piece(pawn,iv,-2.4,-.8),piece(pawn,iv,4,-.8),piece(pawn,dk,-.8,-5.6),piece(pawn,dk,2.4,-5.6));
 else s.add(piece(king,iv,-.1,.7),piece(king,dk,1.9,-.9),piece(pawn,iv,-2.4,-.8),piece(pawn,dk,4,-4));
 const k=new T.SpotLight('#ffdcae',260,0,.62,.8,2);k.position.set(-5,8,5);k.target.position.set(.8,.6,0);k.castShadow=true;k.shadow.mapSize.set(2048,2048);k.shadow.radius=5;k.shadow.bias=-.0004;s.add(k,k.target);
 const rim=new T.DirectionalLight('#ff9a6a',1.1);rim.position.set(6,3,-5);s.add(rim,new T.HemisphereLight('#c9a0a8','#401a14',.55));
 const cam=new T.PerspectiveCamera(30,w/h,.1,60);
 if(kind=='pawn'){cam.position.set(.8,1.7,6.6);cam.lookAt(.8,.32,0)}else{cam.position.set(.9,2.4,9.6);cam.lookAt(.9,.75,0)}
 r.render(s,cam);return r.domElement.toDataURL('image/jpeg',.9)};
