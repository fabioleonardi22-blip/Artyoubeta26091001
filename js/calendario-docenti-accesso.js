// Pagina intermedia di accesso al Piano Operativo: solo login Google, poi ritorno al Piano Operativo.
(function(){
"use strict";
var params=new URLSearchParams(location.search);
var DEFAULT_NEXT="/calendario-docenti/";

// Si torna solo a pagine del Piano Operativo sullo stesso sito (niente redirect verso domini esterni).
function safeNext(raw){
  raw=String(raw||"");
  if(!/^\/calendario-docenti\//.test(raw)||/^\/calendario-docenti\/accesso/.test(raw))return DEFAULT_NEXT;
  return raw;
}
var next=safeNext(params.get("next"));

// ?cambia (o ?esci) mostra sempre il pulsante Google, per entrare con un altro account.
var forceLogin=params.has("cambia")||params.has("esci");
if(forceLogin)ArtyouGoogleAuth.clear();

ArtyouGoogleAuth.init({
  buttonId:"googleLoginButton",
  statusId:"loginStatus",
  forceLogin:forceLogin,
  onAuthorized:function(){location.replace(next)}
});
})();
