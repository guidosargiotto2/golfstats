const F=require('./data');require('./lib').run(async h=>{const {T,J}=h,tk=await F.seed(h);const fs=require('fs');
const code=process.env.FOUNDER_CODE||''   /* the founder's one-time code, never in the repository */;
for(let i=0;i<25;i++)await J('login',{user:'nobody'+i,pass:'x'});   /* the connection is locked, whoever the account */
const {chromium}=require('playwright');const br=await chromium.launch();const pg=await br.newPage();pg.errs=[];pg.on('pageerror',z=>pg.errs.push(z.message));
await pg.route(/^https?:\/\/(?!localhost)/,r=>r.abort());await pg.goto('http://localhost:4599/app?reset='+code,{waitUntil:'domcontentloaded'});await pg.waitForTimeout(2500);
await pg.fill('#pwN1','newpass123');await pg.fill('#pwN2','newpass123');await pg.click('.pwGo');await pg.waitForTimeout(1500);
const m=await pg.evaluate(()=>document.querySelector('.pwMsg').textContent);
T('the reset dialog says the connection is locked and for how long',/too many.*minutes|demasiad.*minutos/i.test(m),m);
T('no errors',!pg.errs.length,pg.errs);await br.close();});
