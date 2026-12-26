// Draws an animated explanation: a scene is data (elements, and actions with their times), and render(t) shows the moment t of its voice.
// Made and checked in the project's files (video-sample/v30); the scenes themselves come from the server with the lock of the lessons.
const COL={y:'var(--pri)',r:'var(--red)',g:'var(--ok)',b:'var(--mut)'};
const mix=(a,b,p)=>a+(b-a)*p, cl=x=>Math.min(1,Math.max(0,x)), io=x=>x<.5?4*x*x*x:1-Math.pow(-2*x+2,3)/2, ou=x=>1-Math.pow(1-x,3);
const INI={o:0,dx:0,dy:0,ry:0,hot:0};
export class Scene{
  constructor(root,s,time){this.s=s;this.t=time;root.innerHTML='';this.root=root;this.n={};this.k={};
    const add=(c,p=root)=>{const e=document.createElement('div');e.className=c;p.append(e);return e};
    const ttl=add('vt');ttl.textContent=s.ttl;ttl.dir=/[\u0600-\u06ff]/.test(s.ttl)?'rtl':'ltr';
    const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('width',1280);svg.setAttribute('height',566);svg.setAttribute('class','sv');
    root.append(svg);this.svg=svg;
    for(const e of s.els){this.k[e.id]=[];if(e.line){this.n[e.id]=this.mkLine(e);continue}
      const d=add('el '+(e.cls||''));d.style.cssText=`left:${e.x}px;top:${e.y}px;width:${e.w}px;height:${e.h}px;${e.sty}`;d.innerHTML=e.html;this.n[e.id]=d;d.e=e}
    this.top=document.createElementNS('http://www.w3.org/2000/svg','svg');this.top.setAttribute('width',1280);this.top.setAttribute('height',566);this.top.setAttribute('class','sv');root.append(this.top);
    this.rings=[];this.paper=null;
    s.lines.forEach((l,i)=>{const [a]=time[i],cue=time[i][2];l.d.forEach((g,j)=>(Array.isArray(g)?g:[g]).forEach(x=>x&&this.act(x,cue[j]??a,i)))});
    for(const k in this.k)this.k[k].sort((p,q)=>p.t-q.t);
    this.capB=add('cap');this.cap=document.createElement('span');this.capB.append(this.cap);this.ci=-1;this.caps=time.flatMap(x=>x[3])}
  pick(q){if(!q)return[];return q.split(/[ ,]+/).flatMap(z=>{const re=new RegExp('^'+z.replace(/\./g,'\\.').replace(/\*/g,'[^.]+')+'(\\.|$)'),r=this.s.els.filter(e=>re.test(e.id)).map(e=>e.id);if(!r.length)throw Error(this.s.id+': no element '+z);return r})}
  key(id,prop,t,v,d,x){this.k[id].push({p:prop,t,v,d,...x})}
  act(x,t,i){const ids=this.pick(x.ids),row=id=>{const m=id.match(/\.(h|name|bg|\d+)/);return m?(/\d/.test(m[1])?+m[1]+1:0):0};
    const st=x.st??0;
    if(x.k==='in')ids.forEach((id,j)=>{const w=ids.length>8?row(id)*st*1.4:j*st;this.key(id,'ry',t+w-.001,20,0);this.key(id,'ry',t+w,0,.5);this.key(id,'o',t+w,1,.45)});
    if(x.k==='out')ids.forEach(id=>this.key(id,'o',t,0,.35));
    if(x.k==='dim')ids.forEach(id=>this.key(id,'o',t,.22,.4));
    if(x.k==='mv')ids.forEach(id=>{this.key(id,'dx',t,x.dx,.9);this.key(id,'dy',t,x.dy,.9)});
    if(x.k==='hot'){if(!x.add)for(const id in this.k)if(this.k[id].some(k=>k.p==='hot'&&k.v>0))this.key(id,'hot',t,0,.3);ids.forEach(id=>this.key(id,'hot',t+.02,1,.35,{c:x.c}))}
    if(x.k==='fly'){const src=this.pick(x.from),E=Object.fromEntries(this.s.els.map(e=>[e.id,e]));ids.forEach((id,j)=>{const a=E[src[j%src.length]],b=E[id],w=j*x.st;this.key(id,'dx',t+w-.002,a.x-b.x,0);this.key(id,'dy',t+w-.002,a.y-b.y,0);this.key(id,'o',t+w,1,.2);this.key(id,'dx',t+w+.05,0,.95);this.key(id,'dy',t+w+.05,0,.95)})}
    if(x.k==='ring'){const E=this.s.els.filter(e=>ids.includes(e.id)),x0=Math.min(...E.map(e=>e.x))-24,y0=Math.min(...E.map(e=>e.y))-12,x1=Math.max(...E.map(e=>e.x+e.w))+16,y1=Math.max(...E.map(e=>e.y+e.h))+12,w=x1-x0,h=y1-y0,g=document.createElementNS('http://www.w3.org/2000/svg','path');
      g.setAttribute('d',`M${x0+w*.06} ${y0+h*.52}C${x0} ${y0-2} ${x0+w*.3} ${y0} ${x0+w*.5} ${y0+1}C${x0+w*.8} ${y0+2} ${x1+2} ${y0+4} ${x1} ${y0+h*.5}C${x1} ${y1} ${x0+w*.7} ${y1} ${x0+w*.45} ${y1}C${x0+w*.1} ${y1} ${x0-3} ${y1-4} ${x0+3} ${y0+h*.42}C${x0+6} ${y0+h*.2} ${x0+w*.06} ${y0+h*.1} ${x0+w*.17} ${y0+h*.06}`);
      g.setAttribute('pathLength',1);g.setAttribute('fill','none');g.style.stroke='var(--red)';g.setAttribute('stroke-width',5);g.setAttribute('stroke-linecap','round');g.setAttribute('stroke-dasharray',1);this.top.append(g);this.rings.push({g,t,e:(this.t[i+1]||[1e9])[0]})}
    if(x.k==='paper'){const e=document.createElement('div');e.className='pap';e.dir='ltr';const ws=x.t.split(' ').map(w=>{const s=document.createElement('span');s.textContent=w+' ';e.append(s);return s});this.root.append(e);this.paper={e,ws,a:this.t[i][0],t,b:this.t[i][1]};if(x.t.length>76)e.style.fontSize='50px'}}
  mkLine(e){const [a,b,c,d]=e.p,g=document.createElementNS('http://www.w3.org/2000/svg','g'),col=e.o.c||'var(--mut)',L=Math.hypot(c-a,d-b),ux=(c-a)/L,uy=(d-b)/L,back=e.o.arrow?14:0,off=e.o.dbl?[-5,5]:[0];
    const ps=off.map(o=>{const l=document.createElementNS('http://www.w3.org/2000/svg','path');l.setAttribute('d',`M${a-uy*o} ${b+ux*o}L${c-ux*back-uy*o} ${d-uy*back+ux*o}`);l.setAttribute('pathLength',1);l.style.stroke=col;l.setAttribute('stroke-width',e.o.w||4);l.setAttribute('fill','none');l.setAttribute('stroke-dasharray',1);g.append(l);return l});
    let h=null;if(e.o.arrow){h=document.createElementNS('http://www.w3.org/2000/svg','path');h.setAttribute('d',`M${c} ${d}L${c-ux*20-uy*10} ${d-uy*20+ux*10}L${c-ux*20+uy*10} ${d-uy*20-ux*10}Z`);h.style.fill=col;g.append(h)}
    this.svg.append(g);return{g,ps,h,line:1}}
  val(id,p,t){let v=INI[p];for(const k of this.k[id]){if(k.p!==p)continue;if(k.t>t)break;v=k.d?mix(v,k.v,(p==='o'||p==='ry'?ou:io)(cl((t-k.t)/k.d))):k.v}return v}
  render(t){const pp=this.paper?ou(cl((t-this.paper.a)/.6)):0;
    for(const id in this.n){const n=this.n[id];let o=this.val(id,'o',t);
      if(n.line){n.g.style.opacity=(o>.001?1:0)*(1-.85*pp)*(o<.3&&this.k[id].some(k=>k.v===.22&&k.t<t)?.3:1);n.ps.forEach(l=>l.style.strokeDashoffset=1-(this.k[id].some(k=>k.v===.22&&k.t<t)?1:o));if(n.h)n.h.style.opacity=o>.8?1:0;continue}
      n.style.opacity=o*(1-.85*pp);if(o<=.001)continue;
      n.style.transform=`translate(${this.val(id,'dx',t)}px,${this.val(id,'dy',t)+this.val(id,'ry',t)}px)`;
      const h=this.val(id,'hot',t);if(h>.01||n.h){let c='y';for(const k of this.k[id])if(k.p==='hot'&&k.v&&k.t<=t)c=k.c;const C=COL[c];n.h=h>.01;n.style.setProperty('--hc',C);n.style.setProperty('--h',h*100+'%');n.classList.toggle('hot',h>.01)}}
    this.rings.forEach(r=>{const p=io(cl((t-r.t)/.9));r.g.style.strokeDashoffset=1-p;r.g.style.opacity=(t<r.t?0:1)*(1-cl((t-r.e)/.3))*(1-pp)});
    if(this.paper){const {e,ws,t:a,b}=this.paper;e.style.opacity=pp;e.style.transform=`translateY(${(1-pp)*70}px)`;const s=(b-a-.2)/ws.length;ws.forEach((w,i)=>w.style.opacity=cl((t-a-i*s)/.25))}
    let i=0;this.caps.forEach((x,k)=>{if(t>=x[0]-.08)i=k});
    if(i!==this.ci){this.ci=i;for(const c of [this.cap,this.below]){if(!c)continue;c.replaceChildren();c.dir=/[\u0600-\u06ff]/.test(this.caps[i][1])?'rtl':'ltr';this.caps[i][1].split(/((?:[(%'][^\u0600-\u06ff]*)?[A-Za-z0-9][^\u0600-\u06ff\n]*[A-Za-z0-9)'+%;*])/).forEach((x,k)=>{if(k%2){const b=document.createElement('bdi');b.dir='ltr';if(/[A-Za-z]/.test(x)&&c.dir==='rtl')b.className='e';b.textContent=x;c.append(b)}else c.append(x)})}}
    this.cap.style.opacity=i?cl((t-this.caps[i][0]+.08)/.18):1}
  end(){return this.t[this.t.length-1][1]+1.2}
}
