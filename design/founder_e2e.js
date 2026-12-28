const F=require('./data');require('./lib').run(async h=>{const {T,J,q}=h,tk=await F.seed(h);const fs=require('fs');
const code=process.env.FOUNDER_CODE||''   /* the founder's one-time code, never in the repository */;
const bad=await J('login',{action:'resetDo',token:code+'x',pass:'newpass123'});T('a wrong code is refused',bad._s===400,bad);
const ok1=await J('login',{action:'resetDo',token:code,pass:'newpass123'});T('the founder code sets the founder password',ok1.ok&&ok1.username==='guido',ok1);
const si=await J('login',{user:'guido',pass:'newpass123'});T('the founder signs in with it',si.ok&&si.token,si);
const again=await J('login',{action:'resetDo',token:code,pass:'other12345'});T('the code works once',again._s===400,again);
const si2=await J('login',{user:'guido',pass:'other12345'});T('the second try changed nothing',si2._s===401,si2);});
