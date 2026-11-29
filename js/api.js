window.Session=(()=>{
  let token='';
  try{token=sessionStorage.getItem(APP_CONFIG.TOKEN_KEY)||''}catch(error){}
  return {
    get:()=>token,
    set(value){
      token=String(value||'');
      try{sessionStorage.setItem(APP_CONFIG.TOKEN_KEY,token)}catch(error){}
    },
    clear(){
      token='';
      try{sessionStorage.removeItem(APP_CONFIG.TOKEN_KEY)}catch(error){}
    },
    discardLegacy(){
      try{localStorage.removeItem(APP_CONFIG.TOKEN_KEY)}catch(error){}
    }
  };
})();

window.API={
  async call(action,payload={}){
    if(!navigator.onLine)throw new Error('Sedang offline. Hubungkan internet lalu coba lagi.');
    let endpoint;
    try{endpoint=new URL(APP_CONFIG.API_URL)}catch(error){throw new Error('URL Apps Script belum dikonfigurasi.')}
    const loopback=endpoint.protocol==='http:'&&['localhost','127.0.0.1','[::1]'].includes(endpoint.hostname);
    if(!loopback&&endpoint.protocol!=='https:'||endpoint.username||endpoint.password)throw new Error('URL Apps Script harus menggunakan HTTPS.');
    const controller=new AbortController();
    const timeout=['uploadMOMFile','recordSelfieAttendance'].includes(action)?55000:20000;
    const timer=setTimeout(()=>controller.abort(),timeout);
    const token=window.Session.get();
    try{
      const response=await fetch(endpoint.href,{
        method:'POST',headers:{'Content-Type':'text/plain;charset=utf-8'},
        body:JSON.stringify({action,token,payload}),
        signal:controller.signal,cache:'no-store',credentials:'omit'
      });
      if(!response.ok)throw new Error('Server mengembalikan HTTP '+response.status);
      let result;
      try{result=await response.json()}catch(error){throw new Error('Respons server tidak valid. Periksa konfigurasi API.')}
      if(!result.success){
        const error=new Error(result.error||'Permintaan gagal');
        error.code=result.code;
        if(!error.code&&error.message==='Session expired')error.code='SESSION_EXPIRED';
        if(error.code==='SESSION_EXPIRED'&&action!=='getCurrentUser'&&token&&token===window.Session.get()){
          window.Session.clear();
          window.dispatchEvent(new Event('dotsix-session-expired'));
        }
        throw error;
      }
      return result.data;
    }catch(error){
      if(error.name==='AbortError')throw new Error('Server terlalu lama merespons. Coba lagi.');
      if(error instanceof TypeError)throw new Error('Server belum dapat dihubungi. Coba lagi.');
      throw error;
    }finally{clearTimeout(timer)}
  }
};
