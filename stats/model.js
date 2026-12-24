'use strict';
const int = (n, max) => Number.isSafeInteger(n) && n >= 0 && n <= max;
function event(o, games) {
  if (!o || typeof o.game !== 'string' || !Object.hasOwn(games, o.game) ||
      typeof o.build !== 'string' || !/^[a-f0-9]{40}$/.test(o.build)) return null;
  if (o.type === 'start' && Object.keys(o).length === 7 && typeof o.touch === 'boolean' &&
      typeof o.back === 'boolean' && int(o.bytes, 512000000) && int(o.requests, 5000)) return o;
  if (o.type === 'end' && Object.keys(o).length === 4 && int(o.seconds, 86400)) return o;
  return null;
}
function update(previous, e) {
  const a = { plays:0, touch:0, back:0, bytes:0, requests:0, seconds:0, samples:0, ...previous };
  if (e.type === 'start') {
    a.plays++; a.touch += Number(e.touch); a.back += Number(e.back);
    a.bytes += e.bytes; a.requests += e.requests;
  } else { a.samples++; a.seconds += e.seconds; }
  return a;
}
function projection(total, start, end, last) {
  const days = (Date.parse(last)-Date.parse(start))/86400000+1;
  const cycle = (Date.parse(end)-Date.parse(start))/86400000+1;
  return days > 0 && days <= cycle ? total * cycle / days : null;
}
function usage(rows, start, end) {
  let last='', total=0;
  for (const {properties:p} of rows) {
    const date = (p.date || p.usageStart || '').slice(0,10);
    const cost = Number(p.cost ?? p.pretaxCost ?? p.preTaxCost ?? NaN);
    if (!Number.isFinite(cost) || (p.billingCurrency || p.currency) !== 'USD' || date<start || date>end) throw Error('Unexpected usage record');
    total+=cost; if(date>last) last=date;
  }
  if(!last) throw Error('No posted costs');
  return {start,end,last,total,forecast:projection(total,start,end,last),currency:'USD'};
}
module.exports={event,update,usage,projection};
