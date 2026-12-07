/* Maunon ruokinta – jaettu laskentalogiikka.
 * Käytössä sekä selaimessa (window.MaunoLogic) että Node-muistutusskriptissä (require).
 * Kaikki funktiot ovat puhtaita: ne saavat tilan `st` ({cfg, base, rawBase, feeds, rawlog, items})
 * ja ajanhetken `now` parametreina. Päivän raja lasketaan ajoympäristön paikallisessa ajassa
 * (muistutusskripti ajetaan TZ=Europe/Helsinki).
 */
(function (root) {
  'use strict';
  const DAY = 864e5, HOUR = 36e5;
  const DEF_TIMES = {1:['08:00'],2:['07:30','17:00'],3:['07:00','12:30','17:30'],4:['07:00','11:00','15:00','19:00']};
  const SLOT_NAMES = {1:[['🍽️','Ruoka']],2:[['🌅','Aamuruoka'],['🌙','Iltaruoka']],3:[['🌅','Aamuruoka'],['☀️','Päiväruoka'],['🌙','Iltaruoka']],
    4:[['🌅','Aamuruoka'],['☀️','Lounas'],['🍎','Välipala'],['🌙','Iltaruoka']]};
  const DEF = {dogName:'', photo:'', theme:null, breed:'', age:'aikuinen', weightKg:null, foodName:'', bagKg:12,
    meals:2, mealTimes:['07:30','17:00'], plan:[], kibFood:null, kplG:{}, kcalK:95, gPerDl:40, canG:400, kcalWet:90, dailyUnit:'g', thawH:12, alertDays:7, walkMin:90, setupDone:false};
  const PLAN0 = {type:'kuiva', g:90, n:2, unit:'g', dl:2, wunit:'g', wg:100, cans:1, food:null};

  const dayStart = t => { const d = new Date(t); d.setHours(0,0,0,0); return d.getTime(); };
  const cfgOf = st => ({...DEF, ...((st && st.cfg) || {})});

  /* ---------- ruoat (data/ruoat.json) ----------
   * Selain lataa tiedoston ja kutsuu useFoods(json.ruoat); Node-skriptit samoin. Arvoja ei muokata. */
  let FOODS = [];
  const useFoods = list => { FOODS = Array.isArray(list) ? list : []; return FOODS; };
  const foods = () => FOODS;
  /** Yhdistää pohjatiedot (ruoat.json) ja käyttäjän muutokset (Firestore foods/{id}).
   * Muutosdoc: {id, ...muutetut kentät} pohjaruoalle, {id, custom:true, ...} omalle ruoalle, {id, hidden:true} piilotetulle.
   * Muokatut kentät eivät ole enää arvioita. */
  function mergeFoods(base, edits){ const by={}, ids=new Set((base||[]).map(b=>b.id)); (edits||[]).forEach(e=>{ if(e && e.id) by[e.id]=e; });
    const strip=e=>{ const f={...e}; for(const k of ['id','hidden','custom','t','by']) delete f[k]; return f; };
    const out=[];
    for(const b of base||[]){ const e=by[b.id]; if(e && e.hidden) continue; if(!e){ out.push(b); continue; }
      const f=strip(e); out.push({...b, ...f, id:b.id, muokattu:true, arvioita:(b.arvioita||[]).filter(k=>!(k in f))}); }
    for(const e of edits||[]) if(e && e.custom && !e.hidden && !ids.has(e.id)) out.push({arvioita:[], ...strip(e), id:e.id, oma:true});
    return out; }
  const foodById = id => (id && FOODS.find(f=>f.id===id)) || null;
  const kibFoodOf = c => foodById(c.kibFood) || FOODS.find(f=>f.tyyppi==='kuiva') || null;
  const rawFoodOf = (c,p) => foodById(p && p.food) || FOODS.find(f=>f.tyyppi==='raaka' && f.taysravinto) || null;
  /** Pullan paino: ruoan kpl_paino_g, sen puuttuessa käyttäjän punnitsema arvo (cfg.kplG[id]). null = ei tiedossa. */
  const kplGOf = (c,food) => food ? (food.kpl_paino_g != null ? food.kpl_paino_g : ((c.kplG||{})[food.id] || null)) : (c.pullaG || null);
  const kibKcal = c => { const f=kibFoodOf(c); return f ? f.kcal_100g : (c.kcalKib || 370); };
  const rawKcal = (c,p) => { const f=rawFoodOf(c,p); return f ? f.kcal_100g : (c.kcalRaw || 160); };
  const wetKcal = c => c.kcalWet || 90;

  /* ---------- ateriasuunnitelma ----------
   * Ateriatyypit: kuiva (g/dl), markä (g/prk), raaka (pullat kpl, ruoka p.food) ja seka (pullat + kuivaruoka). */
  const planOf = (c,i) => ({...PLAN0, ...((c.plan||[])[i]||{})});
  const hasRawP = p => p.type==='raaka' || p.type==='seka';
  const hasKibP = p => p.type==='kuiva' || p.type==='seka';
  const kibGOfP = (c,p) => hasKibP(p) ? (p.unit==='dl' ? Math.round(p.dl*(c.gPerDl||40)) : p.g) : 0;
  const rawGOfP = (c,p) => hasRawP(p) ? p.n*(kplGOf(c, rawFoodOf(c,p)) || 0) : 0;
  const needsKplG = (c,p) => hasRawP(p) && kplGOf(c, rawFoodOf(c,p)) == null;
  const slotGOf = (c,p) => p.type==='markä' ? (p.wunit==='prk' ? Math.round(p.cans*(c.canG||400)) : p.wg) : rawGOfP(c,p) + kibGOfP(c,p);
  const slotKcalOf = (c,p) => p.type==='markä' ? slotGOf(c,p)*wetKcal(c)/100 : kibGOfP(c,p)*kibKcal(c)/100 + rawGOfP(c,p)*rawKcal(c,p)/100;
  function slotsOf(c){ const n=Math.max(1,Math.min(4,c.meals|0)), t=c.mealTimes||[];
    return SLOT_NAMES[n].map(([ic,name],i)=>{ const p=planOf(c,i);
      return {ic,name,time:t[i]||DEF_TIMES[n][i],p,g:slotGOf(c,p),kcal:Math.round(slotKcalOf(c,p)),food:hasRawP(p)?rawFoodOf(c,p):null}; }); }
  /** Päivän energiatavoite: kerroin × paino^0,75 (kerroin asetuksissa, oletus 95). */
  function kcalTarget(c){ if(c.weightKg>0) return Math.round((c.kcalK||95)*Math.pow(c.weightKg,.75));
    const sum=slotsOf(c).reduce((a,s)=>a+s.kcal,0); return sum || null; }

  /* ---------- päiväkohtainen valinta: nappulapäivä ----------
   * cfg.dayTypes = {'2026-12-05':'kuiva'}: sinä päivänä pulla-ateriat korvataan
   * energialtaan vastaavalla määrällä kuivaruokaa (esim. kun sulatus unohtui). */
  const dayType = (c,t) => ((c.dayTypes||{})[ymd(t)]) || null;
  function slotsFor(c,t){ const sl=slotsOf(c); if(dayType(c,t)!=='kuiva') return sl;
    const kib=sl.find(s=>s.p.type==='kuiva'), unit=kib ? kib.p.unit : 'g', gdl=c.gPerDl||40, tg=kcalTarget(c)||0;
    return sl.map(s=>{ if(!hasRawP(s.p)) return s;
      const kcal = s.kcal || Math.round(tg/sl.length), g=Math.max(1,Math.round(kcal/kibKcal(c)*100));
      const p={...s.p, type:'kuiva', unit, g, dl:Math.max(.1,Math.round(g/gdl*10)/10)};
      return {...s, p, g:slotGOf(c,p), kcal:Math.round(slotKcalOf(c,p)), food:null, swapped:true}; }); }
  const rawPerDayFor = (c,t) => slotsFor(c,t).filter(s=>hasRawP(s.p)).reduce((a,s)=>a+s.p.n,0);
  /** Poistaa yli 2 viikkoa vanhat päivävalinnat. */
  function pruneDayTypes(dt,now){ const out={}, lim=ymd(now-14*DAY); for(const k in (dt||{})) if(k>=lim) out[k]=dt[k]; return out; }
  const hasRawC = c => slotsOf(c).some(s=>hasRawP(s.p));
  const hasKibC = c => slotsOf(c).some(s=>hasKibP(s.p));
  /** Pullavaraston pullan paino (g): ateriasuunnitelman ensimmäisen raakaruoan pulla. Käytetään kilojen ↔ kappaleiden muunnokseen. */
  const stockKplG = c => { const s=slotsOf(c).find(x=>hasRawP(x.p)); return s ? kplGOf(c, s.food) : null; };
  /** kg → kpl pullan painolla (pyöristys lähimpään kokonaiseen). */
  const kgToKpl = (kg, g) => g > 0 ? Math.round(kg*1000/g) : null;
  const rawPerDayC = c => slotsOf(c).filter(s=>hasRawP(s.p)).reduce((a,s)=>a+s.p.n,0);
  const kibPerDayC = c => slotsOf(c).reduce((a,s)=>a+kibGOfP(c,s.p),0);

  /* ---------- kirjaukset ----------
   * feed = {t, g, slot?, raw?(kpl), rawg?(raakaruoka grammoina, ei vähennä pullavarastoa), food?(raakaruoan id), kib?(seka-aterian kuivaruoka g), kibFood?, dl?, wet?, cans?, kcal} */
  const isTreat = f => f.type==='herkku';
  const isKib = f => !f.raw && !f.wet && !isTreat(f);
  /** Kirjauksen kuivaruokaosuus (g): puhdas kuivaruoka-ateria tai seka-aterian `kib`-kenttä. */
  const kibGOfF = f => f.raw || f.rawg || f.wet ? (f.kib||0) : f.g;
  /** Energia ruoittain {ruoanId|'_kuiva'|'_raaka'|'_markä': kcal}. Käytetään sekä kirjauksen kcal-arvoon että osuusvaroituksiin. */
  function feedKcalParts(c,f){ const out={}, add=(k,v)=>{ if(v>0) out[k]=(out[k]||0)+v; };
    if(f.wet){ add('_markä', f.g*wetKcal(c)/100); return out; }
    const kg=kibGOfF(f), kf=foodById(f.kibFood)||kibFoodOf(c);
    add(kf?kf.id:'_kuiva', kg*(kf?kf.kcal_100g:(c.kcalKib||370))/100);
    if(f.raw || f.rawg){ const rf=foodById(f.food)||rawFoodOf(c,null); add(rf?rf.id:'_raaka', (f.g-kg)*(rf?rf.kcal_100g:(c.kcalRaw||160))/100); }
    return out; }
  /** Kirjauksen energia: tallennettu kcal tai laskettu (vanhat kirjaukset). */
  const feedKcal = (c,f) => f.kcal != null ? f.kcal : Math.round(Object.values(feedKcalParts(c,f)).reduce((a,v)=>a+v,0));
  const todayFeeds = (st,now) => { const t0=dayStart(now); return (st.feeds||[]).filter(f=>f.t>=t0 && !isTreat(f)); };
  const kcalToday = (st,now) => { const c=cfgOf(st); return Math.round(todayFeeds(st,now).reduce((a,f)=>a+feedKcal(c,f),0)); };
  /** Ruoat, joiden päivän energiaosuus ylittää ruoan max_osuus_energiasta. */
  function shareWarnings(st,now){ const c=cfgOf(st), tg=kcalTarget(c); if(!tg) return []; const by={};
    for(const f of todayFeeds(st,now)) for(const [k,v] of Object.entries(feedKcalParts(c,f))) by[k]=(by[k]||0)+v;
    return FOODS.filter(fd=>fd.max_osuus_energiasta>0 && (by[fd.id]||0)/tg > fd.max_osuus_energiasta)
      .map(fd=>({food:fd, share:(by[fd.id]||0)/tg, max:fd.max_osuus_energiasta, maxG:Math.round(fd.max_osuus_energiasta*tg/fd.kcal_100g*100)})); }
  function stockG(st){ const b=st.base; if(!b) return null; return b.g - (st.feeds||[]).filter(f=>!isTreat(f) && f.t>b.t).reduce((a,f)=>a+kibGOfF(f),0); }
  function kibRate(st,now){ const t0=dayStart(now), foods=(st.feeds||[]).filter(f=>!isTreat(f) && kibGOfF(f)>0), fb=kibPerDayC(cfgOf(st))||100; if(!foods.length) return fb;
    const start=Math.max(dayStart(Math.min(...foods.map(f=>f.t))), t0-14*DAY), days=Math.round((t0-start)/DAY);
    if(days<3) return fb; const v=foods.filter(f=>f.t>=start&&f.t<t0).reduce((a,f)=>a+kibGOfF(f),0)/days; return v>0?v:fb; }
  /* ---------- lihapullavarasto ruoittain ----------
   * rawBase = {byFood:{id:{fz,fr}}, t} (vanha muoto {freezer, fridge, t} kuuluu oletusruoalle).
   * rawlog-merkinnät {t, kind:'add'|'thaw', n, food?} ja raaka-ateriat {raw, food?}; ilman ruokaa → oletusruoka. */
  const defRawId = c => { const s=slotsOf(c).find(x=>hasRawP(x.p)); const f=s ? s.food : rawFoodOf(c,null); return f ? f.id : '_raaka'; };
  function rawState(st,now){ const b=st.rawBase; if(!b) return null; const c=cfgOf(st), th=(c.thawH||12)*HOUR, def=defRawId(c);
    const by={}, get=id=>by[id]||(by[id]={fz:0,fr:0,pend:[]}), idOf=x=>x.food||def;
    if(b.byFood) for(const [id,v] of Object.entries(b.byFood)){ const e=get(id); e.fz=+v.fz||0; e.fr=+v.fr||0; }
    else { const e=get(def); e.fz=+b.freezer||0; e.fr=+b.fridge||0; }
    for(const e of (st.rawlog||[])){ if(e.t<=b.t) continue; const x=get(idOf(e));
      if(e.kind==='add') x.fz+=e.n; if(e.kind==='thaw'){ x.fz-=e.n; x.fr+=e.n; if(e.t+th>now) x.pend.push(e); } }
    for(const f of (st.feeds||[])) if(f.raw && f.t>b.t) get(idOf(f)).fr-=f.raw;
    const foods={}; let fz=0, fr=0, thawing=0, nexts=[];
    for(const [id,x] of Object.entries(by)){ const z=Math.max(0,x.fz), r=Math.max(0,x.fr), th2=Math.min(r, x.pend.reduce((a,e)=>a+e.n,0)),
        nr=x.pend.length?Math.min(...x.pend.map(e=>e.t))+th:null;
      foods[id]={fz:z,fr:r,ready:r-th2,thawing:th2,nextReady:nr}; fz+=z; fr+=r; thawing+=th2; if(nr) nexts.push(nr); }
    return {fz,fr,ready:fr-thawing,thawing,nextReady:nexts.length?Math.min(...nexts):null,foods,def}; }
  /** Montako pullaa kutakin ruokaa pitää vielä ottaa sulamaan, jotta loppupäivä + huominen riittävät: {ruoanId: kpl}. */
  function rawNeedBy(st,now){ const rs=rawState(st,now); if(!rs) return null; const c=cfgOf(st), tf=todayFeeds(st,now), want={};
    const add=(s)=>{ const id=s.food?s.food.id:rs.def; want[id]=(want[id]||0)+s.p.n; };
    slotsFor(c,now).forEach((s,i)=>{ if(hasRawP(s.p) && !tf.find(f=>f.slot===i)) add(s); });
    slotsFor(c, dayStart(now)+DAY+HOUR*12).forEach(s=>{ if(hasRawP(s.p)) add(s); });
    const out={}; for(const [id,n] of Object.entries(want)){ const v=n-((rs.foods[id]||{}).fr||0); if(v>0) out[id]=v; } return out; }
  const rawNeed = (st,now) => { const by=rawNeedBy(st,now); return by==null ? null : Object.values(by).reduce((a,v)=>a+v,0); };
  /** Ruoan pullia päivässä ateriasuunnitelmassa. */
  const rawPerDayOf = (c,id) => slotsOf(c).filter(s=>hasRawP(s.p) && (s.food?s.food.id:defRawId(c))===id).reduce((a,s)=>a+s.p.n,0);

  /* ---------- ulkoilu ja kakat ----------
   * Tallennetaan muistiinpanoina: {t, kind:'poop'} ja {t, kind:'walk', min, km?}. Tavoite cfg.walkMin (min / pv). */
  function activity(st,now){ const c=cfgOf(st), t0=dayStart(now), notes=(st.notes||[]).filter(n=>n.t<=now);
    const poops=notes.filter(n=>n.kind==='poop').sort((a,b)=>b.t-a.t), walks=notes.filter(n=>n.kind==='walk').sort((a,b)=>b.t-a.t);
    const wToday=walks.filter(n=>n.t>=t0), min=wToday.reduce((a,n)=>a+(+n.min||0),0), km=wToday.reduce((a,n)=>a+(+n.km||0),0);
    const target=c.walkMin||90, left=Math.max(0,target-min), end=t0+21*HOUR, hoursLeft=Math.max(0,(end-now)/HOUR);
    const walksLeft = left<=0 ? 0 : hoursLeft<1 ? 1 : left>45 && hoursLeft>=4 ? 2 : 1;
    return {lastPoop:poops[0]||null, poopsToday:poops.filter(n=>n.t>=t0).length, lastWalk:walks[0]||null, walksToday:wToday.length,
      minToday:min, kmToday:Math.round(km*10)/10, target, left, walksLeft, perWalk:walksLeft?Math.round(left/walksLeft/5)*5||5:0}; }

  /* ---------- ravintoarvot vs. FEDIAF ---------- */
  /** g / 1000 kcal ravintoaineen %-osuudesta (= g / 100 g). */
  const per1000 = (food, pct) => food && food[pct] != null && food.kcal_100g ? food[pct]/food.kcal_100g*1000 : null;
  /** Vertaa ruoan proteiinia, rasvaa, kalsiumia, fosforia ja Ca:P-suhdetta FEDIAF-minimeihin (per 1000 kcal). */
  function nutrientCheck(food, fed){ if(!food || !fed) return [];
    const rows=[['proteiini_pct','Proteiini','proteiini_g'],['rasva_pct','Rasva','rasva_g'],['kalsium_pct','Kalsium','kalsium_g','kalsium_max_g'],['fosfori_pct','Fosfori','fosfori_g','fosfori_max_g']]
      .map(([k,l,mn,mx])=>{ const v=per1000(food,k); return v==null?null:{key:k,label:l,val:v,min:fed[mn],max:mx?fed[mx]:null,ok:v>=fed[mn] && (!mx || v<=fed[mx])}; }).filter(Boolean);
    if(food.kalsium_pct!=null && food.fosfori_pct) { const r=food.kalsium_pct/food.fosfori_pct; rows.push({key:'ca_p',label:'Ca:P',val:r,min:fed.ca_p_min,max:fed.ca_p_max,ok:r>=fed.ca_p_min && r<=fed.ca_p_max}); }
    return rows; }

  /* ---------- muistutukset (GitHub Actions -lähettäjä) ---------- */
  const pad = n => String(n).padStart(2,'0');
  const ymd = t => { const d=new Date(t); return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`; };
  const fmtN = n => String(Math.round(n*100)/100).replace('.',',');
  /** Palauttaa lähetettävät muistutukset [{key,title,body}]. `key` on päiväkohtainen → ei tuplaviestejä. */
  function reminders(st, now, opts){
    const o = {thawFrom:17, thawTo:21, lateMin:60, lateMaxH:6, quietFrom:22, dailyFrom:10, ...(opts||{})};
    const c=cfgOf(st); if(!c.setupDone) return [];
    const out=[], h=new Date(now).getHours(), day=ymd(now), title=`${c.dogName||'Koira'} 🐾`;
    if(hasRawC(c) && h>=o.thawFrom && h<o.thawTo){ const need=rawNeed(st,now);
      if(need>0) out.push({key:`thaw-${day}`, title, body:`🧊 Ota ${need} ${need===1?'lihapulla':'lihapullaa'} sulamaan huomiseksi`}); }
    if(h<o.quietFrom){ const tf=todayFeeds(st,now);
      slotsFor(c,now).forEach((s,i)=>{ if(tf.find(f=>f.slot===i)) return;
        const [hh,mm]=String(s.time).split(':').map(Number), d=new Date(now); d.setHours(hh,mm,0,0); const due=d.getTime();
        if(now>due+o.lateMin*6e4 && now<due+o.lateMaxH*HOUR) out.push({key:`late-${day}-${i}`, title, body:`🍽️ ${s.name} on kirjaamatta`}); }); }
    if(h>=o.dailyFrom && h<o.quietFrom){ const lines=[];
      if(hasKibC(c)){ const s=stockG(st); if(s!=null){ const days=Math.floor(Math.max(0,s)/kibRate(st,now)); if(days<c.alertDays) lines.push(`🥣 Kuivaruoka riittää n. ${days} pv`); } }
      if(hasRawC(c)){ const rs=rawState(st,now); if(rs){ const days=Math.floor((rs.fz+rs.fr)/Math.max(1,rawPerDayC(c))); if(days<c.alertDays) lines.push(`❄️ Pakastimen lihapullat riittävät n. ${days} pv`); } }
      for(const it of (st.items||[])) if(it.low>0 && it.qty<=it.low) lines.push(`${it.icon||'📦'} ${it.name} vähissä: ${fmtN(it.qty)} ${it.unit}`);
      if(lines.length) out.push({key:`daily-${day}`, title:'📦 Varastot vähissä', body:lines.join('\n')}); }
    return out; }

  const api = {DAY,HOUR,DEF_TIMES,SLOT_NAMES,DEF,PLAN0,dayStart,cfgOf,planOf,slotGOf,slotKcalOf,slotsOf,kcalTarget,hasRawC,hasKibC,rawPerDayC,kibPerDayC,
    hasRawP,hasKibP,kibGOfP,rawGOfP,needsKplG,stockKplG,kgToKpl,kibGOfF,dayType,slotsFor,rawPerDayFor,pruneDayTypes,
    useFoods,foods,mergeFoods,foodById,kibFoodOf,rawFoodOf,kplGOf,kibKcal,rawKcal,wetKcal,feedKcalParts,feedKcal,kcalToday,shareWarnings,per1000,nutrientCheck,
    isTreat,isKib,todayFeeds,stockG,kibRate,rawState,rawNeed,rawNeedBy,rawPerDayOf,defRawId,activity,reminders,ymd};
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.MaunoLogic = api;
})(typeof self !== 'undefined' ? self : this);
