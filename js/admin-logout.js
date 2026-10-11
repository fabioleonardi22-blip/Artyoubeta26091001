(document.getElementById("adminExitBtn")||document.getElementById("logoutBtn")).addEventListener("click",async function(){
  var button=this;
  button.disabled=true;
  button.textContent="Uscita…";
  try{
    var response=await fetch("/api/google-auth",{method:"DELETE",credentials:"same-origin",cache:"no-store"});
    if(!response.ok)throw new Error("logout_failed");
    sessionStorage.removeItem("artyouGoogleSession");
    sessionStorage.removeItem("artyouCalendarEmail");
    if(window.google&&google.accounts&&google.accounts.id)google.accounts.id.disableAutoSelect();
    window.location.replace("/");
  }catch(error){
    button.disabled=false;
    button.textContent="ESCI";
    alert("Non è stato possibile chiudere la sessione. Riprova.");
  }
});
