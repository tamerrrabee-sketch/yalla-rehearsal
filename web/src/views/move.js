/* Screen "move": moved out of legacy/app.js by tools/split_web_views.mjs (Phase 3 step 5). Code unchanged; loaded on first use (lazy, step 6); app.js calls each install function at the statement's original place. */
import { L, PLACES, RIDES, S, V, egp, esc, t, topbar, view } from '../legacy/app.js';
let wired=false;
export function install_move_1(){
if(!wired){wired=true;document.addEventListener('change',e=>{const id=e.target&&e.target.id;if(view.name==='move'&&(id==='r-from'||id==='r-to'))view.p[id==='r-from'?'from':'to']=e.target.value})}   // P2: the chosen pair survives redraws
V.move=()=>{const st=view.p.st||'form';const dests=['pyramids','gem','khan','tahrir','coptic','azhar'];
 return topbar(t('moveT'))+`<main class="stack"><div class="card stack"><label class="f">${t('from')}<select id="r-from"><option value="hotel" ${(view.p.from||'hotel')==='hotel'?'selected':''}>${S.profile.hotel?esc(S.profile.hotel):t('myHotel')}</option><option value="airport" ${view.p.from==='airport'?'selected':''}>${t('mv9Apt')}</option>${dests.map(k=>`<option value="${k}" ${view.p.from===k?'selected':''}>${L(PLACES[k])}</option>`).join('')}</select></label>
 <label class="f">${t('to')}<select id="r-to">${dests.map((k,i)=>`<option value="${k}" ${(view.p.to||dests[1])===k?'selected':''}>${L(PLACES[k])}</option>`).join('')}</select></label>${st==='form'?`<button class="btn" data-act="searchRides">${t('seeOptions')}</button>`:''}</div>
 ${st==='loading'?`<div class="card" style="text-align:center"><div class="spinner"></div><div class="small muted" style="margin-top:10px">${t('searching')}</div></div>`:''}
 ${st==='error'?`<div class="card" style="text-align:center"><div class="small">${t('error')}</div><button class="btn sm" style="margin-top:10px" data-act="searchRides">${t('retry')}</button></div>`:''}
 ${st==='list'?`<div class="sec-title" style="margin:6px 0 0">${t('options')}</div>${RIDES.filter(r=>r.id!=='airport').map(r=>`<button class="opt" data-act="pickRide" data-r="${r.id}"><div class="row between"><div><div class="b">${t('t_'+r.id)}</div><div class="xs muted">${t('t_'+r.id+'D')}</div></div><div style="text-align:end"><div class="b">${egp(r.p)}</div><div class="xs muted">${t('estimate')} · ${t('demo')}</div></div></div></button>`).join('')}`:''}</main>`};
}
