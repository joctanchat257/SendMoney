// ADMIN LOGIN
app.post('/api/admin/login', (req,res)=>{
  const {phone, password, code} = req.body;
  const adminPhone = process.env.ADMIN_PHONE || '';
  const adminPass = process.env.ADMIN_PASSWORD || '';
  const admin2FA = process.env.ADMIN_2FA || '';
  if(String(phone)===String(adminPhone) && String(password)===String(adminPass) && String(code)===String(admin2FA)){
    return res.json({ok:true, success:true, message:'Kaze Admin!'});
  }
  return res.json({message:'Phone, Password canke Code si yo!'});
});
