// Dış politika: yetki, tezkere, savaş döngüsü, muhalefet, eski kayıt, denge. node test_dispol.js
const fs=require('fs'),vm=require('vm');const ctx={console,Math,JSON,Object,Array,Date};vm.createContext(ctx);
vm.runInContext(['data','engine','dunya','dis'].map(f=>fs.readFileSync('src/'+f+'.js','utf8')).join('\n')+'\nfunction genisleTick(S){return disTick(S)}\nthis.X={newGame,ayiBitir,asama2Init,uyumla,disInit,disYap,disEngel,disTick,tezkereSay,tezkereOyla,savasBaslat,savasTick,savasBitir,ateskesIste,ateskesOlasilik,sivilYardim,hazirlikYap,taktikSec,tavirYap,kartSec,kartBul,ULKE,KARTLAR_E,kartCek,disYetki};',ctx);
const X=ctx.X;let bad=0;const ok=(c,m)=>{if(!c){console.log('HATA:',m);bad++}};
const yeni=(id,seed)=>{const S=X.newGame({mod:'mevcut',partiId:id,partiAd:'T',renk:'#fff',ideo:'sd',liderAd:'A',dogum:1980,zorluk:'orta',stil:'katilimci',seed});X.asama2Init(S);X.disInit(S);return S};
const HEDEF=['MLT','PRT','NOR','ESP','DEU','JPN','USA'].map(id=>X.ULKE.find(u=>u.id===id));
const temiz=S=>{let t=JSON.stringify(S);ok(!/NaN|null,null/.test(t),'NaN');Object.values(S.dis.u).forEach(x=>{ok(x.il>=-100&&x.il<=100&&x.ger>=0&&x.ger<=100,'sınır');['il','ger'].forEach(k=>ok(Number.isFinite(x[k]),k))});['enf','borc','buyume','yatirim','cari'].forEach(k=>ok(Number.isFinite(S.makro[k]),k))};
// 1) yetki
let S=yeni('CHP',3);ok(!X.disYetki(S)&&!X.disYap(S,'zirve','DEU').ok,'muhalefet zirve yapamaz');
let k=S.aksiyon.kalan;ok(X.tavirYap(S,'baris').ok&&S.aksiyon.kalan===k-1,'muhalefet açıklama yapar');ok(!X.tavirYap(S,'sert').ok,'açıklama bekleme süresi');
S=yeni('AK',3);ok(X.disYetki(S),'iktidar');ok(!X.tavirYap(S,'sert').ok,'iktidar tavır');S.dis.u.DEU.il=30;k=S.aksiyon.kalan;ok(X.disYap(S,'ticaret','DEU').ok&&S.dis.u.DEU.tic===1&&S.aksiyon.kalan===k-1,'ticaret');
ok(!X.disYap(S,'tezkere','PRT').ok,'gerilimsiz tezkere olmaz');S.aksiyon.kalan=0;ok(!X.disYap(S,'zirve','ITA').ok,'aksiyon biterse olmaz');
// 2) tezkere: birlik ve halk desteği sonucu değiştirir
const evet=(b,g)=>{const s=yeni('AK',9);s.stat.birlik=b;s.dis.u.PRT.ger=g;s.grup.milliyetciler=g>80?75:30;return X.tezkereSay(s,'PRT').evet};ok(evet(85,95)>evet(25,61)+20,'tezkere koşullara bağlı');
// 3) savaş her taktikte biter, durum bozulmaz; barış istenebilir
const son={};for(const t of['savunma','denge','taarruz'])for(const u of HEDEF)for(let s=1;s<=20;s++){S=yeni('AK',s*7);X.savasBaslat(S,u.id);X.taktikSec(S,t);let n=0;while(S.dis.savas&&n<40){X.savasTick(S);n++}ok(!S.dis.savas&&n<=16,'savaş biter '+n);const m=S.dis.gecmis[0].m,q=/zafer/.test(m)?'zafer':/avantaj/.test(m)?'avantaj':/karşılıklı/.test(m)?'ateşkes':/taviz/.test(m)?'taviz':'yenilgi';(son[t+' '+u.ad+' '+u.guc]??={ay:0,n:0});const o=son[t+' '+u.ad+' '+u.guc];o[q]=(o[q]||0)+1;o.ay+=n;o.n++;temiz(S)}
Object.values(son).forEach(o=>{o.ay=+(o.ay/o.n).toFixed(1)});console.table(son);
S=yeni('AK',4);X.savasBaslat(S,'NOR');ok(!X.ateskesIste(S).ok,'ilk ay masa yok');let d=0;while(S.dis.savas&&d<30){X.savasTick(S);if(!S.dis.savas)break;S.ay++;S.aksiyon.kalan=3;X.ateskesIste(S);if(S.dis.savas)X.sivilYardim(S);d++}ok(!S.dis.savas,'barış görüşmesi');ok(S.kz.length===1&&S.kz[0].t==='olay','sonuç sahnesi');
S=yeni('AK',4);X.savasBaslat(S,'NOR');S.gov=['CHP'];X.savasTick(S);ok(!S.dis.savas,'iktidar değişince ateşkes');
// 4) muhalefette tezkere kartı: oyun işe yarar, kart akışı bozulmaz
S=yeni('CHP',5);S.dis.u.PRT.ger=90;let r=X.kartSec(S,{t:'kart',id:'xd_tezkere',k:'',s:'Portekiz',du:'PRT'},1);ok(r&&r.s&&S.kuyruk[0].t==='oylama','tezkere kartı oylama açar');
X.KARTLAR_E.filter(c=>/^xd_/.test(c.id)).forEach(c=>{for(let i=0;i<3;i++){const s=yeni(/_g$/.test(c.id)?'AK':'CHP',6);ok(X.kartSec(s,{t:'kart',id:c.id,k:'',s:'Portekiz',du:'PRT'},i).s,c.id+i);temiz(s)}});
// 5) eski kayıt: dis alanı yok
S=yeni('CHP',8);delete S.dis;S=X.uyumla(JSON.parse(JSON.stringify(S)))||S;X.ayiBitir(S);ok(S.dis&&S.dis.u.ESP,'eski kayıt açılır');const S2=JSON.parse(JSON.stringify(S));X.ayiBitir(S);X.ayiBitir(S2);ok(JSON.stringify(S.dis)===JSON.stringify(S2.dis),'kayıt/yükleme aynı sonucu verir');
// 6) 60 aylık oyunlar: kriz sıklığı, savaş sıklığı, iktidarda savaşan ile savaşmayanın anketi
const oyna=(id,seed,plan)=>{const s=yeni(id,seed);let kr=0;for(let a=0;a<60&&!s.bitti;a++){s.kuyruk.forEach(q=>{if(q.t==='kart'){if(q.du)kr++;X.kartSec(s,q,q.du&&plan==='savas'?1:0)}});s.kuyruk=[];if(plan==='savas'&&X.disYetki(s)){for(const u of['PRT','NOR']){if(s.dis.savas)break;if(!X.disEngel(s,'tezkere',u))X.disYap(s,'tezkere',u);else X.disYap(s,'nota',u)}if(s.dis.savas&&s.dis.savas.ay>4)X.ateskesIste(s)}if(plan==='baris'&&X.disYetki(s)){for(const u of['ITA','DEU','ESP','JPN']){X.disYap(s,'ticaret',u);if(s.dis.u[u].il<50)X.disYap(s,'zirve',u)}}X.ayiBitir(s)}temiz(s);return{kr,sv:s.dis.sayac.savas,ank:s.anketOyuncu,enf:s.makro.enf,borc:s.makro.borc}};
const tab={};for(const[id,p]of[['CHP','yok'],['AK','yok'],['AK','baris'],['AK','savas']]){const o=[];for(let s=1;s<=12;s++)o.push(oyna(id,s*13,p));const f=k=>+(o.reduce((a,x)=>a+x[k],0)/o.length).toFixed(1);tab[id+' '+p]={kriz:f('kr'),savas:f('sv'),anket:f('ank'),enf:f('enf'),borc:f('borc')}}console.table(tab);
ok(tab['CHP yok'].kriz>=3&&tab['CHP yok'].kriz<=10,'kriz sıklığı');ok(tab['CHP yok'].savas<=1.2,'muhalefette savaş nadir');ok(tab['AK savas'].savas>=1,'savaş açılabiliyor');ok(tab['AK savas'].anket<tab['AK baris'].anket+3,'savaş bedava oy değil');
// 7) dünya: bütün ülkeler var, başlangıç ilişkileri oyundan oyuna değişir, 1.1 denemesinin kaydı açılır
ok(X.ULKE.length>=190&&new Set(X.ULKE.map(u=>u.ad)).size===X.ULKE.length,'ülke listesi');X.ULKE.forEach(u=>ok(u.ad&&u.guc>=10&&u.guc<=98&&u.tic>0,'ülke verisi '+u.id));
const a1=yeni('AK',1).dis.u,a2=yeni('AK',2).dis.u;ok(X.ULKE.filter(u=>a1[u.id].il!==a2[u.id].il).length>150,'başlangıç ilişkileri rastgele');
S=yeni('AK',2);S.dis={u:{korsena:{il:1,ger:2}},savas:{u:'korsena'},hazir:40,son:{},gecmis:[],krizSon:-99,savasSon:-99,sayac:{zirve:0,savas:0,zafer:0,baris:0},rs:5};X.disInit(S);ok(!S.dis.savas&&!S.dis.u.korsena&&S.dis.u.DEU,'eski deneme kaydı');
ok(JSON.stringify(yeni('AK',2).dis).length<20000,'kayıt boyu');
console.log(bad?bad+' HATA':'TAMAM');process.exit(bad?1:0);
