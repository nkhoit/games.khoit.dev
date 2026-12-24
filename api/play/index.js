const endpoint = 'https://khoit-arcade-data.azurewebsites.net/api/play';
module.exports = async function(context, req) {
  context.res = {status:204, headers:{'Cache-Control':'no-store'}};
  if(req.headers.origin !== 'https://games.khoit.dev' || req.headers.dnt === '1' || req.headers['sec-gpc'] === '1' ||
     !req.headers['content-type']?.startsWith('application/json') || !req.body ||
     !Object.hasOwn(require('../catalog.json'), req.body.game) || JSON.stringify(req.body).length>350) {
    context.res.status=400; return;
  }
  const key=process.env.ARCADE_PLAY_KEY;
  if(!key) { context.res.status=503; return; }
  try {
    const r=await fetch(endpoint,{method:'POST',headers:{'content-type':'application/json','x-functions-key':key},
      body:JSON.stringify(req.body),redirect:'error',signal:AbortSignal.timeout(15000)});
    context.res.status=r.ok?204:r.status===400?400:503;
  } catch { context.res.status=503; }
};
