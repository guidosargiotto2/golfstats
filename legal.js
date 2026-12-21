/* Golfimbul site pages (About, Help, Privacy, Terms, Refunds, Process-Driven Golf): one shared header and footer, the same look as the landing page, and the EN/ES switch.
   The header and footer are built here, so every page shows the same menu and a change is made once. */
(function(){
  var KEY='gs-land-lang',lang='en',alt=document.querySelector('link[rel="alternate"][hreflang="'+(document.documentElement.lang==='es'?'en':'es')+'"]');
  var fixed=!!document.querySelector('link[rel="alternate"][hreflang="x-default"]');   /* an article with one page per language: the switch goes to the other page */
  if(fixed)lang=document.documentElement.lang==='es'?'es':'en';
  else{try{lang=new URLSearchParams(location.search).get('lang')||localStorage.getItem(KEY)||((navigator.language||'').slice(0,2)==='es'?'es':'en');}catch(e){}}
  var here=location.pathname.replace(/\.html$/,'').replace(/\/$/,'')||'/';
  var L=function(en,es){return en+'|'+es;};
  var item=function(href,en,es,cls){return '<a href="'+href+'"'+(cls?' class="'+cls+'"':'')+(href===here?' aria-current="page"':'')+' data-l="'+L(en,es)+'">'+en+'</a>';};
  var head='<div class="sw"><a href="/" class="brand"><img src="/golfimbul-icon.svg" alt="" width="30" height="30">Golfimbul</a>'+
    '<a class="hgo" href="/app?signup" data-l="'+L('Start free','Empezá gratis')+'">Start free</a>'+
    '<button class="mnu" type="button" aria-label="Menu" aria-expanded="false"><span></span><span></span><span></span></button>'+
    '<nav>'+item('/process-driven-golf','Process-Driven Golf','Golf guiado por procesos')+item('/#l-simple','Logging','Carga')+item('/#l-plans','Pricing','Precios')+item('/#l-fit','Is it for you?','¿Es para vos?')+item('/guides','Guides','Guías')+item('/about','About us','Sobre nosotros')+
    '<button id="lang" type="button">ES</button><a class="sin" href="/app?login" data-l="'+L('Sign in','Entrar')+'">Sign in</a></nav></div>';
  var foot='<div class="sw"><span>© 2025–2026 Golfimbul · Córdoba, Argentina</span><span class="fl">'+
    item('/process-driven-golf','Process-Driven Golf','Golf guiado por procesos')+item('/about','About us','Sobre nosotros')+item('/help','Help','Ayuda')+
    item('/what-is-strokes-gained','Strokes gained','Strokes gained')+item('/tiger-5-golf','Tiger 5','Tiger 5')+item('/control-charts-golf','Control charts','Gráficos de control')+item('/how-golfimbul-works','How it works','Cómo funciona')+
    item('/privacy','Privacy','Privacidad')+item('/terms','Terms','Términos')+item('/refund','Refunds','Reembolsos')+'</span></div>';
  var h=document.querySelector('header.lg');if(!h){h=document.createElement('header');h.className='lg';document.body.insertBefore(h,document.body.firstChild);}h.innerHTML=head;
  var f=document.querySelector('footer.lg'),extra='';
  if(f){var keep=f.querySelector('[data-l]');if(keep&&/Garmin/.test(keep.getAttribute('data-l')))extra='<div class="sw fx">'+keep.outerHTML+'</div>';}
  else{f=document.createElement('footer');f.className='lg';document.body.appendChild(f);}
  f.innerHTML=foot+extra;
  /* the article pages: Process-Driven Golf in the menu points to the reader's language */
  /* Spanish readers go to the Spanish home page */
  if(lang==='es')document.querySelectorAll('header.lg a[href="/"],header.lg a[href^="/#l-"]').forEach(function(a){a.setAttribute('href','/es'+a.getAttribute('href').slice(1));});
  if(lang==='es'){var GES={'/what-is-strokes-gained':'/que-es-strokes-gained','/tiger-5-golf':'/tiger-5-en-golf','/control-charts-golf':'/graficos-de-control-golf','/how-golfimbul-works':'/como-funciona-golfimbul','/guides':'/guias','/about':'/sobre-nosotros','/help':'/ayuda','/privacy':'/privacidad','/terms':'/terminos','/refund':'/reembolsos','/golfimbul-vs-golf-stats-apps':'/golfimbul-vs-apps-de-estadisticas-de-golf'};document.querySelectorAll('a').forEach(function(a){var h=a.getAttribute('href');if(GES[h]){a.setAttribute('href',GES[h]);if(here===GES[h])a.setAttribute('aria-current','page');}});}
  if(lang==='es')document.querySelectorAll('a[href="/process-driven-golf"]').forEach(function(a){a.href='/golf-guiado-por-procesos';if(here==='/golf-guiado-por-procesos')a.setAttribute('aria-current','page');});
  function apply(l){lang=l==='es'?'es':'en';document.documentElement.setAttribute('data-lang',lang);if(!fixed)document.documentElement.lang=lang;
    document.querySelectorAll('[data-l]').forEach(function(el){var p=el.getAttribute('data-l').split('|');el.textContent=lang==='es'?(p[1]||p[0]):p[0];});
    var b=document.getElementById('lang');if(b)b.textContent=lang==='es'?'EN':'ES';try{localStorage.setItem(KEY,lang);}catch(e){}}
  apply(lang);
  var b=document.getElementById('lang');if(b)b.onclick=function(){if(fixed&&alt){try{localStorage.setItem(KEY,lang==='es'?'en':'es');}catch(e){}location.href=alt.getAttribute('href');return;}apply(lang==='es'?'en':'es');};
  var m=h.querySelector('.mnu');if(m)m.onclick=function(){var o=h.classList.toggle('open');m.setAttribute('aria-expanded',o?'true':'false');};
})();
