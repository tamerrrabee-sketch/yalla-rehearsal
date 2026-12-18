// Historical ride entries no longer show simulated live tracking or fictitious drivers.
import { V, t, topbar } from '../legacy/app.js';
export function install_ride_1(){
  V.ride=()=>topbar(t('status_local'))+`<main class="stack"><div class="card" role="note">${t('estimateOnlyD')}</div><button class="btn sec" data-act="go" data-v="move">${t('qa_move')}</button></main>`;
}
