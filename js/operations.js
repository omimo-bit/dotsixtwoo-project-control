window.Operations=(()=>{
  const select=selector=>document.querySelector(selector);
  const elements=selector=>Array.from(document.querySelectorAll(selector));
  const hide=(selector,hidden)=>select(selector).classList.toggle('hidden',hidden);
  const role=user=>String(user?.role||'').trim().toUpperCase().replace(/\s+/g,'_');
  const isKiosk=user=>['KIOSK','SECURITY'].includes(role(user));
  const canProcess=user=>['HR','CORPORATE_SECRETARY','CORPSEC','ADMIN'].includes(role(user));
  const directionLabel=value=>value==='OUT'?'Clock Out':'Clock In';
  const methodLabel=value=>value==='SELFIE'?'Selfie dan lokasi':'NFC';
  const timeLabel=value=>new Intl.DateTimeFormat('id-ID',{
    dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Jakarta'
  }).format(new Date(value))+' WIB';
  const today=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Jakarta'}).format(new Date());
  let user=null;
  let page='';
  let directory={categories:[],items:[],page:1,total:0,pageSize:30};
  let directoryRequest=0;
  let searchTimer=null;
  let nextDirection='';
  let stream=null;
  let cameraGeneration=0;
  let selfie=null;
  let reportRows=[];
  let reportRequest=0;

  function status(selector,message,result=''){
    const field=select(selector);
    field.textContent=message;
    field.dataset.result=result;
  }

  function webLink(value){
    return safeWebUrl(value);
  }

  function directoryCard(row){
    const active=String(row.active).toLowerCase()!=='false';
    const categories=jsonArray(row.categories);
    const site=webLink(row.portfolioUrl);
    return `<article class="card">
      <div class="directory-summary">
        <strong>${esc(row.name)}</strong>
        <div class="item-meta">${esc([row.kind==='Person'?'Individu':'Organisasi',row.company,row.city].filter(Boolean).join(' · '))}</div>
        <div>${categories.map(category=>`<span class="badge">${esc(category)}</span>`).join(' ')} ${active?'':'<span class="badge">Arsip</span>'}</div>
        ${row.contactPerson?`<div class="item-meta">PIC ${esc(row.contactPerson)}</div>`:''}
        ${row.coverage?`<div class="item-meta">Area ${esc(row.coverage)}</div>`:''}
        ${row.services?`<div class="item-meta">${esc(row.services)}</div>`:''}
        <div class="directory-links">
          ${row.email?`<a class="link" href="mailto:${esc(encodeURIComponent(row.email).replace('%40','@'))}">${esc(row.email)}</a>`:''}
          ${row.phone?`<span>${esc(row.phone)}</span>`:''}
          ${site?`<a class="link" href="${esc(site)}" target="_blank" rel="noopener noreferrer">Buka Portfolio</a>`:''}
        </div>
      </div>
      ${row.notes?`<p class="directory-notes item-meta">${esc(row.notes)}</p>`:''}
      ${canManage()?`<div class="card-actions"><button type="button" class="btn small" data-edit-directory="${esc(row.directoryId)}">Edit</button><button type="button" class="btn small" data-toggle-directory="${esc(row.directoryId)}">${active?'Arsipkan':'Aktifkan'}</button></div>`:''}
    </article>`;
  }

  async function loadDirectory(requestedPage=1){
    const request=++directoryRequest;
    const filter=select('#directoryCategory');
    const selected=filter.value;
    status('#directoryStatus','Memuat kontak...');
    try{
      const result=await API.call('getDirectory',{
        search:select('#directorySearch').value,category:selected,page:requestedPage,
        includeArchived:canManage()&&select('#directoryArchived').checked
      });
      if(request!==directoryRequest)return;
      if(requestedPage>1&&!result.items.length)return loadDirectory(requestedPage-1);
      directory=result;
      filter.innerHTML=option('','Semua kategori',selected)+result.categories.map(category=>option(category,category,selected)).join('');
      select('#directoryRows').innerHTML=result.items.map(directoryCard).join('')||empty('Belum ada kontak untuk filter ini.');
      const pages=Math.max(1,Math.ceil(result.total/result.pageSize));
      status('#directoryStatus',result.total+' kontak');
      hide('#directoryPager',pages===1);
      select('#directoryPage').textContent=result.page+' / '+pages;
      select('#directoryPrev').disabled=result.page<=1;
      select('#directoryNext').disabled=result.page>=pages;
      elements('[data-edit-directory]').forEach(button=>button.onclick=()=>openContact(result.items.find(row=>row.directoryId===button.dataset.editDirectory)));
      elements('[data-toggle-directory]').forEach(button=>button.onclick=async()=>{
        const row=result.items.find(item=>item.directoryId===button.dataset.toggleDirectory);
        button.disabled=true;
        try{
          await API.call('setDirectoryActive',{directoryId:row.directoryId,active:String(row.active).toLowerCase()==='false'});
          await loadDirectory(result.page);
        }catch(error){status('#directoryStatus',error.message,'error');button.disabled=false}
      });
    }catch(error){
      if(request===directoryRequest)status('#directoryStatus',error.message,'error');
    }
  }

  function openContact(row={}){
    const categories=jsonArray(row.categories);
    const contactFields=[
      ['Perusahaan / organisasi terkait','company','text'],['Contact Person','contactPerson','text'],['Email','email','email'],
      ['Nomor kontak','phone','tel'],['Kota','city','text'],['Area layanan','coverage','text'],['Website / Portfolio','portfolioUrl','url'],
      ['Layanan / spesialisasi','services','textarea'],['Catatan','notes','textarea']
    ];
    const fields=contactFields.map(([label,name,type])=>field(label,name,type,row[name],{full:type==='textarea'})).join('');
    const categoryFields=directory.categories.map(category=>`<label><input type="checkbox" name="categories" value="${esc(category)}" ${categories.includes(category)?'checked':''}>${esc(category)}</label>`).join('');
    openModal(row.directoryId?'Edit Kontak':'Kontak Baru',`<div class="form-grid">
      ${field('Nama','name','text',row.name,{required:true})}
      ${field('Jenis','kind','select','',{required:true,options:option('Person','Individu',row.kind)+option('Organization','Organisasi',row.kind)})}
      <fieldset class="full"><legend>Kategori</legend><div class="directory-category-grid">${categoryFields}</div></fieldset>
      ${fields}
    </div>`,async(data,form)=>{
      await API.call('saveDirectory',{...data,directoryId:row.directoryId||'',categories:new FormData(form).getAll('categories')});
      await loadDirectory(row.directoryId?directory.page:1);
    });
  }

  async function importClients(){
    const button=select('#importClientsBtn');
    button.disabled=true;
    try{
      const result=await API.call('importProjectClients');
      await loadDirectory();
      toast(result.imported+' client ditambahkan');
    }catch(error){status('#directoryStatus',error.message,'error')}
    finally{button.disabled=false}
  }

  async function loadMyAttendance(){
    try{
      const result=await API.call('getMyAttendance');
      nextDirection=result.nextDirection;
      select('#attendanceNext').textContent='Aksi berikutnya: '+directionLabel(nextDirection);
      select('#saveSelfieAttendance').textContent=directionLabel(nextDirection)+' dengan Lokasi';
      select('#myAttendanceRows').innerHTML=result.records.map(record=>`<div class="card row"><div><strong>${directionLabel(record.direction)}</strong><div class="item-meta">${esc(timeLabel(record.occurredAt))}</div></div><span class="badge">${esc(methodLabel(record.method))}</span></div>`).join('')||empty('Belum ada attendance.');
    }catch(error){status('#attendanceStatus',error.message,'error')}
  }

  function stopCamera(){
    cameraGeneration++;
    if(stream)stream.getTracks().forEach(track=>track.stop());
    stream=null;
    select('#attendanceVideo').srcObject=null;
  }

  function resetCamera(){
    stopCamera();
    selfie=null;
    select('#attendancePreview').removeAttribute('src');
    hide('#attendanceCameraFrame',true);
    hide('#attendancePreview',true);
    hide('#attendanceVideo',false);
    hide('#openAttendanceCamera',false);
    hide('#captureAttendancePhoto',true);
    hide('#retakeAttendancePhoto',true);
    hide('#saveSelfieAttendance',true);
  }

  async function openCamera(){
    const button=select('#openAttendanceCamera');
    resetCamera();
    const generation=cameraGeneration;
    button.disabled=true;
    status('#attendanceStatus','Menunggu izin kamera...');
    try{
      if(!navigator.mediaDevices?.getUserMedia)throw new Error('Kamera membutuhkan browser dengan HTTPS.');
      const media=await navigator.mediaDevices.getUserMedia({video:{facingMode:'user',width:{ideal:640},height:{ideal:640}},audio:false});
      if(generation!==cameraGeneration||page!=='attendance'){
        media.getTracks().forEach(track=>track.stop());
        return;
      }
      stream=media;
      const video=select('#attendanceVideo');
      video.srcObject=stream;
      hide('#attendanceCameraFrame',false);
      await video.play().catch(()=>{});
      hide('#captureAttendancePhoto',false);
      hide('#openAttendanceCamera',true);
      status('#attendanceStatus','');
    }catch(error){
      if(generation===cameraGeneration)status('#attendanceStatus',error.name==='NotAllowedError'?'Izin kamera diperlukan untuk selfie.':error.message,'error');
    }finally{button.disabled=false}
  }

  function takePhoto(){
    const video=select('#attendanceVideo');
    if(!video.videoWidth||!video.videoHeight){
      status('#attendanceStatus','Kamera sedang bersiap. Coba lagi.','error');
      return;
    }
    const canvas=document.createElement('canvas');
    const scale=Math.min(1,640/Math.max(video.videoWidth,video.videoHeight));
    canvas.width=Math.round(video.videoWidth*scale);
    canvas.height=Math.round(video.videoHeight*scale);
    canvas.getContext('2d').drawImage(video,0,0,canvas.width,canvas.height);
    const jpeg=canvas.toDataURL('image/jpeg',0.82);
    selfie={requestId:crypto.randomUUID(),photoBase64:jpeg.split(',')[1]};
    select('#attendancePreview').src=jpeg;
    stopCamera();
    hide('#attendanceVideo',true);
    hide('#attendancePreview',false);
    hide('#captureAttendancePhoto',true);
    hide('#retakeAttendancePhoto',false);
    hide('#saveSelfieAttendance',false);
    status('#attendanceStatus','Lokasi diambil saat attendance dikirim.');
  }

  function captureLocation(){
    return new Promise((resolve,reject)=>{
      if(!navigator.geolocation)return reject(new Error('Lokasi tidak tersedia di browser ini.'));
      navigator.geolocation.getCurrentPosition(({coords})=>resolve({
        latitude:coords.latitude,longitude:coords.longitude,accuracyMeters:coords.accuracy
      }),error=>reject(new Error(error.code===1?'Izin lokasi diperlukan untuk selfie attendance.':'Lokasi belum terbaca. Coba lagi.')),
      {enableHighAccuracy:true,maximumAge:0,timeout:12000});
    });
  }

  async function submitSelfie(){
    if(!selfie||!nextDirection)return;
    const button=select('#saveSelfieAttendance');
    const retake=select('#retakeAttendancePhoto');
    const draft=selfie,direction=nextDirection;
    button.disabled=true;
    retake.disabled=true;
    status('#attendanceStatus','Mengambil lokasi dan menyimpan...');
    try{
      const location=await captureLocation();
      if(selfie!==draft)return;
      const record=await API.call('recordSelfieAttendance',{...draft,...location,direction});
      resetCamera();
      await loadMyAttendance();
      status('#attendanceStatus',directionLabel(record.direction)+' tercatat · '+timeLabel(record.occurredAt),'success');
    }catch(error){status('#attendanceStatus',error.message,'error')}
    finally{button.disabled=false;retake.disabled=false}
  }

  async function loadAttendanceEmployees(){
    try{
      const data=await API.call('getAttendanceEmployees');
      const names=new Map(data.employees.map(employee=>[String(employee.userId),employee.name]));
      const filter=select('#attendanceEmployeeFilter');
      const selected=filter.value;
      filter.innerHTML=option('','Semua karyawan',selected)+data.employees.map(employee=>option(employee.userId,employee.name,selected)).join('');
      const enroll=select('#attendanceEmployeeEnroll');
      const previouslySelected=enroll.value;
      enroll.innerHTML=option('','Pilih karyawan',previouslySelected)+data.employees.filter(employee=>employee.active).map(employee=>option(employee.userId,employee.name,previouslySelected)).join('');
      select('#activeAttendanceCards').innerHTML=data.cards.map(card=>`<div class="card row"><span>${esc(names.get(String(card.employeeId))||card.employeeId)} <span class="item-meta">${esc(card.cardId)}</span></span><button type="button" class="btn small" data-deactivate-card="${esc(card.cardId)}">Nonaktifkan</button></div>`).join('')||empty('Belum ada kartu aktif.');
      elements('[data-deactivate-card]').forEach(button=>button.onclick=async()=>{
        if(!await askConfirmation('Nonaktifkan Kartu?','Kartu ini tidak dapat digunakan untuk attendance setelah dinonaktifkan.','Nonaktifkan Kartu'))return;
        button.disabled=true;
        try{
          await API.call('deactivateAttendanceCard',{cardId:button.dataset.deactivateCard});
          await loadAttendanceEmployees();
          status('#enrollCardStatus','Kartu dinonaktifkan.','success');
        }catch(error){status('#enrollCardStatus',error.message,'error');button.disabled=false}
      });
    }catch(error){status('#enrollCardStatus',error.message,'error')}
  }

  async function loadAttendanceReport(form){
    const request=++reportRequest;
    const filters=Object.fromEntries(new FormData(form).entries());
    const button=select('#exportAttendanceBtn');
    button.disabled=true;
    reportRows=[];
    status('#attendanceReportStatus','Memuat attendance...');
    try{
      const records=await API.call('getAttendanceReport',filters);
      if(request!==reportRequest)return;
      reportRows=records;
      select('#attendanceReportRows').innerHTML=records.map(record=>{
        const hasLocation=typeof record.latitude==='number'&&typeof record.longitude==='number';
        const map=hasLocation?'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(record.latitude+','+record.longitude):'';
        const photo=webLink(record.photoUrl);
        const evidence=(photo?`<a class="link" target="_blank" rel="noopener noreferrer" href="${esc(photo)}">Buka Selfie</a>`:'')+
          (map?`<a class="link" target="_blank" rel="noopener noreferrer" href="${esc(map)}">Buka Lokasi</a><span class="item-meta">Akurasi ${Math.round(record.accuracyMeters)} m</span>`:'');
        return `<tr><td data-label="Waktu">${esc(timeLabel(record.occurredAt))}</td><td data-label="Karyawan">${esc(record.employeeName)}</td><td data-label="Aksi">${directionLabel(record.direction)}</td><td data-label="Metode">${esc(methodLabel(record.method))}</td><td data-label="Bukti"><div>${evidence||'Tidak ada'}</div></td></tr>`;
      }).join('');
      status('#attendanceReportStatus',records.length+' catatan');
      button.disabled=!records.length;
    }catch(error){
      if(request===reportRequest){
        select('#attendanceReportRows').innerHTML='';
        status('#attendanceReportStatus',error.message,'error');
      }
    }
  }

  function exportAttendance(){
    const headings=['Attendance ID','Employee ID','Employee','Date WIB','Timestamp UTC','Direction','Method','Latitude','Longitude','Accuracy m','Selfie URL','Recorded by'];
    const rows=reportRows.map(record=>[record.attendanceId,record.employeeId,record.employeeName,record.workDate,record.occurredAt,record.direction,record.method,record.latitude,record.longitude,record.accuracyMeters,record.photoUrl,record.recordedBy]);
    const cell=value=>{
      let text=String(value??'');
      if(typeof value==='string'&&/^[\t\r\n =+@-]*[=+@-]/.test(text))text="'"+text;
      return '"'+text.replace(/"/g,'""')+'"';
    };
    const contents='\uFEFF'+[headings,...rows].map(values=>values.map(cell).join(',')).join('\r\n');
    const url=URL.createObjectURL(new Blob([contents],{type:'text/csv;charset=utf-8'}));
    const link=document.createElement('a');
    link.href=url;
    link.download='DOTSIXTWOO_Attendance_'+today()+'.csv';
    link.click();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
  }

  async function enrollCard(form){
    const button=form.querySelector('button[type="submit"]');
    const scanner=form.elements.cardScan;
    const cardScan=scanner.value;
    scanner.value='';
    button.disabled=true;
    try{
      await API.call('saveAttendanceCard',{cardScan,employeeId:form.elements.employeeId.value});
      await loadAttendanceEmployees();
      status('#enrollCardStatus','Kartu terdaftar.','success');
    }catch(error){status('#enrollCardStatus',error.message,'error')}
    finally{button.disabled=false;scanner.focus()}
  }

  function enterKiosk(){
    hide('#kioskView',false);
    const form=select('#kioskScanForm'),scanner=select('#kioskCardInput'),button=select('#kioskSubmitBtn');
    let retry=null,statusTimer=null;
    scanner.focus();
    form.querySelectorAll('[name=direction]').forEach(input=>input.onchange=()=>{
      retry=null;
      scanner.value='';
      scanner.focus();
    });
    form.onsubmit=async event=>{
      event.preventDefault();
      if(button.disabled)return;
      const direction=form.elements.direction.value,cardScan=scanner.value.trim();
      if(!cardScan)return;
      if(!retry||retry.cardScan!==cardScan||retry.direction!==direction)retry={requestId:crypto.randomUUID(),direction,cardScan};
      scanner.value='';
      scanner.readOnly=true;
      button.disabled=true;
      clearTimeout(statusTimer);
      status('#kioskStatus','Memproses scan...');
      try{
        const record=await API.call('recordKioskAttendance',retry);
        status('#kioskStatus',record.employeeName+' · '+directionLabel(record.direction)+' · '+timeLabel(record.occurredAt),'success');
        retry=null;
      }catch(error){status('#kioskStatus',error.message,'error')}
      finally{
        button.disabled=false;
        scanner.readOnly=false;
        scanner.focus();
        statusTimer=setTimeout(()=>status('#kioskStatus',''),10000);
      }
    };
    select('#kioskLogoutBtn').onclick=logoutApp;
  }

  function setupUser(currentUser){
    user=currentUser;
    elements('.directory-manage').forEach(node=>node.classList.toggle('hidden',!canManage()));
    hide('#attendanceTeamPanel',!canProcess(user));
    select('#attendanceFrom').value=today();
    select('#attendanceTo').value=today();
    select('#directorySearch').oninput=()=>{
      clearTimeout(searchTimer);
      searchTimer=setTimeout(()=>loadDirectory(),220);
    };
    select('#directoryCategory').onchange=()=>loadDirectory();
    select('#directoryArchived').onchange=()=>loadDirectory();
    select('#directoryPrev').onclick=()=>loadDirectory(directory.page-1);
    select('#directoryNext').onclick=()=>loadDirectory(directory.page+1);
    select('#newDirectoryBtn').onclick=async()=>{
      if(!directory.categories.length)await loadDirectory();
      if(directory.categories.length)openContact();
    };
    select('#importClientsBtn').onclick=importClients;
    select('#attendanceRefresh').onclick=loadMyAttendance;
    select('#openAttendanceCamera').onclick=openCamera;
    select('#captureAttendancePhoto').onclick=takePhoto;
    select('#retakeAttendancePhoto').onclick=openCamera;
    select('#saveSelfieAttendance').onclick=submitSelfie;
    select('#attendanceReportForm').onsubmit=event=>{
      event.preventDefault();
      loadAttendanceReport(event.currentTarget);
    };
    select('#exportAttendanceBtn').onclick=exportAttendance;
    select('#enrollCardForm').onsubmit=event=>{
      event.preventDefault();
      enrollCard(event.currentTarget);
    };
  }

  function onPage(nextPage){
    if(page==='attendance'&&nextPage!=='attendance')resetCamera();
    page=nextPage;
    if(page==='directory')loadDirectory(directory.page);
    if(page==='attendance'){
      loadMyAttendance();
      if(canProcess(user)){
        loadAttendanceEmployees();
        loadAttendanceReport(select('#attendanceReportForm'));
      }
    }
  }

  return {isKiosk,enterKiosk,setupUser,onPage};
})();
