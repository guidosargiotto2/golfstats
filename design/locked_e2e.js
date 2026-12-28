const F=require('./data');require('./lib').run(async h=>{const {T,J}=h,tk=await F.seed(h);
for(let i=0;i<5;i++)await J('login',{user:'manuel',pass:'wrong'+i});
const lk=await J('login',{user:'manuel',pass:'manuel'});T('after five wrong tries the right password is refused with the minutes left',lk._s===429&&lk.minutes>0,lk);
const {chromium}=require('playwright');const br=await chromium.launch();const pg=await br.newPage();pg.errs=[];pg.on('pageerror',z=>pg.errs.push(z.message));
await pg.route(/^https?:\/\/(?!localhost)/,r=>r.abort());await pg.goto('http://localhost:4599/app?login',{waitUntil:'domcontentloaded'});await pg.waitForTimeout(1500);await pg.evaluate(()=>{var o=document.getElementById('loginOverlay');if(o)o.style.display='flex';});
await pg.fill('#lg_user','manuel');await pg.fill('#lg_pass','manuel');await pg.click('#lg_btn');await pg.waitForTimeout(2500);
const err=await pg.evaluate(()=>document.getElementById('lg_err').textContent);
T('the sign-in screen says the account is locked and for how long, not "wrong password"',/too many.*15 minutes|demasiad.*15 min/i.test(err),err);
T('no errors',!pg.errs.length,pg.errs);await br.close();});
