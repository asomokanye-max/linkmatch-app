/* LINK-Match shared core: normalisation, comparison, blocking and privacy-preserving encoding.
   Used by both encoder.html and matcher.html so both apply exactly the same rules. */
/* ================= text helpers ================= */
function strip(s){return (s||'').normalize('NFD').replace(/[̀-ͯ]/g,'').toUpperCase().replace(/[^A-Z]/g,'');}
/* Yoruba-aware name root: Oluwa-/Olu- prefixes removed, SH->S, double letters collapsed */
function root(s){
  s=strip(s);
  if(s.startsWith('OLUWA')&&s.length>7)s=s.slice(5);
  else if(s.startsWith('OLU')&&s.length>5)s=s.slice(3);
  return s.replace(/SH/g,'S').replace(/(.)\1+/g,'$1');
}
function jaroWinkler(a,b){
  if(a===b)return 1;const la=a.length,lb=b.length;if(!la||!lb)return 0;
  const md=Math.max(0,Math.floor(Math.max(la,lb)/2)-1);const ma=new Array(la).fill(false),mb=new Array(lb).fill(false);let m=0;
  for(let i=0;i<la;i++){const s=Math.max(0,i-md),e=Math.min(i+md+1,lb);for(let j=s;j<e;j++){if(mb[j]||a[i]!==b[j])continue;ma[i]=mb[j]=true;m++;break;}}
  if(!m)return 0;let t=0,k=0;for(let i=0;i<la;i++){if(!ma[i])continue;while(!mb[k])k++;if(a[i]!==b[k])t++;k++;}
  const j=(m/la+m/lb+(m-t/2)/m)/3;let p=0;while(p<4&&p<la&&p<lb&&a[p]===b[p])p++;return j+p*0.1*(1-j);
}
/* 2 = same name, 1 = similar / short form, 0 = different, -1 = missing */
function nameSim(a,b){
  if(!a||!b)return -1;
  if(a.s===b.s||a.r===b.r)return 2;
  const sh=a.r.length<=b.r.length?a.r:b.r,lg=sh===a.r?b.r:a.r;
  if((sh.length>=4&&lg.includes(sh))||(sh.length===3&&lg.startsWith(sh)))return 1;
  return jaroWinkler(a.r,b.r)>=0.88?1:0;
}
function nm(s){const x=strip(s);return x?{s:x,r:root(s)}:null;}
const onlyDigits=s=>(s||'').replace(/\D/g,'');
function oneEdit(a,b){
  if(a===b)return true;
  if(a.length===b.length){let d=[];for(let i=0;i<a.length;i++)if(a[i]!==b[i])d.push(i);
    if(d.length===1)return true;
    return d.length===2&&d[1]===d[0]+1&&a[d[0]]===b[d[1]]&&a[d[1]]===b[d[0]];}
  if(Math.abs(a.length-b.length)!==1)return false;
  const [s,l]=a.length<b.length?[a,b]:[b,a];let i=0;while(i<s.length&&s[i]===l[i])i++;return s.slice(i)===l.slice(i+1);
}
function parseDob(v,est){
  v=(v||'').trim();if(!v)return null;let m=v.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/),y,mo,d;
  if(m){y=+m[1];mo=+m[2];d=+m[3];}else if((m=v.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4})$/))){d=+m[1];mo=+m[2];y=+m[3];}else return null;
  return{y,m:mo,d,est:/^y/i.test(est||'')};
}
function normTown(t){t=strip(t);if(t==='ILEIFE'||t==='IFE')return 'IFE';return t;}
function normStreet(s){return strip((s||'').toUpperCase().replace(/\bRD\b/g,'ROAD').replace(/\bST\b/g,'STREET'));}
function parseAddr(a){
  const p=(a||'').split(',').map(x=>x.trim()).filter(Boolean);if(!p.length)return{town:'',street:''};
  const town=normTown(p[p.length-1]);let street='';
  for(let i=p.length-2;i>=0;i--){if(!/^NO\b/i.test(p[i])){street=normStreet(p[i]);break;}}
  return{town,street};
}

/* ================= CSV ================= */
function parseCSV(text){
  text=text.replace(/^﻿/,'');const rows=[];let row=[],f='',q=false;
  for(let i=0;i<text.length;i++){const c=text[i];
    if(q){if(c==='"'){if(text[i+1]==='"'){f+='"';i++;}else q=false;}else f+=c;}
    else if(c==='"')q=true;else if(c===','){row.push(f);f='';}
    else if(c==='\n'||c==='\r'){if(c==='\r'&&text[i+1]==='\n')i++;row.push(f);f='';if(row.length>1||row[0]!=='')rows.push(row);row=[];}
    else f+=c;}
  if(f!==''||row.length){row.push(f);rows.push(row);}
  const h=rows.shift().map(x=>x.trim());return rows.map(r=>{const o={};h.forEach((k,i)=>o[k]=(r[i]||'').trim());return o;});
}
function toCSV(cols,rows){
  const q=v=>{v=v==null?'':String(v);return /[",\n]/.test(v)?'"'+v.replace(/"/g,'""')+'"':v;};
  return '﻿'+cols.join(',')+'\n'+rows.map(r=>cols.map(c=>q(r[c])).join(',')).join('\n')+'\n';
}

/* ================= record preparation ================= */
function prep(r,i){
  const a=parseAddr(r.address);
  return{i,id:r.record_id,raw:r,F:nm(r.first_name),M:nm(r.middle_name),S:nm(r.surname),
    sex:(r.sex||'').toUpperCase().slice(0,1),dob:parseDob(r.dob,r.dob_estimated),
    phone:onlyDigits(r.phone),nin:onlyDigits(r.nin),town:a.town,street:a.street};
}

/* ================= comparison ================= */
const FIELDS=[
  {k:'nin',label:'NIN',levels:['Same','1 digit different','Different']},
  {k:'phone',label:'Phone',levels:['Same','1 digit different','Different']},
  {k:'sur',label:'Surname',levels:['Same','Similar','Different']},
  {k:'first',label:'First name',levels:['Same','Similar / short form','Different']},
  {k:'middle',label:'Middle name',levels:['Same','Similar / short form','Different']},
  {k:'sex',label:'Sex',levels:['Same','Different']},
  {k:'dob',label:'Date of birth',levels:['Same','Day–month swap or 1 year off','Within 2 years (estimated)','Different']},
  {k:'addr',label:'Address',levels:['Same street and town','Same town','Different']}
];
const lvl=s=>s<0?-1:2-s;
function compare(a,b){
  const g=new Array(FIELDS.length);
  g[0]=!a.nin||!b.nin?-1:a.nin===b.nin?0:oneEdit(a.nin,b.nin)?1:2;
  g[1]=!a.phone||!b.phone?-1:a.phone===b.phone?0:oneEdit(a.phone,b.phone)?1:2;
  const swap=Math.min(nameSim(a.S,b.F),nameSim(a.F,b.S));           /* surname entered as first name */
  g[2]=lvl(Math.max(nameSim(a.S,b.S),swap));
  g[3]=lvl(Math.max(nameSim(a.F,b.F),nameSim(a.F,b.M),nameSim(a.M,b.F),swap));
  g[4]=!a.M||!b.M?-1:lvl(Math.max(nameSim(a.M,b.M),nameSim(a.M,b.F),nameSim(a.F,b.M)));
  g[5]=!a.sex||!b.sex?-1:a.sex===b.sex?0:1;
  const x=a.dob,y=b.dob;
  if(!x||!y)g[6]=-1;
  else if(x.est||y.est)g[6]=Math.abs(x.y-y.y)<=2?2:3;
  else if(x.y===y.y&&x.m===y.m&&x.d===y.d)g[6]=0;
  else if((x.y===y.y&&x.m===y.d&&x.d===y.m)||(x.m===y.m&&x.d===y.d&&Math.abs(x.y-y.y)===1))g[6]=1;
  else g[6]=3;
  g[7]=!a.town||!b.town?-1:a.town!==b.town?2:(a.street&&b.street&&a.street===b.street)?0:1;
  return g;
}

/* ================= blocking: only compare records that share at least one key ================= */
function blockKeys(r){
  const k=[],sx=r.sex||'';
  if(r.nin)k.push('N'+r.nin);
  if(r.phone)k.push('P'+r.phone);
  if(r.dob&&!r.dob.est)k.push('D'+r.dob.y+'-'+r.dob.m+'-'+r.dob.d+sx);
  for(const g of [r.F,r.M]){if(!g)continue;const p=g.r.slice(0,4);
    if(r.dob)k.push('G'+p+r.dob.y);
    if(r.S){k.push('H'+p+r.S.r.slice(0,2));k.push('S'+r.S.r.slice(0,4)+g.r[0]+sx);}}
  return k;
}
function candidatePairs(recs){
  const B=new Map();recs.forEach(r=>{for(const k of (r.blocks||blockKeys(r))){if(!B.has(k))B.set(k,[]);B.get(k).push(r.i);}});
  const n=recs.length,S=new Set();
  for(const ids of B.values()){if(ids.length<2||ids.length>300)continue;
    for(let a=0;a<ids.length;a++)for(let b=a+1;b<ids.length;b++){const i=Math.min(ids[a],ids[b]),j=Math.max(ids[a],ids[b]);S.add(i*n+j);}}
  return [...S].map(v=>[Math.floor(v/n),v%n]);
}


/* ================= privacy-preserving encoding =================
   Each facility encodes its own file with a passphrase shared only among facilities
   (not with whoever runs the matching). Names become Bloom filters of letter pairs;
   exact values (NIN, phone, sex, town, street, date parts) become keyed hashes (HMAC-SHA-256).
   The matcher compares these codes and never sees a name or number. */
const ENC_VERSION='LM-BF1';
const BF_BITS=512,BF_K=12;
const SHA_K=new Uint32Array([0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2]);
function sha256(msg){
  const l=msg.length,n=((l+9+63)>>6)<<6,b=new Uint8Array(n);b.set(msg);b[l]=0x80;
  const bits=l*8;b[n-4]=bits>>>24;b[n-3]=bits>>>16;b[n-2]=bits>>>8;b[n-1]=bits;b[n-5]=Math.floor(bits/4294967296);
  const H=new Uint32Array([0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19]),W=new Uint32Array(64);
  for(let o=0;o<n;o+=64){
    for(let t=0;t<16;t++)W[t]=(b[o+4*t]<<24)|(b[o+4*t+1]<<16)|(b[o+4*t+2]<<8)|b[o+4*t+3];
    for(let t=16;t<64;t++){const x=W[t-15],y=W[t-2];
      const s0=((x>>>7)|(x<<25))^((x>>>18)|(x<<14))^(x>>>3),s1=((y>>>17)|(y<<15))^((y>>>19)|(y<<13))^(y>>>10);W[t]=(W[t-16]+s0+W[t-7]+s1)|0;}
    let [a,c,d,e,f,g,h,k]=H;
    for(let t=0;t<64;t++){
      const S1=((f>>>6)|(f<<26))^((f>>>11)|(f<<21))^((f>>>25)|(f<<7)),ch=(f&g)^(~f&h),t1=(k+S1+ch+SHA_K[t]+W[t])|0;
      const S0=((a>>>2)|(a<<30))^((a>>>13)|(a<<19))^((a>>>22)|(a<<10)),mj=(a&c)^(a&d)^(c&d),t2=(S0+mj)|0;
      k=h;h=g;g=f;f=(e+t1)|0;e=d;d=c;c=a;a=(t1+t2)|0;}
    H[0]+=a;H[1]+=c;H[2]+=d;H[3]+=e;H[4]+=f;H[5]+=g;H[6]+=h;H[7]+=k;}
  const out=new Uint8Array(32);for(let i=0;i<8;i++){out[4*i]=H[i]>>>24;out[4*i+1]=H[i]>>>16;out[4*i+2]=H[i]>>>8;out[4*i+3]=H[i];}return out;
}
const utf8=s=>new TextEncoder().encode(s);
function makeHmac(pass){
  let key=sha256(utf8('LINK-Match|'+pass));const ik=new Uint8Array(64),ok=new Uint8Array(64);
  ik.set(key);ok.set(key);for(let i=0;i<64;i++){ik[i]^=0x36;ok[i]^=0x5c;}
  const cache=new Map();
  return s=>{let v=cache.get(s);if(v)return v;const m=utf8(s),a=new Uint8Array(64+m.length);a.set(ik);a.set(m,64);
    const inner=sha256(a),b2=new Uint8Array(96);b2.set(ok);b2.set(inner,64);v=sha256(b2);cache.set(s,v);return v;};
}
/* short fingerprint of the passphrase: lets facilities confirm they used the same one without revealing it */
const keyCheck=H=>hex(H('LINK-Match key check'),3).toUpperCase();
const hex=(u,n=8)=>[...u.slice(0,n)].map(x=>x.toString(16).padStart(2,'0')).join('');
function b64(u){let s='';for(const x of u)s+=String.fromCharCode(x);return btoa(s);}
function unb64(s){const t=atob(s),u=new Uint8Array(t.length);for(let i=0;i<t.length;i++)u[i]=t.charCodeAt(i);return new Uint32Array(u.buffer);}
function bloom(H,space,tokens){
  const bits=new Uint8Array(BF_BITS/8);
  for(const t of tokens){const d=H(space+':'+t);const v=new DataView(d.buffer);const h1=v.getUint32(0),h2=v.getUint32(4)|1;
    for(let i=0;i<BF_K;i++){const p=(h1+i*h2)%BF_BITS;bits[p>>3]|=1<<(p&7);}}
  return bits;
}
const bigrams=s=>{const p='_'+s+'_',o=[];for(let i=0;i<p.length-1;i++)o.push(p.slice(i,i+2));return o;};
/* encode one plain record (already parsed by prep) */
function encodeRecord(r,H){
  const h=s=>hex(H(s)),o={record_id:r.id,facility:r.raw.facility||'',enc:ENC_VERSION,key_check:keyCheck(H)};
  const nb=x=>x?b64(bloom(H,'name',bigrams(x.r))):'';
  o.sur_bf=nb(r.S);o.first_bf=nb(r.F);o.middle_bf=nb(r.M);
  o.sex_h=r.sex?h('sex:'+r.sex):'';
  if(r.dob){const{y,m,d}=r.dob;
    o.dob_est=r.dob.est?'Y':'N';o.dob_e=h(`dob:${y}-${m}-${d}`);o.dob_s=h(`dob:${y}-${d}-${m}`);o.dob_md=h(`md:${m}-${d}`);
    o.dob_yw=[-2,-1,0,1,2].map(k=>h('y:'+(y+k))).join(' ');}
  else{o.dob_est='';o.dob_e=o.dob_s=o.dob_md=o.dob_yw='';}
  o.phone_h=r.phone?h('ph:'+r.phone):'';o.phone_bf=r.phone?b64(bloom(H,'ph',bigrams(r.phone))):'';
  o.nin_h=r.nin?h('nin:'+r.nin):'';o.nin_bf=r.nin?b64(bloom(H,'nin',bigrams(r.nin))):'';
  o.town_h=r.town?h('town:'+r.town):'';o.street_h=r.street?h('st:'+r.street):'';
  o.blocks=[...new Set(blockKeys(r))].map(k=>hex(H('blk:'+k),6)).join(' ');
  return o;
}
const ENC_COLS=['record_id','facility','enc','key_check','sur_bf','first_bf','middle_bf','sex_h','dob_est','dob_e','dob_s','dob_md','dob_yw','phone_h','phone_bf','nin_h','nin_bf','town_h','street_h','blocks'];
/* encoded record -> comparable object */
function prepEnc(r,i){
  const bf=s=>{if(!s)return null;const w=unb64(s);let c=0;for(const x of w)c+=popc(x);return{w,c};};
  const yw=r.dob_yw?r.dob_yw.split(' '):null;
  return{i,id:r.record_id,raw:r,enc:true,S:bf(r.sur_bf),F:bf(r.first_bf),M:bf(r.middle_bf),sex:r.sex_h,
    dob:r.dob_e?{e:r.dob_e,s:r.dob_s,md:r.dob_md,y:yw[2],yw,est:r.dob_est==='Y'}:null,
    phone:r.phone_h,phoneBf:bf(r.phone_bf),nin:r.nin_h,ninBf:bf(r.nin_bf),town:r.town_h,street:r.street_h,
    blocks:r.blocks?r.blocks.split(' '):[]};
}
function popc(x){x=x-((x>>>1)&0x55555555);x=(x&0x33333333)+((x>>>2)&0x33333333);return(((x+(x>>>4))&0x0F0F0F0F)*0x01010101)>>>24;}
function andCount(a,b){let c=0;for(let i=0;i<a.w.length;i++)c+=popc(a.w[i]&b.w[i]);return c;}
const dice=(a,b)=>2*andCount(a,b)/(a.c+b.c);
/* same scale as nameSim: 2 same, 1 similar/short form, 0 different, -1 missing */
function encSim(a,b){
  if(!a||!b)return -1;const c=andCount(a,b),d=2*c/(a.c+b.c);
  if(d>=0.97)return 2;
  if(d>=0.75)return 1;
  if(Math.min(a.c,b.c)>=45&&c/Math.min(a.c,b.c)>=0.8)return 1;   /* short form inside the long name */
  return 0;
}
function compareEnc(a,b){
  const g=new Array(FIELDS.length);
  g[0]=!a.nin||!b.nin?-1:a.nin===b.nin?0:dice(a.ninBf,b.ninBf)>=0.8?1:2;
  g[1]=!a.phone||!b.phone?-1:a.phone===b.phone?0:dice(a.phoneBf,b.phoneBf)>=0.8?1:2;
  const swap=Math.min(encSim(a.S,b.F),encSim(a.F,b.S));
  g[2]=lvl(Math.max(encSim(a.S,b.S),swap));
  g[3]=lvl(Math.max(encSim(a.F,b.F),encSim(a.F,b.M),encSim(a.M,b.F),swap));
  g[4]=!a.M||!b.M?-1:lvl(Math.max(encSim(a.M,b.M),encSim(a.M,b.F),encSim(a.F,b.M)));
  g[5]=!a.sex||!b.sex?-1:a.sex===b.sex?0:1;
  const x=a.dob,y=b.dob;
  if(!x||!y)g[6]=-1;
  else if(x.est||y.est)g[6]=y.yw.includes(x.y)?2:3;
  else if(x.e===y.e)g[6]=0;
  else if(x.s===y.e||(x.md===y.md&&(y.yw[1]===x.y||y.yw[3]===x.y)))g[6]=1;
  else g[6]=3;
  g[7]=!a.town||!b.town?-1:a.town!==b.town?2:(a.street&&b.street&&a.street===b.street)?0:1;
  return g;
}
