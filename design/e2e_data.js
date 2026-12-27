const C=require('/home/user/golfstats/coach-core.js');
const rng=s=>()=>{s=(s+0x6D2B79F5)>>>0;let t=Math.imul(s^(s>>>15),s|1);t^=t+Math.imul(t^(t>>>7),t|61);return((t^(t>>>14))>>>0)/4294967296};
/* a round shot by shot. sk: how good each part is, 0 (weak) to 1 (strong); skip: share of approaches with the process skipped */
exports.round=(date,sk,seed,x)=>{const r=rng(seed),holes=[],P=[4,4,3,5,4,4,3,4,5,4,4,3,5,4,4,3,4,5];let score=0,putts=0,p3=0,db=0,bp5=0,gir=0,fw=0;const g={ott:0,app:0,atg:0,putt:0};
 P.forEach((par,i)=>{const s=[];let d=par===3?165:par===4?395:510;const go=(lie,dist,comp)=>{const o={lie,dist:Math.round(dist),pen:0,comp,conf:true,club:lie==='putt'?'':'7i'};if(x&&x.disp&&lie!=='putt'){const u=r();o.disp=u<.4?'ok':u<.6?'L':u<.8?'R':u<.9?'S':'G';o.dispYd=o.disp==='ok'?0:Math.round(4+18*r());}s.push(o);};
  /* cad: tee shots with a club and a typed miss, so the caddie has something to learn: driver pulls left and finds penalties, 3 wood straight */
  const cad=x&&x.cad?()=>{const t=s[0],dr=i%2===1;t.club=dr?'Dr':'3W';const lat=dr?-9+22*(r()-.5)*2:12*(r()-.5)*2;t.dispYd=Math.round(Math.abs(lat));t.disp=Math.abs(lat)<5?'ok':lat<0?'L':'R';if(dr&&r()<.15){t.pen=1;score++;}}:null;
  if(par>3){go('tee',d,r()>.2);d-=205+45*sk.ott*r()+20*sk.ott;if(cad)cad();}
  let lie=par===3?'tee':r()<.35+.4*sk.ott?'fw':'rough';if(lie==='fw')fw++;
  while(d>50){const ok=r()>(x&&x.skip||.3);go(lie,d,ok);const hit=r()<(d<200?.2+.55*sk.app-(ok?0:.15):0);if(hit){d=0;break;}d=d>200?d-170*(.8+.2*sk.app):12+r()*30*(1.3-sk.app);lie=r()<.25?'sand':'rough';}
  let ft;if(d){go(lie,d,r()>.25);ft=4+r()*22*(1.4-sk.atg);}else{gir++;ft=8+r()*36*(1.3-.6*sk.app);}
  let n=0;while(ft>0){n++;go('putt',Math.max(1,ft),ft>3?r()>.2:null);const mk=ft<=3?.97:ft<=6?.45+.35*sk.putt:ft<=12?.2+.25*sk.putt:.05+.05*sk.putt;ft=r()<mk||n>3?0:Math.max(1,ft*(.1+.25*r()*(1.4-sk.putt)));}
  putts+=n;if(n>2)p3++;score+=s.length;if(s.length>par+1)db++;if(par===5&&s.length>par)bp5++;holes.push({par,done:true,shots:s});
  s.forEach((q,j)=>{const nx=s[j+1];g[q.lie==='putt'?'putt':j===0&&par!==3?'ott':q.dist<=50?'atg':'app']+=C.expected(q.lie,q.dist)-(nx?C.expected(nx.lie,nx.dist):0)-1;});});
 for(const k in g)g[k]=+g[k].toFixed(2);return Object.assign({date,score,par:72,stp:score-72,holesPlayed:18,course:'El Terrón',putts,p3,db,dbl:db,bp5,f150:2,fx:1,mtot:p3+db+bp5+3,gir,fw,pen:0,dist:230,bir:1,bog:8,sgtot:+(g.ott+g.app+g.atg+g.putt).toFixed(2),notes:'PRIVATE-NOTE',lesson:'PRIVATE-LESSON',holes},g,x&&x.o)};
exports.put=(q,u,L)=>q(L.map((r,i)=>`insert into gs_rounds(username,id,data,upd) values('${u}','${u}${i}','${JSON.stringify(Object.assign({id:u+i},r)).replace(/'/g,"''")}',1);`).join(''));
const hist=r=>{const o=Object.assign({},r);o.hl=r.holes.map(h=>[h.par,0,h.shots.map(s=>({tee:'t',fw:'f',rough:'r',sand:'s',putt:'p'}[s.lie])+s.dist).join(''),h.shots.map(s=>'~~~~'+(s.comp===true?'y':s.comp===false?'n':'')).join(';')]);delete o.holes;return o};
exports.hist=hist;
exports.seed=async(h)=>{const {J,q,day,restart}=h,tk={};for(const u of ['guido','manuel','nicolas','diego','enrique','mauricio'])tk[u]=(await J('login',{user:u,pass:u})).token;q("update gs_users set must_change=false");   /* the seeded golfers have set a password of their own */
 q("update gs_profiles set coach=true where username in ('guido','enrique')");q("update gs_profiles set professor=null,prof_status=null");q("update gs_profiles set professor='guido',prof_status='accepted' where username in ('guido','manuel','nicolas','diego','mauricio')");
 const S=(n,f,sk,seed,every)=>[...Array(n)].map((_,i)=>exports.round(day(f+(n-1-i)*(every||5)),typeof sk==='function'?sk(i):sk,seed*100+i,{skip:.4}));
 const D=S(19,3,{ott:.7,app:.05,atg:.7,putt:1.25},1);exports.put(q,'diego',D);
 exports.put(q,'nicolas',S(18,1,{ott:.7,app:.05,atg:.75,putt:1.25},2));
 exports.put(q,'manuel',S(16,2,{ott:.4,app:.5,atg:.5,putt:.5},3));
 const G=S(22,4,i=>({ott:.6,app:.5,atg:i<12?.05:1,putt:1.1}),11);q(`insert into gs_history(username,rounds) values('guido','${JSON.stringify(G.map(hist))}') on conflict(username) do update set rounds=excluded.rounds`);exports.put(q,'guido',G.slice(0,3));
 exports.put(q,'mauricio',S(3,9,{ott:.5,app:.5,atg:.5,putt:.5},5));
 q(`update gs_profiles set about='${JSON.stringify({hi:11,why:'secret why',homeClub:'El Terrón Golf Club',goal:{metric:'avg',from:92,to:86,set:day(90),by:day(-90)}})}' where username='diego'`);
 q(`update gs_profiles set prefs='${JSON.stringify({atgYd:50,goalHI:9,hiManual:'11.4',hiMode:'manual',about:{why:'secret'},name:'Diego X'})}' where username='diego'`);
 await J('social',{action:'taskSave',user:'manuel',title:'Fairway finder',target:{perWeek:2,part:'ott',settle:12}},tk.guido);q("update gs_tasks set created=now()-interval '20 days' where username='manuel'");
 return tk};
