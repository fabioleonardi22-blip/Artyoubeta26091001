(function(){
  var via='email';
  function form(){return document.getElementById('company-form');}
  document.addEventListener('click',function(e){
    var pick=e.target.closest&&e.target.closest('[data-percorso]');
    if(pick&&form()){var r=form().querySelector('input[name="percorso"][value="'+pick.getAttribute('data-percorso')+'"]');if(r)r.checked=true;}
    var b=e.target.closest&&e.target.closest('#company-form button[data-via]');
    if(b)via=b.getAttribute('data-via');
  });
  document.addEventListener('input',function(e){if(e.target.closest&&e.target.closest('#company-form'))e.target.removeAttribute('aria-invalid');});
  document.addEventListener('submit',function(e){
    var f=e.target;if(!f||f.id!=='company-form')return;
    e.preventDefault();
    var status=document.getElementById('form-status'),bad=[];
    f.querySelectorAll('[required]').forEach(function(x){
      var v=x.value.trim(),ok=v!==''&&(x.type!=='email'||/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v));
      x.setAttribute('aria-invalid',ok?'false':'true');if(!ok)bad.push(x);
    });
    if(bad.length){status.className='err';status.textContent='Mancano alcuni campi obbligatori: azienda, nome e ruolo, email valida e obiettivo.';bad[0].focus();return;}
    var d=new FormData(f);
    var rows=[['Azienda','azienda'],['Nome e ruolo','nome'],['Email','email'],['Interesse','percorso'],['Persone','persone'],['Periodo e luogo','periodo'],['Obiettivo','obiettivo']].map(function(r){return r[0]+': '+((d.get(r[1])||'').toString().trim()||'Da definire');});
    var body=['Salve Artyou! Volevamo avere informazioni per organizzare un evento di formazione nella nostra azienda, possiamo parlare con lei?',''].concat(rows).join('\n');
    status.className='';
    if(via==='whatsapp'){
      window.open('https://wa.me/393384821128?text='+encodeURIComponent(body),'_blank','noopener');
      status.textContent='Richiesta pronta su WhatsApp: premi Invia nella chat per mandarcela.';
      return;
    }

    var payload={
      azienda:(d.get('azienda')||'').toString().trim(),
      nome:(d.get('nome')||'').toString().trim(),
      email:(d.get('email')||'').toString().trim(),
      percorso:(d.get('percorso')||'').toString().trim(),
      persone:(d.get('persone')||'').toString().trim(),
      periodo:(d.get('periodo')||'').toString().trim(),
      obiettivo:(d.get('obiettivo')||'').toString().trim()
    };

    var emailBtn=f.querySelector('button[data-via="email"]');
    if(emailBtn){emailBtn.disabled=true;emailBtn.textContent='Invio…';}
    status.textContent='Invio della richiesta in corso…';

    fetch('/api/richiesta-aziende',{
      method:'POST',
      headers:{'Content-Type':'application/json'},
      body:JSON.stringify(payload)
    })
    .then(function(r){return r.json();})
    .then(function(res){
      if(!res||!res.ok) throw new Error((res&&res.errore)||'invio_non_riuscito');
      status.className='';
      status.textContent='Richiesta inviata correttamente: vi ricontatteremo all’indirizzo email indicato.';
      if(emailBtn){emailBtn.textContent='Inviata ✓';}
    })
    .catch(function(){
      status.className='err';
      status.textContent='Non siamo riusciti a inviare la richiesta. Riprova oppure usa WhatsApp.';
      if(emailBtn){emailBtn.disabled=false;emailBtn.textContent='Invia via email';}
    });
  });
})();
