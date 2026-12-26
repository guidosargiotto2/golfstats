// the benchmark table as the app holds it: rows against Shot Scope (via Golf Monthly, 2026) and the PGA Tour
const fs=require('fs');const s=fs.readFileSync('/home/user/golfstats/index.html','utf8');
const a=s.indexOf(' var BSTAT={'),b=s.indexOf(' window.BSTAT=BSTAT;');const T=(x)=>x;eval(s.slice(a,b).replace(/\/\*[\s\S]*?\*\//g,''));
let ok=0,bad=0;const t=(n,c,x)=>{if(c)ok++;else{bad++;console.log('FAIL',n,'->',JSON.stringify(x));}};
const eq=(k,row)=>t(k,JSON.stringify(BSTAT[k])===JSON.stringify(row),BSTAT[k]);
eq('GIR %',[66,59,41,32,21,14,9]);eq('Greens / round',[11.9,10.6,7.4,5.8,3.8,2.5,1.6]);
eq('Scrambling %',[59,54,47,39,34,31,25]);
eq('Driving accuracy %',[60,50,49,48,47,45,46]);eq('Fairways / round',[8.4,7.0,6.9,6.7,6.6,6.3,6.4]);
eq('Mistakes: 3-putts',[0.5,0.7,1.1,1.5,1.9,2.4,2.9]);eq('Mistakes: double bogeys',[0.25,0.27,1.44,2.88,4.68,6.66,9.18]);
eq('One-putt holes',[7.1,6.1,5.8,5.5,5.2,5.0,4.7]);eq('Birdies / round',[3.72,2.34,1.26,0.72,0.36,0.36,0.18]);
eq('Putts per GIR',[1.76,1.85,1.93,2.01,2.10,2.16,2.23]);eq('Tee shot distance',[304,285,261,259,236,225,204]);
eq('Approach median leave (ft)',[20,31,41,49,59,65,75]);
const five=['Mistakes: 3-putts','Mistakes: double bogeys','Mistakes: bogey par-5','Mistakes: 3+ from 150','Mistakes: 3+ from 40'];
const sum=BSTAT['Mistakes: total'].map((_,i)=>Math.round(five.reduce((acc,k)=>acc+BSTAT[k][i],0)*10)/10);
t('Mistakes: total is the five rows added up',JSON.stringify(sum)===JSON.stringify(BSTAT['Mistakes: total']),[sum,BSTAT['Mistakes: total']]);
t('the picker says Benchmark',/data-i18n="Benchmark">Benchmark</.test(s)&&/"Benchmark":"Referencia"/.test(s),null);
console.log(ok+' passed, '+bad+' failed');
