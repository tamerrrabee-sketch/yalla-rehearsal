// Render an acknowledgment, not a payment receipt. Provider acceptance is a distinct status.
import { S, V, codeOf, egp, esc, ic, t, topbar, view } from '../legacy/app.js';
export function install_confirmed_1(){
  V.confirmed=()=>{
    const b=S.bookings.find(x=>x.id===view.p.id)||view.p.estimate;
    if(!b||b.cloudOwner&&b.cloudOwner!==window.YC?.user?.id)return topbar(t('bookingsT'))+`<main class="stack"><div class="card" role="status">${t('status_rejected')}</div><button class="btn sec" data-act="go" data-v="bookings">${t('viewBookings')}</button></main>`;
    const recorded=!!b.cloudId;
    const local=!recorded&&(!b.pid||b.status==='local'||b.status==='confirmed');
    const waiting=recorded&&b.status==='confirmed';
    const title=t(waiting?'bookingReceived':local?'status_local':'status_'+b.status);
    const message=local?'estimateOnlyD':waiting?'bookingReceivedD':b.status==='pending'?'bookingPendingD':b.status==='rejected'?'bookingRejectedD':null;
    const code=recorded&&['confirmed','accepted'].includes(b.status);
    return topbar(title,{noBack:true})+`<main class="stack"><section class="card booking-outcome" aria-labelledby="booking-outcome-title">
      <div class="booking-seal" aria-hidden="true">${ic(recorded?'ticket':'clock','currentColor',30)}</div>
      <h2 class="h-display" id="booking-outcome-title">${esc(b.title)}</h2>
      ${message?`<p class="small">${t(message)}</p>`:''}
      ${recorded?`<p class="small b">${egp(b.total)}</p>`:''}
      ${code?`<div class="booking-code"><div class="xs b muted">${t('startCode')}</div><div class="code">${codeOf(b)}</div><div class="xs muted">${t('startCodeD')}</div></div>`:''}
      ${b.status==='pending'?`<button class="btn" data-act="retryBooking" data-id="${esc(b.id)}">${t('bookingRetry')}</button>`:''}
      </section><button class="btn sec" data-act="go" data-v="bookings">${t('viewBookings')}</button><button class="btn sec" data-act="nav" data-v="home">${t('home')}</button></main>`;
  };
}
