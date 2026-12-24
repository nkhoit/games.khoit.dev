const { owner } = require('../shared/owner');
const endpoint='https://khoit-arcade-data.azurewebsites.net/api/report';
const headers={'Cache-Control':'private, no-store','Content-Type':'application/json','Vary':'Cookie'};
module.exports = async function(context, req) {
  context.res={status:403,headers,body:'{}'};
  if(!owner(req.headers['x-ms-client-principal'])) return;
  const key=process.env.ARCADE_REPORT_KEY;
  context.res.status=503;
  if(!key) return;
  try {
    // Check the stable account ID too: a recycled GitHub handle must not inherit access.
    const account=await fetch('https://api.github.com/users/nkhoit',{headers:{'User-Agent':'khoit-arcade'},redirect:'error',signal:AbortSignal.timeout(5000)});
    if(!account.ok || (await account.json()).id!==1168541) return;
    const r=await fetch(endpoint,{headers:{'x-functions-key':key},redirect:'error',signal:AbortSignal.timeout(20000)});
    if(!r.ok) return;
    context.res={status:200,headers,body:JSON.stringify(await r.json())};
  } catch { /* Fail closed, without diagnostic or credential details. */ }
};
