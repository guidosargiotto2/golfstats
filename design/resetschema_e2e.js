const F=require('./data');require('./lib').run(async h=>{const {T,J,q}=h,tk=await F.seed(h);const fs=require('fs');
const code=process.env.FOUNDER_CODE||'';
// simulate an old deployment: gs_resets without status/expires. The select used to throw; extra() must repair it.
q(`drop table if exists gs_resets cascade`);
q(`create table gs_resets (id text primary key, username text, token_hash text, created bigint not null default 0)`);
const r=await J('login',{action:'resetDo',token:code,pass:'newpass123'});
T('recovery works even when gs_resets predates the current schema',r.ok&&r.username==='guido',r);
const si=await J('login',{user:'guido',pass:'newpass123'});T('the founder signs in',si.ok&&si.token,si);
const cols=q(`select string_agg(column_name,',' order by column_name) from information_schema.columns where table_name='gs_resets'`).trim();
T('the missing columns were added',/status/.test(cols)&&/expires/.test(cols),cols);});
