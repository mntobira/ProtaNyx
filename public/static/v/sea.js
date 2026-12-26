/* ProtaNyx — 明け方の空と海と帆船。開幕・タイトル・ログイン後の画面で同じ景色を使う
   空と海は WebGL、舟と生きものは 2D で重ねる。舟の絵はそのまま水面の映り込みにも使う
   ふれると：海＝波紋と夜光虫、舟がそこへ向かう／空＝流れ星／舟＝灯りが空へ昇る */
(function () {
  'use strict';
  const Q = window.Q; if (!Q) return;
  const TAU = Math.PI * 2, R = Math.random;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const smooth = k => { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); };

  /* ================= 空と海（シェーダー） ================= */
  const VS = 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}';
  const FS = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform vec2 res; uniform float scale,hz,d,t;
uniform sampler2D ship, skyTex; uniform float pass; uniform vec4 box; /* 中心x, 喫水線y, 幅, 高さ */
uniform float anchor, dir; uniform vec2 lamp;
uniform vec3 rip[6];
float H(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float N(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(H(i),H(i+vec2(1,0)),f.x),mix(H(i+vec2(0,1)),H(i+vec2(1,1)),f.x),f.y);}
float F(vec2 p){float v=0.,a=.5;for(int i=0;i<4;i++){v+=a*N(p);p=p*2.03+vec2(17.,9.);a*=.5;}return v;}
vec3 C(float r,float g,float b){return vec3(r,g,b)/255.;}
vec2 moonAt(){return vec2(res.x*.84,max(58.,hz*.17));}

vec3 sky(vec2 p){
  float e=clamp((hz-p.y)/max(hz,1.),0.,1.);
  vec3 c=mix(mix(C(27,26,62),C(178,108,132),d),mix(C(18,19,50),C(92,62,112),d),smoothstep(0.,.2,e));
  c=mix(c,mix(C(10,12,36),C(40,34,84),d),smoothstep(.16,.46,e));
  c=mix(c,C(4,6,20),smoothstep(.4,.95,e));
  vec2 sun=vec2(res.x*.5,hz+6.);
  vec2 q=(p-sun)/vec2(max(res.x*.55,280.),hz*.24);
  float g=exp(-dot(q,q)*1.6);
  c+=C(255,150,122)*g*.44*d;
  vec2 q2=(p-sun)/vec2(70.,26.); c+=C(255,222,192)*exp(-dot(q2,q2))*.36*d;
  /* 天の川 */
  float band=exp(-pow((p.y-hz*.22-(p.x-res.x*.5)*.34)/(hz*.13),2.));
  float neb=F(p/70.+3.);
  c+=mix(C(84,74,150),C(150,96,140),neb)*band*smoothstep(.35,.85,neb)*.34*(1.-d*.45);
  /* 星 */
  for(int k=0;k<2;k++){
    float cell=k==0?13.:34.;
    vec2 id=floor(p/cell); float h=H(id+float(k)*51.);
    if(h>(k==0?.8:.72)){
      vec2 o=vec2(H(id+7.),H(id+13.))*.6+.2;
      float r=length(p-(id+o)*cell);
      float tw=.55+.45*sin(t*(.5+H(id+3.)*1.8)+h*40.);
      float a=(k==0?.55*exp(-r*r*1.6):exp(-r*r*.9)+.16*exp(-r*.55))*tw;
      c+=mix(C(214,224,255),C(255,214,226),H(id+21.))*a*smoothstep(.04,.42,e)*(1.-d*.25);
    }
  }
  /* 三日月 */
  vec2 m=moonAt(); float r=length(p-m);
  float cres=smoothstep(12.,10.8,r)*smoothstep(10.2,11.8,length(p-m-vec2(5.5,-3.5)));
  c+=C(255,236,226)*cres*.95+C(190,160,220)*exp(-r/22.)*.16;
  /* たなびく雲：下側が朝の色に染まる */
  vec2 u=vec2(p.x/210.+t*.011,(hz-p.y)/34.);
  float w=F(u*vec2(.6,.5)+4.);
  float n=F(u+vec2(w*1.6,w*.5));
  float lay=smoothstep(.03,.14,e)*(1.-smoothstep(.34,.62,e));
  float cl=smoothstep(.48,.78,n)*lay;
  float under=clamp((n-F(u+vec2(w*1.6,w*.5-.32)))*4.+.35,0.,1.);
  vec3 lit=mix(C(70,56,108),C(255,166,148),under*(1.-smoothstep(.04,.42,e)));
  lit+=C(255,205,170)*g*under*.5;
  c=mix(c,mix(C(24,24,58),lit,d),cl*.82);
  return c;
}

/* 水平線の島影と灯台 */
float ridge(float x){
  float u=x/res.x;
  float l=smoothstep(.34,.0,u), r=smoothstep(.72,.98,u);
  return (l*(10.+24.*F(vec2(x/46.,2.)))+r*(6.+18.*F(vec2(x/38.,9.))))*min(1.,hz/420.);
}

vec3 cached(vec2 q){return texture2D(skyTex,vec2(q.x/res.x,q.y/hz)).rgb;}

void main(){
  /* pass=1：空だけを下絵に描く（ときどき）。pass=0：下絵を使って画面を描く（毎回） */
  if(pass>.5){gl_FragColor=vec4(sky(gl_FragCoord.xy/scale),1.);return;}
  vec2 p=vec2(gl_FragCoord.x/scale,res.y-gl_FragCoord.y/scale);
  vec3 c;
  if(p.y<hz){
    c=cached(p);
    float h=ridge(p.x), top=hz-h;
    if(p.y>top-1.){
      vec3 land=mix(C(9,10,30),mix(C(30,27,64),C(98,66,104),d),clamp((p.y-top)/18.,0.,1.)*.55);
      c=mix(c,land,smoothstep(top-.8,top+.8,p.y));
    }
  } else {
    float dy=p.y-hz, depth=clamp(dy/max(res.y-hz,1.),0.,1.);
    /* 奥行き：遠いほど波が細かい。向きの違う細長いうねりを重ねる */
    float z=260./(dy+22.);
    vec2 w=vec2((p.x-res.x*.5)*z/60.,z*9.);
    float bend=N(w*vec2(.35,.5)+t*.08)*5.;
    float a=sin(w.y*1.7+w.x*.55+t*1.1+bend)*.5;
    float b=sin(w.y*3.1-w.x*1.3+t*1.7+bend*1.6)*.3;
    float s=sin(dy*.21-t*1.3+sin(p.x*.021+t*.2)*2.4+bend)*.2;
    float calm=smoothstep(0.,26.,dy);
    vec2 off=vec2((a*.7+b+s)*(1.5+depth*9.),(a+b+s)*(1.+depth*9.))*(.25+.75*calm);
    float glow=0.;
    for(int i=0;i<6;i++){
      vec3 q=rip[i]; if(q.z<0.) continue;
      vec2 v=(p-q.xy)*vec2(1.,3.1); float l=length(v)+.001;
      float front=q.z*75.+4.;
      float ring=exp(-pow((l-front)/13.,2.))*exp(-q.z*1.1);
      off+=(v/l)*sin((l-front)*.34)*ring*14.;
      glow+=ring*(.45+.9*N(p/3.+t*2.))+exp(-l*l/500.)*exp(-q.z*3.);
    }
    vec2 rp=vec2(p.x+off.x,hz-dy*.92+off.y);
    rp.y=min(rp.y,hz-.5);
    c=cached(rp);
    if(rp.y>hz-ridge(rp.x)) c=C(12,12,34);
    float k=smoothstep(0.,.85,depth);
    c=mix(c*.8,C(4,6,22),k*.9);
    c+=C(46,34,78)*max(0.,a+b)*.3*(1.-k*.7);
    /* 朝日の光の道：横に細長いきらめき */
    float wid=10.+dy*.32;
    float path=exp(-pow((p.x-res.x*.5+off.x*2.)/wid,2.));
    float row=dy/(2.2+depth*5.);
    float g1=N(vec2(p.x/(9.+depth*20.)+floor(row)*7.3+sin(t*.4+floor(row))*1.5,floor(row)*3.1+t*.9));
    float line=pow(max(0.,sin(fract(row)*3.14159)),3.);
    float spark=smoothstep(.56,.86,g1)*line;
    c+=C(255,206,184)*path*(spark*.85+.09)*d*(1.-depth*.75);
    vec2 m=moonAt();
    float mp=exp(-pow((p.x-m.x+off.x*2.)/(4.+dy*.07),2.));
    c+=C(214,200,255)*mp*spark*.45*(1.-depth*.6);
    /* 舟の映り込み */
    float wl=box.y;
    if(p.y>wl){
      float m2=p.y-wl;
      vec2 sp=vec2(p.x+off.x*.55,wl-m2*1.04+off.y*.35);
      vec2 uv=vec2((sp.x-box.x)/box.z*dir+.5,(sp.y-wl)/box.w+anchor);
      if(uv.x>0.&&uv.x<1.&&uv.y>0.&&uv.y<1.){
        vec4 sh=texture2D(ship,uv);
        c=mix(c,sh.rgb*.55+C(20,14,40)*.4,sh.a*.72*(1.-smoothstep(0.,box.w*.95,m2)));
      }
      float lx=exp(-pow((p.x-lamp.x+off.x*1.3)/(2.+m2*.07),2.));
      c+=C(255,196,128)*lx*exp(-m2/(box.w*.8))*(.35+spark);
    }
    c+=mix(C(130,225,255),C(255,170,220),.5+.5*sin(p.x*.05+t))*glow*.6;
  }
  /* 水平線のもや */
  float mist=exp(-pow((p.y-hz)/(p.y<hz?16.:9.),2.));
  c+=mix(C(40,36,80),C(230,160,160),d)*mist*(.12+.2*N(vec2(p.x/80.-t*.08,p.y/9.)));
  c*=1.-.2*pow(length((p/res-.5)*vec2(1.,.8)),2.);
  c+=(H(p+fract(t))-.5)/255.*1.6;
  gl_FragColor=vec4(c,1.);
}`.replace(/C\((\d+),(\d+),(\d+)\)/g, 'C($1.,$2.,$3.)'); /* GLSL は整数を小数に直してくれない */

  let gc = null, gl = null, U = null, tex = null, skyTex = null, fbo = null, skyKey = '', age = 0, dead = false, quality = 1.5, seen = 0, total = 0, frames = 0;
  const initGL = () => {
    gl = gc.getContext('webgl', { alpha: false, antialias: false, powerPreference: 'low-power' });
    if (!gl) return false;
    const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { if (window.console) console.warn(gl.getShaderInfoLog(s)); return null; } return s; };
    const v = sh(gl.VERTEX_SHADER, VS), f = sh(gl.FRAGMENT_SHADER, FS); if (!v || !f) return false;
    const pr = gl.createProgram(); gl.attachShader(pr, v); gl.attachShader(pr, f); gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return false;
    gl.useProgram(pr);
    const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const a = gl.getAttribLocation(pr, 'a'); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
    U = {}; ['res', 'scale', 'hz', 'd', 't', 'ship', 'skyTex', 'pass', 'box', 'anchor', 'dir', 'lamp', 'rip'].forEach(n => U[n] = gl.getUniformLocation(pr, n));
    const texture = () => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]].forEach(([k, val]) => gl.texParameteri(gl.TEXTURE_2D, k, val)); return t; };
    tex = texture(); skyTex = texture(); fbo = gl.createFramebuffer(); skyKey = '';
    return true;
  };
  const setup = () => {
    if (gc || dead) return;
    gc = document.createElement('canvas');
    gc.addEventListener('webglcontextlost', e => { e.preventDefault(); gl = null; });
    gc.addEventListener('webglcontextrestored', () => { if (!initGL()) gl = null; });
    if (!initGL()) { gl = null; dead = true; }
  };

  /* ================= 帆船（幅240×高さ220、喫水線 y=184、右向き） ================= */
  const SW = 240, SH = 220, WL = 184;
  const art = document.createElement('canvas'); art.width = SW * 2; art.height = SH * 2;
  const paintShip = t => {
    const x = art.getContext('2d'); x.setTransform(2, 0, 0, 2, 0, 0); x.clearRect(0, 0, SW, SH);
    x.lineCap = 'round'; x.lineJoin = 'round';
    const b = Math.sin(t * .9) * 2.2; /* 帆の息づかい */
    const line = (pts, w, c) => { x.strokeStyle = c; x.lineWidth = w; x.beginPath(); pts.forEach((p, i) => i ? x.lineTo(p[0], p[1]) : x.moveTo(p[0], p[1])); x.stroke(); };
    const sail = (mx, top, bot, half, belly) => {
      const g = x.createLinearGradient(mx - half, top, mx + half, bot);
      g.addColorStop(0, '#8E78B4'); g.addColorStop(.42, '#F3CFDD'); g.addColorStop(.72, '#FFF0E6'); g.addColorStop(1, '#E7A7B4');
      x.fillStyle = g; x.beginPath(); x.moveTo(mx - half * .82, top);
      x.quadraticCurveTo(mx + belly * .5, top + 3, mx + half * .82, top);
      x.quadraticCurveTo(mx + half + belly, (top + bot) / 2, mx + half, bot);
      x.quadraticCurveTo(mx + belly * .4, bot - 9 - belly * .3, mx - half, bot);
      x.quadraticCurveTo(mx - half * .82 + belly * .7, (top + bot) / 2, mx - half * .82, top); x.fill();
      [-.45, 0, .45].forEach(k => line([[mx + half * k, top + 2], [mx + half * k + belly * .45, (top + bot) / 2], [mx + half * k, bot - 6]], .6, 'rgba(110,76,130,.28)'));
      line([[mx - half * .86, top], [mx + half * .86, top]], 2, '#3A2748');
      line([[mx - half - 2, bot], [mx - half * .3, bot - 2]], 1.2, '#3A2748');
    };
    /* 索具と帆柱 */
    const rig = 'rgba(255,214,206,.38)';
    line([[226, 138], [146, 26]], .7, rig); line([[226, 138], [146, 74]], .6, rig); line([[146, 26], [86, 44]], .6, rig); line([[86, 44], [30, 140]], .7, rig); line([[146, 26], [108, 152]], .5, rig); line([[86, 44], [118, 154]], .5, rig);
    line([[86, 166], [86, 40]], 3.2, '#2A1B34'); line([[146, 166], [146, 22]], 3.4, '#2A1B34');
    line([[190, 154], [228, 137]], 2.6, '#2A1B34');
    /* 三角帆 */
    const j = x.createLinearGradient(150, 50, 220, 140); j.addColorStop(0, '#FBE3E6'); j.addColorStop(1, '#B48CBA');
    x.fillStyle = j; x.beginPath(); x.moveTo(149, 34); x.quadraticCurveTo(196 + b, 92, 222, 137); x.quadraticCurveTo(186, 134 - b, 154, 142); x.quadraticCurveTo(164 + b, 92, 149, 34); x.fill();
    /* 後ろの縦帆 */
    const k = x.createLinearGradient(30, 60, 84, 140); k.addColorStop(0, '#A98AC0'); k.addColorStop(1, '#F6D0D6');
    x.fillStyle = k; x.beginPath(); x.moveTo(83, 56); x.quadraticCurveTo(52 + b, 104, 32, 140); x.quadraticCurveTo(58, 132 + b, 83, 138); x.fill();
    sail(86, 56, 96, 24, 9 + b); sail(86, 100, 146, 29, 11 + b);
    sail(146, 34, 66, 23, 9 + b); sail(146, 70, 110, 31, 12 + b); sail(146, 114, 154, 36, 13 + b);
    /* 旗 */
    const flag = (fx, fy, len) => { x.fillStyle = '#FF8DB7'; x.beginPath(); x.moveTo(fx, fy); for (let i = 1; i <= 8; i++) x.lineTo(fx - len * i / 8, fy + 1 + Math.sin(t * 4 - i * .8) * i * .35 + i * .25); for (let i = 7; i >= 0; i--) x.lineTo(fx - len * i / 8, fy + 7 - i * .6 + Math.sin(t * 4 - i * .8) * i * .35); x.fill(); };
    flag(146, 18, 34); flag(86, 36, 24);
    /* 船体 */
    const h = x.createLinearGradient(0, 148, 0, WL); h.addColorStop(0, '#4A2C4E'); h.addColorStop(.45, '#251632'); h.addColorStop(1, '#0B0816');
    x.fillStyle = h; x.beginPath(); x.moveTo(22, 142); x.lineTo(54, 146); x.quadraticCurveTo(62, 162, 92, 163); x.quadraticCurveTo(150, 168, 214, 150); x.quadraticCurveTo(200, 176, 180, WL); x.lineTo(56, WL); x.quadraticCurveTo(32, 172, 22, 142); x.fill();
    x.strokeStyle = '#F2C79A'; x.lineWidth = 1.4; x.beginPath(); x.moveTo(22, 142); x.lineTo(54, 146); x.quadraticCurveTo(62, 162, 92, 163); x.quadraticCurveTo(150, 168, 214, 150); x.stroke();
    x.strokeStyle = 'rgba(255,170,190,.55)'; x.lineWidth = .8; x.beginPath(); x.moveTo(34, 163); x.quadraticCurveTo(120, 178, 196, 167); x.stroke();
    /* 窓の灯り */
    [[36, 153], [47, 155], [76, 170], [96, 172], [116, 172.5], [136, 172], [156, 170]].forEach(([wx, wy], i) => {
      const a = .75 + .25 * Math.sin(t * 2 + i * 1.7), g = x.createRadialGradient(wx, wy, 0, wx, wy, 6);
      g.addColorStop(0, `rgba(255,214,140,${a})`); g.addColorStop(.35, `rgba(255,170,110,${a * .35})`); g.addColorStop(1, 'rgba(255,170,110,0)');
      x.fillStyle = g; x.fillRect(wx - 6, wy - 6, 12, 12);
    });
    /* 船尾の灯籠 */
    line([[26, 142], [24, 128]], 1.4, '#2A1B34');
    const g = x.createRadialGradient(24, 126, 0, 24, 126, 17); g.addColorStop(0, '#FFF3D2'); g.addColorStop(.18, 'rgba(255,206,130,.85)'); g.addColorStop(1, 'rgba(255,170,110,0)');
    x.fillStyle = g; x.fillRect(7, 109, 34, 34);
  };

  /* ================= 舟の動きと、ふれた時のできごと ================= */
  const ship = { x: -1, to: -1, W: 0, face: -1, turn: -1, speed: 0, wake: [], idle: 0, box: null };
  const ripples = [], meteors = [], lanterns = [];
  let prev = 0, hzNow = 0, born = 0;
  /* 舟が動ける横の範囲（カードやメニューに隠れにくい側） */
  const range = W => W >= 900 ? (document.querySelector('.welcome-wrap') ? [W * .08, W * .5] : [W * .24, W * .9]) : [W * .2, W * .8];

  const step = (W, H, hz, sec) => {
    const dt = clamp(sec - prev, 0, .1); prev = sec; if (!born) born = sec;
    const [lo, hi] = range(W);
    const where = W + (document.querySelector('.welcome-wrap') ? 't' : 'a');
    if (ship.x < 0 || ship.where !== where) { ship.where = where; ship.W = W; ship.x = lo + (hi - lo) * .8; ship.to = lo; ship.face = ship.turn = -1; ship.idle = 0; ship.wake.length = 0; }
    const gap = ship.to - ship.x, far = Math.abs(gap);
    if (far < 3) { ship.idle += dt; if (ship.idle > 6) { ship.to = ship.x > (lo + hi) / 2 ? lo : hi; ship.idle = 0; } }
    const want = far < 3 ? 0 : Math.min(ship.called ? 75 : 9, far * .8 + 3);
    ship.speed += (want - ship.speed) * Math.min(1, dt * 1.6);
    if (far >= 3) { ship.face = gap > 0 ? 1 : -1; ship.x += ship.face * Math.min(far, ship.speed * dt); } else ship.called = false;
    ship.turn += clamp(ship.face - ship.turn, -dt * 2.6, dt * 2.6);

    const short = H < 700 && W < 900;
    const size = clamp(Math.min(W * .26, H * .15), short ? 58 : 76, 150);
    const k = size / SW * 1.12, wl = hz + size * .17 + Math.sin(sec * 1.1) * 1.2;
    ship.box = { cx: ship.x, wl, w: SW * k, h: SH * k, k, roll: Math.sin(sec * .83) * .018, lx: ship.x + (24 - SW / 2) * k * ship.turn };
    if (dt && ship.speed > 4 && R() < dt * ship.speed / 3) ship.wake.push({ x: ship.x - ship.face * ship.box.w * .34 + (R() - .5) * 8, y: wl + R() * 3, a: 0, l: 3 + R() * 9 });
    ship.wake = ship.wake.filter(w => (w.a += dt) < 3);
    [ripples, meteors, lanterns].forEach(list => { for (let i = list.length; i--;) if ((list[i].a += dt) > list[i].life) list.splice(i, 1); });
  };

  const glow = (x, px, py, r, rgb, a) => { const g = x.createRadialGradient(px, py, 0, px, py, r); g.addColorStop(0, `rgba(${rgb},${a})`); g.addColorStop(1, `rgba(${rgb},0)`); x.fillStyle = g; x.fillRect(px - r, py - r, r * 2, r * 2); };

  /* ときどき現れる鳥の群れ（約27秒ごと） */
  const birds = (x, W, hz, sec) => {
    const c = (sec - born + 22) % 27, p = c / 13; if (p > 1) return;
    x.strokeStyle = 'rgba(14,12,34,.75)'; x.lineWidth = 1.2; x.lineCap = 'round';
    for (let i = 0; i < 7; i++) {
      const side = i % 2 ? 1 : -1, n = Math.ceil(i / 2);
      const bx = -40 + p * (W + 140) - n * 13, by = hz * .8 - p * hz * .13 + side * n * 6 + Math.sin(sec * 1.3 + i) * 2;
      const f = Math.sin(sec * 6 + i * .9) * 2.6, s = 4.6 - n * .4;
      x.beginPath(); x.moveTo(bx - s, by - f); x.quadraticCurveTo(bx - s * .4, by - 2, bx, by); x.quadraticCurveTo(bx + s * .4, by - 2, bx + s, by - f); x.stroke();
    }
  };
  /* くじら（開いて約8秒後、そのあと約34秒ごと）。潮を吹いて、尾を見せて潜る */
  const whale = (x, W, hz, sec) => {
    const since = sec - born - 8; if (since < 0) return;
    const c = since % 34; if (c > 7) return;
    const wx = ship.x > W / 2 ? range(W)[0] : range(W)[1], wy = hz + 30, s = W < 600 ? 1.35 : 1.8;
    x.save(); x.translate(wx, wy); x.scale(s, s); x.fillStyle = '#0A0A20'; x.strokeStyle = 'rgba(255,218,226,.9)'; x.lineWidth = .8;
    if (c < 3.4) {
      const up = Math.sin(clamp(c / 3.4, 0, 1) * Math.PI);
      x.beginPath(); x.moveTo(-34, 0); x.quadraticCurveTo(-8, -17 * up, 30, 0); x.fill(); x.stroke();
      const sp = (c - .7) / 1.8;
      if (sp > 0 && sp < 1) for (let i = 0; i < 26; i++) {
        const a = (i % 13 - 6) / 6, q = clamp(sp * 1.4 - (i % 4) * .08, 0, 1);
        x.fillStyle = `rgba(232,224,255,${.75 * (1 - q)})`;
        x.beginPath(); x.arc(-14 + a * 17 * q, -12 * up - 34 * Math.sin(q * 2.2) * (1 - Math.abs(a) * .35), 1.1, 0, TAU); x.fill();
      }
    } else {
      const q = (c - 3.4) / 3.6, up = Math.sin(clamp(q, 0, 1) * Math.PI);
      x.beginPath(); x.rect(-60, -80, 120, 80); x.clip();
      x.translate(0, 34 - 36 * up); x.rotate((q - .5) * .45);
      x.beginPath(); x.moveTo(-4, 24); x.quadraticCurveTo(-2, 2, -5, -6); x.quadraticCurveTo(-13, -15, -27, -17); x.quadraticCurveTo(-12, -24, 0, -12); x.quadraticCurveTo(12, -24, 27, -17); x.quadraticCurveTo(13, -15, 5, -6); x.quadraticCurveTo(2, 2, 4, 24); x.fill(); x.stroke();
    }
    x.restore();
    x.fillStyle = 'rgba(240,215,235,.4)';
    for (let i = 0; i < 6; i++) { const l = 8 + i * 5; x.globalAlpha = .5 - i * .07; x.fillRect(wx - l + Math.sin(sec * 2 + i) * 3, wy + 1 + i * 2.4, l * 2, .7); }
    x.globalAlpha = 1;
  };

  const boat = (x, sec) => {
    const b = ship.box;
    ship.wake.forEach(w => { x.globalAlpha = .5 * (1 - w.a / 3); x.fillStyle = '#FFE4E6'; x.fillRect(w.x - w.l / 2 - w.a * 3, w.y + w.a * 2, w.l + w.a * 6, .8); });
    x.globalAlpha = 1;
    x.save(); x.translate(b.cx, b.wl); x.rotate(b.roll); x.scale(Math.abs(ship.turn) < .08 ? .08 : ship.turn, 1);
    x.drawImage(art, -b.w / 2, -WL * b.k, b.w, b.h); x.restore();
    for (let i = 0; i < 9; i++) { x.globalAlpha = .18 + .2 * Math.sin(sec * 2.4 + i * 2) ** 2; x.fillStyle = '#FFE8EA'; x.fillRect(b.cx - b.w * .36 + i * b.w * .082 + Math.sin(sec * 1.7 + i) * 3, b.wl - .5 + (i % 2), b.w * .06, .9); }
    x.globalAlpha = 1;
  };

  const events = x => {
    x.save(); x.globalCompositeOperation = 'lighter';
    meteors.forEach(m => {
      const q = m.a / m.life, hx = m.x + m.dx * q, hy = m.y + m.dy * q, tx = hx - m.dx * .34, ty = hy - m.dy * .34, al = Math.sin(q * Math.PI);
      const g = x.createLinearGradient(tx, ty, hx, hy); g.addColorStop(0, 'rgba(255,200,230,0)'); g.addColorStop(1, `rgba(255,246,250,${al})`);
      x.strokeStyle = g; x.lineWidth = 1.4; x.beginPath(); x.moveTo(tx, ty); x.lineTo(hx, hy); x.stroke(); glow(x, hx, hy, 9, '255,230,245', al * .8);
    });
    lanterns.forEach(l => {
      const q = l.a / l.life, px = l.x + Math.sin(l.a * 1.1 + l.ph) * 9 + l.vx * l.a, py = l.y - l.vy * l.a * (1 + l.a * .12), al = smooth(l.a * 3) * (1 - smooth((q - .7) / .3)), s = l.s * (1 - q * .55);
      glow(x, px, py, s * 4.5, '255,170,110', .42 * al);
      x.fillStyle = `rgba(255,218,160,${al})`; x.beginPath(); x.moveTo(px - s * .7, py - s); x.quadraticCurveTo(px, py - s * 1.5, px + s * .7, py - s); x.lineTo(px + s * .5, py + s * .8); x.lineTo(px - s * .5, py + s * .8); x.fill();
      if (py < hzNow) glow(x, px, hzNow + (hzNow - py) * .18 + 8, s * 2.6, '255,170,120', .2 * al);
    });
    x.restore();
  };

  /* 舟から灯りを空へ。完了の提出がうまくいった時にも使う */
  const release = (px, py, n) => { for (let i = 0; i < n; i++) lanterns.push({ a: -i * .14, life: 5 + R() * 2.5, x: px + (R() - .5) * 40, y: py - R() * 12, vx: (R() - .5) * 9, vy: 22 + R() * 20, s: 2.6 + R() * 2.4, ph: R() * TAU }); };
  const shooting = (px, py) => meteors.push({ a: 0, life: 1.1, x: px - 60, y: py - 34, dx: 120 + R() * 60, dy: 68 + R() * 30 });

  /* 画面の座標でふれた時 */
  const touch = (px, py) => {
    const b = ship.box; if (!b) return '';
    if (Math.abs(px - b.cx) < Math.max(b.w * .5, 30) && py > b.wl - b.h * .8 && py < b.wl + 16) { release(b.cx, b.wl - b.h * .45, 9); return 'ship'; }
    if (py > hzNow) {
      ripples.push({ a: 0, life: 3.2, x: px, y: py }); if (ripples.length > 6) ripples.shift();
      const [lo, hi] = range(ship.W); ship.to = clamp(px, lo, hi); ship.called = true; ship.idle = 0; return 'sea';
    }
    shooting(px, py); return 'sky';
  };

  /* d: 夜(0)〜明け方(1)。hz: 水平線の高さ(px)。sec: 共通の時計 */
  const rip = new Float32Array(18);
  const draw = (x, W, H, hz, d, sec) => {
    setup(); hzNow = hz; step(W, H, hz, sec); paintShip(sec);
    const b = ship.box; x.globalAlpha = 1;
    if (gl) {
      const scale = Math.min(devicePixelRatio || 1, quality), w = Math.round(W * scale), h = Math.round(H * scale);
      if (gc.width !== w || gc.height !== h) { gc.width = w; gc.height = h; }
      for (let i = 0; i < 6; i++) { const r = ripples[i]; rip.set(r ? [r.x, r.y, r.a] : [0, 0, -1], i * 3); }
      gl.uniform2f(U.res, W, H); gl.uniform1f(U.scale, w / W); gl.uniform1f(U.hz, hz); gl.uniform1f(U.d, d); gl.uniform1f(U.t, sec % 3600);
      gl.uniform1i(U.ship, 0); gl.uniform1i(U.skyTex, 1); gl.uniform4f(U.box, b.cx, b.wl, b.w, b.h); gl.uniform1f(U.anchor, WL / SH); gl.uniform1f(U.dir, ship.turn < 0 ? -1 : 1); gl.uniform2f(U.lamp, b.lx, b.wl); gl.uniform3fv(U.rip, rip);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, art);
      /* 空はゆっくりしか変わらないので、数回に一度だけ描き直す */
      const key = w + 'x' + h + ':' + Math.round(hz) + ':' + d.toFixed(2), sh = Math.ceil(hz * w / W);
      if (key !== skyKey || ++age >= 8) {
        gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, skyTex);
        if (key.split(':')[0] !== skyKey.split(':')[0] || key.split(':')[1] !== skyKey.split(':')[1]) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, sh, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
        gl.bindTexture(gl.TEXTURE_2D, null);
        gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, skyTex, 0);
        gl.viewport(0, 0, w, sh); gl.uniform1f(U.pass, 1); gl.drawArrays(gl.TRIANGLES, 0, 3);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.bindTexture(gl.TEXTURE_2D, skyTex);
        skyKey = key; age = 0;
      }
      gl.viewport(0, 0, w, h); gl.uniform1f(U.pass, 0); gl.drawArrays(gl.TRIANGLES, 0, 3);
      x.drawImage(gc, 0, 0, W, H);
      /* 重い端末（描く間隔が開く）では空と海の細かさを下げる。舟や文字はそのまま */
      const at = performance.now(), gap = at - seen; seen = at;
      if (gap < 1000) { total += gap; if (++frames === 30) { if (total / frames > 50 && quality > .6) quality = Math.max(.6, quality * .75); total = frames = 0; } }
    } else {
      const g = x.createLinearGradient(0, 0, 0, H), m = clamp(hz / H, .1, .9);
      g.addColorStop(0, '#04050F'); g.addColorStop(m * .6, '#1c1a45'); g.addColorStop(m, d > .5 ? '#b26c84' : '#5a3f68'); g.addColorStop(Math.min(1, m + .08), '#1b1638'); g.addColorStop(1, '#04050F');
      x.fillStyle = g; x.fillRect(0, 0, W, H);
    }
    birds(x, W, hz, sec); whale(x, W, hz, sec); boat(x, sec); events(x);
  };

  /* いまの画面で、水平線と明るさをどこに置くか。タイトルは明るく、ログイン後は控えめ */
  const target = H => {
    if (document.querySelector('.welcome-wrap')) {
      const gap = document.querySelector('.sea-gap'), r = gap && gap.getBoundingClientRect();
      return { d: 1, hz: r && r.height ? Math.round(r.top + r.height * .66 + window.scrollY) : Math.round(H * .66) };
    }
    return { d: .66, hz: Math.round(H * .66) };
  };
  Q.sea = { draw, target, touch, now: () => Date.now() / 1000, celebrate: () => { if (ship.box) { release(ship.box.cx, ship.box.wl - ship.box.h * .45, 14); shooting(ship.W * .3, hzNow * .3); } } };

  if (/^\/coach/.test(location.pathname)) return;
  const mount = () => {
    const cv = document.createElement('canvas'); cv.className = 'sea-bg'; cv.setAttribute('aria-hidden', 'true'); document.body.prepend(cv); document.body.classList.add('has-sea');
    const x = cv.getContext('2d'); if (!x) { document.body.classList.remove('has-sea'); return cv.remove(); }
    let W = 0, H = 0, hz = 0, d = -1, last = 0;
    const paint = now => {
      const w = cv.clientWidth, h = cv.clientHeight; if (!w || !h) return;
      if (w !== W || h !== H) { const r = Math.min(devicePixelRatio || 1, 2); W = w; H = h; cv.width = Math.round(w * r); cv.height = Math.round(h * r); x.setTransform(r, 0, 0, r, 0, 0); hz = 0; }
      const t = target(H), k = Q.reduced || d < 0 || !hz ? 1 : Math.min(1, (now - last) / 400);
      d = d < 0 ? t.d : d + (t.d - d) * k; hz = hz ? hz + (t.hz - hz) * k : t.hz; last = now;
      draw(x, W, H, hz, d, Q.reduced ? 12 : Q.sea.now());
    };
    if (Q.reduced) { paint(0); new MutationObserver(() => paint(0)).observe(document.getElementById('root') || document.body, { childList: true }); addEventListener('resize', () => paint(0)); return; }
    /* 1秒に約30回。地図の画面と開幕の間（全面が隠れる）は休む */
    const tick = now => { requestAnimationFrame(tick); if (now - last < 32 || document.querySelector('.app.hmx, .op:not(.end):not(.skip)')) return; paint(now); };
    requestAnimationFrame(tick);

    /* ふれた場所がボタンや文字の枠でなければ、景色が応える（スクロールは数えない） */
    const BUSY = 'a,button,input,textarea,select,label,summary,.card,.msg,.sheet-wrap,.dock,.top,.side,.composer,.lrow,.cl-row,.chat-head,.hmx,.op,[data-act],[role=button]';
    let from = null;
    addEventListener('pointerdown', e => { from = e.isPrimary && e.target.closest && !e.target.closest(BUSY) ? [e.clientX, e.clientY] : null; }, true);
    addEventListener('pointerup', e => {
      if (!from || Math.hypot(e.clientX - from[0], e.clientY - from[1]) > 10) return; from = null;
      if (touch(e.clientX, e.clientY)) document.body.classList.add('sea-touched');
    }, true);
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount); else mount();
})();
