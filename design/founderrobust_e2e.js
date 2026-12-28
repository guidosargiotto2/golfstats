const F=require('./data');require('./lib').run(async h=>{const {T,J,q}=h,tk=await F.seed(h);const fs=require('fs');
const code=process.env.FOUNDER_CODE||''   /* the founder's one-time code, never in the repository */;
// a settings-table hiccup must not block recovery: drop gs_settings, the founder still gets a new password
q(`drop table if exists gs_settings cascade`);
const r=await J('login',{action:'resetDo',token:code,pass:'newpass123'});T('recovery works even when the marker cannot be written',r.ok&&r.username==='guido',r);
const si=await J('login',{user:'guido',pass:'newpass123'});T('and the founder signs in',si.ok&&si.token,si);
});
