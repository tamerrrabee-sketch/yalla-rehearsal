/* Screen "report" (H2, repair sprint): a report shows four separate states.
   draft    - the form; the typed text is kept when the reason changes or the screen redraws;
   pending  - sending now (no claim of receipt);
   failed   - not sent or not confirmed; the text and the same reference are kept for "Try again";
   received - only after the Yalla server accepted it (row returned, or the same reference already stored).
   The booking's own status is never changed by a report. Photo attachments are not offered (not supported yet). */
import { S, V, esc, ic, t, topbar, view } from '../legacy/app.js';
const REASONS = ['r_over', 'r_noshow', 'r_unsafe', 'r_notdesc', 'r_other'];
const WHY = { offline: 'rp9Offline', not_connected: 'rp9NotConnected', account: 'rp9Account', rejected: 'rp9Rejected', legacy: 'rp9Legacy' };
export function install_report_1() {
  V.report = () => {
    const b = S.bookings.find(x => x.id === view.p.id);
    const r = view.p.rid ? S.reports.find(x => x.id === view.p.rid) : null;
    if (r && r.state === 'received') {
      return topbar(t('reportSent'), { noBack: true }) + `<main class="stack rp9" style="text-align:center"><div class="rp9ok">${ic('shield', '#0E6E6B', 44)}</div>
<h2 class="h-display" style="margin:8px 0 0">${t('reportSent')}</h2><div class="card"><div class="xs b muted">${t('caseNo')}</div><div class="code" style="font-size:24px;margin-top:6px">${esc(r.id)}</div></div>
<div class="info">${t('reportSLA')}</div><button class="btn" data-act="nav" data-v="home">${t('home')}</button></main>`;
    }
    const sel = view.p.sel || (r && r.type) || 'r_over';
    const txt = view.p.txt !== undefined ? view.p.txt : (r ? r.text : '');
    const pending = r && r.state === 'pending';
    const failed = r && r.state === 'failed';
    const status = pending ? `<p class="rp9st rp9pend" role="status">${t('rp9Sending')}</p>`
      : failed ? `<div class="rp9st rp9fail" role="alert"><b>${t('rp9NotSent')}</b><span>${t(WHY[r.code] || 'rp9Unknown')}</span><span class="xs">${t('rp9Ref', { r: esc(r.id) })}</span></div>` : '';
    return topbar(t('reportT')) + `<main class="stack rp9">${b ? `<div class="small muted">${esc(b.title)}</div>` : ''}${status}
<fieldset class="rp9r"${pending ? ' disabled' : ''}><legend class="sec-title" style="margin:4px 0 0">${t('whatHappened')}</legend>
${REASONS.map(k => `<button type="button" class="opt ${sel === k ? 'on' : ''}" data-act="rsel" data-v="${k}" aria-pressed="${sel === k}"><span class="b small">${t(k)}</span></button>`).join('')}</fieldset>
<label class="f">${t('moreDetails')}<textarea id="r-txt"${pending ? ' readonly' : ''}>${esc(txt)}</textarea></label>
<p class="xs muted">${t('rp9NoPhoto')}</p>
<div class="info">${t('reportSLA')}</div>
<button class="btn" data-act="sendReport"${pending ? ' disabled aria-disabled="true"' : ''}>${failed ? t('retry') : t('sendReport')}</button>
${failed ? `<p class="xs muted">${t('rp9Kept')}</p>` : ''}</main>`;
  };
}
// keep what the visitor types, so a redraw (reason change, background update) never loses it
if (typeof document !== 'undefined' && !document.__rp9) {
  document.__rp9 = 1;
  document.addEventListener('input', e => { if (e.target && e.target.id === 'r-txt') view.p.txt = e.target.value; });
}
