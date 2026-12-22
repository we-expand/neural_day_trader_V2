import fs from "fs";
const SW=3, COST=0.001; // custo ida+volta 0,1%
function run(raw, dir){ // dir=1: perna de baixa, busca martelo de alta; dir=-1 espelho
  const c = raw.map(([t,o,h,l,cl])=> dir===1?{t,o,h,l,c:cl}:{t,o:-o,h:-l,l:-h,c:-cl});
  const isH=i=>{for(let k=1;k<=SW;k++)if(c[i-k].h>=c[i].h||c[i+k].h>c[i].h)return false;return true};
  const isL=i=>{for(let k=1;k<=SW;k++)if(c[i-k].l<=c[i].l||c[i+k].l<c[i].l)return false;return true};
  const piv=[]; for(let i=SW;i<c.length-SW;i++){ if(isH(i))piv.push({i,t:"H",p:c[i].h}); else if(isL(i))piv.push({i,t:"L",p:c[i].l}); }
  const hammer=b=>{const r=b.h-b.l,body=Math.abs(b.c-b.o),lw=Math.min(b.o,b.c)-b.l,uw=b.h-Math.max(b.o,b.c);return r>0&&lw>=2*Math.max(body,r*0.05)&&uw<=0.3*r&&b.c>b.l+0.6*r};
  const trade=(j)=>{const e=c[j].c, s=c[j].l, R=e-s; if(R<=0) return null; const tp=e+2*R;
    for(let k=j+1;k<Math.min(c.length,j+49);k++){ if(c[k].l<=s) return -1-COST*Math.abs(e)/R; if(c[k].h>=tp) return 2-COST*Math.abs(e)/R; }
    return (c[Math.min(c.length-1,j+48)].c-e)/R-COST*Math.abs(e)/R; };
  const res=[], used=new Set();
  for(let a=0;a<piv.length-2;a++){
    const A=piv[a],B=piv[a+1],C=piv[a+2]; if(A.t!=="H"||B.t!=="L"||C.t!=="H"||C.p>=A.p) continue;
    const step=A.p-B.p, l100=C.p-step, l618=C.p-0.618*step, tol=0.1*step;
    let hit100=-1;
    for(let k=C.i+SW;k<Math.min(c.length,C.i+SW+96);k++){
      if(c[k].h>A.p) break;
      if(hit100<0){ if(c[k].l<=l100) hit100=k; continue; }
      if(c[k].c>C.p) break;
      if(Math.abs(c[k].l-l618)<=tol || (c[k].l<=l618+tol && c[k].h>=l618-tol)){
        if(hammer(c[k]) && !used.has(k)){ used.add(k); const r=trade(k); if(r!==null){
          let virou=null; const X=0.382*step, e0=c[k].c; for(let m=k+1;m<Math.min(c.length,k+73);m++){ const up=c[m].h>=e0+X, dn=c[m].l<=e0-X; if(up&&dn)break; if(up){virou=true;break} if(dn){virou=false;break} }
          res.push({r,virou}); } }
      }
    }
  }
  const base=[]; for(let j=50;j<c.length-1;j++) if(hammer(c[j])){const r=trade(j); if(r!==null) base.push(r);}
  return {res,base};
}
const stat=(a)=>{const n=a.length, w=a.filter(x=>x>0).length, m=a.reduce((x,y)=>x+y,0)/n; const sd=Math.sqrt(a.reduce((x,y)=>x+(y-m)**2,0)/(n-1)); return `n=${n} acerto=${(100*w/n).toFixed(0)}% E[R]=${m.toFixed(3)} ±${(1.96*sd/Math.sqrt(n)).toFixed(3)}`};
for(const s of ["BTCUSDT","ETHUSDT"]){ const raw=JSON.parse(fs.readFileSync(`${process.argv[2]}/${s}.json`));
  for(const [dir,nome] of [[1,"queda->martelo de alta"],[-1,"alta->estrela de baixa"]]){
    const {res,base}=run(raw,dir); const v=res.filter(x=>x.virou!==null);
    console.log(s,nome,"| SETUP",stat(res.map(x=>x.r)),`| virou p/ 38,2% antes de furar: ${v.filter(x=>x.virou).length}/${v.length}`,"| QUALQUER martelo",stat(base)); } }
