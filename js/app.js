const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const state={user:null,dashboard:null,projects:[],tasks:[],allTasks:[],meetings:[],budget:[],notifications:[],daily:[],users:[],alfaSchedule:[],workload:[],momUsers:[],selectedProject:null,selectedWorkload:null,projectFilter:'All',taskFilter:'All',meetingFilter:'All',scheduleFilter:'Today',scheduleMonth:null,scheduleSelectedDate:null,workloadFilter:'All'};
const esc=s=>String(s??'').replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));
const pad2=n=>String(n).padStart(2,'0');
const localDateKey=d=>`${d.getFullYear()}-${pad2(d.getMonth()+1)}-${pad2(d.getDate())}`;
const jakartaDate=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Jakarta',year:'numeric',month:'2-digit',day:'2-digit'});
const todayKey=()=>jakartaDate.format(new Date());
const dateKey=v=>{
  if(!v)return '';
  if(typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v))return v;
  const date=new Date(v);
  return isNaN(date)?'':jakartaDate.format(date);
};
const timeKey=v=>{
  if(!v)return '';
  const direct=String(v).match(/^(\d{1,2}):(\d{2})$/);
  if(direct)return pad2(direct[1])+':'+direct[2];
  const date=new Date(v);
  return isNaN(date)?'':date.toLocaleTimeString('en-GB',{timeZone:'Asia/Jakarta',hour:'2-digit',minute:'2-digit'});
};
const fmtDate=v=>{if(!v)return'-';const key=dateKey(v),m=key.match(/^(\d{4})-(\d{2})-(\d{2})$/);if(m){const d=new Date(Number(m[1]),Number(m[2])-1,Number(m[3]));return d.toLocaleDateString('id-ID',{day:'2-digit',month:'short',year:'numeric'})}return 'Tanggal tidak valid'};
const fmtTime=v=>/^\d{2}:\d{2}$/.test(timeKey(v))?timeKey(v):'-';
const safeWebUrl=value=>{try{const url=new URL(String(value||''));return ['http:','https:'].includes(url.protocol)&&!url.username&&!url.password?url.href:''}catch(error){return ''}};
const driveFolderUrl=value=>/^[a-zA-Z0-9_-]{20,}$/.test(String(value||''))?'https://drive.google.com/drive/folders/'+encodeURIComponent(value):safeWebUrl(value);
const fmtMoney=v=>'Rp '+Number(v||0).toLocaleString('id-ID');
const isOverdue=t=>!t.archivedAt&&t.deadline&&t.status!=='Completed'&&dateKey(t.deadline)<todayKey();
const roleUpper=()=>String(state.user?.role||'').trim().toUpperCase().replace(/\s+/g,'_');
const budgetNeedsAttention=b=>['AWAITING APPROVAL','ALERT','OVER BUDGET'].includes(b.budgetStatus);
const canManage=()=>['PM','PROJECT_MANAGER','ADMIN','LEADER','OWNER','CEO'].includes(roleUpper());
const canAdmin=()=>['ADMIN','LEADER','OWNER','CEO'].includes(roleUpper());
function toast(message,kind='info'){
  const item=$('#toast');
  item.textContent=message;
  item.dataset.kind=kind;
  item.classList.remove('hidden');
  clearTimeout(window.__toast);
  window.__toast=setTimeout(()=>item.classList.add('hidden'),kind==='error'?4800:2800);
}
function askConfirmation(title,description,action){
  const dialog=$('#confirmation');
  if(dialog.open)return Promise.resolve(false);
  $('#confirmationTitle').textContent=title;
  $('#confirmationText').textContent=description;
  $('#confirmAction').textContent=action;
  dialog.returnValue='cancel';
  return new Promise(resolve=>{
    dialog.addEventListener('close',()=>resolve(dialog.returnValue==='confirm'),{once:true});
    dialog.showModal();
  });
}
function closeQuickMenu(){
  $('#fabMenu')?.classList.add('hidden');
  $('#mobileFab')?.setAttribute('aria-expanded','false');
}
function empty(t){return `<div class="empty"><span class="muted">${esc(t)}</span></div>`}
function option(value,label,selected){return `<option value="${esc(value)}" ${String(value)===String(selected)?'selected':''}>${esc(label??value)}</option>`}
function projectOptions(selected=''){return state.projects.map(p=>option(p.projectId,`${p.projectName} · ${p.clientCompany||''}`,selected)).join('')}
function userOptions(selected=''){const src=state.users.length?state.users:[{name:'MIMO'},{name:'Ibnu'},{name:'Rossy'},{name:'Adel'},{name:'Nay'},{name:'Om Agung'},{name:'Eki'},{name:'Pak Alfa'}];return src.filter(u=>String(u.active)!=='false'&&!window.Operations?.isKiosk(u)).map(u=>option(u.name,u.name,selected)).join('')}
const PAGE_TITLES={home:'Overview',projects:'Projects',projectDetail:'Project Detail',tasks:'Tasks',meetings:'Meetings & MOM',more:'More',budget:'Budget',daily:'Daily Update',notifications:'Notifications',activity:'Activity Log',workload:'Workload',workloadDetail:'Personal Workload',schedule:"Alfa's Schedule",users:'Users',directory:'Directory',attendance:'Attendance'};
const detailRoutes={
  projectDetail:{list:'projects',selection:'selectedProject',id:'projectId'},
  workloadDetail:{list:'workload',selection:'selectedWorkload',id:'userId'}
};
const loadedSections=new Set();
function routeRecord(page){
  if(page==='projectDetail')return state.selectedProject?.projectId||'';
  if(page==='workloadDetail')return state.selectedWorkload?.userId||'';
  return '';
}
function storeRoute(page,replace){
  if(!window.history||!window.location)return;
  const record=routeRecord(page);
  if(window.location.hash==='#'+page&&window.history.state?.record===record)return;
  window.history[replace?'replaceState':'pushState']({page,record},'','#'+page);
}
function restoreRoute(){
  const page=window.location?.hash.slice(1)||'home';
  const record=window.history?.state?.record;
  const detail=Object.hasOwn(detailRoutes,page)?detailRoutes[page]:null;
  if(detail&&(page!=='workloadDetail'||canManage())){
    state[detail.selection]=record?state[detail.list].find(item=>String(item[detail.id])===String(record))||null:null;
    if(record&&!loadedSections.has(detail.list))return go(detail.list,true,false);
  }
  go(page,true);
}
function go(page,replace=false,writeHistory=true){
  if(!Object.hasOwn(PAGE_TITLES,page)||['budget','workload','workloadDetail'].includes(page)&&!canManage()||page==='users'&&!canAdmin())page='home';
  if(page==='projectDetail'&&!state.selectedProject)page='projects';
  if(page==='workloadDetail'&&!state.selectedWorkload)page='workload';
  if(state.user&&writeHistory)storeRoute(page,replace);
  $$('.page').forEach(x=>x.classList.toggle('active',x.dataset.page===page));
  const parentPage={projectDetail:'projects',workloadDetail:'workload'}[page]||page;
  $$('.app-nav [data-go]').forEach(control=>{
    const active=control.dataset.go===parentPage||control.closest('.bottom-nav')&&['directory','attendance','schedule','budget','workload','workloadDetail','activity','users','notifications','daily'].includes(page)&&control.dataset.go==='more';
    control.classList.toggle('active',Boolean(active));
    if(active)control.setAttribute('aria-current','page');else control.removeAttribute('aria-current');
  });
  const title=$('#currentPageTitle');if(title)title.textContent=PAGE_TITLES[page]||'DOTSIXTWOO';
  closeQuickMenu();
  window.scrollTo({top:0,behavior:'instant'});
  if(page==='notifications')renderNotifications();if(page==='activity')renderActivity();if(page==='users')renderUsers();if(page==='workload')renderWorkload();if(page==='workloadDetail')renderWorkloadDetail();if(page==='projectDetail')renderProjectDetail();
  window.Operations?.onPage(page);
  if(page==='home')revealDashboard();
}
$$('[data-go]').forEach(b=>b.onclick=()=>go(b.dataset.go));
window.addEventListener('popstate',()=>{if(state.user&&!window.Operations?.isKiosk(state.user))restoreRoute()});
function onlineState(){const off=!navigator.onLine;$('#offlineBar').classList.toggle('hidden',!off)}
window.addEventListener('online',()=>{onlineState();toast('Kembali online')});window.addEventListener('offline',onlineState);onlineState();

// MVP v2.4 — ringtone notifications without changing the existing UI.
let __audioCtx=null,__notificationsReady=false,__notifIds=new Set(),__notifTimer=null;
function unlockRingtone(){
  try{const C=window.AudioContext||window.webkitAudioContext;if(!C)return;if(!__audioCtx)__audioCtx=new C();if(__audioCtx.state==='suspended')__audioCtx.resume()}catch(e){}
}
['pointerdown','keydown','touchstart'].forEach(ev=>window.addEventListener(ev,unlockRingtone,{once:true,passive:true}));
function playRingtone(){
  try{
    unlockRingtone();if(!__audioCtx||__audioCtx.state!=='running')return;
    const now=__audioCtx.currentTime,master=__audioCtx.createGain();master.gain.setValueAtTime(.0001,now);master.gain.exponentialRampToValueAtTime(.16,now+.02);master.gain.exponentialRampToValueAtTime(.0001,now+.72);master.connect(__audioCtx.destination);
    [880,1174.66,1396.91].forEach((freq,i)=>{const o=__audioCtx.createOscillator(),g=__audioCtx.createGain(),t=now+i*.13;o.type='sine';o.frequency.setValueAtTime(freq,t);g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(.9,t+.015);g.gain.exponentialRampToValueAtTime(.0001,t+.22);o.connect(g);g.connect(master);o.start(t);o.stop(t+.24)});
    if(navigator.vibrate)navigator.vibrate([80,50,80]);
  }catch(e){}
}
function showSystemNotification(n){
  try{
    if(!n||!('Notification' in window)||Notification.permission!=='granted')return;
    const type=String(n.type||'').toUpperCase(),route=type.includes('TASK')?'tasks':((type.includes('MEETING')||type.includes('MOM')||type.includes('CALENDAR'))?'meetings':(type.includes('BUDGET')?'budget':(type.includes('PROJECT')?'projects':'notifications')));
    if(navigator.serviceWorker?.ready)navigator.serviceWorker.ready.then(reg=>reg.showNotification('DOTSIXTWOO',{body:'Buka aplikasi untuk melihat notifikasi.',icon:'./assets/icons/icon-192.png',badge:'./assets/icons/icon-192.png',tag:n.notificationId||String(Date.now()),renotify:true,silent:false,data:{route,recordId:n.recordId||'',notificationId:n.notificationId||''}})).catch(()=>{});
  }catch(e){}
}
function processIncomingNotifications(list,{silent=false}={}){
  const incoming=Array.isArray(list)?list:[];
  if(!__notificationsReady){__notifIds=new Set(incoming.map(n=>String(n.notificationId)));__notificationsReady=true;return}
  const pushSeen=window.__d2PushSeen||new Set();
  const fresh=incoming.filter(n=>!__notifIds.has(String(n.notificationId))&&!pushSeen.has(String(n.notificationId)));
  incoming.forEach(n=>__notifIds.add(String(n.notificationId)));
  if(fresh.length&&!silent){if(!(window.PushLayer&&PushLayer.isEnabled&&PushLayer.isEnabled()))playRingtone();showSystemNotification(fresh[0]);toast(fresh.length===1?(fresh[0].title||'Update baru'):`${fresh.length} update baru`)}
}
let notificationRevision=0;
let notificationRequest=null;
function syncNotificationInbox(){
  if(notificationRequest)return notificationRequest;
  if(!state.user||!navigator.onLine||document.visibilityState==='hidden'||refreshing)return Promise.resolve();
  const revision=notificationRevision,actor=state.user.userId;
  notificationRequest=API.call('getNotifications').then(list=>{
    if(revision!==notificationRevision||state.user?.userId!==actor||refreshing)return;
    processIncomingNotifications(list);
    state.notifications=list;
    $('#notifCount').textContent=list.length;
    if($('.page.active')?.dataset.page==='notifications')renderNotifications();
  }).finally(()=>{notificationRequest=null});
  return notificationRequest;
}
function startNotificationPolling(){
  clearInterval(__notifTimer);
  __notifTimer=setInterval(()=>syncNotificationInbox().catch(()=>{}),15000);
}

async function boot(){
  window.Session?.discardLegacy();
  const token=window.Session?.get();
  if(!APP_CONFIG.API_URL.startsWith('http')||!token)return;
  try{
    const user=await API.call('getCurrentUser');
    if(window.Session.get()!==token)return;
    state.user=user;
    await enterApp();
  }catch(error){
    if(window.Session.get()!==token)return;
    if(error.code==='SESSION_EXPIRED')window.Session.clear();
    $('#loginMsg').textContent=error.code==='SESSION_EXPIRED'?'Sesi berakhir. Silakan masuk kembali.':error.message;
  }
}
$('#loginForm').onsubmit=async event=>{
  event.preventDefault();
  const button=$('#loginButton'),message=$('#loginMsg'),password=$('#password');
  if(button.disabled)return;
  button.disabled=true;
  button.textContent='Memeriksa...';
  message.textContent='';
  try{
    const data=await API.call('authenticateUser',{email:$('#email').value.trim(),password:password.value});
    window.Session.set(data.token);
    password.value='';
    state.user=data.user;
    await enterApp();
  }catch(error){message.textContent=error.message}
  finally{button.disabled=false;button.textContent='Masuk'}
};
async function logoutApp(){
  try{await window.PushLayer?.signOut()}catch(error){}
  try{await API.call('logout')}catch(error){}
  window.Session.clear();
  location.reload();
}
$('#logoutBtn').onclick=logoutApp;
$('#notifBtn').onclick=()=>go('notifications');
async function enterApp(){
  $('#loginView').classList.add('hidden');
  if(window.Operations?.isKiosk(state.user)){
    window.Operations.enterKiosk(state.user);
    return;
  }
  $('#mainView').classList.remove('hidden');
  window.Operations?.setupUser(state.user);
  $('#welcomeText').textContent='Halo, '+state.user.name;
  $('#userRole').textContent=state.user.role;
  $('#sidebarUserName').textContent=state.user.name;
  $('#sidebarUserRole').textContent=state.user.role;
  const today=$('#todayLabel');if(today)today.textContent=new Date().toLocaleDateString('id-ID',{weekday:'long',day:'2-digit',month:'long',year:'numeric',timeZone:'Asia/Jakarta'});
  $('#usersMenuBtn').style.display=canAdmin()?'grid':'none';
  $('#workloadMenuBtn').style.display=canManage()?'grid':'none';
  $$('[data-go=budget]').forEach(btn=>btn.classList.toggle('hidden',!canManage()));
  $('#editProjectBtn').classList.toggle('hidden',!canManage());
  const sideWork=$('#sidebarWorkload');if(sideWork)sideWork.style.display=canManage()?'grid':'none';
  $('#newProjectBtn').style.display=canManage()?'inline-flex':'none';$('#newTaskBtn').style.display=canManage()?'inline-flex':'none';$('#newMeetingBtn').style.display=canManage()?'inline-flex':'none';$('#newBudgetBtn').style.display=canManage()?'inline-flex':'none';$('#newUserBtn').style.display=canAdmin()?'inline-flex':'none';
  $$('.manage-only').forEach(el=>el.style.display=canManage()?'block':'none');
  await refreshAll();if(state.user){restoreRoute();startNotificationPolling()}
}
let refreshing=null;
function workspaceStatus(message,retry=false){
  $('#workspaceStatusText').textContent=message;
  $('#workspaceStatus').classList.toggle('hidden',!message);
  $('#retryWorkspace').classList.toggle('hidden',!retry);
}
function refreshAll(announce=false){
  if(refreshing)return refreshing;
  const sections=[
    ['dashboard','getDashboard'],['projects','getProjects'],['tasks','getMyTasks'],
    ['meetings','getMeetings'],['notifications','getNotifications'],
    ['daily','getDailyUpdates'],['alfaSchedule','getAlfaSchedule']
  ];
  if(canManage())sections.push(['budget','getBudget'],['allTasks','getTasks'],['users','getUsers'],['workload','getWorkload']);
  const initialLoad=!state.dashboard;
  if(initialLoad){
    $('#metrics').innerHTML=Array.from({length:4},()=>'<div class="metric skeleton" aria-hidden="true"><span class="skeleton-label"></span><span class="skeleton-value"></span></div>').join('');
    workspaceStatus('Memuat data workspace...');
  }
  const button=$('#refreshBtn');
  button.disabled=true;
  button.textContent='Memuat...';
  $('#workspaceContent').setAttribute('aria-busy','true');

  const revision=notificationRevision;
  const token=window.Session?.get();
  const requests=sections.map(([,action])=>API.call(action));
  let complete=false;
  if(initialLoad){
    Promise.allSettled(requests.slice(0,5)).then(results=>{
      if(complete||window.Session?.get()!==token||results.some(result=>result.status==='rejected'&&result.reason?.code==='SESSION_EXPIRED'))return;
      results.forEach((result,index)=>{
        if(result.status==='fulfilled'&&(sections[index][0]!=='notifications'||revision===notificationRevision))state[sections[index][0]]=result.value;
      });
      renderMetrics();
      renderHomeInsights();
      bindDynamicActions();
    });
  }
  refreshing=Promise.allSettled(requests)
    .then(results=>{
      complete=true;
      const activeToken=window.Session?.get();
      if(activeToken&&activeToken!==token)return;
      const failed=[];
      results.forEach((result,index)=>{
        const [key]=sections[index];
        if(result.status==='fulfilled'){
          loadedSections.add(key);
          if(key!=='notifications'||revision===notificationRevision)state[key]=result.value;
        }
        else failed.push(result.reason);
      });
      if(failed.some(error=>error?.code==='SESSION_EXPIRED')){
        window.Session?.clear();
        clearInterval(__notifTimer);
        Object.keys(state).forEach(key=>{if(Array.isArray(state[key]))state[key]=[]});
        state.user=null;
        state.dashboard=null;
        state.selectedProject=null;
        state.selectedWorkload=null;
        loadedSections.clear();
        if($('#modal').open)$('#modal').close('expired');
        go('home',true);
        $('#mainView').classList.add('hidden');
        $('#loginView').classList.remove('hidden');
        $('#loginMsg').textContent='Sesi berakhir. Silakan masuk kembali.';
        return;
      }
      if(state.selectedProject)state.selectedProject=state.projects.find(p=>p.projectId===state.selectedProject.projectId)||null;
      if(state.selectedWorkload)state.selectedWorkload=state.workload.find(w=>w.userId===state.selectedWorkload.userId)||null;
      workspaceStatus(failed.length?'Sebagian data belum termuat. '+failed[0].message:'',!!failed.length);
      processIncomingNotifications(state.notifications);
      render();
      const detailPage=window.location?.hash.slice(1);
      if(Object.hasOwn(detailRoutes,detailPage)&&(!state[detailRoutes[detailPage].selection]||$('.page.active')?.dataset.page!==detailPage))restoreRoute();
      if(announce&&!failed.length)toast('Data terbaru dimuat');
    })
    .catch(error=>workspaceStatus(error.message,true))
    .finally(()=>{
      refreshing=null;
      button.disabled=false;
      button.textContent='Refresh';
      $('#workspaceContent').setAttribute('aria-busy','false');
    });
  return refreshing;
}
$('#retryWorkspace').onclick=()=>refreshAll(true);

const revealedPanels=new WeakSet();
let dashboardObserver;
function revealDashboard(){
  if(!window.IntersectionObserver||window.matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  if(!dashboardObserver)dashboardObserver=new IntersectionObserver(entries=>{
    entries.forEach(entry=>{
      if(!entry.isIntersecting)return;
      entry.target.classList.add('panel-revealed');
      dashboardObserver.unobserve(entry.target);
    });
  },{threshold:.12});
  $$('.page.active .dashboard-panel').forEach(panel=>{
    if(revealedPanels.has(panel))return;
    revealedPanels.add(panel);
    dashboardObserver.observe(panel);
  });
}

function render(){renderMetrics();renderHomeInsights();renderProjects();renderTasks();renderMeetings();renderBudget();renderDaily();renderSchedule();renderNotifications();renderUsers();if(canManage())renderWorkload();if(state.selectedProject)renderProjectDetail();if(state.selectedWorkload)renderWorkloadDetail();revealDashboard()}
function renderMetrics(){
  const d=state.dashboard||{};
  const leader=['LEADER','OWNER','CEO'].includes(roleUpper());
  const items=leader?
    [['Projects',d.totalProjects||0],['Meeting Today',d.todayMeetings||0],['Need Attention',(d.overdueTasks||0)+(d.blockedTasks||0)+(d.momPending||0),true],['Budget Alert',d.budgetAlerts||0,true],['Overdue',d.overdueTasks||0,true],['MOM Pending',d.momPending||0,true],['Blocked',d.blockedTasks||0,true],['Project Risk',d.atRiskProjects||0,true]]:
    [['Project',d.totalProjects||0],['My Tasks',d.myTasks||0],['Overdue',d.overdueTasks||0,true],['Meeting Today',d.todayMeetings||0],['MOM Pending',d.momPending||0,true],['Blocked',d.blockedTasks||0,true],['Budget Alert',d.budgetAlerts||0,true],['Project Risk',d.atRiskProjects||0,true]];
  $('#metrics').innerHTML=items.map((x,index)=>`<div class="metric ${index>=4?'metric-secondary':''} ${x[2]&&Number(x[1])>0?'attn':''}"><span>${esc(x[0])}</span><strong>${Number(x[1])||0}</strong></div>`).join('');
  $('#homeTasks').innerHTML=state.tasks.filter(t=>!t.archivedAt&&t.status!=='Completed').slice(0,5).map(homeTaskItem).join('')||empty('Belum ada task aktif.');
  $('#todayMeetings').innerHTML=state.meetings.filter(m=>dateKey(m.date)===todayKey()&&m.status!=='Cancelled').sort(sortMeeting).map(homeMeetingItem).join('')||empty('Tidak ada meeting hari ini.');
  $('#notifCount').textContent=state.notifications.length;
}
function homeTaskItem(t){const overdue=isOverdue(t);return `<div class="compact-item"><div><strong>${esc(t.taskName)}</strong><div class="item-meta">${esc(t.projectName||'')} · ${esc(t.pic||'')} · ${overdue?'Overdue':fmtDate(t.deadline)}</div></div><div class="compact-value">${Number(t.progress||0)}%<br><span class="badge ${overdue||t.status==='Blocked'?'yellow':''}">${overdue?'OVERDUE':esc(t.status)}</span></div></div>`}
function homeMeetingItem(m){return `<div class="timeline-item"><div class="timeline-time">${esc(fmtTime(m.startTime))}</div><div class="timeline-main"><strong>${esc(m.title)}</strong><div class="item-meta">${esc([m.projectName,m.location].filter(Boolean).join(', '))}</div><div class="item-meta">${esc(m.participants||'Belum ada participant')} · MOM ${esc(m.momStatus||'Waiting')}</div>${meetingJoinActions(m)}</div></div>`}
function renderHomeInsights(){
  const leader=['LEADER','OWNER','CEO'].includes(roleUpper()), manager=canManage();
  const roleLabel=$('#homeRoleLabel'),sub=$('#homeSubtitle');
  if(roleLabel)roleLabel.textContent=leader?'EXECUTIVE CONTROL':manager?'PROJECT CONTROL':'MY WORKSPACE';
  if(sub)sub.textContent=leader?'Keputusan, risiko, schedule, dan kondisi operasional hari ini.':manager?'Project, deadline, meeting, dan pekerjaan team yang perlu dikontrol.':'Task, meeting, dan next action yang perlu kamu selesaikan.';
  const tasks=(manager?state.allTasks:state.tasks).filter(t=>!t.archivedAt);
  const attention=[];
  tasks.filter(isOverdue).slice(0,3).forEach(t=>attention.push({title:t.taskName,meta:`${t.projectName||''} · ${t.pic||''} · deadline ${fmtDate(t.deadline)}`,type:t.status==='Blocked'?'Blocked dan overdue':'Task overdue'}));
  tasks.filter(t=>t.status==='Blocked'&&!isOverdue(t)).slice(0,2).forEach(t=>attention.push({title:t.taskName,meta:`${t.projectName||''} · ${t.pic||''}${t.blocker?' · '+t.blocker:''}`,type:'Blocked'}));
  state.meetings.filter(m=>m.momStatus==='Pending').slice(0,2).forEach(m=>attention.push({title:m.title,meta:`${m.projectName||''} · meeting ${fmtDate(m.date)}`,type:'MOM pending'}));
  if(manager)state.budget.filter(budgetNeedsAttention).slice(0,2).forEach(b=>attention.push({title:b.projectName,meta:b.budgetStatus==='AWAITING APPROVAL'?'Biaya aktual tercatat; quotation belum approved':`Budget usage ${Number(b.budgetUsagePercent||0).toFixed(0)}%`,type:b.budgetStatus}));
  const att=$('#homeAttention');if(att)att.innerHTML=attention.slice(0,6).map(a=>`<div class="attention-item"><div><strong>${esc(a.title)}</strong><div class="item-meta">${esc(a.meta)}</div></div><span class="badge yellow">${esc(a.type)}</span></div>`).join('')||empty('Tidak ada item yang membutuhkan perhatian saat ini.');
  const ac=$('#attentionCount');if(ac)ac.textContent=attention.length;
  const proj=$('#homeProjects');
  if(proj)proj.innerHTML=state.projects.filter(p=>!['Completed','Cancelled','Lose'].includes(p.projectStatus)).slice(0,5).map(p=>{
    const progress=Math.max(0,Math.min(100,Number(p.projectProgress)||0));
    const context=[p.clientCompany,p.projectStatus||p.projectType,p.pm?'PM '+p.pm:''].filter(Boolean).join(' · ');
    return `<div class="compact-item project-summary-row"><div><button type="button" data-project-summary="${esc(p.projectId)}">${esc(p.projectName)}</button><div class="item-meta">${esc(context)}</div></div><div class="compact-value">${progress}%<div class="progress" aria-hidden="true"><span style="width:${progress}%"></span></div></div></div>`;
  }).join('')||empty('Belum ada project aktif.');
  $$('[data-project-summary]').forEach(button=>button.onclick=()=>openProject(button.dataset.projectSummary));

  const sum=state.budget.reduce((a,b)=>({approved:a.approved+Number(b.approvedQuotation||0),planned:a.planned+Number(b.plannedCosting||0),actual:a.actual+Number(b.actualCosting||0)}),{approved:0,planned:0,actual:0});
  const hb=$('#homeBudget');if(hb)hb.innerHTML=[['Approved',fmtMoney(sum.approved)],['Planned',fmtMoney(sum.planned)],['Actual',fmtMoney(sum.actual)],['Remaining',fmtMoney(sum.approved-sum.actual)]].map(x=>`<div class="budget-kpi"><span>${x[0]}</span><strong>${x[1]}</strong></div>`).join('');
  const hp=$('#homeBudgetPanel');if(hp)hp.style.display=manager?'block':'none';
  const hw=$('#homeWorkloadPanel');if(hw)hw.style.display=manager?'block':'none';
  const wl=$('#homeWorkload');if(wl&&manager){const max=Math.max(1,...(state.workload||[]).map(w=>Number(w.active||0)));wl.innerHTML=(state.workload||[]).filter(w=>Number(w.active||0)>0).sort((a,b)=>Number(b.active||0)-Number(a.active||0)).slice(0,6).map(w=>`<div class="workload-mini"><strong>${esc(w.name)}</strong><div class="workload-bar"><span style="width:${Math.round(Number(w.active||0)/max*100)}%"></span></div><span class="badge ${Number(w.overdue||0)||Number(w.blocked||0)?'yellow':''}">${Number(w.active||0)} active${Number(w.overdue||0)?' · '+Number(w.overdue)+' overdue':''}</span></div>`).join('')||empty('Tidak ada task aktif.');}
}
function projectCard(p){const tasks=(canManage()?state.allTasks:state.tasks).filter(t=>t.projectId===p.projectId&&!t.archivedAt),progress=Number(p.projectProgress||0),taskCount=Number(p.taskCount||0),overdue=tasks.some(isOverdue);return `<div role="button" tabindex="0" class="card clickable project-row ${overdue?'attn':''}" data-project="${esc(p.projectId)}"><div><strong>${esc(p.projectName)}</strong><div class="item-meta">${esc(p.clientCompany||'')} · ${esc(p.brand||'')} · ${esc(p.projectType||'')}</div></div><div><span class="item-meta">PM</span><br><strong>${esc(p.pm||'-')}</strong></div><div><span class="badge ${p.projectStatus==='On Progress'||overdue?'yellow':''}">${overdue?'NEEDS ATTENTION':esc(p.projectStatus||'-')}</span></div><div><strong>${progress}%</strong><div class="progress"><span style="width:${progress}%"></span></div><span class="item-meta">${taskCount} task</span></div><div><strong>${fmtDate(p.startDate)} — ${fmtDate(p.endDate)}</strong><div class="item-meta">${esc(p.location||'')}</div></div><div class="project-mobile-extra item-meta">PM ${esc(p.pm||'-')} · ${progress}% complete · ${taskCount} task</div></div>`}
function renderProjects(){const q=($('#projectSearch').value||'').toLowerCase(), filters=['All','Upcoming Pitching','Upcoming Project','Ongoing Project','Completed'];$('#projectFilters').innerHTML=filters.map(x=>`<button class="chip ${state.projectFilter===x?'active':''}" data-project-filter="${x}">${x}</button>`).join('');$$('[data-project-filter]').forEach(b=>b.onclick=()=>{state.projectFilter=b.dataset.projectFilter;renderProjects()});let arr=state.projects.filter(p=>JSON.stringify(p).toLowerCase().includes(q));if(state.projectFilter!=='All')arr=arr.filter(p=>p.projectType===state.projectFilter||p.projectStatus===state.projectFilter);$('#projectList').innerHTML=arr.map(projectCard).join('')||empty('Project belum ada.');$$('[data-project]').forEach(card=>bindRecordCard(card,()=>openProject(card.dataset.project)))}
let projectSearchTimer;
$('#projectSearch').oninput=()=>{clearTimeout(projectSearchTimer);projectSearchTimer=setTimeout(renderProjects,150)};
let workloadSearchTimer;
$('#workloadSearch').oninput=()=>{clearTimeout(workloadSearchTimer);workloadSearchTimer=setTimeout(renderWorkload,150)};
function bindRecordCard(card,open){
  card.onclick=open;
  card.onkeydown=event=>{
    if(['Enter',' '].includes(event.key)){event.preventDefault();open()}
  };
}
function openProject(id){state.selectedProject=state.projects.find(p=>p.projectId===id)||null;if(state.selectedProject)go('projectDetail')}
function renderProjectDetail(){
  const p=state.selectedProject;if(!p)return;
  const manager=canManage(),projectTasks=(manager?state.allTasks:state.tasks).filter(t=>t.projectId===p.projectId);
  const tasks=projectTasks.filter(t=>!t.archivedAt),archived=projectTasks.filter(t=>t.archivedAt);
  const meetings=state.meetings.filter(m=>m.projectId===p.projectId),budget=state.budget.find(b=>b.projectId===p.projectId);
  $('#projectDetail').innerHTML=`
    <div class="kicker">${esc(p.projectId)} · ${esc(p.projectType)}</div>
    <h1 class="project-title">${esc(p.projectName)}</h1><div class="muted">${esc(p.clientCompany)} · ${esc(p.brand||'')}</div>
    <div class="detail-grid">
      <div class="detail-item"><small>PM</small><strong>${esc(p.pm||'-')}</strong></div>
      <div class="detail-item"><small>Status</small><strong>${esc(p.projectStatus||'-')}</strong></div>
      <div class="detail-item"><small>Timeline</small><strong>${fmtDate(p.startDate)} — ${fmtDate(p.endDate)}</strong></div>
      <div class="detail-item"><small>Progress</small><strong>${Number(p.projectProgress||0)}%</strong></div>
    </div>
    ${driveFolderUrl(p.driveFolder)?`<p><a class="link" href="${esc(driveFolderUrl(p.driveFolder))}" target="_blank" rel="noopener">Buka Google Drive Project </a></p>`:''}
    <div class="section-head"><h3>${manager?'Tasks':'My Tasks'} (${tasks.length})</h3>${manager?`<button class="btn primary small" data-add-task-project="${esc(p.projectId)}">Tambah Task</button>`:''}</div>
    <div class="stack">${tasks.map(taskCard).join('')||empty('Belum ada task.')}</div>
    ${archived.length?`<details class="task-history"><summary>Riwayat Task MOM (${archived.length})</summary><div class="stack">${archived.map(taskCard).join('')}</div></details>`:''}
    <div class="section-head"><h3>Meetings (${meetings.length})</h3>${manager?`<button class="btn primary small" data-add-meeting-project="${esc(p.projectId)}">Jadwalkan Meeting</button>`:''}</div>
    <div class="stack">${meetings.map(meetingCard).join('')||empty('Belum ada meeting.')}</div>
    ${manager?`<div class="section-head"><h3>Budget</h3><button class="btn primary small" data-budget-project="${esc(p.projectId)}">Update</button></div>${budget?budgetCard(budget):empty('Budget belum diisi.')}`:''}`;
  bindDynamicActions();
}
function taskCard(t){const overdue=isOverdue(t),prog=Math.max(0,Math.min(100,Number(t.progress||0)));return `<div class="card task-row ${overdue?'attn':''}"><div><strong>${esc(t.taskName)}</strong><div class="item-meta">${esc(t.projectName||'')}</div>${t.archivedAt&&t.latestUpdate?`<div class="item-meta"><strong>Last update:</strong> ${esc(t.latestUpdate)}</div>`:''}${t.nextAction?`<div class="task-mobile-extra item-meta"><strong>Next:</strong> ${esc(t.nextAction)}</div>`:''}${t.blocker?`<div class="task-mobile-extra summary-box"><strong>Blocker:</strong> ${esc(t.blocker)}</div>`:''}</div><div><strong>${esc(t.pic||'-')}</strong></div><div><strong>${fmtDate(t.deadline)}</strong>${overdue?'<div class="item-meta">Overdue</div>':''}</div><div><span class="badge ${overdue||t.status==='Blocked'?'yellow':''}">${overdue?'OVERDUE':esc(t.status)}</span></div><div><strong>${prog}%</strong><div class="progress"><span style="width:${prog}%"></span></div></div><div class="card-actions">${t.archivedAt?`<span class="item-meta">Diarsipkan ${fmtDate(t.archivedAt)}</span>`:`<button class="btn primary small" data-edit-task="${esc(t.taskId)}">Update</button>`}${safeWebUrl(t.fileLink)?`<a class="btn small link" href="${esc(safeWebUrl(t.fileLink))}" target="_blank" rel="noopener">Buka File</a>`:''}</div></div>`}
function renderTasks(){const filters=['All','Today','Overdue','On Progress','Waiting','Blocked','Completed'];$('#taskFilters').innerHTML=filters.map(x=>`<button class="chip ${state.taskFilter===x?'active':''}" data-task-filter="${x}">${x}</button>`).join('');$$('[data-task-filter]').forEach(b=>b.onclick=()=>{state.taskFilter=b.dataset.taskFilter;renderTasks()});let a=state.tasks.filter(t=>!t.archivedAt);if(state.taskFilter==='Overdue')a=a.filter(isOverdue);else if(state.taskFilter==='Today')a=a.filter(t=>dateKey(t.deadline)===todayKey());else if(state.taskFilter!=='All')a=a.filter(t=>t.status===state.taskFilter);$('#taskList').innerHTML=a.map(taskCard).join('')||empty('Tidak ada task.');bindDynamicActions()}
function sortMeeting(a,b){return String(dateKey(a.date)+' '+timeKey(a.startTime)).localeCompare(String(dateKey(b.date)+' '+timeKey(b.startTime)))}
function meetingJoinActions(m){
  if(m.status==='Cancelled')return '';
  const href=safeWebUrl(m.joinUrl);
  if(href)return `<div class="meeting-join-actions"><a class="btn primary small" href="${esc(href)}" target="_blank" rel="noopener noreferrer">Join Meeting</a></div>`;
  if(!m.canRefreshLink)return '';
  const label=m.conferenceStatus==='PENDING'?'Google Meet sedang dibuat':m.conferenceStatus==='NOT_CONFIGURED'?'Google Meet belum dikonfigurasi':m.conferenceStatus==='ERROR'?'Link meeting belum tersedia':'';
  return `<div class="meeting-join-actions"><button type="button" class="btn small" data-refresh-meeting-link="${esc(m.meetingId)}">Cek Link Meeting</button>${label?`<span class="item-meta">${esc(label)}</span>`:''}</div>`;
}
function meetingCard(m){const cancelled=m.status==='Cancelled',done=m.momStatus==='Done',pending=m.momStatus==='Pending';return `<div class="card meeting-card ${pending?'attn':''}"><div class="row"><div class="meeting-title-wrap"><span class="meeting-time">${esc(fmtTime(m.startTime))}</span><div><strong>${esc(m.title)}</strong><div class="muted">${esc(m.projectName)} · ${esc(m.location||'-')}</div></div></div><span class="badge ${pending?'yellow':''}">${esc(m.status||'Scheduled')}</span></div><p class="muted">${fmtDate(m.date)} · ${esc(m.participants||'Belum ada participant')}</p>${m.agenda?`<p>${esc(m.agenda)}</p>`:''}<div class="meeting-meta"><span class="badge ${pending?'yellow':''}">MOM ${esc(m.momStatus||'Waiting')}</span>${String(m.alfaRequired).toLowerCase()==='true'?'<span class="badge yellow">ALFA REQUIRED</span>':''}</div>${meetingJoinActions(m)}${canManage()&&String(m.calendarSyncStatus||'').startsWith('ERROR')?'<p class="item-meta">Sinkronisasi Google Calendar gagal.</p>':''}<div class="card-actions">${pending?(m.canStartMOM?`<button class="btn primary small" data-create-mom="${esc(m.meetingId)}">Buka MOM</button>`:m.canReadMOM?`<button class="btn small" data-view-mom="${esc(m.meetingId)}">Lihat MOM</button>`:''):done?(m.canReadMOM?`<button class="btn small" data-view-mom="${esc(m.meetingId)}">Lihat MOM</button>`:''):(!cancelled&&canManage()?`<button class="btn primary small" data-complete-meeting="${esc(m.meetingId)}">Selesaikan dan Buat MOM</button>`:'')}${canManage()&&!cancelled?`<button class="btn small" data-edit-meeting="${esc(m.meetingId)}">Edit / Reschedule</button><button class="btn small" data-cancel-meeting="${esc(m.meetingId)}">Cancel</button>`:''}</div></div>`}
function renderMeetings(){const fs=['All','Today','MOM Pending'];$('#meetingFilters').innerHTML=fs.map(x=>`<button class="chip ${state.meetingFilter===x?'active':''}" data-meeting-filter="${x}">${x}</button>`).join('');$$('[data-meeting-filter]').forEach(b=>b.onclick=()=>{state.meetingFilter=b.dataset.meetingFilter;renderMeetings()});let a=[...state.meetings].sort(sortMeeting);if(state.meetingFilter==='Today')a=a.filter(m=>dateKey(m.date)===todayKey());if(state.meetingFilter==='MOM Pending')a=a.filter(m=>m.momStatus==='Pending');$('#meetingList').innerHTML=a.map(meetingCard).join('')||empty('Belum ada meeting.');bindDynamicActions()}
function budgetCard(b){return `<div class="card ${budgetNeedsAttention(b)?'attn':''}"><div class="row"><strong>${esc(b.projectName)}</strong><span class="badge ${b.budgetStatus!=='SAFE'?'yellow':''}">${esc(b.budgetStatus)}</span></div><div class="detail-grid"><div class="detail-item"><small>Approved</small><strong>${fmtMoney(b.approvedQuotation)}</strong></div><div class="detail-item"><small>Planned</small><strong>${fmtMoney(b.plannedCosting)}</strong></div><div class="detail-item"><small>Actual</small><strong>${fmtMoney(b.actualCosting)}</strong></div><div class="detail-item"><small>Remaining</small><strong>${fmtMoney(b.remainingBudget)}</strong></div></div><div class="progress"><span style="width:${Math.min(100,Number(b.budgetUsagePercent||0))}%"></span></div><div class="muted">${Number(b.approvedQuotation)>0?`Usage ${Number(b.budgetUsagePercent||0).toFixed(1)}% · Margin ${Number(b.marginPercent||0).toFixed(1)}%`:'Approved Quotation belum tercatat'}</div>${canManage()?`<div class="card-actions"><button class="btn primary small" data-budget-project="${esc(b.projectId)}">Update Budget</button></div>`:''}</div>`}
function renderBudget(){const sum=state.budget.reduce((a,b)=>({approved:a.approved+Number(b.approvedQuotation||0),planned:a.planned+Number(b.plannedCosting||0),actual:a.actual+Number(b.actualCosting||0),alert:a.alert+(budgetNeedsAttention(b)?1:0)}),{approved:0,planned:0,actual:0,alert:0});$('#budgetSummary').innerHTML=[['Approved',fmtMoney(sum.approved)],['Planned',fmtMoney(sum.planned)],['Actual',fmtMoney(sum.actual)],['Alert',sum.alert]].map(x=>`<div class="metric ${x[0]==='Alert'&&x[1]?'attn':''}"><span>${x[0]}</span><br><strong style="font-size:18px">${x[1]}</strong></div>`).join('');$('#budgetList').innerHTML=state.budget.map(budgetCard).join('')||empty('Budget belum ada.');bindDynamicActions()}
function renderDaily(){$('#dailyList').innerHTML=state.daily.slice().reverse().slice(0,80).map(x=>`<div class="card"><div class="row"><strong>${esc(x.pic||x.createdBy)}</strong><span class="badge">${fmtDate(x.date||x.createdAt)}</span></div><div class="muted">${esc(x.projectName||x.projectId||'')} · ${esc(x.taskName||x.taskId||'')}</div><p>${esc(x.update||'')}</p>${x.nextAction?`<p><strong>Next:</strong> ${esc(x.nextAction)}</p>`:''}${x.blocker?`<div class="summary-box"><strong>Blocker:</strong> ${esc(x.blocker)}</div>`:''}</div>`).join('')||empty('Belum ada daily update.')}
function renderNotifications(){
  if(!state.user)return;
  $('#notificationList').innerHTML=state.notifications.map(n=>`<div class="card attn"><div class="row"><strong>${esc(n.title)}</strong><span class="badge">${esc(n.type)}</span></div><p>${esc(n.message)}</p><div class="card-actions"><button class="btn small" data-read-notif="${esc(n.notificationId)}">Tandai dibaca</button></div></div>`).join('')||empty('Tidak ada notifikasi baru.');
  $$('[data-read-notif]').forEach(button=>button.onclick=async()=>{
    if(button.disabled)return;
    button.disabled=true;
    try{
      await API.call('markNotificationRead',{notificationId:button.dataset.readNotif});
      notificationRevision++;
      state.notifications=state.notifications.filter(notice=>String(notice.notificationId)!==button.dataset.readNotif);
      $('#notifCount').textContent=state.notifications.length;
      renderNotifications();
    }catch(error){toast(error.message,'error')}
    finally{button.disabled=false}
  });
}
async function renderActivity(){if(!state.user)return;try{const a=await API.call('getActivityLog');$('#activityList').innerHTML=a.slice(0,100).map(x=>`<div class="card"><div class="row"><strong>${esc(x.userName||x.user)}</strong><span class="badge">${esc(x.action)}</span></div><div>${esc(x.description)}</div><span class="muted">${esc(x.timestamp)}</span></div>`).join('')||empty('Belum ada activity.')}catch(e){$('#activityList').innerHTML=empty('Activity belum bisa dimuat.')}}
function inScheduleRange(m,filter){const d=dateKey(m.date),t=todayKey();if(filter==='Today')return d===t;const base=new Date();if(filter==='Tomorrow'){base.setDate(base.getDate()+1);return d===localDateKey(base)}if(filter==='This Week'){const end=new Date();end.setDate(end.getDate()+7);return d>=t&&d<=localDateKey(end)}return true}
function monthKeyFromDateKey(key){const d=dateKey(key)||todayKey();return `${d.slice(0,7)}-01`}
function shiftMonthKey(key,delta){const base=dateKey(key)||todayKey(),y=Number(base.slice(0,4)),m=Number(base.slice(5,7));return localDateKey(new Date(y,m-1+delta,1))}
function monthLabel(key){const d=dateKey(key)||todayKey(),y=Number(d.slice(0,4)),m=Number(d.slice(5,7));return new Date(y,m-1,1).toLocaleDateString('id-ID',{month:'long',year:'numeric'})}
function longDateLabel(key){const d=dateKey(key)||todayKey(),y=Number(d.slice(0,4)),m=Number(d.slice(5,7)),day=Number(d.slice(8,10));return new Date(y,m-1,day).toLocaleDateString('id-ID',{weekday:'long',day:'2-digit',month:'long',year:'numeric'})}
function renderSchedule(){
  const schedule=(state.alfaSchedule||[]).filter(m=>String(m.status||'')!=='Cancelled').sort(sortMeeting);
  if(!state.scheduleMonth)state.scheduleMonth=monthKeyFromDateKey(todayKey());
  if(!state.scheduleSelectedDate)state.scheduleSelectedDate=todayKey();

  const monthKey=monthKeyFromDateKey(state.scheduleMonth),y=Number(monthKey.slice(0,4)),m=Number(monthKey.slice(5,7));
  const first=new Date(y,m-1,1),daysInMonth=new Date(y,m,0).getDate(),offset=(first.getDay()+6)%7;
  const total=Math.max(35,Math.ceil((offset+daysInMonth)/7)*7),gridStart=new Date(y,m-1,1-offset);
  const byDate={};schedule.forEach(item=>{const k=dateKey(item.date);if(!k)return;(byDate[k]||(byDate[k]=[])).push(item)});
  Object.keys(byDate).forEach(k=>byDate[k].sort(sortMeeting));

  const monthMeetings=schedule.filter(item=>dateKey(item.date).slice(0,7)===monthKey.slice(0,7));
  const monthLabelEl=$('#scheduleMonthLabel'),monthMetaEl=$('#scheduleMonthMeta');
  if(monthLabelEl)monthLabelEl.textContent=monthLabel(monthKey);
  if(monthMetaEl)monthMetaEl.textContent=`${monthMeetings.length} agenda · ${new Set(monthMeetings.map(x=>dateKey(x.date))).size} hari terisi`;

  const cells=[];
  for(let i=0;i<total;i++){
    const d=new Date(gridStart);d.setDate(gridStart.getDate()+i);
    const key=localDateKey(d),inMonth=d.getMonth()===(m-1),isToday=key===todayKey(),selected=key===state.scheduleSelectedDate,items=byDate[key]||[];
    const events=items.slice(0,3).map(item=>`<button class="calendar-event" type="button" data-calendar-event="${esc(item.meetingId)}" data-calendar-event-date="${esc(key)}" title="${esc(`${fmtTime(item.startTime)} ${item.title}`)}"><span class="calendar-event-time">${esc(fmtTime(item.startTime))}</span><span class="calendar-event-title">${esc(item.title)}</span></button>`).join('');
    const more=items.length>3?`<button class="calendar-more" type="button" data-calendar-date-button="${esc(key)}">${items.length-3} agenda lainnya</button>`:'';
    cells.push(`<div class="calendar-day ${inMonth?'':'outside-month'} ${isToday?'is-today':''} ${selected?'is-selected':''} ${items.length?'has-events':''}" role="gridcell" aria-selected="${selected?'true':'false'}"><button type="button" class="calendar-date-button" data-calendar-date-button="${esc(key)}" aria-label="${esc(longDateLabel(key))}"><span>${d.getDate()}</span>${items.length?`<b>${items.length}</b>`:''}</button><div class="calendar-events">${events}${more}</div></div>`);
  }
  const cal=$('#scheduleCalendar');if(cal)cal.innerHTML=cells.join('');

  const selectedItems=(byDate[state.scheduleSelectedDate]||[]).sort(sortMeeting);
  const dayTitle=$('#scheduleDayTitle'),dayCount=$('#scheduleDayCount'),dayAgenda=$('#scheduleDayAgenda');
  if(dayTitle)dayTitle.textContent=longDateLabel(state.scheduleSelectedDate);
  if(dayCount)dayCount.textContent=selectedItems.length;
  if(dayAgenda)dayAgenda.innerHTML=selectedItems.map(meetingCard).join('')||empty('Tidak ada agenda Pak Alfa di tanggal ini.');

  const prev=$('#schedulePrevMonth'),next=$('#scheduleNextMonth'),today=$('#scheduleToday');
  if(prev)prev.onclick=()=>{state.scheduleMonth=shiftMonthKey(monthKey,-1);state.scheduleSelectedDate=state.scheduleMonth;renderSchedule()};
  if(next)next.onclick=()=>{state.scheduleMonth=shiftMonthKey(monthKey,1);state.scheduleSelectedDate=state.scheduleMonth;renderSchedule()};
  if(today)today.onclick=()=>{state.scheduleMonth=monthKeyFromDateKey(todayKey());state.scheduleSelectedDate=todayKey();renderSchedule()};
  $$('[data-calendar-date-button]').forEach(b=>b.onclick=()=>{state.scheduleSelectedDate=b.dataset.calendarDateButton;const pickedMonth=monthKeyFromDateKey(state.scheduleSelectedDate);if(pickedMonth!==monthKey)state.scheduleMonth=pickedMonth;renderSchedule()});
  $$('[data-calendar-event]').forEach(b=>b.onclick=e=>{e.stopPropagation();state.scheduleSelectedDate=b.dataset.calendarEventDate;renderSchedule();setTimeout(()=>$('#scheduleDayAgenda')?.scrollIntoView({behavior:'smooth',block:'start'}),0)});
  bindDynamicActions();
}

function workloadStatusLabel(w){
  if(Number(w.blocked||0)>0)return 'BLOCKED';
  if(Number(w.overdue||0)>0)return 'OVERDUE';
  if(Number(w.active||0)>0)return 'ACTIVE';
  return 'CLEAR';
}
function workloadCard(w){
  const attn=Number(w.overdue||0)>0||Number(w.blocked||0)>0;
  return `<div role="button" tabindex="0" class="card clickable workload-card ${attn?'attn':''}" data-workload-user="${esc(w.userId)}">
    <div class="row">
      <div><strong>${esc(w.name)}</strong><div class="muted">${esc(w.role||'-')}</div></div>
      <span class="badge ${attn?'yellow':''}">${workloadStatusLabel(w)}</span>
    </div>
    <div class="workload-count"><strong>${Number(w.active||0)}</strong><span>active tasks</span></div>
    <div class="workload-stats">
      <span><b>${Number(w.notStarted||0)}</b> Not Started</span>
      <span><b>${Number(w.onProgress||0)}</b> On Progress</span>
      <span><b>${Number(w.waiting||0)}</b> Waiting</span>
      <span><b>${Number(w.blocked||0)}</b> Blocked</span>
      <span><b>${Number(w.overdue||0)}</b> Overdue</span>
    </div>
  </div>`;
}
function renderWorkload(){
  if(!canManage())return;
  const rows=state.workload||[];
  const active=rows.reduce((a,w)=>a+Number(w.active||0),0);
  const overdue=rows.reduce((a,w)=>a+Number(w.overdue||0),0);
  const blocked=rows.reduce((a,w)=>a+Number(w.blocked||0),0);
  const people=rows.filter(w=>Number(w.active||0)>0).length;
  $('#workloadSummary').innerHTML=[
    ['Active Tasks',active],
    ['People Active',people],
    ['Overdue',overdue,true],
    ['Blocked',blocked,true]
  ].map(x=>`<div class="metric ${x[2]&&x[1]>0?'attn':''}"><span>${x[0]}</span><br><strong>${x[1]}</strong></div>`).join('');
  const filters=['All','Has Active','Overdue','Blocked','Clear'];
  $('#workloadFilters').innerHTML=filters.map(x=>`<button class="chip ${state.workloadFilter===x?'active':''}" data-workload-filter="${x}">${x}</button>`).join('');
  $$('[data-workload-filter]').forEach(b=>b.onclick=()=>{state.workloadFilter=b.dataset.workloadFilter;renderWorkload()});
  const q=($('#workloadSearch')?.value||'').toLowerCase();
  let arr=[...rows];
  if(state.workloadFilter==='Has Active')arr=arr.filter(w=>Number(w.active||0)>0);
  if(state.workloadFilter==='Overdue')arr=arr.filter(w=>Number(w.overdue||0)>0);
  if(state.workloadFilter==='Blocked')arr=arr.filter(w=>Number(w.blocked||0)>0);
  if(state.workloadFilter==='Clear')arr=arr.filter(w=>Number(w.active||0)===0);
  if(q)arr=arr.filter(w=>(String(w.name)+' '+String(w.role)).toLowerCase().includes(q));
  arr.sort((a,b)=>Number(b.active||0)-Number(a.active||0)||String(a.name).localeCompare(String(b.name)));
  $('#workloadList').innerHTML=arr.map(workloadCard).join('')||empty('Tidak ada data workload.');
  $$('[data-workload-user]').forEach(card=>bindRecordCard(card,()=>openWorkload(card.dataset.workloadUser)));
}
function openWorkload(userId){
  state.selectedWorkload=(state.workload||[]).find(w=>String(w.userId)===String(userId))||null;
  if(state.selectedWorkload)go('workloadDetail')
}
function renderWorkloadDetail(){
  const w=state.selectedWorkload;if(!w)return;
  const tasks=(w.tasks||[]);
  const overdue=tasks.filter(t=>t.overdue);
  const blocked=tasks.filter(t=>t.status==='Blocked');
  $('#workloadDetail').innerHTML=`
    <div class="kicker">PERSONAL WORKLOAD</div>
    <h1 class="project-title">${esc(w.name)}</h1>
    <div class="muted">${esc(w.role||'-')}</div>
    <div class="detail-grid">
      <div class="detail-item"><small>Active</small><strong>${Number(w.active||0)}</strong></div>
      <div class="detail-item"><small>On Progress</small><strong>${Number(w.onProgress||0)}</strong></div>
      <div class="detail-item"><small>Overdue</small><strong>${Number(w.overdue||0)}</strong></div>
      <div class="detail-item"><small>Blocked</small><strong>${Number(w.blocked||0)}</strong></div>
    </div>
    ${overdue.length?`<div class="summary-box"><strong>${overdue.length} task overdue.</strong><br><span>Perlu follow up deadline.</span></div>`:''}
    ${blocked.length?`<div class="summary-box" style="margin-top:10px"><strong>${blocked.length} task blocked.</strong><br><span>Cek blocker dan next action.</span></div>`:''}
    <div class="section-head"><h3>Active Tasks</h3><span class="badge">${tasks.length}</span></div>
    <div class="stack">${tasks.map(t=>taskCard(t)).join('')||empty('Tidak ada task aktif.')}</div>`;
  bindDynamicActions();
}

function renderUsers(){if(!canAdmin())return;$('#userList').innerHTML=state.users.map(u=>`<div class="card"><div class="row"><div><strong>${esc(u.name)}</strong><div class="muted">${esc(u.email)}</div></div><span class="badge">${esc(u.role)}</span></div><div class="muted">${String(u.active)==='false'?'Inactive':'Active'}${u.phone?' · '+esc(u.phone):''}</div></div>`).join('')||empty('Belum ada users.')}
function openModal(title,html,onSave){
  const dialog=$('#modal'),form=$('#modalForm'),save=$('#modalSave'),feedback=$('#modalFeedback');
  $('#modalTitle').textContent=title;
  $('#modalBody').innerHTML=html;
  dialog.classList.remove('mom-dialog');
  save.style.display='';
  save.disabled=false;
  save.textContent='Simpan';
  feedback.textContent='';
  form.reset();
  dialog.showModal();
  $$('[data-modal-close]').forEach(button=>button.onclick=()=>{if(!save.disabled)dialog.close('cancel')});
  dialog.oncancel=event=>{if(save.disabled)event.preventDefault()};
  form.onsubmit=async event=>{
    event.preventDefault();
    if(save.disabled||save.style.display==='none')return;
    const data=Object.fromEntries(new FormData(event.target).entries());
    save.disabled=true;
    save.textContent='Menyimpan...';
    feedback.textContent='';
    form.setAttribute('aria-busy','true');
    try{
      const result=await onSave(data,event.target);
      dialog.close('saved');
      toast(String(result?.calendarSyncStatus||'').startsWith('ERROR')?'Meeting tersimpan. Sinkronisasi Calendar gagal.':'Tersimpan');
      playRingtone();
      await refreshAll();
    }catch(error){
      feedback.textContent=error.message;
      feedback.scrollIntoView({block:'nearest'});
    }finally{
      save.disabled=false;
      save.textContent='Simpan';
      form.setAttribute('aria-busy','false');
    }
  };
}
function field(label,name,type='text',value='',opts={}){if(type==='select')return `<label class="${opts.full?'full':''}">${label}<select name="${name}" ${opts.required?'required':''}>${opts.options}</select></label>`;if(type==='textarea')return `<label class="${opts.full?'full':''}">${label}<textarea name="${name}" ${opts.required?'required':''}>${esc(value)}</textarea></label>`;return `<label class="${opts.full?'full':''}">${label}<input name="${name}" type="${type}" value="${esc(value)}" ${opts.required?'required':''}></label>`}
function projectForm(p={}){return `<div class="form-grid">${field('Project Name','projectName','text',p.projectName,{required:true})}${field('Client / Company','clientCompany','text',p.clientCompany,{required:true})}${field('Brand','brand','text',p.brand)}${field('Client PIC','clientPic','text',p.clientPic)}${field('Client Contact','clientContact','text',p.clientContact)}${field('PM','pm','select','',{options:userOptions(p.pm)})}${field('Project Type','projectType','select','',{options:['Upcoming Pitching','Upcoming Project','Ongoing Project','Completed','Cancelled'].map(x=>option(x,x,p.projectType)).join('')})}${field('Status','projectStatus','select','',{options:['New','On Progress','Waiting Client','Won','Lose','Completed','Cancelled'].map(x=>option(x,x,p.projectStatus)).join('')})}${field('Start Date','startDate','date',dateKey(p.startDate))}${field('End Date','endDate','date',dateKey(p.endDate))}${field('Location','location','text',p.location)}${field('Drive Link','driveFolder','url',p.driveFolder,{full:true})}${field('Description','description','textarea',p.description,{full:true})}</div>`}
function taskAssigneeOptions(task){
  const people=state.users.filter(user=>String(user.active).toLowerCase()!=='false'&&!window.Operations?.isKiosk(user));
  const normalize=value=>String(value||'').trim().toLowerCase();
  const names=state.users.filter(user=>task.pic&&normalize(user.name)===normalize(task.pic));
  const current=task.picUserId?task.picUserId:task.picEmail?
    people.find(user=>normalize(user.email)===normalize(task.picEmail))?.userId:
    names.length===1?names[0].userId:'';
  const selected=people.some(user=>String(user.userId)===String(current))?current:'';
  const placeholder=task.taskId?'Pertahankan PIC saat ini'+(task.pic?' ('+task.pic+')':''):'Pilih PIC';
  return option('',placeholder,selected)+people.map(user=>{
    const shared=people.filter(other=>other.name===user.name).length>1;
    return option(user.userId,shared?user.name+' ('+user.email+')':user.name,selected);
  }).join('');
}
function taskForm(t={},projectId=''){
  const manager=canManage(),editableAssignment=manager&&!t.momId;
  const assignment=editableAssignment?
    field('Project','projectId','select','',{required:true,options:projectOptions(t.projectId||projectId)})+
    field('Task','taskName','text',t.taskName,{required:true})+
    field('PIC','picUserId','select','',{required:!t.taskId,options:taskAssigneeOptions(t)})+
    field('Deadline','deadline','date',dateKey(t.deadline),{required:true}):
    `<div class="full"><strong>${esc(t.taskName||'')}</strong><div class="item-meta">${esc(t.projectName||'')} · ${esc(t.pic||'')} · ${esc(fmtDate(t.deadline))}</div></div>`;
  return `<div class="form-grid">${assignment}
    ${field('Status','status','select','',{options:['Not Started','On Progress','Waiting','Completed','Blocked'].map(x=>option(x,x,t.status||'Not Started')).join('')})}
    ${manager?field('Priority','priority','select','',{options:['Low','Medium','High','Urgent'].map(x=>option(x,x,t.priority||'Medium')).join('')}):''}
    ${field('Progress %','progress','number',t.progress||0)}
    ${field('File Link','fileLink','url',t.fileLink)}
    ${field('Latest Update','latestUpdate','textarea',t.latestUpdate,{full:true})}
    ${field('Next Action','nextAction','textarea',t.nextAction,{full:true})}
    ${field('Blocker','blocker','textarea',t.blocker,{full:true})}
    ${manager?field('Description','description','textarea',t.description,{full:true}):t.description?`<div class="full"><strong>Description</strong><p>${esc(t.description)}</p></div>`:''}</div>`;
}
function selectedParticipantIds(m={}){try{const x=JSON.parse(m.participantIds||'[]');if(Array.isArray(x)&&x.length)return x.map(String)}catch(e){}const names=String(m.participants||'').split(',').map(x=>x.trim().toLowerCase()).filter(Boolean);return state.users.filter(u=>names.includes(String(u.name).toLowerCase())).map(u=>String(u.userId))}
function participantChecklist(m={}){const selected=selectedParticipantIds(m);const src=state.users.length?state.users:[{userId:'MIMO',name:'MIMO'},{userId:'IBNU',name:'Ibnu'},{userId:'ROSSY',name:'Rossy'},{userId:'ADEL',name:'Adel'},{userId:'NAY',name:'Nay'},{userId:'AGUNG',name:'Om Agung'},{userId:'EKI',name:'Eki'},{userId:'ALFA',name:'Pak Alfa'}];return `<div class="full"><div class="field-title">Participants</div><div class="participant-grid">${src.filter(u=>String(u.active)!=='false'&&!window.Operations?.isKiosk(u)).map(u=>`<label class="check-card"><input type="checkbox" name="participantIds" value="${esc(u.userId)}" ${selected.includes(String(u.userId))?'checked':''}><span>${esc(u.name)}</span></label>`).join('')}</div></div>`}
function meetingForm(m={},projectId=''){return `<div class="form-grid">${field('Project','projectId','select','',{required:true,options:projectOptions(m.projectId||projectId)})}${field('Title','title','text',m.title,{required:true})}${field('Date','date','date',dateKey(m.date),{required:true})}${field('Start','startTime','time',timeKey(m.startTime),{required:true})}${field('End','endTime','time',timeKey(m.endTime))}${field('Location','location','text',m.location)}${field('Meeting Link','meetingLink','url',m.meetingLink,{full:true})}<label class="toggle-card full"><input type="checkbox" name="autoMeet" ${String(m.autoMeet).toLowerCase()==='true'?'checked':''}><span><strong>Buat Google Meet otomatis</strong><small>Dipakai saat Meeting Link kosong dan Calendar service aktif.</small></span></label>${field('Meeting Type','meetingType','select','',{options:['Internal','Client','Vendor','Survey','Briefing','Review','Other'].map(x=>option(x,x,m.meetingType)).join('')})}${field('Status','status','select','',{options:['Scheduled','Rescheduled','Completed','Cancelled'].map(x=>option(x,x,m.status||'Scheduled')).join('')})}<label class="toggle-card full"><input type="checkbox" name="alfaRequired" ${String(m.alfaRequired).toLowerCase()==='true'?'checked':''}><span><strong>Pak Alfa Required</strong><small>Aktifkan agar meeting otomatis masuk ke Alfa's Schedule.</small></span></label>${participantChecklist(m)}${field('Agenda','agenda','textarea',m.agenda,{full:true})}</div>`}
function meetingPayload(data,form){const ids=[...form.querySelectorAll('input[name="participantIds"]:checked')].map(x=>x.value);return {...data,participants:'',participantIds:JSON.stringify(ids),autoMeet:!!form.querySelector('input[name="autoMeet"]')?.checked,alfaRequired:!!form.querySelector('input[name="alfaRequired"]')?.checked}}
function bindAlfaToggle(){setTimeout(()=>{const toggle=document.querySelector('input[name="alfaRequired"]');if(!toggle)return;toggle.onchange=()=>{if(!toggle.checked)return;const alfa=state.users.find(u=>String(u.name||'').toLowerCase().includes('alfa')||String(u.role||'').toUpperCase().includes('LEADER'));if(alfa){const cb=document.querySelector(`input[name="participantIds"][value="${CSS.escape(String(alfa.userId))}"]`);if(cb)cb.checked=true}}},0)}
function budgetForm(b={},projectId=''){return `<div class="form-grid">${field('Project','projectId','select','',{required:true,options:projectOptions(b.projectId||projectId)})}${field('Approved Quotation','approvedQuotation','number',b.approvedQuotation||0,{required:true})}${field('Planned Costing','plannedCosting','number',b.plannedCosting||0,{required:true})}${field('Actual Costing','actualCosting','number',b.actualCosting||0,{required:true})}</div>`}
function jsonArray(v){try{const x=JSON.parse(v||'[]');return Array.isArray(x)?x:[]}catch(e){return[]}}
function momPairs(mom={}){const rows=jsonArray(mom.discussionDecisionJson).filter(x=>x&&(x.discussion||x.decision));if(rows.length)return rows;return[{discussion:mom.discussion||'',decision:mom.decision||''}]}
function actionPicIds(action={}){
  const ids=jsonArray(action.picIds).map(String);
  if(ids.length)return ids;
  const names=String(action.pics||action.pic||'').split(',').map(x=>x.trim().toLowerCase()).filter(Boolean);
  return state.momUsers.filter(u=>names.includes(String(u.name||'').toLowerCase())).map(u=>String(u.userId));
}
function momPicPicker(i,selected=[]){
  const choices=state.momUsers.map(u=>{
    const id=String(u.userId);
    return `<label class="check-card compact"><input type="checkbox" name="action_pic_${i}" value="${esc(id)}" ${selected.includes(id)?'checked':''}><span>${esc(u.name)}</span></label>`;
  }).join('');
  return `<div class="mom-pic-field"><span class="field-title">PIC</span><div class="mom-pic-grid">${choices}</div></div>`;
}
function momPairRow(i,pair={},canRemove=true){return `<div class="mom-pair-row" data-mom-pair="${i}"><label>Discussion<textarea name="discussion_${i}" placeholder="Pembahasan / poin diskusi">${esc(pair.discussion||'')}</textarea></label><label>Decision<textarea name="decision_${i}" placeholder="Keputusan / hasil pembahasan">${esc(pair.decision||'')}</textarea></label>${canRemove?'<button type="button" class="btn small mom-row-remove" data-remove-pair aria-label="Hapus Discussion & Decision">Hapus</button>':''}</div>`}
function momActionRow(i,action={}){const selected=actionPicIds(action);return `<div class="mom-action-row" data-action-index="${i}" data-action-id="${esc(action.actionId||'')}"><label class="mom-action-name">Action<input name="action_${i}" value="${esc(action.actionItem||'')}" placeholder="Contoh: Submit revised quotation"></label>${momPicPicker(i,selected)}<label>Deadline<input name="deadline_${i}" type="date" value="${esc(dateKey(action.deadline))}"></label><button type="button" class="btn small mom-row-remove" data-remove-action aria-label="Hapus Action">Hapus</button></div>`}
function momLinkRow(i){return `<div class="mom-file-input-row" data-new-link="${i}"><label>Nama File / Link<input name="mom_link_name_${i}" placeholder="Contoh: MOM Final / Google Drive"></label><label>File Link<input type="url" name="mom_link_${i}" placeholder="https://..."></label><button type="button" class="btn small mom-row-remove" data-remove-file-row>Hapus</button></div>`}
function momUploadRow(i){return `<div class="mom-file-input-row" data-new-upload="${i}"><label class="full">Upload File <span class="field-hint">maks. 8 MB per file</span><input type="file" name="mom_upload_${i}" accept=".pdf,.png,.jpg,.jpeg,.gif,.webp,.zip,.docx,.xlsx,.pptx,.doc,.xls,.ppt,.txt,.csv,.md,.mp4,.mov,.wav,.mp3" multiple></label><button type="button" class="btn small mom-row-remove" data-remove-file-row>Hapus</button></div>`}
const momFileUrl=safeWebUrl;
function existingMomFileRow(f){return `<div class="mom-existing-file" data-mom-file-id="${esc(f.momFileId||'')}" data-deleted="false"><div><strong>${esc(f.name||'File MOM')}</strong><div class="item-meta">${esc(f.sourceType||'LINK')}${f.size?` · ${Math.max(1,Math.round(Number(f.size)/1024))} KB`:''}${f.legacy?' · legacy':''}</div>${momFileUrl(f.link)?`<a class="link" target="_blank" rel="noopener" href="${esc(momFileUrl(f.link))}">Buka file </a>`:'<span class="item-meta">Link tidak valid</span>'}</div>${f.momFileId?'<button type="button" class="btn small" data-mark-file-delete>Hapus</button>':''}</div>`}
function fileToBase64(file){return new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(String(r.result||'').split(',')[1]||'');r.onerror=()=>reject(new Error('Gagal membaca file '+file.name));r.readAsDataURL(file)})}
function bindMOMEditorControls(){let pairSeq=$$('#momPairRows .mom-pair-row').length,actionSeq=$$('#actionRows .mom-action-row').length,fileSeq=$$('#newMomFiles .mom-file-input-row').length;const pairBtn=$('#addDiscussionDecisionBtn');if(pairBtn)pairBtn.onclick=()=>{$('#momPairRows').insertAdjacentHTML('beforeend',momPairRow(pairSeq++,{},true));bindMOMEditorControls()};const actionBtn=$('#addActionBtn');if(actionBtn)actionBtn.onclick=()=>{$('#actionRows').insertAdjacentHTML('beforeend',momActionRow(actionSeq++,{}));bindMOMEditorControls()};const linkBtn=$('#addMomLinkBtn');if(linkBtn)linkBtn.onclick=()=>{$('#newMomFiles').insertAdjacentHTML('beforeend',momLinkRow(fileSeq++));bindMOMEditorControls()};const uploadBtn=$('#addMomUploadBtn');if(uploadBtn)uploadBtn.onclick=()=>{$('#newMomFiles').insertAdjacentHTML('beforeend',momUploadRow(fileSeq++));bindMOMEditorControls()};$$('[data-remove-pair]').forEach(b=>b.onclick=()=>{const rows=$$('#momPairRows .mom-pair-row');if(rows.length<=1){rows[0]?.querySelectorAll('textarea').forEach(x=>x.value='');return}b.closest('.mom-pair-row')?.remove()});$$('[data-remove-action]').forEach(b=>b.onclick=()=>b.closest('.mom-action-row')?.remove());$$('[data-remove-file-row]').forEach(b=>b.onclick=()=>b.closest('.mom-file-input-row')?.remove());$$('[data-mark-file-delete]').forEach(b=>b.onclick=()=>{const row=b.closest('.mom-existing-file');row.dataset.deleted='true';row.classList.add('marked-delete');b.textContent='Akan dihapus'})}
function editorRowId(row){
  if(!row.dataset.clientId)row.dataset.clientId=crypto.randomUUID();
  return row.dataset.clientId;
}

function readMOMForm(form,detail){
  const pairs=$$('#momPairRows .mom-pair-row').map(row=>({
    discussion:row.querySelector('textarea[name^="discussion_"]').value.trim(),
    decision:row.querySelector('textarea[name^="decision_"]').value.trim()
  })).filter(pair=>pair.discussion||pair.decision);
  if(!pairs.length)throw new Error('Minimal satu Discussion / Decision wajib diisi');
  const actions=[];
  for(const row of $$('#actionRows .mom-action-row')){
    const actionItem=row.querySelector('input[name^="action_"]').value.trim();
    const picIds=[...row.querySelectorAll('input[name^="action_pic_"]:checked')].map(input=>input.value);
    const deadline=row.querySelector('input[type="date"]').value;
    if(!actionItem&&!picIds.length&&!deadline)continue;
    if(!actionItem||!picIds.length)throw new Error('Setiap Action wajib berisi nama dan minimal satu PIC');
    const actionId=row.dataset.actionId||'';
    actions.push({actionId,clientId:actionId?'':editorRowId(row),actionItem,picIds,deadline});
  }
  const links=[];
  for(const row of $$('#newMomFiles [data-new-link]')){
    const link=row.querySelector('input[type="url"]').value.trim(),name=row.querySelector('input[type="text"],input:not([type])').value.trim();
    if(link)links.push({link,name,clientId:editorRowId(row)});
    else if(name)throw new Error('Lengkapi URL lampiran atau hapus baris link');
  }
  const uploads=[];
  for(const row of $$('#newMomFiles [data-new-upload]')){
    const files=[...row.querySelector('input[type="file"]').files];
    const keys=JSON.stringify(files.map(file=>[file.name,file.size,file.type,file.lastModified]));
    if(row.dataset.fileSelection!==keys){
      row.dataset.fileSelection=keys;
      row.dataset.uploadIds=JSON.stringify(files.map(()=>crypto.randomUUID()));
    }
    const ids=jsonArray(row.dataset.uploadIds);
    files.forEach((file,index)=>{
      if(!/\.(pdf|png|jpe?g|gif|webp|zip|docx?|xlsx?|pptx?|txt|csv|md|mp4|mov|wav|mp3)$/i.test(file.name))throw new Error('Format lampiran '+file.name+' tidak didukung');
      if(!file.size)throw new Error(`${file.name} kosong`);
      if(file.size>8*1024*1024)throw new Error(`${file.name} lebih dari 8 MB`);
      uploads.push({file,id:ids[index]});
    });
  }
  const removedActions=(detail?.actions||[]).filter(old=>!actions.some(a=>a.actionId===String(old.actionId))).map(a=>a.actionId);
  const removedFiles=$$('.mom-existing-file[data-deleted="true"]').map(row=>row.dataset.momFileId);
  return {
    discussionDecisionJson:JSON.stringify(pairs),
    clientRequest:form.querySelector('[name="clientRequest"]').value,
    plan:{actions,links,uploadIds:uploads.map(u=>u.id),removedActions,removedFiles},
    uploads
  };
}

async function saveMOMEditor(meeting,detail,form){
  const draft=readMOMForm(form,detail);
  const saveId=editorRowId(form);
  const started=await API.call('beginMOMSave',{
    meetingId:meeting.meetingId,previousSaveId:detail?.mom?.workspaceSaveId||'',saveId,
    discussionDecisionJson:draft.discussionDecisionJson,clientRequest:draft.clientRequest,...draft.plan
  });
  if(started.saved)return;
  for(const {file,id} of draft.uploads){
    const base64=await fileToBase64(file);
    await API.call('uploadMOMFile',{momId:started.momId,saveId,clientId:id,fileName:file.name,mimeType:file.type||'application/octet-stream',base64});
  }
  return API.call('finishMOMSave',{momId:started.momId,saveId,edited:!!detail?.mom,...draft.plan});
}

async function startMOMEditor(meeting,detail){
  try{
    if(detail===undefined)detail=await API.call('getMOMDetail',{meetingId:meeting.meetingId});
    if(detail?.mom&&!detail.canEdit)throw new Error('Tidak memiliki akses mengubah MOM');
    state.momUsers=await API.call('getMOMPics',{meetingId:meeting.meetingId});
    openMOM(meeting,detail);
  }catch(error){toast(error.message,'error')}
}
function openMOM(meeting,detail=null){delete $('#modalForm').dataset.clientId;const pairs=detail?.mom?momPairs(detail.mom):[{discussion:'',decision:''}],actions=detail?.actions?.length?detail.actions:[{}],files=detail?.files||[];const html=`<div class="mom-editor"><div class="section-head mom-section-head"><div><h3>Discussion & Decision</h3><span class="muted">Satu pembahasan dan keputusan dalam satu baris.</span></div><button type="button" id="addDiscussionDecisionBtn" class="btn primary small">Tambah Discussion & Decision</button></div><div id="momPairRows" class="mom-pair-list">${pairs.map((x,i)=>momPairRow(i,x,i>0)).join('')}</div><div class="mom-client-request">${field('Client Request','clientRequest','textarea',detail?.mom?.clientRequest||'',{full:true})}</div><hr class="hr"><div class="section-head mom-section-head"><div><h3>MOM / File</h3><span class="muted">Tambahkan beberapa link dan/atau upload file.</span></div><div class="mom-section-actions"><button type="button" id="addMomLinkBtn" class="btn small">Tambah Link</button><button type="button" id="addMomUploadBtn" class="btn primary small">Upload File</button></div></div><div id="existingMomFiles" class="mom-file-list">${files.map(existingMomFileRow).join('')}</div><div id="newMomFiles" class="mom-file-list">${detail?'':momLinkRow(0)+momUploadRow(1)}</div><hr class="hr"><div class="section-head mom-section-head"><div><h3>Action Items</h3><span class="muted">Satu action dapat memiliki beberapa PIC.</span></div><button type="button" id="addActionBtn" class="btn primary small">Tambah Action</button></div><div id="actionRows" class="mom-action-list">${actions.map((x,i)=>momActionRow(i,x)).join('')}</div></div>`;openModal((detail?'Edit MOM · ':'MOM · ')+meeting.title,html,(data,form)=>saveMOMEditor(meeting,detail,form));$('#modal').classList.add('mom-dialog');setTimeout(bindMOMEditorControls,0)}
async function viewMOM(meetingId){try{const detail=await API.call('getMOMDetail',{meetingId});if(!detail?.mom)return toast('MOM belum ditemukan','error');const mom=detail.mom,meeting=state.meetings.find(x=>String(x.meetingId)===String(meetingId))||{meetingId,title:mom.projectName||'Meeting'},pairs=momPairs(mom);const canEdit=detail.canEdit;const html=`<div class="mom-view"><div class="mom-meta-strip"><span>${esc(mom.projectName||'-')}</span><span>${fmtDate(mom.meetingDate)}</span><span>${esc(mom.participants||'-')}</span></div><div class="mom-view-section"><div class="section-head"><h3>Discussion & Decision</h3><span class="badge">${pairs.length}</span></div><div class="mom-pair-list readonly">${pairs.map((p,i)=>`<div class="mom-pair-row view"><div><span class="field-title">Discussion ${pairs.length>1?i+1:''}</span><p>${esc(p.discussion||'-')}</p></div><div><span class="field-title">Decision ${pairs.length>1?i+1:''}</span><p>${esc(p.decision||'-')}</p></div></div>`).join('')}</div></div><div class="mom-view-section"><span class="field-title">Client Request</span><p>${esc(mom.clientRequest||'-')}</p></div><div class="mom-view-section"><div class="section-head"><h3>MOM / File</h3><span class="badge">${detail.files?.length||0}</span></div><div class="mom-file-list">${detail.files?.length?detail.files.map(f=>momFileUrl(f.link)?
    `<a class="mom-file-card" target="_blank" rel="noopener" href="${esc(momFileUrl(f.link))}"><strong>${esc(f.name||'File MOM')}</strong><span>${esc(f.sourceType||'LINK')} · Buka </span></a>`:
    `<div class="mom-file-card"><strong>${esc(f.name||'File MOM')}</strong><span>Link tidak valid</span></div>`).join(''):empty('Belum ada file / link.')}</div></div><div class="mom-view-section"><div class="section-head"><h3>Action Items</h3><span class="badge">${detail.actions?.length||0}</span></div><div class="mom-action-summary">${detail.actions?.length?detail.actions.map(a=>`<div class="mom-action-card"><strong>${esc(a.actionItem)}</strong><div class="item-meta">PIC: ${esc(a.pics||a.pic||'-')} · Deadline: ${fmtDate(a.deadline)}</div></div>`).join(''):empty('Tidak ada action item.')}</div></div>${canEdit?`<div class="mom-manage-actions"><button type="button" class="btn" id="editMomBtn">Edit MOM</button><button type="button" class="btn danger-outline" id="deleteMomBtn">Hapus MOM</button></div>`:''}</div>`;openModal('MOM · '+(meeting.title||mom.projectName||''),html,async()=>{});$('#modal').classList.add('mom-dialog');$('#modalSave').style.display='none';setTimeout(()=>{const edit=$('#editMomBtn');if(edit)edit.onclick=()=>{$('#modal').close('edit');startMOMEditor(meeting,detail)};const del=$('#deleteMomBtn');if(del)del.onclick=async()=>{if(!await askConfirmation('Hapus MOM?','Discussion, Decision, file, link dan Action Item akan dihapus. Task masuk ke Riwayat Task MOM. Meeting kembali menjadi MOM Pending.','Hapus MOM'))return;try{del.disabled=true;del.textContent='Menghapus...';await API.call('deleteMOM',{momId:mom.momId});$('#modal').close('deleted');toast('MOM dihapus');playRingtone();await refreshAll()}catch(e){toast(e.message,'error');del.disabled=false;del.textContent='Hapus MOM'}}},0)}catch(e){toast(e.message,'error')}}
function bindDynamicActions(){
  $$('[data-refresh-meeting-link]').forEach(button=>button.onclick=async()=>{
    button.disabled=true;
    try{
      const result=await API.call('refreshMeetingLink',{meetingId:button.dataset.refreshMeetingLink});
      state.meetings=state.meetings.map(m=>m.meetingId===result.meetingId?result:m);
      state.alfaSchedule=state.alfaSchedule.map(m=>m.meetingId===result.meetingId?result:m);
      render();
      if(!result.joinUrl)toast('Link belum tersedia.');
    }catch(error){
      toast(error.message);
      button.disabled=false;
    }
  });
  $$('[data-edit-task]').forEach(b=>b.onclick=()=>{
    const t=[...state.tasks,...state.allTasks].find(x=>x.taskId===b.dataset.editTask);
    if(!t)return;
    openModal('Update Task',taskForm(t),({picUserId,...data})=>{
      const changes={...data,taskId:t.taskId,progress:Number(data.progress||0)};
      if(picUserId)changes.picUserId=picUserId;
      return API.call('updateTask',changes);
    });
  });
  $$('[data-create-mom]').forEach(b=>b.onclick=()=>{const m=state.meetings.find(x=>x.meetingId===b.dataset.createMom);if(m)startMOMEditor(m)});
  $$('[data-view-mom]').forEach(b=>b.onclick=()=>viewMOM(b.dataset.viewMom));
  $$('[data-add-task-project]').forEach(b=>b.onclick=()=>openModal('Task Baru',taskForm({},b.dataset.addTaskProject),d=>API.call('createTask',{...d,progress:Number(d.progress||0)})));
  $$('[data-add-meeting-project]').forEach(b=>b.onclick=()=>{openModal('Meeting Baru',meetingForm({},b.dataset.addMeetingProject),(d,f)=>API.call('createMeeting',meetingPayload(d,f)));bindAlfaToggle()});
  $$('[data-edit-meeting]').forEach(b=>b.onclick=()=>{const m=state.meetings.find(x=>x.meetingId===b.dataset.editMeeting);if(!m)return;openModal('Edit / Reschedule Meeting',meetingForm(m),(d,f)=>API.call('updateMeeting',{...meetingPayload(d,f),meetingId:m.meetingId}));bindAlfaToggle()});
  $$('[data-complete-meeting]').forEach(b=>b.onclick=async()=>{const m=state.meetings.find(x=>x.meetingId===b.dataset.completeMeeting);if(!m)return;try{await API.call('updateMeeting',{meetingId:m.meetingId,status:'Completed',participantIds:m.participantIds||'[]',participants:m.participants||'',alfaRequired:String(m.alfaRequired).toLowerCase()==='true'});playRingtone();await refreshAll();const latest=state.meetings.find(x=>x.meetingId===m.meetingId)||m;await startMOMEditor(latest)}catch(e){toast(e.message,'error')}});
  $$('[data-cancel-meeting]').forEach(b=>b.onclick=async()=>{if(!await askConfirmation('Batalkan Meeting?','Meeting dan event Calendar terkait akan dibatalkan.','Batalkan Meeting'))return;const m=state.meetings.find(x=>x.meetingId===b.dataset.cancelMeeting);if(!m)return;b.disabled=true;try{const result=await API.call('updateMeeting',{meetingId:m.meetingId,status:'Cancelled',participantIds:m.participantIds||'[]',participants:m.participants||'',alfaRequired:String(m.alfaRequired).toLowerCase()==='true'});toast(String(result?.calendarSyncStatus||'').startsWith('ERROR')?'Meeting dibatalkan di aplikasi. Sinkronisasi Calendar gagal.':'Meeting dibatalkan');playRingtone();await refreshAll()}catch(e){toast(e.message,'error')}finally{b.disabled=false}});
  $$('[data-budget-project]').forEach(b=>b.onclick=()=>{const old=state.budget.find(x=>x.projectId===b.dataset.budgetProject)||{};openModal('Update Budget',budgetForm(old,b.dataset.budgetProject),d=>API.call('updateBudget',d))})
}
$('#newProjectBtn').onclick=()=>openModal('Project Baru',projectForm(),d=>API.call('createProject',d));
$('#editProjectBtn').onclick=()=>{if(!state.selectedProject)return;openModal('Edit Project',projectForm(state.selectedProject),d=>API.call('updateProject',{...d,projectId:state.selectedProject.projectId}))};
$('#newTaskBtn').onclick=()=>openModal('Task Baru',taskForm(),d=>API.call('createTask',{...d,progress:Number(d.progress||0)}));
$('#newMeetingBtn').onclick=()=>{openModal('Meeting Baru',meetingForm(),(d,f)=>API.call('createMeeting',meetingPayload(d,f)));bindAlfaToggle()};
$('#newBudgetBtn').onclick=()=>openModal('Update Budget',budgetForm(),d=>API.call('updateBudget',d));
$('#newDailyBtn').onclick=()=>openModal('Daily Update',`<div class="form-grid">${field('Project','projectId','select','',{required:true,options:projectOptions()})}${field('Task ID (optional)','taskId','text','')}${field('Update Hari Ini','update','textarea','',{full:true,required:true})}${field('Next Action','nextAction','textarea','',{full:true})}${field('Blocker','blocker','textarea','',{full:true})}${field('Attachment / Link','attachment','url','',{full:true})}</div>`,d=>API.call('createDailyUpdate',d));
$('#newUserBtn').onclick=()=>openModal('User Baru',`<div class="form-grid">${field('Nama','name','text','',{required:true})}${field('Email','email','email','',{required:true})}${field('Phone','phone','text','')}${field('Role','role','select','',{options:['PM','ADMIN','STAFF','TALENT','LOGISTIC','PERMITTER','LEADER','HR','CORPORATE_SECRETARY','KIOSK'].map(x=>option(x,x)).join('')})}${field('Temporary Password','password','password','',{required:true})}</div>`,d=>API.call('createUser',d));
$('#changePasswordBtn').onclick=()=>openModal('Change Password',`<div class="form-grid">${field('Current Password','currentPassword','password','',{required:true})}${field('New Password','newPassword','password','',{required:true})}</div>`,async d=>{await API.call('changePassword',d);toast('Password diperbarui. Masuk kembali.');window.Session.clear();setTimeout(()=>location.reload(),420)});

function runQuickAction(type){
  closeQuickMenu();
  if(type==='task')return $('#newTaskBtn')?.click();
  if(type==='meeting')return $('#newMeetingBtn')?.click();
  if(type==='daily')return $('#newDailyBtn')?.click();
  if(type==='project')return $('#newProjectBtn')?.click();
}
$$('[data-quick]').forEach(b=>b.onclick=()=>runQuickAction(b.dataset.quick));
const fab=$('#mobileFab');
if(fab)fab.onclick=()=>{
  const hidden=$('#fabMenu').classList.toggle('hidden');
  fab.setAttribute('aria-expanded',String(!hidden));
};
$('#refreshBtn').onclick=()=>refreshAll(true);
document.addEventListener('click',event=>{if(!event.target.closest('.mobile-quick'))closeQuickMenu()});
document.addEventListener('keydown',event=>{if(event.key==='Escape')closeQuickMenu()});

async function registerAppWorker(){
  if(!('serviceWorker' in navigator))return;
  try{
    const registration=await navigator.serviceWorker.register('./service-worker.js');
    const banner=$('#appUpdate'),apply=$('#applyAppUpdate');
    let reloadRequested=false;
    const offerUpdate=()=>{if(registration.waiting&&navigator.serviceWorker.controller)banner.classList.remove('hidden')};
    offerUpdate();
    registration.addEventListener('updatefound',()=>{
      registration.installing?.addEventListener('statechange',offerUpdate);
    });
    apply.onclick=()=>{
      if(!registration.waiting)return;
      if($('#modal').open){toast('Selesaikan atau tutup form sebelum memuat versi baru.','error');return}
      reloadRequested=true;
      apply.disabled=true;
      registration.waiting.postMessage({type:'D2_ACTIVATE_UPDATE'});
    };
    navigator.serviceWorker.addEventListener('controllerchange',()=>{if(reloadRequested)location.reload()});
  }catch(error){}
}
let installPrompt=null;
window.addEventListener('beforeinstallprompt',event=>{
  event.preventDefault();
  installPrompt=event;
  $('#installAppBtn')?.classList.remove('hidden');
});
window.addEventListener('appinstalled',()=>{
  installPrompt=null;
  $('#installAppBtn')?.classList.add('hidden');
});
if($('#installAppBtn'))$('#installAppBtn').onclick=async()=>{
  const prompt=installPrompt;
  if(!prompt)return;
  installPrompt=null;
  $('#installAppBtn').classList.add('hidden');
  try{await prompt.prompt();await prompt.userChoice}catch(error){toast('Instalasi belum bisa dibuka dari browser ini.','error')}
};
window.addEventListener('dotsix-session-expired',()=>{
  if(!state.user)return;
  location.reload();
});
registerAppWorker();
boot();
