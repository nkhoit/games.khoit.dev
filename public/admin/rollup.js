export function summarize(report, games, size) {
  const day = n => new Date(Date.parse(report.asOf)-n*86400000).toISOString().slice(0,10);
  const empty = () => ({plays:0,seconds:0,samples:0,back:0,touch:0,bytes:0,requests:0});
  const totals = empty();
  const list=games.map(g=>({...g,...empty(),releases:{}}));
  const days=Array.from({length:size}, (_,i)=>{
    const date=day(size-1-i);const edge=report.edge?.data[date];
    return {date,plays:0,bytes:edge?.ResponseSize??null,requests:edge?.RequestCount??null};
  });
  for(const row of report.rows) {
    const point=days.find(x=>x.date===row.date), item=list.find(g=>g.id===row.game);
    if(!point || !item) continue;
    point.plays+=row.plays;
    if(row.plays) item.releases[row.build]=(item.releases[row.build]||0)+row.plays;
    for(const k of Object.keys(totals)) {item[k]+=row[k];totals[k]+=row[k];}
  }
  const sum=k=>days.some(d=>d[k]!==null)?days.reduce((n,d)=>n+(d[k]||0),0):null;
  for(const g of list) g.estimate=g.bytes/1e9*.0825 + g.requests/10000*(.009+.004);
  list.sort((a,b)=>b.plays-a.plays||a.title.localeCompare(b.title));
  return {days,list,totals,bandwidth:sum('bytes'),requests:sum('requests')};
}
