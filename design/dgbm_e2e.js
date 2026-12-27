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
T('it reports its version on start',r.some(x=>/dg-ready.*"v":3/.test(x)),r);
/* Digigolf prints licences with leading zeros (082126) and its search wants them that way; the profile may hold 82126 */
const pg2=await br.newPage();const asked=[];
await pg2.route(/digigolf\.com\.ar/,r=>{const q=r.request();let body='<html><body></body></html>';if(q.method()==='POST'){const d=new URLSearchParams(q.postData()||'');asked.push(d.get('buscar_nom_mat'));if(d.get('buscar_nom_mat')==='082126')body='<html><body><li onclick="Tarjeta_Torneo_Inline(5)">NASIFF FRANCISCO (082126)</li><div id="tabla-detalle-jugador-club_5"><li><a href="resultados-tarjeta.php?id=9">c</a><span class="cell1">NASIFF FRANCISCO</span><span class="cell2">27-11-2026</span><span class="cell1">Jockey Club</span><span class="cell2">80</span></li></div></body></html>';}r.fulfill({status:200,contentType:'text/html',body});});
await pg2.goto('https://www.digigolf.com.ar/minisite/estadisticas.php?c=4&ifr=1');
const r2=await pg2.evaluate(async body=>{const msgs=[];window.opener={postMessage:(m)=>{msgs.push(m);}};new Function(body)();
 window.dispatchEvent(new MessageEvent('message',{data:{t:'dg-players',players:[{user:'francisco',player:'FRANCISCO',last:'',lic:'82126',home:''}]},origin:'https://golfimbul.com'}));
 await new Promise(r=>setTimeout(r,26000));return msgs;},BM.replace(/^javascript:/,''));
const rows=r2.find(m=>m.t==='dg-rows');
T('a licence the profile holds without its leading zero still finds the player',rows&&rows.who==='NASIFF FRANCISCO (082126)'&&rows.rows.length===1,{rows,asked});
T('the search tried the licence as given first, then padded',asked[0]==='82126'&&asked.includes('082126'),asked);await br.close();});
