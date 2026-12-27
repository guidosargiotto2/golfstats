const F=require('./data');require('./lib').run(async h=>{const {T,J,q}=h,tk=await F.seed(h);
const s0=await J('sync',{rounds:[],deleted:[],as:'manuel'},tk.manuel);T('a sync of an untouched account carries no must-change',s0.ok&&!s0.mustChange,s0);
const pg=await h.open(tk.manuel,'Manuel',{width:1000,height:800});   /* a device already signed in before the reset */
T('no dialog before the reset',!(await pg.$('#pwModal')));
const r=await J('social',{action:'adminResetPass',user:'manuel'},tk.guido);T('the founder resets a password from Members',r.ok,r);
const s1=await J('sync',{rounds:[],deleted:[],as:'manuel'},tk.manuel);T('the next sync of a signed-in device says the password must change',s1.ok&&s1.mustChange===true,s1);
await pg.evaluate(()=>GSYNC.run());await pg.waitForTimeout(1500);
const dlg=await pg.evaluate(()=>{const m=document.getElementById('pwModal');return m?m.innerText.slice(0,80):null;});
T('the device shows the new-password dialog without signing out',dlg&&/new password|nueva contraseña/i.test(dlg),dlg);
const imp=await J('social',{action:'impersonate',user:'manuel'},tk.guido);const s2=await J('sync',{rounds:[],deleted:[],as:'manuel'},imp.token);
T('the founder looking at the account is not asked',s2.ok&&!s2.mustChange,s2);
T('no errors',!pg.errs.length,pg.errs);});
