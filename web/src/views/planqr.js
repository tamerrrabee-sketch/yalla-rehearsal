/* Screen "planqr" (H7, repair sprint): the QR code is drawn on the phone. Opening this screen sends nothing anywhere;
   the plan (place ids and times only) goes into the QR or a link only after the visitor taps "Show QR code".
   Works offline. */
import qrcode from 'qrcode-generator';
import { MAXDAYS, V, ic, planLink, shareBlock, t, topbar, view } from '../legacy/app.js';

export function qrSvg(text) {
  const q = qrcode(0, 'M'); q.addData(text, 'Byte'); q.make();   // margin is in px: 16 = the 4-module quiet zone scanners need
  return q.createSvgTag({ cellSize: 4, margin: 16, scalable: true, alt: { text: t('qr9Alt') } });
}

export function install_planqr_1() {
  V.planqr = () => {
    const blk = shareBlock(), empty = blk === 'qr9Empty';   // retest: too many days / no usable share address are said up front
    const shown = !!view.p.show && !blk;
    let qr = '';
    if (shown) {
      try { qr = `<div class="qr9" role="img" aria-label="${t('qr9Alt')}">${qrSvg(planLink())}</div>`; }
      catch (_) { qr = `<p class="warn" role="alert">${t('qr9TooLong')}</p>`; }
    }
    return topbar(t('qrT')) + `<main class="stack qr9m">
<p class="small">${t('qr9What')}</p><p class="xs muted">${t('tr9Template')}</p>
${blk ? `<p class="note8" role="note">${ic('guide', 'currentColor', 20)}<span>${t(blk, { n: MAXDAYS })}</span></p>`
  : shown ? `${qr}<p class="small muted">${t('qrD')}</p>`
  : `<button class="btn" data-act="xQrShow">${ic('share', '#fff', 16)} ${t('qr9Show')}</button><p class="xs muted">${t('qr9Private')}</p>`}
${blk ? '' : `<div class="row wrap" style="gap:8px;justify-content:center"><button class="btn sec" data-act="xShareLink">${t('shareLink')}</button><button class="btn sec" data-act="xShareLink" data-mode="copy">${t('qr9Copy')}</button></div>`}
</main>`;
  };
}
if (typeof document !== 'undefined' && !document.__qr9) {
  document.__qr9 = 1;
  document.addEventListener('click', e => {
    const el = e.target.closest && e.target.closest('[data-act="xQrShow"]'); if (!el) return;
    view.p.show = 1; window.YallaApp && window.YallaApp.render();
  });
}
