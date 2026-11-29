// For the v3.4.0 router only. Deploy together with GAS/PasswordCrypto.gs from v3.4.1.
function hash_(password,salt){
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,String(password)+String(salt),Utilities.Charset.UTF_8)
    .map(function(byte){return ('0'+(byte&255).toString(16)).slice(-2)}).join('');
}

var PASSWORD_ROUNDS_=600000;

function passwordRecord_(password,salt){
  var utf8=function(text){return Uint8Array.from(Utilities.newBlob(String(text)).getBytes(),function(byte){return byte&255})};
  var output=PasswordCrypto.pbkdf2(PasswordCrypto.sha256,utf8(password),utf8(salt),{c:PASSWORD_ROUNDS_,dkLen:32});
  var hex=Array.from(output,function(byte){return ('0'+byte.toString(16)).slice(-2)}).join('');
  return 'pbkdf2-sha256$'+PASSWORD_ROUNDS_+'$'+hex;
}

function passwordMatches_(user,password){
  if(!user||typeof password!=='string'||password.length>256)return false;
  var expected=String(user.passwordHash||'');
  var legacy=/^[a-f0-9]{64}$/.test(expected);
  if(!legacy&&!new RegExp('^pbkdf2-sha256\\$'+PASSWORD_ROUNDS_+'\\$[a-f0-9]{64}$').test(expected))return false;
  var actual=legacy?hash_(password,user.salt):passwordRecord_(password,user.salt);
  if(actual.length!==expected.length)return false;
  var difference=0;
  for(var i=0;i<actual.length;i++)difference|=actual.charCodeAt(i)^expected.charCodeAt(i);
  return difference===0;
}

function validatedPassword_(password){
  if(typeof password!=='string'||password.length<12||password.length>256)throw new Error('Password harus berisi 12 sampai 256 karakter');
  return password;
}

function validUserEmail_(email){
  var value=String(email||'').trim().toLowerCase();
  if(value.length>220||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value))throw new Error('Email tidak valid');
  return value;
}

function bootstrapAdmin(){
  return withWorkspaceLock_(function(){
    if(listRows_('USERS').length)throw new Error('USERS sudah berisi akun');
    var properties=PropertiesService.getScriptProperties();
    var email=validUserEmail_(properties.getProperty('BOOTSTRAP_ADMIN_EMAIL'));
    var password=validatedPassword_(properties.getProperty('BOOTSTRAP_ADMIN_PASSWORD'));
    var name=fieldText_(properties.getProperty('BOOTSTRAP_ADMIN_NAME')||'Administrator','Nama',160,true);
    var salt=Utilities.getUuid(),now=new Date();
    append_('USERS',{userId:'USR-ADMIN',name:name,email:email,passwordHash:passwordRecord_(password,salt),salt:salt,role:'ADMIN',active:true,createdAt:now,updatedAt:now});
    properties.deleteProperty('BOOTSTRAP_ADMIN_EMAIL');
    properties.deleteProperty('BOOTSTRAP_ADMIN_PASSWORD');
    properties.deleteProperty('BOOTSTRAP_ADMIN_NAME');
    return 'Admin created';
  });
}

function sessionKey_(value){return 'AUTH_SESSION_'+hash_('dotsixtwoo-session:',value)}
function legacySessionKey_(value){return 'SESSION_'+value}

function purgeExpiredSessions_(cache,properties){
  var key='AUTH_SESSION_PURGE';
  if(cache.get(key))return;
  var now=Date.now(),values=properties.getProperties();
  Object.keys(values).filter(function(name){return /^(AUTH_SESSION_|SESSION_)/.test(name)}).forEach(function(name){
    try{if(Number(JSON.parse(values[name]).expires)<=now)properties.deleteProperty(name)}catch(error){}
  });
  cache.put(key,'1',3600);
}

function authenticateUser(p){
  var email=validUserEmail_(p.email);
  var cache=CacheService.getScriptCache(),key='LOGIN_ATTEMPTS_'+hash_('login:',email);
  var failures=Number(cache.get(key))||0;
  if(failures>=7)throw new Error('Terlalu banyak percobaan masuk. Coba lagi dalam beberapa menit.');
  var user=listRows_('USERS').find(function(row){
    return String(row.email||'').trim().toLowerCase()===email&&String(row.active).toLowerCase()!=='false';
  });
  if(!passwordMatches_(user,p.password)){
    cache.put(key,String(failures+1),300);
    throw new Error('Email atau password salah');
  }
  cache.remove(key);
  var token=Utilities.getUuid()+Utilities.getUuid();
  var properties=PropertiesService.getScriptProperties();
  purgeExpiredSessions_(cache,properties);
  properties.setProperty(sessionKey_(token),JSON.stringify({
    userId:user.userId,expires:Date.now()+APP.SESSION_HOURS*3600000,revision:hash_(user.passwordHash,'session-revision')
  }));
  log_(user,'LOGIN','AUTH',user.userId,'User login');
  return {token:token,user:safeUser_(user)};
}

function expiredSession_(){
  var error=new Error('Sesi berakhir. Silakan masuk kembali.');
  error.appCode='SESSION_EXPIRED';
  return error;
}

function requireSession_(token){
  if(typeof token!=='string'||!/^[A-Za-z0-9-]{1,144}$/.test(token))throw expiredSession_();
  var props=PropertiesService.getScriptProperties(),key=sessionKey_(token),legacy=legacySessionKey_(token);
  var raw=props.getProperty(key)||props.getProperty(legacy);
  if(!raw)throw expiredSession_();
  var session=JSON.parse(raw);
  if(!session.expires||Date.now()>=session.expires){
    props.deleteProperty(key);
    props.deleteProperty(legacy);
    throw expiredSession_();
  }
  var user=getById_('USERS','userId',session.userId);
  var revision=user&&hash_(user.passwordHash,'session-revision');
  if(!user||String(user.active).toLowerCase()==='false'||session.revision&&session.revision!==revision)throw expiredSession_();
  return safeUser_(user);
}

function logout_(token){
  var props=PropertiesService.getScriptProperties();
  props.deleteProperty(sessionKey_(token));
  props.deleteProperty(legacySessionKey_(token));
  return true;
}

function safeUser_(u){
  return {userId:u.userId,name:u.name,email:u.email,role:u.role,phone:u.phone,active:u.active};
}

function systemRole_(user){
  return String(user&&user.role||'').trim().toUpperCase().replace(/\s+/g,'_');
}

function isManager_(user){return ['PM','PROJECT_MANAGER','ADMIN','LEADER','OWNER','CEO'].indexOf(systemRole_(user))>=0}
function isAdmin_(user){return ['ADMIN','LEADER','OWNER','CEO'].indexOf(systemRole_(user))>=0}

function changePassword_(p,user){
  var password=validatedPassword_(p.newPassword);
  var record=getById_('USERS','userId',user.userId);
  if(!passwordMatches_(record,p.currentPassword))throw new Error('Password lama salah');
  var salt=Utilities.getUuid();
  updateEntity_('USERS','userId',{userId:user.userId,salt:salt,passwordHash:passwordRecord_(password,salt)},user);
  // Revoke all sessions when credentials change.
  var props=PropertiesService.getScriptProperties(),values=props.getProperties();
  Object.keys(values).filter(function(key){return /^(AUTH_SESSION_|SESSION_)/.test(key)}).forEach(function(key){
    try{if(String(JSON.parse(values[key]).userId)===String(user.userId))props.deleteProperty(key)}catch(error){}
  });
  return true;
}

function getUsers_(user){
  if(!isManager_(user))throw new Error('Tidak memiliki akses');
  return listRows_('USERS').map(safeUser_);
}

function createUser_(p,user){
  if(!isAdmin_(user))throw new Error('Hanya Admin atau Leader yang dapat menambah user');
  var name=fieldText_(p.name,'Nama',160,true),email=validUserEmail_(p.email),password=validatedPassword_(p.password);
  var role=systemRole_({role:p.role||'STAFF'});
  var roles=['PM','PROJECT_MANAGER','ADMIN','STAFF','TALENT','LOGISTIC','PERMITTER','LEADER','OWNER','CEO','HR','CORPORATE_SECRETARY','CORPSEC','KIOSK','SECURITY'];
  if(roles.indexOf(role)<0)throw new Error('Role user tidak valid');
  if(listRows_('USERS').some(function(row){return String(row.email).trim().toLowerCase()===email}))throw new Error('Email sudah terdaftar');
  var salt=Utilities.getUuid();
  return safeUser_(createEntity_('USERS','userId','USR',{
    name:name,email:email,role:role,phone:fieldText_(p.phone,'Nomor telepon',80),active:true,salt:salt,passwordHash:passwordRecord_(password,salt)
  },user));
}
