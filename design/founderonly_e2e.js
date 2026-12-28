const F=require('./data');require('./lib').run(async h=>{const {T,J,q}=h,tk=await F.seed(h);const fs=require('fs');
const code=process.env.FOUNDER_CODE||'';
const bad=await J('login',{action:'resetDo',token:code+'x',pass:'newpass123'});T('a wrong code is refused',bad._s===400,bad);
// the worst case: gs_resets and gs_settings both broken/missing. Founder recovery must STILL work, touching only gs_users.
q(`drop table if exists gs_resets cascade`);
q(`drop table if exists gs_settings cascade`);
const r=await J('login',{action:'resetDo',token:code,pass:'newpass123'});
T('founder recovery works with gs_resets AND gs_settings gone',r.ok&&r.username==='guido',r);
const si=await J('login',{user:'guido',pass:'newpass123'});T('the founder signs in with the new password',si.ok&&si.token,si);
const short=await J('login',{action:'resetDo',token:code,pass:'abc'});T('a short password is refused, not a server error',short._s===400&&short.error==='short-password',short);
});
