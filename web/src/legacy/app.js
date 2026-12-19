/* Extracted from index.html by tools/extract_web.py (Phase 3, D-001). Legacy app code, unchanged except: data literals in src/data/, screens in src/views/. */
import data_T from '../data/T.json';
import data_T3 from '../data/T3.json';
import data_CITYPASS from '../data/CITYPASS.json';
import data_T5 from '../data/T5.json';
import data_T6 from '../data/T6.json';
import data_T7 from '../data/T7.json';
import data_T9 from '../data/T9.json';
import data_T11 from '../data/T11.json';
import data_T15 from '../data/T15.json';
import data_T23 from '../data/T23.json';
import data_T24 from '../data/T24.json';
import data_T26 from '../data/T26.json';
import data_T27 from '../data/T27.json';
import data_T28 from '../data/T28.json';
import data_T29 from '../data/T29.json';
import data_T30 from '../data/T30.json';
import data_PLACES from '../data/PLACES.json';
import data_GUIDES from '../data/GUIDES.json';
import data_ICONS from '../data/ICONS.json';
import data_PHOTOS from '../data/PHOTOS.json';
import data_PLACES_1 from '../data/PLACES_1.json';
import data_HOSP_3 from '../data/HOSP_3.json';
import { install_welcome_1 } from '../views/welcome.js';
import { install_ob1_1 } from '../views/ob1.js';
import { install_ob2_1 } from '../views/ob2.js';
import { install_ob3_1 } from '../views/ob3.js';
import { install_home_1 } from '../views/home.js';
import { install_trip_1 } from '../views/trip.js';
import { install_explore_1 } from '../views/explore.js';
import { install_place_1, install_place_2 } from '../views/place.js';
import { install_help_1 } from '../views/help.js';
import { install_alerts_1 } from '../views/alerts.js'; // Phase 11: team alerts, inbox, notifications
import { install_tools_1 } from '../views/tools.js';
import { install_before_1, install_before_2 } from '../views/before.js';
import { install_packing_1, install_packing_2 } from '../views/packing.js';
import { install_ramadan_1, install_ramadan_2 } from '../views/ramadan.js';
import { install_passport_1, install_passport_2 } from '../views/passport.js';
import { install_g_1, install_g_2 } from '../views/g.js';
import { install_budget_1, install_budget_2 } from '../views/budget.js';
import { install_bigtext_1, install_bigtext_2 } from '../views/bigtext.js';
import { install_data_1, install_data_2 } from '../views/data.js';
import { install_display_1, install_display_2 } from '../views/display.js';
const __lazyAll=[];
const ICON = "icons/mark.png";
const LOGO = "icons/logo.webp";
const app=document.getElementById('app');
// ---------------- storage ----------------
const KEY='yalla-demo-v1';
function load(){try{return JSON.parse(localStorage.getItem(KEY))||null}catch(e){return null}}
/* H4: saving to the phone can fail (storage full or blocked). Say so and keep the data in memory for a retry. */
function save(){if(!app.isConnected)return true;try{localStorage.setItem(KEY,JSON.stringify(S));if(window.__saveErr){window.__saveErr=0;saveBanner()}return true}catch(e){window.__saveErr=1;saveBanner();return false}}
function saveBanner(){let b=document.getElementById('save9');if(!window.__saveErr){if(b)b.remove();return}if(!b){b=document.createElement('div');b.id='save9';b.setAttribute('role','alert');document.body.appendChild(b)}
 b.innerHTML=`<span>${t('tr9SaveFail')}</span><button class="btn sm" data-act="xSaveRetry">${t('retry')}</button>`}
const defaultItin=[[{id:'pyramids',time:'08:00'},{id:'gem',time:'13:00'},{id:'khan',time:'19:00'}],[{id:'coptic',time:'09:30'},{id:'tahrir',time:'12:30'},{id:'felucca',time:'17:30'}],[]];
const defaults={lang:'en',onboarded:false,profile:{name:'',nationality:'DE',purpose:'ancient',who:'solo',budget:'mid',access:false,arrive:'',days:3,interests:['history','food']},currency:'EUR',itin:defaultItin,bookings:[],reports:[],visa:{},depart:{},care:{step:0,hospital:null}};
const stored=load();
let S={...defaults,...stored,profile:{...defaults.profile,...stored?.profile}};
for(const k of ['bookings','reports','itin'])if(!Array.isArray(S[k]))S[k]=defaults[k];
for(const k of ['visa','depart','care'])if(!S[k]||typeof S[k]!=='object')S[k]=defaults[k];
let view={name:S.onboarded?'home':'welcome',p:{}},stack=[];
// ---------------- i18n ----------------
const T=data_T;
Object.assign(T.en,{acct:'Your account',acctOff:'Cloud sync is not set up yet. Everything is saved on this phone.',acctWhy:'Create a free account to keep your bookings and reports safe and use them on any phone.',password:'Password (6+ characters)',signIn:'Sign in',signUp:'Create account',signOut:'Sign out',signedAs:'Signed in as',synced:'Synced',offlineSync:'Saved on phone',guestSync:'Guest · synced',install:'Install Yalla',installD:'Add Yalla to your home screen. It opens full-screen and works offline.',installIos:'On iPhone: tap the Share button, then “Add to Home Screen”.',installBtn:'Install',liveTemp:'Giza now',complaints:'Tourist complaints (24/7)'});
Object.assign(T.ar,{acct:'حسابك',acctOff:'المزامنة السحابية غير مفعّلة بعد. كل حاجة محفوظة على تليفونك.',acctWhy:'اعمل حساب مجاني عشان حجوزاتك وبلاغاتك تفضل محفوظة وتستخدمها من أي تليفون.',password:'كلمة السر (٦ حروف أو أكثر)',signIn:'تسجيل الدخول',signUp:'إنشاء حساب',signOut:'تسجيل الخروج',signedAs:'مسجّل باسم',synced:'متزامن',offlineSync:'محفوظ على التليفون',guestSync:'زائر · متزامن',install:'ثبّت يلا',installD:'ضيف يلا للشاشة الرئيسية. بيفتح بملء الشاشة وبيشتغل من غير إنترنت.',installIos:'على الآيفون: اضغط زر المشاركة، وبعدين «إضافة إلى الشاشة الرئيسية».',installBtn:'تثبيت',liveTemp:'الجيزة الآن',complaints:'شكاوى السياح (٢٤ ساعة)'});
const LIVE={temp:null,max:null,min:null};
const COORDS={pyramids:[29.9792,31.1342],gem:[29.9947,31.1196],khan:[30.0477,31.2623],azhar:[30.0406,31.2645],coptic:[30.0059,31.2302],tahrir:[30.0478,31.2336],felucca:[30.0367,31.2283],citadel:[30.0287,31.2599],koshary:[30.0503,31.2394],pharmacy:[30.0626,31.2197],hospital:[30.0384,31.2109],atm:[29.9870,31.2118]};
const isStandalone=()=>window.matchMedia('(display-mode: standalone)').matches||navigator.standalone===true||!!window.Capacitor;
const isIOS=()=>/iphone|ipad|ipod/i.test(navigator.userAgent);
const installCard=()=>{if(isStandalone())return '';if(window.__bip)return `<div class="card row between" style="margin-top:14px"><div><div class="b">${t('install')}</div><div class="xs muted" style="margin-top:2px">${t('installD')}</div></div><button class="btn sm" data-act="install">${t('installBtn')}</button></div>`;if(isIOS())return `<div class="card" style="margin-top:14px"><div class="b">${t('install')}</div><div class="xs muted" style="margin-top:4px;line-height:1.5">${t('installIos')}</div></div>`;return ''};
const acctCard=()=>{const C=window.YC;if(!C||!C.enabled)return `<div class="card"><div class="b">${t('acct')}</div><div class="xs muted" style="margin-top:4px">${t('acctOff')}</div></div>`;const u=C.user;const signed=u&&!u.is_anonymous;
 return `<div class="card stack" style="gap:10px"><div class="row between"><div class="b">${t('acct')}</div><span class="tag">${!navigator.onLine?t('offlineSync'):signed?t('synced'):u?t('guestSync'):t('offlineSync')}</span></div>${signed?`<div class="small">${t('signedAs')} <b>${esc(u.email||'')}</b></div><button class="btn sec" data-act="acctOut">${t('signOut')}</button>`:`<div class="xs muted" style="line-height:1.5">${t('acctWhy')}</div><label class="f">${t('acEmail')}<input id="a-email" type="email" autocomplete="email" inputmode="email"></label><label class="f">${t('password')}<input id="a-pw" type="password" autocomplete="current-password" minlength="6"></label><div class="row"><button class="btn" style="flex:1" data-act="acctIn">${t('signIn')}</button><button class="btn sec" style="flex:1" data-act="acctUp">${t('signUp')}</button></div>`}</div>`};
const T3=data_T3;
const T5=data_T5;Object.keys(T5).forEach(l=>Object.assign(T3[l],T5[l]));;const T6=data_T6;Object.keys(T6).forEach(l=>Object.assign(T3[l],T6[l]));;const T7=data_T7;Object.keys(T7).forEach(l=>Object.assign(T3[l],T7[l]));;const T8={"en":{"allCities":"All of Egypt","feeChecked":"Official price","feeCheck":"Check on the official site","hoursCheck":"Varies: check before you go","factsChecked":"Hours and prices checked in December 2026 with official sources. They can change.","accSrc":"accreditation source","pl5":"Luxor in 2 days","pl6":"Aswan and Abu Simbel in 2 days","pl7":"Alexandria in 1 day","city_cairo":"Cairo & Giza","city_luxor":"Luxor","city_aswan":"Aswan","city_alex":"Alexandria","city_sinai":"Sinai & Red Sea"},"ar":{"allCities":"كل مصر","feeChecked":"السعر الرسمي","feeCheck":"شوف الموقع الرسمي","hoursCheck":"بتختلف: اتأكد قبل ما تروح","factsChecked":"المواعيد والأسعار اتراجعت في ديسمبر ٢٠٢٦ من مصادر رسمية. ممكن تتغير.","accSrc":"مصدر الاعتماد","pl5":"الأقصر في يومين","pl6":"أسوان وأبو سمبل في يومين","pl7":"الإسكندرية في يوم","city_cairo":"القاهرة والجيزة","city_luxor":"الأقصر","city_aswan":"أسوان","city_alex":"الإسكندرية","city_sinai":"سيناء والبحر الأحمر"}};Object.keys(T8).forEach(l=>Object.assign(T3[l],T8[l]));;const T9=data_T9;Object.keys(T9).forEach(l=>Object.assign(T3[l],T9[l]));;const T10={"en":{"wk7T":"Next 7 days","fxT":"Exchange rates today","stOpen":"Open this place","storiesT":"Stories","compare":"Compare hospitals"},"ar":{"wk7T":"الـ ٧ أيام الجاية","fxT":"أسعار العملات النهارده","stOpen":"افتح المكان ده","storiesT":"حكايات","compare":"قارن بين المستشفيات"}};Object.keys(T10).forEach(l=>Object.assign(T3[l],T10[l]));;const T11=data_T11;Object.keys(T11).forEach(l=>Object.assign(T3[l],T11[l]));;const T12={"en":{"pcT":"Postcard","pcGreet":"Greetings from Egypt","pcShare":"Share","pcSave":"Save image","tkOpen":"{n} places open now","tkCairo":"Cairo time","nearT":"Also in this city","profTrav":"Traveller","profStamps":"{n} stamps"},"ar":{"pcT":"كارت بوستال","pcGreet":"تحياتي من مصر","pcShare":"شارك","pcSave":"احفظ الصورة","tkOpen":"{n} أماكن فاتحة دلوقتي","tkCairo":"الساعة في القاهرة","nearT":"كمان في نفس المدينة","profTrav":"مسافر","profStamps":"{n} أختام"}};Object.keys(T12).forEach(l=>Object.assign(T3[l],T12[l]));;const T15=data_T15;Object.keys(T15).forEach(l=>Object.assign(T3[l],T15[l]));;const T18={"en":{"cvAmt":"Amount in Egyptian pounds","cvEq":"is about","setGen":"Language and money","setLook":"Display","setSafe":"Safety","cityBest":"Best time to visit","mGood":"Best","mOk":"Good","mHot":"Very hot","pickDay":"Add to which day?","dayFree":"free day"},"ar":{"cvAmt":"المبلغ بالجنيه المصري","cvEq":"يساوي تقريبًا","setGen":"اللغة والفلوس","setLook":"الشكل","setSafe":"الأمان","cityBest":"أحسن وقت للزيارة","mGood":"الأحسن","mOk":"كويس","mHot":"حر جدًا","pickDay":"أضيفه لأي يوم؟","dayFree":"يوم فاضي"}};Object.keys(T18).forEach(l=>Object.assign(T3[l],T18[l]));;const T23=data_T23;Object.keys(T23).forEach(l=>Object.assign(T3[l],T23[l]));;const T24=data_T24;Object.keys(T24).forEach(l=>Object.assign(T3[l],T24[l]));const T26=data_T26;Object.keys(T26).forEach(l=>Object.assign(T3[l],T26[l]));const T27=data_T27;Object.keys(T27).forEach(l=>Object.assign(T3[l],T27[l]));const T28=data_T28;Object.keys(T28).forEach(l=>Object.assign(T3[l],T28[l]));const T29=data_T29;Object.keys(T29).forEach(l=>Object.assign(T3[l],T29[l]));const T30=data_T30;Object.keys(T30).forEach(l=>Object.assign(T3[l],T30[l]));
const currentCopy=new Set(['pay','payNote','cancelPolicy','cancelPending','sosHoldD','p3d','crSent','contactD','jThanks','jFailed','status_local','status_pending','estimateOnlyD','estimateOnlyAction']);
// H6 deadlines. Declared here, before any startup code: a deep link can open a lazy screen while this file is still running.
const OFF_DEADLINE=20000,LAZY_DEADLINE=12000;
function t(k,v){if(currentCopy.has(k))return (T[S.lang]&&T[S.lang][k])||T.en[k];if(v&&v.n===1&&((T3[S.lang]&&T3[S.lang][k+'_1']!==undefined)||(T[S.lang]&&T[S.lang][k+'_1']!==undefined)))k=k+'_1';let s=(T3[S.lang]&&T3[S.lang][k]!==undefined)?T3[S.lang][k]:(T[S.lang]&&T[S.lang][k]!==undefined)?T[S.lang][k]:(T.en[k]!==undefined?T.en[k]:k);if(v&&typeof s==='string')for(const x in v)s=s.replace('{'+x+'}',v[x]);return s}
const L=o=>o?(S.lang!=='en'&&S.lang!=='ar'&&o[S.lang]?o[S.lang]:S.lang==='ar'&&o.ar?o.ar:(S.lang!=='en'&&DICT[S.lang]&&DICT[S.lang][o.en])||o.en):'';
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
// ---------------- data (all sample) ----------------
const NAT={DE:{en:'Germany',ar:'ألمانيا'},GB:{en:'United Kingdom',ar:'المملكة المتحدة'},US:{en:'United States',ar:'الولايات المتحدة'},CN:{en:'China',ar:'الصين'},SA:{en:'Saudi Arabia',ar:'السعودية'},IT:{en:'Italy',ar:'إيطاليا'},FR:{en:'France',ar:'فرنسا'},IN:{en:'India',ar:'الهند'},NG:{en:'Nigeria',ar:'نيجيريا'}};
const RATE0={EGP:1,USD:0.02,EUR:0.019,GBP:0.016,SAR:0.077,AED:0.075,KWD:0.0063,CNY:0.15,JPY:3.1,INR:1.75,RUB:1.6,TRY:0.7,CHF:0.017,CAD:0.028,AUD:0.031};   // sanity reference for live rates
const RATES={EGP:1,USD:0.02,EUR:0.019,GBP:0.016,SAR:0.077,AED:0.075,KWD:0.0063,CNY:0.15,JPY:3.1,INR:1.75,RUB:1.6,TRY:0.7,CHF:0.017,CAD:0.028,AUD:0.031}; // demo rates
const SYM={EGP:'EGP',USD:'$',EUR:'€',GBP:'£',AED:'AED ',KWD:'KWD ',CNY:'¥',JPY:'¥',INR:'₹',RUB:'₽',TRY:'₺',CHF:'CHF ',CAD:'C$',AUD:'A$',SAR:'SAR'};
const PLACES=data_PLACES;
const GUIDES=data_GUIDES;
const RIDES=[{id:'metro',p:20,eta:0},{id:'eco',p:180,eta:6},{id:'private',p:350,eta:9},{id:'premium',p:600,eta:12},{id:'airport',p:750,eta:0}];
const FOOD=[
{en:'Koshary corner',ar:'ركن الكشري',type:{en:'Egyptian street food',ar:'أكل شارع مصري'},price:'$',km:0.8,r:4.7,halal:true,veg:true,c:'#D97706'},
{en:'Nile-view grill',ar:'مشويات على النيل',type:{en:'Grills & mezze',ar:'مشويات ومقبلات'},price:'$$',km:2.1,r:4.6,halal:true,veg:false,c:'#9A3412'},
{en:'Feteer bakery',ar:'مخبز الفطير',type:{en:'Feteer & sweets',ar:'فطير وحلويات'},price:'$',km:1.2,r:4.8,halal:true,veg:true,c:'#B45309'},
{en:'Ful & taameya stand',ar:'عربة فول وطعمية',type:{en:'Breakfast classic',ar:'فطار كلاسيكي'},price:'$',km:0.4,r:4.5,halal:true,veg:true,c:'#4D7C0F'},
{en:'Rooftop seafood',ar:'مأكولات بحرية على السطح',type:{en:'Seafood',ar:'مأكولات بحرية'},price:'$$$',km:3.5,r:4.4,halal:true,veg:false,c:'#0E7490'}];
const STAYS=[
{en:'Pyramids View Hotel',ar:'فندق إطلالة الأهرامات',area:{en:'Giza',ar:'الجيزة'},price:'$$',r:4.6,access:true,c:'#C98A2E'},
{en:'Zamalek Boutique',ar:'بوتيك الزمالك',area:{en:'Zamalek',ar:'الزمالك'},price:'$$$',r:4.7,access:true,c:'#0E6E6B'},
{en:'Downtown Hostel',ar:'هوستل وسط البلد',area:{en:'Downtown',ar:'وسط البلد'},price:'$',r:4.3,access:false,c:'#7A3E9D'},
{en:'Nile Family Suites',ar:'أجنحة النيل العائلية',area:{en:'Garden City',ar:'جاردن سيتي'},price:'$$',r:4.5,access:true,c:'#2B7A9B'}];
const FAIR=[
{en:'Taxi / ride, 5 km',ar:'تاكسي ٥ كم',lo:80,hi:150},{en:'Camel ride, 30 min',ar:'ركوب جمل ٣٠ دقيقة',lo:400,hi:700},{en:'Bottle of water, 1.5 L',ar:'زجاجة مياه ١٫٥ لتر',lo:10,hi:20},{en:'Plate of koshary',ar:'طبق كشري',lo:40,hi:80},{en:'Felucca, 1 hour',ar:'فلوكة ساعة',lo:500,hi:900},{en:'Horse carriage, 1 hour',ar:'حنطور ساعة',lo:400,hi:800},{en:'Public toilet tip',ar:'بقشيش دورة مياه',lo:5,hi:10},{en:'Guide tip, half day',ar:'بقشيش مرشد نصف يوم',lo:150,hi:300}];
const PHRASES=[['Hello','السلام عليكم','as-salāmu ʿalaykum'],['Thank you','شكرًا','shukran'],['No, thank you','لا، شكرًا','la, shukran'],['How much?','بكام؟','bikam?'],['Too expensive','غالي قوي','ghāli awi'],['Where is…?','فين…؟','fēn…?'],['Bathroom','الحمّام','el-ḥammām'],['Water','مية','mayya'],['Help!','الحقوني!','elḥaʾūni!'],['I don’t understand','مش فاهم','mish fāhim'],['Stop here, please','نزلني هنا لو سمحت','nazzilni hena law samaḥt'],['Hospital','مستشفى','mustashfa'],['Police','بوليس','būlīs'],['All good','تمام','tamām'],['Let’s go','يلا','yalla']];
const HOSP=[{en:'Hospital A',ar:'مستشفى أ',area:{en:'New Cairo',ar:'القاهرة الجديدة'},acc:'',q:''},{en:'Hospital B',ar:'مستشفى ب',area:{en:'Sheikh Zayed',ar:'الشيخ زايد'},acc:'',q:''}];
// ---------------- helpers ----------------
const ICONS=data_ICONS;
const ic=(n,c='currentColor',s=22)=>`<svg aria-hidden="true" data-i="${n}" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="${c}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ICONS[n]}</svg>`;
Object.assign(ICONS,{cloud:'<path d="M7 18a4.5 4.5 0 1 1 .9-8.9A6 6 0 0 1 19 11a3.5 3.5 0 0 1-.5 7z"/>',rain:'<path d="M7 15a4.5 4.5 0 1 1 .9-8.9A6 6 0 0 1 19 8a3.5 3.5 0 0 1-.5 7z"/><path d="M8 18l-1 3M12 18l-1 3M16 18l-1 3"/>',storm:'<path d="M7 15a4.5 4.5 0 1 1 .9-8.9A6 6 0 0 1 19 8a3.5 3.5 0 0 1-.5 7z"/><path d="m12 14-2 4h3l-2 4"/>',fog:'<path d="M4 9h16M3 13h18M5 17h14"/>',partsun:'<circle cx="8" cy="8" r="3"/><path d="M8 2v1.5M2 8h1.5M3.8 3.8l1 1M12.2 3.8l-1 1"/><path d="M9 19a3.5 3.5 0 1 1 .8-6.9A5 5 0 0 1 19 13a3 3 0 0 1-.5 6z"/>',walk:'<circle cx="13" cy="4" r="1.8"/><path d="m9 21 2.5-6.5L14 17v4M8 11l3-3.5 3 2 2.5 2.5M11.5 14.5 10 9"/>',lock:'<rect x="4" y="10" width="16" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>',image:'<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="m21 16-5-5-9 9"/>',clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',thermo:'<path d="M14 14.8V5a2 2 0 0 0-4 0v9.8a4 4 0 1 0 4 0z"/>',cash:'<rect x="2.5" y="6" width="19" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/><path d="M6 9.5v5M18 9.5v5"/>',sunset:'<path d="M12 4v5M5.6 9.6l1.4 1.4M18.4 9.6 17 11M3 16h18M7 16a5 5 0 0 1 10 0M8 20h8"/>',check:'<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>',pin:'<path d="M12 21s7-6.2 7-12a7 7 0 1 0-14 0c0 5.8 7 12 7 12z"/><circle cx="12" cy="9" r="2.5"/>',ticket:'<path d="M3 8a2 2 0 0 0 2-2h14a2 2 0 0 0 2 2v2a2 2 0 0 0 0 4v2a2 2 0 0 0-2 2H5a2 2 0 0 0-2-2v-2a2 2 0 0 0 0-4z"/><path d="M14 7v2M14 11v2M14 15v2"/>',temple:'<path d="M3 20h18M12 3 4 7v2h16V7z"/><path d="M6.5 9v11M10 9v11M14 9v11M17.5 9v11"/>',wave:'<path d="M2 15c2.5 0 2.5-2 5-2s2.5 2 5 2 2.5-2 5-2 2.5 2 5 2M2 19c2.5 0 2.5-2 5-2s2.5 2 5 2 2.5-2 5-2 2.5 2 5 2"/><circle cx="16" cy="7" r="3"/>',cross:'<rect x="3" y="3" width="18" height="18" rx="4"/><path d="M12 8v8M8 12h8"/>',cap:'<path d="m2 9 10-5 10 5-10 5z"/><path d="M6 11v5c3 2.5 9 2.5 12 0v-5M22 9v5"/>',case:'<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2M3 13h18"/>',users:'<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 7M18 13.5a6.5 6.5 0 0 1 3.5 6.5"/>',leaf:'<path d="M5 19C5 10 10 5 20 4c-1 10-6 15-15 15zM5 19l8-8"/>',scale:'<path d="M12 3v18M7 21h10M4 7h16M4 7l-2.5 6a3 3 0 0 0 5 0zM20 7l-2.5 6a3 3 0 0 0 5 0z"/>',zap:'<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>',offline:'<path d="M2 8.5a15 15 0 0 1 5-2.8M10 5a15 15 0 0 1 12 3.5M5 12a10 10 0 0 1 4-2M15.5 10.3A10 10 0 0 1 19 12M8.5 15.5a5 5 0 0 1 7 0M3 3l18 18"/><circle cx="12" cy="19" r=".8"/>',access:'<circle cx="12" cy="4.5" r="1.8"/><path d="M12 7.5v6h5l2 5M9 10a6 6 0 1 0 6 8"/>',star:'<path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/>'});
function ratesAt(){try{return (JSON.parse(localStorage.getItem('yalla-rates')||'null')||{}).at||null}catch(_){return null}}
// Phase 8 trust layer: where each figure comes from and how old it is.
// kind: live (fetched from a named source), guide (checked by the Yalla team), est (calculated estimate), ex (example only), stale, off (unavailable)
function ratesInfo(){let c=null;try{c=JSON.parse(localStorage.getItem('yalla-rates')||'null')}catch(_){}if(!c||!c.at)return {kind:'off'};const pub=c.pub||c.at,age=Date.now()-pub;return {kind:age>36*3600000?'stale':'live',pub,at:c.at}}
function wxInfo(){let c=null;try{c=JSON.parse(localStorage.getItem('yalla-wx')||'null')}catch(_){}return c&&c.at?{at:c.at,stale:Date.now()-c.at>3*3600000}:null}
const fmtWhen8=ms=>new Date(ms).toLocaleString(LOCALE[S.lang]||'en-GB',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit',timeZone:'Africa/Cairo'});
function src8(kind,text){const I={live:'check',guide:'doc',est:'scale',ex:'guide',stale:'clock',off:'offline'}[kind]||'doc';return `<span class="src8 src8-${kind}">${ic(I,'currentColor',13)}<span>${text}</span></span>`}
// What SOS and Safe ride actually do. Used on Help, Settings and Safe ride, so every place says the same thing.
function safetyHow(kind){const rows=kind==='ride'?[['srW1','srW1d'],['srW2','srW2d'],['srW3','srW3d'],['srW4','srW4d']]:[['sosW1','sosW1d'],['sosW2','sosW2d'],['sosW3','sosW3d'],['sosW4','sosW4d']];
 return `<details class="how8"${kind==='ride'?' open':''}><summary>${ic('help','currentColor',18)}<span>${t(kind==='ride'?'srHowT':'sosHowT')}</span></summary><dl>${rows.map(([a,b])=>`<dt>${t(a)}</dt><dd>${t(b)}</dd>`).join('')}</dl></details>`}
const egp=n=>'EGP '+Number(n).toLocaleString('en-US');
const PHOTOS=data_PHOTOS;
const thumbBg=(k,c,dim)=>PHOTOS[k]?`background:${dim?'linear-gradient(rgba(19,32,43,.38),rgba(19,32,43,.38)),':''}url(photos/${k}-t.webp) center/cover,${c}`:`background:${c}`;
const minWhen=()=>{const d=new Date(Date.now()+60*60*1000);d.setMinutes(d.getMinutes()-d.getTimezoneOffset());return d.toISOString().slice(0,16)};
const fmtWhen=w=>{if(!w)return '';const d=new Date(w);if(isNaN(d))return '';const o={weekday:'short',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'};if(/(Z|[+-]\d\d:\d\d)$/.test(w))o.timeZone='Africa/Cairo';return d.toLocaleString(LOCALE[S.lang]||'en-GB',o)};
const canCancel=b=>!!b.cloudId&&['confirmed','accepted'].includes(b.status);
const LANGS={en:'English',ar:'العربية',fr:'Français',de:'Deutsch',ru:'Русский',zh:'中文'};const LSHORT={en:'EN',ar:'ع',fr:'FR',de:'DE',ru:'RU',zh:'中'};
const DICT={},PHR={};const LOCALE={ar:'ar-EG',fr:'fr-FR',de:'de-DE',ru:'ru-RU',zh:'zh-CN'};
// P2 language packs: a pack that is slow, missing or broken never half-switches the app; it times out after 15 s.
function packGet(u){const c=typeof AbortController!=='undefined'?new AbortController():null;const to=setTimeout(()=>c&&c.abort(),15000);return fetch(u,c?{signal:c.signal}:{}).then(r=>{if(!r.ok)throw new Error('pack '+r.status);return r.json()}).finally(()=>clearTimeout(to))}
function loadLang(l){if(l==='en'||l==='ar'||(T[l]&&T3[l]))return Promise.resolve();return Promise.all([packGet('lang/'+l+'.json'),packGet('lang/'+l+'-x.json')]).then(([j,x])=>{T[l]=j.t;DICT[l]=j.d;PHR[l]=j.p;T3[l]=Object.assign(T3[l]||{},x)})}
function langSheet(){const prior=document.activeElement,o=document.createElement('div');o.className='overlay';o.setAttribute('role','presentation');o.innerHTML=`<div class="sheet stack" role="dialog" aria-modal="true" aria-label="${t('language')}"><div class="b" style="font-size:17px">${t('language')}</div>${Object.keys(LANGS).map(k=>`<button class="opt lgo ${S.lang===k?'on':''}" data-act="pickLang" data-l="${k}" lang="${k}"><span class="lgf" aria-hidden="true">${{en:'🇬🇧',ar:'🇪🇬',fr:'🇫🇷',de:'🇩🇪',ru:'🇷🇺',zh:'🇨🇳'}[k]||'🌐'}</span><b>${LANGS[k]}</b></button>`).join('')}</div>`;o.addEventListener('click',e=>{if(e.target===o){o.remove();prior&&prior.focus()}});o.addEventListener('keydown',e=>{if(e.key==='Escape'){o.remove();prior&&prior.focus()}else if(e.key==='Tab'){const f=[...o.querySelectorAll('button:not([disabled])')];if(!f.length)return;if(e.shiftKey&&document.activeElement===f[0]){e.preventDefault();f.at(-1).focus()}else if(!e.shiftKey&&document.activeElement===f.at(-1)){e.preventDefault();f[0].focus()}}});document.body.appendChild(o);o.querySelector('button')?.focus()}
function buildPlan(P){const I=P.interests||[];const M={markets:['khan'],shopping:['khan'],nile:['felucca'],food:['koshary'],nature:['azhar'],history:['tahrir','citadel','coptic']};
 const order=['pyramids','gem'];const add=k=>{if(!order.includes(k))order.push(k)};I.forEach(i=>(M[i]||[]).forEach(add));if(P.purpose==='ancient')M.history.forEach(add);
 ['khan','tahrir','felucca','azhar','citadel','coptic'].forEach(add);const ks=order.filter(k=>PLACES[k]&&(!P.access||PLACES[k].access));
 const days=Math.max(1,Math.min(7,+P.days||3)),per=Math.min(3,Math.max(1,Math.ceil(ks.length/days))),eve=['khan','felucca','azhar','koshary'],slots={1:['10:00'],2:['09:00','17:30'],3:['08:30','12:30','18:30']};const plan=[];
 for(let d=0;d<days;d++){const day=ks.splice(0,per);day.sort((a,b)=>eve.includes(a)-eve.includes(b));plan.push(day.map((id,i)=>({id,time:slots[day.length][i]})))}
 return plan.some(d=>d.length)?plan:[[{id:'gem',time:'10:00'}]]}
const distKm=k=>{const c=COORDS[k],p=LIVE.pos;if(!c||!p)return null;const R=6371,toR=x=>x*Math.PI/180,dLa=toR(c[0]-p[0]),dLo=toR(c[1]-p[1]);const a=Math.sin(dLa/2)**2+Math.cos(toR(p[0]))*Math.cos(toR(c[0]))*Math.sin(dLo/2)**2;return 2*R*Math.asin(Math.sqrt(a))};
const tripDate=i=>{if(!S.profile.arrive)return null;const d=new Date(S.profile.arrive+'T12:00');d.setDate(d.getDate()+i);return d.toISOString().slice(0,10)};
const wxIcon=c=>`<span class="wx8" role="img" aria-label="${t(c===0?'wxClear':c<=3?'wxPartly':c<=48?'wxFog':c<=82?'wxRain':c>=95?'wxStorm':'wxCloud')}">${ic(c===0?'sun':c<=3?'partsun':c<=48?'fog':c<=82?'rain':c>=95?'storm':'cloud','currentColor',18)}</span>`;
function loadTripData(){if(!S.profile.arrive)return;const ck='yalla-fc',now=Date.now();let c=null;try{c=JSON.parse(localStorage.getItem(ck)||'null')}catch(_){}
 if(c&&now-c.at<3*3600000){LIVE.fc=c.fc}else fetch('https://api.open-meteo.com/v1/forecast?latitude=30.04&longitude=31.24&daily=temperature_2m_max,temperature_2m_min,weather_code&forecast_days=16&timezone=Africa%2FCairo').then(r=>r.json()).then(j=>{const fc={};j.daily.time.forEach((d,i)=>fc[d]=[Math.round(j.daily.temperature_2m_max[i]),Math.round(j.daily.temperature_2m_min[i]),j.daily.weather_code[i]]);LIVE.fc=fc;try{localStorage.setItem(ck,JSON.stringify({at:now,fc}))}catch(_){}if(view.name==='trip')render()}).catch(()=>{});
 const yrs=[...new Set([0,(+S.profile.days||3)-1].map(i=>(tripDate(i)||'').slice(0,4)).filter(Boolean))];LIVE.hol=LIVE.hol||{};
 yrs.forEach(y=>{const hk='yalla-hol-'+y;let h=null;try{h=JSON.parse(localStorage.getItem(hk)||'null')}catch(_){}
  const use=list=>{list.forEach(x=>LIVE.hol[x.date]={en:x.name,ar:x.localName});if(view.name==='trip')render()};
  if(h)use(h);else fetch('https://date.nager.at/api/v3/PublicHolidays/'+y+'/EG').then(r=>r.json()).then(list=>{try{localStorage.setItem(hk,JSON.stringify(list))}catch(_){}use(list)}).catch(()=>{})})}
const conv=n=>{const c=S.currency;if(c==='EGP')return '';const v=n*RATES[c];return '≈ '+SYM[c]+(v<10?v.toFixed(2):Math.round(v));};
const demoTag=()=>`<span class="tag demo">${t('demo')}</span>`;
function toast(msg,ms=2400){document.querySelectorAll('.toast').forEach(x=>x.remove());const d=document.createElement('div');d.className='toast';d.setAttribute('role','status');d.textContent=msg;document.body.appendChild(d);setTimeout(()=>d.remove(),ms)}
function go(name,p={},push=true){LIVE.rsAsk=0;if(push)stack.push(view);view={name,p};hPush();render();window.scrollTo(0,0)}
function back(){if(history.state&&history.state.yh&&history.state.prev){history.back();return}view=stack.pop()||{name:'home',p:{}};render()}
// P2 history: every screen change is a browser history entry, so the phone's Back/Forward move inside the app.
// Each entry holds a copy of the screen and the in-app stack; screens set without go() replace the current entry.
let hSeq=Date.now();
function hSnap(){try{return structuredClone({v:view,s:stack})}catch(_){return {v:{name:view.name,p:{}},s:stack.map(x=>({name:x.name,p:{}}))}}}
function hPush(){try{history.pushState({yh:++hSeq,prev:true,...hSnap()},'')}catch(_){}}
function hSync(){try{const st=history.state;if(!st||!st.yh||!st.v||st.v.name!==view.name)history.replaceState({yh:(st&&st.yh)||++hSeq,prev:!!(st&&st.prev),...hSnap()},'')}catch(_){}}
if(typeof window!=='undefined')window.addEventListener('popstate',e=>{const st=e.state;if(!st||!st.yh||!st.v)return;
 view=st.v;stack=Array.isArray(st.s)?st.s:[];
 if(S.onboarded&&/^(welcome|ob\d|lang)$/.test(view.name)){view={name:'home',p:{}};stack=[]}   // never back into finished onboarding
 LIVE.rsAsk=0;render();window.scrollTo(0,0)});
let langReq=0;   // only the latest choice wins if two packs are still loading
function setLang(l){if(!LANGS[l])l='en';const id=++langReq;const slow=setTimeout(()=>{if(id===langReq)toast(t('lg9Loading',{l:LANGS[l]}))},400);
 loadLang(l).then(()=>{clearTimeout(slow);if(id!==langReq)return;S.lang=l;delete S.langPref;save();render()},()=>{clearTimeout(slow);if(id!==langReq)return;toast(t('lg9FailKeep',{l:LANGS[l]}))})}
// Phase 8 premium: desktop shell pieces (side-menu wordmark, skyline art, top-right bar). Hidden below 1024 px.
const ANKH8='<svg class="nav-ankh" aria-hidden="true" viewBox="0 0 24 40" width="22" height="36" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><ellipse cx="12" cy="8" rx="6" ry="7"/><path d="M12 15v23M3 19h18"/></svg>';
const SKY8='<svg viewBox="0 0 240 150" preserveAspectRatio="xMidYMax meet" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round"><path d="M0 150V128h18v-14l9-10 9 10v14h10V92l6-14 6 14v36h14V112c0-14 22-14 22 0v16h12V70l5-18 5 18v58h12v-20c0-20 34-20 34 0v20h10V96l6-12 6 12v32h12v-10l8-8 8 8v10h22v22"/><path d="M105 52v-8M158 108v-6M98 128h20M136 128h40"/><path d="M8 150c4-22 2-40-4-52M4 98c6-2 14 0 18 6M4 98c-4 4-6 10-4 16M226 150c-3-20-1-36 6-48M232 102c-6-2-14 0-18 6M232 102c4 4 6 10 4 16"/><path d="M0 150h240" stroke-width="1"/></svg>';
function deskBar(){const n=(Array.isArray(S.inbox)?S.inbox.filter(x=>!x.seen).length:0),nm=(S.profile&&S.profile.name)||'',ini=(nm.trim()[0]||'').toUpperCase();
 return `<div class="dbar" role="navigation" aria-label="${t('d8Bar')}"><button class="dsearch" data-act="nav" data-v="search">${ic('search','currentColor',18)}<span>${t('d8Search')}</span></button>${LIVE.temp!=null?`<span class="dchip ltr" title="${t('d8Wx')}">${ic('sun','#C99A43',18)}<b>${LIVE.temp}°C</b><small>${t('d8Cairo')}</small></span>`:''}<button class="dicon" data-act="nav" data-v="favs" aria-label="${t('d8Favs')}">${ic('heart','currentColor',20)}</button><button class="dicon" data-act="nav" data-v="inbox" aria-label="${t('in8T')}${n?` (${n})`:''}">${ic('bell','currentColor',20)}${n?`<span class="dbadge">${n>9?'9+':n}</span>`:''}</button><button class="davatar" data-act="nav" data-v="settings" aria-label="${t('d8Profile')}">${ini?esc(ini):ic('user','currentColor',20)}</button></div>`}
const topbar=(title,opts={})=>`<div class="top">${opts.noBack?'':`<button class="iconbtn" data-act="back" aria-label="${t('back')}">${ic('back')}</button>`}<h1 class="h-display">${title}</h1>${opts.right||''}<button class="lang" data-act="lang" aria-label="${t('language')}: ${LSHORT[S.lang]||'EN'}">${ic('globe','currentColor',16)} ${LSHORT[S.lang]||'EN'}</button></div>`;
// ---------------- views ----------------
const V={};
install_welcome_1();
const prog=n=>`<div class="progress">${[1,2,3].map(i=>`<span class="${i<=n?'on':''}"></span>`).join('')}</div>`;
install_ob1_1();
install_ob2_1();
install_ob3_1();
install_home_1();
V.visa=__lazyView('visa',()=>import('../views/visa.js').then(m=>m.install_visa_1()));
V.arrival=__lazyView('arrival',()=>import('../views/arrival.js').then(m=>m.install_arrival_1()));
install_trip_1();
install_explore_1();
install_place_1();
V.guides=__lazyView('guides',()=>import('../views/guides.js').then(m=>m.install_guides_1()));
V.guide=__lazyView('guide',()=>import('../views/guide.js').then(m=>m.install_guide_1()));
V.move=__lazyView('move',()=>import('../views/move.js').then(m=>m.install_move_1()));
V.checkout=__lazyView('checkout',()=>import('../views/checkout.js').then(m=>m.install_checkout_1()));
V.confirmed=__lazyView('confirmed',()=>import('../views/confirmed.js').then(m=>m.install_confirmed_1()));
V.ride=__lazyView('ride',()=>import('../views/ride.js').then(m=>m.install_ride_1()));
V.bookings=__lazyView('bookings',()=>import('../views/bookings.js').then(m=>m.install_bookings_1()));
V.report=__lazyView('report',()=>import('../views/report.js').then(m=>m.install_report_1()));
V.price=__lazyView('price',()=>import('../views/price.js').then(m=>m.install_price_1()));
V.eat=__lazyView('eat',()=>import('../views/eat.js').then(m=>m.install_eat_1()));
V.stay=__lazyView('stay',()=>import('../views/stay.js').then(m=>m.install_stay_1()));
V.care=__lazyView('care',()=>import('../views/care.js').then(m=>m.install_care_1()));
install_help_1();
install_alerts_1();
V.join=__lazyView('join',()=>import('../views/join.js').then(m=>m.install_join_1()));
V.rate=__lazyView('rate',()=>import('../views/rate.js').then(m=>m.install_rate_1()));
V.privacy=__lazyView('privacy',()=>import('../views/privacy.js').then(m=>m.install_privacy_1()));
V.careReq=__lazyView('careReq',()=>import('../views/careReq.js').then(m=>m.install_careReq_1()));
V.settings=__lazyView('settings',()=>import('../views/settings.js').then(m=>m.install_settings_1()));
// ---------------- render ----------------
let announcedRoute='';let renderedView='';
/* Phase 8b: one premium photo header for the secondary screens (same look as Explore and the destination pages). Photos are licensed; credit shown on the photo. */
const PG8={help:'aswanfelucca',tools:'gem',bookings:'felucca',guides:'luxortemple',passport:'abusimbel',ask:'nubia',phrases:'coptic',favs:'siwa',search:'citadel',plans:'saqqara',eat:'nileview',stay:'hurghada',move:'own-felucca',price:'khan',packing:'whitedesert',budget:'pyramids',nearby:'azhar'};
function pg8Head(html){const v=view.name,k=PG8[v];if(!k||!/<main[^>]*>/.test(html))return html;const c=PHOTOS[k],own=k.startsWith('own-');const cr=c?`${t('photoBy')} ${esc(c.by)} · ${esc(c.lic)}`:own?t('st12Photo'):'';
 const h=`<section class="pg8" aria-labelledby="pg8t"><img src="photos/${k}.webp" alt="" width="900" height="600" decoding="async"><span class="pg8s" aria-hidden="true"></span><h2 class="pg8t" id="pg8t">${t('pg8_'+v)}</h2>${cr?`<span class="pg8c" dir="ltr">${cr}</span>`:''}</section>`;
 return html.replace(/<main[^>]*>/,m=>m+h)}
function render(){
 if(!app.isConnected)return;hSync();
 document.body.dataset.view=view.name;document.documentElement.lang=S.lang;document.documentElement.dir=S.lang==='ar'?'rtl':'ltr';
 const disclosure='[data-home-more],[data-help-group]';const opened=renderedView===view.name?[...app.querySelectorAll(disclosure)].map(el=>el.open):[];renderedView=view.name;
 const fn=V[view.name]||V.home;let html=pg8Head(fn());
 const inOb=['welcome','ob1','ob2','ob3'].includes(view.name);
 if(!inOb){html+=`<nav class="nav" aria-label="${t('mainNav')}"><button class="nav-logo" data-act="nav" data-v="home"><img src="${LOGO}" alt="Yalla"><span class="nav-word">${ANKH8}<span><b>Yalla</b> <small>${t('d8Tag')}</small></span></span></button>${[['home','home'],['explore','explore'],['sos'],['trip','mytrip'],['help','help']].map(([v,k])=>v==='sos'?`<div class="sos-slot"><button class="sos-fab" id="sos" aria-label="SOS${S.lang==='ar'?'،':','} ${t('sosHold')}"><span class="ring"></span>SOS</button><span class="sos-hint">${t('sosHint')}</span></div>`:`<button class="${view.name===v?'on':''}" data-act="nav" data-v="${v}" ${view.name===v?'aria-current="page"':''}>${ic(v==='trip'?'trip':v)}${t(k)}</button>`).join('')}<div class="nav-extra">${[['tools','bulb','toolsT'],['ask','chat','ask8T'],['citypass','flag','cpT'],['bookings','list','bookingsT'],['settings','gear','settings']].map(([v,i,k])=>`<button class="${view.name===v?'on':''}" data-act="nav" data-v="${v}" ${view.name===v?'aria-current="page"':''}>${ic(i)}${t(k)}</button>`).join('')}</div><button class="nav-lang" data-act="lang" aria-label="${t('language')}: ${LSHORT[S.lang]||'EN'}">${ic('globe','currentColor',18)} ${LSHORT[S.lang]||'EN'}</button><div class="nav-art" aria-hidden="true">${SKY8}</div></nav>${deskBar()}`}
 app.innerHTML=html;app.querySelectorAll(disclosure).forEach((el,i)=>{if(opened[i])el.open=true});const announcement=document.getElementById('route-announcement');if(announcement){const heading=app.querySelector('h1,h2,[role=heading]');const label=heading?.textContent.trim();const key=S.lang+':'+view.name+':'+(view.p.id||'')+':'+label;if(label&&key!==announcedRoute){announcement.textContent=label;announcedRoute=key;}}bindInputs();initMap();heroFx();screenEnter();{const dk=S.theme==='dark'||(S.theme==='auto'&&matchMedia('(prefers-color-scheme: dark)').matches);document.documentElement.classList.toggle('dark',dk);document.documentElement.classList.toggle('big',S.textSize==='big');const m=document.querySelector('meta[name=theme-color]');if(m)m.content=dk?'#0F1A21':'#0E6E6B'}
}
function initMap(){const el=document.getElementById('lmap');if(!el||!window.L)return;const cat=view.p.cat||'all',acc=!!view.p.acc;const keys=Object.keys(PLACES).filter(k=>COORDS[k]&&(cat==='all'||PLACES[k].cat===cat)&&(!acc||PLACES[k].access));
 const LF=window.L;el.innerHTML='';el.removeAttribute('role');el.style.height='420px';const m=LF.map(el,{zoomControl:true}).setView([30.02,31.2],11);
 LF.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'© OpenStreetMap'}).addTo(m);
 const pts=[];keys.forEach(k=>{const p=PLACES[k];const mk=LF.circleMarker(COORDS[k],{radius:9,color:'#fff',weight:2,fillColor:p.color,fillOpacity:1}).addTo(m);mk.bindTooltip((S.favs&&S.favs.includes(k)?'♥ ':'')+L(p));mk.on('click',()=>go('place',{id:k}));pts.push(COORDS[k])});
 if(LIVE.pos){LF.circleMarker(LIVE.pos,{radius:8,color:'#fff',weight:3,fillColor:'#1E6FE8',fillOpacity:1}).addTo(m).bindTooltip(t('meOnMap'));pts.push(LIVE.pos)}if(pts.length>1)m.fitBounds(pts,{padding:[30,30]});setTimeout(()=>m.invalidateSize(),50)}
function bindInputs(){
 const nat2=document.getElementById('f-nat2');if(nat2)nat2.onchange=e=>{S.profile.nationality=e.target.value;save();render()};
 const sl=document.getElementById('s-lang');if(sl)sl.onchange=e=>setLang(e.target.value);
 const sc=document.getElementById('s-cur');if(sc)sc.onchange=e=>{S.currency=e.target.value;save();toast('✓')};
 const pq=document.getElementById('pq');if(pq){pq.oninput=e=>{view.p.q=e.target.value;const pos=e.target.selectionStart;render();const n=document.getElementById('pq');n.focus();try{n.setSelectionRange(pos,pos)}catch(_){}}}
 const bill=document.getElementById('bill');if(bill)bill.onchange=e=>{view.p.bill=Math.max(0,+e.target.value||0);render()};
 document.querySelectorAll('[data-act=time]').forEach(el=>el.onchange=e=>{S.itin[view.p.day||0][+el.dataset.i].time=e.target.value;save()});
 const sos=document.getElementById('sos');if(sos)bindSOS(sos);
}
// ---------------- SOS (hold 3s) ----------------
function bindSOS(btn){let tm=null,start=0,raf=null;const ring=btn.querySelector('.ring');
 const down=e=>{e.preventDefault();start=Date.now();toastHold();const step=()=>{const p=Math.min(1,(Date.now()-start)/3000);ring.style.borderColor=`rgba(194,65,12,${.25+.75*p})`;ring.style.transform=`scale(${1+.35*p})`;if(p<1)raf=requestAnimationFrame(step)};step();tm=setTimeout(()=>{up();openSOS()},3000)};
 const up=()=>{clearTimeout(tm);cancelAnimationFrame(raf);ring.style.transform='';ring.style.borderColor=''};
 btn.addEventListener('pointerdown',down);['pointerup','pointerleave','pointercancel'].forEach(ev=>btn.addEventListener(ev,up));
 btn.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();if(!e.repeat)openSOS()}});
}
let holdToastShown=0;function toastHold(){if(Date.now()-holdToastShown>3000){holdToastShown=Date.now();toast(t('holding'))}}
function openSOS(){
 if(document.getElementById('sos-dialog'))return;
 const prior=document.activeElement,o=document.createElement('div');
 o.id='sos-dialog';o.className='overlay';o.setAttribute('role','dialog');o.setAttribute('aria-modal','true');o.setAttribute('aria-labelledby','sos-h');
 const close=()=>{o.remove();if(prior?.isConnected)prior.focus();else document.getElementById('sos')?.focus()};
 o.innerHTML=`<div class="sheet stack" style="text-align:center"><h2 class="h-display" id="sos-h">${t('sosTools')}</h2><p class="small" id="sos-d" role="status">${t('sosToolsD')}</p>
 <div class="sos-call-grid">${[['police','122'],['ambulance','123'],['touristPolice','126']].map(([k,n])=>`<a class="btn sos-call" href="tel:${n}">${t(k)} <b class="ltr">${n}</b></a>`).join('')}</div><div class="xs muted">${t('verifyNums')}</div>
 <button class="btn sec" data-record>${t('sosRecord')}</button><button class="btn dark" data-act="sosShare">${ic('share','#fff',18)} ${t('sosShare')}</button>${S.emergency&&S.emergency.phone?`<a class="btn sec" style="display:grid;place-items:center;text-decoration:none" href="tel:${esc(S.emergency.phone.replace(/[^\d+]/g,''))}">${t('callEm')} · ${esc(S.emergency.name||S.emergency.phone)}</a>`:''}${S.med&&(S.med.blood||S.med.allergy||S.med.cond)?`<div class="card small" style="text-align:start;border-color:#F5C8B2"><div class="b" style="color:var(--sos)">${t('medT')} · <span lang="ar" dir="rtl">معلومات طبية</span></div>${S.med.blood?`<div><span lang="ar">فصيلة الدم</span> / ${t('medBlood')}: <b class="ltr">${esc(S.med.blood)}</b></div>`:''}${S.med.allergy?`<div><span lang="ar">حساسية</span> / ${t('medAllergy').replace(/\s*[(（].*$/,'')}: <b>${esc(S.med.allergy)}</b></div>`:''}${S.med.cond?`<div><span lang="ar">أمراض أو أدوية</span> / ${t('medCond')}: <b>${esc(S.med.cond)}</b></div>`:''}</div>`:''}<button class="btn sec" data-close>${t('back')}</button></div>`;
 o.addEventListener('click',async e=>{
   if(e.target===o||e.target.closest('[data-close]')){close();return}
   const btn=e.target.closest('[data-record]');if(!btn||btn.getAttribute('aria-disabled')==='true')return;
   const status=o.querySelector('#sos-d');const cloud=window.YC;
   if(!navigator.onLine||!cloud?.enabled||!cloud.sendSOS){status.textContent=t('sosNotRecorded');return}
   btn.setAttribute('aria-disabled','true');status.textContent=t('sosRecording');
   try{const r=await cloud.sendSOS();status.textContent=r?.ok?t(r.location?'sosRecordedWithLocation':'sosRecordedNoLocation'):t(['offline','auth'].includes(r?.code)?'sosNotRecorded':'sosUnverified')}
   catch(_){status.textContent=t('sosUnverified')}
 });
 o.addEventListener('keydown',e=>{e.stopPropagation();if(e.key==='Escape'){e.preventDefault();close();return}if(e.key==='Tab'){const f=[...o.querySelectorAll('a[href],button:not([disabled])')];if(e.shiftKey&&document.activeElement===f[0]){e.preventDefault();f.at(-1)?.focus()}else if(!e.shiftKey&&document.activeElement===f.at(-1)){e.preventDefault();f[0]?.focus()}}});
 document.body.appendChild(o);o.querySelector('a')?.focus();
}
// ---------------- actions ----------------
function steps(n){return `<ol class="bsteps" aria-label="${t('stepsLabel')}">${['stepDetails','stepConfirm','stepCode'].map((k,i)=>`<li class="${i<n?'done':''}${i===n?' now':''}"${i===n?' aria-current="step"':''}><span>${i<n?'✓':i+1}</span>${t(k)}</li>`).join('')}</ol>`}
function codeOf(b){return canCancel(b)?(b.code?esc(b.code):`<button class="pill" data-act="renewCode" data-id="${esc(b.id)}">${t('codeNew')}</button>`):`<span class="xs muted">—</span>`}
const bookingInFlight=new Set();
async function submitBooking(b){
 if(bookingInFlight.has(b.id)||b.cloudId)return;
 bookingInFlight.add(b.id);b.status='sending';save();render();
 try{
   const r=await window.YC?.saveBooking?.(b);
   if(r?.ok===true&&r.id&&r.status){if(!b.cloudId)b.status=r.status;b.cloudId=r.id;b.code=['confirmed','accepted'].includes(r.status)?r.code||'':'';if(Number.isFinite(r.total))b.total=r.total;}
   else if(!b.cloudId)b.status=r?.code==='rejected'?'rejected':r?.code==='account'?'wrongAccount':'pending';
 }catch(_){if(!b.cloudId)b.status='pending'}
 finally{bookingInFlight.delete(b.id);save();if(['confirmed','bookings'].includes(view.name))render()}
}
function addBooking(b){
 b.id='b'+(globalThis.crypto?.randomUUID?.()||Date.now()+'-'+Math.random().toString(36).slice(2));
 b.code='';b.status='pending';S.bookings.push(b);save();
 go('confirmed',{id:b.id});void submitBooking(b);
}
document.addEventListener('click',async e=>{const el=e.target.closest('[data-act]');if(!app.isConnected||!el?.isConnected||el.tagName==='INPUT'&&el.type!=='checkbox')return;const a=el.dataset.act,d=el.dataset;
 switch(a){
 case 'back':back();break;
 case 'lang':langSheet();break;
 case 'pickLang':{const o=el.closest('.overlay');if(o)o.remove();setLang(d.l);break}
 case 'go':go(d.v,{id:d.id});break;
 case 'nav':stack=[];view={name:d.v,p:{}};hPush();render();window.scrollTo(0,0);break;
 case 'skipOb':S.onboarded=true;save();stack=[];view={name:'home',p:{}};render();break;
 case 'ob1next':{const P=S.profile;P.name=(document.getElementById('f-name').value||'').slice(0,30);P.nationality=document.getElementById('f-nat').value;P.arrive=document.getElementById('f-arr').value;P.days=Math.max(1,Math.min(30,+document.getElementById('f-days').value||3));S.currency=document.getElementById('f-cur').value;while(S.itin.length<Math.min(P.days,7))S.itin.push([]);save();go('ob2');break}
 case 'setP':S.profile[d.k]=d.v;save();render();break;
 case 'toggleInt':{const I=S.profile.interests;const i=I.indexOf(d.v);i<0?I.push(d.v):I.splice(i,1);save();render();break}
 case 'obDone':S.profile.access=document.getElementById('f-acc').checked;S.onboarded=true;S.itin=buildPlan(S.profile);save();loadTripData();toast(t('planReady'));if(window.YC)YC.saveProfile(S.profile,S.lang);stack=[];view={name:'home',p:{}};render();break;
 case 'redoOb':go('ob1');break;
 case 'addPlan':S.itin[0]=[{id:'pyramids',time:'07:00'},{id:'gem',time:'10:30'},{id:'khan',time:'18:30'}];save();toast(t('added',{n:1}));render();break;
 case 'visaChk':S.visa[d.k]=el.checked;save();break;
 case 'dep':S.depart[d.k]=el.checked;save();break;
 case 'toast':toast(d.msg);break;
 case 'day':view.p.day=+d.d;render();break;
 case 'addDay':if(S.itin.length<14){S.itin.push([]);view.p.day=S.itin.length-1;save();render()}break;
 case 'mv':{const day=S.itin[view.p.day||0],i=+d.i,j=i+ +d.dir;if(j<0||j>=day.length)break;[day[i],day[j]]=[day[j],day[i]];save();render();break}
 case 'rm':S.itin[view.p.day||0].splice(+d.i,1);save();render();break;
 case 'addAct':{const day=S.itin[view.p.day||0];day.push({id:d.id,time:day.length?'16:00':'09:00'});save();toast(t('added',{n:(view.p.day||0)+1}));render();break}
 case 'resetItin':S.itin=JSON.parse(JSON.stringify(defaultItin));view.p.day=0;save();render();break;
 case 'exp':{view.p[d.k]=d.v;if(d.k==='cat'||d.k==='acc'){view.p.loading=true;render();setTimeout(()=>{if(view.name==='explore'){view.p.loading=false;render()}},500)}else render();break}
 case 'place':go('place',{id:d.id});break;
 case 'addToTrip':{const day=S.itin[0];if(!day.find(x=>x.id===d.id))day.push({id:d.id,time:'15:00'});save();toast(t('added',{n:1}));break}
 case 'gf':view.p.fem=!view.p.fem;render();break;
  case 'renewCode':{const b=S.bookings.find(x=>x.id===d.id);if(!b||!canCancel(b)||!window.YC||!YC.renewCode)break;YC.renewCode(b).then(c=>{if(c){b.code=c;save();render();toast(t('codeRenewed'))}else toast(t('offline'))});break}
 case 'bookGuide':{const g=GUIDES.find(x=>x.id===d.id);if(!g||g.demo){toast(t('demoNoBook'));break}const nm=S.lang==='ar'?g.ar:g.name;go('checkout',{kind:'guide',pid:g.id,initial:nm[0],title:L(g.svc),sub:nm+' · '+g.langs.join(', '),lines:[[L(g.svc),g.price],[t('feeIncl'),0]]});break}
 case 'searchRides':view.p.st='list';render();break;
 case 'pickRide':{if(d.r==='metro'){toast(t('noMetroBook'));break}const r=RIDES.find(x=>x.id===d.r);const from=document.getElementById('r-from'),to=document.getElementById('r-to');const fl=from.options[from.selectedIndex].text,tl=to.options[to.selectedIndex].text;go('checkout',{kind:'ride',ride:r.id,initial:'K',title:t('t_'+r.id),sub:fl+' → '+tl,lines:[[t('t_'+r.id)+' · '+t('estimate'),r.p]]});break}
 case 'quickRide':{const r=RIDES.find(x=>x.id===d.r);go('checkout',{kind:'ride',ride:r.id,initial:'K',title:t('t_'+r.id),sub:'Cairo Airport → '+(S.profile.hotel||t('myHotel')),lines:[[t('t_'+r.id),r.p]]});break}
 case 'pay':{
  if(view.name!=='checkout')break;
  const b=view.p;
  if(!b.pid){go('confirmed',{estimate:b});break}
  const av=b.av||{},sl=document.querySelector('input[name="c-sl"]:checked');
  const slot=sl&&(av.slots||[]).find(x=>x.slot_id===sl.value);
  if(!slot){toast(t('ckPick'));document.querySelector('input[name="c-sl"]:not(:disabled)')?.focus();break}
  if(!navigator.onLine||!window.YC?.enabled||!YC.saveBooking){toast(t('bookOnline'));break}
  const sv=(av.services||[]).find(x=>x.id===b.sv)||null;
  addBooking({kind:'guide',pid:b.pid,serviceId:sv?.id||null,slotId:slot.slot_id,title:sv?((S.lang==='ar'&&sv.title_ar)||sv.title_en):b.title,sub:b.sub,total:sv?sv.price_egp:b.lines[0][1],when:new Date(slot.starts_at).toISOString(),people:1,meet:((document.getElementById('c-meet')||{}).value||'').trim().slice(0,200)});break}
 case 'retryBooking':{const b=S.bookings.find(x=>x.id===d.id);if(b&&['pending','sending'].includes(b.status)&&!b.cloudId){if(navigator.onLine&&window.YC?.enabled&&YC.saveBooking)void submitBooking(b);else toast(t('bookOnline'))}break}
 case 'chatDemo':toast(S.lang==='ar'?'كريم: "أنا عند البوابة ٢" (مترجم تلقائيًا · تجريبي)':'Karim: “I’m at gate 2” (auto-translated from Arabic · demo)');break;
 case 'rsel':{const ta=document.getElementById('r-txt');if(ta)view.p.txt=ta.value;view.p.sel=d.v;render();const nb=document.querySelector('[data-act=rsel][data-v="'+d.v+'"]');if(nb)nb.focus();break}
 case 'joinSend':{
  if(view.name!=='join'||el.disabled||LIVE.joinSending)break;
  const g=id=>(document.getElementById(id)?.value||'').trim();
  const a={name:g('j-name'),phone:g('j-phone'),kind:g('j-kind'),city:g('j-city'),languages:g('j-langs'),licence_no:g('j-lic'),language:S.lang};
  if(!a.name||a.phone.replace(/\D/g,'').length<8){toast(t('jMissing'));break}
  if(!document.getElementById('j-ok')?.checked){toast(t('jNeedOk'));break}
  if(!navigator.onLine||!window.YC?.enabled||!YC.saveApplication){toast(t('jOffline'));break}
  const from=view;LIVE.joinSending=true;el.disabled=true;el.setAttribute('aria-busy','true');
  try{const r=await YC.saveApplication(a);if(r?.ok!==true){toast(t('jFailed'));break}toast(t('jThanks'));if(view===from)back()}
  catch(_){toast(t('jFailed'))}
  finally{LIVE.joinSending=false;el.disabled=false;el.removeAttribute('aria-busy')}
  break}
 case 'cancelBk':{
  const b=S.bookings.find(x=>x.id===d.id);if(!b||!canCancel(b)||bookingInFlight.has(b.id))break;
  if(view.p.cx!==b.id){view.p.cx=b.id;render();document.querySelector('[data-act="cancelBk"][data-id="'+String(b.id).replace(/[^a-zA-Z0-9-]/g,'')+'"]')?.focus();break}
  if(!navigator.onLine||!window.YC?.enabled||!YC.cancelBooking){toast(t('cancelPending'));break}
  const from=view;bookingInFlight.add(b.id);el.disabled=true;el.setAttribute('aria-busy','true');
  try{const r=await YC.cancelBooking(b);if(r?.ok!==true){toast(t('cancelPending'));break}b.status='cancelled';b.code='';save();toast(t('cancelDone'))}
  catch(_){toast(t('cancelPending'))}
  finally{bookingInFlight.delete(b.id);if(view===from){view.p.cx=null;render()}}
  break}
 case 'star':view.p.stars=+d.n;render();break;
 case 'rateSend':{const b=S.bookings.find(x=>x.id===view.p.id);const n=view.p.stars||0;if(!n){toast(t('pickStars'));break}
 const c=((document.getElementById('rv-txt')||{}).value||'').trim().slice(0,500);if(b){b.rated=n;save();if(window.YC&&YC.saveReview)YC.saveReview({provider_id:b.pid,booking_id:b.cloudId||null,stars:n,comment:c})}
 toast(t('rateThanks'));back();break}
 case 'shareTrip':{const lines=S.itin.map((day,i)=>t('day',{n:i+1})+': '+day.map(a=>a.time+' '+L(PLACES[a.id])).join(' → ')).join('\n');const txt=t('shareHead')+'\n'+lines+'\n'+location.href.split('?')[0];
 if(navigator.share)navigator.share({title:'Yalla',text:txt}).catch(()=>{});else if(navigator.clipboard)navigator.clipboard.writeText(txt).then(()=>toast(t('copied'))).catch(()=>toast(txt));else toast(txt);break}
 case 'say':{try{speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(d.txt);const vs=speechSynthesis.getVoices();u.voice=vs.find(v=>/^ar-EG/i.test(v.lang))||vs.find(v=>/^ar/i.test(v.lang))||null;u.lang=u.voice?u.voice.lang:'ar-EG';u.rate=.85;speechSynthesis.speak(u);if(!u.voice&&vs.length)toast(t('noArVoice'))}catch(_){toast(t('noArVoice'))}break}
 case 'ics':{const b=S.bookings.find(x=>x.id===d.id);if(!b?.cloudId||!b.when)break;const st=new Date(b.when);if(!Number.isFinite(+st))break;const en=new Date(st.getTime()+(b.kind==='guide'?4:1)*3600000);const f=x=>x.toISOString().replace(/[-:]/g,'').replace(/\.\d{3}/,'');
 const ics=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Yalla//EN','BEGIN:VEVENT','UID:'+b.id+'@yalla','DTSTAMP:'+f(new Date()),'DTSTART:'+f(st),'DTEND:'+f(en),'SUMMARY:Yalla · '+b.title.replace(/[,;]/g,' '),'DESCRIPTION:'+(b.sub||'').replace(/[,;]/g,' ')+' · '+t('startCode')+' '+b.code,'BEGIN:VALARM','TRIGGER:-PT2H','ACTION:DISPLAY','DESCRIPTION:Yalla','END:VALARM','END:VEVENT','END:VCALENDAR'].join('\r\n');
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([ics],{type:'text/calendar'}));a.download='yalla-booking.ics';document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},1000);break}
 case 'sosShare':{const send=pos=>{const loc=pos?`https://maps.google.com/?q=${pos.coords.latitude.toFixed(5)},${pos.coords.longitude.toFixed(5)}`:'';const msg=t('sosMsg')+(loc?' '+loc:'')+(S.profile.hotel?' · '+S.profile.hotel:'');const ph=S.emergency&&S.emergency.phone?S.emergency.phone.replace(/[^\d]/g,''):'';
 if(navigator.share&&!ph)navigator.share({text:msg}).catch(()=>{});else location.href='https://wa.me/'+ph+'?text='+encodeURIComponent(msg)};
 if(navigator.geolocation)navigator.geolocation.getCurrentPosition(send,()=>send(null),{enableHighAccuracy:true,timeout:8000,maximumAge:60000});else send(null);break}
 case 'nearMe':{if(view.p.near){view.p.near=0;render();break}if(!navigator.geolocation){toast(t('locDenied'));break}toast(t('loading'));
 navigator.geolocation.getCurrentPosition(p=>{document.querySelectorAll('.toast').forEach(x=>x.remove());LIVE.pos=[p.coords.latitude,p.coords.longitude];view.p.near=1;render()},()=>toast(t('locDenied')),{enableHighAccuracy:false,timeout:10000,maximumAge:300000});break}
 case 'spendAdd':{const a=+((document.getElementById('sp-amt')||{}).value||0);const n=((document.getElementById('sp-note')||{}).value||'').trim().slice(0,60);if(!(a>0)){toast(t('spendAmt'));break}
 S.spend=S.spend||[];S.spend.push({a:Math.round(a),n,d:view.p.day||0,at:Date.now(),c:+((document.getElementById('sp-cat')||{}).value||5)});save();render();break}
 case 'spendRm':{S.spend=(S.spend||[]).filter(x=>String(x.at)!==d.id);save();render();break}
 case 'shareApp':{const u='https://tamerrrabee-sketch.github.io/yalla-app/';if(navigator.share)navigator.share({title:'Yalla',text:t('shareAppMsg'),url:u}).catch(()=>{});else if(navigator.clipboard)navigator.clipboard.writeText(u).then(()=>toast(t('copiedLink')));break}
 case 'sendReport':{// H2: a report is 'received' only when the Yalla server accepted it; a retry keeps the same reference.
  // Retest: once an attempt MAY have landed (answer lost / interrupted), its content is frozen: retries resend exactly
  // the first version, and a receipt shows what the server stored. Edits can follow as a separate new report.
  const ta=document.getElementById('r-txt');const txt=ta?ta.value:(view.p.txt||'');view.p.txt=txt;
  let r=view.p.rid&&S.reports.find(x=>x.id===view.p.rid);if(r&&r.state==='pending')break;
  if(!r){r={id:reportRef(),type:view.p.sel||'r_over',text:txt,booking:view.p.id||null,at:Date.now(),state:'pending'};S.reports.push(r);view.p.rid=r.id}
  else if(!r.maybe){r.type=view.p.sel||r.type;r.text=txt;r.state='pending';r.code=null}   // never reached the server: send the edited version
  else{r.state='pending';r.code=null}                                                      // may be stored: resend the frozen first version
  r.sent={type:r.type,text:r.text};
  if(!save()){r.state='failed';r.code='storage';render();break}   // no durable record of the reference: do not send
  render();const res=await (window.YC&&YC.sendReport?YC.sendReport(r):Promise.resolve({ok:false,code:'not_connected'})).catch(()=>({ok:false,code:'unknown'}));
  const cur=S.reports.find(x=>x.id===r.id);if(!cur)break;
  if(res&&res.ok){cur.state='received';cur.synced=true;cur.serverAt=res.at||null;cur.maybe=false;
   if(res.stored){cur.type=res.stored.type||cur.type;cur.text=res.stored.text!=null?res.stored.text:cur.text}   // show what the server holds
   const bk=cur.booking&&S.bookings.find(x=>x.id===cur.booking);if(bk)bk.caseNo=cur.id}
  else{cur.state='failed';cur.code=(res&&res.code)||(res&&res.msg?'not_connected':'unknown');if(cur.code==='unknown')cur.maybe=true}
  save();if(view.name==='report'&&view.p.rid===cur.id){delete view.p.txt;delete view.p.sel;render()}break}
 case 'rpNew':{const base=view.p.rid&&S.reports.find(x=>x.id===view.p.rid);const pre=view.p.edit||null;view.p={id:view.p.id||(base&&base.booking)||null,fresh:1};if(pre){view.p.sel=pre.type;view.p.txt=pre.text}render();break}
 case 'pct':view.p.pct=+d.v;render();break;
 case 'ef':view.p.f=d.v;render();break;
 case 'quote':go('careReq',{i:+d.i});break;
 case 'careSend':{if(LIVE.careSending||!navigator.onLine||!window.YC?.enabled||!YC.saveCare){if(!LIVE.careSending)toast(t('jOffline'));break}const h=HOSP[view.p.i]||{};const g=id=>((document.getElementById(id)||{}).value||'').trim();const r={hospital:h.en||'',treatment:g('cr-what')+((document.getElementById('cr-visa')||{}).checked?' [Needs medical visa invitation letter]':'')+((document.getElementById('cr-comp')||{}).checked?' [Companion needs help: hotel, transport, translator]':''),preferred_when:g('cr-when'),contact:g('cr-contact'),language:S.lang};if(r.treatment.length<2||r.contact.length<5){toast(t('crMissing'));break}if(!(document.getElementById('cr-ok')||{}).checked){toast(t('jNeedOk'));break}const from=view;LIVE.careSending=true;el.disabled=true;try{const res=await YC.saveCare(r);if(res?.ok!==true){toast(t('crNotConfirmed'));break}S.care.hospital=from.p.i;if(S.care.step<1)S.care.step=1;save();toast(t('crSent'));if(view===from)back()}catch(_){toast(t('crNotConfirmed'))}finally{LIVE.careSending=false;el.disabled=false}break}
 case 'visaRemind':{const a=S.profile.arrive;if(!a){toast(t('remindNeed'));go('ob1');break}const d=new Date(a+'T10:00');d.setDate(d.getDate()-14);if(d<new Date()){toast(t('remindLate'));break}const f=x=>x.toISOString().replace(/[-:]/g,'').replace(/\.\d{3}/,'');const en=new Date(d.getTime()+30*60000);const ics=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Yalla//EN','BEGIN:VEVENT','UID:visa-'+a+'@yalla','DTSTAMP:'+f(new Date()),'DTSTART:'+f(d),'DTEND:'+f(en),'SUMMARY:Yalla · '+t('remindTitle'),'DESCRIPTION:https://visa2egypt.gov.eg','BEGIN:VALARM','TRIGGER:-PT1H','ACTION:DISPLAY','DESCRIPTION:Yalla','END:VALARM','END:VEVENT','END:VCALENDAR'].join('\r\n');const l=document.createElement('a');l.href=URL.createObjectURL(new Blob([ics],{type:'text/calendar'}));l.download='yalla-visa-reminder.ics';document.body.appendChild(l);l.click();setTimeout(()=>{URL.revokeObjectURL(l.href);l.remove()},1000);toast(t('remindSaved'));break}
 case 'careStep':S.care.step=+d.i+1;save();render();break;
 case 'install':if(window.__bip){window.__bip.prompt();window.__bip.userChoice.finally(()=>{window.__bip=null;render()})}break;
 case 'acctIn':case 'acctUp':{const em=(document.getElementById('a-email')||{}).value||'',pw=(document.getElementById('a-pw')||{}).value||'';if(!window.YC)break;el.disabled=true;(a==='acctIn'?YC.signIn(em,pw):YC.signUp(em,pw)).then(r=>{toast(r.msg);render()});break}
 case 'acctOut':if(window.YC)YC.signOut().then(()=>render());break;
 case 'resetAll':{if(!LIVE.rsAsk){LIVE.rsAsk=1;render();setTimeout(()=>{const b=document.querySelector('[data-act=resetAll]');if(b)b.focus()},0);break}LIVE.rsAsk=0;
  // H1: queued sends go with the rest; the sign-in is kept and the visitor is told which. Nothing is reported as
  // cleared unless storage confirms it (queue gone, and the app data either gone or replaced by the fresh state).
  // Retest 2: unsent team-chat text (drafts and unconfirmed messages) is part of what this phone holds. It is removed
  // first and read back; if it stays, nothing is reported as cleared and nothing else is touched, so Try again works.
  if(!clearChatLocal()){toast(t('rs9Fail'));render();break}
  const cl=window.YC&&YC.clearLocal?YC.clearLocal():(()=>{try{localStorage.removeItem('yalla-outbox');return {ok:localStorage.getItem('yalla-outbox')===null}}catch(_){return {ok:false}}})();
  let keyGone=false;if(cl.ok){try{localStorage.removeItem(KEY);keyGone=localStorage.getItem(KEY)===null}catch(_){keyGone=false}}
  if(!cl.ok||!keyGone){toast(t('rs9Fail'));render();break}
  LIVE.undoDoc=null;LIVE.shared=null;S=Object.assign(JSON.parse(JSON.stringify({lang:S.lang,onboarded:false,profile:{name:'',nationality:'DE',purpose:'ancient',who:'solo',budget:'mid',access:false,arrive:'',days:3,interests:['history','food']},currency:'EUR',itin:defaultItin,bookings:[],reports:[],visa:{},depart:{},care:{step:0,hospital:null}})));save();stack=[];view={name:'welcome',p:{}};render();
  toast((cl.signedIn?t('rs9DoneAcct',{e:cl.email}):cl.guest?t('rs9DoneGuest'):t('rs9DoneOff'))+(cl.sending?' '+t('rs9Sending',{n:cl.sending}):'')+' '+t('rs9Tabs'));break}
 }
});
document.addEventListener('change',e=>{const el=e.target;if(el.matches('[data-act=visaChk]')){S.visa[el.dataset.k]=el.checked;save()}if(el.matches('[data-act=dep]')){S.depart[el.dataset.k]=el.checked;save()}});

// ---------------- v3: travel tools ----------------
const tl=k=>String(t(k)).split('|');
const SIGHTS=()=>Object.keys(PLACES).filter(k=>PLACES[k].cat==='sight');
['visited'].forEach(k=>{if(!Array.isArray(S[k]))S[k]=[]});['journal','pack','todo'].forEach(k=>{if(!S[k]||typeof S[k]!=='object')S[k]={}});if(!Array.isArray(S.meds))S.meds=[];
const hm=d=>d.toLocaleTimeString(LOCALE[S.lang]||'en-GB',{hour:'2-digit',minute:'2-digit'});
const dshort=d=>d.toLocaleDateString(LOCALE[S.lang]||'en-GB',{day:'numeric',month:'short'});
const emc=()=>{const e=S.emergency||{};const p=String(e.phone||'').replace(/[^\d]/g,'');return p.length>=7?p:''};
const kmBetween=(a,b)=>{const A=COORDS[a],B=COORDS[b];if(!A||!B)return 1e9;const R=6371,r=x=>x*Math.PI/180,dLa=r(B[0]-A[0]),dLo=r(B[1]-A[1]);const h=Math.sin(dLa/2)**2+Math.cos(r(A[0]))*Math.cos(r(B[0]))*Math.sin(dLo/2)**2;return 2*R*Math.asin(Math.sqrt(h))};
const cacheGet=(k,ms)=>{try{const c=JSON.parse(localStorage.getItem(k)||'null');if(c&&Date.now()-c.at<ms)return c.v}catch(_){}return null};
const cacheSet=(k,v)=>{try{localStorage.setItem(k,JSON.stringify({at:Date.now(),v}))}catch(_){}};
const bullets=a=>`<ul class="blist small">${a.map(x=>`<li>${esc(x)}</li>`).join('')}</ul>`;
const dlFile=(name,type,data)=>{const l=document.createElement('a');l.href=URL.createObjectURL(data instanceof Blob?data:new Blob([data],{type}));l.download=name;document.body.appendChild(l);l.click();setTimeout(()=>{URL.revokeObjectURL(l.href);l.remove()},1500)};
function openOut(url){const w=window.open('','_blank');if(w){try{w.opener=null}catch(_){}w.location=url}else location.href=url}
function withPos(cb,fresh){if(!navigator.geolocation){cb(null);return}navigator.geolocation.getCurrentPosition(p=>{LIVE.pos=[p.coords.latitude,p.coords.longitude];cb(LIVE.pos)},()=>cb(fresh?null:(LIVE.pos||null)),{enableHighAccuracy:true,timeout:fresh?15000:8000,maximumAge:fresh?10000:60000})}   // fresh: no stale fallback

// sunrise / sunset (Open-Meteo, free)
function loadSun(){if(LIVE.sun!==undefined)return;LIVE.sun=null;const c=cacheGet('yalla-sun',6*3600000);if(c&&c.day===new Date().toISOString().slice(0,10)){LIVE.sun=c;return}
 fetch('https://api.open-meteo.com/v1/forecast?latitude=30.04&longitude=31.24&daily=sunrise,sunset&forecast_days=1&timezone=Africa%2FCairo').then(r=>r.json()).then(j=>{const d=j&&j.daily;if(!d||!d.sunrise)return;LIVE.sun={day:new Date().toISOString().slice(0,10),rise:String(d.sunrise[0]).slice(11,16),set:String(d.sunset[0]).slice(11,16)};cacheSet('yalla-sun',LIVE.sun);if(view.name==='tools')render()}).catch(()=>{})}
const minus60=s=>{const [h,m]=s.split(':').map(Number);const x=h*60+m-60;return String(Math.floor(x/60)).padStart(2,'0')+':'+String(x%60).padStart(2,'0')};
const sunCard=()=>LIVE.sun?`<div class="card"><div class="b small">${t('todayCairo')}</div><div class="row between small" style="margin-top:8px" dir="ltr"><span>${ic('sun','currentColor',14)} ${t('sunrise')} <b>${LIVE.sun.rise}</b></span><span>${ic('sunset','currentColor',14)} ${t('sunset')} <b>${LIVE.sun.set}</b></span></div><div class="xs muted" style="margin-top:6px">${t('golden',{t:'<span class="ltr">'+minus60(LIVE.sun.set)+'</span>'})}</div></div>`:'';

// Hijri date (Aladhan, free): Ramadan and Eid
function loadHijri(){if(LIVE.hijri!==undefined)return;LIVE.hijri=null;const n=new Date(),key=`${String(n.getDate()).padStart(2,'0')}-${String(n.getMonth()+1).padStart(2,'0')}-${n.getFullYear()}`;const c=cacheGet('yalla-hijri',12*3600000);if(c&&c.key===key){LIVE.hijri=c;return}
 fetch('https://api.aladhan.com/v1/gToH/'+key).then(r=>r.json()).then(j=>{const h=j&&j.data&&j.data.hijri;if(!h)return;LIVE.hijri={key,m:+h.month.number,d:+h.day};cacheSet('yalla-hijri',LIVE.hijri);if(view.name==='home')render()}).catch(()=>{})}
const isEid=h=>h&&((h.m===10&&h.d<=3)||(h.m===12&&h.d>=10&&h.d<=13));
LIVE.hcal={};
function loadHijriCal(ym){if(LIVE.hcal[ym]!==undefined)return;LIVE.hcal[ym]=null;const c=cacheGet('yalla-hcal-'+ym,30*86400000);if(c){LIVE.hcal[ym]=c;return}const [y,m]=ym.split('-');
 fetch(`https://api.aladhan.com/v1/gToHCalendar/${+m}/${y}`).then(r=>r.json()).then(j=>{if(!j||!Array.isArray(j.data))return;const v=j.data.map(x=>{const g=x.gregorian.date.split('-');return {g:`${g[2]}-${g[1]}-${g[0]}`,m:+x.hijri.month.number,d:+x.hijri.day}});LIVE.hcal[ym]=v;cacheSet('yalla-hcal-'+ym,v);if(view.name==='before')render()}).catch(()=>{})}
function tripHijri(){const P=S.profile;if(!P.arrive)return null;const days=[];for(let i=0;i<Math.max(1,P.days||1);i++){const d=new Date(P.arrive+'T12:00');d.setDate(d.getDate()+i);days.push(d.toISOString().slice(0,10))}
 const yms=[...new Set(days.map(d=>d.slice(0,7)))];yms.forEach(loadHijriCal);if(yms.some(y=>!LIVE.hcal[y]))return null;const all={};yms.forEach(y=>LIVE.hcal[y].forEach(x=>all[x.g]=x));
 const ram=days.filter(d=>all[d]&&all[d].m===9),eid=days.filter(d=>isEid(all[d]));return {ram,eid}}

// home extras: active ride, Ramadan/Eid, tools
function homeExtras(){loadHijri();let h='';const r=S.ride;
 if(r)h+=`<div class="card row between" style="margin-top:14px;border-color:var(--teal)"><div><div class="b small">${t('srOn',{t:hm(new Date(r.until))})}</div>${r.note?`<div class="xs muted">${esc(r.note)}</div>`:''}</div><button class="btn sm" data-act="xArrived">${t('srArrived')}</button></div>`;
 const H=LIVE.hijri;if(H&&H.m===9)h+=`<button class="list-item" style="margin-top:14px" data-act="go" data-v="ramadan"><div class="thumb" style="background:var(--gold)">${ic('moon','#fff')}</div><div style="flex:1"><div class="b">${t('rmNow')}</div><div class="xs muted">${LIVE.prayer?t('rmIftar',{t:'<span class="ltr">'+LIVE.prayer.Maghrib+'</span>'}):t('rmT')}</div></div></button>`;
 else if(isEid(H))h+=`<div class="card" style="margin-top:14px"><div class="b">${t('eidNow')}</div><div class="xs muted" style="margin-top:4px">${t('eidD')}</div></div>`;
 h+=`<button class="list-item" style="margin-top:14px;margin-bottom:14px" data-act="go" data-v="tools"><div class="thumb" style="background:var(--teal)">${ic('bulb','#fff')}</div><div style="flex:1"><div class="b">${t('toolsT')}</div><div class="xs muted">${t('toolsD')}</div></div></button>`;return h}

// tools hub
install_tools_1();

// safe ride check-in
V.saferide=__lazyView('saferide',()=>import('../views/saferide.js').then(m=>m.install_saferide_1()));
function sendLoc(msg){const p=emc();if(!p){toast(t('srNeedContact'));return}const w=window.open('','_blank');withPos(pos=>{const url='https://wa.me/'+p+'?text='+encodeURIComponent(msg+(pos?' https://maps.google.com/?q='+pos[0].toFixed(5)+','+pos[1].toFixed(5):''));if(w)w.location=url;else location.href=url})}
function rideAsk(){if(document.getElementById('ride-ask'))return;try{navigator.vibrate&&navigator.vibrate([400,200,400])}catch(_){}const o=document.createElement('div');o.className='overlay';o.id='ride-ask';o.innerHTML=`<div class="sheet stack" role="alertdialog" aria-label="${t('srAsk')}" style="text-align:center"><div class="b" style="font-size:20px">${t('srAsk')}</div><div class="small muted">${t('srAskD')}</div><button class="btn" data-act="xArrived">${t('srArrived')}</button><button class="btn sec" data-act="xExtend">${t('srExtend')}</button><button class="btn" style="background:var(--sos)" data-act="xRideHelp">${t('srHelp')}</button></div>`;document.body.appendChild(o)}
function rideCheck(){const r=S.ride;if(!r)return;const now=Date.now();if(now>=r.until&&!r.asked){r.asked=now;save()}if(r.asked&&!r.sos){if(now-r.asked>10*60000){r.sos=1;save();const o=document.getElementById('ride-ask');if(o)o.remove();openSOS()}else rideAsk()}}
setInterval(rideCheck,15000);document.addEventListener('visibilitychange',()=>{if(!document.hidden)rideCheck()});setTimeout(rideCheck,1500);

// fake call
const FC={};
function ringStart(){try{const A=window.AudioContext||window.webkitAudioContext;if(A){const c=new A(),g=c.createGain();g.gain.value=0;g.connect(c.destination);[440,480].forEach(f=>{const o=c.createOscillator();o.frequency.value=f;o.connect(g);o.start()});FC.ctx=c;let on=false;const tick=()=>{on=!on;g.gain.setTargetAtTime(on?.18:0,c.currentTime,.02)};tick();FC.iv=setInterval(()=>{tick();setTimeout(tick,2000)},4000);setTimeout(tick,2000)}}catch(_){}try{FC.vb=setInterval(()=>navigator.vibrate&&navigator.vibrate([700,300,700]),2500);navigator.vibrate&&navigator.vibrate([700,300,700])}catch(_){}}
function ringStop(){clearInterval(FC.iv);clearInterval(FC.vb);clearInterval(FC.tm);try{FC.ctx&&FC.ctx.close()}catch(_){}try{navigator.vibrate&&navigator.vibrate(0)}catch(_){}FC.ctx=null}
function fakeCall(){const n=S.fcName||t('fcDefault');const o=document.createElement('div');o.className='fcall';o.id='fcall';o.setAttribute('role','dialog');o.innerHTML=`<div><div class="small" style="opacity:.75">${t('fcIncoming')}</div><div class="av">${esc(n[0]||'?')}</div><div style="font-size:30px;font-weight:600">${esc(n)}</div><div id="fc-tm" class="small" style="opacity:.75;margin-top:8px;min-height:18px"></div></div><div class="row" id="fc-btns" style="gap:70px;justify-content:center"><div><button class="cb" style="background:#E53935" data-act="xFcEnd" aria-label="${t('fcDecline')}">${ic('x','#fff',30)}</button><div class="xs" style="margin-top:8px">${t('fcDecline')}</div></div><div><button class="cb" style="background:#2E7D32" data-act="xFcAccept" aria-label="${t('fcAccept')}">${ic('phone','#fff',30)}</button><div class="xs" style="margin-top:8px">${t('fcAccept')}</div></div></div>`;document.body.appendChild(o);ringStart()}
V.fakecall=__lazyView('fakecall',()=>import('../views/fakecall.js').then(m=>m.install_fakecall_1()));

// embassy finder (OpenStreetMap / Overpass, free)
function loadEmb(force){if(LIVE.emb&&!force)return;const c=force?null:cacheGet('yalla-emb',7*86400000);if(c){LIVE.emb=c;return}LIVE.emb='loading';
 const q='[out:json][timeout:25];(nwr["diplomatic"="embassy"](29.85,31.0,30.25,31.6);nwr["amenity"="embassy"](29.85,31.0,30.25,31.6););out center tags;';
 fetch('https://overpass-api.de/api/interpreter',{method:'POST',body:'data='+encodeURIComponent(q),headers:{'Content-Type':'application/x-www-form-urlencoded'}}).then(r=>r.json()).then(j=>{const seen={};const v=(j.elements||[]).map(e=>{const g=e.tags||{};return {c:String(g.country||'').toUpperCase(),n:g.name||'',ne:g['name:en']||'',na:g['name:ar']||'',ph:g.phone||g['contact:phone']||'',w:g.website||g['contact:website']||'',lat:e.lat||(e.center&&e.center.lat),lon:e.lon||(e.center&&e.center.lon)}}).filter(x=>(x.n||x.ne)&&x.lat&&!seen[x.ne+x.n]&&(seen[x.ne+x.n]=1));v.sort((a,b)=>(a.ne||a.n).localeCompare(b.ne||b.n));LIVE.emb=v;cacheSet('yalla-emb',v);if(view.name==='embassy')render()}).catch(()=>{LIVE.emb='err';if(view.name==='embassy')render()})}
const embRow=e=>`<div class="card"><div class="b small">${esc((S.lang==='ar'&&e.na)||e.ne||e.n)}</div><div class="row wrap" style="gap:8px;margin-top:8px">${e.ph?`<a class="tel ltr" href="tel:${esc(e.ph.split(/[;,]/)[0].replace(/[^\d+]/g,''))}">${ic('phone','#055C66',14)}${esc(e.ph.split(/[;,]/)[0])}</a>`:''}<a class="pill" href="https://www.openstreetmap.org/?mlat=${e.lat}&mlon=${e.lon}#map=17/${e.lat}/${e.lon}" target="_blank" rel="noopener">${t('ebMap')}</a>${/^https?:\/\//.test(e.w)?`<a class="pill" href="${esc(e.w)}" target="_blank" rel="noopener">${t('ebWeb')}</a>`:''}</div></div>`;
V.embassy=__lazyView('embassy',()=>import('../views/embassy.js').then(m=>m.install_embassy_1()));

// ready-made plans
const PLANS={pl1:[[['pyramids','08:00'],['gem','12:30'],['felucca','17:30']]],pl2:[[['pyramids','08:00'],['gem','12:30'],['koshary','19:00']],[['citadel','09:00'],['azhar','11:30'],['khan','13:30'],['felucca','17:30']]],pl3:[[['pyramids','08:00'],['gem','12:30']],[['coptic','09:00'],['tahrir','12:00'],['felucca','17:30']],[['citadel','09:00'],['azhar','11:30'],['khan','13:30'],['koshary','19:00']]],pl4:[[['coptic','09:00'],['citadel','12:00'],['azhar','14:30'],['khan','16:30']]]};
V.plans=__lazyView('plans',()=>import('../views/plans.js').then(m=>m.install_plans_1()));

// before you go
install_before_1();

// packing list
install_packing_1();

// static guides
install_ramadan_1();
V.metro=__lazyView('metro',()=>import('../views/metro.js').then(m=>m.install_metro_1()));
V.transit=__lazyView('transit',()=>import('../views/transit.js').then(m=>m.install_transit_1()));
V.shopping=__lazyView('shopping',()=>import('../views/shopping.js').then(m=>m.install_shopping_1()));

// my Egypt passport + share card
function badges(n,m){return [[1,'bd1'],[3,'bd3'],[6,'bd6'],[m,'bdAll']].map(([x,k])=>`<span class="badge ${n>=x?'':'off'}">${n>=x?'★':'☆'} ${t(k)}</span>`).join('')}
install_passport_1();
function tripCard(){const W=1080,H=1350,c=document.createElement('canvas');c.width=W;c.height=H;const x=c.getContext('2d');const gr=x.createLinearGradient(0,0,0,H);gr.addColorStop(0,'#0E6E6B');gr.addColorStop(1,'#13202B');x.fillStyle=gr;x.fillRect(0,0,W,H);
 const rtl=S.lang==='ar';x.direction=rtl?'rtl':'ltr';x.textAlign=rtl?'right':'left';const X=rtl?W-90:90;const font=(w,s)=>`${w} ${s}px "Plus Jakarta Sans","IBM Plex Sans Arabic","Noto Sans SC",system-ui,sans-serif`;
 x.fillStyle='#C98A2E';x.fillRect(rtl?W-90-120:90,120,120,10);x.fillStyle='#fff';x.font=font(800,120);x.fillText('Yalla',X,280);x.font=font(700,64);x.fillText(t('cardTitle'),X,390);
 x.fillStyle='rgba(255,255,255,.75)';x.font=font(500,40);x.fillText(t('cardDays',{n:S.itin.length||S.profile.days||1})+'  ·  '+t('ppCount',{n:S.visited.length,m:SIGHTS().length}),X,460);
 let names=S.visited.length?S.visited:[...new Set(S.itin.flat().map(a=>a.id))];names=names.filter(k=>PLACES[k]).slice(0,7);x.fillStyle='#fff';x.font=font(600,48);names.forEach((k,i)=>x.fillText((S.visited.includes(k)?'✓  ':'•  ')+L(PLACES[k]),X,600+i*82));
 x.fillStyle='#C98A2E';x.font=font(700,36);x.fillText('tamerrrabee-sketch.github.io/yalla-app',X,H-110);return c}
function shareCard(){const c=tripCard();c.toBlob(b=>{if(!b)return;const f=new File([b],'yalla-trip.png',{type:'image/png'});if(navigator.canShare&&navigator.canShare({files:[f]}))navigator.share({files:[f],title:'Yalla',text:t('cardTitle')}).catch(()=>{});else{dlFile('yalla-trip.png','image/png',b);toast(t('cardSaved'))}},'image/png')}

// travel journal
V.journal=__lazyView('journal',()=>import('../views/journal.js').then(m=>m.install_journal_1()));
// visitor tips I shared (Phase 6 step 5a)
V.mytips=__lazyView('mytips',()=>import('../views/mytips.js').then(m=>m.install_mytips_1()));
// loyalty points (Phase 6 step 6a; read only, earned from completed bookings)
V.points=__lazyView('points',()=>import('../views/points.js').then(m=>m.install_points_1()));
// delete my data in the database (Phase 7 step 2b; migration 14, D-023)
V.mydata=__lazyView('mydata',()=>import('../views/mydata.js').then(m=>m.install_mydata_1()));

// medicine reminders (phone only)
V.meds=__lazyView('meds',()=>import('../views/meds.js').then(m=>m.install_meds_1()));
function medIcs(){const now=new Date(),f=x=>x.toISOString().replace(/[-:]/g,'').replace(/\.\d{3}/,''),d0=now.toISOString().slice(0,10).replace(/-/g,'');const ev=S.meds.map((m,i)=>{const hhmm=m.t.replace(':','');return ['BEGIN:VEVENT','UID:med-'+i+'-'+d0+'@yalla','DTSTAMP:'+f(now),'DTSTART:'+d0+'T'+hhmm+'00','DURATION:PT10M','RRULE:FREQ=DAILY','SUMMARY:'+t('mdTake',{n:m.n}).replace(/[,;\\]/g,' '),'BEGIN:VALARM','TRIGGER:PT0M','ACTION:DISPLAY','DESCRIPTION:Yalla','END:VALARM','END:VEVENT'].join('\r\n')});
 dlFile('yalla-medicines.ics','text/calendar',['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Yalla//EN',...ev,'END:VCALENDAR'].join('\r\n'))}

// receipt
V.receipt=__lazyView('receipt',()=>import('../views/receipt.js').then(m=>m.install_receipt_1()));

// actions for the v3 tools
document.addEventListener('click',e=>{const el=e.target.closest('[data-act]');if(!el)return;const a=el.dataset.act,d=el.dataset;if(a[0]!=='x')return;
 switch(a){
 case 'xRideMin':view.p.m=+d.m;render();break;
 case 'xRideStart':{if(!emc()){toast(t('srNeedContact'));go('settings');break}const m=view.p.m||30,note=((document.getElementById('sr-note')||{}).value||'').trim().slice(0,80);S.ride={until:Date.now()+m*60000,note,asked:0};save();sendLoc(t('srMsg',{t:hm(new Date(S.ride.until))})+(note?' ('+note+')':''));render();break}
 case 'xShareLoc':sendLoc(t('srMsgNow'));break;
 case 'xExtend':{const r=S.ride;if(!r)break;r.until=Math.max(Date.now(),r.until)+15*60000;r.asked=0;r.sos=0;save();const o=document.getElementById('ride-ask');if(o)o.remove();render();break}
 case 'xArrived':{const o=document.getElementById('ride-ask');if(o)o.remove();const had=!!S.ride;S.ride=null;save();render();if(had&&emc())openOut('https://wa.me/'+emc()+'?text='+encodeURIComponent(t('srMsgSafe')));break}
 case 'xRideHelp':{const o=document.getElementById('ride-ask');if(o)o.remove();if(S.ride){S.ride.sos=1;save()}openSOS();break}
 case 'xFcNow':S.fcName=((document.getElementById('fc-name')||{}).value||'').trim().slice(0,24);save();fakeCall();break;
 case 'xFcLater':S.fcName=((document.getElementById('fc-name')||{}).value||'').trim().slice(0,24);save();toast(t('fcSet'));setTimeout(fakeCall,30000);break;
 case 'xFcAccept':{ringStop();const b=document.getElementById('fc-btns');if(b)b.innerHTML=`<div><button class="cb" style="background:#E53935" data-act="xFcEnd" aria-label="${t('fcEnd')}">${ic('x','#fff',30)}</button><div class="xs" style="margin-top:8px">${t('fcEnd')}</div></div>`;const st=Date.now();FC.tm=setInterval(()=>{const s=Math.floor((Date.now()-st)/1000),o=document.getElementById('fc-tm');if(o)o.textContent=String(Math.floor(s/60)).padStart(2,'0')+':'+String(s%60).padStart(2,'0')},1000);break}
 case 'xFcEnd':{ringStop();const o=document.getElementById('fcall');if(o)o.remove();break}
 case 'xEmbRetry':loadEmb(true);render();break;
 case 'xPlan':{if(view.p.sure!==d.k&&S.itin.some(x=>x.length)){view.p.sure=d.k;render();break}S.itin=PLANS[d.k].map(day=>day.map(([id,time])=>({id,time})));save();toast(t('plDone'));stack=[];view={name:'trip',p:{}};render();window.scrollTo(0,0);break}
 case 'xSort':{const i=+d.d,items=S.itin[i]||[];if(items.length<3){toast(t('sorted'));break}const times=items.map(x=>x.time).sort(),left=items.slice(1),out=[items[0]];while(left.length){const last=out[out.length-1].id;let bi=0;left.forEach((x,j)=>{if(kmBetween(last,x.id)<kmBetween(last,left[bi].id))bi=j});out.push(left.splice(bi,1)[0])}out.forEach((x,j)=>x.time=times[j]);S.itin[i]=out;save();toast(t('sorted'));render();break}
 case 'xVisit':{const k=d.id,i=S.visited.indexOf(k);i<0?S.visited.push(k):S.visited.splice(i,1);save();render();break}
 case 'xCard':shareCard();break;
 case 'xJnShare':{const txt=t('jnT')+'\n\n'+S.itin.map((_,i)=>S.journal[i]?t('day',{n:i+1})+':\n'+S.journal[i]:'').filter(Boolean).join('\n\n');if(navigator.share)navigator.share({title:'Yalla',text:txt}).catch(()=>{});else if(navigator.clipboard)navigator.clipboard.writeText(txt).then(()=>toast(t('copied')));break}
 case 'xMedAdd':{const n=((document.getElementById('md-n')||{}).value||'').trim().slice(0,40),tm=(document.getElementById('md-t')||{}).value||'08:00';if(!n){toast(t('mdName'));break}S.meds.push({n,t:tm});S.meds.sort((a,b)=>a.t.localeCompare(b.t));save();render();break}
 case 'xMedDel':S.meds.splice(+d.i,1);save();render();break;
 case 'xMedCal':medIcs();break;
 case 'xPrint':window.print();break;
 }});
document.addEventListener('change',e=>{const el=e.target;if(!el||!el.dataset)return;const k=el.dataset.xchk;if(k){const i=el.dataset.i;if(k==='visit'){const j=S.visited.indexOf(i);el.checked?(j<0&&S.visited.push(i)):(j>=0&&S.visited.splice(j,1));save();render();return}S[k][i]=el.checked;save();if(k==='pack')render();return}
 if(el.dataset.xjn!==undefined){S.journal[el.dataset.xjn]=el.value.slice(0,2000);save();toast('✓')}});
document.addEventListener('input',e=>{const el=e.target;if(el&&el.id==='sr-note')view.p.note=el.value;if(el&&el.dataset&&el.dataset.xjn!==undefined){S.journal[el.dataset.xjn]=el.value.slice(0,2000);clearTimeout(FC.js);FC.js=setTimeout(save,600)}});

// ---------------- v5: 50 more features ----------------
['favs','recent'].forEach(k=>{if(!Array.isArray(S[k]))S[k]=[]});if(!S.pnotes||typeof S.pnotes!=='object')S.pnotes={};
const cairoNow=()=>{const p=new Intl.DateTimeFormat('en-GB',{timeZone:'Africa/Cairo',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(new Date());const g=x=>+((p.find(y=>y.type===x)||{}).value||0);return {h:g('hour')%24,m:g('minute')}};
const cairoHM=()=>{const n=cairoNow();return String(n.h).padStart(2,'0')+':'+String(n.m).padStart(2,'0')};
function isOpen(k){const p=PLACES[k];if(!p||!p.hours)return null;const m=String(p.hours).match(/(\d\d):(\d\d)\D+(\d\d):(\d\d)/);if(!m)return /24/.test(p.hours)?true:null;const n=cairoNow(),c=n.h*60+n.m,a=+m[1]*60+ +m[2],b=+m[3]*60+ +m[4];return b>a?(c>=a&&c<b):(c>=a||c<b)}
const openBadge=k=>{const o=isOpen(k);return o==null?'':` · <b style="color:${o?'#0E7A3A':'#B91C1C'}">${t(o?'openNow':'closedNow')}</b>`};
const eaDigits=n=>String(n).replace(/\d/g,d=>'٠١٢٣٤٥٦٧٨٩'[d]);
const gGuide=id=>({sc:'scT',lp:'lpT',hl:'hlT',mn:'mnT',cs:'csT',fd:'fdT',wm:'wmT',ag:'agT'})[id];

// big text + alarms
const AL={};
function bigShow(txt,sub){const o=document.createElement('div');o.className='bigov';o.setAttribute('role','dialog');o.innerHTML=`<div class="big" dir="auto">${esc(txt)}</div>${sub?`<div class="small muted" dir="auto">${esc(sub)}</div>`:''}<div class="xs muted">${t('alStop')}</div>`;o.addEventListener('click',()=>o.remove());document.body.appendChild(o)}
function alarmStop(){clearInterval(AL.iv);try{AL.ctx&&AL.ctx.close()}catch(_){}AL.ctx=null;document.querySelectorAll('.strobe').forEach(x=>x.remove())}
function strobe(){alarmStop();const o=document.createElement('div');o.className='strobe';o.textContent=t('alStop');o.addEventListener('click',alarmStop);document.body.appendChild(o);let on=0;AL.iv=setInterval(()=>{on^=1;o.style.background=on?'#fff':'#C2410C'},180)}
function siren(){alarmStop();try{const A=window.AudioContext||window.webkitAudioContext;const c=new A(),o=c.createOscillator(),g=c.createGain();o.type='sawtooth';g.gain.value=.25;o.connect(g);g.connect(c.destination);o.start();AL.ctx=c;let up=1;const sw=()=>{o.frequency.setTargetAtTime(up?1300:650,c.currentTime,.25);up^=1};sw();AL.iv=setInterval(sw,600)}catch(_){}const ov=document.createElement('div');ov.className='strobe';ov.style.background='#C2410C';ov.style.color='#fff';ov.textContent=t('alStop');ov.addEventListener('click',alarmStop);document.body.appendChild(ov)}

// environment: UV + air quality (Open-Meteo, free)
function loadEnv(){if(LIVE.env!==undefined)return;LIVE.env=null;const c=cacheGet('yalla-env',3600000);if(c){LIVE.env=c;return}
 Promise.all([fetch('https://api.open-meteo.com/v1/forecast?latitude=30.04&longitude=31.24&daily=uv_index_max&forecast_days=1&timezone=Africa%2FCairo').then(r=>r.json()).catch(()=>null),fetch('https://air-quality-api.open-meteo.com/v1/air-quality?latitude=30.04&longitude=31.24&current=us_aqi').then(r=>r.json()).catch(()=>null)]).then(([a,b])=>{const uv=a&&a.daily&&a.daily.uv_index_max?a.daily.uv_index_max[0]:null,aq=b&&b.current?b.current.us_aqi:null;if(uv==null&&aq==null)return;LIVE.env={uv,aq};cacheSet('yalla-env',LIVE.env);if(view.name==='tools')render()})}
const uvCat=u=>tl('uvL')[u<3?0:u<6?1:u<8?2:u<11?3:4];
const aqCat=a=>tl('aqL')[a<=50?0:a<=100?1:a<=150?2:a<=200?3:a<=300?4:5];
function nextPrayer(){const P=LIVE.prayer;if(!P)return '';const cur=cairoHM();const k=['Fajr','Dhuhr','Asr','Maghrib','Isha'].find(x=>P[x]>cur)||'Fajr';return t('nextPr',{p:t('pr_'+k),t:'<span class="ltr">'+P[k]+'</span>'})}
function todayCard2(){loadEnv();const tz=Intl.DateTimeFormat().resolvedOptions().timeZone,E=LIVE.env;const home=tz&&tz!=='Africa/Cairo'?` · ${t('clockHome')} <b class="ltr">${new Date().toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit'})}</b>`:'';
 return `<div class="card small stack" style="gap:6px"><div class="ic8">${ic('clock','currentColor',16)} ${t('clockCairo')} <b class="ltr">${cairoHM()}</b>${home}</div>${LIVE.prayer?`<div class="ic8">${ic('moon','currentColor',16)} ${nextPrayer()}</div>`:''}${E?`<div>${E.uv!=null?`${ic('sun','currentColor',16)} ${t('uvT')} <b class="ltr">${Math.round(E.uv)}</b> · ${uvCat(E.uv)}`:''}${E.uv!=null&&E.aq!=null?' &nbsp; ':''}${E.aq!=null?`${ic('wave','currentColor',16)} ${t('aqT')} <b class="ltr">${Math.round(E.aq)}</b> · ${aqCat(E.aq)}`:''}</div>`:''}</div>`}

// home: countdown + next up
function homeExtras2(){const P=S.profile;let h='';if(P.arrive){const n=Math.ceil((new Date(P.arrive+'T00:00')-new Date(new Date().toDateString()))/86400000);if(n>0)h+=`<button class="list-item" style="margin-bottom:14px" data-act="go" data-v="before"><div class="thumb" style="background:var(--gold)">${ic('cal','#fff')}</div><div style="flex:1"><div class="b">${t('bgDays',{n})}</div><div class="xs muted">${t('bgT')}</div></div></button>`}
 const cur=cairoHM(),nx=(S.itin[0]||[]).filter(a=>a.time>cur&&PLACES[a.id]).sort((a,b)=>a.time.localeCompare(b.time))[0];
 if(nx)h+=`<div class="sec-title" style="margin-top:0">${t('nextUp')}</div><button class="list-item" style="margin-bottom:14px" data-act="place" data-id="${nx.id}"><div class="thumb" style="${thumbBg(nx.id,PLACES[nx.id].color,1)}">${nx.time}</div><div style="flex:1"><div class="b">${L(PLACES[nx.id])}</div><div class="xs muted">${L(PLACES[nx.id].area)}${openBadge(nx.id)}</div></div></button>`;return h}

// tools hub: more groups
function g2(title,items){return `<div class="sec-title" style="margin:8px 0 0">${title}</div><div class="tgrid">${items.map(([v,i,k,id])=>v[0]==='x'?`<button class="qa" data-act="${v}">${ic(i,'#0E6E6B')}${t(k)}</button>`:`<button class="qa" data-act="go" data-v="${v}"${id?` data-id="${id}"`:''}>${ic(i,'#0E6E6B')}${t(k)}</button>`).join('')}</div>`}
function toolsMore(){return g2(t('grpSafe')+' +',[['excards','chat','ecT'],['alarm','sound','alT'],['ecard','doc','ecardT'],['g','shield','scT','sc'],['g','doc','lpT','lp'],['xSendPlan','share','sendPlan']])
 +g2(t('grpMoney'),[['split','list','splitT'],['budget','tag','bdT'],['bargain','tag','bgnT'],['g','bulb','mnT','mn']])
 +g2(t('grpGo')+' +',[['nearby','explore','nbT'],['distance','map','dsT'],['hotelloc','bed','hlocT'],['favs','heart','favT'],['units','list','unT']])
 +g2(t('grpLang'),[['numbers','list','numT'],['bigtext','chat','bigT']])
 +g2(t('grpHealth'),[['g','heart','hlT','hl'],['water','sun','waT'],['g','guide','agT','ag']])
 +g2(t('grpGuides'),[['g','bulb','csT','cs'],['g','food','fdT','fd'],['g','guide','wmT','wm'],['xSurprise','globe','surprise']])
 +g2(t('grpMe'),[['stats','list','stT'],['data','doc','dataT'],['display','gear','dispT'],['search','explore','srchT'],['keys','list','kbT']])}

// generic guide
install_g_1();

// safety
const ECAR=['محتاج دكتور','من فضلك اطلب الإسعاف','من فضلك اطلب الشرطة','أنا تايه. ممكن تساعدني؟','عندي حساسية من الأكل ده','من فضلك وصّلني لمستشفى'];
V.excards=__lazyView('excards',()=>import('../views/excards.js').then(m=>m.install_excards_1()));
V.alarm=__lazyView('alarm',()=>import('../views/alarm.js').then(m=>m.install_alarm_1()));
V.ecard=__lazyView('ecard',()=>import('../views/ecard.js').then(m=>m.install_ecard_1()));

// money
V.split=__lazyView('split',()=>import('../views/split.js').then(m=>m.install_split_1()));
function splitCalc(){const rt=(document.getElementById('sp-total')||{}).value,rn=(document.getElementById('sp-n')||{}).value,T=+rt,n=+rn,tp=+(document.getElementById('sp-tip')||{}).value||0;view.p.tot=rt??'';view.p.n=rn??2;view.p.tip=tp;
 // P2: a bill above 0 and a whole number of people (1–100); anything else shows why instead of a number
 const badT=rt!==''&&rt!=null&&!(Number.isFinite(T)&&T>0),badN=!(Number.isInteger(n)&&n>=1&&n<=100);const o=document.getElementById('sp-out'),m=document.getElementById('sp-msg');
 if(m)m.textContent=badT?t('sp9Total'):badN?t('sp9People'):'';if(o)o.textContent=(!badT&&!badN&&T>0)?egp(Math.ceil(T*(1+tp/100)/n)):'—'}
install_budget_1();
V.bargain=__lazyView('bargain',()=>import('../views/bargain.js').then(m=>m.install_bargain_1()));
function bargainCalc(){const a=+(document.getElementById('bg-ask')||{}).value||0;view.p.ask=a||'';const o=document.getElementById('bg-open'),f=document.getElementById('bg-fair');if(!o)return;o.textContent=a?egp(Math.round(a*.5/5)*5):'—';f.textContent=a?egp(Math.round(a*.6/5)*5)+' – '+egp(Math.round(a*.75/5)*5):'—'}

// trip extras
V.tripprint=__lazyView('tripprint',()=>import('../views/tripprint.js').then(m=>m.install_tripprint_1()));
function tripIcs(){if(!S.profile.arrive){toast(t('bgNoDate'));go('ob1');return}const ics=tripIcs9();if(!ics){toast(t('rem9Empty'));return}dlFile('yalla-trip.ics','text/calendar',ics);toast(t('rem9IcsDone'))}

// places: saved, recent, distance, hotel, nearby
const plRow=k=>`<button class="list-item" data-act="place" data-id="${k}"><div class="thumb" style="${thumbBg(k,PLACES[k].color,1)}"></div><div style="flex:1"><div class="b">${L(PLACES[k])}</div><div class="xs muted">${L(PLACES[k].area)}${openBadge(k)}</div></div></button>`;
V.favs=__lazyView('favs',()=>import('../views/favs.js').then(m=>m.install_favs_1()));
const _vPlace=V.place;install_place_2();
V.distance=__lazyView('distance',()=>import('../views/distance.js').then(m=>m.install_distance_1()));
V.hotelloc=__lazyView('hotelloc',()=>import('../views/hotelloc.js').then(m=>m.install_hotelloc_1()));
function loadNearby(){LIVE.nb={st:'loading'};withPos(pos=>{if(!pos){LIVE.nb={st:'noloc'};if(view.name==='nearby')render();return}const ck='yalla-nb-'+pos[0].toFixed(2)+','+pos[1].toFixed(2),c=cacheGet(ck,1800000);if(c){LIVE.nb={st:'ok',v:c,pos};if(view.name==='nearby')render();return}
 const q=`[out:json][timeout:25];(nwr["amenity"~"^(pharmacy|atm|hospital|clinic)$"](around:2000,${pos[0]},${pos[1]}););out center tags;`;
 fetch('https://overpass-api.de/api/interpreter',{method:'POST',body:'data='+encodeURIComponent(q),headers:{'Content-Type':'application/x-www-form-urlencoded'}}).then(r=>r.json()).then(j=>{const v=(j.elements||[]).map(e=>{const g=e.tags||{};return {a:g.amenity,n:(S.lang==='ar'&&g['name:ar'])||g['name:en']||g.name||'',lat:e.lat||(e.center&&e.center.lat),lon:e.lon||(e.center&&e.center.lon)}}).filter(x=>x.lat);cacheSet(ck,v);LIVE.nb={st:'ok',v,pos};if(view.name==='nearby')render()}).catch(()=>{LIVE.nb={st:'err'};if(view.name==='nearby')render()})})}
V.nearby=__lazyView('nearby',()=>import('../views/nearby.js').then(m=>m.install_nearby_1()));
V.units=__lazyView('units',()=>import('../views/units.js').then(m=>m.install_units_1()));
const r2=x=>Math.round(x*100)/100;const UCONV={c:v=>r2(v*9/5+32),f:v=>r2((v-32)*5/9),km:v=>r2(v*.621371),mi:v=>r2(v/.621371),kg:v=>r2(v*2.20462),lb:v=>r2(v/2.20462),m:v=>r2(v*3.28084),ft:v=>r2(v/3.28084)};const UPAIR={c:'f',f:'c',km:'mi',mi:'km',kg:'lb',lb:'kg',m:'ft',ft:'m'};

// language
const NUMS=[[0,'صفر'],[1,'واحد'],[2,'اتنين'],[3,'تلاتة'],[4,'أربعة'],[5,'خمسة'],[6,'ستة'],[7,'سبعة'],[8,'تمانية'],[9,'تسعة'],[10,'عشرة'],[20,'عشرين'],[50,'خمسين'],[100,'مية'],[200,'ميتين'],[500,'خمسمية'],[1000,'ألف']];
V.numbers=__lazyView('numbers',()=>import('../views/numbers.js').then(m=>m.install_numbers_1()));
install_bigtext_1();

// health / comfort
V.water=__lazyView('water',()=>import('../views/water.js').then(m=>m.install_water_1()));
LIVE.lastWater=Date.now();setInterval(()=>{if(S.water&&Date.now()-LIVE.lastWater>S.water*60000){LIVE.lastWater=Date.now();toast(t('waMsg'));try{navigator.vibrate&&navigator.vibrate(300)}catch(_){}}},30000);

// me & data
V.stats=__lazyView('stats',()=>import('../views/stats.js').then(m=>m.install_stats_1()));
install_data_1();
function applyDisp(){const h=document.documentElement;h.classList.toggle('y-hc',!!S.hc);h.classList.toggle('y-rm',!!S.rm);h.classList.toggle('y-er',!!S.er)}applyDisp();
install_display_1();
V.keys=__lazyView('keys',()=>import('../views/keys.js').then(m=>m.install_keys_1()));
const SEARCH_TOOLS=[['medplan','md8T'],['inbox','in8T'],['saferide','srT'],['fakecall','fcT'],['embassy','ebT'],['plans','plT'],['before','bgT'],['packing','pkT'],['ramadan','rmT'],['metro','mtT'],['transit','gaT'],['shopping','shT'],['passport','ppT'],['journal','jnT'],['meds','mdT'],['excards','ecT'],['alarm','alT'],['ecard','ecardT'],['split','splitT'],['budget','bdT'],['bargain','bgnT'],['nearby','nbT'],['distance','dsT'],['hotelloc','hlocT'],['favs','favT'],['units','unT'],['numbers','numT'],['bigtext','bigT'],['water','waT'],['stats','stT'],['data','dataT'],['display','dispT'],['keys','kbT'],['guides','guidesT'],['visa','qa_visa'],['price','qa_price'],['care','qa_care'],['bookings','bookingsT'],['settings','settings']];
function searchResults(q){q=(q||'').toLowerCase().trim();if(!q)return '';const hit=s=>String(s).toLowerCase().includes(q);
 const pl=Object.keys(PLACES).filter(k=>hit(PLACES[k].en+' '+PLACES[k].ar+' '+L(PLACES[k])+' '+L(PLACES[k].area))).map(plRow);
 const tlz=SEARCH_TOOLS.filter(([v,k])=>hit(t(k))).map(([v,k])=>`<button class="list-item" data-act="go" data-v="${v}"><div style="flex:1" class="b">${t(k)}</div></button>`);
 const gd=Object.keys({sc:1,lp:1,hl:1,mn:1,cs:1,fd:1,wm:1,ag:1}).filter(id=>hit(t(gGuide(id))+' '+t(id+'L'))).map(id=>`<button class="list-item" data-act="go" data-v="g" data-id="${id}"><div style="flex:1" class="b">${t(gGuide(id))}</div></button>`);
 const all=[...pl,...tlz,...gd];return all.length?`<div class="stack">${all.join('')}</div>`:`<div class="card empty">${t('srchNone')}</div>`}
V.search=__lazyView('search',()=>import('../views/search.js').then(m=>m.install_search_1()));

// actions
document.addEventListener('click',e=>{const el=e.target.closest('[data-act]');if(!el)return;const a=el.dataset.act,d=el.dataset;if(a[0]!=='x')return;
 switch(a){
 case 'xBig':bigShow(ECAR[+d.i],tl('ecL')[+d.i]);break;
 case 'xBigShow':{const v=((document.getElementById('big-in')||{}).value||'').trim();if(!v)break;S.bigLast=v.slice(0,200);save();bigShow(v);break}
 case 'xStrobe':strobe();break;
 case 'xSiren':siren();break;
 case 'xSendPlan':{const txt=t('shareHead')+'\n'+S.itin.map((day,i)=>t('day',{n:i+1})+': '+day.map(x=>x.time+' '+L(PLACES[x.id])).join(' → ')).join('\n')+(S.profile.hotel?'\n'+t('ecHotel')+': '+S.profile.hotel:'');const p=emc();if(p)openOut('https://wa.me/'+p+'?text='+encodeURIComponent(txt));else if(navigator.share)navigator.share({title:'Yalla',text:txt}).catch(()=>{});else{toast(t('srNeedContact'));go('settings')}break}
 case 'xCsv':{const rows=[['day','amount_egp','note','time']].concat((S.spend||[]).map(x=>[x.d+1,x.a,'"'+String(x.n||'').replace(/"/g,'""')+'"',new Date(x.at||0).toISOString()]));dlFile('yalla-spending.csv','text/csv','\ufeff'+rows.map(r=>r.join(',')).join('\n'));break}
 case 'xTripIcs':tripIcs();break;
 case 'xDup':{const i=+d.d;if(S.itin.length>=30)break;S.itin.splice(i+1,0,JSON.parse(JSON.stringify(S.itin[i]||[])));shiftMeta(i+1,1);if(S.dayNames[i])S.dayNames[i+1]=S.dayNames[i];save();view.p.day=i+1;render();break}
 case 'xClear':{const i=+d.d;if(view.p.clr!==i){view.p.clr=i;render();break}S.itin[i]=[];view.p.clr=null;save();render();break}
 case 'xFav':{const k=d.id,i=S.favs.indexOf(k);i<0?S.favs.push(k):S.favs.splice(i,1);save();render();break}
 case 'xSharePlace':{const p=PLACES[d.id];if(!p)break;const txt=L(p)+' – '+L(p.desc)+(COORDS[d.id]?'\nhttps://maps.google.com/?q='+COORDS[d.id].join(','):'');if(navigator.share)navigator.share({title:L(p),text:txt,url:location.href.split(/[?#]/)[0]+'?go=place&id='+d.id}).catch(()=>{});else if(navigator.clipboard)navigator.clipboard.writeText(txt).then(()=>toast(t('copied')));break}
 case 'xDriver':{const p=PLACES[d.id];if(p)bigShow(p.ar+(p.area&&p.area.ar?'، '+p.area.ar:''),'من فضلك وصّلني هنا');break}
 case 'xHotelSave':withPos(pos=>{if(!pos){toast(t('hl9NoFix'));return}S.hotelPos=[+pos[0].toFixed(5),+pos[1].toFixed(5)];save();toast(t('hlocSaved'));render()},true);break;
 case 'xNbRetry':LIVE.nb=null;render();break;
 case 'xNumSay':{const v=(document.getElementById('num-in')||{}).value;if(!v)break;const b=document.createElement('button');b.dataset.act='say';b.dataset.txt=eaDigits(v);b.style.display='none';document.body.appendChild(b);b.click();b.remove();break}
 case 'xWater':S.water=+d.m;LIVE.lastWater=Date.now();save();render();break;
 case 'xSurprise':{const L4=SIGHTS();go('place',{id:L4[Math.floor(Math.random()*L4.length)]});break}
 case 'xExport':dlFile('yalla-backup-'+new Date().toISOString().slice(0,10)+'.json','application/json',JSON.stringify({yalla:1,at:new Date().toISOString(),S},null,1));break;
 }});
document.addEventListener('input',e=>{const el=e.target;if(!el)return;
 if(el.id&&el.id.startsWith('sp-'))splitCalc();
 if(el.id==='bg-ask')bargainCalc();
 if(el.id==='num-in'){const o=document.getElementById('num-out');if(o)o.textContent=el.value?eaDigits(el.value):'—'}
 if(el.id==='srch-q'){view.p.q=el.value;const r=document.getElementById('srch-res');if(r)r.innerHTML=searchResults(el.value)}
 if(el.dataset&&el.dataset.u){const v=parseFloat(el.value),o=document.querySelector(`[data-u="${UPAIR[el.dataset.u]}"]`);if(o)o.value=isNaN(v)?'':UCONV[el.dataset.u](v)}
 if(el.dataset&&el.dataset.xnote!==undefined){S.pnotes[el.dataset.xnote]=el.value.slice(0,500);clearTimeout(AL.nt);AL.nt=setTimeout(save,500)}});
document.addEventListener('change',e=>{const el=e.target;if(!el)return;
 if(el.id==='sp-tip')splitCalc();
 if(el.id==='bd-in'){S.budget=Math.max(0,Math.round(+el.value||0));save();render()}
 if(el.id==='ds-a'||el.id==='ds-b'){view.p[el.id==='ds-a'?'a':'b']=el.value;render()}
 if(el.dataset&&el.dataset.xdisp){S[el.dataset.xdisp]=el.checked;save();applyDisp()}
 if(el.id==='data-file'&&el.files&&el.files[0]){const fr=new FileReader();fr.onload=()=>{try{const o=JSON.parse(fr.result);if(!o||o.yalla!==1||!o.S||!o.S.profile||!Array.isArray(o.S.itin))throw 0;Object.keys(S).forEach(k=>delete S[k]);Object.assign(S,o.S);save();applyDisp();toast(t('dataDone'));stack=[];view={name:'home',p:{}};render()}catch(_){toast(t('dataBad'))}};fr.readAsText(el.files[0])}});
// keyboard shortcuts (computers)
document.addEventListener('keydown',e=>{if(e.ctrlKey||e.metaKey||e.altKey)return;const tg=e.target;if(tg&&/^(INPUT|TEXTAREA|SELECT)$/.test(tg.tagName)){if(e.key==='Escape')tg.blur();return}
 if(e.key==='Escape'){const o=document.querySelector('.bigov,.strobe,#fcall,.overlay');if(o){if(o.classList.contains('strobe'))alarmStop();else if(o.id==='fcall'){ringStop();o.remove()}else o.remove();return}if(stack.length)back();return}
 const nav={'1':'home','2':'explore','3':'trip','4':'help'}[e.key];if(nav){stack=[];view={name:nav,p:{}};render();window.scrollTo(0,0);return}
 if(e.key==='t'||e.key==='T')go('tools');else if(e.key==='s'||e.key==='S')go('settings');else if(e.key==='/'){e.preventDefault();go('search');setTimeout(()=>{const i=document.getElementById('srch-q');if(i)i.focus()},50)}});

// ---------------- v6: 100 more features ----------------
['trips','tripsBin','packCustom','todoCustom','pins','phFav','recentTools'].forEach(k=>{if(!Array.isArray(S[k]))S[k]=[]});
// H2: a report left 'pending' by a closed app is uncertain; older reports never had a state (sent in the background).
(Array.isArray(S.reports)?S.reports:(S.reports=[])).forEach(r=>{if(!r||typeof r!=='object')return;if(r.state==='pending'){r.state='failed';r.code='unknown';r.maybe=true}else if(!r.state){r.state=r.synced?'received':'failed';r.code=r.synced?null:'legacy'}});['visitedAt','prate','dayNames','cityStamps'].forEach(k=>{if(!S[k]||typeof S[k]!=='object')S[k]={}});
const appendMain=(h,x)=>{const i=h.lastIndexOf('</main>');return i<0?h+x:h.slice(0,i)+x+h.slice(i)};
const ARSPEAK=(txt,rate)=>{try{speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(txt);const vs=speechSynthesis.getVoices();u.voice=vs.find(v=>/^ar-EG/i.test(v.lang))||vs.find(v=>/^ar/i.test(v.lang))||null;u.lang=u.voice?u.voice.lang:'ar-EG';u.rate=rate||.85;speechSynthesis.speak(u)}catch(_){toast(t('noArVoice'))}};
const fileSize=n=>n<1024?n+' B':n<1048576?(n/1024).toFixed(1)+' KB':(n/1048576).toFixed(1)+' MB';
const GG={sc:'scT',lp:'lpT',hl:'hlT',mn:'mnT',cs:'csT',fd:'fdT',wm:'wmT',ag:'agT',nt:'ntT',dh:'dhT',nl:'nlT',pg:'pgT',kf:'kfT',su:'suT',mc:'mcT',mq:'mqT',tp:'tpT',qf:'qfT',bp:'bpT',tx:'txT'};
const GAR={bp:['بكام ده؟','غالي قوي','آخر كلام كام؟','هاخد اتنين، تعمل كام؟','لا شكرًا، مش عايز','تمام، اتفقنا'],tx:['يمين','شمال','على طول','هنا كويس','استنى هنا لو سمحت','بالراحة لو سمحت']};
const SIGNS=['دخول','خروج','دورة مياه','رجال','سيدات','مفتوح','مغلق','ادفع','اسحب','ممنوع الدخول'];

// render hook: colours, offline bar, auto dark, accent, back to top
const ACCENTS=[null,['#1D4ED8','#173EA8','#E0E8FB'],['#6D28D9','#561FB0','#EDE7FB'],['#BE185D','#97124A','#FBE5EF']];
function applyLook(){const h=document.documentElement;const a=ACCENTS[S.accent||0];['--teal','--teal-d','--teal-l'].forEach((v,i)=>a?h.style.setProperty(v,a[i]):h.style.removeProperty(v));h.classList.toggle('y-sp',!!S.sp);
 if(S.autoDark&&LIVE.sun){const c=cairoHM();h.classList.toggle('dark',c>=LIVE.sun.set||c<LIVE.sun.rise)}}
const _render6=render;render=function(){_render6();document.querySelectorAll('.tgrid').forEach((g,i)=>g.dataset.c=i%6);applyLook();
 let ob=document.querySelector('.offbar');if(!navigator.onLine){if(!ob){ob=document.createElement('div');ob.className='offbar';ob.setAttribute('role','status');document.body.appendChild(ob)}ob.textContent=t('offlineBar')}else if(ob)ob.remove();
 if(S.autoDark)loadSun();
 if(view.name==='daymap')setTimeout(drawDayMap,60);
 if(['home','explore','trip','help','tools'].includes(view.name)||V[view.name]&&!view.p.id){S.lastView=view.name;save()}};
window.addEventListener('online',()=>render());window.addEventListener('offline',()=>render());
const tt=document.createElement('button');tt.className='totop';tt.setAttribute('aria-label','↑');tt.innerHTML=ic('up');tt.onclick=()=>window.scrollTo({top:0,behavior:'smooth'});document.body.appendChild(tt);window.addEventListener('scroll',()=>tt.classList.toggle('on',scrollY>900),{passive:true});
const _go6=go;go=function(n,p,push){if(SEARCH_TOOLS.some(x=>x[0]===n)||n==='g'){const key=n==='g'?'g:'+((p||{}).id||''):n;S.recentTools=[key,...S.recentTools.filter(x=>x!==key)].slice(0,6)}return _go6(n,p,push)};

// my trip extras
const fullTripFees=()=>S.itin.flat().reduce((a,x)=>a+((PLACES[x.id]||{}).entry||0),0);
function dayKmOf(items){let k=0;for(let i=1;i<items.length;i++){const v=kmBetween(items[i-1].id,items[i].id);if(v<1e8)k+=v}return k}
// ===== Phase 9: trip reminders =====
// Calendar reminders (.ics) work with Yalla closed; in-app reminders only while Yalla is open. The card says so.
function cairoOffsetMin(d){try{const p=new Intl.DateTimeFormat('en-US',{timeZone:'Africa/Cairo',timeZoneName:'shortOffset'}).formatToParts(d).find(x=>x.type==='timeZoneName').value;const m=p.match(/GMT([+-])(\d+)(?::(\d+))?/);return m?(m[1]==='-'?-1:1)*(+m[2]*60+ +(m[3]||0)):120}catch(_){return 120}}
function tripDayDate(i){const a=S.profile&&S.profile.arrive;if(!a)return null;const d=new Date(a+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+i);return d.toISOString().slice(0,10)}
function cairoToUtc(ymd,hm){const g=new Date(ymd+'T'+hm+':00Z');return new Date(g.getTime()-cairoOffsetMin(g)*60000)}
function closeMin(k){const m=String((PLACES[k]||{}).hours||'').match(/(\d\d):(\d\d)\D+(\d\d):(\d\d)/);return m?+m[3]*60+ +m[4]:null}
function tripIcs9(){const f=x=>x.toISOString().replace(/[-:]/g,'').replace(/\.\d{3}/,''),esc9=x=>String(x||'').replace(/[\\,;]/g,' ').replace(/\n/g,' ');const L9=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Yalla//Trip//EN','CALSCALE:GREGORIAN'];let n=0;
 S.itin.forEach((day,i)=>{const ymd=tripDayDate(i);if(!ymd)return;day.filter(a=>PLACES[a.id]&&/^\d\d:\d\d$/.test(a.time||'')).forEach(a=>{const p=PLACES[a.id],st=cairoToUtc(ymd,a.time),en=new Date(st.getTime()+90*60000),c=COORDS[a.id];n++;
  L9.push('BEGIN:VEVENT','UID:'+ymd+'-'+a.id+'-'+a.time.replace(':','')+'@yalla','DTSTAMP:'+f(new Date()),'DTSTART:'+f(st),'DTEND:'+f(en),'SUMMARY:'+esc9(L(p)),'LOCATION:'+esc9(p.en+', Egypt'),...(c?['GEO:'+c[0]+';'+c[1]]:[]),'DESCRIPTION:'+esc9(t('rem9IcsD',{h:p.hours||'–',f:p.entry?egp(p.entry):'–'})),'BEGIN:VALARM','TRIGGER:-PT30M','ACTION:DISPLAY','DESCRIPTION:'+esc9(L(p)),'END:VALARM','END:VEVENT')})});
 L9.push('END:VCALENDAR');return n?L9.join('\r\n'):null}
function rem9Card(){const has=!!(S.profile&&S.profile.arrive),on=!!S.rem9,perm=window.Notification?Notification.permission:'unsupported';
 return `<div class="rem9"><div class="rem9h">${ic('clock','currentColor',18)}<b>${t('rem9T')}</b></div>
 ${has?'':`<p class="xs">${t('rem9NoDate')} <button class="linkbtn" data-act="go" data-v="ob1">${t('rem9SetDate')}</button></p>`}
 <div class="rem9a"><button class="pill" data-act="x9Ics"${has?'':' disabled'}>${ic('cal','currentColor',15)} ${t('rem9Cal')}</button><button class="pill${on?' on':''}" data-act="x9Rem" aria-pressed="${on}">${ic('clock','currentColor',15)} ${t(on?'rem9On':'rem9Off')}</button></div>
 <p class="xs muted">${t('rem9D')}${on&&perm==='denied'?' '+t('rem9Denied'):''}${on&&perm==='unsupported'?' '+t('rem9NoNotif'):''}</p></div>`}
function rem9Tick(){if(!S.rem9)return;const n=cairoNow(),now=n.h*60+n.m,today=new Date().toLocaleDateString('en-CA',{timeZone:'Africa/Cairo'});const idx=S.itin.findIndex((_,i)=>tripDayDate(i)===today);if(idx<0)return;
 S.rem9log=S.rem9log||{};const say=(key,msg)=>{if(S.rem9log[key])return;S.rem9log[key]=1;save();toast(msg,8000);try{if(window.Notification&&Notification.permission==='granted'&&document.hidden)new Notification('Yalla',{body:msg,icon:'icons/icon-192.png',tag:key})}catch(_){}};
 S.itin[idx].forEach(a=>{const p=PLACES[a.id];if(!p||!/^\d\d:\d\d$/.test(a.time||''))return;const st=+a.time.slice(0,2)*60+ +a.time.slice(3),cl=closeMin(a.id);
  if(st-now<=30&&st-now>=0)say(today+a.id+'s',t('rem9Soon',{p:L(p),t:a.time}));
  if(cl!=null&&now>=st&&cl-now<=60&&cl-now>0)say(today+a.id+'c',t('rem9Close',{p:L(p),m:cl-now}))})}
setInterval(rem9Tick,60000);setTimeout(rem9Tick,4000);
function tripClosed(d,a){if(!PLACES[a.id]||!/^\d\d:\d\d$/.test(a.time||''))return '';const m=String(PLACES[a.id].hours||'').match(/(\d\d):(\d\d)\D+(\d\d):(\d\d)/);if(!m)return '';const c=+a.time.slice(0,2)*60+ +a.time.slice(3),o=+m[1]*60+ +m[2],e=+m[3]*60+ +m[4];const open=e>o?(c>=o&&c<e):(c>=o||c<e);return open?'':` · <b style="color:#B91C1C">${t('closedAt')}</b>`}
function freeGaps(items){const out=[];const s=items.filter(x=>/^\d\d:\d\d$/.test(x.time)).slice().sort((a,b)=>a.time.localeCompare(b.time));for(let i=1;i<s.length;i++){const a=+s[i-1].time.slice(0,2)*60+ +s[i-1].time.slice(3)+120,b=+s[i].time.slice(0,2)*60+ +s[i].time.slice(3);if(b-a>=180){const from=s[i-1].id,used=new Set(S.itin.flat().map(x=>x.id));const near=SIGHTS().filter(k=>!used.has(k)).sort((x,y)=>kmBetween(from,x)-kmBetween(from,y))[0];out.push({a:String(Math.floor(a/60)).padStart(2,'0')+':'+String(a%60).padStart(2,'0'),b:s[i].time,near})}}return out}
function tripExtras(d){const items=S.itin[d]||[],fees=items.reduce((a,x)=>a+((PLACES[x.id]||{}).entry||0),0),km=dayKmOf(items),dt=tripDate(d),f=dt&&LIVE.fc&&LIVE.fc[dt];
 return `<div class="row wrap" style="gap:6px;margin-top:10px">${LIVE.undo?`<button class="pill" data-act="xUndo">↶ ${t('undo')}</button>`:''}${LIVE.undoDoc?`<button class="pill" data-act="xUndoDoc">↶ ${t('tr9UndoSwitch')}</button>`:''}<button class="pill" data-act="go" data-v="daymap">${ic('map','currentColor',14)} ${t('dayMap')}</button><button class="pill" data-act="xShareLink">${ic('share','currentColor',14)} ${t('shareLink')}</button><button class="pill" data-act="go" data-v="planqr">QR</button><button class="pill" data-act="go" data-v="trips">${t('tripsT')}</button></div>
 <input id="day-name" data-d="${d}" maxlength="40" placeholder="${t('dayName')}" value="${esc(S.dayNames[d]||'')}" style="margin-top:10px;height:40px">
 <div class="row wrap small muted" style="gap:14px;margin-top:8px"><span>${t('tripStops',{n:items.length})}</span>${fees?`<span>${t('dayFees')}: <b class="ltr">${egp(fees)}</b></span>`:''}${km?`<span>${t('dayKm')}: <b class="ltr">${km.toFixed(1)} km</b></span>`:''}<span>${t('tripTotals')}: <b class="ltr">${egp(fullTripFees())}</b></span></div><p class="est8">${src8('est',esc(t('est8T')))}<span>${t('est8D')}</span></p>${rem9Card()}
 ${f&&f[0]>=35?`<div class="warn" style="margin-top:8px">${t('hotDay')}</div>`:''}${freeGaps(items).map(g=>`<div class="info" style="margin-top:8px">${t('freeTime',{a:'<span class="ltr">'+g.a+'</span>',b:'<span class="ltr">'+g.b+'</span>'})}${g.near?` · <a href="#" data-act="place" data-id="${g.near}">${t('freeTry',{p:L(PLACES[g.near])})}</a>`:''}</div>`).join('')}`}
V.daymap=__lazyView('daymap',()=>import('../views/daymap.js').then(m=>m.install_daymap_1()));
function drawDayMap(){const el=document.getElementById('dmap'),LF=window.L;if(!el||!LF||el._done)return;el._done=1;const m=LF.map(el,{scrollWheelZoom:false}).setView([30.04,31.24],11);LF.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:18,attribution:'© OpenStreetMap'}).addTo(m);
 const pts=(S.itin[view.p.day||0]||[]).filter(x=>COORDS[x.id]).map(x=>COORDS[x.id]);pts.forEach((p,i)=>LF.marker(p,{icon:LF.divIcon({className:'',html:`<div style="width:28px;height:28px;border-radius:14px;background:#055C66;color:#fff;display:grid;place-items:center;font-weight:800;border:2px solid #fff">${i+1}</div>`,iconSize:[28,28]})}).addTo(m));if(pts.length>1){LF.polyline(pts,{color:'#C98A2E',weight:4,dashArray:'6 8'}).addTo(m);m.fitBounds(pts,{padding:[30,30]})}else if(pts.length)m.setView(pts[0],14);setTimeout(()=>m.invalidateSize(),80)}
const planCode=()=>S.itin.map(day=>day.filter(x=>PLACES[x.id]).map(x=>x.id+'@'+String(x.time||'').replace(':','')).join(',')).join(';');
/* H7: a share link must open on other phones, so it always uses a real HTTPS address: YALLA_CONFIG.shareOrigin if set
   (a staging test sets its own), else this page when it is served over https, else the public site. */
/* H4: a trip is its itinerary + day names + journal notes; they are saved, opened and moved together. */
const TRIPS_MAX=50;
const tripDoc=()=>({itin:JSON.parse(JSON.stringify(S.itin)),dayNames:{...(S.dayNames||{})},journal:{...(S.journal||{})}});
function loadDoc(x){S.itin=JSON.parse(JSON.stringify(x.itin&&x.itin.length?x.itin:[[]]));S.dayNames={...(x.dayNames||{})};S.journal={...(x.journal||{})}}
// retest H4: a trip counts as content if it has stops, day labels or notes
const docHas=x=>!!x&&((x.itin||[]).some(d=>d&&d.length)||Object.values(x.dayNames||{}).some(v=>String(v||'').trim())||Object.values(x.journal||{}).some(v=>v&&(typeof v!=='object'||Object.values(v).some(Boolean))));
// a change that could not be stored is never announced as saved: the screen says it is kept only until Yalla closes
const saved=(okKey,p)=>{const ok=save();toast(ok?t(okKey,p):t('tr9MemOnly'));return ok};
const sameDoc=(a,b)=>JSON.stringify([a.itin,a.dayNames||{},a.journal||{}])===JSON.stringify([b.itin,b.dayNames||{},b.journal||{}]);
function keepActive(label){const cur=tripDoc();if(!docHas(cur))return null;if(S.trips.some(x=>sameDoc(x,cur)))return null;if(S.trips.length>=TRIPS_MAX)return 'full';S.trips.unshift({name:label,...cur,at:Date.now(),auto:1});return 'kept'}
function shiftMeta(from,by){['dayNames','journal'].forEach(k=>{const o=S[k]||{},n={};Object.keys(o).forEach(i=>{const j=+i;n[j>=from?j+by:j]=o[i]});S[k]=n})}
/* H2: a report reference that will not collide with another visitor's (case_no is unique in the database). */
function reportRef(){const a='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';const v=new Uint8Array(8);(crypto.getRandomValues?crypto.getRandomValues(v):v.forEach((_,i)=>v[i]=Math.random()*256));let s='';v.forEach(x=>s+=a[x%a.length]);return 'TM-'+s.slice(0,4)+'-'+s.slice(4)}
// retest H7: the share base must be a canonical, externally reachable HTTPS address. Configured: YALLA_CONFIG.shareOrigin
// (config.js). Otherwise the page itself, if public HTTPS. Local, private-network and native (Capacitor localhost)
// origins, bases with a query/fragment/credentials, and an invalid configured value give null: sharing then says it is
// not set up instead of producing a link another phone cannot open.
const MAXDAYS=30;   // the most days a plan link carries; longer plans are refused before sharing, never cut
// Retest 2: a public share base is an https name a phone can reach. Every IP literal (0.0.0.0, ::, private, shared,
// documentation, multicast... and also public ones, which cannot carry the app's certificate) and every special-use
// or internal name (localhost, .local, .test, .invalid, .example, .internal, .home.arpa, single labels...) is refused.
const NONPUBLIC_TLD=new Set(['localhost','local','test','invalid','example','internal','intranet','lan','home','corp','private','arpa','onion','localdomain']);
function publicHttps(u){try{const x=new URL(u);if(x.protocol!=='https:'||x.username||x.password||x.search||x.hash)return null;
 const h=x.hostname.replace(/\.$/,'').toLowerCase();if(!h||h.startsWith('[')||/^[\d.]+$/.test(h)||/^0x/i.test(h))return null;   // IPv6 / IPv4 literals (the URL parser normalises other spellings)
 const parts=h.split('.'),tld=parts[parts.length-1];if(parts.length<2||parts.some(p=>!p)||NONPUBLIC_TLD.has(tld)||!/^([a-z]{2,63}|xn--[a-z0-9-]{2,59})$/.test(tld))return null;
 return x}catch(_){return null}}
function shareOrigin(){const c=(window.YALLA_CONFIG||{}).shareOrigin;
 if(c!=null){const x=publicHttps(String(c));return x?x.origin+(x.pathname.endsWith('/')?x.pathname:x.pathname+'/'):null}   // configured: use it or nothing
 if(window.Capacitor)return null;const x=publicHttps(location.href.split('#')[0].split('?')[0]);return x?x.origin+x.pathname.replace(/[^/]*$/,''):null}
const shareBlock=()=>!planCode().replace(/[;,]/g,'')?'qr9Empty':S.itin.length>MAXDAYS?'qr9TooManyDays':!shareOrigin()?'qr9NoBase':null;
const planLink=()=>{const o=shareOrigin();return o?o+'#plan='+encodeURIComponent(planCode()):null};
// retest H7: a link either round-trips exactly or says what it could not carry: more than MAXDAYS days is refused
// (never cut to 30), and stops this version cannot read are counted and shown in the preview.
function parsePlan(c){try{const raw=decodeURIComponent(c).split(';');if(raw.length>MAXDAYS)return 'too_long';let dropped=0;
 const days=raw.map(d=>d?d.split(',').map(x=>{const [id,tm]=x.split('@');if(PLACES[id]&&/^([01]\d|2[0-3])[0-5]\d$/.test(tm||''))return {id,time:tm.slice(0,2)+':'+tm.slice(2)};dropped++;return null}).filter(Boolean):[]);
 if(!days.some(d=>d.length))return null;days.dropped=dropped;return days}catch(_){return null}}
// Phase 16: personal "fill my passport" link (#fill-passport or #fill-passport=<name>): opens City stamps with a
// confirmation; nothing changes until the visitor taps Fill. Everything stays on this phone.
if(location.hash.startsWith('#fill-passport')){const q=new URLSearchParams(location.hash.slice(1).replace(/^fill-passport=?/,'n=')),nm=(q.get('n')||'').replace(/[<>]/g,'').slice(0,40),pick=(v,ok)=>ok.includes(v)?v:undefined,pr={nationality:/^[A-Z]{2}$/.test(q.get('nat')||'')?q.get('nat'):undefined,purpose:pick(q.get('pur'),['ancient','sea','medical','study','business','family']),who:pick(q.get('who'),['solo','couple','family','group']),budget:pick(q.get('bud'),['low','mid','high']),interests:q.get('int')?q.get('int').split(',').filter(x=>['history','food','markets','nile','nature','shopping'].includes(x)):undefined,days:+q.get('days')>=1&&+q.get('days')<=60?+q.get('days'):undefined,arrive:/^\d{4}-\d{2}-\d{2}$/.test(q.get('arr')||'')?q.get('arr'):undefined,access:q.has('acc')?q.get('acc')==='1':undefined};Object.keys(pr).forEach(k=>pr[k]===undefined&&delete pr[k]);history.replaceState(null,'',location.pathname+location.search);S.onboarded=true;stack=[{name:'home',p:{}}];view={name:'citypass',p:{fill:1,fillName:nm,fillProfile:pr}}}
/* H4: a shared plan link opens a visible preview (fresh tab or the tab already open). Nothing changes until the visitor chooses. */
function takePlanHash(atStart){if(!location.hash.startsWith('#plan='))return false;const p=parsePlan(location.hash.slice(6));history.replaceState(null,'',location.pathname+location.search);
 if(p==='too_long'){toast(t('tr9LinkTooLong',{n:MAXDAYS}));return false}
 if(!p){if(!atStart)toast(t('tr9BadLink'));return false}LIVE.shared=p;if(!S.onboarded)return true;if(atStart){stack=[{name:'home',p:{}}];view={name:'importplan',p:{}}}else go('importplan',{});return true}
if(typeof window!=='undefined')window.addEventListener('hashchange',()=>{if(takePlanHash(false))render()});
V.planqr=__lazyView('planqr',()=>import('../views/planqr.js').then(m=>m.install_planqr_1()));
V.trips=__lazyView('trips',()=>import('../views/trips.js').then(m=>m.install_trips_1()));
V.importplan=__lazyView('importplan',()=>import('../views/importplan.js').then(m=>m.install_importplan_1()));

// places
function placeMore(k){const p=PLACES[k],c=COORDS[k],r=S.prate[k]||0;let h=`<div class="card stack" style="gap:8px"><div class="row between"><span class="b small">${t('myRating')}</span><span class="stars">${[1,2,3,4,5].map(n=>`<button class="${n<=r?'on':''}" data-act="xRate" data-id="${k}" data-n="${n}" aria-label="${n}">★</button>`).join('')}</span></div>${p.entry&&conv(p.entry)?`<div class="row between small"><span>${t('entry')}</span><b class="ltr">${conv(p.entry)}</b></div>`:''}${p.access?`<span class="tag">${ic('access','currentColor',14)} ${t('sfBadge')}</span>`:''}</div>`;
 h+=`<a class="gmr8" target="_blank" rel="noopener" href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(p.en+', Egypt')}">${ic('star','currentColor',20)}<span><b>${t('gmR')}</b><span>${t('gmRD')}</span></span>${ic('share','currentColor',16)}</a>`;
 if(c)h+=`<div class="row wrap" style="gap:8px"><a class="pill" target="_blank" rel="noopener" href="https://www.google.com/maps/search/?api=1&query=${c[0]},${c[1]}">Google Maps</a><a class="pill" target="_blank" rel="noopener" href="https://www.openstreetmap.org/?mlat=${c[0]}&mlon=${c[1]}#map=17/${c[0]}/${c[1]}">OpenStreetMap</a><a class="pill" target="_blank" rel="noopener" href="https://maps.apple.com/?ll=${c[0]},${c[1]}&q=${encodeURIComponent(p.en)}">Apple Maps</a><button class="pill" data-act="xCopyC" data-id="${k}">${t('copyCoords')}</button></div>`;
 const near=Object.keys(COORDS).filter(x=>x!==k&&PLACES[x]&&kmBetween(k,x)<=2).sort((a,b)=>kmBetween(k,a)-kmBetween(k,b)).slice(0,4),same=Object.keys(PLACES).filter(x=>x!==k&&PLACES[x].cat===p.cat&&!near.includes(x)).slice(0,4);
 if(near.length)h+=`<div class="sec-title">${t('nearHere')}</div><div class="stack">${near.map(plRow).join('')}</div>`;if(same.length)h+=`<div class="sec-title">${t('sameKind')}</div><div class="stack">${same.map(plRow).join('')}</div>`;return h}
V.areas=__lazyView('areas',()=>import('../views/areas.js').then(m=>m.install_areas_1()));
V.compare=__lazyView('compare',()=>import('../views/compare.js').then(m=>m.install_compare_1()));

// money
const _vBudget=V.budget;install_budget_2();
const NOTES=[200,100,50,20,10,5,1];
V.cash=__lazyView('cash',()=>import('../views/cash.js').then(m=>m.install_cash_1()));
V.rates=__lazyView('rates',()=>import('../views/rates.js').then(m=>m.install_rates_1()));

// language
V.phrases=__lazyView('phrases',()=>import('../views/phrases.js').then(m=>m.install_phrases_1()));
V.quiz=__lazyView('quiz',()=>import('../views/quiz.js').then(m=>m.install_quiz_1()));
V.days=__lazyView('days',()=>import('../views/days.js').then(m=>m.install_days_1()));
V.signs=__lazyView('signs',()=>import('../views/signs.js').then(m=>m.install_signs_1()));
const _vBig=V.bigtext;install_bigtext_2();

// culture & calendar
V.holidays=__lazyView('holidays',()=>import('../views/holidays.js').then(m=>m.install_holidays_1()));
const calDate=cal=>{try{return new Intl.DateTimeFormat((LOCALE[S.lang]||'en-GB')+'-u-ca-'+cal,{day:'numeric',month:'long',year:'numeric'}).format(new Date())}catch(_){return ''}};
const _tc2=todayCard2;todayCard2=function(){const h=_tc2();return h.replace(/<\/div>$/,`<div class="ic8">${ic('cal','currentColor',16)} ${t('hijri')}: <b>${calDate('islamic-umalqura')}</b></div><div class="ic8">${ic('cal','currentColor',16)} ${t('copticD')}: <b>${calDate('coptic')}</b></div></div>`)};
function daysToRamadan(){try{const f=new Intl.DateTimeFormat('en-u-ca-islamic-umalqura',{month:'numeric',day:'numeric'});for(let i=0;i<400;i++){const d=new Date(Date.now()+i*86400000),p=f.formatToParts(d);const m=+p.find(x=>x.type==='month').value,dd=+p.find(x=>x.type==='day').value;if(m===9)return i===0||dd===1?(dd===1?i:0):0}}catch(_){}return null}
const _vRam=V.ramadan;install_ramadan_2();
function tipOfDay(){const all=[...tl('tipL'),...tl('csL'),...tl('mnL'),...tl('hlL'),...tl('ntL')];const day=Math.floor(Date.now()/86400000);return all[day%all.length]}

// handy tools
function qiblaBearing(p){const r=x=>x*Math.PI/180,K=[21.4225,39.8262];const la=r(p[0]),lo=r(p[1]),kla=r(K[0]),klo=r(K[1]);const y=Math.sin(klo-lo),x=Math.cos(la)*Math.tan(kla)-Math.sin(la)*Math.cos(klo-lo);return (Math.atan2(y,x)*180/Math.PI+360)%360}
V.qibla=__lazyView('qibla',()=>import('../views/qibla.js').then(m=>m.install_qibla_1()));
function startCompass(){const on=e=>{const b=qiblaBearing(LIVE.pos||[30.0444,31.2357]);   // P2: follows the location fix once it arrives
const h=e.webkitCompassHeading!=null?e.webkitCompassHeading:(e.absolute&&e.alpha!=null?360-e.alpha:null);const el=document.getElementById('qb-ar');if(h==null||!el)return;el.style.transform=`rotate(${b-h-90}deg)`};
 const go2=()=>{window.addEventListener('deviceorientationabsolute',on);window.addEventListener('deviceorientation',on);setTimeout(()=>{const n=document.getElementById('qb-note');if(n&&!LIVE.qbSeen)n.textContent=t('qbNo')},3000)};
 window.addEventListener('deviceorientation',()=>LIVE.qbSeen=1,{once:true});withPos(()=>{if(view.name==='qibla')render()});
 if(window.DeviceOrientationEvent&&typeof DeviceOrientationEvent.requestPermission==='function')DeviceOrientationEvent.requestPermission().then(s=>s==='granted'?go2():toast(t('qbNo'))).catch(()=>toast(t('qbNo')));else go2()}
const TM={};
V.timer=__lazyView('timer',()=>import('../views/timer.js').then(m=>m.install_timer_1()));
function tmTick(){const el=document.getElementById('tm-show');if(!TM.end)return;const left=Math.max(0,TM.end-Date.now());if(el)el.textContent=String(Math.floor(left/60000)).padStart(2,'0')+':'+String(Math.floor(left/1000)%60).padStart(2,'0');if(!left){TM.end=0;clearInterval(TM.iv);toast(t('tmDone'));try{navigator.vibrate&&navigator.vibrate([500,200,500,200,500])}catch(_){}try{const A=window.AudioContext||window.webkitAudioContext,c=new A(),o=c.createOscillator();o.frequency.value=880;o.connect(c.destination);o.start();setTimeout(()=>{o.stop();c.close()},900)}catch(_){}}}
const _vPack=V.packing;install_packing_2();
const _vBefore=V.before;install_before_2();
const TZS=['Europe/London','Europe/Berlin','Europe/Paris','Europe/Moscow','Asia/Riyadh','Asia/Dubai','Asia/Shanghai','Asia/Tokyo','Asia/Kolkata','America/New_York','America/Los_Angeles','Australia/Sydney'];
V.timeconv=__lazyView('timeconv',()=>import('../views/timeconv.js').then(m=>m.install_timeconv_1()));
if(navigator.getBattery)navigator.getBattery().then(b=>{const chk=()=>{if(b.level<.2&&!b.charging&&!LIVE.batWarned){LIVE.batWarned=1;toast(t('batLow'))}};chk();b.addEventListener('levelchange',chk)}).catch(()=>{});

// personal
V.pins=__lazyView('pins',()=>import('../views/pins.js').then(m=>m.install_pins_1()));
V.whatsnew=__lazyView('whatsnew',()=>import('../views/whatsnew.js').then(m=>m.install_whatsnew_1()));
function homeExtras3(){let h='';if(LIVE.shared)h+=`<div class="card stack" style="gap:8px;border-color:var(--gold);margin-bottom:14px"><div class="b">${t('sharedPlan')}</div><div class="xs muted">${LIVE.shared.map((d,i)=>t('day',{n:i+1})+': '+d.map(x=>L(PLACES[x.id])).join(', ')).join(' · ')}</div><div class="row" style="gap:8px"><button class="btn sm" data-act="xUseShared">${t('usePlan')}</button><button class="btn sm sec" data-act="xDropShared">${t('notNow')}</button></div></div>`;
 if(!S.tipsSeen)h+=`<div class="card stack" style="gap:6px;margin-bottom:14px;border-color:var(--teal)"><div class="b ic8">${ic('bulb','currentColor',18)} ${t('wnT')}</div>${bullets(tl('tipL'))}<div class="row" style="gap:8px"><button class="btn sm" data-act="xTipsSeen">${t('gotIt')}</button><button class="btn sm sec" data-act="go" data-v="whatsnew">${t('wnT')}</button></div></div>`;
 const pins=S.pins.map(v=>SEARCH_TOOLS.find(x=>x[0]===v)).filter(Boolean);if(pins.length)h+=`<div class="sec-title" style="margin-top:0">${t('pinned')}</div><div class="tgrid" style="margin-bottom:14px">${pins.map(([v,k])=>`<button class="qa" data-act="go" data-v="${v}">${ic('bulb','#0E6E6B')}${t(k)}</button>`).join('')}</div>`;
 h+=`<div class="info" style="margin-bottom:14px"><b>${t('tipDay')}:</b> ${esc(tipOfDay())}</div>`;return h}
function recentToolsRow(){const R=S.recentTools.map(k=>{if(k.startsWith('g:')){const id=k.slice(2);return GG[id]?['g',GG[id],id]:null}const x=SEARCH_TOOLS.find(y=>y[0]===k);return x?[x[0],x[1]]:null}).filter(Boolean).slice(0,4);return R.length?`<div class="row wrap" style="gap:6px"><span class="xs muted" style="align-self:center">${t('recentTools')}:</span>${R.map(([v,k,id])=>`<button class="pill" data-act="go" data-v="${v}"${id?` data-id="${id}"`:''}>${t(k)}</button>`).join('')}</div>`:''}
function toolsV6(){return g2(t('tripsT'),[['trips','list','tripsT'],['daymap','map','dayMap'],['planqr','share','qrT'],['areas','explore','areasT'],['compare','list','cmpT']])
 +g2(t('grpSafe')+' ++',[['xSafe','chat','imSafe'],['xLocNow','map','shareLocNow'],['g','moon','ntT','nt'],['g','sun','dhT','dh'],['g','globe','nlT','nl'],['xOffline','down','offT']])
 +g2(t('grpMoney')+' +',[['cash','tag','cntT'],['rates','globe','ratesT'],['g','tag','tpT','tp']])
 +g2(t('grpLang')+' +',[['phrases','chat','pbT'],['quiz','bulb','quizT'],['days','cal','daysT'],['signs','flag','signsT'],['g','tag','bpT','bp'],['g','car','txT','tx']])
 +g2(t('grpCulture'),[['holidays','cal','holT2'],['g','globe','qfT','qf'],['g','home','mqT','mq'],['g','share','pgT','pg']])
 +g2(t('grpUtil'),[['qibla','explore','qbT'],['timer','cal','tmT'],['timeconv','globe','tcT']])
 +g2(t('grpGuides')+' +',[['g','guide','kfT','kf'],['g','doc','suT','su'],['g','heart','mcT','mc']])
 +g2(t('grpMe')+' +',[['pins','home','pinsT'],['whatsnew','bulb','wnT'],['xRead','sound','readAloud']])}
SEARCH_TOOLS.push(['trips','tripsT'],['daymap','dayMap'],['areas','areasT'],['compare','cmpT'],['cash','cntT'],['rates','ratesT'],['phrases','pbT'],['quiz','quizT'],['days','daysT'],['signs','signsT'],['holidays','holT2'],['qibla','qbT'],['timer','tmT'],['timeconv','tcT'],['pins','pinsT'],['whatsnew','wnT']);
// guides: all of them, with Arabic lines for phrase guides, print and share
install_g_2();

// data & privacy
const _vData=V.data;install_data_2();
async function sha(txt){const b=await crypto.subtle.digest('SHA-256',new TextEncoder().encode('yalla:'+txt));return [...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,'0')).join('')}
function lockScreen(){if(!S.pinHash||document.querySelector('.lockov'))return;const o=document.createElement('div');o.className='lockov';o.innerHTML=`<img src="${LOGO}" alt="Yalla" style="height:44px"><div class="b">${t('pinEnter')}</div><input id="pin-in" type="password" inputmode="numeric" maxlength="4" autocomplete="off" aria-label="${t('pinEnter')}"><div id="pin-msg" class="small" style="color:#B91C1C;min-height:18px"></div><button class="btn sm sec" data-act="xPinReset" id="pin-reset">${t('pinReset')}</button><a class="xs" href="tel:126">SOS · 126</a>`;document.body.appendChild(o);setTimeout(()=>{const i=document.getElementById('pin-in');if(i)i.focus()},50)}
lockScreen();
const _vDisp=V.display;install_display_2();

// app updates + deep links
if('serviceWorker' in navigator&&navigator.serviceWorker.controller){navigator.serviceWorker.addEventListener('controllerchange',()=>{if(document.querySelector('.updbar'))return;const b=document.createElement('div');b.className='updbar';b.innerHTML=`<span>${t('updAvail')}</span><button class="btn sm updnow" type="button">${t('updNow')}</button>`;b.querySelector('.updnow').addEventListener('click',()=>location.reload());document.body.appendChild(b)})}
(function(){const q=new URLSearchParams(location.search).get('go');if(q&&V[q]&&S.onboarded){const qi=new URLSearchParams(location.search).get('id');view={name:q,p:qi&&/^[a-z0-9_-]{1,30}$/.test(qi)&&(q!=='place'||PLACES[qi])?{id:qi}:{}};stack=[{name:'home',p:{}}]}else if(S.onboarded&&S.lastView&&V[S.lastView]&&['home','explore','trip','help','tools'].includes(S.lastView))view={name:S.lastView,p:{}}})();

// actions
document.addEventListener('click',e=>{const el=e.target.closest('[data-act]');if(!el)return;const a=el.dataset.act;
 if(['rm','mv','addAct','addPlan','resetItin','addToTrip','xSort','xClear','xDup','xMoveNext','xPlan','xTripOpen','xUseShared','addDay'].includes(a))LIVE.undo=JSON.stringify(tripDoc());   // retest: the whole trip (stops, day labels, notes)
 if(S.haptic){try{navigator.vibrate&&navigator.vibrate(8)}catch(_){}}},true);
document.addEventListener('click',e=>{const el=e.target.closest('[data-act]');if(!el)return;const a=el.dataset.act,d=el.dataset;if(a[0]!=='x')return;
 switch(a){
 case 'xExp':view.p[d.k]=!view.p[d.k];render();break;
 case 'xUndo':if(LIVE.undo){const u=JSON.parse(LIVE.undo);loadDoc(Array.isArray(u)?{itin:u,dayNames:S.dayNames,journal:S.journal}:u);LIVE.undo=null;saved('undone');render()}break;
 case 'xMoveNext':{const di=+d.d,ii=+d.i,it=(S.itin[di]||[])[ii];if(!it)break;if(di+1>=S.itin.length)S.itin.push([]);S.itin[di].splice(ii,1);S.itin[di+1].push(it);save();toast(t('moved',{n:di+2}));render();break}
 case 'xMapDay':view.p.day=+d.d;render();break;
 case 'xShareLink':{const blk=shareBlock();if(blk){toast(t(blk,{n:MAXDAYS}));break}const u=planLink();
 const copy=()=>navigator.clipboard&&navigator.clipboard.writeText?navigator.clipboard.writeText(u).then(()=>toast(t('linkCopied')),()=>toast(t('qr9CopyFail'))):toast(t('qr9CopyFail'));
 if(d.mode!=='copy'&&navigator.share)navigator.share({title:'Yalla',text:t('shareHead'),url:u}).catch(e=>{if(!e||e.name!=='AbortError')copy()});else copy();break}
 case 'xUseShared':if(LIVE.shared)go('importplan',{});break;
 case 'xDropShared':LIVE.shared=null;if(view.name==='importplan'){stack=[];view={name:'home',p:{}}}render();break;
 case 'xTripSave':{if(S.trips.length>=TRIPS_MAX){toast(t('tr9Full'));break}const n=((document.getElementById('trip-name')||{}).value||'').trim().slice(0,40)||t('tripsT')+' '+(S.trips.length+1);S.trips.unshift({name:n,...tripDoc(),at:Date.now()});saved('tripSaved');render();break}
 case 'xTripOpen':{const x=S.trips[+d.i];if(!x)break;const prev=tripDoc(),k=keepActive(t('tr9Before',{d:dshort(new Date())}));if(k==='full'){toast(t('tr9FullOpen'));break}
  LIVE.undoDoc={doc:prev,auto:k==='kept'};loadDoc(x);LIVE.undo=null;const ok=save();stack=[];view={name:'trip',p:{}};render();if(!ok)toast(t('tr9MemOnly'));else if(k==='kept')toast(t('tr9KeptPrev'));break}
 case 'xTripDel':{const i=+d.i,x=S.trips[i];if(!x)break;S.trips.splice(i,1);S.tripsBin.unshift({...x,deletedAt:Date.now()});saved('tr9MovedBin');render();break}
 case 'xTripRestore':{const i=+d.i,x=S.tripsBin[i];if(!x)break;if(S.trips.length>=TRIPS_MAX){toast(t('tr9Full'));break}S.tripsBin.splice(i,1);delete x.deletedAt;S.trips.unshift(x);saved('tr9Restored');render();break}
 case 'xTripPurge':{const i=+d.i;if(view.p.purge!==i){view.p.purge=i;render();break}S.tripsBin.splice(i,1);view.p.purge=null;save();render();break}
 case 'xImpNew':{if(!LIVE.shared)break;if(S.trips.length>=TRIPS_MAX){toast(t('tr9Full'));break}S.trips.unshift({name:t('tr9Shared',{d:dshort(new Date())}),itin:LIVE.shared,dayNames:{},journal:{},at:Date.now()});LIVE.shared=null;saved('tr9ImpSaved');stack=[{name:'home',p:{}}];view={name:'trips',p:{}};render();break}
 case 'xImpReplace':{if(!LIVE.shared)break;if(!view.p.confirm&&docHas(tripDoc())){view.p.confirm=1;render();break}const prev=tripDoc(),k=keepActive(t('tr9BeforeImport',{d:dshort(new Date())}));if(k==='full'){toast(t('tr9FullOpen'));break}
  LIVE.undoDoc={doc:prev,auto:k==='kept'};loadDoc({itin:LIVE.shared});LIVE.shared=null;LIVE.undo=null;const ok=save();stack=[{name:'home',p:{}}];view={name:'trip',p:{}};render();toast(ok?t('tr9Replaced'):t('tr9MemOnly'));break}
 case 'xUndoDoc':{const u=LIVE.undoDoc;if(!u)break;if(u.auto){const j=S.trips.findIndex(x=>x.auto&&sameDoc(x,u.doc));if(j>=0)S.trips.splice(j,1)}loadDoc(u.doc);LIVE.undoDoc=null;saved('undone');render();break}
 case 'xSaveRetry':toast(save()?t('tr9SaveOk'):t('tr9SaveFail'));break;


 case 'xRate':S.prate[d.id]=S.prate[d.id]===+d.n?0:+d.n;save();render();break;
 case 'xCopyC':{const c=COORDS[d.id];if(c&&navigator.clipboard)navigator.clipboard.writeText(c.join(', ')).then(()=>toast(t('copied')));break}
 case 'xVisit':if(S.visited.includes(d.id)){S.visitedAt[d.id]=Date.now();cityAuto(d.id)}else delete S.visitedAt[d.id];save();break;
 case 'xSafe':{const p=emc();if(p)openOut('https://wa.me/'+p+'?text='+encodeURIComponent(t('imSafeMsg')));else{toast(t('srNeedContact'));go('settings')}break}
 case 'xLocNow':sendLoc(t('srMsgNow'));break;
 case 'xOffline':{offlineSave();break}
 case 'xLazyRetry':{if(__lazyReg[d.v])__lazyReg[d.v]();break}
 case 'xLazyReload':location.reload();break;
 case 'xShareSpend':{const sp=S.spend||[],cats=tl('catL');const txt=t('spendT')+': '+egp(sp.reduce((a,x)=>a+x.a,0))+'\n'+cats.map((c,i)=>{const v=sp.filter(x=>(x.c??5)===i).reduce((a,x)=>a+x.a,0);return v?c+': '+egp(v):''}).filter(Boolean).join('\n');if(navigator.share)navigator.share({title:'Yalla',text:txt}).catch(()=>{});else if(navigator.clipboard)navigator.clipboard.writeText(txt).then(()=>toast(t('copied')));break}
 case 'xCash':{S.cashCount=S.cashCount||{};S.cashCount[d.n]=Math.max(0,(+S.cashCount[d.n]||0)+(+d.d));save();render();break}
 case 'xPhFav':{const i=+d.i,j=S.phFav.indexOf(i);j<0?S.phFav.push(i):S.phFav.splice(j,1);save();render();break}
 case 'xSlow':ARSPEAK(d.txt,.55);break;
 case 'xQuizShow':view.p.show=1;render();break;
 case 'xQuizNext':{let n;do{n=Math.floor(Math.random()*PHRASES.length)}while(n===view.p.i&&PHRASES.length>1);view.p={i:n};render();break}
 case 'xTranslate':{const v=((document.getElementById('big-in')||{}).value||'').trim();openOut('https://translate.google.com/?sl=auto&tl=ar&op=translate&text='+encodeURIComponent(v));break}
 case 'xQibla':startCompass();break;
 case 'xTimer':TM.end=Date.now()+(+d.m)*60000;clearInterval(TM.iv);TM.iv=setInterval(tmTick,500);tmTick();break;
 case 'xTimerStop':TM.end=0;clearInterval(TM.iv);{const el2=document.getElementById('tm-show');if(el2)el2.textContent='00:00'}break;
 case 'xPackAdd':{const v=((document.getElementById('pk-add')||{}).value||'').trim().slice(0,60);if(v){S.packCustom.push(v);save();render()}break}
 case 'xTodoAdd':{const v=((document.getElementById('td-add')||{}).value||'').trim().slice(0,80);if(v){S.todoCustom.push(v);save();render()}break}
 case 'xTipsSeen':S.tipsSeen=1;save();render();break;
 case 'xRead':{try{speechSynthesis.cancel();const m=document.querySelector('main');const u=new SpeechSynthesisUtterance((m?m.innerText:'').slice(0,4000));u.lang=LOCALE[S.lang]||'en-GB';speechSynthesis.speak(u)}catch(_){}break}
 case 'xShareGuide':{const id=view.p.id,txt=t(GG[id])+'\n\n'+tl(id+'L').map((x,i)=>'• '+(GAR[id]?GAR[id][i]+' – ':'')+x).join('\n');if(navigator.share)navigator.share({title:t(GG[id]),text:txt}).catch(()=>{});else if(navigator.clipboard)navigator.clipboard.writeText(txt).then(()=>toast(t('copied')));break}
 case 'xClr':{const k=d.k;if(view.p.clr!==k){view.p.clr=k;render();break}S[k]=k==='spend'?[]:{};view.p.clr=null;save();toast(t('cleared'));render();break}
 case 'xPinSet':{const v=(document.getElementById('pin-new')||{}).value||'';if(!/^\d{4}$/.test(v)){toast(t('pinNew'));break}sha(v).then(h=>{S.pinHash=h;save();toast(t('pinOn'));render()});break}
 case 'xPinOff':delete S.pinHash;save();render();break;
 case 'xPinReset':{if(!LIVE.pinRs){LIVE.pinRs=1;el.textContent=t('clrSure');break}try{if(window.YC&&YC.clearLocal)YC.clearLocal();localStorage.removeItem(KEY);localStorage.removeItem('yalla-outbox')}catch(_){}location.reload();break}
 }});
document.addEventListener('input',e=>{const el=e.target;if(!el)return;
 if(el.id==='day-name'){S.dayNames[el.dataset.d]=el.value.slice(0,40);clearTimeout(TM.dn);TM.dn=setTimeout(save,500)}
 if(el.id==='ph-q'){view.p.q=el.value;const pos=el.selectionStart;render();const n=document.getElementById('ph-q');if(n){n.focus();try{n.setSelectionRange(pos,pos)}catch(_){}}}
 if(el.id==='pin-in'&&el.value.length===4){sha(el.value).then(h=>{if(h===S.pinHash){const o=document.querySelector('.lockov');if(o)o.remove()}else{el.value='';const m=document.getElementById('pin-msg');if(m)m.textContent=t('pinWrong')}})}});
document.addEventListener('change',e=>{const el=e.target;if(!el)return;
 if(el.id==='cmp-a'||el.id==='cmp-b'){view.p[el.id==='cmp-a'?'a':'b']=el.value;render()}
 if(el.id==='tc-zone'){S.tcZone=el.value;save();render()}
 if(el.id==='accent'){S.accent=+el.value;save();applyLook()}
 if(el.dataset&&el.dataset.xdisp6){S[el.dataset.xdisp6]=el.checked;save();if(el.dataset.xdisp6==='autoDark'&&!el.checked)render();applyLook()}
 if(el.dataset&&el.dataset.xpin){const v=el.dataset.xpin,i=S.pins.indexOf(v);el.checked?(i<0&&S.pins.push(v)):(i>=0&&S.pins.splice(i,1));save()}
 if(el.dataset&&el.dataset.xchk==='visit'){const k=el.dataset.i;if(el.checked){S.visitedAt[k]=Date.now();cityAuto(k)}else delete S.visitedAt[k];save()}});
document.addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target&&e.target.id==='pin-in')e.preventDefault()});

// ---------------- v7: real provider bookings ----------------
function stLabel(b){const st=!b.cloudId&&['confirmed','accepted','started','completed','reported'].includes(b.status)?'local':b.status==='confirmed'&&b.pid?'waiting':b.status==='sending'&&!bookingInFlight.has(b.id)?'pending':b.status;return t('status_'+st)+(b.pnote?` · <span class="xs">${esc(b.pnote)}</span>`:'')}
V.terms=__lazyView('terms',()=>import('../views/terms.js').then(m=>m.install_terms_1()));
SEARCH_TOOLS.push(['terms','termsT']);
// status changes from the provider arrive through the cloud layer
window.addEventListener('yalla-booking-status',e=>{const {b,prev}=e.detail||{};if(!b||b.status===prev)return;const m={accepted:'bkAccepted',declined:'bkDeclined',started:'bkStarted',completed:'bkDone'}[b.status];if(m){toast(t(m));try{navigator.vibrate&&navigator.vibrate([120,60,120])}catch(_){}try{if(document.hidden&&window.Notification&&Notification.permission==='granted')new Notification('Yalla',{body:t(m),icon:'icons/icon-192.png'})}catch(_){}}if(['bookings','confirmed','home'].includes(view.name))render()});
// ask once for notification permission after the first booking with a provider
const _addBk7=addBooking;addBooking=function(b){const r=_addBk7(b);try{if(b.pid&&window.Notification&&Notification.permission==='default')Notification.requestPermission().catch(()=>{})}catch(_){}return r};
// app errors are sent to the team log (no personal data, at most 5 per visit)
LIVE.errN=0;window.addEventListener('error',e=>{if(LIVE.errN++>=5||!window.YC||!YC.logError)return;YC.logError(String(e.message||'error').slice(0,500),String((e.filename||'').split('/').pop()+':'+(e.lineno||'')).slice(0,300),view&&view.name)});
window.addEventListener('unhandledrejection',e=>{if(LIVE.errN++>=5||!window.YC||!YC.logError)return;YC.logError(String((e.reason&&e.reason.message)||e.reason||'rejection').slice(0,500),'promise',view&&view.name)});

// ---------------- v8: real content beyond Cairo ----------------
Object.assign(PLACES,data_PLACES_1);
Object.assign(COORDS,{"komombo":[24.4521,32.9284],"karnak":[25.7188,32.6573],"luxortemple":[25.6995,32.6391],"kings":[25.7402,32.6014],"hatshepsut":[25.7383,32.6066],"philae":[24.0255,32.8844],"abusimbel":[22.3372,31.6258],"nubia":[24.0786,32.8888],"bibalex":[31.2089,29.9092],"qaitbay":[31.2138,29.8855],"alexmuseum":[31.201,29.9131],"saqqara":[29.8713,31.2165],"rasmohammed":[27.729,34.254],"bluehole":[28.5722,34.5372],"stcatherine":[28.5559,33.9759]});
HOSP.splice(0,HOSP.length,...data_HOSP_3);
Object.assign(PLANS,{"pl5":[[["karnak","06:30"],["luxortemple","17:00"]],[["kings","06:30"],["hatshepsut","10:30"]]],"pl6":[[["abusimbel","08:00"]],[["philae","07:30"],["nubia","11:00"]]],"pl7":[[["qaitbay","10:00"],["alexmuseum","12:30"],["bibalex","15:00"]]]});
const CITY_KEYS=["cairo", "luxor", "aswan", "alex", "sinai"];

// ---------------- v9: visual redesign ----------------
ICONS.search='<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>';
const CITY_C={cairo:[30.044,31.236],luxor:[25.687,32.639],aswan:[24.089,32.899],alex:[31.2,29.918],sinai:[27.915,34.33]};
const CITY_IMG={cairo:'pyramids',luxor:'karnak',aswan:'philae',alex:'qaitbay',sinai:'hurghada'};
const TOP_SIGHTS=['pyramids','gem','karnak','abusimbel','kings','philae','khan','qaitbay','hatshepsut','rasmohammed','citadel','saqqara'];
const cityOf=k=>(PLACES[k]&&PLACES[k].city)||'cairo';
const homeCity=()=>{const a=(S.itin[0]||[]).find(x=>PLACES[x.id]);return a?cityOf(a.id):'cairo'};
const fmtCairo=d=>new Intl.DateTimeFormat('en-GB',{timeZone:'Africa/Cairo',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(d);
function sunTimes(lat,lng,d=new Date()){const r=Math.PI/180,J=d.getTime()/86400000+2440587.5,n=Math.ceil(J-2451545+0.0008),Js=n-lng/360,M=(357.5291+0.98560028*Js)%360,C=1.9148*Math.sin(M*r)+0.02*Math.sin(2*M*r)+0.0003*Math.sin(3*M*r),lam=(M+C+180+102.9372)%360,Jt=2451545+Js+0.0053*Math.sin(M*r)-0.0069*Math.sin(2*lam*r),dec=Math.asin(Math.sin(lam*r)*Math.sin(23.4397*r)),cw=(Math.sin(-0.833*r)-Math.sin(lat*r)*Math.sin(dec))/(Math.cos(lat*r)*Math.cos(dec));if(Math.abs(cw)>1)return null;const w=Math.acos(cw)/r,toD=x=>new Date((x-2440587.5)*86400000);return {r:toD(Jt-w/360),s:toD(Jt+w/360)}}
function goldCard(c){const [la,lo]=CITY_C[c]||CITY_C.cairo,st=sunTimes(la,lo);if(!st)return '';const now=Date.now(),p=Math.max(0,Math.min(1,(now-st.r)/(st.s-st.r))),up=now>st.r&&now<st.s,x=(100-82*Math.cos(Math.PI*p)).toFixed(1),y=(74-58*Math.sin(Math.PI*p)).toFixed(1);
 return `<div class="sunc"><div class="sunh"><div><div class="xs up">${t('city_'+c)}</div><div class="sunt">${t('sunT')}</div></div><svg viewBox="0 0 200 84" width="150" height="63" aria-hidden="true"><path d="M18 74 A82 58 0 0 1 182 74" fill="none" stroke="rgba(255,255,255,.45)" stroke-width="2" stroke-dasharray="4 5"/><line x1="8" y1="74" x2="192" y2="74" stroke="rgba(255,255,255,.5)"/>${up?`<circle cx="${x}" cy="${y}" r="9" fill="#FFE08A"/><circle cx="${x}" cy="${y}" r="15" fill="#FFE08A" opacity=".25"/>`:''}</svg></div>
 <div class="sunr"><div><span class="xs">${ic('sun','currentColor',14)} ${t('sunUp')}</span><b class="ltr">${fmtCairo(st.r)}</b><span class="xs ltr">✨ ${fmtCairo(st.r)}–${fmtCairo(new Date(+st.r+3600e3))}</span></div><div><span class="xs">${ic('moon','currentColor',14)} ${t('sunDown')}</span><b class="ltr">${fmtCairo(st.s)}</b><span class="xs ltr">✨ ${fmtCairo(new Date(+st.s-3600e3))}–${fmtCairo(st.s)}</span></div></div><div class="xs" style="opacity:.9;line-height:1.5">${t('sunTip')}</div></div>`}
LIVE.cwx={};
function cityWx(c){if(LIVE.cwx[c])return LIVE.cwx[c];LIVE.cwx[c]={};const [la,lo]=CITY_C[c];fetch(`https://api.open-meteo.com/v1/forecast?latitude=${la}&longitude=${lo}&current=temperature_2m&daily=temperature_2m_max,temperature_2m_min&forecast_days=1&timezone=Africa%2FCairo`).then(r=>r.json()).then(j=>{LIVE.cwx[c]={t:Math.round(j.current.temperature_2m),mx:Math.round(j.daily.temperature_2m_max[0]),mn:Math.round(j.daily.temperature_2m_min[0])};if(view.name==='city'&&view.p.id===c)render()}).catch(()=>{});return LIVE.cwx[c]}
function pCard(k,o={}){const p=PLACES[k];if(!p)return '';const ph=PHOTOS[k],ob=isOpen(k),dk=o.d&&LIVE.pos?distKm(k):null;
 return `<button class="pcard${o.w?' w':''}${o.s?' sm':''}" data-act="place" data-id="${k}"><div class="pimg" style="background:linear-gradient(135deg,${p.color||'#055C66'},#13202B)">${ph?`<img src="photos/${k}.webp" loading="lazy" alt="">`:`<span class="pic">${ic(p.cat==='food'?'food':p.cat==='useful'?'heart':'map','#fff',38)}</span>`}<span class="pgrad"></span>${S.favs.includes(k)?`<span class="pfav">${ic('heart','#fff',14)}</span>`:''}${ob!=null?`<span class="popen${ob?' on':''}">${t(ob?'openNow':'closedNow')}</span>`:''}<div class="pover"><div class="pn">${esc(L(p))}</div><div class="pa">${esc(L(p.area))}</div></div></div>${o.s?'':`<div class="pmeta"><span class="pm">${p.hours?`<span class="ltr">${p.hours}</span>`:t('hoursCheck')}${dk!=null?` · <b class="ltr">${dk<10?dk.toFixed(1):Math.round(dk)} km</b>`:''}</span>${p.entry?`<span class="ptag g ltr">${egp(p.entry)}</span>`:''}${p.access?`<span class="ptag" title="${t('accessible')}">♿</span>`:''}</div>`}</button>`}
function heroV9(){const P=S.profile,h=cairoNow().h,g=t(h>=5&&h<12?'gMorning':h>=12&&h<18?'gAfternoon':'gEvening'),c=homeCity(),k=(CITY_IMG[c]&&PLACES[CITY_IMG[c]])?CITY_IMG[c]:'pyramids',pl=PLACES[k],cr=PHOTOS[k]||{};
 const day=(()=>{if(!P.arrive)return null;const n=Math.floor((new Date(new Date().toDateString())-new Date(P.arrive+'T00:00'))/86400000);return n>=0&&n<(P.days||3)?n:null})();
 const it=(S.itin[day||0]||[]).slice().sort((a,b)=>a.time.localeCompare(b.time)).filter(x=>PLACES[x.id]),nx=it[0];
 const ctx=[day!=null?t('dayOf',{a:day+1,b:P.days||3}):t('spDaysN',{n:P.days||3}),P.purpose?t('purpose_'+P.purpose):''].filter(Boolean).join(', ');
 const credit=t('h14Photo',{p:L(pl),b:cr.by||'',l:cr.lic||''});
 return `<section class="h14" aria-labelledby="h8h">
 <figure class="h14ph"><img class="h14img" src="photos/${k}-hero-s.webp" srcset="photos/${k}-hero-s.webp 820w, photos/${k}-hero.webp 1440w" sizes="(min-width:1000px) 58vw, 100vw" alt="${esc(L(pl))}" width="1440" height="960" fetchpriority="high" decoding="async"><span class="h14sun" aria-hidden="true"></span><span class="h14rays" aria-hidden="true"></span><span class="h14scrim" aria-hidden="true"></span>
 <svg class="h14arch" viewBox="0 0 200 260" preserveAspectRatio="none" aria-hidden="true"><path d="M6 258V100A94 94 0 0 1 194 100V258" pathLength="1"/></svg></figure>
 <canvas class="h14dust" aria-hidden="true"></canvas>
 <div class="h14body"><div class="h8top"><span class="h8g">${g}${P.name?', '+esc(P.name):''}</span><span class="h8chips">${tripCountdown()}${LIVE.temp!=null?`<span class="hxchip ltr">${ic('thermo','currentColor',14)} ${LIVE.temp}°C</span>`:''}</span></div>
 <h1 class="h14h" id="h8h"><span>${t('h8T')}</span></h1><p class="h14sub">${t('h8Sub')}</p>
 <p class="h8ctx">${ic('cal','currentColor',16)}<span>${esc(ctx)}<br><b>${nx?esc(t('h8Next',{p:L(PLACES[nx.id]),t:nx.time})):t('h8Empty')}</b></span></p>
 <form class="hxq h8q h14q" data-hq role="search">${ic('search','#56636A',20)}<input id="hq" type="search" placeholder="${t('heroSearch')}" aria-label="${t('heroSearch')}" autocomplete="off">${VOICE?`<button type="button" class="hxmic" data-act="xVoice" aria-label="${t('vSearch')}">${ic('mic','#073F3D',20)}</button>`:''}<button type="submit" aria-label="${t('heroSearch')}">${ic('explore','#10242B',20)}</button></form>
 <div class="h8act"><button class="btn gold" data-act="go" data-v="planner">${ic('spark','currentColor',18)} ${t('h8Plan')}</button><button class="btn h8ghost" data-act="x8Map">${ic('map','currentColor',18)} ${t('h8Map')}</button></div>
 <p class="h8cr">${esc(credit)}</p></div></section>`}
// Phase 15: motion. A short staggered entrance when the screen changes (not on every re-render), and a soft
// ripple where a button or card is pressed. Both are CSS-driven and off for visitors who ask for reduced motion.
let __lastView='';function screenEnter(){if(view.name===__lastView)return;__lastView=view.name;const a=document.getElementById('app');if(!a)return;a.classList.remove('enter');void a.offsetWidth;a.classList.add('enter');clearTimeout(screenEnter.t);screenEnter.t=setTimeout(()=>a.classList.remove('enter'),900)}
if(typeof document!=='undefined'&&!document.__rip){document.__rip=1;document.addEventListener('pointerdown',e=>{const el=e.target&&e.target.closest&&e.target.closest('.btn,.qa,.pcard,.ask8bar,.dsc12c,.chip,.nav button');if(!el||matchMedia('(prefers-reduced-motion: reduce)').matches)return;const r=el.getBoundingClientRect(),sp=document.createElement('span');sp.className='rip';sp.setAttribute('aria-hidden','true');sp.style.cssText=`--x:${(e.clientX-r.left).toFixed(0)}px;--y:${(e.clientY-r.top).toFixed(0)}px;--d:${(Math.hypot(r.width,r.height)*2).toFixed(0)}px`;if(getComputedStyle(el).position==='static')el.style.position='relative';el.appendChild(sp);setTimeout(()=>sp.remove(),650)},{passive:true})}
// Phase 14: hero light effects (gold dust, parallax), loaded only when the Home hero is on screen
function heroFx(){if(document.querySelector('.h14'))import('../views/herofx.js').then(m=>m.start()).catch(()=>{})}
function ask8Bar(){return `<button class="ask8bar" data-act="go" data-v="ask">${ic('chat','currentColor',20)}<span><b>${t('ask8T')}</b><span>${t('ask8Bar')}</span></span>${ic('search','currentColor',18)}</button>`}
function trustV9(){return ask8Bar()+`<div class="trust">${[['star','t8a'],['offline','t8b']].map(([i,k])=>`<div class="tr">${ic(i,'currentColor',18)}<span>${t(k)}</span></div>`).join('')}<button class="tr" data-act="go" data-v="guides">${ic('guide','currentColor',18)}<span>${t('t8c')}</span></button></div>`}
// Phase 8C: "More of Egypt" — Unsplash photos (credits in photos/credits.json). Inspiration only: no prices, no availability, no booking.
const M8=[['siwa','west',null],['whitedesert','west',null],['hurghada','sea',null],['redsea','sea',null],['aswanfelucca','aswan','aswan'],['nileview','aswan','aswan']];
function moreEgypt8(){return `<div class="sech"><div class="sec-title">${t('m8T')}</div></div><p class="d8note">${t('m8N')}</p><div class="d8rail">${M8.map(([k,r,c])=>{const cr=PHOTOS[k]||{},inner=`<picture><source type="image/avif" srcset="photos/${k}.avif"><img src="photos/${k}.webp" loading="lazy" decoding="async" alt="${esc(t('m8_'+k))}" width="900" height="600"></picture><span class="pgrad"></span><span class="d8t"><span class="d8k">${t('m8k_'+r)}</span><span class="dn">${t('m8_'+k)}</span></span><span class="d8c">${t('m8Photo')}: ${esc(cr.by||'')} · Unsplash</span>`;return c?`<button class="d8" data-act="xCity" data-id="${c}">${inner}</button>`:`<figure class="d8">${inner}</figure>`}).join('')}</div>`}
function homeV9(){const cnt=c=>Object.keys(PLACES).filter(k=>cityOf(k)===c).length;
 let h=`<div class="sech"><div class="sec-title">${t('destT')}</div></div><div class="rail">${CITY_KEYS.map(c=>`<button class="dcard" data-act="xCity" data-id="${c}"><img src="photos/${CITY_IMG[c]}.webp" loading="lazy" alt=""><span class="pgrad"></span><span class="dn">${t('city_'+c)}</span><span class="dc">${t('nPlaces',{n:cnt(c)})}</span></button>`).join('')}</div>`;
 h+=moreEgypt8();
 h+=`<div class="hgrid"><div class="hmain">${egyptMap()}</div><div class="hside">${goldCard(homeCity())}${wk7()}${fxV10()}</div></div>`;h+=`<div class="sech"><div class="sec-title">${t('topSights')}</div><button class="pill" data-act="nav" data-v="explore">${t('seeAll')} →</button></div><div class="rail">${TOP_SIGHTS.filter(k=>PLACES[k]).map(k=>pCard(k,{w:1})).join('')}</div>`;
 
 const R=(S.recent||[]).filter(k=>PLACES[k]).slice(0,8);if(R.length>1)h+=`<div class="sech"><div class="sec-title">${t('recentT')}</div></div><div class="rail">${R.map(k=>pCard(k,{w:1,s:1})).join('')}</div>`;
 return h+'<div style="height:6px"></div>'}
function plansV9(){return topbar(t('plT'))+`<main class="stack"><div class="small muted" style="line-height:1.5">${t('plD')}</div><div class="plgrid">${Object.keys(PLANS).map(k=>{const D=PLANS[k],ids=[...new Set(D.flat().map(x=>x[0]))].filter(i=>PLACES[i]),ph=ids.filter(i=>PHOTOS[i]).slice(0,3),c=ids.length?cityOf(ids[0]):'cairo',n=D.flat().length;
 return `<div class="plc"><div class="plimg n${ph.length}">${ph.map(i=>`<img src="photos/${i}.webp" loading="lazy" alt="">`).join('')}<span class="pgrad"></span><div class="pover"><span class="hxchip sm">${t('city_'+c)}</span><div class="pn">${t(k)}</div><div class="pa">${t('nStops',{n})}</div></div></div><div class="plbody">${D.map((d,i)=>`<div class="pld"><div class="xs b up">${t('day',{n:i+1})}</div><ol class="tl">${d.map(([id,tm])=>`<li><span class="ltr tm">${tm}</span><span>${esc(L(PLACES[id]))}</span></li>`).join('')}</ol></div>`).join('')}<button class="btn sm ${view.p.sure===k?'':'sec'}" data-act="xPlan" data-k="${k}">${view.p.sure===k?t('plSure'):t('plLoad')}</button></div></div>`}).join('')}</div></main>`}
V.city=__lazyView('city',()=>import('../views/city.js').then(m=>m.install_city_1()));
V.ask=__lazyView('ask',()=>import('../views/ask.js').then(m=>m.install_ask_1()));
V.team=__lazyView('team',()=>import('../views/team.js').then(m=>m.install_team_1()));
V.medplan=__lazyView('medplan',()=>import('../views/medplan.js').then(m=>m.install_medplan_1()));
V.story=__lazyView('story',()=>import('../views/story.js').then(m=>m.install_story_1()));
// Phase 13: private city stamps (screen "citypass"); stamping a place also stamps its city, on this phone only
const CITYPASS=data_CITYPASS;V.citypass=__lazyView('citypass',()=>import('../views/citypass.js').then(m=>m.install_citypass_1()));SEARCH_TOOLS.push(['citypass','cpT']);
function cityAuto(k){const c=CITYPASS.place[k];if(!c||!S.visited.includes(k))return;if(!S.cityStamps||typeof S.cityStamps!=='object')S.cityStamps={};if(S.cityStamps[c])return;S.cityStamps[c]={d:Date.now(),how:'place'};save();const C=CITYPASS.cities.find(x=>x.k===c);setTimeout(()=>toast(t('cpAlso',{c:C.n[S.lang]||C.n.en})),400)}
document.addEventListener('click',e=>{const el=e.target.closest('[data-act]');if(!el)return;const a=el.dataset.act,d=el.dataset;
 if(a==='x9Ics'){tripIcs();return}
 else if(a==='x9Rem'){S.rem9=!S.rem9;save();if(S.rem9&&window.Notification&&Notification.permission==='default')Notification.requestPermission().catch(()=>{}).then(()=>render());render();rem9Tick();return}
 else if(a==='xCity')go('city',{id:d.id});else if(a==='x8Map')go('explore',{mode:'map'});else if(a==='xCityExp')go('explore',{city:d.id});else if(a==='xCityMap')go('explore',{city:d.id,mode:'map'})});
document.addEventListener('submit',e=>{if(e.target.matches&&e.target.matches('form[data-hq]')){e.preventDefault();const q=((document.getElementById('hq')||{}).value||'').trim().slice(0,60);go('explore',q?{q}:{})}});

// ---------------- v10: stories, week weather, rates, trip summary, reveal ----------------
function storiesV10(){return `<div class="stories" aria-label="${t('storiesT')}">${CITY_KEYS.map(c=>`<button class="sbub" data-act="xStory" data-id="${c}"><span class="sring"><span style="background-image:url(photos/${CITY_IMG[c]}-t.webp)"></span></span><span class="sl">${t('city_'+c)}</span></button>`).join('')}</div>`}
function storyOpen(c){const ks=Object.keys(PLACES).filter(k=>cityOf(k)===c&&PHOTOS[k]);if(!ks.length)return;storyClose();LIVE.stFocus=document.activeElement;const o=document.createElement('div');o.className='story';o.id='story';o.setAttribute('role','dialog');o.setAttribute('aria-modal','true');document.body.appendChild(o);LIVE.st={c,ks,i:0};storyShow();o.querySelector('button')?.focus()}
function storyShow(){const st=LIVE.st,o=document.getElementById('story');if(!st||!o)return;const k=st.ks[st.i],p=PLACES[k];
 o.innerHTML=`<div class="stimg" style="background-image:url(photos/${k}.webp)"></div><span class="hxg"></span><div class="stbars">${st.ks.map((_,j)=>`<span class="${j<st.i?'done':j===st.i?'on':''}"><i></i></span>`).join('')}</div><div class="sthead"><span class="stav" style="background-image:url(photos/${CITY_IMG[st.c]}-t.webp)"></span><b>${t('city_'+st.c)}</b><span style="flex:1"></span><button class="stx" data-act="xStClose" aria-label="${t('back')}">${ic('x','#fff',24)}</button></div><button class="stnav l" data-act="xStPrev" aria-label="‹"></button><button class="stnav r" data-act="xStNext" aria-label="›"></button><div class="stbody"><div class="pn" style="font-size:30px">${esc(L(p))}</div><div class="pa">${esc(L(p.area))}${p.hours?` · <span class="ltr">${p.hours}</span>`:''}${p.entry?` · <span class="ltr">${egp(p.entry)}</span>`:''}</div>${p.desc?`<div class="small" style="opacity:.94;line-height:1.5;margin-top:8px">${esc(L(p.desc))}</div>`:''}<button class="btn gold" style="margin-top:14px" data-act="xStOpen" data-id="${k}">${t('stOpen')} →</button></div>`;
 o.querySelector('.stx')?.focus();clearTimeout(LIVE.stT);LIVE.stT=setTimeout(()=>storyStep(1),6000)}
function storyStep(n){const st=LIVE.st;if(!st)return;st.i=Math.max(0,st.i+n);if(st.i>=st.ks.length){storyClose();return}storyShow()}
function storyClose(){clearTimeout(LIVE.stT);LIVE.st=null;const o=document.getElementById('story');if(o)o.remove();if(LIVE.stFocus){LIVE.stFocus.focus();LIVE.stFocus=null}}
function wk7(){const c=homeCity(),ck='yalla-wk7-'+c;LIVE.wk7=LIVE.wk7||{};let d=LIVE.wk7[c];
 if(!d){try{const x=JSON.parse(localStorage.getItem(ck)||'null');if(x&&Date.now()-x.at<3*3600e3&&x.d[0][0]>=new Date().toISOString().slice(0,10))d=LIVE.wk7[c]=x.d}catch(_){}}
 if(!d){if(LIVE.wk7l!==c){LIVE.wk7l=c;const [la,lo]=CITY_C[c];fetch(`https://api.open-meteo.com/v1/forecast?latitude=${la}&longitude=${lo}&daily=temperature_2m_max,temperature_2m_min,weather_code&forecast_days=7&timezone=Africa%2FCairo`).then(r=>r.json()).then(j=>{const d=j.daily.time.map((x,i)=>[x,Math.round(j.daily.temperature_2m_max[i]),Math.round(j.daily.temperature_2m_min[i]),j.daily.weather_code[i]]);LIVE.wk7[c]=d;try{localStorage.setItem(ck,JSON.stringify({at:Date.now(),d}))}catch(_){}if(view.name==='home')render()}).catch(()=>{})}return ''}
 const hi=Math.max(...d.map(x=>x[1])),lo=Math.min(...d.map(x=>x[2]));
 return `<div class="wk"><div class="wkh"><div><div class="xs up">${t('city_'+c)}</div><div class="sunt">${t('wk7T')}</div></div><span class="wkbig ltr">${wxIcon(d[0][3])} ${d[0][1]}°</span></div><div class="wkrow">${d.map(([dt,mx,mn,cd],i)=>`<div class="wkd${i===0?' on':''}"><span class="xs">${i===0?t('today'):new Date(dt+'T12:00').toLocaleDateString(LOCALE[S.lang]||'en-GB',{weekday:'short'})}</span><span class="wki">${wxIcon(cd)}</span><b class="ltr">${mx}°</b><span class="wkbar"><i style="height:${Math.round(20+60*(mx-lo)/Math.max(1,hi-lo))}%"></i></span><span class="xs ltr" style="opacity:.75">${mn}°</span></div>`).join('')}</div></div>`}
function fxV10(){return `<button class="fx" data-act="go" data-v="rates"><div class="fxh"><span class="sunt">${t('fxT')}</span><span class="fxa">→</span></div><div class="fxr">${[['USD','🇺🇸'],['EUR','🇪🇺'],['SAR','🇸🇦'],['GBP','🇬🇧']].map(([c,f])=>RATES[c]?`<div><span class="xs">${f} 1 ${c}</span><b class="ltr">${(1/RATES[c]).toFixed(2)}</b><span class="xs">EGP</span></div>`:'').join('')}</div>${(()=>{const ri=ratesInfo();return `<div class="fx8s">${ri.kind==='off'?t('src8FxOff'):t(ri.kind==='stale'?'src8FxStale':'src8Fx',{t:fmtWhen8(ri.pub)})}</div>`})()}</button>`}
function tripHeroV10(d){const all=S.itin.flat().filter(a=>PLACES[a.id]),sights=[...new Set(all.map(a=>a.id))].filter(k=>PLACES[k].cat==='sight'),vis=sights.filter(k=>S.visited.includes(k)).length,first=(S.itin[d]||[]).find(a=>PHOTOS[a.id])||all.find(a=>PHOTOS[a.id]),pct=sights.length?vis/sights.length:0,C=2*Math.PI*30,fees=all.reduce((a,x)=>a+(PLACES[x.id].entry||0),0);
 return `<section class="trh" style="background-image:url(photos/${first?first.id:'pyramids'}.webp)"><span class="hxg"></span><div class="trb"><div style="flex:1;min-width:0"><div class="hxk">${t('dayOf',{a:d+1,b:S.itin.length})}</div><div class="trt">${t('tripT')}</div><div class="hxstats"><span>${t('nStops',{n:all.length})}</span>${fees?`<span class="ltr">${egp(fees)}</span>`:''}</div></div><div class="ring"><svg viewBox="0 0 72 72" width="76" height="76"><circle cx="36" cy="36" r="30" fill="none" stroke="rgba(255,255,255,.25)" stroke-width="7"/><circle cx="36" cy="36" r="30" fill="none" stroke="#E9B65C" stroke-width="7" stroke-linecap="round" stroke-dasharray="${(C*pct).toFixed(1)} ${C.toFixed(1)}" transform="rotate(-90 36 36)"/></svg><div><b class="ltr">${vis}/${sights.length}</b><span>${t('visited')}</span></div></div></div></section>`}
document.addEventListener('click',e=>{const el=e.target.closest('[data-act]');if(!el)return;const a=el.dataset.act,d=el.dataset;
 if(a==='xStory')storyOpen(d.id);else if(a==='xStClose')storyClose();else if(a==='xStNext')storyStep(1);else if(a==='xStPrev')storyStep(-1);else if(a==='xStOpen'){storyClose();go('place',{id:d.id})}});
document.addEventListener('keydown',e=>{if(!LIVE.st)return;if(e.key==='Escape')storyClose();else if(e.key==='Tab'){const o=document.getElementById('story'),f=[...o.querySelectorAll('button:not([disabled])')];if(e.shiftKey&&document.activeElement===f[0]){e.preventDefault();f.at(-1).focus()}else if(!e.shiftKey&&document.activeElement===f.at(-1)){e.preventDefault();f[0].focus()}}else if(e.key==='ArrowRight')storyStep(document.documentElement.dir==='rtl'?-1:1);else if(e.key==='ArrowLeft')storyStep(document.documentElement.dir==='rtl'?1:-1)});
{const _r10=render;render=function(){const fresh=LIVE.rvLast!==view.name+JSON.stringify(view.p.id||'');LIVE.rvLast=view.name+JSON.stringify(view.p.id||'');_r10();
 if(!fresh||!('IntersectionObserver' in window)||matchMedia('(prefers-reduced-motion: reduce)').matches||document.documentElement.classList.contains('y-rm'))return;
 try{const io=new IntersectionObserver(es=>es.forEach(x=>{if(x.isIntersecting){x.target.classList.add('in');io.unobserve(x.target)}}),{rootMargin:'0px 0px -20px 0px'});document.querySelectorAll('main .pcard,main .dcard,main .plc,main .sunc,main .wk,main .fx,main .card,main .list-item,main .emt').forEach(el=>{el.classList.add('rv');io.observe(el)})}catch(_){}}}

// ---------------- v11: planner, map, voice, sky, tilt, stamps ----------------
ICONS.user='<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 4-7 8-7s8 3 8 7"/>';
ICONS.bell='<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>';
ICONS.mic='<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>';
ICONS.spark='<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/>';
const VOICE=!!(window.SpeechRecognition||window.webkitSpeechRecognition);
const skyCls=()=>{const h=cairoNow().h;return h>=19||h<5?'night':h<7?'dawn':h>=16?'dusk':'day'};
SEARCH_TOOLS.push(['planner','spT'],['passport','ppT']);
// --- Egypt map ---
const MP=(la,lo)=>[((lo-24.6)*30).toFixed(1),((31.9-la)*30).toFixed(1)];
const EG_OUT=[[31.6,25],[30.9,29],[31.2,29.9],[31.55,31],[31.3,32.3],[31.3,34.2],[29.5,34.9],[27.73,34.25],[28.2,33.6],[29.95,32.55],[29.6,32.4],[28.3,32.9],[27.2,33.8],[26.1,34.3],[25.1,34.9],[23.9,35.6],[22,36.9],[22,25]];
const NILE=[[22.34,31.61],[23.0,32.1],[24.09,32.9],[24.98,32.87],[25.69,32.64],[26.16,32.72],[26.6,31.9],[27.18,31.18],[28.1,30.74],[29.3,31.1],[30.04,31.23],[30.6,31.0],[31.42,30.42]];
function egyptMap(){const path=pts=>pts.map(([a,b],i)=>(i?'L':'M')+MP(a,b).join(' ')).join(' ');
 const nodes=CITY_KEYS.map(c=>{const [x,y]=MP(...CITY_C[c]);const rt=c==='alex'||c==='sinai';return `<g class="mnode" data-act="xCity" data-id="${c}" role="button" tabindex="0" aria-label="${esc(t('city_'+c))}"><circle cx="${x}" cy="${y}" r="20" class="mp1"/><circle cx="${x}" cy="${y}" r="20" class="mp1 d2"/><circle cx="${x}" cy="${y}" r="15" fill="url(#mi-${c})" stroke="#FDE68A" stroke-width="2.5"/><text x="${rt?+x-22:+x+22}" y="${+y+4}" text-anchor="${rt?'end':'start'}" class="mlab">${esc(t('city_'+c))}</text></g>`}).join('');
 const route=['alex','cairo','luxor','aswan'].map(c=>MP(...CITY_C[c]).join(' ')).join(' L ');
 return `<div class="sech"><div class="sec-title">${t('mapT')}</div></div><div class="emap"><svg viewBox="-10 -12 395 330" direction="ltr" style="direction:ltr" role="group" aria-label="${t('mapT')}"><defs>${CITY_KEYS.map(c=>`<pattern id="mi-${c}" patternUnits="objectBoundingBox" width="1" height="1"><image href="photos/${CITY_IMG[c]}-t.webp" width="30" height="30" preserveAspectRatio="xMidYMid slice"/></pattern>`).join('')}<linearGradient id="eland" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#F3D9A4"/><stop offset="1" stop-color="#C98A2E"/></linearGradient><filter id="eglow"><feGaussianBlur stdDeviation="6"/></filter></defs>
 <path d="${path(EG_OUT)}Z" fill="#E9B65C" opacity=".35" filter="url(#eglow)"/><path d="${path(EG_OUT)}Z" fill="url(#eland)" stroke="#FDE68A" stroke-width="1.5" opacity=".92"/>
 <path d="${path(NILE)}" fill="none" stroke="#38BDF8" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/><path d="${path(NILE)}" fill="none" stroke="#E0F2FE" stroke-width="1.5" stroke-dasharray="3 9" class="mflow"/>
 <path d="M${route}" fill="none" stroke="#fff" stroke-width="2" stroke-dasharray="6 6" class="mroute" opacity=".85"/><path d="M${MP(...CITY_C.cairo).join(' ')} Q ${MP(29.6,33.6).join(' ')} ${MP(...CITY_C.sinai).join(' ')}" fill="none" stroke="#fff" stroke-width="2" stroke-dasharray="6 6" class="mroute" opacity=".6"/>
 <circle cx="${MP(22.34,31.61)[0]}" cy="${MP(22.34,31.61)[1]}" r="5" fill="#FDE68A"/><text x="${+MP(22.34,31.61)[0]+10}" y="${+MP(22.34,31.61)[1]+4}" class="mlab sm">${esc(L(PLACES.abusimbel)||'Abu Simbel')}</text>
 <text x="40" y="6" class="msea">${t('seaMed')}</text><text x="330" y="190" class="msea" transform="rotate(62 330 190)">${t('seaRed')}</text>${nodes}</svg><div class="xs mhint">✨ ${t('mapD')}</div></div>`}
// --- smart planner ---
const CITY_ORDER=['alex','cairo','luxor','aswan','sinai'];
const kmLL=(a,b)=>{const r=Math.PI/180,x=(b[1]-a[1])*r*Math.cos((a[0]+b[0])/2*r),y=(b[0]-a[0])*r;return Math.sqrt(x*x+y*y)*6371};
function nnOrder(list,c){const ctr=CITY_C[c]||CITY_C.cairo,d0=k=>COORDS[k]?kmLL(ctr,COORDS[k]):999;const L1=list.slice().sort((a,b)=>d0(a)-d0(b));if(L1.length<3)return L1;const out=[L1.shift()];while(L1.length){const last=out[out.length-1];let bi=0,bd=1e9;L1.forEach((k,i)=>{const d=COORDS[last]&&COORDS[k]?kmBetween(last,k):500;if(d<bd){bd=d;bi=i}});out.push(L1.splice(bi,1)[0])}return out}
function planBuild(days,cities,pace){const per={relax:2,bal:3,full:4}[pace]||3,start={relax:570,bal:510,full:450}[pace]||510,step={relax:180,bal:150,full:120}[pace]||150,acc=S.profile.access;
 const pool=c=>Object.keys(PLACES).filter(k=>cityOf(k)===c&&PLACES[k].cat==='sight'&&(!acc||PLACES[k].access));
 let al=CITY_ORDER.filter(c=>cities.includes(c)).map(c=>({c,n:pool(c).length,d:1})).filter(a=>a.n);if(!al.length)return [];if(days<al.length)al=al.slice(0,days);
 for(let left=days-al.length;left>0;left--)al.slice().sort((x,y)=>y.n/y.d-x.n/x.d)[0].d++;
 const hm=m=>String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0');const out=[];
 al.forEach(a=>{const rest=nnOrder(pool(a.c),a.c),extra=Object.keys(PLACES).filter(k=>cityOf(k)===a.c&&PLACES[k].cat!=='sight');for(let i=0;i<a.d;i++){let take=rest.splice(0,per);if(!take.length)take=extra.splice(0,1);out.push(take.map((id,j)=>({id,time:hm(start+j*step)})))}});return out}
V.planner=__lazyView('planner',()=>import('../views/planner.js').then(m=>m.install_planner_1()));
function spCta(){return `<button class="spcta" data-act="go" data-v="planner"><span class="spi sm">${ic('spark','#fff',22)}</span><span style="flex:1;min-width:0"><span class="b" style="display:block;font-size:16px">${t('spT')}</span><span class="xs" style="opacity:.85">${t('spCardD')}</span></span><span class="fxa">→</span></button>`}
// --- stamp book ---
install_passport_2();
document.addEventListener('click',e=>{const el=e.target.closest('[data-act]');if(!el)return;const a=el.dataset.act,d=el.dataset,p=view.p;
 if(a==='xSpCity'){p.cities=p.cities.includes(d.id)?p.cities.filter(x=>x!==d.id):[...p.cities,d.id];render()}
 else if(a==='xSpPace'){p.pace=d.k;render()}
 else if(a==='xSpBuild'){if(!p.cities.length){toast(t('spNeedCity'));return}p.st='busy';p.sure=0;render();window.scrollTo(0,0);setTimeout(()=>{if(view.name!=='planner')return;p.res=planBuild(p.days,p.cities,p.pace);p.st='done';render();window.scrollTo(0,0)},1500)}
 else if(a==='xSpEdit'){p.st=null;render()}
 else if(a==='xSpLoad'){if(!p.sure&&S.itin.some(x=>x.length)){p.sure=1;render();return}S.itin=(p.res||[]).map(d=>d.map(x=>({id:x.id,time:x.time})));if(!S.itin.length)S.itin=[[]];save();toast(t('plDone'));stack=[];view={name:'trip',p:{}};render();window.scrollTo(0,0)}
 else if(a==='xStamp'){const i=S.visited.indexOf(d.id);if(i<0){S.visited.push(d.id);cityAuto(d.id);try{navigator.vibrate&&navigator.vibrate([20,40,30])}catch(_){}}else S.visited.splice(i,1);save();render()}
 else if(a==='xVoice'){const R=window.SpeechRecognition||window.webkitSpeechRecognition;if(!R)return;try{const r=new R();r.lang={en:'en-US',ar:'ar-EG',fr:'fr-FR',de:'de-DE',ru:'ru-RU',zh:'zh-CN'}[S.lang]||'en-US';r.interimResults=false;r.maxAlternatives=1;el.classList.add('on');toast(t('vListen'));r.onresult=ev=>{const q=(ev.results[0][0].transcript||'').trim().slice(0,60);if(q)go('explore',{q})};r.onend=()=>el.classList.remove('on');r.onerror=()=>el.classList.remove('on');r.start()}catch(_){}}});
document.addEventListener('keydown',e=>{const g=e.target.closest&&e.target.closest('.mnode');if(g&&(e.key==='Enter'||e.key===' ')){e.preventDefault();go('city',{id:g.dataset.id})}});
document.addEventListener('input',e=>{if(e.target.id==='sp-days'){view.p.days=+e.target.value;const l=document.getElementById('sp-dn');if(l)l.textContent=e.target.value}});
if(matchMedia('(hover:hover) and (pointer:fine)').matches)document.addEventListener('pointermove',e=>{const c=e.target.closest&&e.target.closest('.pcard,.dcard,.plc,.fx,.wk,.sunc,.spcta,.emt');document.querySelectorAll('.tilt').forEach(x=>{if(x!==c){x.classList.remove('tilt');x.style.transform=''}});if(!c||document.documentElement.classList.contains('y-rm')||matchMedia('(prefers-reduced-motion: reduce)').matches)return;const r=c.getBoundingClientRect(),px=(e.clientX-r.left)/r.width-.5,py=(e.clientY-r.top)/r.height-.5;c.classList.add('tilt');c.style.transform=`perspective(900px) rotateY(${(px*7).toFixed(2)}deg) rotateX(${(-py*7).toFixed(2)}deg) translateY(-3px)`},{passive:true});

// ---------------- v12 ----------------
// official prices with sources (checked December 2026)
Object.assign(PLACES.gem||{},{entry:1830,src:'https://www.egypttoday.com/Article/4/150275/Grand-Egyptian-Museum-Announces-New-Ticket-Prices-Starting-November-1'});
Object.assign(PLACES.pyramids||{},{entry:700,src:'https://www.mota.gov.eg/media/5a2ja2iu/ticket-english-5-11-2024-1.pdf'});
Object.assign(PLACES.citadel||{},{entry:550,hours:'08:00–17:00',src:'https://www.mota.gov.eg/media/5a2ja2iu/ticket-english-5-11-2024-1.pdf'});
function placeChips(k){const p=PLACES[k],o=isOpen(k);return `<div class="pchips">${o!=null?`<span class="pch ${o?'ok':'no'}">● ${t(o?'openNow':'closedNow')}</span>`:''}${p.hours?`<span class="pch">${ic('clock','currentColor',14)} <span class="ltr">${p.hours}</span></span>`:''}${p.entry?`<span class="pch g">${ic('ticket','currentColor',14)} <span class="ltr">${egp(p.entry)}</span></span>`:''}${p.access?`<span class="pch">${ic('access','currentColor',14)} ${t('accessible')}</span>`:''}<span class="pch">${ic('pin','currentColor',14)} ${t('city_'+cityOf(k))}</span>${(()=>{const w=cityWx(cityOf(k));return w&&w.t!=null?`<span class="pch ltr">${ic('thermo','currentColor',14)} ${w.t}°C · ${w.mn}–${w.mx}°</span>`:''})()}</div>`}
function nearRail(k){const c=cityOf(k),here=COORDS[k],L1=Object.keys(PLACES).filter(x=>x!==k&&cityOf(x)===c).sort((a,b)=>(here&&COORDS[a]?kmLL(here,COORDS[a]):999)-(here&&COORDS[b]?kmLL(here,COORDS[b]):999)).slice(0,8);return L1.length?`<div class="sech"><div class="sec-title">${t('nearT')}</div></div><div class="rail">${L1.map(x=>pCard(x,{w:1})).join('')}</div>`:''}
function tickerV12(){const op=Object.keys(PLACES).filter(k=>isOpen(k)).length,st=sunTimes(...CITY_C.cairo),ri=ratesInfo(),wi=wxInfo();
 const it=[['clock',`<b class="ltr">${cairoHM()}</b>`],LIVE.temp!=null?['thermo',`<b class="ltr">${LIVE.temp}°C</b>`]:null,st?['sunset',`${t('sunDown')} <b class="ltr">${fmtCairo(st.s)}</b>`]:null,['check',esc(t('tdOpen',{n:op}))],RATES.USD?['cash',`<b class="ltr">1 USD = ${(1/RATES.USD).toFixed(2)} EGP</b>`]:null].filter(Boolean);
 const wx=LIVE.temp==null?src8('off',esc(t('src8WxOff'))):src8(wi&&wi.stale?'stale':'live',esc(t('src8Wx',{t:wi?fmtWhen8(wi.at):cairoHM()})));
 const fx=ri.kind==='off'?src8('off',esc(t('src8FxOff'))):src8(ri.kind,esc(t(ri.kind==='stale'?'src8FxStale':'src8Fx',{t:fmtWhen8(ri.pub)})));
 return `<section class="td8" aria-labelledby="td8h"><h2 class="td8h" id="td8h">${t('tdT')}</h2><ul class="td8l">${it.map(([i,x])=>`<li>${ic(i,'currentColor',16)}<span>${x}</span></li>`).join('')}</ul><div class="td8s">${wx}${fx}${src8('guide',esc(t('src8Hours')))}</div></section>`}
function profHero(){const P=S.profile,nm=P.name||t('profTrav'),n=S.visited.length;return `<div class="profh"><span class="pav">${esc(nm[0]||'Y').toUpperCase()}</span><div style="flex:1;min-width:0"><div class="trt" style="margin:0">${esc(nm)}</div><div class="xs" style="opacity:.9">${P.nationality&&NAT[P.nationality]?esc(L(NAT[P.nationality]))+' · ':''}${t('spDaysN',{n:P.days||3})}</div></div><button class="pstamp" data-act="go" data-v="passport"><b class="ltr">${n}</b><span>${t('profStamps',{n:''}).replace(/\s+/g,' ').trim()}</span></button></div>`}
// postcard
async function makeCard(k){const p=PLACES[k];if(!p||!PHOTOS[k])return;const W=1080,H=1350,cv=document.createElement('canvas');cv.width=W;cv.height=H;const x=cv.getContext('2d');
 const img=await new Promise((ok,no)=>{const i=new Image();i.onload=()=>ok(i);i.onerror=no;i.src='photos/'+k+'.webp'});try{await document.fonts.load('700 80px "Space Grotesk"');await document.fonts.load('700 40px "IBM Plex Sans Arabic"')}catch(_){}
 x.fillStyle='#FBF6EC';x.fillRect(0,0,W,H);const pad=48,ph=H-330,sc=Math.max((W-2*pad)/img.width,ph/img.height),iw=img.width*sc,ih=img.height*sc;x.save();x.beginPath();x.roundRect?x.roundRect(pad,pad,W-2*pad,ph,36):x.rect(pad,pad,W-2*pad,ph);x.clip();x.drawImage(img,pad+(W-2*pad-iw)/2,pad+(ph-ih)/2,iw,ih);
 const g=x.createLinearGradient(0,pad+ph*.45,0,pad+ph);g.addColorStop(0,'rgba(4,30,36,0)');g.addColorStop(1,'rgba(4,30,36,.85)');x.fillStyle=g;x.fillRect(pad,pad,W-2*pad,ph);x.restore();
 const rtl=S.lang==='ar',fx=rtl?W-pad-40:pad+40,ff=rtl?'"IBM Plex Sans Arabic",sans-serif':'"Space Grotesk","IBM Plex Sans Arabic",sans-serif';x.direction=rtl?'rtl':'ltr';x.textAlign=rtl?'right':'left';
 x.fillStyle='#FDE68A';x.font='700 34px '+ff;x.fillText(t('pcGreet').toUpperCase(),fx,pad+ph-150);x.fillStyle='#fff';x.font='800 78px '+ff;x.fillText(L(p),fx,pad+ph-70,W-2*pad-80);x.font='500 34px '+ff;x.fillStyle='rgba(255,255,255,.9)';x.fillText(L(p.area),fx,pad+ph-24,W-2*pad-80);
 x.direction='ltr';x.textAlign='left';x.fillStyle='#055C66';x.font='800 92px "Space Grotesk",sans-serif';x.fillText('yalla',pad,H-130);x.fillStyle='#C98A2E';x.font='700 28px "Space Grotesk",sans-serif';x.fillText('LET’S GO, EGYPT',pad+4,H-84);
 x.textAlign='right';x.fillStyle='#5A6670';x.font='500 26px Inter,sans-serif';x.fillText(new Date().toLocaleDateString(LOCALE[S.lang]||'en-GB',{day:'numeric',month:'long',year:'numeric'}),W-pad,H-130);x.font='400 20px Inter,sans-serif';x.fillText('Photo: '+PHOTOS[k].by+' · '+PHOTOS[k].lic,W-pad,H-88);
 x.strokeStyle='#C98A2E';x.lineWidth=4;x.setLineDash([10,10]);x.strokeRect(W-pad-150,H-300,130,150);x.setLineDash([]);x.font='64px serif';x.textAlign='center';x.fillText('𓂀',W-pad-85,H-205);
 const blob=await new Promise(r=>cv.toBlob(r,'image/png'));if(!blob)return;const url=URL.createObjectURL(blob),file=new File([blob],'yalla-'+k+'.png',{type:'image/png'});
 const o=document.createElement('div');o.className='pcov';o.id='pcov';o.innerHTML=`<div class="pcbox"><img src="${url}" alt="${esc(L(p))}"><div class="row" style="gap:8px">${navigator.canShare&&navigator.canShare({files:[file]})?`<button class="btn gold" id="pc-share">${t('pcShare')}</button>`:''}<a class="btn sec" style="display:grid;place-items:center;text-decoration:none" href="${url}" download="yalla-${k}.png">${t('pcSave')}</a></div><button class="btn ghost" data-act="xCardClose">${t('back')}</button></div>`;document.body.appendChild(o);
 const sb=document.getElementById('pc-share');if(sb)sb.onclick=()=>navigator.share({files:[file],title:L(p)}).catch(()=>{})}
document.addEventListener('click',e=>{const el=e.target.closest('[data-act]');if(!el)return;const a=el.dataset.act;
 if(a==='xCard'){el.disabled=true;makeCard(el.dataset.id).catch(()=>toast(t('error'))).finally(()=>{el.disabled=false})}
 else if(a==='xCardClose'){const o=document.getElementById('pcov');if(o)o.remove()}});
// splash with a 3D pyramid (once per visit)
(function(){try{if(sessionStorage.getItem('yalla-splash')||matchMedia('(prefers-reduced-motion: reduce)').matches)return;sessionStorage.setItem('yalla-splash','1')}catch(_){return}
 const d=document.createElement('div');d.className='splash';d.setAttribute('aria-hidden','true');d.innerHTML=`<div class="spsun"></div><div class="pyr3"><i></i><i></i><i></i><i></i></div><div class="spsand"></div><img src="${LOGO}" alt="" class="splogo"><div class="spbar"><i></i></div>`;document.body.appendChild(d);
 setTimeout(()=>d.classList.add('out'),1500);setTimeout(()=>d.remove(),2100)})();

// ---------------- iteration 8: Right now ----------------
const hrsOf=k=>{const m=String((PLACES[k]||{}).hours||'').match(/(\d\d):(\d\d)\D+(\d\d):(\d\d)/);return m?{o:+m[1]*60+ +m[2],c:+m[3]*60+ +m[4],os:m[1]+':'+m[2],cs:m[3]+':'+m[4]}:null};
function nowTips(){const c=homeCity(),n=cairoNow(),now=n.h*60+n.m,out=[],inCity=Object.keys(PLACES).filter(k=>cityOf(k)===c),sights=inCity.filter(k=>PLACES[k].cat==='sight');
 const st=sunTimes(...(CITY_C[c]||CITY_C.cairo));if(st){const ss=fmtCairo(st.s).split(':'),sm=+ss[0]*60+ +ss[1],gs=sm-60;if(now>=gs-120&&now<sm)out.push({i:'sun',c:'#EA580C',txt:t('nwGold',{t:fmtCairo(new Date(+st.s-3600e3))}),act:'go',v:'explore'})}
 if(LIVE.max!=null&&LIVE.max>=35&&now<14*60)out.push({i:'sun',c:'#DC2626',txt:t('nwHeat',{t:LIVE.max+'°C'})});
 const closing=sights.map(k=>({k,h:hrsOf(k)})).filter(x=>x.h&&x.h.c>x.h.o&&now>=x.h.o&&x.h.c-now>0&&x.h.c-now<=90).sort((a,b)=>a.h.c-b.h.c)[0];
 if(closing)out.push({i:'cal',c:'#B91C1C',txt:t('nwClose',{p:L(PLACES[closing.k]),t:closing.h.cs}),act:'place',id:closing.k});
 if(now<10*60){const e=sights.map(k=>({k,h:hrsOf(k)})).filter(x=>x.h&&x.h.o>now).sort((a,b)=>(TOP_SIGHTS.indexOf(a.k)<0?99:TOP_SIGHTS.indexOf(a.k))-(TOP_SIGHTS.indexOf(b.k)<0?99:TOP_SIGHTS.indexOf(b.k)))[0];if(e)out.push({i:'flag',c:'#0A7F8A',txt:t('nwEarly',{p:L(PLACES[e.k]),t:e.h.os}),act:'place',id:e.k})}
 if(now>=17*60||now<2*60){const e=inCity.map(k=>({k,h:hrsOf(k)})).filter(x=>x.h&&isOpen(x.k)&&(x.h.c<x.h.o||x.h.c>=21*60)).sort((a,b)=>(PHOTOS[b.k]?1:0)-(PHOTOS[a.k]?1:0))[0];if(e)out.push({i:'moon',c:'#6D28D9',txt:t('nwEve',{p:L(PLACES[e.k]),t:e.h.cs}),act:'place',id:e.k})}
 if(!(S.itin[0]||[]).length)out.push({i:'spark',c:'#7C3AED',txt:t('nwPlan'),act:'go',v:'planner'});
 return out.slice(0,3)}
function nowCard(){const L1=nowTips();if(!L1.length)return '';return `<div class="nowc"><div class="nowh"><span class="nowdot"></span><b>${t('nowT')}</b><span class="xs ltr" style="opacity:.75;margin-inline-start:auto">${cairoHM()} · ${t('city_'+homeCity())}</span></div>${L1.map(x=>`<button class="nowi" ${x.act?`data-act="${x.act}"`:''} ${x.v?`data-v="${x.v}"`:''} ${x.id?`data-id="${x.id}"`:''}><span class="nowic" style="background:${x.c}">${ic(x.i,'#fff',18)}</span><span class="small" style="flex:1;line-height:1.4">${esc(x.txt)}</span>${x.act?'<span class="fxa" aria-hidden="true">›</span>':''}</button>`).join('')}</div>`}

// ---------------- iteration 9: explore map with photo markers ----------------
function expKeys(){const p=view.p,cat=p.cat||'all',q=(p.q||'').toLowerCase().trim();return Object.keys(PLACES).filter(k=>COORDS[k]&&(cat==='all'||PLACES[k].cat===cat)&&(!p.acc||PLACES[k].access)&&(!p.city||cityOf(k)===p.city)&&(!p.open||isOpen(k))&&(!p.free||!PLACES[k].entry)&&(!q||(PLACES[k].en+' '+PLACES[k].ar+' '+L(PLACES[k].area)).toLowerCase().includes(q)))}
initMap=function(){const el=document.getElementById('lmap');if(!el||el._lf)return;if(!window.L)return;el._lf=1;const keys=expKeys(),LF=window.L,dk=document.documentElement.classList.contains('dark');
 el.innerHTML='';el.removeAttribute('role');el.style.height=innerWidth>=1024?'560px':'440px';const m=LF.map(el,{zoomControl:true}).setView([30.02,31.2],6);
 LF.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'© OpenStreetMap'}).addTo(m);
 const pts=[];keys.forEach(k=>{const p=PLACES[k],o=isOpen(k);const icon=LF.divIcon({className:'ymk',iconSize:[46,46],iconAnchor:[23,46],html:`<span class="ymkp${o===false?' off':''}" style="${PHOTOS[k]?`background-image:url(photos/${k}-t.webp)`:`background:${p.color}`}">${PHOTOS[k]?'':ic(p.cat==='food'?'food':p.cat==='useful'?'heart':'map','#fff',18)}</span>`});
  const mk=LF.marker(COORDS[k],{icon,title:L(p),keyboard:true}).addTo(m);mk.bindTooltip((S.favs.includes(k)?'♥ ':'')+L(p),{direction:'top',offset:[0,-44]});mk.on('click',()=>go('place',{id:k}));pts.push(COORDS[k])});
 if(LIVE.pos){LF.circleMarker(LIVE.pos,{radius:8,color:'#fff',weight:3,fillColor:'#1E6FE8',fillOpacity:1}).addTo(m).bindTooltip(t('meOnMap'));pts.push(LIVE.pos)}
 if(pts.length>1)m.fitBounds(pts,{padding:[40,40],maxZoom:14});else if(pts.length)m.setView(pts[0],13);setTimeout(()=>m.invalidateSize(),60)};
document.addEventListener('click',e=>{const el=e.target.closest('[data-act="xExpClear"]');if(!el)return;['city','q','open','free','acc','az','near','theme'].forEach(k=>delete view.p[k]);view.p.cat='all';render()});

// ---------------- iteration 11: trip timeline ----------------
function legChip(a,b){const A=COORDS[a.id],B=COORDS[b.id];if(!A||!B)return '<div class="leg"><span></span></div>';const km=kmLL(A,B);let txt;
 if(km<0.15)txt=ic('pin','currentColor',14);else if(km<2.5)txt=ic('walk','currentColor',14)+' '+t('walkMin',{m:Math.max(1,Math.round(km*13))});else if(km<60)txt=ic('car','currentColor',14)+' '+t('dsMin',{n:Math.max(5,Math.round(km*1.35/18*60))})+' · <span class="ltr">'+km.toFixed(km<10?1:0)+' km</span>';else txt=ic('plane','currentColor',14)+' <span class="ltr">'+Math.round(km)+' km</span>';
 return `<div class="leg"><span>${txt}</span></div>`}
function sugRail(sug,d){const day=S.itin[d]||[],c=day.length&&PLACES[day[0].id]?cityOf(day[0].id):homeCity();const L1=sug.slice().sort((a,b)=>(cityOf(b)===c)-(cityOf(a)===c)||(PHOTOS[b]?1:0)-(PHOTOS[a]?1:0));
 return `<div class="rail">${L1.map(k=>{const p=PLACES[k];return `<div class="sgc"><button class="sgi" data-act="place" data-id="${k}">${PHOTOS[k]?`<img src="photos/${k}-t.webp" alt="" loading="lazy">`:''}<span class="pgrad"></span><span class="sgn">${esc(L(p))}</span><span class="sga">${t('city_'+cityOf(k))}</span></button><button class="sgadd" data-act="addAct" data-id="${k}" aria-label="${t('addActivity')}: ${esc(L(p))}">${ic('plus','#fff',18)}</button></div>`}).join('')}</div>`}
['pointerdown','keydown','touchstart','wheel','scroll'].forEach(ev=>addEventListener(ev,function f(){document.documentElement.classList.add('yint');['pointerdown','keydown','touchstart','wheel','scroll'].forEach(x=>removeEventListener(x,f,true))},{passive:true,capture:true,once:true}));

// ---------------- iteration 14: before-you-go progress ----------------
{const _vb=V.before;V.before=()=>{const h=_vb(),n=tl('bgList').length,dn=tl('bgList').filter((_,i)=>S.todo[i]).length,pc=n?dn/n:0,C=2*Math.PI*26;
 return h.replace('<main class="stack">',`<main class="stack"><div class="bgprog"><svg viewBox="0 0 64 64" width="64" height="64"><circle cx="32" cy="32" r="26" fill="none" stroke="rgba(255,255,255,.25)" stroke-width="7"/><circle cx="32" cy="32" r="26" fill="none" stroke="#E9B65C" stroke-width="7" stroke-linecap="round" stroke-dasharray="${(C*pc).toFixed(1)} ${C.toFixed(1)}" transform="rotate(-90 32 32)"/></svg><div><div class="sunt">${t('bgT')}</div><div class="small" style="opacity:.92">${t('bgDone',{a:dn,b:n})}</div></div><b class="bgpc ltr">${Math.round(pc*100)}%</b></div>`)}}
document.addEventListener('change',e=>{if(e.target.matches&&e.target.matches('[data-xchk="todo"]')&&view.name==='before')setTimeout(()=>render(),0)});

// ---------------- iteration 15: lazy map library ----------------
let _lfLoad=null;
function ensureLeaflet(){if(window.L)return Promise.resolve();if(_lfLoad)return _lfLoad;_lfLoad=new Promise((ok,no)=>{const c=document.createElement('link');c.rel='stylesheet';c.href='https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';c.integrity='sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY=';c.crossOrigin='';document.head.appendChild(c);const sc=document.createElement('script');sc.src='https://unpkg.com/leaflet@1.9.4/dist/leaflet.js';sc.integrity='sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo=';sc.crossOrigin='';sc.onload=ok;sc.onerror=()=>{_lfLoad=null;no()};document.head.appendChild(sc)});return _lfLoad}
{const _r15=render;render=function(){_r15();if(!window.L&&(document.getElementById('lmap')||document.getElementById('dmap')))ensureLeaflet().then(()=>{initMap();if(typeof drawDayMap==='function')drawDayMap()}).catch(()=>{})}}
{const qp=new URLSearchParams(location.search),q=qp.get('go'),qi=qp.get('id');if(q&&S.onboarded){const okId=qi&&/^[a-z0-9_-]{1,30}$/.test(qi)?qi:null;if((q==='place'&&!(okId&&PLACES[okId]))||(q==='city'&&!(okId&&CITY_KEYS.includes(okId)))||!V[q]){view={name:'home',p:{}};stack=[]}else{view={name:q,p:okId?{id:okId}:{}};stack=[{name:'home',p:{}}]}}}

// ---------------- iterations 20-21: converter input, toasts ----------------
document.addEventListener('input',e=>{if(e.target.id!=='cv-amt')return;const a=Math.max(0,+e.target.value||0);view.p.amt=e.target.value===''?'':a;   // P2: 0 and empty stay as typed
document.querySelectorAll('[data-cv]').forEach(el=>{const k=el.dataset.cv,v=a*RATES[k];el.textContent=(SYM[k]||'')+v.toLocaleString('en-US',{maximumFractionDigits:v<100?2:0})})});
toast=function(msg){document.querySelectorAll('.toast').forEach(x=>x.remove());const d=document.createElement('div');d.className='toast';d.setAttribute('role','status');const ok=/^✓|✓$/.test(msg);d.innerHTML=`<span class="tsi">${ok?'✓':'i'}</span><span></span>`;d.lastChild.textContent=msg;document.body.appendChild(d);setTimeout(()=>d.classList.add('out'),2100);setTimeout(()=>d.remove(),2500)};

// ---------------- iteration 25: best time to visit ----------------
const SEASON={cairo:'gggoohhhoggg',luxor:'gggohhhhhogg',aswan:'ggoohhhhhogg',alex:'oooggghhggoo',sinai:'ooggghhhggoo'};
function seasonCard(c){const sx=SEASON[c];if(!sx)return '';const mNow=new Date().getMonth(),fmt=new Intl.DateTimeFormat(LOCALE[S.lang]||'en-GB',{month:'narrow'});
 return `<div class="ssn"><div class="row between"><b>${t('cityBest')}</b><span class="xs ssl"><i class="g"></i>${t('mGood')} <i class="o"></i>${t('mOk')} <i class="h"></i>${t('mHot')}</span></div><div class="ssm">${[...sx].map((x,i)=>`<div class="${x==='g'?'g':x==='h'?'h':'o'}${i===mNow?' now':''}" title="${new Intl.DateTimeFormat(LOCALE[S.lang]||'en-GB',{month:'long'}).format(new Date(2026,i,15))}"><span>${fmt.format(new Date(2026,i,15))}</span></div>`).join('')}</div></div>`}

// ---------------- iterations 28-30 ----------------
function confetti(n=60){if(matchMedia('(prefers-reduced-motion: reduce)').matches||document.documentElement.classList.contains('y-rm'))return;const c=document.createElement('div');c.className='confetti';c.setAttribute('aria-hidden','true');const cols=['#E9B65C','#0A7F8A','#F43F5E','#7C3AED','#22C55E','#3B82F6'];
 for(let i=0;i<n;i++){const p=document.createElement('i');p.style.left=Math.random()*100+'%';p.style.background=cols[i%cols.length];p.style.animationDelay=(Math.random()*.25)+'s';p.style.setProperty('--dx',(Math.random()*160-80)+'px');p.style.setProperty('--r',(Math.random()*720-360)+'deg');c.appendChild(p)}document.body.appendChild(c);setTimeout(()=>c.remove(),1800)}
function addToDay(id,di){const day=S.itin[di]||(S.itin[di]=[]);if(day.find(x=>x.id===id)){toast(t('added',{n:di+1}));return}const last=day.map(x=>x.time).sort().pop();let m=last?(+last.slice(0,2)*60+ +last.slice(3,5)+150):540;m=Math.min(m,21*60);day.push({id,time:String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0')});day.sort((a,b)=>a.time.localeCompare(b.time));save();toast('✓ '+t('added',{n:di+1}));confetti(30)}
function dayPicker(id){document.querySelectorAll('.overlay.dpk').forEach(x=>x.remove());const prior=document.activeElement,o=document.createElement('div');o.className='overlay dpk';o.setAttribute('role','presentation');o.innerHTML=`<div class="sheet stack" role="dialog" aria-modal="true" aria-label="${t('pickDay')}"><div class="b" style="font-size:17px">${t('pickDay')}</div>${S.itin.map((d,i)=>{const ids=d.filter(x=>PLACES[x.id]),dt=tripDate(i);return `<button class="dpo" data-act="xAddTo" data-id="${id}" data-d="${i}"><span class="dpn">${i+1}</span><span style="flex:1;min-width:0"><b>${t('day',{n:i+1})}${dt?` · <span class="ltr">${new Date(dt+'T12:00').toLocaleDateString(LOCALE[S.lang]||'en-GB',{weekday:'short',day:'numeric',month:'short'})}</span>`:''}</b><span class="xs muted" style="display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${ids.length?ids.map(x=>esc(L(PLACES[x.id]))).join(' · '):t('dayFree')}</span></span><span class="dpth">${ids.slice(0,3).map(x=>`<i style="${thumbBg(x.id,PLACES[x.id].color)}"></i>`).join('')}</span></button>`}).join('')}</div>`;o.addEventListener('click',e=>{if(e.target===o){o.remove();prior&&prior.focus()}});o.addEventListener('keydown',e=>{if(e.key==='Escape'){o.remove();prior&&prior.focus()}else if(e.key==='Tab'){const f=[...o.querySelectorAll('button:not([disabled])')];if(e.shiftKey&&document.activeElement===f[0]){e.preventDefault();f.at(-1).focus()}else if(!e.shiftKey&&document.activeElement===f.at(-1)){e.preventDefault();f[0].focus()}}});o._returnFocus=prior;document.body.appendChild(o);o.querySelector('button')?.focus()}
document.addEventListener('click',e=>{const el=e.target.closest('[data-act]');if(!el)return;const a=el.dataset.act,d=el.dataset;
 if(a==='xAddDay'){if(S.itin.length<=1){addToDay(d.id,0)}else dayPicker(d.id)}
 else if(a==='xAddTo'){addToDay(d.id,+d.d);const o=el.closest('.overlay');if(o){o.remove();o._returnFocus&&o._returnFocus.focus()}}
 else if(a==='xStamp'&&S.visited.includes(d.id))setTimeout(()=>confetti(40),50)
 else if(a==='xSpLoad'||a==='xPlan')setTimeout(()=>{if(view.name==='trip')confetti(70)},80)});

// ---------------- iterations 33-35 ----------------
function prBar(f){const lg=v=>Math.log10(Math.max(1,v)),mn=lg(5),mx=lg(2500),a=Math.max(0,(lg(f.lo)-mn)/(mx-mn)),b=Math.min(1,(lg(f.hi)-mn)/(mx-mn));return `<div class="prb" aria-hidden="true"><span style="inset-inline-start:${(a*100).toFixed(1)}%;width:${Math.max(3,(b-a)*100).toFixed(1)}%"></span></div>`}
function tripCountdown(){const P=S.profile;if(!P.arrive)return '';const n=Math.ceil((new Date(P.arrive+'T00:00')-new Date(new Date().toDateString()))/86400000);return n>0?`<span class="hxchip cdn">${ic('plane','currentColor',14)} ${esc(t('bgDays',{n}))}</span>`:''}
{const _cw=cityWx;cityWx=function(c){const had=!!LIVE.cwx[c];const r=_cw(c);if(!had&&view.name==='place'){const w=setInterval(()=>{if(LIVE.cwx[c]&&LIVE.cwx[c].t!=null){clearInterval(w);if(view.name==='place')render()}},800);setTimeout(()=>clearInterval(w),15000)}return r}}
window.addEventListener('offline',()=>toast(t('offline')));
takePlanHash(true);   // H4: after all place data is ready (parsePlan needs PLACES)
render();
window.YallaApp={shareOrigin:()=>shareOrigin(),parsePlan:c=>parsePlan(c),render:()=>render(),save:()=>save(),state:()=>S,toast,t:(k,v)=>t(k,v),go:(n,p)=>go(n,p||{}),
 setGuides(list){if(Array.isArray(list)&&list.length){GUIDES.splice(0,GUIDES.length,...list);if(['guides','home'].includes(view.name))render()}},
 setPrayer(p){LIVE.prayer=p;if(view.name==='help')render()},setTemp(c,mx,mn){LIVE.temp=c;if(mx!=null){LIVE.max=mx;LIVE.min=mn}if(view.name==='home')render()},
 setRates(r){let n=0;Object.keys(RATES).forEach(k=>{const v=r&&+r[k];if(k!=='EGP'&&Number.isFinite(v)&&v>0&&v>=RATE0[k]/20&&v<=RATE0[k]*20){RATES[k]=v;n++}});return n}};   // P2: only plausible rates
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();window.__bip=e;if(view.name==='home')render()});
window.addEventListener('yalla-cloud',()=>{if(['settings','guides','home','bookings','confirmed'].includes(view.name))render()});
(function live(){const ck='yalla-rates';try{const c=JSON.parse(localStorage.getItem(ck)||'null');if(c&&c.r)YallaApp.setRates(c.r)}catch(_){}
 fetch('https://open.er-api.com/v6/latest/EGP').then(r=>r.json()).then(j=>{if(j&&j.result!=='error'&&j.rates&&YallaApp.setRates(j.rates)>=10){try{localStorage.setItem(ck,JSON.stringify({r:j.rates,at:Date.now(),pub:(j.time_last_update_unix||0)*1000||null,next:(j.time_next_update_unix||0)*1000||null}))}catch(_){}}}).catch(()=>{});
 (()=>{const wk='yalla-wx';try{const c=JSON.parse(localStorage.getItem(wk)||'null');if(c&&Date.now()-c.at<30*60000)return Promise.resolve(c.j)}catch(_){}return fetch('https://api.open-meteo.com/v1/forecast?latitude=29.98&longitude=31.13&current=temperature_2m&daily=temperature_2m_max,temperature_2m_min&forecast_days=1&timezone=Africa%2FCairo').then(r=>{if(!r.ok)throw 0;return r.json()}).then(j=>{try{localStorage.setItem(wk,JSON.stringify({at:Date.now(),j}))}catch(_){}return j})})().then(j=>{const v=j&&j.current&&j.current.temperature_2m,d=j&&j.daily;if(typeof v==='number')YallaApp.setTemp(Math.round(v),d&&d.temperature_2m_max?Math.round(d.temperature_2m_max[0]):null,d&&d.temperature_2m_min?Math.round(d.temperature_2m_min[0]):null)}).catch(()=>{})})();
(function(){const ck='yalla-prayer',dt=new Date().toISOString().slice(0,10);try{const c=JSON.parse(localStorage.getItem(ck)||'null');if(c&&c.d===dt){YallaApp.setPrayer(c.p);return}}catch(_){}fetch('https://api.aladhan.com/v1/timingsByCity?city=Cairo&country=Egypt&method=5').then(r=>r.json()).then(j=>{const tm=j&&j.data&&j.data.timings;if(!tm)return;const p={};['Fajr','Dhuhr','Asr','Maghrib','Isha'].forEach(k=>p[k]=String(tm[k]).slice(0,5));YallaApp.setPrayer(p);try{localStorage.setItem(ck,JSON.stringify({d:dt,p}))}catch(_){}}).catch(()=>{})})();
if('serviceWorker' in navigator&&window.isSecureContext&&!window.Capacitor)navigator.serviceWorker.register('sw.js').then(r=>{if(!r)window.__swFail=1},()=>{window.__swFail=1});
document.addEventListener('input',e=>{if(e.target&&(e.target.id==='cv-egp'||e.target.id==='cv-cur')){const r=RATES[S.currency]||1,v=+e.target.value||0;if(e.target.id==='cv-egp'){const o=document.getElementById('cv-cur');if(o)o.value=(v*r).toFixed(2)}else{const o=document.getElementById('cv-egp');if(o)o.value=Math.round(v/r)}return}if(e.target&&e.target.id==='xq'){view.p.q=e.target.value;const pos=e.target.selectionStart;render();const n=document.getElementById('xq');if(n){n.focus();try{n.setSelectionRange(pos,pos)}catch(_){}}return}if(e.target&&e.target.id==='f-hotel'){S.profile.hotel=e.target.value.slice(0,80);save();const b=document.getElementById('hotel-big');if(b)b.textContent=S.profile.hotel||'—'}});
document.addEventListener('change',e=>{if(e.target&&/^md-/.test(e.target.id)){S.med={blood:(document.getElementById('md-blood')||{}).value||'',allergy:((document.getElementById('md-allergy')||{}).value||'').slice(0,120),cond:((document.getElementById('md-cond')||{}).value||'').slice(0,160)};save();toast('✓');return}if(e.target&&(e.target.id==='em-name'||e.target.id==='em-phone')){S.emergency={name:(document.getElementById('em-name')||{}).value||'',phone:(document.getElementById('em-phone')||{}).value||''};save();toast('✓');return}if(e.target&&e.target.id==='s-theme'){S.theme=e.target.value;save();render();return}if(e.target&&e.target.id==='s-size'){S.textSize=e.target.value;save();render();return}if(e.target&&e.target.id==='f-hotel'&&window.YC&&YC.saveProfile)YC.saveProfile(S.profile,S.lang)});
(function(){if(!S.langChosen){const nl=(navigator.language||'en').slice(0,2);if(LANGS[nl]&&nl!==S.lang&&!S.onboarded){S.lang=nl}S.langChosen=true;save()}const want=S.langPref||S.lang;if(!['en','ar'].includes(want))loadLang(want).then(()=>{if(S.lang!==want){S.lang=want;delete S.langPref;save()}render()}).catch(()=>{
  // the chosen language stays chosen (langPref); English is shown until its pack loads
  if(S.lang!=='en'){S.langPref=want;S.lang='en';save()}render();toast(t('lg9Fail',{l:LANGS[want]}))})})();
if(typeof window!=='undefined')window.addEventListener('online',()=>{if(S.langPref&&S.langPref!==S.lang)setLang(S.langPref)});
loadTripData();
window.dispatchEvent(new Event('yalla-app-ready'));
export { docHas, shareBlock, MAXDAYS };
export { TRIPS_MAX, shareOrigin, planCode, CITYPASS, cairoToUtc, dlFile, toast, go, tripIcs9, ask8Bar, safetyHow, src8, ratesInfo, fmtWhen8, CITY_IMG, CITY_KEYS, COORDS, ECAR, FAIR, FOOD, GAR, GG, GUIDES, HOSP, L, LANGS, LIVE, LOCALE, LOGO, LSHORT, NAT, NOTES, NUMS, PHOTOS, PHR, PHRASES, PLACES, PLANS, RATES, RIDES, S, SEARCH_TOOLS, SIGHTS, SIGNS, STAYS, SYM, T3, TM, TZS, UCONV, V, _vBefore, _vBig, _vBudget, _vData, _vDisp, _vPack, _vPlace, _vRam, acctCard, appendMain, badges, bullets, canCancel, cityOf, cityWx, codeOf, conv, daysToRamadan, demoTag, distKm, dshort, eaDigits, egp, embRow, emc, esc, fileSize, fmtWhen, gGuide, goldCard, heroV9, hm, homeExtras, homeExtras2, homeExtras3, homeV9, ic, installCard, isOpen, kmBetween, legChip, loadEmb, loadHijri, loadNearby, loadSun, minWhen, nearRail, nowCard, openBadge, pCard, plRow, placeChips, placeMore, planLink, plansV9, prBar, profHero, prog, qiblaBearing, recentToolsRow, render, save, searchResults, seasonCard, spCta, stLabel, steps, storiesV10, sugRail, sunCard, t, thumbBg, tickerV12, tl, todayCard2, toolsMore, toolsV6, topbar, tripClosed, tripDate, tripExtras, tripHeroV10, tripHijri, trustV9, view, wxIcon };
// Lazy screens (Phase 3 step 6, generated by tools/split_web_views.mjs). __lazyAll is declared before the first stub.
// H6: a screen file that fails to load (offline, or an older page after an update) leaves Loading for a retry/reload state.
var __lazyReg=__lazyReg||{};   // var: lazy screens register earlier in this module than this line
// H6: "Ready for offline" only when Cache Storage really holds the files (fetched is not saved).
var offBusy=false;
async function offlineSave(){if(offBusy)return;
 if(window.Capacitor||!window.isSecureContext||!('serviceWorker' in navigator)||!('caches' in window)){toast(t('off9No'));return}
 const reg=await navigator.serviceWorker.getRegistration().catch(()=>null);
 if(!reg&&window.__swFail){toast(t('off9No'));return}   // the worker could not be installed in this browser
 if(!reg||!reg.active||!navigator.serviceWorker.controller){toast(t('off9NotYet'));return}
 if(!navigator.onLine){toast(t('off9Offline'));return}
 offBusy=true;try{
 const files=[...Object.keys(PHOTOS).flatMap(k=>['photos/'+k+'.webp','photos/'+k+'-t.webp']),...['fr','de','ru','zh'].map(l=>'lang/'+l+'.json'),'icons/og.jpg','icons/qr.png','admin.html'];
 toast(t('nbLoading'));
 // retest: every download has a deadline (a request that never answers cannot keep the button busy)
 const get=f=>{const c=typeof AbortController!=='undefined'?new AbortController():null,to=setTimeout(()=>c&&c.abort(),window.__yOffMs||OFF_DEADLINE);return fetch(f,c?{signal:c.signal}:{}).catch(()=>null).finally(()=>clearTimeout(to))};
 await Promise.all(files.map(get));
 // retest: "held" is asked of the worker that serves the files (its own lookup), not of any cache on this origin
 const held=async()=>{const r=await swHas(files);return r?r.filter(Boolean).length:-1};
 const until=Date.now()+8000;let n=await held();for(let i=0;i<10&&n>=0&&n<files.length&&Date.now()<until;i++){await new Promise(r=>setTimeout(r,400));const m=await held();if(m===n&&i>2)break;n=m}   // the worker stores in the background; the wait for it is bounded (retest 2)
 toast(n<0?t('off9NotYet'):n===files.length?t('offDone',{n}):n?t('off9Part',{n,m:files.length}):t('off9Fail'))}finally{offBusy=false}}
// ask the controlling worker which of these it can serve; null when it does not answer (an older worker)
function swHas(urls){const sw=navigator.serviceWorker&&navigator.serviceWorker.controller;if(!sw||typeof MessageChannel==='undefined')return Promise.resolve(null);
 return new Promise(res=>{const ch=new MessageChannel(),to=setTimeout(()=>res(null),3000);ch.port1.onmessage=e=>{clearTimeout(to);res(e.data&&Array.isArray(e.data.held)?e.data.held:null)};
  try{sw.postMessage({type:'yalla-has',urls:urls.map(u=>new URL(u,location.href).href)},[ch.port2])}catch(_){clearTimeout(to);res(null)}})}
function lazyErr(name){return topbar(t('lz9T'))+`<main class="stack"><div class="card stack" role="alert" style="gap:10px"><p>${t('lz9D')}</p><div class="row wrap" style="gap:8px"><button class="btn" data-act="xLazyRetry" data-v="${esc(name)}">${t('lz9Retry')}</button><button class="btn sec" data-act="xLazyReload">${t('lz9Reload')}</button></div></div></main>`}
// Retest 3: the local chat scope is this tab's visitor text (yalla-tc-*) AND the team dashboard's text in the same tab
// (yalla-staff-* drafts, unconfirmed replies, open thread). __ycClear tells sends still in flight that a clear happened,
// so their late answers write nothing back.
function clearChatLocal(){window.__ycClear=(window.__ycClear||0)+1;let ks;try{ks=Object.keys(sessionStorage)}catch(_){return true}   // no session storage: nothing could be stored there
 const mine=k=>k.startsWith('yalla-tc-')||k.startsWith('yalla-staff-');ks.filter(mine).forEach(k=>{try{sessionStorage.removeItem(k)}catch(_){}});
 try{return !Object.keys(sessionStorage).some(mine)}catch(_){return false}}
function __lazyView(name,load){let p=null,err=null;
 // retest: a screen file that never answers counts as failed after LAZY_DEADLINE (Try again / Reload); if it arrives
 // later the screen simply opens
 const timed=()=>new Promise((ok,no)=>{const to=setTimeout(()=>no(new Error('screen file timed out')),window.__yLazyMs||LAZY_DEADLINE);load().then(v=>{clearTimeout(to);ok(v)},e=>{clearTimeout(to);no(e)});});
 const start=()=>p||(p=timed().then(()=>{err=null;if(view.name===name&&V[name]!==stub)render()},e=>{p=null;if(view.name===name){err=e;render()}throw e}));
 const stub=()=>{if(err)return lazyErr(name);start().catch(()=>{});return '<main class="stack" aria-busy="true">'+topbar(t('loading'))+'</main>'};__lazyAll.push(start);(__lazyReg=__lazyReg||{})[name]=()=>{err=null;render()};return stub}
{let on=false;const all=()=>{if(on)return;on=true;(window.requestIdleCallback||setTimeout)(()=>__lazyAll.forEach(f=>f().catch(()=>{})))};['pointerdown','keydown'].forEach(e=>addEventListener(e,all,{once:true,passive:true,capture:true}))}
