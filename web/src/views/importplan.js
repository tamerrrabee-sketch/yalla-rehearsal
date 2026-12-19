/* Screen "importplan" (H4, repair sprint): a shared plan link always opens this preview. The safe choice saves it as a
   new trip and keeps the active one. Replacing needs a second tap; the active trip is kept in Saved trips and
   "Undo" restores it. A link holds a plan template only (places and times), never notes or day names. */
import { L, LIVE, PLACES, S, V, docHas, esc, t, topbar, view } from '../legacy/app.js';
export function install_importplan_1() {
  V.importplan = () => {
    const p = LIVE.shared;
    if (!p) return topbar(t('tr9ImpT')) + `<main class="stack"><p>${t('tr9ImpNone')}</p><button class="btn" data-act="nav" data-v="trip">${t('tripT')}</button></main>`;
    const has = docHas({ itin: S.itin, dayNames: S.dayNames, journal: S.journal });   // stops, day labels or notes
    return topbar(t('tr9ImpT')) + `<main class="stack imp9">
<p class="note8" role="note"><span>${t('tr9ImpD')}</span></p>${p.dropped ? `<p class="warn" role="alert">${t('tr9Dropped', { n: p.dropped })}</p>` : ''}
<ol class="imp9days">${p.map((d, i) => `<li><b>${t('day', { n: i + 1 })}</b><span>${d.length ? d.map(x => `${esc(x.time)} ${esc(L(PLACES[x.id]))}`).join(' · ') : '—'}</span></li>`).join('')}</ol>
<button class="btn" data-act="xImpNew">${t('tr9ImpNew')}</button>
${has ? `<button class="btn sec" data-act="xImpReplace"${view.p.confirm ? ' style="background:#B91C1C;color:#fff;border-color:#B91C1C"' : ''}>${view.p.confirm ? t('tr9ImpReplaceSure') : t('tr9ImpReplace')}</button>${view.p.confirm ? `<p class="xs" role="alert">${t('tr9ImpReplaceD')}</p>` : ''}`
  : `<button class="btn sec" data-act="xImpReplace">${t('tr9ImpUse')}</button>`}
<button class="linkbtn" data-act="xDropShared">${t('tr9ImpNo')}</button>
</main>`;
  };
}
