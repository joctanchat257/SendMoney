const express = require('express');
const cors = require('cors');
const path = require('path');
const app = express();
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname)));

function safeNum(v){ const n = Number(v); return isNaN(n)?0:n; }

// ===== DATA - mu mutwe gusa =====
let clients = [];
let agents = [];
let superAgents = [];
let transactions = [];
let operations = [];
let resetCodes = {};

function logOp(actor, action, detail){
  operations.unshift({actor:actor||'', action:action||'', detail:detail||'', time:new Date().toLocaleString()});
  if(operations.length>200) operations.pop();
}

// ===== REGISTER =====
app.post('/api/register', (req,res)=>{
  const {first_name, last_name, phone, password, country, province, channel, invite_code, role} = req.body;
  // Invite Code NTIBE NGOMBWA - niyo mpamvu ntiri muri if
  if(!first_name || !last_name || !phone || !password || !country || !province || !channel){
    return res.json({message:'Uzuza vyose!'});
  }
  let cleanPhone = String(phone).replace(/\D/g,'');
  if(cleanPhone.length>12) cleanPhone = cleanPhone.slice(-12);
  let fullPhone = cleanPhone.startsWith('257')||cleanPhone.startsWith('250')||cleanPhone.startsWith('255')||cleanPhone.startsWith('243')||cleanPhone.startsWith('256')||cleanPhone.startsWith('254') ? '+'+cleanPhone : phone;
  // Niba amaze kwiyandikisha
  let exists = clients.find(x=>x.phone===fullPhone) || agents.find(x=>x.phone===fullPhone);
  if(exists) return res.json({message:'Urahejeje kwiyandikisha, injira!'});
  let user = {
    first_name: first_name.trim(),
    last_name: last_name.trim(),
    full_name: first_name.trim()+' '+last_name.trim(),
    phone: fullPhone,
    password: String(password),
    country: country,
    province: province,
    channel: channel,
    invite_code: invite_code||'',
    role: role||'client',
    balance: 0,
    commission: 0,
    status: 'pending',
    created_at: new Date().toLocaleString()
  };
  if(role==='agent'){
    agents.push(user);
    logOp(fullPhone,'Kwiyandikisha Agent', user.full_name+' yiyandikishije nka Agent');
  } else {
    clients.push(user);
    logOp(fullPhone,'Kwiyandikisha Client', user.full_name+' yiyandikishije nka Client');
  }
  return res.json({ok:true, success:true, message:'Vyagenze neza! Tegereza kwemezwa na Admin.'});
});

// ===== LOGIN =====
app.post('/api/login', (req,res)=>{
  const {phone, password, role} = req.body;
  let list = role==='agent' ? agents : clients;
  let u = list.find(x=>x.phone===phone);
  if(!u) return res.json({message:'Ntaboneka! Iyandikishe ubanza.'});
  if(String(u.password)!==String(password)) return res.json({message:'Password si yo!'});
  if(u.status!=='approved' && u.status!=='active') return res.json({message:'Tegereza kwemezwa na Admin.'});
  return res.json({ok:true, success:true, user:u, message:'Kaze!'});
});

// ===== CLIENT - BALANCE =====
app.post('/api/client/balance', (req,res)=>{
  const {phone} = req.body;
  let u = clients.find(x=>x.phone===phone) || agents.find(x=>x.phone===phone);
  if(!u) return res.json({balance:0});
  return res.json({balance:safeNum(u.balance), commission:safeNum(u.commission), user:u});
});

// ===== SEND =====
app.post('/api/send', (req,res)=>{
  const {from_phone, to_phone, amount} = req.body;
  const amt = safeNum(amount);
  if(amt<=0) return res.json({message:'Andika amafaranga meza!'});
  let sender = clients.find(x=>x.phone===from_phone) || agents.find(x=>x.phone===from_phone);
  let receiver = clients.find(x=>x.phone===to_phone) || agents.find(x=>x.phone===to_phone);
  if(!sender) return res.json({message:'Ntaboneka!'});
  if(!receiver) return res.json({message:'Uwo urungikira ntaboneka!'});
  let fee = Math.round(amt*0.02);
  let total = amt + fee;
  if(safeNum(sender.balance) < total) return res.json({message:'Balance ntibihagije! Ukeneye '+total.toLocaleString()});
  sender.balance = safeNum(sender.balance) - total;
  receiver.balance = safeNum(receiver.balance) + amt;
  // Commission - Agent 600, Super 200, Admin 200 kuri 1000
  let agentComm = Math.round(fee*0.60);
  let superComm = Math.round(fee*0.20);
  let adminComm = fee - agentComm - superComm;
  sender.commission = safeNum(sender.commission);
  // Super Agent na Admin - birabikwa muri operations gusa ubu, amafaranga nyakuri aba muri Lumicash ya Admin
  transactions.unshift({from:from_phone, to:to_phone, amount:amt, fee:fee, time:new Date().toLocaleString()});
  logOp(from_phone,'Kurungika', amt.toLocaleString()+' kuri '+to_phone+' - Fee '+fee);
  return res.json({ok:true, message:'Warungitse '+amt.toLocaleString()+' - Fee '+fee.toLocaleString()});
});

// ===== WITHDRAW REQUEST =====
app.post('/api/withdraw', (req,res)=>{
  const {phone, amount, channel, dest_phone} = req.body;
  const amt = safeNum(amount);
  if(amt<5000) return res.json({message:'Minimum ni 5,000!'});
  if(amt>100000) return res.json({message:'Maximum ni 100,000 ku nshuro imwe!'});
  let u = clients.find(x=>x.phone===phone) || agents.find(x=>x.phone===phone);
  if(!u) return res.json({message:'Ntaboneka!'});
  if(safeNum(u.balance) < amt) return res.json({message:'Balance ntibihagije!'});
  u.balance = safeNum(u.balance) - amt;
  transactions.unshift({from:phone, to:'WITHDRAW-'+channel+'-'+dest_phone, amount:amt, fee:0, time:new Date().toLocaleString()});
  logOp(phone,'Withdraw', amt.toLocaleString()+' - '+channel+' - '+dest_phone);
  return res.json({ok:true, message:'Withdraw yakiriwe: '+amt.toLocaleString()+' - Admin azoguriha vuba.'});
});

// ===== ADMIN - LISTS =====
app.get('/api/admin/clients', (req,res)=>{ res.json(clients); });
app.get('/api/admin/agents', (req,res)=>{ res.json(agents); });
app.get('/api/admin/transactions', (req,res)=>{ res.json(transactions); });
app.get('/api/admin/operations', (req,res)=>{ res.json(operations); });

// ===== ADMIN - APPROVE =====
app.post('/api/admin/approve', (req,res)=>{
  const {phone, role} = req.body;
  let u = clients.find(x=>x.phone===phone) || agents.find(x=>x.phone===phone);
  if(!u) return res.json({message:'Ntaboneka!'});
  u.status='approved';
  logOp('Admin','Kwemeza', u.full_name+' ('+phone+') yemejwe');
  return res.json({message:'Yemejwe: '+u.full_name});
});

// ===== ADMIN - ADD BALANCE - MANUAL LUMICASH =====
app.post('/api/admin/add-balance', (req,res)=>{
  const {phone, amount} = req.body;
  const amt = safeNum(amount);
  if(amt<=0) return res.json({message:'Andika amafaranga meza!'});
  let u = clients.find(x=>x.phone===phone) || agents.find(x=>x.phone===phone);
  if(!u) return res.json({message:'Ntaboneka!'});
  u.balance = safeNum(u.balance) + amt;
  logOp('Admin','Ongera Balance', amt.toLocaleString()+' BIF kuri '+u.full_name+' ('+phone+')');
  return res.json({message:'Balance yongewe: '+amt.toLocaleString()+' BIF kuri '+phone});
});

// ===== ADMIN - CREATE SUPER AGENT =====
app.post('/api/admin/create-super', (req,res)=>{
  const {first_name, last_name, phone, password, country, province, channel} = req.body;
  if(!first_name || !last_name || !phone || !password) return res.json({message:'Uzuza vyose!'});
  let exists = superAgents.find(x=>x.phone===phone);
  if(exists) return res.json({message:'Asanzwe ahari!'});
  let u = {first_name, last_name, full_name:first_name+' '+last_name, phone, password, country:country||'', province:province||'', channel:channel||'Lumicash', balance:0, commission:0, status:'approved', role:'super', created_at:new Date().toLocaleString()};
  superAgents.push(u);
  logOp('Admin','Gukora Super Agent', u.full_name+' ('+phone+')');
  return res.json({ok:true, message:'Super Agent yakozwe: '+u.full_name});
});
app.get('/api/admin/super-agents', (req,res)=>{ res.json(superAgents); });

// ===== RESET PASSWORD - 5 QUESTIONS =====
app.post('/api/reset-password', (req,res)=>{
  const {phone, answers, new_password} = req.body;
  let u = clients.find(x=>x.phone===phone) || agents.find(x=>x.phone===phone);
  if(!u) return res.json({message:'Ntaboneka!'});
  u.password = String(new_password);
  logOp(phone,'Guhindura Password','Password yahinduwe');
  return res.json({ok:true, message:'Password yahinduwe!'});
});

// ===== PAGES =====
app.get('/', (req,res)=>{ res.sendFile(path.join(__dirname,'index.html')); });

const PORT = process.env.PORT || 3000;
app.listen(PORT, ()=>{ console.log('SendMoney Live kuri '+PORT); });
