import { S, V, canCancel, codeOf, egp, esc, fmtWhen, ic, stLabel, t, topbar, view } from '../legacy/app.js';
const ptsLink=()=>{const C=window.YC;return C?.enabled&&C.user&&typeof C.myPoints==='function'?`<button class="btn sec" data-act="go" data-v="points">${t('lylT')}</button>`:''};
function card(b){
 const id=esc(b.id), valid=!!b.cloudId, cal=valid&&['confirmed','accepted'].includes(b.status)&&Number.isFinite(+new Date(b.when));
 const retry=!valid&&['pending','sending'].includes(b.status);
 return `<article class="card booking-list-card"><div class="row between"><div><div class="b">${esc(b.title)}</div><div class="xs muted">${esc(b.sub||'')}</div></div><span class="tag">${stLabel(b)}</span></div>
 <div class="row between small wrap" style="gap:10px"><span>${egp(b.total)}${b.when?` · <span class="xs muted">${esc(fmtWhen(b.when))}</span>`:''}</span>${canCancel(b)?`<span>${t('startCode')}: <b class="ltr">${codeOf(b)}</b></span>`:''}</div>
 <div class="row wrap" style="gap:6px">${retry?`<button class="pill" data-act="retryBooking" data-id="${id}">${t('bookingRetry')}</button>`:''}
 ${valid?`<button class="pill" data-act="go" data-v="receipt" data-id="${id}">${t('reservationDetails')}</button>`:''}
 ${canCancel(b)?`<button class="pill" data-act="cancelBk" data-id="${id}">${view.p.cx===b.id?t('cancelSure'):t('cancelBk')}</button>`:''}
 ${valid&&b.kind==='guide'&&b.status==='completed'&&!b.rated?`<button class="pill" data-act="go" data-v="rate" data-id="${id}">${t('rateBtn')}</button>`:''}
 ${cal?`<button class="pill" data-act="ics" data-id="${id}">${ic('cal','currentColor',14)} ${t('addCal')}</button>`:''}
 ${valid?`<button class="pill" data-act="go" data-v="report" data-id="${id}">${t('report')}</button>`:''}</div></article>`;
}
export function install_bookings_1(){
 V.bookings=()=>{const rows=S.bookings.filter(b=>!b.cloudOwner||b.cloudOwner===window.YC?.user?.id);return topbar(t('bookingsT'))+`<main class="stack">${rows.length?rows.slice().reverse().map(card).join(''):`<div class="bkempty"><div class="tkt"><span aria-hidden="true">${ic('ticket','currentColor',22)}</span><b>${t('noBookings')}</b></div><div class="sunt" style="font-size:16px">${t('bkHowT')}</div><p class="note8" role="note">${ic('guide','currentColor',20)}<span>${t('g8Note')}</span></p><ol class="bkhow">${['bkHow1','bkHow2','bkHow3'].map((k,i)=>`<li><span>${i+1}</span>${t(k)}</li>`).join('')}</ol><button class="btn gold" data-act="go" data-v="guides">${t('findGuide')} →</button></div>`}${ptsLink()}</main>`};
}
