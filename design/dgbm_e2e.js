/* the bookmark runs inside Digigolf's window: nothing of Golfimbul is there. It must not lean on any Golfimbul global. */
require('./lib').run(async h=>{const {T}=h;const fs=require('fs');const s=fs.readFileSync('/home/user/golfstats/index.html','utf8');
const a=s.indexOf(' function clubMatch(list,home)'),b=s.indexOf('\n',s.indexOf(' var BM="javascript:'));
const BM=new Function('T',s.slice(a,b)+';return BM;')(x=>x);
const {chromium}=require('playwright');const br=await chromium.launch();const pg=await br.newPage();await pg.route(/digigolf\.com\.ar/,r=>r.fulfill({status:200,contentType:'text/html',body:'<html><body></body></html>'}));await pg.goto('https://www.digigolf.com.ar/minisite/estadisticas.php?c=4&ifr=1');
const r=await pg.evaluate(async body=>{const errs=[];window.addEventListener('error',e=>errs.push(String(e.message)));window.opener={postMessage:(m)=>{errs.push('MSG:'+JSON.stringify(m));}};
 try{new Function(body)();}catch(e){errs.push('THROW:'+e.message);}
 window.dispatchEvent(new MessageEvent('message',{data:{t:'dg-players',players:[{user:'x',player:'X Y',last:'',lic:'1',home:''}]},origin:'https://golfimbul.com'}));
 await new Promise(r=>setTimeout(r,300));return errs;},BM.replace(/^javascript:/,''));
T('the bookmark raises no error inside a bare window when the players arrive',!r.some(x=>/not defined|THROW|dg-err/.test(x)),r);
T('it reports its version on start',r.some(x=>/dg-ready.*"v":3/.test(x)),r);await br.close();});
