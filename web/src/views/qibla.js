/* Screen "qibla": moved out of legacy/app.js by tools/split_web_views.mjs (Phase 3 step 5). Code unchanged; loaded on first use (lazy, step 6); app.js calls each install function at the statement's original place. */
import { LIVE, V, qiblaBearing, t, topbar } from '../legacy/app.js';
export function install_qibla_1(){
V.qibla=()=>{const b=Math.round(qiblaBearing(LIVE.pos||[30.0444,31.2357]));return topbar(t('qbT'))+`<main class="stack" style="text-align:center"><div class="small muted">${t('qbD')}</div><div class="compass"><span class="n">N</span><div class="ar" id="qb-ar" style="transform:rotate(${b}deg)">➤</div></div><div class="b">${t('qbDeg',{d:b})}</div>${LIVE.pos?'':`<div class="xs" role="status">${t('qb9Cairo')}</div>`}<button class="btn sec" data-act="xQibla">${t('qbStart')}</button><div class="xs muted" id="qb-note"></div></main>`};
}
