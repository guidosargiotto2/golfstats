const F=require('./data');require('./lib').run(async h=>{const {T,J,q}=h,tk=await F.seed(h);const fs=require('fs');
const code=process.env.FOUNDER_CODE||''   /* the founder's one-time code, never in the repository */;
// force the founder marking to fail: drop gs_settings so the insert throws, and expect the detail to come back, not a bare "server"
q(`drop table if exists gs_settings cascade`);
const a=await J('login',{action:'resetDo',token:code,pass:'newpass123'});
T('a throw on the founder path returns the real message, not a bare server error',a._s===500&&a.error==='founder-recovery'&&/./.test(a.detail||''),a);
});
