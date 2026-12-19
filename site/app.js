
if(!window.supabase){
 clearTimeout(window.__committeeSdkWatchdog);
 const loader=document.getElementById('committee-loader');
 const status=document.getElementById('connection');
 if(loader)loader.classList.add('is-hidden');
 if(status){status.className='status bad';status.textContent='مكتبة الاتصال غير متاحة. حدّث الصفحة أو جرّب شبكة أخرى.';}
 throw new Error('Supabase client library failed to load');
}
clearTimeout(window.__committeeSdkWatchdog);
const SUPABASE_URL='https://nrlsdmvandxszmtyhkgb.supabase.co';
const SUPABASE_PUBLISHABLE_KEY='sb_publishable_5wFDREeN9Kzd4Y1-gyK2zw_0qZD6Tlm';

const db=window.supabase.createClient(SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY);
function startVisitorPresence(){
 try{
  let visitorId=localStorage.getItem('committeeVisitorSession')||sessionStorage.getItem('committeeVisitorSession');
  if(!visitorId)visitorId=crypto.randomUUID();
  localStorage.setItem('committeeVisitorSession',visitorId);
  const heartbeat=async(trackEvent=false)=>{
   try{
    const response=await fetch(SUPABASE_URL+'/functions/v1/visitor-presence',{
     method:'POST',
     headers:{'Content-Type':'application/json','apikey':SUPABASE_PUBLISHABLE_KEY},
     body:JSON.stringify({visitor_id:visitorId,track_event:trackEvent,page_path:location.pathname+location.search,referrer:document.referrer||''})
    });
    if(!response.ok)console.warn('Visitor presence update failed:',response.status);
   }catch(error){console.warn('Visitor presence unavailable',error)}
  };
  heartbeat(true);
  setInterval(()=>heartbeat(false),45000);
 }catch(error){console.warn('Visitor counter unavailable',error)}
}
startVisitorPresence();
const content=document.getElementById('content');
const homePageMarkup=content.innerHTML;
const connection=document.getElementById('connection');
document.getElementById('year').textContent=new Date().getFullYear();
async function seedNotificationBaseline(){const [n,m]=await Promise.all([db.from('news').select('id').eq('status','published').order('published_at',{ascending:false}).limit(20),db.from('matches').select('id').eq('status','completed').order('kickoff_at',{ascending:false}).limit(20)]);localStorage.setItem('committeeSeenNews',JSON.stringify((n.data||[]).map(x=>x.id)));localStorage.setItem('committeeSeenMatches',JSON.stringify((m.data||[]).map(x=>x.id)))}
async function checkCommitteeNotifications(){if(localStorage.getItem('committeeNotificationsEnabled')!=='1'||!('Notification'in window)||Notification.permission!=='granted')return;try{const [n,m]=await Promise.all([db.from('news').select('id,title').eq('status','published').order('published_at',{ascending:false}).limit(10),db.from('matches').select('id,home_score,away_score,home_team:teams!matches_home_team_id_fkey(name),away_team:teams!matches_away_team_id_fkey(name)').eq('status','completed').order('kickoff_at',{ascending:false}).limit(10)]);if(n.error||m.error)return;const sn=new Set(JSON.parse(localStorage.getItem('committeeSeenNews')||'[]')),sm=new Set(JSON.parse(localStorage.getItem('committeeSeenMatches')||'[]'));(n.data||[]).filter(x=>!sn.has(x.id)).forEach(x=>{const notice=new Notification('خبر جديد من لجنة شباب الزبير الأولى',{body:x.title,tag:'committee-news-'+x.id});notice.onclick=()=>{window.focus();navigateAudiencePage('news');notice.close()}});(m.data||[]).filter(x=>!sm.has(x.id)).forEach(x=>{const notice=new Notification('تم اعتماد نتيجة مباراة',{body:(x.home_team?.name||'الفريق الأول')+' '+x.home_score+' - '+x.away_score+' '+(x.away_team?.name||'الفريق الثاني'),tag:'committee-match-'+x.id});notice.onclick=()=>{window.focus();location.href='/match.html?id='+encodeURIComponent(x.id);notice.close()}});localStorage.setItem('committeeSeenNews',JSON.stringify((n.data||[]).map(x=>x.id)));localStorage.setItem('committeeSeenMatches',JSON.stringify((m.data||[]).map(x=>x.id)))}catch(e){console.warn(e)}}
if(localStorage.getItem('committeeNotificationsEnabled')==='1')setTimeout(checkCommitteeNotifications,2500);setInterval(()=>{if(document.visibilityState==='visible')checkCommitteeNotifications()},60000);
function renderLocalQr(image,value){if(!image)return;if(typeof window.qrcode!=='function'){image.alt='جارٍ تجهيز رمز QR';return}try{const qr=window.qrcode(0,'M');qr.addData(String(value));qr.make();image.src=qr.createDataURL(4,4);image.alt='رمز QR للرابط';}catch(error){image.removeAttribute('src');image.alt='تعذر إنشاء رمز QR';console.error('Local QR generation failed',error)}}
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const empty=t=>'<div class="empty">'+esc(t)+'</div>';
let audienceSearchTimer=null,audienceSearchRun=0;
const searchInput=document.getElementById('audience-search-input'),searchResults=document.getElementById('audience-search-results');
searchInput?.addEventListener('input',()=>{
 clearTimeout(audienceSearchTimer);const q=searchInput.value.trim();const run=++audienceSearchRun;
 if(q.length<2){searchResults.hidden=true;searchResults.innerHTML='';return}
 searchResults.hidden=false;searchResults.innerHTML='<div class="empty">جارٍ البحث...</div>';
 audienceSearchTimer=setTimeout(async()=>{
  const pattern='%'+q.replace(/[%_]/g,'')+'%';
  const [teams,players,matches]=await Promise.all([
   db.from('teams').select('id,name').eq('is_active',true).ilike('name',pattern).limit(5),
   db.from('players').select('id,full_name,team_id,team:teams(name)').eq('is_active',true).ilike('full_name',pattern).limit(5),
   db.from('matches').select('id,status,home_team:teams!matches_home_team_id_fkey(name),away_team:teams!matches_away_team_id_fkey(name)').in('status',['scheduled','live','completed']).limit(80)
  ]);
  if(run!==audienceSearchRun)return;
  const foundMatches=(matches.data||[]).filter(m=>((m.home_team?.name||'')+' '+(m.away_team?.name||'')).toLocaleLowerCase('ar').includes(q.toLocaleLowerCase('ar'))).slice(0,5);
  const rows=[...(teams.data||[]).map(t=>({type:'team',id:t.id,title:t.name,sub:'فريق'})),...(players.data||[]).map(p=>({type:'player',id:p.id,title:p.full_name,sub:'لاعب · '+(p.team?.name||'')})),...foundMatches.map(m=>({type:'match',id:m.id,title:(m.home_team?.name||'الفريق الأول')+' × '+(m.away_team?.name||'الفريق الثاني'),sub:m.status==='live'?'مباشرة':m.status==='completed'?'انتهت':'قادمة'}))];
  searchResults.innerHTML=rows.length?rows.map(x=>'<button type="button" data-search-type="'+x.type+'" data-search-id="'+esc(x.id)+'"><span>'+esc(x.title)+'</span><small>'+esc(x.sub)+'</small></button>').join(''):'<div class="empty">ما لقينا نتائج مطابقة.</div>';
 },280);
});
searchResults?.addEventListener('click',async e=>{
 const b=e.target.closest('button[data-search-type]');if(!b)return;
 const type=b.dataset.searchType,id=b.dataset.searchId;searchResults.hidden=true;searchInput.value='';
 if(type==='match'){location.href='/match.html?id='+encodeURIComponent(id);return}
 await navigateAudiencePage('teams');
 if(type==='team'){await showTeamDetail(id);return}
 const teamRow=(await db.from('players').select('team_id').eq('id',id).maybeSingle()).data;
 if(teamRow?.team_id){await showTeamDetail(teamRow.team_id);requestAnimationFrame(()=>document.getElementById('team-player-'+id)?.scrollIntoView({behavior:'smooth',block:'center'}));}
});

async function loadHomeNews(){
 const el=document.getElementById('home-news');
 if(!el)return;
 el.className='data-list';
 try{
  const {data,error}=await db.from('news').select('title,body,published_at').eq('status','published').order('published_at',{ascending:false}).limit(3);
  const current=document.getElementById('home-news');
  if(!current||current!==el)return;
  if(error)throw error;
  current.innerHTML=data?.length?data.map(n=>'<article class="data-item"><strong>'+esc(n.title)+'</strong><div class="data-meta">'+esc(n.body)+'</div></article>').join(''):empty('لا توجد أخبار منشورة حالياً.');
 }catch(error){
  const current=document.getElementById('home-news');
  if(current===el)current.textContent='تعذر تحميل الأخبار حالياً.';
  console.warn('Home news could not be loaded',error);
 }
}
let pageRenderId=0;
async function showPage(page){
 const renderId=++pageRenderId;
 const labels={league:'الدوري',teams:'الفرق واللاعبون',matches:'المباريات والنتائج',stats:'إحصائيات البطولة',archive:'أرشيف المواسم',notifications:'التنبيهات',news:'الأخبار والقرارات'};
 content.innerHTML='<section class="section"><h2>'+labels[page]+'</h2>'+empty('جارٍ تحميل البيانات...')+'</section>';
 let data=[],error=null,html='';
 if(page==='teams'){
  const [teamsResult,playersResult]=await Promise.all([
   db.from('teams').select('id,name,short_name,logo_path').eq('is_active',true).order('name'),
   db.from('players').select('full_name,position,shirt_number,team_id').eq('is_active',true).order('full_name')
  ]);
  data=teamsResult.data||[];error=teamsResult.error||playersResult.error;
  const players=playersResult.data||[];
  const playersByTeam=new Map();players.forEach(p=>{if(!playersByTeam.has(p.team_id))playersByTeam.set(p.team_id,[]);playersByTeam.get(p.team_id).push(p)});
  const totalPlayers=players.length;
  const teamCards=data.map((x,i)=>{
   const squad=playersByTeam.get(x.id)||[];
   const playerCards=squad.length?squad.map(p=>'<div class="squad-player"><span class="squad-number">'+(p.shirt_number!==null&&p.shirt_number!==undefined?'#'+esc(p.shirt_number):'—')+'</span><span class="squad-player-info"><b>'+esc(p.full_name)+'</b><small>'+esc(p.position||'المركز غير محدد')+'</small></span></div>').join(''):'<div class="squad-empty">لا يوجد لاعبون مسجلون لهذا الفريق حالياً.</div>';
   return '<article class="team-profile-card"><div class="team-profile-top"><div class="team-profile-mark">'+(x.logo_path?'<img src="'+esc(x.logo_path)+'" alt="شعار '+esc(x.name)+'" loading="lazy" decoding="async">':esc((x.short_name||x.name||'ف').trim().slice(0,2)))+'</div><div class="team-profile-title"><span>الفريق '+String(i+1).padStart(2,'0')+'</span><h3>'+esc(x.name)+'</h3><small>'+(x.short_name?esc(x.short_name):'فريق مشارك في منافسات اللجنة')+'</small></div><div class="team-player-count"><b>'+squad.length+'</b><small>لاعب</small></div></div><div class="team-id-actions"><button type="button" class="team-id-open" data-team-card-open="'+esc(x.id)+'" data-team-name="'+esc(x.name)+'" data-team-short="'+esc(x.short_name||'')+'" data-team-count="'+squad.length+'" data-team-code="AZ-Y-'+String(x.id).replace(/-/g,'').slice(-8).toUpperCase()+'" data-team-mark="'+esc((x.short_name||x.name||'ف').trim().slice(0,2))+'">✦ عرض البطاقة الرقمية</button><button type="button" class="team-id-open" data-open-team-page="'+esc(x.id)+'">صفحة الفريق ←</button></div><div class="team-squad-heading"><strong>قائمة اللاعبين</strong><span>'+squad.length+' لاعب مسجل</span></div><div class="team-squad-preview">اضغط «صفحة الفريق» لعرض اللاعبين والمباريات بالتفصيل.</div></article>';
  }).join('');
  html='<div class="teams-hub"><section class="teams-hero"><span class="teams-kicker">✦ دليل الفرق الرسمي</span><h3>الفرق واللاعبون</h3><p>تعرف على الفرق المشاركة وقوائم لاعبيها المسجلين في قاعدة بيانات اللجنة.</p><div class="teams-metrics"><div><b>'+data.length+'</b><span>فرق مشاركة</span></div><div><b>'+totalPlayers+'</b><span>لاعب مسجل</span></div><div><b>'+data.filter(t=>(playersByTeam.get(t.id)||[]).length>0).length+'</b><span>فرق لديها لاعبون</span></div></div></section><div class="teams-grid">'+(teamCards||'<div class="teams-empty"><span>🛡️</span><b>لا توجد فرق مسجلة حالياً</b><small>ستظهر الفرق هنا بعد إضافتها من لوحة إدارة اللجنة.</small></div>')+'</div></div><div class="team-id-modal" id="team-id-modal" role="dialog" aria-modal="true"><div class="team-id-dialog"><div class="team-id-close"><span>بطاقة الهوية الرقمية</span><button type="button" data-team-id-close>إغلاق ✕</button></div><div class="team-id-card" id="team-id-print-target"><div class="team-id-front"><div class="team-id-brand"><span>لجنة شباب الزبير الأولى</span><span>OFFICIAL TEAM ID</span></div><div class="team-id-mark" id="team-id-mark"><img src="/assets/committee-logo.jpg" alt="الشعار الرسمي للجنة"></div><div class="team-id-name" id="team-id-name"></div><div class="team-id-sub" id="team-id-sub"></div><div class="team-id-registry" id="team-id-registry">مسجل في سجل اللجنة الإلكتروني</div><div class="team-id-divider"></div><div class="team-id-data"><div><small>الرقم التعريفي</small><b id="team-id-code"></b></div><div><small>اللاعبون المسجلون</small><b id="team-id-count"></b></div></div><div class="team-id-footer"><span>AL-ZUBAIR FIRST YOUTH COMMITTEE<br>الهوية الرقمية للفريق</span><img class="team-id-qr" id="team-id-qr" alt="رمز QR لصفحة الفريق"></div></div></div><div class="team-id-tools"><button type="button" data-team-id-share>مشاركة البطاقة</button><button type="button" data-team-id-print>طباعة البطاقة</button></div></div></div>';
 }else if(page==='matches'){
  ({data,error}=await db.from('matches').select('id,kickoff_at,venue,round_number,home_score,away_score,status,notes,group:competition_groups(name),home_team:teams!matches_home_team_id_fkey(name,logo_path),away_team:teams!matches_away_team_id_fkey(name,logo_path),competition:competitions(name,format,status,season:seasons(name))').in('status',['scheduled','live','completed']).order('kickoff_at',{ascending:true}).limit(100));
  const matches=data||[];
  const todayKey=new Date().toLocaleDateString('en-CA');
  const matchDay=x=>{if(!x.kickoff_at)return '';const d=new Date(x.kickoff_at);return Number.isNaN(d.getTime())?'':d.toLocaleDateString('en-CA')};
  const todayCount=matches.filter(x=>matchDay(x)===todayKey).length;
  const liveCount=matches.filter(x=>x.status==='live').length;
  const doneCount=matches.filter(x=>x.status==='completed').length;
  const upcomingCount=matches.filter(x=>x.status==='scheduled').length;
  const dateLabel=x=>{if(!x.kickoff_at)return 'الموعد يحدد لاحقاً';const d=new Date(x.kickoff_at);return Number.isNaN(d.getTime())?'الموعد غير محدد':d.toLocaleString('ar-IQ',{dateStyle:'medium',timeStyle:'short'})};
  matches.sort((a,b)=>{const priority={live:0,scheduled:1,completed:2};const p=(priority[a.status]??3)-(priority[b.status]??3);if(p)return p;const ta=a.kickoff_at?new Date(a.kickoff_at).getTime():Infinity,tb=b.kickoff_at?new Date(b.kickoff_at).getTime():Infinity;return a.status==='completed'?tb-ta:ta-tb});
  const matchCards=matches.map(x=>{
   const home=x.home_team?.name||'الفريق الأول',away=x.away_team?.name||'الفريق الثاني';
   const state=x.status==='live'?'مباشرة':x.status==='completed'?'انتهت':'قادمة';
   const score=x.status==='scheduled'?'VS':(x.home_score??'–')+' : '+(x.away_score??'–');
   return '<article class="match-card match-card-pro" data-match-open="'+esc(x.id)+'" role="link" tabindex="0" aria-label="فتح تفاصيل المباراة" data-match-status="'+esc(x.status)+'" data-match-date="'+esc(matchDay(x))+'"><div class="match-pro-top"><span class="match-league">'+esc(x.competition?.name||'مباراة الدوري')+'</span><span class="match-state '+esc(x.status)+'">'+(x.status==='live'?'<i class="live-dot"></i>':'')+state+'</span></div><div class="match-round">'+(x.round_number?(x.competition?.format==='knockout'?'الدور ':'الجولة ')+esc(x.round_number):'مواجهة رسمية')+'</div><div class="match-score match-score-pro"><div class="match-team"><div class="team-mark">'+(x.home_team?.logo_path?'<img src="'+esc(x.home_team.logo_path)+'" alt="شعار '+esc(home)+'" loading="lazy" decoding="async">':esc(home.trim().slice(0,1)))+'</div><div class="team-name">'+esc(home)+'</div></div><div class="score-center"><div class="score-number">'+score+'</div><div class="match-vs">'+(x.status==='completed'?'النتيجة النهائية':x.status==='live'?'نتيجة مباشرة':'موعد المواجهة')+'</div></div><div class="match-team"><div class="team-mark">'+(x.away_team?.logo_path?'<img src="'+esc(x.away_team.logo_path)+'" alt="شعار '+esc(away)+'" loading="lazy" decoding="async">':esc(away.trim().slice(0,1)))+'</div><div class="team-name">'+esc(away)+'</div></div></div><div class="match-pro-bottom"><span>◷ '+esc(dateLabel(x))+'</span><span>⌖ '+esc(x.venue||'الملعب غير محدد')+'</span></div><details class="match-detail"><summary>عرض تفاصيل المواجهة</summary><div class="match-detail-grid"><span><b>البطولة</b>'+esc(x.competition?.name||'غير محدد')+'</span><span><b>الموسم</b>'+esc(x.competition?.season?.name||'غير محدد')+'</span><span><b>المجموعة</b>'+esc(x.group?.name||'غير محددة')+'</span><span><b>الجولة</b>'+esc(x.round_number||'غير محددة')+'</span><span><b>الموعد</b>'+esc(dateLabel(x))+'</span><span><b>الملعب</b>'+esc(x.venue||'غير محدد')+'</span></div>'+(x.notes?'<p class="match-detail-notes">'+esc(x.notes)+'</p>':'')+'</details></article>';
  }).join('');
  html='<div class="matches-hub"><section class="matches-hero"><div class="matches-hero-copy"><span class="matches-kicker">✦ مركز المباريات الرسمي</span><h3>المباريات والنتائج</h3><p>كل المواجهات في مكان واحد؛ تابع المباريات القادمة، المباشرة، والنتائج المعتمدة بتحديثات قاعدة بيانات اللجنة.</p></div><div class="matches-live-summary"><span class="matches-live-label"><i class="live-dot"></i> المباريات المباشرة</span><strong>'+liveCount+'</strong><small>مواجهة قيد اللعب</small></div><div class="matches-metrics"><div><b>'+matches.length+'</b><span>إجمالي المباريات</span></div><div><b>'+upcomingCount+'</b><span>قادمة</span></div><div><b>'+doneCount+'</b><span>مكتملة</span></div></div></section><div class="matches-toolbar"><div><strong>جدول المواجهات</strong><small>اختر حالة المباراة لعرض النتائج المطلوبة</small></div><button type="button" class="match-refresh" data-match-refresh>↻ تحديث المباريات</button><div class="match-filters"><button class="match-filter active" data-match-filter="all">الكل <b>'+matches.length+'</b></button><button class="match-filter" data-match-filter="today">اليوم <b>'+todayCount+'</b></button><button class="match-filter" data-match-filter="scheduled">قادمة <b>'+upcomingCount+'</b></button><button class="match-filter" data-match-filter="live">مباشرة <b>'+liveCount+'</b></button><button class="match-filter" data-match-filter="completed">انتهت <b>'+doneCount+'</b></button></div></div><div class="matches-grid">'+(matchCards||'<div class="matches-empty"><span>⚽</span><b>لا توجد مباريات حتى الآن</b><small>ستظهر هنا المواجهات بعد إضافتها واعتمادها من إدارة اللجنة.</small></div>')+'</div></div>';
 }else if(page==='stats'){
 const [mr,tr,gr,lr,er,pr]=await Promise.all([
  db.from('matches').select('id,home_score,away_score,home_team:teams!matches_home_team_id_fkey(id,name),away_team:teams!matches_away_team_id_fkey(id,name)').eq('status','completed').not('home_score','is',null).not('away_score','is',null),
  db.from('teams').select('id,name,logo_path').eq('is_active',true).order('name'),
  db.from('match_goals').select('match_id,scorer_player_id,assist_player_id,scorer:players!match_goals_scorer_player_id_fkey(id,full_name),assist:players!match_goals_assist_player_id_fkey(id,full_name)'),
  db.from('match_lineups').select('match_id,player_id,team_id'),
  db.from('match_events').select('match_id,event_type,player_id,team_id'),
  db.from('players').select('id,full_name,position,shirt_number,team_id').eq('is_active',true).order('full_name')
 ]);
 const statsErrors=[['المباريات',mr.error],['الفرق',tr.error],['أحداث الأهداف',gr.error],['التشكيلات',lr.error],['البطاقات',er.error],['اللاعبون',pr.error]].filter(x=>x[1]);
 const played=mr.data||[],clubs=tr.data||[],playedIds=new Set(played.map(m=>m.id)),events=(gr.data||[]).filter(g=>playedIds.has(g.match_id)),lineups=(lr.data||[]).filter(x=>playedIds.has(x.match_id)),discipline=(er.data||[]).filter(x=>playedIds.has(x.match_id)),players=pr.data||[];
 const table=clubs.map(t=>({id:t.id,name:t.name,logo_path:t.logo_path,p:0,gf:0,ga:0,w:0,d:0,l:0})),byId=new Map(table.map(t=>[t.id,t]));
 played.forEach(m=>{const h=byId.get(m.home_team?.id),a=byId.get(m.away_team?.id);if(!h||!a)return;h.p++;a.p++;h.gf+=m.home_score;h.ga+=m.away_score;a.gf+=m.away_score;a.ga+=m.home_score;if(m.home_score>m.away_score){h.w++;a.l++}else if(m.home_score<m.away_score){a.w++;h.l++}else{h.d++;a.d++}});
 const goals=played.reduce((n,m)=>n+m.home_score+m.away_score,0),attack=[...table].filter(t=>t.p).sort((a,b)=>b.gf-a.gf),defense=[...table].filter(t=>t.p).sort((a,b)=>a.ga-b.ga);
 const playerMap=new Map(players.map(p=>[p.id,{...p,apps:new Set(),goals:0,assists:0,yellow:0,red:0}]));
 lineups.forEach(x=>{const p=playerMap.get(x.player_id);if(p)p.apps.add(x.match_id)});
 events.forEach(g=>{const scorer=playerMap.get(g.scorer_player_id);if(scorer&&playedIds.has(g.match_id))scorer.goals++;const assist=playerMap.get(g.assist_player_id);if(assist&&playedIds.has(g.match_id))assist.assists++});
 discipline.forEach(e=>{const p=playerMap.get(e.player_id);if(!p)return;if(e.event_type==='yellow_card')p.yellow++;if(e.event_type==='red_card')p.red++});
 const playerRows=[...playerMap.values()].map(p=>({...p,apps:p.apps.size,cards:p.yellow+p.red,teamName:clubs.find(t=>t.id===p.team_id)?.name||'—'}));
 const rank=key=>playerRows.filter(p=>p[key]>0).sort((a,b)=>b[key]-a[key]||b.apps-a.apps||a.full_name.localeCompare(b.full_name,'ar'));
 const leaders=(arr,k)=>arr.length?arr.slice(0,5).map((t,i)=>'<div class="stat-rank-row"><span class="stat-rank">'+(i+1)+'</span><b>'+esc(t.name)+'</b><strong>'+t[k]+'</strong></div>').join(''):'<div class="archive-empty">لا توجد بيانات مسجلة بعد.</div>';
 const playerLeaders=(arr,key,label)=>arr.length?arr.slice(0,10).map((p,i)=>'<div class="stat-rank-row player-stat-row"><span class="stat-rank">'+(i+1)+'</span><span class="player-stat-identity"><b>'+esc(p.full_name)+'</b><small>'+esc(p.teamName)+' · '+esc(p.position||'مركز غير محدد')+'</small></span><strong>'+p[key]+' '+label+'</strong></div>').join(''):'<div class="archive-empty">لا توجد بيانات مسجلة بعد.</div>';
 const mostApps=rank('apps'),scorers=rank('goals'),assists=rank('assists'),yellowCards=rank('yellow'),redCards=rank('red');
 const playerTable=playerRows.filter(p=>p.apps||p.goals||p.assists||p.cards).sort((a,b)=>b.apps-a.apps||b.goals-a.goals||a.full_name.localeCompare(b.full_name,'ar'));
 html='<div class="stats-hub"><section class="stats-hero"><span class="matches-kicker">✦ لوحة الأرقام الرسمية</span><h3>إحصائيات البطولة واللاعبين</h3><p>أرقام الأداء تُحتسب من المباريات المكتملة فقط، والمشاركات من التشكيلات المسجلة، والأهداف والبطاقات من أحداث المباراة الموثقة.</p><div class="stats-metrics"><div><b>'+played.length+'</b><span>مباراة مكتملة</span></div><div><b>'+goals+'</b><span>أهداف حسب النتائج</span></div><div><b>'+events.length+'</b><span>أهداف موثقة بأسماء</span></div><div><b>'+clubs.length+'</b><span>فريق نشط</span></div></div></section><div class="stats-panels"><section class="stats-panel"><h3>ترتيب الهدافين</h3>'+playerLeaders(scorers,'goals','هدف')+'</section><section class="stats-panel"><h3>ترتيب صانعي الأهداف</h3>'+playerLeaders(assists,'assists','صناعة')+'</section><section class="stats-panel"><h3>الأكثر مشاركة</h3>'+playerLeaders(mostApps,'apps','مباراة')+'</section><section class="stats-panel"><h3>البطاقات الصفراء</h3>'+playerLeaders(yellowCards,'yellow','بطاقة')+'</section><section class="stats-panel"><h3>البطاقات الحمراء</h3>'+playerLeaders(redCards,'red','بطاقة')+'</section><section class="stats-panel"><h3>أقوى خط هجوم</h3>'+leaders(attack,'gf')+'</section><section class="stats-panel"><h3>أقوى خط دفاع</h3>'+leaders(defense,'ga')+'</section></div><section class="stats-panel"><h3>السجل الفردي للاعبين</h3><div class="stats-table-wrap"><table class="stats-table player-stats-table"><thead><tr><th>اللاعب</th><th>الفريق</th><th>المشاركات</th><th>الأهداف</th><th>الصناعة</th><th>🟨</th><th>🟥</th></tr></thead><tbody>'+(playerTable.map(p=>'<tr><td>'+esc(p.full_name)+'</td><td>'+esc(p.teamName)+'</td><td>'+p.apps+'</td><td>'+p.goals+'</td><td>'+p.assists+'</td><td>'+p.yellow+'</td><td>'+p.red+'</td></tr>').join('')||'<tr><td colspan="7">لا توجد بيانات فردية موثقة حالياً.</td></tr>')+'</tbody></table></div></section><section class="stats-panel"><h3>سجل أداء الفرق</h3><div class="stats-table-wrap"><table class="stats-table"><thead><tr><th>الفريق</th><th>لعب</th><th>فاز</th><th>تعادل</th><th>خسر</th><th>له</th><th>عليه</th><th>النقاط</th></tr></thead><tbody>'+([...table].sort((a,b)=>(b.w*3+b.d)-(a.w*3+a.d)||(b.gf-b.ga)-(a.gf-a.ga)).map(t=>'<tr><td><span class="stats-team-identity">'+(t.logo_path?'<img class="stats-team-logo" src="'+esc(t.logo_path)+'" alt="شعار '+esc(t.name)+'" loading="lazy">':'<span class="stats-team-logo-fallback">'+esc((t.name||'؟').trim().charAt(0))+'</span>')+'<b>'+esc(t.name)+'</b></span></td><td>'+t.p+'</td><td>'+t.w+'</td><td>'+t.d+'</td><td>'+t.l+'</td><td>'+t.gf+'</td><td>'+t.ga+'</td><td><b>'+(t.w*3+t.d)+'</b></td></tr>').join('')||'<tr><td colspan="8">لا توجد بيانات حالياً.</td></tr>')+'</tbody></table></div></section><p class="stats-footnote">تنبيه دقة: المشاركات تُحسب عند وجود اللاعب في تشكيلة مباراة مكتملة؛ الأهداف والصناعات والبطاقات تُحسب فقط إذا سُجلت بأسماء اللاعبين في أحداث المباراة. الأرقام غير المسجلة لا تُقدّر تلقائياً.</p>'+(statsErrors.length?'<section class="stats-panel"><h3>تفاصيل مشكلة التحميل</h3>'+statsErrors.map(x=>'<p class="stats-footnote"><b>'+esc(x[0])+':</b> '+esc(x[1].message||String(x[1]))+'</p>').join('')+'</section>':'')+'</div>';
}else if(page==='archive'){
 const [sr,cr]=await Promise.all([db.from('seasons').select('id,name,starts_on,ends_on').eq('status','completed').order('ends_on',{ascending:false}),db.from('competitions').select('id,name,season_id').eq('status','completed')]);
 error=sr.error||cr.error;const seasons=sr.data||[],comps=cr.data||[];
 html='<div class="archive-hub"><section class="archive-hero"><span class="matches-kicker">✦ ذاكرة المنافسات</span><h3>أرشيف المواسم</h3><p>المواسم والبطولات المعتمدة كمنتهية.</p><div class="stats-metrics"><div><b>'+seasons.length+'</b><span>موسم محفوظ</span></div><div><b>'+comps.length+'</b><span>بطولة منتهية</span></div></div></section>'+(seasons.length?seasons.map(x=>'<section class="archive-season"><div class="archive-season-head"><div><small>موسم مكتمل</small><h3>'+esc(x.name)+'</h3></div><span>'+esc(x.starts_on||'')+(x.ends_on?' — '+esc(x.ends_on):'')+'</span></div><div class="archive-competitions">'+(comps.filter(c=>c.season_id===x.id).map(c=>'<div class="archive-competition"><b>🏆 '+esc(c.name)+'</b><span>بطولة منتهية</span></div>').join('')||'<div class="archive-empty">لا توجد بطولة مكتملة مرتبطة بهذا الموسم.</div>')+'</div></section>').join(''):'<div class="archive-empty">لا توجد مواسم مكتملة حالياً. ستظهر بعد اعتماد الموسم كـ«مكتمل» من الإدارة.</div>')+'</div>';
 }else if(page==='notifications'){
 const enabled=localStorage.getItem('committeeNotificationsEnabled')==='1',supported='Notification' in window;
 html='<div class="notifications-hub"><section class="notifications-hero"><span class="matches-kicker">✦ تنبيهات اللجنة</span><h3>ابقَ على اطلاع</h3><p>إشعار عند نشر خبر أو اعتماد نتيجة، أثناء بقاء الموقع مفتوحاً.</p><div class="notification-status">'+(enabled&&supported&&Notification.permission==='granted'?'التنبيهات مفعّلة على هذا الجهاز':supported?'التنبيهات غير مفعّلة':'المتصفح لا يدعم إشعارات النظام')+'</div><button class="notification-enable" type="button" data-enable-notifications '+(enabled&&supported&&Notification.permission==='granted'?'disabled':'')+'>'+(enabled&&supported&&Notification.permission==='granted'?'التنبيهات مفعّلة':'تفعيل التنبيهات على هذا الجهاز')+'</button><small>الإشعارات عند إغلاق الموقع تحتاج إعداد خدمة Push مستقلة.</small>'+(enabled?'<button class="notification-disable" type="button" data-disable-notifications>إيقاف التنبيهات على هذا الجهاز</button>':'')+'</section></div>';
 }else if(page==='news'){
  const [n,d]=await Promise.all([db.from('news').select('title,body,published_at').eq('status','published').order('published_at',{ascending:false}),db.from('official_decisions').select('title,body,decision_number,issued_on').eq('status','published').order('issued_on',{ascending:false})]);
  error=n.error||d.error;
  const items=[...(n.data||[]).map(x=>({...x,kind:'خبر'})),...(d.data||[]).map(x=>({...x,kind:'قرار رسمي'}))];
  html=items.length?items.map(x=>'<article class="data-item"><strong>'+esc(x.kind)+': '+esc(x.title)+'</strong><div class="data-meta">'+esc(x.body)+'</div></article>').join(''):empty('لا توجد أخبار أو قرارات منشورة حالياً.');
 }else if(page==='league'){
  const [competitionsResult,groupsResult,entriesResult,teamsResult,matchesResult]=await Promise.all([
   db.from('competitions').select('id,name,status,format,season:seasons(name)').in('status',['active','completed']).order('created_at',{ascending:false}),
   db.from('competition_groups').select('id,competition_id,name,group_order'),
   db.from('competition_teams').select('competition_id,group_id,team_id'),
   db.from('teams').select('id,name,logo_path'),
   db.from('matches').select('competition_id,group_id,home_team_id,away_team_id,home_score,away_score,status,is_final').eq('status','completed')
  ]);
  error=competitionsResult.error||groupsResult.error||entriesResult.error||teamsResult.error||matchesResult.error;
  data=competitionsResult.data||[];
  const groups=groupsResult.data||[],entries=entriesResult.data||[],teams=teamsResult.data||[],played=matchesResult.data||[];
  const teamsById=new Map(teams.map(team=>[team.id,team]));
  const makeTable=(competition,group)=>{
   const clubs=entries.filter(e=>e.competition_id===competition.id&&e.group_id===group.id&&teamsById.has(e.team_id)).map(e=>teamsById.get(e.team_id));
   const stats=clubs.map(team=>({id:team.id,name:team.name,logo_path:team.logo_path||null,p:0,w:0,d:0,l:0,gf:0,ga:0,pts:0}));
   const byId=new Map(stats.map(s=>[s.id,s]));
   played.filter(m=>m.competition_id===competition.id&&m.group_id===group.id&&!m.is_final&&m.home_score!==null&&m.away_score!==null).forEach(m=>{
    const h=byId.get(m.home_team_id),a=byId.get(m.away_team_id);if(!h||!a)return;
    h.p++;a.p++;h.gf+=m.home_score;h.ga+=m.away_score;a.gf+=m.away_score;a.ga+=m.home_score;
    if(m.home_score>m.away_score){h.w++;a.l++;h.pts+=3}else if(m.home_score<m.away_score){a.w++;h.l++;a.pts+=3}else{h.d++;a.d++;h.pts++;a.pts++}
   });
   stats.forEach(s=>{s.gd=s.gf-s.ga;s.ppg=s.p?(s.pts/s.p).toFixed(2):'—'});
   stats.sort((a,b)=>b.pts-a.pts||b.gd-a.gd||b.gf-a.gf||a.name.localeCompare(b.name,'ar'));
   const totalPlayed=stats.reduce((n,s)=>n+s.p,0)/2;
   const rows=stats.length?stats.map((s,i)=>'<tr class="'+(i===0?'leader qualify ':i<3?'podium ':'')+'"><td><div class="standing-team"><span class="standing-rank">'+(i+1)+'</span><span class="standing-team-mark" aria-hidden="true">'+esc(s.name.trim().slice(0,1))+'</span><span class="standing-team-name"><span class="standing-team-identity">'+(s.logo_path?'<img class="standing-team-logo" src="'+String(s.logo_path).replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;')+'" alt="" loading="lazy" onerror="this.style.display=\'none\'"> ':'')+'<span>'+esc(s.name)+'</span></span>'+(i===0?'<small class="standing-qualify">● متأهل افتراضياً للنهائي</small>':'')+'</span></div></td><td>'+s.p+'</td><td>'+s.w+'</td><td>'+s.d+'</td><td>'+s.l+'</td><td>'+s.gf+'</td><td>'+s.ga+'</td><td>'+(s.gd>0?'+':'')+s.gd+'</td><td>'+s.ppg+'</td><td class="standing-pts">'+s.pts+'</td></tr>').join(''):'<tr><td colspan="10">لم تتم إضافة فرق لهذه المجموعة بعد.</td></tr>';
   return '<div class="standings-wrap"><div class="standings-scroll"><table class="standings-table"><thead><tr><th>النادي</th><th>لعب</th><th>فوز</th><th>تعادل</th><th>خسارة</th><th>له</th><th>عليه</th><th>الفارق</th><th>ن/م</th><th>النقاط</th></tr></thead><tbody>'+rows+'</tbody></table></div><div class="group-foot"><span><strong>'+stats.length+' / 8</strong> فرق مشاركة</span><span><strong>'+totalPlayed+'</strong> مباراة مكتملة</span><span>ن/م = نقاط لكل مباراة</span></div></div>';
  };
  const leagueGroups=groups.filter(g=>data.some(c=>c.id===g.competition_id));
  const totalClubs=entries.filter(e=>data.some(c=>c.id===e.competition_id)).length;
  const totalPlayed=played.filter(m=>data.some(c=>c.id===m.competition_id)&&!m.is_final&&m.home_score!==null&&m.away_score!==null).length;
  const competitionCards = data.map(x => {
   const isKnockout = x.format === 'knockout';
   const participants = entries.filter(e => e.competition_id === x.id)
    .map(e => teamsById.get(e.team_id)).filter(Boolean)
    .map(t => '<span class="group-chip">' + esc(t.name) + '</span>').join('');
   const groupsHtml = groups.filter(g => g.competition_id === x.id)
    .sort((a,b) => a.group_order - b.group_order)
    .map((g,i) => '<section class="group-panel"><div class="group-panel-head"><div class="group-panel-name"><span class="group-symbol">' + (i===0?'A':'B') + '</span>' + esc(g.name) + '</div><span class="group-count">' + entries.filter(e => e.competition_id===x.id && e.group_id===g.id).length + ' / 8 فرق</span></div>' + makeTable(x,g) + '</section>')
    .join('');
   const formatHtml = isKnockout
    ? '<div class="group-panel"><div class="group-panel-head"><div class="group-panel-name">الفرق المشاركة</div><span class="group-count">' + entries.filter(e => e.competition_id===x.id).length + ' فرق</span></div><div class="competition-groups">' + participants + '</div><p class="qualify-note">تُحسم البطولة بنظام خروج المغلوب، وتُعرض المواجهات بعد إجراء القرعة.</p></div>'
    : groupsHtml;
   const finalHtml = isKnockout ? '' : '<div class="league-qualify"><span class="league-trophy">🏆</span><div><b>طريق النهائي</b><br>متصدر المجموعة الأولى يواجه متصدر المجموعة الثانية في المباراة النهائية لتحديد بطل الدوري.</div></div>';
   return '<section class="league-competition"><div class="league-comp-top"><div><div class="league-comp-title">' + esc(x.name) + '</div><div class="league-season-label">' + esc(x.season?.name || 'الموسم الحالي') + '</div><div class="league-season-label">نظام البطولة: ' + (isKnockout ? 'خروج المغلوب — الخاسر يخرج' : 'دوري — مجموعتان ونهائي') + '</div></div><span class="league-active-pill">' + (x.status==='active' ? 'بطولة مستمرة' : 'بطولة منتهية') + '</span></div>' + formatHtml + finalHtml + '</section>';
  }).join('');
  html = data.length
   ? '<div class="league-shell"><section class="league-hero"><span class="league-kicker">✦ منصة المنافسات الرسمية</span><h3>دوري لجنة شباب الزبير الأولى</h3><p>تابع ترتيب الفرق، نتائج المواجهات، والطريق نحو المباراة النهائية. يتم تحديث جدول الترتيب تلقائياً بعد اعتماد نتائج المباريات.</p><div class="league-stats"><div class="league-stat"><b>' + data.length + '</b><span>بطولات نشطة / معروضة</span></div><div class="league-stat"><b>' + totalClubs + '</b><span>فريق مسجل</span></div><div class="league-stat"><b>' + totalPlayed + '</b><span>مباراة مكتملة</span></div></div></section>' + competitionCards + '</div>'
   : empty('لا توجد بطولة منشورة حالياً.');
 }
 if(renderId!==pageRenderId)return;
 content.innerHTML='<section class="section"><h2>'+labels[page]+'</h2><div class="data-list">'+(error?empty('تعذر تحميل البيانات. يرجى مراجعة إعدادات قاعدة البيانات.'):html)+'</div></section>';
 if(page==='notifications'){content.querySelector('[data-enable-notifications]')?.addEventListener('click',async()=>{if(!('Notification'in window)){alert('المتصفح لا يدعم الإشعارات.');return}const p=await Notification.requestPermission();if(p==='granted'){localStorage.setItem('committeeNotificationsEnabled','1');await seedNotificationBaseline();showPage('notifications')}else alert('لم يتم منح إذن الإشعارات.')});content.querySelector('[data-disable-notifications]')?.addEventListener('click',()=>{localStorage.removeItem('committeeNotificationsEnabled');showPage('notifications')})}
 if(page==='matches'){
  const refresh=content.querySelector('[data-match-refresh]');
  refresh?.addEventListener('click',()=>showPage('matches'));
  const filters=content.querySelectorAll('[data-match-filter]');
  const cards=content.querySelectorAll('[data-match-status]');
  cards.forEach(card=>{card.style.cursor='pointer';card.addEventListener('click',e=>{if(e.target.closest('details'))return;location.href='/match.html?id='+encodeURIComponent(card.dataset.matchOpen)});card.addEventListener('keydown',e=>{if((e.key==='Enter'||e.key===' ')&&!e.target.closest('details')){e.preventDefault();location.href='/match.html?id='+encodeURIComponent(card.dataset.matchOpen)}})});
  filters.forEach(button=>button.addEventListener('click',()=>{
   filters.forEach(item=>item.classList.toggle('active',item===button));
   const chosen=button.dataset.matchFilter;
   cards.forEach(card=>{card.hidden=chosen==='all'?false:chosen==='today'?card.dataset.matchDate!==todayKey:card.dataset.matchStatus!==chosen});
  }));
 }
}

async function showPlayerDetail(playerId,teamId){
 const [{data:player,error:playerError},{data:team},{data:goals},{data:apps},{data:cards}]=await Promise.all([
  db.from('players').select('id,full_name,position,shirt_number,team_id').eq('id',playerId).maybeSingle(),
  db.from('teams').select('id,name,logo_path').eq('id',teamId).maybeSingle(),
  db.from('match_goals').select('id,scorer_player_id,assist_player_id').eq('team_id',teamId),
  db.from('match_lineups').select('match_id').eq('player_id',playerId),
  db.from('match_events').select('event_type').eq('team_id',teamId).eq('player_id',playerId)
 ]);
 if(playerError||!player){content.innerHTML='<section class="section">'+empty('تعذر تحميل ملف اللاعب.')+'<button type="button" class="match-refresh" data-player-back="'+esc(teamId)+'">العودة إلى الفريق</button></section>';return}
 const goalCount=(goals||[]).filter(g=>g.scorer_player_id===playerId).length;
 const assistCount=(goals||[]).filter(g=>g.assist_player_id===playerId).length;
 const yellow=(cards||[]).filter(c=>c.event_type==='yellow_card').length,red=(cards||[]).filter(c=>c.event_type==='red_card').length;
 const initials=(player.full_name||'لاعب').trim().split(/\\s+/).slice(0,2).map(x=>x[0]||'').join('');
 const playerUrl=location.origin+'/?page=teams&team='+encodeURIComponent(teamId)+'&player='+encodeURIComponent(playerId);
 content.innerHTML='<div class="player-detail-page"><div class="player-detail-actions"><button type="button" data-player-back="'+esc(teamId)+'">← العودة إلى الفريق</button></div><section class="player-id-card"><div class="player-id-card-main"><div class="player-id-card-avatar">'+esc(initials)+'</div><div><span style="color:#f5d994;font-size:9px">DIGITAL PLAYER ID</span><h3>'+esc(player.full_name)+'</h3><p>'+esc(team?.name||'فريق غير محدد')+' · '+esc(player.position||'المركز غير محدد')+' · #'+esc(player.shirt_number??'—')+'</p><div class="player-id-card-code">AZ-P-'+String(player.id).replace(/-/g,'').slice(-8).toUpperCase()+'</div></div></div><img class="player-id-card-qr" data-local-qr="'+esc(playerUrl)+'" alt="رمز QR لملف اللاعب"><div class="player-id-card-foot"><span>لجنة شباب الزبير الأولى</span><span>PLAYER VERIFIED RECORD</span></div></section><div class="player-id-card-actions"><button type="button" data-player-share>مشاركة الهوية الرقمية ↗</button><button type="button" data-player-copy>نسخ رابط اللاعب</button></div><div class="player-detail-metrics"><div><b>'+(player.shirt_number??'—')+'</b><span>رقم القميص</span></div><div><b>'+(apps||[]).length+'</b><span>مشاركة مسجلة</span></div><div><b>'+goalCount+'</b><span>أهداف</span></div><div><b>'+assistCount+'</b><span>صناعة أهداف</span></div><div><b>'+yellow+'</b><span>بطاقات صفراء</span></div><div><b>'+red+'</b><span>بطاقات حمراء</span></div></div><section class="section"><h2>بيانات اللاعب</h2><div class="team-performance-line"><span>الاسم الكامل</span><b>'+esc(player.full_name)+'</b></div><div class="team-performance-line"><span>الفريق</span><b>'+esc(team?.name||'—')+'</b></div><div class="team-performance-line"><span>المركز</span><b>'+esc(player.position||'غير محدد')+'</b></div><div class="team-performance-line"><span>الرقم التعريفي</span><b>AZ-P-'+String(player.id).replace(/-/g,'').slice(-8).toUpperCase()+'</b></div></section><p class="stats-footnote">الإحصائيات مبنية على السجلات المتوفرة في قاعدة بيانات اللجنة، وقد لا تشمل مباريات لم تُسجّل أحداثها أو تشكيلاتها.</p></div>';
const playerQr=content.querySelector('[data-local-qr]');if(playerQr)renderLocalQr(playerQr,playerUrl);
 history.replaceState({},'','/?page=teams&team='+encodeURIComponent(teamId)+'&player='+encodeURIComponent(playerId));
}
async function showTeamDetail(teamId){
 const [{data:team,error:teamError},{data:players,error:playersError},{data:matches,error:matchesError},{data:goals,error:goalsError},{data:events,error:eventsError}]=await Promise.all([
  db.from('teams').select('id,name,short_name,logo_path,founded_year').eq('id',teamId).maybeSingle(),
  db.from('players').select('id,full_name,position,shirt_number,team_id').eq('team_id',teamId).eq('is_active',true).order('full_name'),
  db.from('matches').select('id,kickoff_at,venue,home_score,away_score,status,home_team_id,away_team_id,home_team:teams!matches_home_team_id_fkey(name),away_team:teams!matches_away_team_id_fkey(name),competition:competitions(name)').or('home_team_id.eq.'+teamId+',away_team_id.eq.'+teamId).in('status',['scheduled','live','completed']).order('kickoff_at',{ascending:false}).limit(50),
  db.from('match_goals').select('id,match_id,team_id,scorer_player_id,assist_player_id,minute,scorer:players!match_goals_scorer_player_id_fkey(full_name),assist:players!match_goals_assist_player_id_fkey(full_name)').eq('team_id',teamId),
  db.from('match_events').select('id,match_id,event_type,team_id,player_id,minute,player:players!match_events_player_id_fkey(full_name)').eq('team_id',teamId)
 ]);
 if(teamError||!team){content.innerHTML='<section class="section">'+empty('تعذر تحميل صفحة الفريق.')+'<button type="button" class="match-refresh" data-team-back>العودة إلى الفرق</button></section>';return}
 const squad=players||[],allMatches=matches||[],played=allMatches.filter(m=>m.status==='completed'&&m.home_score!==null&&m.away_score!==null);
 const wins=played.filter(m=>(m.home_team_id===teamId&&m.home_score>m.away_score)||(m.away_team_id===teamId&&m.away_score>m.home_score)).length;
 const draws=played.filter(m=>m.home_score===m.away_score).length,losses=played.length-wins-draws;
 const scored=played.reduce((n,m)=>n+(m.home_team_id===teamId?m.home_score:m.away_score),0),conceded=played.reduce((n,m)=>n+(m.home_team_id===teamId?m.away_score:m.home_score),0);
 const cleanSheets=played.filter(m=>(m.home_team_id===teamId?m.away_score:m.home_score)===0).length;
 const teamGoals=goals||[],teamEvents=events||[],scorerCounts=new Map(),assistCounts=new Map();
 teamGoals.forEach(g=>{if(g.scorer_player_id)scorerCounts.set(g.scorer_player_id,(scorerCounts.get(g.scorer_player_id)||0)+1);if(g.assist_player_id)assistCounts.set(g.assist_player_id,(assistCounts.get(g.assist_player_id)||0)+1)});
 const positionCounts=new Map();squad.forEach(p=>{const pos=p.position||'غير محدد';positionCounts.set(pos,(positionCounts.get(pos)||0)+1)});
 const positionSummary=[...positionCounts].sort((a,b)=>b[1]-a[1]).map(([pos,count])=>'<span class="team-position-chip">'+esc(pos)+' <b>'+count+'</b></span>').join('');
 const playerRows=squad.map(p=>'<button type="button" class="squad-player team-detail-player" id="team-player-'+esc(p.id)+'" data-player-profile="'+esc(p.id)+'" data-player-team="'+esc(teamId)+'"><span class="squad-number">'+(p.shirt_number?'#'+esc(p.shirt_number):'—')+'</span><span class="squad-player-info"><b>'+esc(p.full_name)+'</b><small>'+esc(p.position||'المركز غير محدد')+'</small></span><span class="team-player-contribution"><b>'+(scorerCounts.get(p.id)||0)+'</b><small>هدف</small><b>'+(assistCounts.get(p.id)||0)+'</b><small>صناعة</small></span></button>').join('');
 const lastFive=played.slice(0,5).map(m=>{const isHome=m.home_team_id===teamId,forGoals=isHome?m.home_score:m.away_score,against=isHome?m.away_score:m.home_score;return '<span class="team-form-result '+(forGoals>against?'win':forGoals<against?'loss':'draw')+'" title="'+forGoals+' - '+against+'">'+(forGoals>against?'ف':forGoals<against?'خ':'ت')+'</span>'}).join('');
 const matchRows=allMatches.map(m=>'<button type="button" class="team-match-row" data-team-match="'+esc(m.id)+'"><span><b>'+esc(m.home_team?.name||'الفريق الأول')+' × '+esc(m.away_team?.name||'الفريق الثاني')+'</b><small>'+esc(m.competition?.name||'مباراة')+' · '+(m.kickoff_at?new Date(m.kickoff_at).toLocaleDateString('ar-IQ'):'موعد غير محدد')+(m.venue?' · '+esc(m.venue):'')+'</small></span><strong>'+(m.status==='scheduled'?'قادمة':m.status==='live'?'مباشرة':(m.home_score??'–')+' - '+(m.away_score??'–'))+'</strong></button>').join('');
 const goalLeaders=[...scorerCounts].map(([id,count])=>({id,count,name:squad.find(p=>p.id===id)?.full_name||teamGoals.find(g=>g.scorer_player_id===id)?.scorer?.full_name||'لاعب'})).sort((a,b)=>b.count-a.count).slice(0,5);
 const leaderRows=goalLeaders.map((p,i)=>'<div class="team-leader-row"><span>'+(i+1)+'</span><b>'+esc(p.name)+'</b><strong>'+p.count+' هدف</strong></div>').join('');
 content.innerHTML='<div class="team-detail-page"><button type="button" class="match-refresh" data-team-back>← العودة إلى جميع الفرق</button><section class="team-detail-hero"><div class="team-detail-logo">'+(team.logo_path?'<img src="'+esc(team.logo_path)+'" alt="شعار '+esc(team.name)+'">':'🛡️')+'</div><div><span>ملف الفريق الرسمي</span><h2>'+esc(team.name)+'</h2><p>'+esc(team.short_name||'فريق مشارك في منافسات لجنة شباب الزبير الأولى')+(team.founded_year?' · تأسس '+esc(team.founded_year):'')+'</p></div></section><div class="team-detail-stats"><div><b>'+squad.length+'</b><span>لاعب مسجل</span></div><div><b>'+played.length+'</b><span>مباراة مكتملة</span></div><div><b>'+wins+'</b><span>فوز</span></div><div><b>'+draws+'</b><span>تعادل</span></div><div><b>'+losses+'</b><span>خسارة</span></div><div><b>'+scored+'</b><span>هدف له</span></div><div><b>'+conceded+'</b><span>هدف عليه</span></div><div><b>'+cleanSheets+'</b><span>شباك نظيفة</span></div></div><section class="section team-detail-performance"><h2>مؤشر أداء الفريق</h2><div class="team-performance-line"><span>آخر النتائج</span><div class="team-form-strip">'+(lastFive||'<small>لا توجد نتائج مكتملة</small>')+'</div></div><div class="team-performance-line"><span>توزيع اللاعبين حسب المركز</span><div class="team-position-list">'+(positionSummary||'<small>لا توجد بيانات</small>')+'</div></div><div class="team-performance-line"><span>نسبة الفوز</span><b>'+(played.length?Math.round(wins/played.length*100):0)+'%</b></div></section><section class="section"><h2>قائمة اللاعبين <small class="team-section-count">'+squad.length+' لاعب</small></h2><div class="team-detail-squad">'+(squad.length?playerRows:empty('لا يوجد لاعبون مسجلون لهذا الفريق حالياً.'))+'</div></section><section class="section"><h2>أبرز الهدافين</h2><div class="team-detail-squad">'+(leaderRows||empty('لا توجد أهداف مسجلة بأسماء لاعبين لهذا الفريق.'))+'</div></section><section class="section"><h2>سجل الانضباط</h2><div class="team-detail-squad">'+(eventsError?empty('تعذر تحميل سجل البطاقات.'):teamEvents.filter(e=>e.event_type==='yellow_card'||e.event_type==='red_card').length?teamEvents.filter(e=>e.event_type==='yellow_card'||e.event_type==='red_card').map(e=>'<div class="team-leader-row"><span>'+(e.event_type==='red_card'?'🟥':'🟨')+'</span><b>'+esc(e.player?.full_name||'لاعب')+'</b><strong>'+(e.event_type==='red_card'?'حمراء':'صفراء')+(e.minute?' · '+e.minute+'′':'')+'</strong></div>').join(''):empty('لا توجد بطاقات مسجلة لهذا الفريق.'))+'</div></section><section class="section"><h2>مباريات ونتائج الفريق</h2><div class="team-detail-matches">'+(matchesError?empty('تعذر تحميل المباريات: '+esc(matchesError.message)):matchRows||empty('لا توجد مباريات مسجلة لهذا الفريق بعد.'))+'</div></section>'+(goalsError?'<p class="stats-footnote">تعذر تحميل إحصائيات الأهداف: '+esc(goalsError.message)+'</p>':'')+'</div>';
 history.replaceState({},'', '/?page=teams&team='+encodeURIComponent(teamId));
}
function navigateAudiencePage(page){
 document.querySelectorAll('#nav button[data-page]').forEach(x=>x.classList.toggle('active',x.dataset.page===page));
 document.querySelectorAll('#mobile-dock button[data-dock-page]').forEach(x=>{const active=x.dataset.dockPage===page;x.classList.toggle('active',active);if(active)x.setAttribute('aria-current','page');else x.removeAttribute('aria-current')});
 if(page==='home'){pageRenderId++;content.innerHTML=homePageMarkup;history.replaceState({},'','/');loadHomeNews();return Promise.resolve()}
 return showPage(page);
}
document.getElementById('nav').addEventListener('click',e=>{const b=e.target.closest('button[data-page]');if(b)navigateAudiencePage(b.dataset.page)});
document.getElementById('mobile-dock').addEventListener('click',e=>{const b=e.target.closest('button[data-dock-page]');if(b)navigateAudiencePage(b.dataset.dockPage)});
content.addEventListener('click',async e=>{
 if(e.target.closest('[data-player-share]')||e.target.closest('[data-player-copy]')){const url=location.href,name=content.querySelector('.player-id-card h3')?.textContent||'اللاعب';if(e.target.closest('[data-player-share]')&&navigator.share){try{await navigator.share({title:'الهوية الرقمية - '+name,text:'ملف اللاعب الرسمي في لجنة شباب الزبير الأولى',url})}catch(err){if(err.name!=='AbortError')alert('تعذرت المشاركة من هذا الجهاز.')}}else{try{await navigator.clipboard.writeText(url);alert('تم نسخ رابط ملف اللاعب.')}catch(err){alert('تعذر نسخ الرابط من هذا المتصفح.')}}return}
 const playerProfile=e.target.closest('[data-player-profile]');
 if(playerProfile){await showPlayerDetail(playerProfile.dataset.playerProfile,playerProfile.dataset.playerTeam);return}
 const playerBack=e.target.closest('[data-player-back]');
 if(playerBack){await showTeamDetail(playerBack.dataset.playerBack);return}
 const teamPage=e.target.closest('[data-open-team-page]');
 if(teamPage){await showTeamDetail(teamPage.dataset.openTeamPage);return}
 if(e.target.closest('[data-team-back]')){history.replaceState({},'','/?page=teams');navigateAudiencePage('teams');return}
 const teamMatch=e.target.closest('[data-team-match]');
 if(teamMatch){location.href='/match.html?id='+encodeURIComponent(teamMatch.dataset.teamMatch);return}
 const opener=e.target.closest('[data-team-card-open]');
 if(opener){const modal=document.getElementById('team-id-modal');if(!modal)return;const id=opener.dataset.teamCardOpen;
 document.getElementById('team-id-name').textContent=opener.dataset.teamName||'';document.getElementById('team-id-sub').textContent=opener.dataset.teamShort||'فريق مشارك في منافسات اللجنة';document.getElementById('team-id-code').textContent=opener.dataset.teamCode||'';document.getElementById('team-id-count').textContent=(opener.dataset.teamCount||'0')+' لاعب';const teamLogo=opener.closest('.team-profile-card')?.querySelector('.team-profile-mark img')?.src;document.getElementById('team-id-mark').innerHTML=teamLogo?'<img src="'+esc(teamLogo)+'" alt="شعار الفريق">':'<img src="/assets/committee-logo.jpg" alt="الشعار الرسمي للجنة">';
 const link=location.origin+'/?page=teams&team='+encodeURIComponent(id);renderLocalQr(document.getElementById('team-id-qr'),link);modal.dataset.teamUrl=link;modal.dataset.teamName=opener.dataset.teamName||'';modal.classList.add('open');return}
 if(e.target.closest('[data-team-id-close]')||e.target.id==='team-id-modal'){document.getElementById('team-id-modal')?.classList.remove('open');return}
 if(e.target.closest('[data-team-id-share]')){const modal=document.getElementById('team-id-modal'),url=modal?.dataset.teamUrl||location.href,name=modal?.dataset.teamName||'الفريق';if(navigator.share){try{await navigator.share({title:'بطاقة '+name,text:'بطاقة الهوية الرقمية للفريق '+name+' — لجنة شباب الزبير الأولى',url})}catch(err){if(err.name!=='AbortError')alert('تعذرت المشاركة من هذا الجهاز.')}}else{try{await navigator.clipboard.writeText(url);alert('تم نسخ رابط بطاقة الفريق.')}catch(err){alert('المشاركة غير مدعومة في هذا المتصفح.')}}return}
 if(e.target.closest('[data-team-id-print]')){document.body.classList.add('team-id-print');window.print();document.body.classList.remove('team-id-print');return}
 const tile=e.target.closest('[data-home-page]');if(!tile)return;const page=tile.dataset.homePage;navigateAudiencePage(page)
});
content.addEventListener('keydown',e=>{if((e.key==='Enter'||e.key===' ')&&e.target.matches('[data-home-page]')){e.preventDefault();e.target.click()}});
const startupParams=new URLSearchParams(location.search);if(startupParams.get('page')==='teams'||startupParams.get('team')){const teamNav=document.querySelector('#nav button[data-page="teams"]');if(teamNav){navigateAudiencePage('teams').then(async()=>{const target=startupParams.get('team'),playerId=startupParams.get('player');if(target){await showTeamDetail(target);if(playerId)await showPlayerDetail(playerId,target)}})}}
async function checkDatabaseConnection(attempt=1){
 connection.textContent=attempt===1?'جارٍ الاتصال بقاعدة بيانات اللجنة...':'إعادة محاولة الاتصال ('+attempt+'/3)...';
 connection.className='status';
 try{
  const result=await Promise.race([
   db.from('teams').select('id').limit(1),
   new Promise((_,reject)=>setTimeout(()=>reject(new Error('انتهت مهلة الاتصال بقاعدة البيانات')),7000))
  ]);
  if(result.error)throw result.error;
  connection.textContent='متصل بقاعدة بيانات اللجنة';
  connection.className='status ok';
  clearTimeout(window.__committeeLoaderWatchdog);
  clearTimeout(window.__committeeLoaderFallback);
  document.getElementById('committee-loader')?.classList.add('is-hidden');
  loadHomeNews();
 }catch(e){
  const message=String(e?.message||e||'خطأ غير معروف');
  const transient=e instanceof TypeError||/fetch|network|timeout|temporar|502|503|504/i.test(message);
  if(attempt<2&&transient){
   await new Promise(resolve=>setTimeout(resolve,700*attempt));
   return checkDatabaseConnection(attempt+1);
  }
  const detail=/Failed to fetch|fetch failed|NetworkError/i.test(message)?'تعذر الوصول إلى خادم Supabase من هذا الاتصال. افحص الشبكة أو مانع المحتوى.':/JWT|API key|apikey|unauthorized/i.test(message)?'مفتاح API مرفوض أو غير صالح.':/permission|row-level security|42501/i.test(message)?'رفضت صلاحيات القراءة في قاعدة البيانات.':message.slice(0,180);
  connection.className='status bad';
  clearTimeout(window.__committeeLoaderWatchdog);
  clearTimeout(window.__committeeLoaderFallback);
  document.getElementById('committee-loader')?.classList.add('is-hidden');
  connection.innerHTML='<span>تعذر الاتصال بقاعدة البيانات: '+esc(detail)+'</span> <button type="button" id="retry-database" style="margin-inline-start:8px;padding:5px 10px;border:1px solid currentColor;border-radius:8px;background:transparent;color:inherit;cursor:pointer">إعادة المحاولة</button>';
  document.getElementById('home-news').textContent='لا يمكن تحميل الأخبار حالياً. أعد المحاولة بعد استعادة الاتصال.';
  document.getElementById('retry-database')?.addEventListener('click',()=>checkDatabaseConnection(1),{once:true});
  console.error('Database connection check failed',e);
 }
}
window.__committeeLoaderWatchdog=setTimeout(function(){
 const loader=document.getElementById('committee-loader');
 if(loader&&!loader.classList.contains('is-hidden')){
  loader.classList.add('is-hidden');
  const status=document.getElementById('connection');
  if(status){status.className='status bad';status.textContent='تأخر الاتصال بالخدمات. أعد المحاولة من الزر أو حدّث الصفحة.';}
 }
},30000);
checkDatabaseConnection();
