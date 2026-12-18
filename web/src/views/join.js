/* Screen "join": moved out of legacy/app.js by tools/split_web_views.mjs (Phase 3 step 5). Code unchanged; loaded on first use (lazy, step 6); app.js calls each install function at the statement's original place. */
import { V, t, topbar } from '../legacy/app.js';
export function install_join_1(){
V.join=()=>topbar(t('joinT'))+`<main class="stack"><div class="hero"><div class="xs b" style="letter-spacing:.06em;opacity:.85">${t('joinKick').toUpperCase()}</div><div class="h-display" style="font-size:22px;font-weight:700;margin-top:6px">${t('joinH')}</div><div class="small" style="margin-top:6px;opacity:.92">${t('joinD')}</div></div>
 <label class="f">${t('jName')}<input id="j-name" autocomplete="name"></label>
 <label class="f">${t('jPhone')}<input id="j-phone" type="tel" inputmode="tel" autocomplete="tel" placeholder="+20 1xx xxx xxxx" dir="ltr"></label>
 <label class="f">${t('jKind')}<select id="j-kind">${['guide','driver','camel','felucca','hotel','clinic','other'].map(k=>`<option value="${k}">${t('jk_'+k)}</option>`).join('')}</select></label>
 <label class="f">${t('jCity')}<input id="j-city" placeholder="${t('jCityPh')}"></label>
 <label class="f">${t('jLangs')}<input id="j-langs" placeholder="EN, DE, FR" dir="ltr"></label>
 <label class="f">${t('jLic')}<input id="j-lic" placeholder="${t('jLicPh')}"></label>
 <label class="check"><input type="checkbox" id="j-ok"> <span>${t('jOk')}</span></label>
 <button class="btn" data-act="joinSend">${t('jSend')}</button><div class="xs muted" role="note">${t('jNote')} ${t('jOnlineOnly')} <a href="#" data-act="go" data-v="privacy">${t('privT')}</a></div></main>`;
}
