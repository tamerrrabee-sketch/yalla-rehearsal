/* Screen "trips" (H4, repair sprint): saved trips are never removed silently. Saving stops at TRIPS_MAX with a message;
   deleting moves a trip to "Recently deleted", where it can be restored or deleted for good (two taps). A saved trip
   keeps its day names and journal notes with it. */
import { S, TRIPS_MAX, V, dshort, esc, t, topbar, view } from '../legacy/app.js';
export function install_trips_1() {
  V.trips = () => {
    const full = S.trips.length >= TRIPS_MAX;
    const bin = S.tripsBin || [];
    return topbar(t('tripsT')) + `<main class="stack"><div class="small muted">${t('tripsD')}</div>
<div class="row" style="gap:8px"><label class="sr-only" for="trip-name">${t('tripName')}</label><input id="trip-name" maxlength="40" placeholder="${t('tripName')}" style="flex:1"${full ? ' disabled' : ''}><button class="btn sm" data-act="xTripSave"${full ? ' disabled aria-disabled="true"' : ''}>${t('tripSave')}</button></div>
<p class="xs muted">${full ? t('tr9Full') : t('tr9Count', { n: S.trips.length, m: TRIPS_MAX })}</p>
${S.trips.length ? S.trips.map((x, i) => `<div class="card row between"><div><div class="b">${esc(x.name)}</div><div class="xs muted">${t('cardDays', { n: x.itin.length })} · ${dshort(new Date(x.at))}${x.journal && Object.values(x.journal).some(Boolean) ? ' · ' + t('tr9HasNotes') : ''}</div></div><div class="row" style="gap:6px"><button class="pill" data-act="xTripOpen" data-i="${i}">${t('tripOpen')}</button><button class="pill" data-act="xTripDel" data-i="${i}" aria-label="${t('xDel')}: ${esc(x.name)}">${t('xDel')}</button></div></div>`).join('') : `<div class="card empty">${t('tripsD')}</div>`}
${bin.length ? `<h2 class="sec-title">${t('tr9Bin')}</h2><p class="xs muted">${t('tr9BinD')}</p>${bin.map((x, i) => `<div class="card row between tr9bin"><div><div class="b">${esc(x.name)}</div><div class="xs muted">${t('cardDays', { n: x.itin.length })}</div></div><div class="row" style="gap:6px"><button class="pill" data-act="xTripRestore" data-i="${i}">${t('tr9Restore')}</button><button class="pill" data-act="xTripPurge" data-i="${i}"${view.p.purge === i ? ' style="background:#B91C1C;color:#fff;border-color:#B91C1C"' : ''}>${view.p.purge === i ? t('tr9ForeverSure') : t('tr9Forever')}</button></div></div>`).join('')}` : ''}
</main>`;
  };
}
