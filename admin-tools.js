/* ══════════════════════════════════════════════════════════════
   이로토모 관리자 기능 — 2026-10-02 index.html 에서 분리
   일반 방문자는 이 파일을 받지 않습니다(첫 화면을 가볍게 하려고).
   관리자 진입(주소 끝 #irotomo-admin, 푸터 모임 이름 5번 탭, PC 는 Shift+클릭) 때 index.html 이 받아서
   큰 스크립트 함수 안의 adminEval 에서 eval 로 실행합니다. 그래서 index.html 쪽 변수
   (API, SCHED, CLOSED, ADMIN, editing, DEFAULTS, readEl, langOf 등)를 그대로 함께 씁니다.
   이 파일만 따로 열거나 <script src> 로 넣으면 동작하지 않습니다. 고친 뒤에는 index.html 과 함께 올립니다.
   ══════════════════════════════════════════════════════════════ */
  function apiPost(payload){
    var ctrl = typeof AbortController === 'function' ? new AbortController() : null;
    var timer = ctrl ? setTimeout(function(){ ctrl.abort(); }, 20000) : null;
    return fetch(API, {
      method:'POST', credentials:'include',
      headers:{'Content-Type':'text/plain;charset=utf-8'},
      body: JSON.stringify(payload), redirect:'follow',
      signal: ctrl ? ctrl.signal : undefined
    }).then(function(r){
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    }).finally(function(){ if (timer) clearTimeout(timer); });
  }

  var $a = function(id){ return document.getElementById(id); };
  function openDim(el){ el.classList.add('on'); }
  function closeDim(el){ el.classList.remove('on'); }
  document.querySelectorAll('[data-adm-close]').forEach(function(b){
    b.addEventListener('click', function(){ closeDim(b.closest('.adm-dim')); });
  });
  document.querySelectorAll('.adm-dim').forEach(function(d){
    d.addEventListener('click', function(e){ if (e.target === d) closeDim(d); });
  });

  /* 로그인 */
  /* 숨은 진입로 ─ ① 주소 끝에 #irotomo-admin  ② 푸터의 모임 이름을 5번 연속 탭 */
  var sessionChecking=false;
  var remP=document.createElement('p'),remLabel=document.createElement('label'),rem=document.createElement('input');
  rem.type='checkbox';
  remLabel.append(rem,document.createTextNode(' 이 기기에서 90일간 로그인 유지 / この端末で90日間ログインを保持'));
  remP.append(remLabel);
  $a('adm-pw').closest('.adm-f').after(remP);
  function finishAdminSignIn(){
    ADMIN={token:'cookie-session'};
    closeDim($a('adm-login'));
    $a('adm-id').value=''; $a('adm-pw').value=''; rem.checked=false;
    startEdit();checkDeploy();
    if(ADMIN_JS.after==='checkin'){ADMIN_JS.after=null;ckOpen();}
  }
  function openLogin(){
    if(editing||sessionChecking)return;
    sessionChecking=true;
    apiPost({action:'session_status'}).catch(function(){return null;}).then(function(d){
      sessionChecking=false;
      if(d&&d.ok){finishAdminSignIn();return;}
      openDim($a('adm-login'));setTimeout(function(){$a('adm-id').focus();},60);
    });
  }
  /* 진입로(#irotomo-admin · 푸터 5번 탭 · Shift+클릭)는 index.html 에 있습니다. 이 파일을 받은 뒤 openLogin 을 부릅니다. */
  function tryLogin(){
    var id = $a('adm-id').value.trim(), pw = $a('adm-pw').value.trim();
    if (!id || !pw) { $a('adm-msg').textContent = '아이디와 비밀번호를 입력해 주세요. / IDとパスワードを入力してください。'; return; }
    $a('adm-go').disabled = true; $a('adm-msg').textContent = '';
    apiPost({ action:'login', id:id, pw:pw, cookie_session:true, remember:rem.checked }).then(function(d){
      if (!d.ok) {
        $a('adm-msg').textContent = d.locked
          ? '로그인 실패가 많아 15분간 잠겼습니다. 잠시 뒤 다시 시도해 주세요.'
          : '아이디 또는 비밀번호가 맞지 않습니다. / IDまたはパスワードが違います。';
        return;
      }
      id=pw='';
      if(d.cookie!==true){
        $a('adm-msg').textContent='관리자 세션 기능을 지원하는 서버가 필요합니다.';
        return;
      }
      $a('adm-pw').value='';
      return apiPost({action:'session_status'}).then(function(status){
        if(!status||!status.ok)throw Error('cookie');
        finishAdminSignIn();
      });
    }).catch(function(){
      $a('adm-msg').textContent = '서버에 연결하지 못했습니다. / サーバーに接続できませんでした。';
    }).then(function(){ $a('adm-go').disabled = false; });
  }
  $a('adm-go').addEventListener('click', tryLogin);
  $a('adm-pw').addEventListener('keydown', function(e){ if (e.key === 'Enter') tryLogin(); });

  /* 배포된 스크립트가 최신인지 확인 — 사진 업로드가 안 될 때 원인이 바로 보이도록 */
  var refundSupported=false, cancelNoticeSupported=false, referralManualSupported=false, somoimSupported=false, operatorCancelSupported=false;
  function updateRefundCapability(d){
    refundSupported=!!(d&&d.ok&&Array.isArray(d.actions)&&d.actions.indexOf('signup_refund')!==-1);
    cancelNoticeSupported=!!(d&&d.ok&&Array.isArray(d.actions)&&d.actions.indexOf('signup_cancel_notice')!==-1);
    referralManualSupported=!!(d&&d.ok&&Array.isArray(d.actions)&&d.actions.includes('referral_manual')&&d.actions.includes('referral_clear'));
    somoimSupported=!!(d&&d.ok&&Array.isArray(d.actions)&&d.actions.includes('somoim_set'));
    operatorCancelSupported=!!(d&&d.ok&&Array.isArray(d.actions)&&d.actions.includes('signup_operator_cancel')&&d.actions.includes('signup_operator_refund'));
    var body=$a('sg-body');
    if(body){
      body.querySelectorAll('[data-operator-cancel]').forEach(function(el){el.hidden=!operatorCancelSupported;});
      body.querySelectorAll('[data-somoim-control]').forEach(function(el){el.style.display=somoimSupported?'':'none';});
      body.querySelectorAll('[data-referral-manual]').forEach(function(el){el.style.display=referralManualSupported?'':'none';});
      Array.prototype.forEach.call(body.querySelectorAll('[data-refund-ready]'),function(el){
        el.hidden=!refundSupported||el.dataset.refundReady!=='yes';
      });
    }
  }
  function checkDeploy(){
    updateRefundCapability(null);
    var bar = $a('admin-bar');
    if (bar) bar.querySelectorAll('.ver,.warn').forEach(function(n){ n.remove(); });
    fetch(API + '?action=ping&t=' + Date.now(), { redirect:'follow' })
      .then(function(r){ if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then(function(d){
        updateRefundCapability(d);
        if (d && d.ok && d.actions && d.actions.indexOf('stats') >= 0) {
          var ok = document.createElement('span');
          ok.className = 'ver';
          ok.textContent = '서버 ' + (d.version || '?') + ' · …' + API.slice(-8);
          $a('admin-bar').insertBefore(ok, $a('admin-bar').querySelector('.sp'));
          return;
        }
        throw new Error('old');
      })
      .catch(function(){
        updateRefundCapability(null);
        warnBar('⚠ 서버(Cloudflare Worker) 응답을 확인하지 못했습니다 — 배포 상태를 확인해 주세요 (…' + API.slice(-8) + ')');
      });
  }

  function warnBar(msg){
    var b = $a('admin-bar');
    if (b) b.querySelectorAll('.warn').forEach(function(n){ n.remove(); });
    var w = document.createElement('span');
    w.className = 'warn';
    w.textContent = msg;
    b.insertBefore(w, b.querySelector('.sp'));
  }

  /* 편집 모드 */
  function fitBar(){
    var h = editing ? $a('admin-bar').offsetHeight : 0;
    document.body.style.paddingTop = h ? h + 'px' : '';
    if (nav) nav.style.top = h ? h + 'px' : '';
  }
  window.addEventListener('resize', fitBar);

  /* Inline, administrator-only inbox. Public FAQ and Worker actions are unchanged. */
  var inboxKinds = {
    iq:{button:$a('iq-open'), label:'비공개 문의', endpoint:'inquiry_list', read:'inquiry_read', key:'id', offset:0, rows:[], seq:0},
    alert:{button:$a('adm-alerts-open'), label:'알림함', endpoint:'admin_alerts', read:'admin_alert_read', key:'alert_key', offset:0, rows:[], seq:0}
  };
  var inboxLabel = {black_watch:'주의 인물과 이메일 일치',black_deny:'참가 거부 필요 · 이메일 일치',name_match:'동명이인 확인 필요',waitlist_open:'대기 접수 시작',signup_mail_failed:'신청 관련 메일 오류',signup_applicant_mail_failed:'신청자 안내 메일 발송 실패',signup_admin_mail_failed:'운영자 알림 메일 발송 실패',signup_received:'신청 접수',capacity_near:'정원 임박'};
  var inboxCurrent='', inboxFull=false, inboxSelected='', inboxOnly=false;
  var inbox = null, inboxRail=null, inboxHideTimer=0, inboxImportant=false;
  function inboxEl(tag, cls, txt) {
    var x=document.createElement(tag);
    if(cls) x.className=cls;
    if(txt!==undefined) x.textContent=txt;
    return x;
  }
  function inboxButton(txt, action, cls) {
    var x=inboxEl('button',cls||'',txt);x.type='button';x.onclick=action;return x;
  }
  function inboxDate(t) {
    return new Date(Number(t)).toLocaleString('ko-KR',{timeZone:'Asia/Seoul',month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'});
  }
  function inboxTitle(kind,x) {
    if(kind==='alert' && x.kind==='signup_received' && x.applicant_name){
      var nat=String(x.applicant_nat||'').split('/').pop().trim()||'국적 미입력';
      var label='신청접수';
      return label+' · '+x.applicant_name+' · '+nat;
    }
    return kind==='alert' ? (inboxLabel[x.kind]||'운영 알림') : (x.email?'회신 가능한 문의':'회신 주소 없는 문의');
  }
  function inboxText(kind,x) {
    if(kind==='alert' && x.kind==='signup_received' && x.applicant_name){
      return (String(x.applicant_memo||'').replace(/\s+/g,' ').trim()||'메모 없음')+' · 모임 '+x.event_date;
    }
    return kind==='alert' ? ('모임 날짜: '+String(x.event_date||'미정')) : String(x.message||'');
  }
  function inboxControls() {
    Object.keys(inboxKinds).forEach(function(k) {
      var b=inboxKinds[k].button;if(b){b.setAttribute('aria-controls','iro-admin-inbox');b.setAttribute('aria-expanded',String(inboxCurrent===k));}
    });
  }
  function inboxFinishClose(){
    if(inboxCurrent)return;
    clearTimeout(inboxHideTimer);
    if(inboxRail)inboxRail.hidden=true;
    var bar=$a('admin-bar');if(bar)bar.classList.remove('iro-inbox-expanded');
    inbox.hidden=true;inbox.replaceChildren();fitBar();
  }
  function inboxOpenRail(){
    clearTimeout(inboxHideTimer);
    inbox.hidden=false;inbox.inert=false;inbox.removeAttribute('aria-hidden');
    if(!inboxRail)return;
    var bar=$a('admin-bar');if(bar)bar.classList.add('iro-inbox-expanded');
    if(inboxRail.hidden){inboxRail.hidden=false;void inboxRail.offsetHeight;}
    inboxRail.classList.add('is-open');
  }
  function inboxClose() {
    if(!inboxCurrent) return;
    var s=inboxKinds[inboxCurrent];s.seq++;s.rows=[];
    inboxCurrent='';inboxFull=false;inboxSelected='';
    if(inboxPopup&&inboxPopup.open)inboxPopup.close();
    inboxControls();
    if(s.button)s.button.focus({preventScroll:true});
    inbox.inert=true;inbox.setAttribute('aria-hidden','true');
    if(inboxRail)inboxRail.classList.remove('is-open');
    if(!inboxRail||window.matchMedia('(prefers-reduced-motion: reduce)').matches)inboxFinishClose();
    else inboxHideTimer=setTimeout(inboxFinishClose,460);
  }
  var alertClearBusy=false;
  function inboxClearButton(kind,actions){
    var s=inboxKinds[kind];
    if(kind!=='alert'||!s.canClear||!s.rows.length)return;
    var button=inboxButton('비우기',function(){
      if(alertClearBusy||!confirm('알림함의 기존 알림을 전부 숨길까요? 신청 내역·비공개 문의는 그대로 두고, 이후 새 알림은 다시 표시합니다.'))return;
      alertClearBusy=true;button.disabled=true;
      var token=ADMIN.token;
      apiPost({action:'admin_alert_clear',token:token,confirmed:true}).then(function(d){
        if(!d||!d.ok)throw Error('clear');
        if(ADMIN.token!==token)return;
        s.rows=[];s.offset=0;inboxSelected='';
        inboxFetch('alert',inboxCurrent!=='alert');
      }).catch(function(){if(ADMIN.token===token)alert('알림함을 비우지 못했습니다. 다시 시도해 주세요.');})
        .finally(function(){alertClearBusy=false;button.disabled=false;});
    });
    button.disabled=alertClearBusy;
    button.title='목록에 보이는 것뿐 아니라 기존 알림 전체를 숨깁니다';
    actions.appendChild(button);
  }
  function inboxHeading(kind) {
    var s=inboxKinds[kind], header=inboxEl('header','iro-inbox-head'), section=inboxEl('div','iro-inbox-title'), actions=inboxEl('div','iro-inbox-buttons');
    var h=inboxEl('h2','',s.label);h.id='iro-inbox-title';section.appendChild(h);
    section.appendChild(inboxEl('p','',inboxFull?'전체 목록 · 최신순':(kind==='iq'?'최근 접수 5건 · 일반 방문자에게 보이지 않아요.':'최근 주요 알림 5건')));
    
    actions.appendChild(inboxButton('새로고침',function(){inboxFetch(kind,false);}));
    inboxClearButton(kind,actions);

    header.append(section,actions);
    if(kind==='alert'&&inboxFull){
      var l=inboxEl('label','iro-inbox-filter'),c=document.createElement('input');
      c.type='checkbox';c.checked=inboxOnly;
      c.onchange=function(){inboxOnly=c.checked;s.offset=0;inboxSelected='';inboxFetch('alert',false);};
      l.append(c,document.createTextNode(' 미확인만'));actions.appendChild(l);
      if(s.rules){
      var il=inboxEl('label','iro-inbox-filter'),ic=document.createElement('input');
      ic.type='checkbox';ic.checked=inboxImportant;
      ic.onchange=function(){inboxImportant=ic.checked;s.offset=0;inboxSelected='';inboxFetch('alert',false);};
      il.append(ic,document.createTextNode(' 중요 알림만'));actions.appendChild(il);
      }
    }
    return header;
  }
  var inboxPopup=null, popupTitle=null, popupBody=null, popupAnchor=null, popupDrag=null, popupGrip=null;
  function popupViewport(){return {w:window.innerWidth,h:window.innerHeight};}
  function popupClamp(n,min,max){return Math.min(Math.max(n,min),Math.max(min,max));}
  function popupMobile(){return window.matchMedia('(max-width: 700px)').matches;}
  function popupStorage(){return 'iro-inbox-window-v1-'+(popupMobile()?'mobile':'desktop');}
  function popupRect() {
    var v=popupViewport(), w=Math.min(popupMobile()?v.w-16:760,v.w-16), h=Math.min(popupMobile()?v.h*.72:620,v.h-16);
    return {x:Math.round((v.w-w)/2),y:Math.round(popupMobile()?v.h-h-8:(v.h-h)/2),w:w,h:h};
  }
  function popupApply(r,save) {
    var v=popupViewport(),w=popupClamp(r.w,Math.min(290,v.w-16),v.w-16),h=popupClamp(r.h,Math.min(245,v.h-16),v.h-16);
    var x=popupClamp(r.x,8,v.w-w-8),y=popupClamp(r.y,8,v.h-h-8);
    inboxPopup.style.left=x+'px';inboxPopup.style.top=y+'px';inboxPopup.style.width=w+'px';inboxPopup.style.height=h+'px';
    if(save)try{localStorage.setItem(popupStorage(),JSON.stringify({x:x,y:y,w:w,h:h}));}catch(_){}
  }
  function popupSaved(){
    try{var p=JSON.parse(localStorage.getItem(popupStorage())||'null');if(p&&['x','y','w','h'].every(function(k){return Number.isFinite(p[k]);}))return p;}catch(_){}
    return popupRect();
  }
  var popupMotionTimer=0;
  function popupStopMotion(){
    clearTimeout(popupMotionTimer);if(inboxPopup)inboxPopup.classList.remove('is-adjusting');
  }
  function popupAdjust(r){
    clearTimeout(popupMotionTimer);inboxPopup.classList.add('is-adjusting');
    popupApply(r,true);popupMotionTimer=setTimeout(popupStopMotion,420);
  }
  function popupCurrent(){var x=inboxPopup.getBoundingClientRect();return{x:x.x,y:x.y,w:x.width,h:x.height};}
  function popupPointer(el,resize) {
    el.addEventListener('pointerdown',function(e){
      if(e.button!==0 || e.target.closest('button'))return;
      e.preventDefault();popupStopMotion();el.setPointerCapture(e.pointerId);
      var start=popupCurrent(),sx=e.clientX,sy=e.clientY,id=e.pointerId;
      function move(ev){if(ev.pointerId!==id)return;
        var dx=ev.clientX-sx,dy=ev.clientY-sy;
        popupApply(resize?{x:start.x,y:start.y,w:start.w+dx,h:start.h+dy}:{x:start.x+dx,y:start.y+dy,w:start.w,h:start.h},false);
      }
      function end(ev){if(ev.pointerId!==id)return;
        popupApply(popupCurrent(),true);el.removeEventListener('pointermove',move);el.removeEventListener('pointerup',end);el.removeEventListener('pointercancel',end);el.removeEventListener('lostpointercapture',end);
      }
      el.addEventListener('pointermove',move);el.addEventListener('pointerup',end);el.addEventListener('pointercancel',end);el.addEventListener('lostpointercapture',end);
    });
  }
  function ensureInboxPopup(){
    if(inboxPopup)return;
    inboxPopup=inboxEl('dialog','iro-chat-window');inboxPopup.setAttribute('aria-labelledby','iro-chat-title');
    popupDrag=inboxEl('header','iro-chat-drag');popupTitle=inboxEl('h2','','상세');popupTitle.id='iro-chat-title';
    var close=inboxButton('닫기',function(){inboxPopup.close();},'iro-chat-close');
    popupDrag.append(popupTitle,close);
    var adj=inboxEl('div','iro-chat-adjust');adj.setAttribute('aria-label','상세 창 크기와 위치 조정');
    function size(delta){var r=popupCurrent(),v=popupViewport();popupAdjust({x:r.x,y:r.y,w:r.w+(popupMobile()?0:delta),h:r.h+delta});}
    function place(up){var r=popupCurrent(),v=popupViewport();r.y=up?8:v.h-r.h-8;popupAdjust(r);}
    adj.append(inboxButton('크게',function(){size(75);}),inboxButton('작게',function(){size(-75);}),inboxButton('위로',function(){place(true);}),inboxButton('아래로',function(){place(false);}),inboxButton('초기 위치',function(){popupAdjust(popupRect());}));
    popupBody=inboxEl('section','iro-chat-body');
    popupGrip=inboxEl('div','iro-chat-grip','◢');popupGrip.setAttribute('aria-hidden','true');
    inboxPopup.append(popupDrag,adj,popupBody,popupGrip);
    inboxPopup.addEventListener('close',function(){
      inboxFull=false;inboxSelected='';popupBody.replaceChildren();
      if(inboxCurrent)inboxSummary(inboxCurrent);
      if(popupAnchor&&popupAnchor.isConnected)popupAnchor.focus({preventScroll:true});
      else if(inboxCurrent&&inboxKinds[inboxCurrent].button)inboxKinds[inboxCurrent].button.focus({preventScroll:true});
      popupAnchor=null;
    });
    document.body.appendChild(inboxPopup);popupPointer(popupDrag,false);popupPointer(popupGrip,true);
    window.addEventListener('resize',function(){if(inboxPopup.open)popupApply(popupCurrent(),false);});
  }
  function inboxSummary(kind){
    if(inboxCurrent!==kind)return;
    var s=inboxKinds[kind], h=inboxEl('div','iro-inbox-head'), title=inboxEl('h2','',s.label+' · 최근');
    title.id='iro-inbox-title';
    var actions=inboxEl('div','iro-inbox-buttons');
    actions.append(inboxButton('전체 보기',function(){inboxShowDetail(kind,'',true);}),inboxButton('접기',inboxClose));
    inboxClearButton(kind,actions);
    h.append(title,actions);inbox.replaceChildren(h);
    if(s.loading||s.err||!s.rows.length){inbox.appendChild(inboxEl('p','iro-inbox-status',s.loading?'불러오는 중…':s.err?'내역을 불러오지 못했어요.':'새로 표시할 내역이 없어요.'));if(s.err)inbox.appendChild(inboxButton('다시 불러오기',function(){inboxFetch(kind,false);}));return;}
    var list=inboxEl('ul','iro-inbox-list'), choice=s.rows.slice(0,5);
    choice.forEach(function(x){
      var li=inboxEl('li','iro-inbox-row'+(x.read_at?'':' is-new')),meta=inboxEl('div');
      meta.append(inboxEl('strong','',(x.read_at?'':'● ')+inboxTitle(kind,x)),inboxEl('p','iro-inbox-snippet',inboxText(kind,x).replace(/\s+/g,' ').trim()),inboxEl('time','',inboxDate(x.created_at)));
      var k=x[s.key];li.ondblclick=function(e){if(!e.target.closest('button'))inboxShowDetail(kind,k,true);};
      var b=inboxButton('상세',function(){inboxShowDetail(kind,k,true);},'iro-inbox-detail');b.setAttribute('aria-label',inboxTitle(kind,x)+' 상세');
      if(kind==='alert'&&!x.read_at&&k){
        var controls=inboxEl('div','iro-inbox-buttons');
        controls.style.flexWrap='wrap';
        var read=inboxButton('확인 처리',function(){inboxRead(kind,x,read);});
        read.setAttribute('aria-label',inboxTitle(kind,x)+' 확인 처리');
        controls.append(b,read);
        li.append(meta,controls);
      }else li.append(meta,b);
      list.appendChild(li);
    });
    inbox.appendChild(list);
  }
  function inboxShowDetail(kind,itemKey,moveFocus){
    if(inboxCurrent!==kind)return;
    ensureInboxPopup();
    if(!inboxPopup.open){popupStopMotion();popupAnchor=document.activeElement;inboxPopup.showModal();popupApply(popupSaved(),false);}
    popupTitle.textContent=inboxKinds[kind].label+' 상세';
    inboxFull=true;inboxSelected=itemKey;inboxRender(kind);
    if(kind==='alert'&&!itemKey){inboxKinds[kind].offset=0;inboxFetch(kind,false);}
    var node=popupBody.querySelector('.iro-inbox-bubble.is-selected');
    if(node){
      node.scrollIntoView({block:'nearest',inline:'nearest'});
      if(moveFocus)node.focus({preventScroll:true});
    }
  }
  function inboxRead(kind,x,btn) {
    var s=inboxKinds[kind],p={action:s.read,token:ADMIN.token};
    p[kind==='iq'?'id':'key']=x[s.key];btn.disabled=true;
    apiPost(p).then(function(d){if(!d||!d.ok)throw Error('read');
      if(inboxCurrent===kind) inboxFetch(kind,false);else inboxFetch(kind,true);
    }).catch(function(){btn.disabled=false;btn.textContent='저장 실패 · 다시 시도';});
  }
  function inboxRender(kind) {
    if(inboxCurrent!==kind) return;
    var s=inboxKinds[kind];
    inboxSummary(kind);
    fitBar();
    if(!inboxFull||!inboxPopup||!inboxPopup.open)return;
    popupBody.replaceChildren(inboxHeading(kind));
    if(s.err){popupBody.appendChild(inboxEl('p','iro-inbox-status','내역을 불러오지 못했어요. 새로고침해 주세요.'));return;}
    if(!s.rows.length){popupBody.appendChild(inboxEl('p','iro-inbox-status',kind==='iq'?'접수된 문의가 없어요.':'표시할 알림이 없어요.'));return;}
    var grid=inboxEl('div',inboxFull?'iro-inbox-grid is-full':'iro-inbox-grid');
    var list=inboxEl('ul','iro-inbox-list');list.setAttribute('aria-label',s.label+' 목록');
    var rows=s.rows.slice(0,inboxFull?s.rows.length:5);
    rows.forEach(function(x){
      var active=inboxSelected===x[s.key],li=inboxEl('li','iro-inbox-row'+(x.read_at?'':' is-new')+(active?' is-selected':''));
      var meta=inboxEl('div'),title=inboxEl('strong','',(x.read_at?'':'● ')+inboxTitle(kind,x));
      var preview=inboxText(kind,x).replace(/\s+/g,' ').trim();
      meta.append(title,inboxEl('p','iro-inbox-snippet',preview),inboxEl('time','',inboxDate(x.created_at)));
      var detail=inboxButton('상세',function(){inboxShowDetail(kind,x[s.key],true);},'iro-inbox-detail');
      detail.setAttribute('aria-label',inboxTitle(kind,x)+' 상세');
      li.ondblclick=function(ev){if(!ev.target.closest('button'))inboxShowDetail(kind,x[s.key],true);};
      li.append(meta,detail);list.appendChild(li);
    });
    grid.appendChild(list);
    if(inboxFull){
      var stream=inboxEl('div','iro-inbox-stream');stream.setAttribute('aria-label',s.label+' 상세 타임라인');
      rows.forEach(function(x){
        var card=inboxEl('article','iro-inbox-bubble'+(inboxSelected===x[s.key]?' is-selected':''));
        card.tabIndex=-1;
        card.append(inboxEl('div','iro-inbox-stamp',inboxDate(x.created_at)+(x.read_at?' · 확인 완료':' · 미확인')),
          inboxEl('strong','',inboxTitle(kind,x)),inboxEl('p','iro-inbox-message',inboxText(kind,x)));
        if(kind==='iq'&&x.email)card.appendChild(inboxEl('p','iro-inbox-contact','회신 이메일: '+x.email));
        if(!x.read_at){
          var mark=inboxButton('확인 처리',function(){inboxRead(kind,x,mark);});
          card.appendChild(mark);
        }
        stream.appendChild(card);
      });
      grid.appendChild(stream);
    }
    popupBody.appendChild(grid);
    if(inboxFull&&(s.offset||s.more)){
      var pager=inboxEl('div','iro-inbox-buttons iro-inbox-pager');
      var prev=inboxButton('이전',function(){s.offset=Math.max(0,s.offset-20);inboxSelected='';inboxFetch(kind,false);});
      var next=inboxButton('다음',function(){s.offset+=20;inboxSelected='';inboxFetch(kind,false);});
      prev.disabled=!s.offset;next.disabled=!s.more;pager.append(prev,next);popupBody.appendChild(pager);
    }
  }
  function inboxFetch(kind,countOnly) {
    var s=inboxKinds[kind];if(!s.button||!ADMIN.token)return;
    var seq=++s.seq, origToken=ADMIN.token;
    if(!countOnly&&inboxCurrent===kind){s.loading=true;inboxSummary(kind);fitBar();}
    apiPost({action:s.endpoint,token:origToken,countOnly:!!countOnly,offset:s.offset,unreadOnly:kind==='alert'&&inboxFull&&inboxOnly,importantOnly:kind==='alert'&&inboxFull&&inboxImportant,importantFirst:kind==='alert'&&!inboxFull})
      .then(function(d){
        if(seq!==s.seq||ADMIN.token!==origToken)return;
        if(!d||!d.ok)throw Error('list');
        var n=Number(d.unread)||0;s.button.textContent=s.label+(n>0?' ('+(n>99?'99+':n)+')':'');
        if(countOnly||inboxCurrent!==kind)return;
        s.loading=false;s.err=false;s.more=!!d.more;s.rules=d.canFilterImportant===true;s.canClear=d.canClearAlerts===true;s.rows=Array.isArray(d.rows)?d.rows:[];inboxRender(kind);
      }).catch(function(){
        if(!countOnly&&seq===s.seq&&inboxCurrent===kind){s.loading=false;s.err=true;inboxRender(kind);}
      });
  }
  function inboxToggle(kind) {
    if(!ADMIN.token||!inbox) return;
    if(inboxCurrent===kind){inboxClose();return;}
    if(inboxCurrent){var old=inboxKinds[inboxCurrent];old.seq++;old.rows=[];}
    inboxCurrent=kind;inboxFull=false;inboxSelected='';inboxOnly=false;inboxImportant=false;
    inboxKinds[kind].offset=0;inboxKinds[kind].err=false;
    inboxOpenRail();inboxControls();inboxFetch(kind,false);
    inbox.style.setProperty('--iro-anchor-x',Math.round(Math.max(8,inboxKinds[kind].button.getBoundingClientRect().left))+'px');
    fitBar();
  }
  if(inboxKinds.iq.button&&inboxKinds.alert.button){
    inbox=inboxEl('section','iro-inbox');inbox.id='iro-admin-inbox';inbox.hidden=true;
    inbox.setAttribute('aria-labelledby','iro-inbox-title');
    var publicNav=$a('nav'), publicMain=$a('top');
    var fixedBar=$a('admin-bar');if(fixedBar){inboxRail=inboxEl('div','iro-inbox-rail');inboxRail.hidden=true;var clip=inboxEl('div','iro-inbox-clip');clip.appendChild(inbox);inboxRail.appendChild(clip);fixedBar.appendChild(inboxRail);
      if(window.ResizeObserver)new ResizeObserver(fitBar).observe(fixedBar);}else if(publicNav)publicNav.after(inbox);else if(publicMain)publicMain.before(inbox);
    inbox.addEventListener('keydown',function(e){if(e.key==='Escape'){e.stopPropagation();inboxClose();}});
    Object.keys(inboxKinds).forEach(function(k){inboxKinds[k].button.onclick=function(){inboxToggle(k);};});
    inboxControls();
  }

  function startEdit(){
    try { restoreLastTpl(); } catch (e) {}
    editing = true;
    document.body.classList.add('admin-on');
    document.querySelectorAll('details').forEach(function(d){ d.open = true; });
    snapshotSaved();
    document.querySelectorAll('[data-c]').forEach(function(el){
      el.setAttribute('contenteditable', 'true');
      el.setAttribute('spellcheck', 'false');
      mark(el);
    });
    syncSizeInput(); renderGallery();
    if ($a('archive-refresh')) $a('archive-refresh').click();
    $a('adm-reset').disabled = true;
    fitBar(); count();
    inboxFetch('iq',true);
    inboxFetch('alert',true);
  }
  function stopEdit(){
    if (dirty() && !confirm('저장하지 않은 수정이 있습니다. 그대로 나가시겠습니까?')) return;
    var exit=$a('adm-exit');
    if(exit.disabled)return;
    exit.disabled=true;
    apiPost({action:'session_logout'}).then(function(d){
      if(!d||!d.ok)throw Error('logout');
      ADMIN={token:''};
      location.reload();
    }).catch(function(){
      exit.disabled=false;
      alert('로그아웃을 완료하지 못했어요. 다시 시도해 주세요.');
    });
  }
  $a('adm-exit').addEventListener('click', stopEdit);

  /* ── 선택한 문구만 초기화 ──────────────────────────────────
     관리자 화면에서 마지막으로 누른 문구 한 칸만 파일의 기본값으로
     되돌립니다. 다른 문구와 반대 언어 문구는 건드리지 않으며,
     위의 「저장」을 눌러야 서버에 반영됩니다. */
  function selectEditable(el){
    if (!editing || !el || !el.hasAttribute('data-c')) return;
    if (ACTIVE_EDITABLE && ACTIVE_EDITABLE !== el) ACTIVE_EDITABLE.classList.remove('adm-selected');
    ACTIVE_EDITABLE = el;
    el.classList.add('adm-selected');
    var L = langOf(el) === 'ja' ? '일본어' : '한국어';
    var btn = $a('adm-reset');
    btn.disabled = false;
    btn.title = '선택한 ' + L + ' 문구만 기본값으로 되돌립니다';
  }

  document.addEventListener('focusin', function(e){
    var el = e.target.closest && e.target.closest('[data-c]');
    if (el) selectEditable(el);
  });
  document.addEventListener('pointerdown', function(e){
    var el = e.target.closest && e.target.closest('[data-c]');
    if (el) selectEditable(el);
  }, true);

  on('adm-reset', 'click', function(){
    var el = ACTIVE_EDITABLE;
    if (!el || !document.body.contains(el)) {
      alert('초기화할 문구를 페이지에서 먼저 눌러 주세요.');
      return;
    }
    var k = el.getAttribute('data-c'), L = langOf(el);
    var before = readEl(el), base = DEFAULTS[k] && DEFAULTS[k][L];
    if (typeof base !== 'string') return;
    if (before === base) {
      $a('adm-state').textContent = '선택한 문구는 이미 기본값입니다';
      el.focus();
      return;
    }
    el.innerHTML = esc(base);
    mark(el); count();
    $a('adm-state').textContent += ' · 선택 문구 초기화됨 · 저장 필요';
    el.focus();
  });

  var SAVED_SNAP = {};
  function snapshotSaved(){
    SAVED_SNAP = {};
    document.querySelectorAll('[data-c]').forEach(function(el){
      var k = el.getAttribute('data-c'), L = langOf(el);
      if (!SAVED_SNAP[k]) SAVED_SNAP[k] = {};
      SAVED_SNAP[k][L] = readEl(el);
    });
  }
  function savedBase(k, L){
    if (SAVED_SNAP[k] && typeof SAVED_SNAP[k][L] === 'string') return SAVED_SNAP[k][L];
    return (DEFAULTS[k] && DEFAULTS[k][L]) || '';
  }
  function mark(el){
    var k = el.getAttribute('data-c'), L = langOf(el);
    el.classList.toggle('chg', readEl(el) !== savedBase(k, L));
  }
  function dirty(){
    var n = 0;
    document.querySelectorAll('[data-c]').forEach(function(el){
      var k = el.getAttribute('data-c');
      if (readEl(el) !== savedBase(k, langOf(el))) n++;
    });
    return n;
  }
  function count(){
    var n = dirty();
    var L = document.body.dataset.lang === 'ja' ? '일본어' : '한국어';
    $a('adm-state').textContent = (n ? '고친 곳 ' + n + '군데 · ' : '') + L + ' 화면 편집 중';
  }

  document.addEventListener('input', function(e){
    if (!editing) return;
    var el = e.target.closest && e.target.closest('[data-c]');
    if (!el) return;
    mark(el); count();
  });
  document.addEventListener('keydown', function(e){
    if (!editing) return;
    var el = e.target.closest && e.target.closest('[data-c]');
    if (el && e.key === 'Enter') { e.preventDefault(); document.execCommand('insertLineBreak'); }
  });
  document.addEventListener('paste', function(e){
    if (!editing) return;
    var el = e.target.closest && e.target.closest('[data-c]');
    if (!el) return;
    e.preventDefault();
    var t = (e.clipboardData || window.clipboardData).getData('text');
    document.execCommand('insertText', false, t);
  });
  document.addEventListener('click', function(e){
    if (!editing) return;
    if (e.target.closest('#admin-bar') || e.target.closest('.adm-dim')) return;
    if (e.target.closest('summary') && e.target.closest('[data-c]')) e.preventDefault();
    var a = e.target.closest('a');
    /* 파일 내려받기 링크(download)는 편집 중에도 막지 않습니다 — 원본 CSV·자리배정 파일이 저장되지 않던 문제 (2026-10-02) */
    if (a && a.getAttribute('href') && !a.hasAttribute('download')) e.preventDefault();
  }, true);
  document.addEventListener('submit', function(e){ if (editing) e.preventDefault(); }, true);
  document.querySelectorAll('.lang button').forEach(function(b){
    b.addEventListener('click', function(){ if (editing) setTimeout(count, 0); });
  });
  window.addEventListener('beforeunload', function(e){
    if (editing && dirty()) { e.preventDefault(); e.returnValue = ''; }
  });

  /* 일정 편집 UI 제거됨 — 매주 일요일 자동 생성만 사용합니다 */

  /* ── 신청자 관리 ─────────────────────────────────────
     불러오기 → 날짜별 묶음 → 칸을 눌러 바로 수정 → 자동 저장   */
  var SG = { rows: [], filter: 'soon', q: '' };
  /* 관리자에서 불러온 향후 모임 날짜.
     신청자가 0명이어도 스탭을 미래 날짜에 미리 넣을 수 있게 씁니다. */
  var ADMIN_MEETUP_DATES = [];
  var SG_COLS = [
    ['name','이름'], ['nat','국적'], ['email','이메일'], ['date','참가일'],
    ['drink','음료'], ['sns','SNS'], ['src','경로'], ['memo','메모']
  ];
  /* 2차 참가 표시 — 메모에 붙는 꼬리표입니다 */
  var AFTER_TAG = '#2차';
  var AFTER_RE  = /#2차/;

  /* 2차 참가 선택은 화면이 직접 들고 있습니다.
     메모에도 함께 저장하지만, 목록을 다시 불러올 때 화면과 데이터가
     어긋나 «0명 선택» 이 되는 일을 막기 위해 이 값을 기준으로 씁니다.
     { '2026-09-06': { 'id1':1, 'id2':1 } } */
  var AFTER_SET = {};
  function afterKey(){ return ($a('seat-date') && $a('seat-date').value) || ''; }
  function afterMap(d){ d = d || afterKey(); if (!AFTER_SET[d]) AFTER_SET[d] = {}; return AFTER_SET[d]; }
  function afterHas(r){ return !!afterMap(r.date)[String(r.id)]; }
  function afterSet(r, on){
    var m = afterMap(r.date);
    if (on) m[String(r.id)] = 1; else delete m[String(r.id)];
  }
  /* 서버에서 새로 받은 메모를 화면 상태에 합칩니다.
     한 번이라도 화면에서 고른 날짜는 화면 값을 그대로 둡니다. */
  var AFTER_SEEDED = {};
  function afterSeed(){
    (SG.rows || []).forEach(function(r){
      if (!r.date) return;
      if (AFTER_SEEDED[r.date]) return;
      if (AFTER_RE.test(r.memo || '')) afterMap(r.date)[String(r.id)] = 1;
    });
    (SG.rows || []).forEach(function(r){ if (r.date) AFTER_SEEDED[r.date] = 1; });
  }

  var SG_DRINK = { dutch:'더치커피', milk:'밀크티', lime:'분다버그 라임', grape:'분다버그 핑크자몽' };
  var ADMIN_DRINK_CATALOG=[];
  function drinkAdminError(e){
    var code=e && e.message || String(e);
    return code==='drink_limit' ? '등록 가능한 음료는 최대 100종입니다.'
      : code==='duplicate_drink' ? '같은 이름의 음료가 이미 있습니다. 삭제한 음료라면 아래에서 복구해 주세요.' : code;
  }
  function adminApplyCatalog(items){
    if (!Array.isArray(items) || !items.length) return;
    ADMIN_DRINK_CATALOG=items.slice(); SG_DRINK={};
    items.forEach(function(d){ SG_DRINK[d.id]=d.ko; });
    if (window.iroApplyDrinkCatalog) window.iroApplyDrinkCatalog(items);
    paintCatalog();
  }
  function paintCatalog(){
    var box=$a('drink-catalog-list'); if(!box) return;
    var archive=$a('drink-archive'), archiveBox=$a('drink-archive-list');
    box.textContent='';archiveBox.textContent='';
    archive.hidden=!ADMIN_DRINK_CATALOG.some(function(d){return d.archived;});
    ADMIN_DRINK_CATALOG.forEach(function(d){
      if(d.archived){
        var oldWrap=document.createElement('div');oldWrap.className='drink-catalog-entry is-off';
        var oldLabel=document.createElement('span');oldLabel.textContent=d.ko+' / '+d.ja;
        var restore=document.createElement('button');restore.type='button';restore.textContent='복구';
        restore.addEventListener('click',function(){
          restore.disabled=true;
          apiPost({action:'drink_restore',token:ADMIN.token,id:d.id})
          .then(function(x){if(!x||!x.ok) throw Error(x&&x.error||'fail');adminApplyCatalog(x.drinks);loadMeetups();})
          .catch(function(e){restore.disabled=false;alert('음료를 복구하지 못했습니다: '+drinkAdminError(e));});
        });
        oldWrap.appendChild(oldLabel);oldWrap.appendChild(restore);archiveBox.appendChild(oldWrap);
        return;
      }
      var wrap=document.createElement('div'); wrap.className='drink-catalog-entry'+(d.enabled?'':' is-off');
      var label=document.createElement('span');label.textContent=d.ko+' / '+d.ja+(d.preorder?' · 금 12시 마감':'');
      var btn=document.createElement('button');btn.type='button';
      btn.textContent=d.enabled?'신청 숨기기':'다시 신청받기';
      btn.addEventListener('click',function(){
        btn.disabled=true;
        apiPost({action:'drink_update',token:ADMIN.token,id:d.id,enabled:!d.enabled})
        .then(function(x){if(!x||!x.ok) throw Error(x&&x.error||'fail');adminApplyCatalog(x.drinks);loadMeetups();})
        .catch(function(e){btn.disabled=false;alert('음료 상태를 변경하지 못했습니다: '+e.message);});
      });
      wrap.appendChild(label);wrap.appendChild(btn);
      var edit=document.createElement('button');edit.type='button';edit.textContent='이름 변경';
      edit.addEventListener('click',function(){
        var controls=Array.prototype.slice.call(wrap.children);
        controls.forEach(function(el){el.hidden=true;});
        var fields=document.createElement('div');fields.className='drink-rename-fields';
        var koInput=document.createElement('input');koInput.type='text';koInput.maxLength=45;
        koInput.value=d.ko;koInput.setAttribute('aria-label','음료 이름 한국어');
        var jaInput=document.createElement('input');jaInput.type='text';jaInput.maxLength=45;
        jaInput.value=d.ja;jaInput.setAttribute('aria-label','음료 이름 일본어');
        var save=document.createElement('button');save.type='button';save.textContent='저장';
        var cancel=document.createElement('button');cancel.type='button';cancel.textContent='취소';
        var state=document.createElement('span');state.className='drink-rename-state';state.setAttribute('role','status');
        function closeEdit(){fields.remove();controls.forEach(function(el){el.hidden=false;});}
        cancel.addEventListener('click',closeEdit);
        save.addEventListener('click',function(){
          var ko=koInput.value.trim(),ja=jaInput.value.trim();
          if(!ko||!ja){state.textContent='한국어·일본어 이름을 모두 입력해 주세요.';return;}
          if(ko===d.ko&&ja===d.ja){closeEdit();return;}
          if(ADMIN_DRINK_CATALOG.some(function(other){return other.id!==d.id&&(other.ko===ko||other.ja===ja);})){state.textContent='같은 이름의 음료가 이미 있습니다.';return;}
          save.disabled=true;cancel.disabled=true;state.textContent='저장 중…';
          apiPost({action:'drink_update',token:ADMIN.token,id:d.id,ko:ko,ja:ja})
          .then(function(x){if(!x||!x.ok) throw Error(x&&x.error||'fail');adminApplyCatalog(x.drinks);loadMeetups();if(SG.rows.length) paintSg();})
          .catch(function(e){state.textContent='저장 실패: '+drinkAdminError(e);save.disabled=false;cancel.disabled=false;});
        });
        [koInput,jaInput].forEach(function(input){input.addEventListener('keydown',function(e){
          if(e.key==='Enter'){e.preventDefault();save.click();}
          if(e.key==='Escape'){e.preventDefault();cancel.click();}
        });});
        fields.appendChild(koInput);fields.appendChild(jaInput);fields.appendChild(save);fields.appendChild(cancel);fields.appendChild(state);
        wrap.appendChild(fields);koInput.focus();koInput.select();
      });
      wrap.appendChild(edit);
      if(!d.builtin){
        var del=document.createElement('button');del.type='button';del.className='drink-delete';del.textContent='삭제';
        del.addEventListener('click',function(){
          if(!confirm('「'+d.ko+'」 음료를 삭제할까요?\n새 신청에서는 사라지지만 기존 신청 내역은 유지됩니다. 나중에 복구할 수 있습니다.')) return;
          del.disabled=true;btn.disabled=true;
          apiPost({action:'drink_delete',token:ADMIN.token,id:d.id})
          .then(function(x){if(!x||!x.ok) throw Error(x&&x.error||'fail');adminApplyCatalog(x.drinks);loadMeetups();})
          .catch(function(e){del.disabled=false;btn.disabled=false;alert('음료를 삭제하지 못했습니다: '+e.message);});
        });
        wrap.appendChild(del);
      }
      box.appendChild(wrap);
    });
  }
  window.addEventListener('iro-drinks-updated',function(e){
    if(Array.isArray(e.detail) && e.detail.length){
      ADMIN_DRINK_CATALOG=e.detail.slice(); SG_DRINK={};
      e.detail.forEach(function(d){SG_DRINK[d.id]=d.ko;});paintCatalog();
    }
  });
  onDrinkAddedInit();
  function onDrinkAddedInit(){
    var btn=$a('drink-add-btn'); if(!btn) return;
    btn.addEventListener('click',function(){
      var ko=$a('drink-add-ko').value.trim(),ja=$a('drink-add-ja').value.trim();
      var status=$a('drink-add-state');
      if(!ko||!ja){status.textContent='한국어·일본어 이름을 모두 입력해 주세요.';return;}
      btn.disabled=true;status.textContent='추가 중…';
      apiPost({action:'drink_add',token:ADMIN.token,ko:ko,ja:ja,preorder:$a('drink-add-pre').checked})
      .then(function(x){
        if(!x||!x.ok) throw Error(x&&x.error||'fail');
        adminApplyCatalog(x.drinks);loadMeetups();
        $a('drink-add-ko').value='';$a('drink-add-ja').value='';$a('drink-add-pre').checked=false;
        status.textContent='음료가 추가되었습니다.';
      }).catch(function(e){status.textContent='추가 실패: '+drinkAdminError(e);}).finally(function(){btn.disabled=false;});
    });
  }

  on('adm-signups-open', 'click', function(){
    openDim($a('adm-signups')); loadSignups();
  });
  on('sg-reload', 'click', loadSignups);
  on('ops-reload', 'click', loadSignups);
  on('sg-q', 'input', function(){ SG.q = this.value.trim().toLowerCase(); paintSg(); });
  document.querySelectorAll('#sg-filter button').forEach(function(b){
    b.addEventListener('click', function(){
      SG.filter = b.dataset.f;
      document.querySelectorAll('#sg-filter button').forEach(function(x){
        x.setAttribute('aria-pressed', String(x === b));
      });
      paintSg();
    });
  });

  /* 요소가 없을 때 스크립트 전체가 멈추지 않도록 감싸는 헬퍼 */
  function on(id, ev, fn){ var el = $a(id); if (el) el.addEventListener(ev, fn); return el; }

  /* ── 모임 날짜 ─────────────────────────────────────── */
  /* 탭 전환 — 한 번에 하나만 보여줍니다 */
  (function(){
    var tabs = $a('sg-tabs'); if (!tabs) return;
    var loaded = {};
    tabs.addEventListener('click', function(e){
      var b = e.target.closest('button[data-t]'); if (!b) return;
      var t = b.dataset.t;
      tabs.querySelectorAll('button').forEach(function(x){
        x.setAttribute('aria-pressed', String(x === b));
      });
      document.querySelectorAll('#adm-signups .sg-pane').forEach(function(p){
        p.hidden = (p.dataset.p !== t);
      });
      if (t === 'dash') { loadDashboard(); }
      if (t === 'dates' && !loaded.dates) { loaded.dates = true; loadMeetups(); }
      if (t === 'checkin') { checkinFillDates(); checkinPaint(); }
      if (t === 'black') { blLoad(); }
      if (t === 'seat') { seatFillDates(); seatLoadStatus(); }
      if (t === 'after') { afterFillDates(); afterPaint(); afterLoadOrder(afterDate()); }
    });
  })();

  /* ── 모임 시간 ────────────────────────────────────────────
     요약 카드의 「일시」 아랫줄은 서버에 저장된 SCHED.time 을 씁니다.
     이 값을 고칠 자리가 없어 예전 값이 그대로 남아 있던 것을 되살립니다. */
  function syncTimeInput(){
    var el = document.getElementById('mt-time');   /* $a 는 아직 없을 수 있습니다 */
    if (el && document.activeElement !== el) el.value = SCHED.time || '';
  }
  on('mt-time', 'input', function(){
    SCHED.time = this.value;
    applySchedule();                       /* 뒤쪽 카드가 바로 바뀝니다 */
    var st = $a('mt-time-state'); if (st) st.textContent = '«시간 저장»을 눌러 주세요';
  });
  on('mt-time-save', 'click', function(){
    var st = $a('mt-time-state'); if (st) st.textContent = '저장 중…';
    /* 관리자 바의 저장과 같은 경로로 보냅니다.
       (문구 저장 로직을 그대로 쓰므로 다른 내용이 지워지지 않습니다) */
    var save = $a('adm-save');
    if (save) save.click();
    setTimeout(function(){ if (st) st.textContent = '저장했습니다'; }, 900);
  });


  /* ── 지난 회차 실적 (관리자) ─────────────────────────── */
  function lsFill(v){
    LAST = v || LAST;
    var d = $a('ls-date'), j = $a('ls-ja'), k = $a('ls-ko'), st = $a('ls-state');
    if (!d) return;
    if (!LAST) { d.value = ''; if (st) st.textContent = '지난 회차가 없습니다'; return; }
    d.value = LAST.date || '';
    j.value = LAST.ja;
    k.value = LAST.ko;
    if (st) st.textContent = LAST.auto ? (LAST.basis === 'attendance' ? '출석 인원(스탭 포함)으로 자동 계산됨' : '입금 확인 인원으로 자동 계산됨') : '직접 넣은 값';
    var note = d.closest('.ls-row');
    if (LAST.basis === 'attendance' && note && note.nextElementSibling) note.nextElementSibling.textContent = '첫 화면의 «지난주에는 …» 문구에 들어가는 숫자입니다. 비워 두면 실제 출석 체크 인원과 등록된 스탭으로 자동 계산됩니다. 취소·불참·대기자는 제외되며, 실제 참석 인원이 다르면 여기서 고쳐 주세요.';
    try { paintLast(); } catch (e) {}
  }
  function lsSend(body, msg){
    var st = $a('ls-state'); if (st) st.textContent = '저장 중…';
    apiPost(body).then(function(d){
      if (!d || !d.ok) throw new Error((d && d.error) || 'fail');
      lsFill(d.last);
      if (st) st.textContent = msg;
    }).catch(function(e){ if (st) st.textContent = fail(e).slice(0, 30); });
  }
  on('ls-save', 'click', function(){
    if (!LAST || !LAST.date) return;
    lsSend({ action:'laststat_save', token: ADMIN.token, date: LAST.date,
             ja: +$a('ls-ja').value || 0, ko: +$a('ls-ko').value || 0 }, '저장했습니다');
  });
  on('ls-auto', 'click', function(){
    if (!LAST || !LAST.date) return;
    lsSend({ action:'laststat_save', token: ADMIN.token, date: LAST.date, clear: true },
           '자동 계산으로 되돌렸습니다');
  });

  function loadMeetups(){
    syncTimeInput();
    apiPost({ action:'laststat', token: ADMIN.token })
      .then(function(d){ if (d && d.ok) lsFill(d.last); })
      .catch(function(){});
    if (!$a('mt-list')) return;
    $a('mt-list').innerHTML = '<p class="sg-dg-note">여는 중…</p>';
    apiPost({ action:'meetups', token: ADMIN.token }).then(function(d){
      if (!d || !d.ok) throw new Error((d && d.error) || 'fail');
      if (d.drinks) adminApplyCatalog(d.drinks);
      if (d.drink_caps) DRINK_CAPS=d.drink_caps;
      paintMeetups(d.dates || [], !!d.drink_caps);
    }).catch(function(e){
      $a('mt-list').innerHTML = '<p class="sg-dg-note">불러오지 못했습니다 (' + esc(e.message) + ')</p>';
    });
  }

  function paintMeetups(list, capsSupported){
    ADMIN_MEETUP_DATES = (list || [])
      .filter(function(m){ return m && /^\d{4}-\d{2}-\d{2}$/.test(String(m.date||'')) && !m.off; })
      .map(function(m){ return String(m.date); });
    var WD = ['일','월','화','수','목','금','토'];
    var box = $a('mt-list'); box.innerHTML = '';
    if (!list.length) { box.innerHTML = '<p class="sg-dg-note">표시할 날짜가 없습니다.</p>'; return; }
    list.forEach(function(m){
      var wd = WD[new Date(m.date + 'T00:00:00').getDay()];
      var row = document.createElement('div');
      row.className = 'mt-row' + (m.off ? ' off' : '');
      row.innerHTML =
        '<b>' + m.date.replace(/-/g, '.') + ' (' + wd + ')</b>' +
        '<span class="mt-n">' + (m.n ? m.n + '명' : '0명') + ' / ' + (+m.capacity || 61) + '명 (스탭 ' + (+m.staff_n || 0) + '명 포함)' + (m.wait_n ? ' · 대기 '+m.wait_n : '') + '</span>' +
        (m.auto ? '' : '<span class="mt-tag">추가</span>');

      var note = document.createElement('input');
      note.type = 'text'; note.placeholder = '메모'; note.value = m.note || '';
      note.className = 'mt-note';
      note.addEventListener('change', function(){ saveMeetup(m.date, m.off, note.value); });
      row.appendChild(note);

      /* 수량이 정해진 음료를 손으로 닫습니다.
         누르면 그 날짜의 신청 화면에서 «품절» 로 잠깁니다. */
      var shut = (m.closed || []).slice();
      var dbox = document.createElement('div'); dbox.className = 'mt-drinks';
      ADMIN_DRINK_CATALOG.filter(function(d){return !d.archived;}).forEach(function(drinkItem){
        var p=[drinkItem.id,drinkItem.ko];
        var b = document.createElement('button');
        b.type = 'button';
        var paint = function(){
          var on = shut.indexOf(p[0]) >= 0;
          b.classList.toggle('shut', on);
          b.textContent = p[1] + (on ? ' 품절' : '');
          b.title = on ? '누르면 다시 받습니다' : '누르면 품절 처리합니다';
        };
        paint();
        b.addEventListener('click', function(){
          var i = shut.indexOf(p[0]);
          if (i >= 0) shut.splice(i, 1); else shut.push(p[0]);
          b.disabled=true;
          var requested=shut.slice();
          apiPost({action:'meetup_save',token:ADMIN.token,date:m.date,closed:requested})
          .then(function(x){
            if(!x||!x.ok) throw Error(x&&x.error||'fail');
            m.closed=requested.slice();
            if(requested.length) CLOSED[m.date]=requested.slice(); else delete CLOSED[m.date];
            paint();try{syncDrinks();}catch(e){}if($a('sg-body')&&SG.rows.length)paintSg();checkinPaint();if($a('ck-list'))ckPaint();
          }).catch(function(e){
            shut=(m.closed||[]).slice();paint();alert('품절 상태 저장 실패: '+e.message);
          }).finally(function(){b.disabled=false;});
        });
        dbox.appendChild(b);
        if (capsSupported) {
          var limit=(DRINK_CAPS[m.date]||{})[p[0]];
          var limitBox=document.createElement('label');
          limitBox.style.cssText='display:inline-flex;align-items:center;gap:4px;font-size:12px;padding:3px 6px;border:1px solid #e5e7eb;border-radius:8px';
          var info=document.createElement('span');
          info.textContent=limit ? limit.n+'/'+limit.capacity+'잔'+(+limit.remaining<=0?' · 자동 품절':'') : '수량 제한 없음';
          var qty=document.createElement('input');qty.type='number';qty.min='0';qty.max='999';qty.step='1';qty.value=limit?limit.capacity:0;
          qty.style.cssText='width:58px;padding:3px';qty.setAttribute('aria-label',p[1]+' 최대 수량');qty.title='0 = 제한 없음. 기존 신청은 유지합니다.';
          qty.addEventListener('change',function(){
            var n=Number(qty.value);if(qty.value===''||!Number.isInteger(n)||n<0||n>999){qty.value=limit?limit.capacity:0;return;}
            qty.disabled=true;apiPost({action:'drink_cap_set',token:ADMIN.token,date:m.date,drink:p[0],capacity:n}).then(function(res){
              if(!res||!res.ok)throw Error(res&&res.error||'fail');
              DRINK_CAPS=res.drink_caps||{};limit=(DRINK_CAPS[m.date]||{})[p[0]];
              info.textContent=limit?limit.n+'/'+limit.capacity+'잔'+(+limit.remaining<=0?' · 자동 품절':''):'수량 제한 없음';
              try{syncDrinks();}catch(e){}if($a('sg-body')&&SG.rows.length)paintSg();
            }).catch(function(e){qty.value=limit?limit.capacity:0;alert('음료 수량 저장 실패: '+e.message);}).finally(function(){qty.disabled=false;});
          });limitBox.appendChild(info);limitBox.appendChild(qty);dbox.appendChild(limitBox);
        }
      });
      row.appendChild(dbox);

      var cap=document.createElement('input');
      cap.type='number';cap.min='1';cap.max='999';cap.value=+m.capacity||61;cap.className='mt-cap';cap.title='스탭 포함 총정원 (기본 61명)';
      cap.addEventListener('change',function(){m.capacity=Math.max(1,+cap.value||61);cap.value=m.capacity;saveMeetup(m.date,m.off,note.value,false,shut,m.capacity,m.waitlist_on);});
      row.appendChild(cap);

      var wait=document.createElement('button');wait.type='button';wait.className='mt-wait'+(+m.waitlist_on===0?'':' on');
      function paintWait(){wait.textContent=(+m.waitlist_on===0?'대기 OFF':'대기 ON');wait.classList.toggle('on',+m.waitlist_on!==0);}
      paintWait();
      wait.addEventListener('click',function(){m.waitlist_on=(+m.waitlist_on===0?1:0);paintWait();saveMeetup(m.date,m.off,note.value,false,shut,m.capacity,m.waitlist_on);});
      row.appendChild(wait);

      /* cf-67: 모임 전 금요일이 공휴일이면 켭니다 — 사전 준비 음료 선택·음료비 환불이 목요일 정오에 마감됩니다 */
      var hol=document.createElement('button');hol.type='button';hol.className='mt-wait mt-hol';
      function paintHol(){var on=+m.fri_holiday===1;hol.textContent=on?'목 정오 마감 (금 휴일)':'금 정오 마감';hol.classList.toggle('on',on);
        hol.title=on?'누르면 금요일 정오 마감으로 되돌립니다':'모임 전 금요일이 공휴일이면 누르세요 (목요일 정오 마감)';}
      paintHol();
      hol.addEventListener('click',function(){
        var next=+m.fri_holiday===1?0:1;hol.disabled=true;$a('mt-state').textContent='저장 중…';
        apiPost({action:'meetup_save',token:ADMIN.token,date:m.date,fri_holiday:next}).then(function(x){
          if(!x||!x.ok) throw Error(x&&x.error||'fail');
          m.fri_holiday=next;paintHol();
          if(next) EARLY[m.date]=1; else delete EARLY[m.date];
          window.IRO_EARLY=EARLY;try{syncDrinks();}catch(e){}
          $a('mt-state').textContent='저장했습니다';
        }).catch(function(e){$a('mt-state').textContent='저장하지 못했습니다 ('+e.message+')';}).finally(function(){hol.disabled=false;});
      });
      row.appendChild(hol);

      var tog = document.createElement('button');
      tog.type = 'button'; tog.className = 'mt-tog';
      tog.textContent = m.off ? '휴무' : '진행';
      tog.addEventListener('click', function(){
        m.off = !m.off; saveMeetup(m.date, m.off, note.value, true, shut);
      });
      row.appendChild(tog);
      box.appendChild(row);
    });
  }

  function saveMeetup(date, off, note, repaint, closed, capacity, waitlistOn){
    $a('mt-state').textContent = '저장 중…';
    var body = { action:'meetup_save', token: ADMIN.token, date: date, off: !!off, note: note || '' };
    if (Array.isArray(closed)) body.closed = closed;
    if (capacity !== undefined) body.capacity = capacity;
    if (waitlistOn !== undefined) body.waitlist_on = waitlistOn;
    apiPost(body)
      .then(function(d){
        $a('mt-state').textContent = (d && d.ok) ? '저장했습니다' : '저장하지 못했습니다';
        if (d && d.ok && repaint) loadMeetups();
      }).catch(function(){ $a('mt-state').textContent = '저장하지 못했습니다'; });
  }

  on('mt-add', 'click', function(){
    var v = $a('mt-new').value;
    if (!v) { $a('mt-state').textContent = '날짜를 고르세요'; return; }
    saveMeetup(v, false, '', true); $a('mt-new').value = '';
  });

  /* 정기 발송 설정 */
  var pad2 = function(n){ return (n < 10 ? '0' : '') + n; };

  /* 요일 버튼 (0=일 … 6=토) */
  (function(){
    var box = $a('dg-days'); if (!box) return;
    ['일','월','화','수','목','금','토'].forEach(function(w, i){
      var b = document.createElement('button');
      b.type = 'button'; b.dataset.d = i; b.textContent = w;
      b.setAttribute('aria-pressed', 'false');
      b.addEventListener('click', function(){
        b.setAttribute('aria-pressed', b.getAttribute('aria-pressed') === 'true' ? 'false' : 'true');
      });
      box.appendChild(b);
    });
  })();

  function dgDays(){
    return [].slice.call(document.querySelectorAll('#dg-days button'))
      .filter(function(b){ return b.getAttribute('aria-pressed') === 'true'; })
      .map(function(b){ return +b.dataset.d; });
  }

  function fillDigest(d){
    if (!$a('dg-on')) return;
    d = d || {};
    $a('dg-on').checked = !!d.on;
    $a('dg-to').value   = d.to || '';
    $a('dg-time').value = pad2(d.hour || 0) + ':' + pad2(d.minute || 0);
    var on = d.days || [];
    document.querySelectorAll('#dg-days button').forEach(function(b){
      b.setAttribute('aria-pressed', String(on.indexOf(+b.dataset.d) >= 0));
    });
  }

  on('dg-save', 'click', function(){
    $a('dg-state').textContent = '저장 중…';
    apiPost({ action:'digest_save', token: ADMIN.token,
      on: $a('dg-on').checked, to: $a('dg-to').value.trim(),
      hour: +(($a('dg-time').value || '09:00').split(':')[0]),
      minute: +(($a('dg-time').value || '09:00').split(':')[1]),
      days: dgDays()
    }).then(function(d){
      if (!d || !d.ok) return $a('dg-state').textContent = '저장하지 못했습니다';
      $a('dg-state').textContent = dgDays().length
        ? '저장했습니다' : '저장했습니다 — 요일을 하나도 안 고르면 발송되지 않습니다';
    }).catch(function(){ $a('dg-state').textContent = '저장하지 못했습니다'; });
  });

  on('dg-test', 'click', function(){
    $a('dg-state').textContent = '보내는 중…';
    apiPost({ action:'digest_test', token: ADMIN.token,
              to: $a('dg-to').value.trim() }).then(function(d){
      if (d && d.ok) {
        $a('dg-state').textContent =
          d.date.replace(/-/g, '.') + (d.past ? ' (지난 모임) ' : ' ') + d.n + '명 명단을 보냈습니다';
        return;
      }
      $a('dg-state').textContent =
        d && d.error === 'no_rows'  ? '신청 자료가 아직 없습니다'
      : d && d.error === 'no_to'    ? '받는 주소를 적어 주세요'
      : d && d.error === 'mail_off' ? 'BREVO_KEY 가 설정되지 않았습니다'
      : '보내지 못했습니다 (' + ((d && d.error) || '?') + ')';
    }).catch(function(){ $a('dg-state').textContent = '보내지 못했습니다'; });
  });

  function opsDateLabel(d){
    if(!/^\d{4}-\d{2}-\d{2}$/.test(String(d||''))) return d||'';
    var dt=new Date(d+'T00:00:00'), wd=['일','월','화','수','목','금','토'];
    return d.replace(/-/g,'.')+' ('+wd[dt.getDay()]+')';
  }
  function opsPct(a,b){ return b > 0 ? Math.round(a * 1000 / b) / 10 : null; }
  /* 소개 승인자는 입금 없이 참가 확정. 입금/현장/무료를 중복 없이 분리합니다. */
  function sgConfirmed(r){return +r.staff===1||+r.paid===1||+r.onsite===1||r.referral_state==='approved';}
  function opsPayment(x){
    if(x.confirmed!=null && x.unpaid!=null) return {confirmed:+x.confirmed||0,unpaid:+x.unpaid||0,free:+x.referral_free||0,pending:+x.referral_pending||0};
    /* 이전 Worker와도 호환: 명단이 완전한 날짜만 보정합니다. */
    var rows=(SG.rows||[]).filter(function(r){return r.date===x.date&&+r.staff!==1&&+r.waitlisted!==1;});
    if(rows.length===+x.guests){
      return {confirmed:rows.filter(sgConfirmed).length,
        unpaid:rows.filter(function(r){return !sgConfirmed(r)&&!r.referral_state;}).length,
        free:rows.filter(function(r){return r.referral_state==='approved';}).length,
        pending:rows.filter(function(r){return r.referral_state==='pending'&&!sgConfirmed(r);}).length};
    }
    return {confirmed:(+x.paid||0)+(+x.onsite||0),unpaid:null,free:0,pending:0};
  }

  /* ── 남은 시간 ────────────────────────────────────────────
     모임까지 며칠인지, 음료 마감(금요일 정오 · 금 휴일 회차는 목요일 정오)까지 몇 시간인지.
     기준 시각은 SCHED.time 과 PREORDER_LEAD_HOURS 를 그대로 씁니다. */
  function opsCountdown(date){
    var start = (typeof meetStartMs === 'function') ? meetStartMs(date) : NaN;
    if (isNaN(start)) return null;
    var now = Date.now();
    var toMeet = start - now;
    var toPre  = start - (preorderLeadHours(date) * 3600000) - now;
    /* 남은 «시간»이 아니라 «날짜»로 셉니다.
       50시간 남았을 때 D-3 이 되면 하루를 더 있는 것처럼 보입니다. */
    var kst = new Date(Date.now() + 9 * 3600000);
    var today = Date.UTC(kst.getUTCFullYear(), kst.getUTCMonth(), kst.getUTCDate());
    var a = String(date).split('-');
    var target = Date.UTC(+a[0], +a[1] - 1, +a[2]);
    var days = Math.round((target - today) / 86400000);
    return {
      dday: days <= 0 ? '오늘' : ('D-' + days),
      preOpen: toPre > 0,
      preHours: Math.floor(toPre / 3600000),
      meetHours: Math.floor(toMeet / 3600000)
    };
  }

  /* ── 오늘 할 일 ──────────────────────────────────────────
     숫자만 보고 매번 판단하지 않도록, 지금 손대야 하는 것만 남깁니다. */
  function opsTodos(d){
    var out = [], next = (d && d.next) || [], recent = (d && d.recent) || [];

    /* 지난 회차 평균 신청 — 모객이 부족한지 견줄 기준 */
    var base = recent.slice(0, 4).map(function(x){ return +x.guests || 0; });
    var avg = base.length ? base.reduce(function(a,b){return a+b;},0) / base.length : 0;

    next.forEach(function(x){
      var c = opsCountdown(x.date), when = opsDateLabel(x.date).slice(5);
      var total = +x.guests || 0, unpaid = opsPayment(x).unpaid, waiting=+x.waitlist_count||0;
      if(waiting>0) out.push(['warn', when+' · 대기 '+waiting+'명 — 취소 자리 발생 시 참가 전환']);

      if (unpaid > 0 && c && c.preOpen && c.preHours <= 36)
        out.push(['urgent', when + ' · 미입금 ' + unpaid + '명 — 음료 마감 '
          + (c.preHours >= 1 ? c.preHours + '시간' : '1시간 미만') + ' 전, 오늘 안내를 보내세요']);
      else if (unpaid > 0)
        out.push(['warn', when + ' · 미입금 ' + unpaid + '명']);

      if (+x.seat_published !== 1 && c && c.meetHours <= 72 && total > 0)
        out.push([c.meetHours <= 24 ? 'urgent' : 'warn',
          when + ' · 자리배정 ' + (+x.seat_saved === 1 ? '저장만 되어 공개 전' : '아직 안 함')
          + ' — 모임까지 ' + c.dday]);

      if (avg > 0 && total < avg * 0.4 && c && c.meetHours <= 24 * 10 && c.meetHours > 0)
        out.push(['warn', when + ' · ' + total + '명 (최근 평균 '
          + Math.round(avg) + '명) — 모객이 필요합니다']);
    });

    if (!out.length) out.push(['ok', '지금 처리할 일이 없습니다.']);
    return out;
  }
  function opsSeatText(x){
    if(+x.seat_published===1) return ['참가자 공개 중','pub'];
    if(+x.seat_saved===1) return ['배정 저장됨','saved'];
    return ['좌석 미배정',''];
  }
  /* 회차 바로가기: 기존 필터를 공유하고 서버 상태는 변경하지 않습니다. */
  function opsLinks(day) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return '';
    var rows=(SG.rows||[]).filter(function(r){return r.date===day;});
    var active=rows.filter(function(r){return +r.waitlisted!==1;});
    var unpaid=active.filter(function(r){return ckPay(r)[0]==='unpaid';}).length;
    var onsite=active.filter(ckOnsite).length;
    var done=active.filter(function(r){return +r.attended===1;}).length;
    function btn(action, label, n, disabled) {
      return '<button type="button" data-ops-go="'+action+'"'+(disabled?' disabled':'')
        +' style="background:'+(disabled?'#f2f3f4':'#f1f7f6')+';color:'+(disabled?'#767d80':'#164b46')
        +';font:inherit;font-size:13px;font-weight:600;border:1px solid #cadeda;border-radius:11px;min-width:0;min-height:44px;cursor:'+(disabled?'default':'pointer')+';padding:8px 5px;line-height:1.45;word-break:keep-all">'
        +label+(n==null?'':' <b>'+n+'</b>')+'</button>';
    }
    return '<div data-ops-round="'+day+'" role="group" aria-label="'+day+' 회차 바로가기" style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:7px;margin-top:14px">'
      +btn('unpaid','미입금',unpaid,!unpaid)+btn('onsite','현장 예정',onsite,!onsite)
      +btn('list','신청 · 음료',null,!rows.length)+btn('seat','자리 배정',null,!active.length)
      +'<div style="grid-column:1/-1;display:grid">'+btn('all','체크인 (스태프 포함)',done+' / '+active.length,!active.length)+'</div></div>'
      +'<p style="font-size:12px;color:#475864;line-height:1.55;margin:9px 0 0">'+(rows.length?'명단 기준 · 현장 예정은 수납 완료가 아닙니다.':'명단이 없습니다. 필요한 경우 신청 내역을 새로고침하세요.')+'</p>';
  }
  on('ops-next','click',function(e){
    var btn=e.target.closest('button[data-ops-go]');
    if (!btn || btn.disabled) return;
    var day=btn.closest('[data-ops-round]').dataset.opsRound, key=btn.dataset.opsGo;
    if (!(SG.rows||[]).some(function(r){return r.date===day && (key==='list'||+r.waitlisted!==1);})) {
      alert('해당 회차의 명단을 새로고침해 주세요.'); return;
    }
    if (key==='list'||key==='seat') {
      var seat=key==='seat', pane=document.querySelector('#sg-tabs button[data-t="'+key+'"]');
      if (!pane) return;
      if (seat && SEAT.result && !confirm('다른 날짜로 이동하면 저장하지 않은 자리 배정이 사라질 수 있습니다. 이동할까요?')) return;
      if (seat) seatFillDates(); else sgFillDays();
      var sel=$a(seat?'seat-date':'sg-day'), prev=sel.value;
      sel.value=day;
      if(sel.value!==day){sel.value=prev; return;}
      if (!seat) { SG.q=''; $a('sg-q').value=''; }
      if (seat && prev!==day) {
        SEAT.result=null;
        var body=$a('seat-body');
        if(body) body.textContent='저장된 자리배정을 불러오는 중…';
      }
      pane.click();
      if (!seat) sel.dispatchEvent(new Event('change',{bubbles:true}));
      else if(prev!==day) seatManualSum();
      sel.focus(); return;
    }
    if (['all','onsite','unpaid'].indexOf(key)<0) return;
    ckBuild(); ckFillDates();
    $a('ck-date').value=day;
    if ($a('ck-date').value!==day) return;
    $a('ck-q').value='';
    $a('ck-f').querySelector('button[data-f="'+key+'"]').click();
    ckOpen();
    $a('ck-list').scrollTop=0;
  });
  function opsOutcomes(d) {
    var items = (d.event || []).filter(function(x){ return /^(일반|대기) 접수 성공$/.test(x.k); });
    var count = function(label){var row=items.find(function(x){return x.k===label;});return row ? +row.n : '–';};
    return '<div class="st-sec"><h4>접수 성공 응답 · 전체 경로</h4><p>일반 <b>'+count('일반 접수 성공')+'</b> · 대기 <b>'+count('대기 접수 성공')+'</b></p>'+
      '<p style="font-size:.8rem;color:var(--muted)">계측 시작 이후의 브라우저 응답 기준입니다. 누락·중복 가능성이 있어 실제 인원은 신청 내역에서 확인하세요. – 는 기록 없음입니다.</p></div>';
  }
  function paintDashboard(){
    var nextBox=$a('ops-next'), avgBox=$a('ops-avg'), histBox=$a('ops-history');
    if(!nextBox || !avgBox || !histBox) return;
    var d=SG.dashboard;
    if(!d){ nextBox.innerHTML='<div class="ops-empty">운영 현황을 불러오는 중…</div>'; avgBox.innerHTML=''; histBox.innerHTML=''; return; }

    /* 오늘 할 일 — 카드 위에 먼저 보여줍니다 */
    var todoBox=$a('ops-todo');
    if(todoBox){var tasks=opsTodos(d), refs=(d.next||[]).filter(function(x){return opsPayment(x).pending>0;});todoBox.replaceChildren();
      if(refs.length)tasks=tasks.filter(function(t){return t[0]!=='ok';});
      refs.forEach(function(x){var li=inboxEl('li','ops-todo-warn ux-queue'), b=inboxButton('검토 명단',function(){var link=Array.from(nextBox.querySelectorAll('[data-ops-round]')).find(function(v){return v.dataset.opsRound===x.date;});if(link){uxFilters.set(x.date,'review');link.querySelector('[data-ops-go=list]').click();}},'');b.disabled=!(SG.rows||[]).some(function(r){return r.date===x.date;});li.append(inboxEl('span','',opsDateLabel(x.date)+' · 소개 검토 '+opsPayment(x).pending+'명'),b);todoBox.appendChild(li);});
      tasks.forEach(function(t){todoBox.appendChild(inboxEl('li','ops-todo-'+t[0],t[1]));});}

    var next=d.next||[];
    if(!next.length) nextBox.innerHTML='<div class="ops-empty">다가오는 모임이 없습니다.</div>';
    else nextBox.innerHTML=next.map(function(x){
      var seat=opsSeatText(x), total=+x.guests||0, ja=+x.ja||0, ko=+x.ko||0;
      /* 자리배정은 스탭을 포함해 짜므로, 국적 균형도 스탭까지 넣어 봅니다.
         스탭 국적을 따로 세지 않으므로 전체 인원만 더해 보여줍니다. */
      var withStaff=total+(+x.staff||0);
      var cd=opsCountdown(x.date);
      var jaPct=total ? Math.round(ja*100/total) : 0, koPct=Math.max(0,100-jaPct);
      var payment=opsPayment(x), confirmed=payment.confirmed;
      var paidPct=opsPct(confirmed,total);
      var repPct=opsPct(+x.repeat_count||0,total);
      var drinks=[];
      if(+x.dutch) drinks.push('더치 '+x.dutch);
      if(+x.milk) drinks.push('밀크티 '+x.milk);
      if(+x.lime) drinks.push('라임 '+x.lime);
      if(+x.grape) drinks.push('자몽 '+x.grape);
      return '<article class="ops-card">'
        +'<div class="ops-card-head"><div><div class="ops-date">'+esc(opsDateLabel(x.date))
        +(cd?' <em class="ops-dday">'+cd.dday+'</em>':'')+'</div>'
        +(cd?'<div class="ops-deadline'+(cd.preOpen?'':' over')+'">'
            +(cd.preOpen
              ? '음료 마감까지 '+(cd.preHours>=1?cd.preHours+'시간':'1시간 미만')
              : '음료 마감 지남 · 분다버그만 선택 가능')+'</div>':'')
        +(x.note?'<div class="ops-note">'+esc(x.note)+'</div>':'')+'</div><span class="ops-seat '+seat[1]+'">'+seat[0]+'</span></div>'
        +'<div class="ops-big"><b>'+total+'</b><span>명 신청</span></div>'
        +'<div class="ops-kpis">'
        +'<div class="ops-kpi"><span>국적</span><b>🇯🇵 '+ja+' / 🇰🇷 '+ko+'</b></div>'
        +'<div class="ops-kpi"><span>참가확정</span><b>'+confirmed+' / '+total+(paidPct!==null?' · '+paidPct+'%':'')+'</b><div>입금 '+x.paid+' · 현장 '+(+x.onsite||0)+' · 무료 '+payment.free+(payment.pending?' · 소개 검토 '+payment.pending:'')+'</div></div>'
        +'<div class="ops-kpi"><span>신규</span><b>'+x.new_count+'명</b></div>'
        +'<div class="ops-kpi"><span>재참가</span><b>'+x.repeat_count+'명'+(repPct!==null?' · '+repPct+'%':'')+'</b></div>'
        +'</div><div class="ops-balance"><i class="ja" style="width:'+jaPct+'%"></i><i class="ko" style="width:'+koPct+'%"></i></div>'
        +(drinks.length?'<div class="ops-drinks">음료 · '+drinks.join(' · ')+'</div>':'')
        +opsLinks(x.date)+'</article>';
    }).join('');

    var recent=d.recent||[], marked=recent.filter(function(x){return (+x.attended||0)>0;});
    var sumGuests=0,sumPaid=0,sumAtt=0,sumNo=0;
    marked.forEach(function(x){var conf=opsPayment(x).confirmed;sumGuests+=+x.guests||0;sumPaid+=conf;sumAtt+=+x.attended||0;sumNo+=Math.max(0,conf-(+x.attended||0));});
    var ar=opsPct(sumAtt,sumGuests), cr=opsPct(sumAtt,sumPaid);
    var nr=opsPct(sumNo,sumPaid);
    avgBox.innerHTML='<div><span>최근 평균 출석</span><b>'+(marked.length?(Math.round(sumAtt/marked.length*10)/10)+'명':'—')+'</b></div>'
      +'<div><span>신청 → 출석률</span><b>'+(ar===null?'—':ar+'%')+'</b></div>'
      +'<div><span>참가확정 → 출석률</span><b>'+(cr===null?'—':cr+'%')+'</b></div>'
      +'<div><span>노쇼율</span><b>'+(nr===null?'—':nr+'%')+'</b></div>';

    if(!recent.length){ histBox.innerHTML='<div class="ops-empty">지난 모임 기록이 없습니다.</div>'; return; }
    histBox.innerHTML='<div class="ops-table-wrap"><table class="ops-table"><thead><tr>'
      +'<th>날짜</th><th>신청</th><th>입금/현장/무료</th><th>출석</th><th>노쇼</th><th>출석률</th><th>신규/재참가</th>'
      +'</tr></thead><tbody>'+recent.map(function(x){
        var payment=opsPayment(x), confirmed=payment.confirmed;
        var recorded=(+x.attended||0)>0, no=recorded?Math.max(0,confirmed-(+x.attended||0)):null;
        var r1=recorded?opsPct(+x.attended||0,+x.guests||0):null, r2=recorded?opsPct(+x.attended||0,confirmed):null;
        var noRate=recorded?opsPct(no,confirmed):null;
        return '<tr><td>'+esc(opsDateLabel(x.date))+'</td><td data-l="신청">'+x.guests+'</td><td data-l="입금/현장/무료">'+x.paid+' / '+(+x.onsite||0)+' / '+payment.free+'</td>'
          +'<td data-l="출석" class="'+(recorded?'':'muted')+'">'+(recorded?x.attended:'미기록')+'</td>'
          +'<td data-l="노쇼" class="'+(recorded?'':'muted')+'">'+(recorded?no:'—')
          +(noRate===null?'':' <i class="ops-sub">'+noRate+'%</i>')+'</td>'
          +'<td data-l="출석률">'+(r1===null?'—':r1+'%')+'</td>'
          +'<td data-l="신규/재참가">'+x.new_count+' / '+x.repeat_count+'</td></tr>';
      }).join('')+'</tbody></table></div>';
  }
  function loadDashboard(force){
    if(!ADMIN.token) return;
    if(SG.dashboard && !force){ paintDashboard(); return; }
    SG.dashboard=null; paintDashboard();
    apiPost({action:'admin_dashboard',token:ADMIN.token}).then(function(d){
      if(!d || !d.ok) throw new Error((d&&d.error)||'fail');
      SG.dashboard=d; paintDashboard();
    }).catch(function(e){
      var b=$a('ops-next'); if(b) b.innerHTML='<div class="ops-empty">운영 현황을 불러오지 못했습니다 ('+esc(e.message)+')</div>';
    });
  }

  function loadSignups(){
    if (!$a('sg-body')) return;
    $a('sg-body').innerHTML = '<p class="st-empty">불러오는 중…</p>';
    apiPost({ action:'signups', token: ADMIN.token }).then(function(d){
      if (!d || !d.ok) throw new Error((d && d.error) || 'fail');
      sgSetRows(d.rows);
      try { afterSeed(); } catch (e) {}
      if (d.closed) CLOSED = d.closed;   /* 품절 버튼 상태 */
      if (d.drink_caps) DRINK_CAPS=d.drink_caps;
      if (d.drinks) adminApplyCatalog(d.drinks);
      fillDigest(d.digest); sgFillDays(); paintSg(); seatFillDates(); checkinFillDates(); checkinPaint(); loadDashboard(true);
    }).catch(function(e){
      $a('sg-body').innerHTML = '<p class="st-empty">불러오지 못했습니다 (' + esc(e.message) + ')</p>';
    });
  }

  function sgVisible(){
    var today = new Date(); today.setHours(0,0,0,0);
    return SG.rows.filter(function(r){
      if (SG.filter === 'soon' && r.date) {
        if (new Date(r.date + 'T00:00:00') < today) return false;
      }
      if (SG.filter === 'day' && r.date !== SG.day) return false;
      if (!SG.q) return true;
      return SG_COLS.some(function(c){
        return String(r[c[0]] || '').toLowerCase().indexOf(SG.q) >= 0;
      });
    });
  }

  function fallbackFutureMeetups(){
    var out=[], d=new Date(); d.setHours(0,0,0,0);
    /* 기본 운영일(일요일) 12주. 관리자 모임 날짜가 아직 안 불러와졌을 때의 안전망 */
    var add=(7-d.getDay())%7;
    d.setDate(d.getDate()+add);
    for(var i=0;i<12;i++){
      var y=d.getFullYear(), m=String(d.getMonth()+1).padStart(2,'0'), day=String(d.getDate()).padStart(2,'0');
      out.push(y+'-'+m+'-'+day);
      d.setDate(d.getDate()+7);
    }
    return out;
  }

  function staffQuickBox(){
    var box=document.createElement('div');
    box.className='stf';
    box.style.marginBottom='14px';

    var head=document.createElement('p');
    head.className='stf-h';
    head.textContent='스탭 빠른 추가';
    box.appendChild(head);

    var note=document.createElement('p');
    note.className='sg-dg-note';
    note.style.margin='0 0 8px';
    note.textContent='신청자가 아직 0명인 미래 날짜에도 스탭을 미리 추가할 수 있습니다.';
    box.appendChild(note);

    var row=document.createElement('div');
    row.className='stf-add';

    var dateSel=document.createElement('select');
    dateSel.setAttribute('aria-label','스탭 참가 날짜');
    var dates=(ADMIN_MEETUP_DATES && ADMIN_MEETUP_DATES.length ? ADMIN_MEETUP_DATES.slice() : fallbackFutureMeetups())
      .filter(function(d){ return /^\d{4}-\d{2}-\d{2}$/.test(d); });
    dates.forEach(function(d){
      var o=document.createElement('option');
      o.value=d; o.textContent=d.replace(/-/g,'.');
      dateSel.appendChild(o);
    });

    var name=document.createElement('input');
    name.type='text'; name.placeholder='이름'; name.maxLength=60;

    var nat=document.createElement('select');
    [['日本 / 일본','일본'],['韓国 / 한국','한국']].forEach(function(p){
      var o=document.createElement('option'); o.value=p[0]; o.textContent=p[1]; nat.appendChild(o);
    });

    var pick=document.createElement('select');
    var blank=document.createElement('option'); blank.value=''; blank.textContent='음료 없음'; pick.appendChild(blank);
    ADMIN_DRINK_CATALOG.filter(function(d){return !d.archived;}).forEach(function(d){var id=d.id;
      var o=document.createElement('option'); o.value=id; o.textContent=SG_DRINK[id]; pick.appendChild(o);
    });

    var add=document.createElement('button');
    add.type='button'; add.className='stf-go'; add.textContent='추가';

    function submit(){
      var d=dateSel.value, v=name.value.trim();
      if(!/^\d{4}-\d{2}-\d{2}$/.test(d)){ alert('추가할 모임 날짜를 선택해 주세요.'); return; }
      if(!v){ name.focus(); return; }
      add.disabled=true;
      apiPost({action:'staff_add',token:ADMIN.token,date:d,name:v,nat:nat.value,drink:pick.value})
        .then(function(x){
          add.disabled=false;
          if(!x || !x.ok) throw new Error((x&&x.error)==='full'?'스탭 포함 정원에 도달해 추가할 수 없습니다.':((x&&x.error)||'fail'));
          name.value='';
          loadSignups();
        })
        .catch(function(e){
          add.disabled=false;
          alert('추가하지 못했습니다. ('+fail(e)+')');
        });
    }
    add.addEventListener('click',submit);
    name.addEventListener('keydown',function(e){
      if(e.key==='Enter'){ e.preventDefault(); submit(); }
    });

    row.appendChild(dateSel); row.appendChild(name); row.appendChild(nat); row.appendChild(pick); row.appendChild(add);
    box.appendChild(row);
    return box;
  }

  (function(){var sheet=document.createElement('style');sheet.id='iro-admin-ux-style';sheet.textContent="#adm-signups{--ux-ink:#172333;--ux-sub:#4c5b6e;--ux-border:#dce3ec;--ux-bg:#f4f7fb;--ux-blue:#164eb8}\nbody.admin-on #adm-signups .sign-card{background:var(--ux-bg);color:var(--ux-ink)}\nbody.admin-on #adm-signups .stats-head{background:white;border-bottom:1px solid var(--ux-border)}\nbody.admin-on #adm-signups #sg-tabs{gap:4px}\nbody.admin-on #adm-signups #sg-tabs button{border-radius:10px;color:var(--ux-sub);min-height:44px;border:0}\nbody.admin-on #adm-signups #sg-tabs button[aria-pressed=true]{color:#143e87;background:#e8efff;border:0}\n#adm-signups :is(button,select,input,a,summary):focus-visible,#ck :is(button,select,input):focus-visible{outline:3px solid #2b69ce;outline-offset:2px}\n#adm-signups .sg-day{border:1px solid var(--ux-border);border-radius:20px;background:white;padding:clamp(10px,2vw,22px);margin:14px 0}\n#adm-signups .sg-day-h{display:flex;align-items:center;flex-wrap:wrap;gap:8px;padding:0 0 12px;margin:0;border:0;background:none}\n#adm-signups .sg-day-h>b{font-size:20px;letter-spacing:-.04em;color:var(--ux-ink)}\n#adm-signups .sg-day-h>.ux-day-note{color:var(--ux-sub);font-weight:500;margin-right:auto}\n#adm-signups .ux-metrics{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;margin:0 0 12px}\n#adm-signups .ux-metric{padding:12px 14px;border:1px solid var(--ux-border);border-radius:12px;display:grid;gap:4px;min-width:0}\n#adm-signups .ux-metric:first-child{background:#ecf2ff;border-color:#d6e3ff}\n#adm-signups .ux-metric small,#adm-signups .ux-meta,#adm-signups .ux-note,#adm-signups .ux-sectionhead small,#adm-signups .ux-pair-who small{font-size:12px;line-height:1.5;color:var(--ux-sub)}\n#adm-signups .ux-metric strong{font-size:21px;line-height:1.18;color:var(--ux-ink)}\n#adm-signups .ux-sectionhead{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:8px}\n#adm-signups .ux-sectionhead h4{font-size:16px;letter-spacing:-.025em;margin:0;color:var(--ux-ink)}\n#adm-signups .ux-pairs{padding:14px 16px;background:#f2f5fc;border:1px solid #dde5f0;border-radius:14px;margin:14px 0}\n#adm-signups .ux-pair{display:flex;gap:12px;align-items:center;justify-content:space-between;flex-wrap:wrap;padding:9px 0}\n#adm-signups .ux-pair+.ux-pair{border-top:1px solid var(--ux-border)}\n#adm-signups .ux-pair-names,#adm-signups .ux-chips,#adm-signups .ux-actions,#adm-signups .ux-history{display:flex;align-items:center;gap:7px;flex-wrap:wrap;min-width:0}\n#adm-signups .ux-pair-names{gap:14px;flex:1 1 270px}\n#adm-signups .ux-pair-who,#adm-signups .ux-identity{display:grid;gap:3px;min-width:0;overflow-wrap:anywhere}\n#adm-signups .ux-pair-who strong{font-size:15px;color:var(--ux-ink)}\n#adm-signups .ux-arrow{color:#526688;font-size:17px}\n#adm-signups .ux-quick{padding:3px 16px;display:flex;flex-wrap:wrap;gap:6px}#adm-signups .ux-quick:empty{display:none}#adm-signups .ux-quick :is(button,label){min-height:44px;font-size:13px;cursor:pointer}#adm-signups .ux-list{margin:18px 0;padding:0}#adm-signups .ux-fold,#adm-signups .ux-manage,#adm-signups .ux-edit,#adm-signups .ux-danger{margin-block:0;border-radius:0;box-shadow:none}#adm-signups .ux-fold{margin-block:8px;border-radius:10px}#adm-signups .sg-day>.sg-day-h{position:static;background:white}#adm-signups .ux-record summary{padding-block:6px;box-sizing:border-box}#adm-signups .ux-record{line-height:1.45}\n#adm-signups .ux-results{display:grid;gap:8px}\n#adm-signups .ux-record{display:block;background:#fff;border:1px solid var(--ux-border);border-radius:13px;margin:0;padding:0;min-width:0}\n#adm-signups .ux-person{display:flex;justify-content:space-between;align-items:center;gap:12px;padding:14px 16px 5px}\n#adm-signups .ux-name{font-size:16px;font-weight:750;color:var(--ux-ink);letter-spacing:-.02em}\n#adm-signups .ux-chip{display:inline-flex;align-items:center;line-height:1.4;font-weight:700;font-size:12px;padding:4px 9px;border-radius:7px;background:#edf0f4;color:#465569;overflow-wrap:anywhere}\n#adm-signups .ux-free{background:#efeafd;color:#563897}\n#adm-signups .ux-paid,#adm-signups .ux-pass{background:#e3f4ea;color:#19623f}\n#adm-signups .ux-onsite{background:#e8efff;color:#1e498c}\n#adm-signups .ux-review,#adm-signups .ux-unpaid{background:#fff1d9;color:#80510a}\n#adm-signups .ux-warn{background:#fff0ed;color:#963c35}\n#adm-signups .ux-picker{min-height:44px;max-width:100%;background:white;color:var(--ux-ink);border:1px solid var(--ux-border);border-radius:9px;padding:0 10px;font:inherit;font-size:13px}\n#adm-signups .ux-manage{padding:0 16px 3px}\n#adm-signups :is(.ux-fold,.ux-manage,.ux-edit,.ux-danger)>summary{cursor:pointer;min-height:44px;align-content:center;font-size:13px;font-weight:650;color:var(--ux-blue);overflow-wrap:anywhere}\n#adm-signups .ux-fold{background:var(--ux-bg);border-radius:10px;margin:8px 0;padding:0 12px}\n#adm-signups .ux-fold>summary{color:var(--ux-sub)}\n#adm-signups .ux-manage[open]>summary{margin-bottom:5px;border-bottom:1px solid var(--ux-border)}\n#adm-signups .ux-fields{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;padding:5px 0 12px}\n#adm-signups .ux-fields .sg-f{display:flex;min-width:0;grid-column:auto}\n#adm-signups .ux-fields .sg-f :is(select,input,textarea){max-width:100%;width:100%;min-height:44px}\n#adm-signups .ux-actions{padding:4px 0;gap:8px}\n#adm-signups .ux-actions :is(button,label),#adm-signups .ux-approve{min-height:44px;max-width:100%;width:auto;margin:0;font-size:13px}\n#adm-signups .ux-actions [hidden]{display:none!important}\n#adm-signups .ux-approve{padding:8px 12px;border-radius:9px;border:0;color:white;background:#2154af;font-weight:700;cursor:pointer}\n#adm-signups .ux-history{margin:8px 0}#adm-signups .ux-history:empty{display:none}\n#adm-signups .ux-danger{border-top:1px solid var(--ux-border)}#adm-signups .ux-danger>summary{color:#8d3c39}\n#adm-signups .ux-empty{padding:18px;background:var(--ux-bg);border-radius:10px;text-align:center;color:var(--ux-sub)}\n#adm-signups #ops-todo{gap:7px}#adm-signups #ops-next .ops-card{border:1px solid var(--ux-border);border-radius:18px}\n#adm-signups #ops-todo .ux-queue{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}\n#adm-signups .ux-queue button{border:1px solid #b6c8e9;background:white;color:#214b8f;border-radius:8px;padding:6px 12px;min-height:44px;cursor:pointer}\n#ck .ck-r:focus-within{outline:2px solid #7cafff;outline-offset:2px}\n@media(max-width:650px){#adm-signups .ux-person{align-items:flex-start;flex-direction:column;gap:8px;padding:12px 12px 3px}#adm-signups .ux-manage{padding:0 12px 3px}#adm-signups .ux-metrics{grid-template-columns:repeat(2,minmax(0,1fr))}#adm-signups .ux-fields{grid-template-columns:repeat(2,minmax(0,1fr))}#adm-signups .ux-pairs{padding:12px}#adm-signups .ux-pair{gap:5px}#adm-signups .ux-pair-names{flex-basis:100%}#adm-signups .ux-sectionhead small{flex-basis:100%}}\n@media(max-width:360px){#adm-signups .ux-fields{grid-template-columns:1fr}}";if(!document.getElementById(sheet.id))document.head.appendChild(sheet);})();
  /* admin-ux: presentation only; the Worker remains the source of truth. */
  var uxFilters = new Map();
  /* Existing-order review is independent of the signup menu's CLOSED and capacity flags.
     2027-01-03 only: milk products could not be supplied due to the holiday/expiry;
     Dutch coffee orders received after the 12/31 13:00 KST allocation cutoff need review. */
  function drinkReviewReason(r){
    if(!r || !r.date || r.absence || +r.waitlisted===1) return '';
    if(!r.drink) return +r.staff===1 ? '' : 'unselected';
    if(r.date!=='2027-01-03') return '';
    var id=String(r.drink), d=(ADMIN_DRINK_CATALOG||[]).find(function(x){return x.id===id;});
    var name=[id,SG_DRINK[id],d&&d.ko,d&&d.ja].filter(Boolean).join(' ');
    if(/milk|밀크티|우유|ミルク|牛乳/i.test(name)) return 'expiry';
    if(id==='dutch'){
      var t=Number(r.createdAt);
      if(Number.isFinite(t)&&t>0&&t<1000000000000)t*=1000;
      if(!Number.isFinite(t)||t<=0)t=Date.parse(r.createdAt);
      if(Number.isFinite(t)&&t>Date.parse('2026-12-31T13:00:00+09:00'))return 'late';
    }
    return '';
  }
  function drinkNeedsReview(r){return !!drinkReviewReason(r);}
  function drinkReviewLabel(r,lang){
    return drinkReviewReason(r)==='unselected' ? (lang==='ja'?'ドリンク未確定':'음료 미확정')
      : (lang==='ja'?'ドリンク変更が必要':'음료 변경 필요');
  }
  function drinkReviewBadge(r,lang){
    var b=inboxEl('span','iro-drink-review','● '+drinkReviewLabel(r,lang));
    b.style.cssText='display:inline-flex;align-items:center;max-width:100%;width:max-content;white-space:normal;overflow-wrap:anywhere;background:#fff1d7;color:#854b00;border:1px solid #f0c47d;border-radius:7px;padding:3px 8px;font-size:12px;font-weight:750;line-height:1.35;margin:3px 0;';
    b.title=lang==='ja'?'この注文についてスタッフの確認が必要です。':'이 기존 주문은 음료 확인 또는 변경이 필요합니다.';
    return b;
  }
  function uxDisclosure(title,cls){
    var d=inboxEl('details',cls||'ux-fold'); d.appendChild(inboxEl('summary','',title));return d;
  }
  function uxPay(r){
    if(r.referral_state==='approved') return ['free','소개 승인 · 음료 무료'];
    if(+r.paid===1) return ['paid','입금 완료'];
    if(+r.onsite===1) return ['onsite','현장결제 예정'];
    if(r.referral_state==='pending') return ['review','소개 검토 중'];
    if(+r.waitlisted===1) return ['muted','대기 명단'];
    return ['unpaid','미입금'];
  }
  function uxChip(kind,label){return inboxEl('span','ux-chip ux-'+kind,label);}
  function uxName(r){return String(r.name||'이름 미등록');}
  function uxNat(r){var n=sgNatCanonical(r.nat);return /^日本/.test(n)||/^japan$/i.test(String(r.nat).trim())?'일본':/^韓国/.test(n)?'한국':n?'기타':'국적 미등록';}
  function uxRow(row,r){
    var children=Array.from(row.children), head=inboxEl('div','ux-person'),identity=inboxEl('div','ux-identity'),chips=inboxEl('div','ux-chips');
    var pay=uxPay(r);
    identity.appendChild(inboxEl('strong','ux-name',uxName(r)));
    var meta=inboxEl('small','ux-meta');function syncMeta(){var nick=String(r.memo||'').match(/^소모임 닉네임: ([^\r\n]+)/);meta.textContent=[uxNat(r),SG_DRINK[r.drink]||r.drink||'음료 미선택',nick&&'소모임 '+nick[1]].filter(Boolean).join(' · ');}syncMeta();row._syncMeta=syncMeta;identity.appendChild(meta);
    if(drinkNeedsReview(r))chips.appendChild(drinkReviewBadge(r,'ko'));
    chips.appendChild(uxChip(pay[0],pay[1]));
    if(friendState(r)&&+r.paid===1&&pay[0]!=='paid')chips.appendChild(uxChip('paid','입금 기록 있음'));
    if(r.referral_state==='pending'&&pay[0]!=='review')chips.appendChild(uxChip('review','소개 검토 중'));
    if(somoimState(r)!=='exempt'){var sc=uxChip(somoimState(r)==='confirmed'?'pass':'review','소모임 '+SOMOIM_LABELS[somoimState(r)]);sc.dataset.somoimControl='yes';sc.style.display=somoimSupported?'':'none';chips.appendChild(sc);}
    if(r.absence)chips.appendChild(uxChip('warn',ABS_LABEL[r.absence]||'불참 기록'));
    else if(+r.attended===1)chips.appendChild(uxChip('pass','출석 완료'));
    head.append(identity,chips);
    var ops=uxDisclosure('신청 관리','ux-manage'),actions=inboxEl('div','ux-actions'),fields=uxDisclosure('신청 정보 수정','ux-edit'),grid=inboxEl('div','ux-fields'),danger=uxDisclosure('취소·환불 및 제한','ux-danger'),dangerBox=inboxEl('div','ux-actions');
    var notes=inboxEl('div','ux-history'), quick=inboxEl('div','ux-quick');
    /* The most useful next step is outside the drawer; mutations use existing controls. */
    var unresolved=somoimState(r)!=='exempt'&&somoimState(r)!=='confirmed';
    var quickPay=!unresolved&&!r.absence&&!+r.waitlisted&&!+r.paid&&!+r.onsite&&!friendState(r);

    children.forEach(function(n){
      if(n.matches('.sg-more-btn')){n.remove();return;}
      if(n.matches('.sg-paid,.sg-onsite')&&!n.hasAttribute('data-somoim-control')&&!n.hasAttribute('data-referral-manual')&&(friendState(r)||+r.waitlisted===1)){n.hidden=true;actions.appendChild(n);return;}
      if(n.matches('.sg-f'))grid.appendChild(n);
      else if(n.matches('.sg-del,.sg-unp-btn,.sg-bl-btn,.unp-back'))dangerBox.appendChild(n);
      else if(n.matches('.sg-visit,.sg-abs,.sg-dup,.sg-bl,.sg-wait')){if(n.matches('.sg-bl,.sg-dup'))chips.appendChild(n);else notes.appendChild(n);}
      else if(!r.absence&&unresolved&&n.matches('button[data-somoim-control]'))quick.appendChild(n);
      else if(quickPay&&n.matches('.sg-paid')){n.querySelector('span').textContent='입금 확인 처리';quick.appendChild(n);}
      else if(n.matches('.sg-wait-promote'))quick.appendChild(n);
      else actions.appendChild(n);
    });
    fields.appendChild(grid);danger.appendChild(dangerBox);
    ops.append(actions,notes,fields,danger);row.classList.add('ux-record','open');row.append(head,quick,ops);
  }
  function uxRole(r){return r.referral_role==='host'?'초대한 사람':r.referral_role==='guest'?'초대받은 사람':'역할 미확인';}
  function uxRefRows(list, pool){
    var visible=list.filter(function(r){return !!friendState(r);});
    if(!visible.length)return null;
    function opposite(r){
      if(!sgNormName(r.referral_partner)||!sgNormName(r.name))return [];
      return pool.filter(function(x){return x.id!==r.id&&x.date===r.date&&x.referral_state===r.referral_state&&
        ((r.referral_role==='host'&&x.referral_role==='guest')||(r.referral_role==='guest'&&x.referral_role==='host'))&&
        sgNormName(x.name)===sgNormName(r.referral_partner)&&sgNormName(x.referral_partner)===sgNormName(r.name);});
    }
    var board=inboxEl('section','ux-pairs'),seen=new Set(),hdr=inboxEl('div','ux-sectionhead');
    hdr.append(inboxEl('h4','','소개 내역'),inboxEl('small','','소개 혜택과 실제 입금은 별개예요.'));board.appendChild(hdr);
    visible.forEach(function(r){
      if(seen.has(r.id))return;
      var opts=opposite(r),x=opts.length===1&&opposite(opts[0]).length===1?opts[0]:null;
      var card=inboxEl('div','ux-pair'),p=inboxEl('div','ux-pair-names');
      function item(person){var n=inboxEl('div','ux-pair-who');n.append(inboxEl('small','',uxRole(person)),inboxEl('strong','',uxName(person)));return n;}
      seen.add(r.id);
      var host=r.referral_role==='host'?r:x, guest=r.referral_role==='guest'?r:x;
      if(x){seen.add(x.id);p.append(item(host),inboxEl('span','ux-arrow','→'),item(guest));}
      else {p.append(item(r),inboxEl('span','ux-note','기재한 상대: '+(r.referral_partner||'없음')+' · '+(opts.length?'동명이인 확인 필요':'상대 신청 확인 필요')));}
      card.append(p,uxChip(r.referral_state==='approved'?'free':'review',friendState(r)));
      if(host&&x&&r.referral_state==='pending'){var safety=inboxEl('div');friendPair(safety,host);var button=safety.querySelector('button');if(button){button.className='ux-approve';card.appendChild(button);}}
      board.appendChild(card);
    });return board;
  }
  function uxRoster(wrap,day,list){
    var guests=list.filter(function(x){return +x.staff!==1;});
    var board=uxRefRows(guests,(SG.rows||[]).filter(function(x){return x.date===day&&+x.staff!==1;}));
    if(board)wrap.appendChild(board);
    var section=inboxEl('section','ux-list'),bar=inboxEl('div','ux-sectionhead'),filter=inboxEl('select','ux-picker');
    filter.setAttribute('aria-label',day+' 참가자 상태 필터');
    var modes=[
      ['all','전체 참가자',function(){return true;}],['drink','음료 변경/확인 필요',drinkNeedsReview],['review','소개 검토',function(x){return x.referral_state==='pending';}],
      ['free','소개 승인',function(x){return x.referral_state==='approved';}],['unpaid','미입금',function(x){return !x.absence&&uxPay(x)[0]==='unpaid';}],
      ['onsite','현장결제 예정',function(x){return !x.absence&&uxPay(x)[0]==='onsite';}],
      ['paid','입금 완료',function(x){return +x.paid===1;}],['somoim','소모임 확인 필요',function(x){return ['','candidate','not_applied'].includes(somoimState(x));}],
      ['attended','출석 완료',function(x){return +x.attended===1;}],['wait','참가 대기',function(x){return +x.waitlisted===1;}]];
    modes.forEach(function(m){var o=inboxEl('option','',m[1]+' ('+guests.filter(m[2]).length+')');o.value=m[0];filter.appendChild(o);});
    filter.value=uxFilters.get(day)||'all';
    bar.append(inboxEl('h4','','참가자 명단'),filter);section.appendChild(bar);
    var counter=inboxEl('p','ux-note');counter.setAttribute('aria-live','polite');section.appendChild(counter);
    var results=inboxEl('div','ux-results');section.appendChild(results);
    function draw(){var m=modes.find(function(y){return y[0]===filter.value;})||modes[0],shown=guests.filter(m[2]);results.replaceChildren();
      counter.textContent=(SG.q?'검색 결과에서 ':'')+'참가자 '+shown.length+'명 표시 · 스태프는 별도 명단';
      shown.forEach(function(x){results.appendChild(sgRow(x));});
      if(!shown.length)results.appendChild(inboxEl('p','ux-empty','이 조건에 해당하는 참가자가 없습니다.'));
    }
    filter.onchange=function(){uxFilters.set(day,filter.value);draw();};draw();wrap.appendChild(section);
  }
  function uxMetric(title,value){var b=inboxEl('div','ux-metric');b.append(inboxEl('small','',title),inboxEl('strong','',value));return b;}

  function paintSg(){
    var rows = sgVisible(), box = $a('sg-body');
    box.innerHTML = '';
    var toolsFold=uxDisclosure('스태프 빠른 추가');toolsFold.appendChild(staffQuickBox());box.appendChild(toolsFold);
    var refunded=refundVisible();
    if(refunded.length) box.appendChild(refundHistory(refunded));
    var opsCancelled=operatorCancelVisible();
    if(opsCancelled.length)box.appendChild(operatorCancelHistory(opsCancelled));
    if (!rows.length) {
      var empty=document.createElement('p');
      empty.className='st-empty';
      empty.textContent='해당하는 신청이 없습니다.';
      box.appendChild(empty);
      return;
    }

    var groups = {}, order = [];
    rows.forEach(function(r){
      var k = r.date || '날짜 미정';
      if (!groups[k]) { groups[k] = []; order.push(k); }
      groups[k].push(r);
    });
    order.sort();
    if (SG.filter === 'all') order.reverse();   /* 전체 보기는 최근 모임부터 */

    var WD = ['일','월','화','수','목','금','토'];
    order.forEach(function(k){
      var list = groups[k];
      var wrap = document.createElement('section'); wrap.className = 'sg-day';

      var h = document.createElement('div'); h.className = 'sg-day-h';
      var label = k;
      if (/^\d{4}-\d{2}-\d{2}$/.test(k)) {
        var dt = new Date(k + 'T00:00:00');
        label = k.replace(/-/g, '.') + ' (' + WD[dt.getDay()] + ')';
      }
      var dropped = (SG.dropped || []).filter(function(x){ return (x.date || '날짜 미정') === k; });
      var sN = list.filter(function(x){ return +x.staff === 1; }).length;
      var gN = list.length - sN;
      var paidN = list.filter(function(x){ return +x.staff !== 1 && +x.paid === 1; }).length;
      var onsiteN = list.filter(function(x){ return +x.staff !== 1 && +x.onsite === 1; }).length;
      var freeN = list.filter(function(x){return +x.staff!==1&&+x.waitlisted!==1&&x.referral_state==='approved';}).length;
      var confirmedN=list.filter(function(x){return +x.waitlisted!==1&&sgConfirmed(x);}).length;
      var attN = list.filter(function(x){ return +x.staff !== 1 && +x.attended === 1; }).length;
      var jaN = list.filter(function(x){ return /日本|일본/.test(x.nat || ''); }).length;
      var otherN=list.filter(function(x){return uxNat(x)==='기타'||uxNat(x)==='국적 미등록';}).length;
      jaN=list.filter(function(x){return uxNat(x)==='일본';}).length;
      h.append(inboxEl('b','',label),inboxEl('span','ux-day-note',(SG.q?'검색 결과 ':'전체 ')+list.length+'명 · 일본 '+jaN+' · 한국 '+(list.length-jaN-otherN)+(otherN?' · 기타/미등록 '+otherN:'')+' · 스태프 '+sN+' · 일반 출석 '+attN+'/'+gN+(dropped.length?' · 미입금 취소 '+dropped.length:'')));

      /* 주 2회 이상 운영해도 날짜별 명단이 섞이지 않도록
         각 날짜 제목에서 바로 그 날짜 명단표를 받을 수 있게 합니다. */
      if (/^\d{4}-\d{2}-\d{2}$/.test(k)) {
        var rb = document.createElement('a');
        rb.className = 'sg-day-roster';
        rb.textContent = '명단표';
        rb.setAttribute('role', 'button');
        prepareRosterLink(rb, k, list.slice());
        /* 체크인에서 출석을 바꾼 뒤 바로 받아도 최신 ✓/불참이 들어가도록 누르는 순간 다시 만듭니다 */
        (function(rb, k, list){ rb.addEventListener('click', function(){ prepareRosterLink(rb, k, list); }); })(rb, k, list.slice());
        h.appendChild(rb);
        /* 미입금 안내(독촉) 메일 — 다가오는 모임에 입금·현장지불 처리가 안 된 사람이 있을 때만 (2026-10-02) */
        var unpaid = list.filter(remindEligible);
        if (unpaid.length) {
          var rmb = document.createElement('button');
          rmb.type = 'button'; rmb.className = 'sg-day-remind';
          rmb.textContent = '미입금 ' + unpaid.length + '명 안내 메일';
          rmb.addEventListener('click', function(){ remindOpen(unpaid, k); });
          h.appendChild(rmb);
        }
      }
      wrap.appendChild(h);
      var metrics=inboxEl('div','ux-metrics');metrics.append(uxMetric('참가 확정 · 스태프 포함',confirmedN+' / '+list.length),uxMetric('입금 완료 · 일반',paidN+'명'),uxMetric('소개 승인 · 무료',freeN+'명'),uxMetric('현장결제 예정',onsiteN+'명'));wrap.appendChild(metrics);
      var extras=uxDisclosure('운영 세부 정보 · 음료 및 소모임');extras.appendChild(somoimSummary(list));

      /* 카페에 미리 알려주실 잔 수 */
      var tally = document.createElement('p');
      tally.className = 'sg-tally';
      tally.textContent = sgDrinkTally(list);
      extras.appendChild(tally);

      /* 수량이 정해진 음료를 그 날짜에 한해 닫습니다 */
      if (/^\d{4}-\d{2}-\d{2}$/.test(k)) extras.appendChild(soldoutRow(k));
      wrap.appendChild(extras);

      var guests = list.filter(function(r){ return +r.staff !== 1; });
      var staff  = list.filter(function(r){ return +r.staff === 1; });
      uxRoster(wrap,k,list);
      if (dropped.length) wrap.appendChild(unpBox(dropped));
      if (/^\d{4}-\d{2}-\d{2}$/.test(k)) {
        wrap.appendChild(staffBox(k, staff));
      } else if (staff.length) {
        /* 날짜가 비어 있는 과거/비정상 데이터는 표시만 하고, bad_date가 나는 추가 폼은 만들지 않습니다. */
        var legacy=document.createElement('p');
        legacy.className='sg-dg-note';
        legacy.textContent='날짜가 없는 기존 스탭 데이터입니다. 새 스탭은 위의 「스탭 빠른 추가」에서 날짜를 선택해 추가해 주세요.';
        wrap.appendChild(legacy);
      }
      box.appendChild(wrap);
    });
  }

  /* ── 스탭 ─────────────────────────────────────────────────
     이름과 음료만 넣습니다. 참가 인원에는 세지 않고,
     음료 잔 수와 명단·CSV 에는 함께 들어갑니다. */
  function staffBox(date, list){
    var box = document.createElement('div');
    box.className = 'stf';

    var head = document.createElement('p');
    head.className = 'stf-h';
    head.textContent = '스탭' + (list.length ? ' ' + list.length + '명' : '');
    box.appendChild(head);

    if (list.length) {
      var chips = document.createElement('div');
      chips.className = 'stf-list';
      list.forEach(function(r){
        var c = document.createElement('span');
        c.className = 'stf-chip';
        var natShort = /日本|일본/.test(r.nat || '') ? '일본'
                     : (/韓国|한국/.test(r.nat || '') ? '한국' : '');
        c.appendChild(document.createTextNode(
          r.name
          + (natShort ? ' · ' + natShort : '')
          + (r.drink ? ' · ' + (SG_DRINK[r.drink] || r.drink) : '')));

        var x = document.createElement('button');
        x.type = 'button'; x.textContent = '✕'; x.setAttribute('aria-label', '빼기');
        x.addEventListener('click', function(){
          if (!confirm(r.name + ' 님을 스탭 명단에서 뺍니다.')) return;
          x.disabled = true;
          apiPost({ action:'signup_del', token: ADMIN.token, id: r.id })
            .then(function(d){
              if (!d || !d.ok) throw new Error('fail');
              loadSignups();
            })
            .catch(function(){ x.disabled = false; alert('빼지 못했습니다.'); });
        });
        c.appendChild(x);
        chips.appendChild(c);
      });
      box.appendChild(chips);
    }

    /* 추가 줄 */
    var row = document.createElement('div');
    row.className = 'stf-add';

    var name = document.createElement('input');
    name.type = 'text'; name.placeholder = '이름'; name.maxLength = 60;

    var nat = document.createElement('select');
    [['日本 / 일본','일본'],['韓国 / 한국','한국']].forEach(function(p){
      var o = document.createElement('option');
      o.value = p[0]; o.textContent = p[1];
      nat.appendChild(o);
    });

    var pick = document.createElement('select');
    var blank = document.createElement('option');
    blank.value = ''; blank.textContent = '음료 없음';
    pick.appendChild(blank);
    ADMIN_DRINK_CATALOG.filter(function(d){return !d.archived;}).forEach(function(d){var id=d.id;
      var o = document.createElement('option');
      o.value = id; o.textContent = SG_DRINK[id];
      pick.appendChild(o);
    });

    var add = document.createElement('button');
    add.type = 'button'; add.className = 'stf-go'; add.textContent = '추가';
    function submit(){
      var v = name.value.trim();
      if (!v) { name.focus(); return; }
      add.disabled = true;
      apiPost({ action:'staff_add', token: ADMIN.token,
                date: date, name: v, nat: nat.value, drink: pick.value })
        .then(function(d){
          add.disabled = false;
          if (!d || !d.ok) throw new Error((d&&d.error)==='full'?'스탭 포함 정원에 도달해 추가할 수 없습니다.':(d&&d.error)==='drink_soldout'?'해당 음료 수량이 마감되었습니다.':((d && d.error) || 'fail'));
          loadSignups();
        })
        .catch(function(e){ add.disabled = false; alert('추가하지 못했습니다. (' + fail(e) + ')'); });
    }
    add.addEventListener('click', submit);
    name.addEventListener('keydown', function(e){ if (e.key === 'Enter') { e.preventDefault(); submit(); } });

    row.appendChild(name); row.appendChild(nat); row.appendChild(pick); row.appendChild(add);
    box.appendChild(row);
    return box;
  }

  /* ── 품절 버튼 ────────────────────────────────────────── */
  function soldoutRow(date){
    var box = document.createElement('div');
    box.className = 'so-row';
    var lab = document.createElement('span');
    lab.className = 'so-lab'; lab.textContent = '품절 처리';
    box.appendChild(lab);

    ADMIN_DRINK_CATALOG.filter(function(d){return !d.archived;}).forEach(function(d){var id=d.id;
      var on = ((CLOSED[date] || []).indexOf(id) >= 0);
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'so-chip' + (on ? ' on' : '');
      var lim=(DRINK_CAPS[date]||{})[id];
      b.textContent = SG_DRINK[id] + (on ? ' 수동 품절' : '') + (lim?' · '+lim.n+'/'+lim.capacity+'잔'+(+lim.remaining<=0?' 자동 품절':''):'');
      b.title='신규 음료 신청만 마감합니다. 기존 주문 변경 여부와 수량 자동 품절은 별도입니다.';
      b.addEventListener('click', function(){
        var cur = (CLOSED[date] || []).slice();
        var i = cur.indexOf(id);
        if (i >= 0) cur.splice(i, 1); else cur.push(id);
        b.disabled = true;
        apiPost({ action:'meetup_save', token: ADMIN.token, date: date, closed: cur })
          .then(function(d){
            b.disabled = false;
            if (!d || !d.ok) throw new Error((d && d.error) || 'fail');
            if (cur.length) CLOSED[date] = cur; else delete CLOSED[date];
            paintSg();checkinPaint();if($a('ck-list'))ckPaint();
            try { syncDrinks(); } catch (e) {}
          })
          .catch(function(){ b.disabled = false; alert('바꾸지 못했습니다.'); });
      });
      box.appendChild(b);
    });
    return box;
  }

  function sgDrinkTally(list){
    var out = [], none = 0;
    Object.keys(SG_DRINK).forEach(function(k){
      var n = list.filter(function(x){ return x.drink === k; }).length;
      if (n) out.push(SG_DRINK[k] + ' ' + n);
    });
    none = list.filter(function(x){ return !x.drink; }).length;
    if (none) out.push('미선택 ' + none);
    return out.length
      ? '음료 — ' + out.join(' · ') + '  (모두 ' + list.length + '잔)'
      : '음료 — 없음';
  }
  function paintSgTally(){ paintSg(); }

  function sgNormName(v){
    try{return String(v||'').normalize('NFKC').replace(/\s+/g,'').toLocaleLowerCase('ko-KR');}
    catch(e){return String(v||'').replace(/\s+/g,'').toLowerCase();}
  }
  function sgSameNameCount(r){
    if(!r || !r.date || +r.staff===1) return 0;
    var k=sgNormName(r.name);
    return (SG.rows||[]).filter(function(x){
      return +x.staff!==1 && x.date===r.date && sgNormName(x.name)===k;
    }).length;
  }

  function sgNatCanonical(v){
    var t=String(v||'').trim();
    if(/日本|일본|^jp$|^ja$/i.test(t)) return '日本 / 일본';
    if(/韓国|한국|^kr$|^ko$/i.test(t)) return '韓国 / 한국';
    if(t) return 'その他 / 그 외';
    return '';
  }

  function sgCreatedText(v){
    if(v===undefined || v===null || v==='') return '—';
    var n=Number(v);
    /* 예전 데이터가 초 단위 timestamp인 경우도 같이 처리 */
    if(Number.isFinite(n) && n>0 && n<1000000000000) n*=1000;
    var d=Number.isFinite(n) && n>0 ? new Date(n) : new Date(v);
    if(!d || isNaN(d.getTime())) return '—';
    try{
      return d.toLocaleString('ko-KR',{
        timeZone:'Asia/Seoul',
        year:'numeric',month:'2-digit',day:'2-digit',
        hour:'2-digit',minute:'2-digit',
        hour12:false
      }).replace(/\.$/,'');
    }catch(e){
      return d.toLocaleString('ko-KR');
    }
  }

  function friendState(r){return r.referral_state==='approved'?'음료 무료':r.referral_state==='pending'?'소개 검토 중':'';}
  function friendPair(row,r){
    if(!friendState(r))return;
    var box=document.createElement('div');box.className='sg-friend';
    box.textContent=friendState(r)+' · '+(r.referral_role==='host'?'초대한 사람':'초대받은 사람')+' · 상대: '+r.referral_partner;
    row.appendChild(box);
    if(r.referral_state!=='pending'||r.referral_role!=='host')return;
    function key(t){return String(t||'').normalize('NFKC').replace(/\s+/g,'').toLowerCase();}
    function active(x){return x.referral_state==='pending'&&!x.absence&&!+x.waitlisted&&!+x.staff&&!+x.paid&&!+x.onsite;}
    if(!active(r)||r.date<kstToday())return;
    var pairs=SG.rows.filter(function(x){return active(x)&&["日本/日本","日本/일본","일본","日本","japan","jp"].includes(key(x.nat))&&String(x.email||"").trim().toLowerCase()!==String(r.email||"").trim().toLowerCase()&&x.date===r.date&&x.referral_role==='guest'&&x.id!==r.id&&key(x.name)===key(r.referral_partner)&&key(x.referral_partner)===key(r.name);});
    if(pairs.length!==1){box.textContent+=pairs.length?' · 동명이인 확인 필요':' · 상대 신청 확인 필요';return;}
    var x=pairs[0],b=document.createElement('button');b.type='button';b.textContent='두 명 음료 무료 승인';
    b.onclick=function(){
      if(!confirm(r.date+' · '+r.name+' / '+x.name+' 두 분의 음료비 면제를 승인하고 안내 메일을 보낼까요?'))return;
      b.disabled=true;
      apiPost({action:'referral_approve',token:ADMIN.token,id:r.id,partner_id:x.id}).then(function(d){
        if(!d||!d.ok)throw Error('conflict');
        if(d.already)alert("이미 승인된 소개입니다.");else if(d.mail_failed)alert('승인 완료 · 안내 메일 '+d.mail_failed+'건 발송 실패');else if(d.mail_sent===2)alert("승인 완료 · 두 분께 안내 메일을 보냈습니다.");
        blAfterChange();
      }).catch(function(){b.disabled=false;alert('승인 결과를 확인하지 못했습니다. 명단을 새로고침하고 두 분의 신청 상태를 확인해 주세요.');});
    };
    box.appendChild(b);
  }

  function friendManualEligible(r){
    return (!r.referral_state||r.referral_state==='pending')&&!r.absence&&!+r.waitlisted&&!+r.staff&&!+r.onsite&&!+r.attended&&r.date>=kstToday()&&String(r.email||'').includes('@');
  }
  function friendManual(row,r){
    if(!friendManualEligible(r))return;
    var b=document.createElement('button');b.type='button';b.className='sg-onsite';b.dataset.referralManual='yes';b.style.display=referralManualSupported?'':'none';b.textContent='소개 연결';
    b.onclick=function(){
      if(!referralManualSupported)return;
      var panel=document.createElement('div');panel.className='sg-friend';
      var info=document.createElement('span');info.textContent=r.name+' · '+r.date+' · 소개 상대 선택';panel.appendChild(info);
      var role=document.createElement('select');role.setAttribute('aria-label','신청자의 소개 역할');
      [['host','초대한 사람'],['guest','초대받은 사람']].forEach(function(z){var o=document.createElement('option');o.value=z[0];o.textContent=z[1];role.appendChild(o);});
      role.value=r.referral_role==='guest'?'guest':'host';panel.appendChild(role);
      var sel=document.createElement('select');sel.setAttribute('aria-label','같은 회차 소개 상대');sel.style.maxWidth='100%';panel.appendChild(sel);
      function japanese(v){return ['日本/日本','日本/일본','일본','日本','japan','jp'].includes(String(v||'').normalize('NFKC').replace(/\s+/g,'').toLowerCase());}
      function options(){
        sel.replaceChildren();var z=document.createElement('option');z.value='';z.textContent='상대방 선택';sel.appendChild(z);
        SG.rows.filter(function(x){return x.id!==r.id&&x.date===r.date&&friendManualEligible(x)&&String(x.email).trim().toLowerCase()!==String(r.email).trim().toLowerCase()&&(role.value==='guest'?japanese(r.nat):japanese(x.nat));}).forEach(function(x){
          var o=document.createElement('option');o.value=x.id;o.textContent=x.name+' · '+x.email+' · '+(+x.paid?'입금':friendState(x)||'일반 신청');sel.appendChild(o);
        });
      }
      role.onchange=options;options();
      var yes=document.createElement('button');yes.type='button';yes.textContent='두 명 음료 무료 승인';panel.appendChild(yes);
      var close=document.createElement('button');close.type='button';close.textContent='닫기';panel.appendChild(close);
      close.onclick=function(){panel.remove();b.disabled=false;};
      yes.onclick=function(){
        var x=SG.rows.find(function(z){return z.id===sel.value;});if(!x)return alert('소개 상대를 선택해 주세요.');
        var h=role.value==='host'?r:x,g=role.value==='host'?x:r;
        var pay=[h,g].filter(function(z){return +z.paid===1;});
        if(pay.length&&!confirm(pay.map(function(z){return z.name;}).join(', ')+' 님은 기존 입금 기록이 있습니다. 실제 음료비 환불을 이미 완료하셨나요?\n이 버튼은 송금하지 않습니다. 확인하면 기존 입금 기록을 음료 무료로 전환합니다.'))return;
        if(!confirm(h.date+' · 초대한 사람: '+h.name+' / 초대받은 사람: '+g.name+'\n두 분에게 음료 무료 혜택을 적용하고 안내 메일을 보낼까요?'))return;
        yes.disabled=true;close.disabled=true;
        apiPost({action:'referral_manual',token:ADMIN.token,host_id:h.id,guest_id:g.id,refunded_ids:pay.map(function(z){return z.id;})}).then(function(d){
          if(!d||!d.ok)throw new Error((d&&d.error)||'conflict');
          alert(d.already?'이미 승인된 소개입니다.':d.mail_failed?'승인 완료 · 안내 메일 '+d.mail_failed+'건 발송 실패':'승인 완료 · 두 분께 안내 메일 발송');
          blAfterChange();
        }).catch(function(){yes.disabled=false;close.disabled=false;alert('소개 승인 결과를 확인하지 못했습니다. 명단을 새로고침해 주세요.');});
      };
      b.disabled=true;b.after(panel);
    };
    row.appendChild(b);
    if(r.referral_state==='pending'){
      var clear=document.createElement('button');clear.type='button';clear.className='sg-onsite';clear.dataset.referralManual='yes';clear.style.display=referralManualSupported?'':'none';clear.textContent='소개 해제';
      clear.onclick=function(){
        if(!confirm(r.name+' 님의 소개 검토를 해제하고 일반 신청으로 전환할까요?\n신청·결제 기록은 유지하고 자동 메일은 보내지 않습니다.'))return;
        clear.disabled=true;apiPost({action:'referral_clear',token:ADMIN.token,id:r.id}).then(function(d){if(!d||!d.ok)throw Error('conflict');blAfterChange();}).catch(function(){clear.disabled=false;alert('소개 해제 결과를 확인하지 못했습니다. 명단을 새로고침해 주세요.');});
      };
      row.appendChild(clear);
    }
  }

  /* Do not equate unmatched public thumbnails with an unregistered participant. */
  var SOMOIM_LABELS={'':'미확인',candidate:'대조 후보',confirmed:'신청 확인',not_applied:'미신청 확인',exempt:'확인 제외'};
  function somoimState(r){
    if(+r.staff===1||+r.waitlisted===1||r.absence||(sgNatCanonical(r.nat)==='日本 / 일본'||/^japan$/i.test(String(r.nat||'').trim())))return 'exempt';
    return ['candidate','confirmed','not_applied'].includes(r.somoim_status)?r.somoim_status:'';
  }
  function somoimSummary(list){
    var p=document.createElement('p');p.className='sg-tally';p.dataset.somoimControl='yes';p.style.display=somoimSupported?'':'none';
    var counts={'':0,candidate:0,confirmed:0,not_applied:0,exempt:0};
    list.forEach(function(r){counts[somoimState(r)]++;});
    p.textContent='소모임 · 확인 '+counts.confirmed+' · 후보 '+counts.candidate+' · 미확인 '+counts['']+' · 미신청 '+counts.not_applied+' · 제외 '+counts.exempt+'  |  운영진 전용 · 자동메일 없음';
    return p;
  }
  function somoimControl(row,r){
    if(sgNatCanonical(r.nat)==='日本 / 일본'||/^japan$/i.test(String(r.nat||'').trim()))return;
    var b=document.createElement('button');b.type='button';b.className='sg-onsite';b.dataset.somoimControl='yes';b.style.display=somoimSupported?'':'none';
    b.setAttribute('aria-label','소모임 신청 상태: '+(r.name||''));
    var state=somoimState(r);
    b.textContent='소모임 · '+SOMOIM_LABELS[state];b.classList.toggle('on',state==='confirmed');
    if(state==='not_applied'){b.style.color='#a32929';b.style.borderColor='#e6b7b7';}
    if(state==='candidate'){b.style.color='#79561e';b.style.borderColor='#d9c195';}
    b.title=state==='exempt'?'일본인·스탭·대기·취소 등 확인 제외':state&&r.somoim_checked_at?'최근 확인 '+sgCreatedText(r.somoim_checked_at)+' · 운영진 전용, 메일 없음':'운영진 전용, 메일 없음';
    b.disabled=state==='exempt';
    b.onclick=function(){
      if(!somoimSupported||somoimState(r)==='exempt')return;
      var prev=$a('somoim-dlg');if(prev)prev.remove();
      var o=document.createElement('div');o.id='somoim-dlg';o.className='unp-dlg';
      var card=document.createElement('div');card.className='unp-card';card.setAttribute('role','dialog');card.setAttribute('aria-modal','true');card.setAttribute('aria-label','소모임 신청 확인');
      var t=document.createElement('b');t.className='unp-t';t.textContent=r.name+' · '+r.date+' · 소모임 신청 확인';card.appendChild(t);
      var d=document.createElement('p');d.className='unp-d';d.textContent='운영진 내부 기록입니다. 메일·신청·입금 상태는 바뀌지 않습니다. 공개 웹 이미지 주소 일치는 후보로만 기록하고, 앱 명단이나 가입인사 등으로 본명과 동일인 여부를 확인한 뒤 신청 확인을 선택하세요. 단순 미매칭은 미확인으로 남기며, 미신청은 전체 앱 명단에서 확인한 경우에만 사용합니다.';card.appendChild(d);
      [['confirmed','신청 확인','해당 회차 소모임 신청이 확인됨'],['candidate','대조 후보','공개 사진 주소·닉네임 대조, 추가 확인 필요'],['','미확인','아직 확인 전 또는 확인 불충분'],['not_applied','미신청 확인','전체 실제 명단을 확인해 미신청이 명확함']].forEach(function(z){
        var opt=document.createElement('button');opt.type='button';opt.className='unp-opt';var strong=document.createElement('b');strong.textContent=z[1]+(somoimState(r)===z[0]?' ✓':'');var small=document.createElement('small');small.textContent=z[2];opt.appendChild(strong);opt.appendChild(small);card.appendChild(opt);
        opt.onclick=function(){
          if(z[0]==='not_applied'&&!confirm('전체 소모임 앱 참가 명단에서 해당 신청이 없는 것을 확인하셨나요?'))return;
          card.querySelectorAll('button').forEach(function(x){x.disabled=true;});
          apiPost({action:'somoim_set',token:ADMIN.token,id:r.id,status:z[0],expected_date:r.date,expected_name:String(r.name||''),expected_nat:String(r.nat||''),expected_email:String(r.email||''),expected_at:+r.somoim_checked_at||0}).then(function(res){
            if(!res||!res.ok)throw Error('save_failed');
            r.somoim_status=res.status||'';r.somoim_checked_at=+res.checked_at||0;o.remove();paintSg();
          }).catch(function(){o.remove();alert('소모임 확인 상태를 저장하지 못했습니다. 신청내역을 새로고침한 뒤 다시 확인해 주세요.');});
        };
      });
      var x=document.createElement('button');x.type='button';x.className='unp-x';x.textContent='닫기';x.onclick=function(){o.remove();};card.appendChild(x);o.appendChild(card);
      o.addEventListener('click',function(e){if(e.target===o)o.remove();});document.body.appendChild(o);
    };
    row.appendChild(b);
  }
  function sgRow(r){
    var row = document.createElement('div'); row.className = 'sg-row' + (+r.waitlisted===1 ? ' waitlisted' : '');
    SG_COLS.forEach(function(c){
      var f = document.createElement('label'); f.className = 'sg-f sg-f-' + c[0];   /* sg-f-이름 — 휴대폰에서 «자세히»로 접을 칸을 고르는 데 씀 */
      var s = document.createElement('span'); s.textContent = c[1];
      var inp;
      if (c[0] === 'drink') {
        /* 오타로 집계가 어긋나지 않도록 고르는 방식으로 둡니다 */
        inp = document.createElement('select');
        var blank = document.createElement('option');
        blank.value = ''; blank.textContent = '—';
        inp.appendChild(blank);
        Object.keys(SG_DRINK).forEach(function(k){
          var o = document.createElement('option');
          var def=ADMIN_DRINK_CATALOG.find(function(d){return d.id===k;});
          var hidden=def && (!def.enabled || def.archived);
          var soldout=((CLOSED[r.date]||[]).indexOf(k)>=0);
          var late=def && def.preorder && r.date && (function(){
            var t=Date.parse(r.date+'T15:00:00+09:00');return Number.isFinite(t) && t-Date.now()<51*3600000;
          })();
          var unavailable=hidden || soldout || late;
          o.value=k;
          o.textContent=SG_DRINK[k]+(def && def.archived?' · 삭제됨':hidden?' · 신청 숨김':soldout?' · 품절':late?' · 접수 마감':'');
          /* 이미 선택한 음료는 품절 이후에도 기존 예약으로 유지하고, 다른 품절 음료로 변경하지는 못하도록 합니다. */
          o.disabled=(hidden || soldout) && k!==(r.drink||'');
          inp.appendChild(o);
        });
      } else if (c[0] === 'nat') {
        /* 국적도 고르는 방식으로 통일합니다.
           기존 데이터의 표기가 달라도 한국/일본/기타로 자동 매칭합니다. */
        inp = document.createElement('select');
        [
          ['', '—'],
          ['韓国 / 한국', '🇰🇷 한국'],
          ['日本 / 일본', '🇯🇵 일본'],
          ['その他 / 그 외', '기타']
        ].forEach(function(x){
          var o=document.createElement('option');
          o.value=x[0]; o.textContent=x[1];
          inp.appendChild(o);
        });
      } else {
        inp = document.createElement(c[0] === 'memo' ? 'textarea' : 'input');
        if (c[0] === 'memo') inp.rows = 2;
        if (c[0] === 'date') {
          inp.type = 'date';
          inp.required = true;
          inp.title = '참가일을 선택해 주세요.';
        }
      }
      inp.value = c[0] === 'nat' ? sgNatCanonical(r[c[0]]) : (r[c[0]] || '');
      inp.addEventListener('change', function(){
        var before = r[c[0]] || '';
        if (c[0] === 'date' && !/^\d{4}-\d{2}-\d{2}$/.test(inp.value)) {
          alert('참가일을 선택해 주세요.');
          inp.value = before;
          return;
        }
        if (c[0] === 'drink' && before !== inp.value) {
          var nowName=SG_DRINK[inp.value]||'미선택';
          var chosen=ADMIN_DRINK_CATALOG.find(function(x){return x.id===inp.value;});
          var cutoff=chosen && chosen.preorder && r.date && Date.parse(r.date+'T15:00:00+09:00')-Date.now()<51*3600000;
          var extraWarning=cutoff?'\n\n※ 사전 준비 음료 신청 마감 후 관리자 변경입니다. 카페 제공 가능 여부를 먼저 확인해 주세요.':'';
          if(!confirm((r.name||'참가자')+' 님 음료를 '+(SG_DRINK[before]||'미선택')+' → '+nowName+'(으)로 변경할까요?\n\n저장 후 참가자에게 한국어/일본어 음료 변경 안내 메일이 자동 발송됩니다.'+extraWarning)) {
            inp.value=before;return;
          }
        }
        var patch = { action:'signup_save', token: ADMIN.token, id: r.id };
        patch[c[0]] = inp.value;
        inp.classList.add('saving');
        apiPost(patch).then(function(d){
          inp.classList.remove('saving');
          if (!d || !d.ok) {
            inp.classList.add('bad');
            inp.value=before;
            alert(((d.error==='drink_unavailable'||d.error==='drink_soldout')?'해당 음료가 품절·숨김·신청 마감 상태입니다. 다른 음료를 선택해 주세요.':'변경사항을 저장하지 못했습니다. ('+(d.error||'fail')+')'));
            return;
          }
          inp.classList.remove('bad'); r[c[0]] = inp.value;
          if(c[0]==='drink' && before!==inp.value && +r.staff!==1){
            if(d.drink_change_mail_attempted && d.drink_change_mail===false) alert('음료 변경은 저장됐지만 안내 메일 발송에 실패했습니다. 참가자에게 별도로 안내해 주세요.');
            else if(!d.drink_change_mail_attempted) alert('음료는 변경됐지만 안내 메일을 보낼 수 있는 이메일이 없습니다. 참가자에게 별도로 안내해 주세요.');
          }
          if (['date','nat','name','email'].includes(c[0]) && before!==inp.value) {
            /* 날짜/국적을 바꾸면 그룹, 국적비율, 자리배정 기준까지 달라지므로
               서버에서 다시 불러와 관리자 화면 전체를 즉시 맞춥니다. */
            loadSignups();
            loadDashboard(true);
            return;
          }
          if(c[0]==='drink' && before!==inp.value){paintSg();checkinPaint();if($a('ck-list'))ckPaint();return;}
          if(row._syncMeta)row._syncMeta();
          inp.classList.add('saved'); setTimeout(function(){ inp.classList.remove('saved'); }, 900);
        }).catch(function(){
          inp.classList.remove('saving'); inp.classList.add('bad');
          inp.value = before;
          alert('변경사항을 저장하지 못했습니다. 네트워크 상태를 확인하고 다시 시도해 주세요.');
        });
      });
      f.appendChild(s); f.appendChild(inp);
      if(c[0]==='name' && sgNatCanonical(r.nat)==='韓国 / 한국'){
        var nickMatch=String(r.memo||'').match(/^소모임 닉네임: ([^\r\n]+)/);
        if(nickMatch){var nickLabel=document.createElement('small');nickLabel.style.cssText='font-size:12px;line-height:1.45;color:#315E92;overflow-wrap:anywhere';nickLabel.textContent='소모임: '+nickMatch[1];f.appendChild(nickLabel);}
      }
      row.appendChild(f);
    });

    /* 신청시간 — 서버에 저장된 createdAt을 한국시간으로 표시합니다.
       수정용 값이 아니라 접수 순서/시각 확인용 read-only 항목입니다. */
    var created=document.createElement('div');
    created.className='sg-f sg-created';
    var createdLab=document.createElement('span');
    createdLab.textContent='신청시간';
    var createdVal=document.createElement('div');
    createdVal.className='sg-created-value';
    createdVal.textContent=sgCreatedText(r.createdAt);
    createdVal.title='신청 접수 시각 · 한국시간';
    created.appendChild(createdLab);
    created.appendChild(createdVal);
    row.appendChild(created);

    /* 신규 / 재참가 — 과거 전체 D1 신청 이력 기준 */
    if (+r.staff !== 1) {
      var vc = document.createElement('span');
      var prior = +r.prior_visit_count || 0;
      vc.className = 'sg-visit ' + (prior > 0 ? 'repeat' : 'new');
      vc.textContent = prior > 0 ? ('재참가 · ' + prior + '회') : '신규';
      vc.title = prior > 0
        ? '이 모임 날짜보다 앞선 신청 기록이 ' + prior + '회 있습니다.'
        : '이 모임 날짜보다 앞선 신청 기록이 없습니다.';
      row.appendChild(vc);
      /* 기한 후 취소 · 무단 불참 (2026-10-10) — 이 날짜 표시와 그 사람의 누적 횟수 */
      var absTotal = absPrev(r) + (r.absence ? 1 : 0);
      if (r.absence || absTotal) {
        var abg = document.createElement('span'); abg.className = 'sg-abs' + (r.absence ? ' on' : '');
        abg.textContent = (r.absence ? ABS_LABEL[r.absence] + ' · ' : '') + '취소·불참 누적 ' + absTotal + '회';
        abg.title = '기한 후 취소 ' + (+r.late_count || 0) + '회 · 무단 불참 ' + (+r.noshow_count || 0) + '회 (서버에서 불러온 시점 기준)';
        row.appendChild(abg);
      }
      /* 미입금 취소 누적 (2026-11-15) — 다른 날짜에 입금 없이 취소한 기록이 있는 사람 */
      if (+r.unpaid_count > 0) {
        var ubg = document.createElement('span'); ubg.className = 'sg-abs sg-unp';
        ubg.textContent = '미입금 취소 ' + (+r.unpaid_count) + '회';
        ubg.title = '입금 없이 취소했거나 연락이 없어 정리한 횟수 (서버에서 불러온 시점 기준)';
        row.appendChild(ubg);
      }
      if (+r.operator_cancel_count>0) {
        var obg=inboxEl('span','sg-abs sg-unp','운영진 취소 '+(+r.operator_cancel_count)+'회');
        obg.title='미입금 및 당일취소와 별도로 기록된 운영진 취소 횟수';row.appendChild(obg);
      }
      /* 블랙리스트 (2026-10-10) — 표시만, 신청은 그대로 받음 */
      if (r.black || +r.black_name === 1) {
        var blb = document.createElement('span');
        blb.className = 'sg-bl ' + (r.black || 'name');
        blb.textContent = r.black ? BL_LABEL[r.black] : '블랙리스트와 같은 이름';
        blb.title = r.black ? ('사유: ' + (r.black_reason || '없음')) : '이메일은 다르지만 블랙리스트에 같은 이름이 있습니다. 같은 사람인지 확인해 주세요.';
        row.appendChild(blb);
      }
      if (sgSameNameCount(r) > 1) {
        var dup=document.createElement('span'); dup.className='sg-dup'; dup.textContent='동명이인/중복 확인';
        dup.title='같은 날짜에 같은 이름이 2명 이상 있습니다. 이메일을 확인해 주세요.';
        row.appendChild(dup);
      }
      if (+r.waitlisted===1) {
        var wb=document.createElement('span'); wb.className='sg-wait'; wb.textContent='대기';
        row.appendChild(wb);
        var wp=document.createElement('button'); wp.type='button'; wp.className='sg-wait-promote'; wp.textContent='참가 전환';
        wp.addEventListener('click',function(){
          if(!confirm((r.name||'이 신청')+' 님을 대기에서 일반 참가로 전환할까요?\n입금 안내 메일이 자동 발송됩니다.')) return;
          wp.disabled=true;
          apiPost({action:'signup_save',token:ADMIN.token,id:r.id,waitlisted:0}).then(function(d){
            if(!d||!d.ok) throw new Error((d&&d.error)||'fail');
            if(d.mail_attempted && d.mail===false) alert('참가 전환은 저장됐지만 입금 안내 메일 발송에 실패했습니다.');
            loadSignups();
          }).catch(function(e){wp.disabled=false;alert('전환하지 못했습니다. ('+fail(e)+')');});
        });
        row.appendChild(wp);
      }
    }


    /* 결제 상태 — 입금 / 현장지불 / 미입금을 분리 관리합니다. */
    var pay = document.createElement('label'); pay.className = 'sg-paid';
    var cb = document.createElement('input'); cb.type = 'checkbox';
    var pt = document.createElement('span');
    var onsite = document.createElement('button'); onsite.type = 'button'; onsite.className = 'sg-onsite';

    /* 미입금 안내(독촉) 메일 — 입금·현장지불이 아닌 다가오는 모임 참가자만 보입니다 (2026-10-02) */
    var rm = document.createElement('button'); rm.type = 'button'; rm.className = 'sg-remind';
    rm.addEventListener('click', function(){ remindOpen([r], r.date); });
    function paintRemindBtn(){
      rm.hidden = !remindEligible(r);
      rm.textContent = +r.remind_n > 0 ? ('독촉 다시 · ' + r.remind_n + '회') : '독촉 메일';
      rm.title = +r.remind_n > 0 ? ('마지막 발송 ' + sgCreatedText(r.remind_at)) : '미입금 안내 메일 보내기';
    }
    var refundBtn=inboxButton('환불 후 취소',function(){changeRefund(r,'archive',refundBtn);},'unp-back');
    function paintPaymentState(){
      refundBtn.dataset.refundReady=(+r.paid===1&&+r.waitlisted!==1&&+r.staff!==1&&!friendState(r))?'yes':'no';
      refundBtn.hidden=!refundSupported||refundBtn.dataset.refundReady!=='yes'||!!friendState(r);
      cb.checked = +r.paid === 1;
      cb.disabled = +r.waitlisted === 1;
      pt.textContent = friendState(r)||(+r.paid === 1 ? '입금' : '미입금');
      pay.classList.toggle('on', +r.paid === 1);
      onsite.classList.toggle('on', +r.onsite === 1);
      onsite.textContent = +r.onsite === 1 ? '현장결제 승인됨' : '현장결제 승인';
      onsite.title = '현장결제 허용 여부입니다. 실제 현금 수납 상태는 아닙니다.';
      onsite.disabled = +r.waitlisted === 1;
      if(friendState(r)){cb.disabled=true;onsite.disabled=true;}
      paintRemindBtn();
    }
    paintPaymentState();
    /* Pair-level approval lives in the referral board above the roster. */
    friendManual(row,r);
    somoimControl(row,r);

    cb.addEventListener('change', function(){
      var v = cb.checked ? 1 : 0;
      cb.disabled = true; onsite.disabled = true;
      apiPost({action:'signup_save', token:ADMIN.token, id:r.id, paid:v, onsite:v ? 0 : r.onsite})
        .then(function(d){
          if(!d || !d.ok) throw new Error((d&&d.error)||'fail');
          r.paid=+d.paid||0; r.onsite=+d.onsite||0; paintPaymentState();
          if(v && d.paid_confirmed){
            if(d.mail_attempted && d.mail===false) alert('입금 확인은 저장됐지만 참가 확정 메일 발송에 실패했습니다.');
            else if(!d.mail_attempted) alert('입금 확인은 저장됐지만 이메일 주소가 없어 메일은 발송되지 않았습니다.');
          }
          paintSgTally(); checkinPaint(); loadDashboard(true);
        })
        .catch(function(){ cb.checked=!cb.checked; paintPaymentState(); });
    });

    onsite.addEventListener('click', function(){
      var turningOn = +r.onsite !== 1;
      if(turningOn && !confirm((r.name||'이 참가자')+' 님의 현장결제를 승인할까요?\n안내 메일이 자동 발송됩니다. 실제 수납 완료로 기록되지는 않습니다.')) return;
      cb.disabled=true; onsite.disabled=true;
      apiPost({action:'signup_save', token:ADMIN.token, id:r.id, onsite:turningOn?1:0, paid:turningOn?0:r.paid})
        .then(function(d){
          if(!d || !d.ok) throw new Error((d&&d.error)||'fail');
          r.paid=+d.paid||0; r.onsite=+d.onsite||0; paintPaymentState();
          if(turningOn && d.onsite_confirmed){
            if(d.mail_attempted && d.mail===false) alert('현장지불 상태는 저장됐지만 안내 메일 발송에 실패했습니다.');
            else if(!d.mail_attempted) alert('현장지불 상태는 저장됐지만 이메일 주소가 없어 안내 메일은 발송되지 않았습니다.');
          }
          paintSgTally(); checkinPaint(); loadDashboard(true);
        })
        .catch(function(e){ paintPaymentState(); alert('현장지불 상태를 저장하지 못했습니다. ('+fail(e)+')'); });
    });

    pay.appendChild(cb); pay.appendChild(pt); row.appendChild(pay); row.appendChild(onsite); row.appendChild(rm);
    row.appendChild(refundBtn);

    /* 실제 출석 여부 — 현장에서 체크하면 D1에 바로 저장됩니다. */
    var att = document.createElement('label'); att.className = 'sg-att';
    var acb = document.createElement('input'); acb.type = 'checkbox';
    acb.checked = +r.attended === 1; acb.disabled = +r.waitlisted === 1;
    var at = document.createElement('span'); at.textContent = acb.checked ? '출석' : '미출석';
    att.classList.toggle('on', acb.checked);
    acb.addEventListener('change', function(){
      var v = acb.checked ? 1 : 0;
      acb.disabled = true;
      apiPost({ action:'signup_save', token: ADMIN.token, id: r.id, attended: v })
        .then(function(d){
          acb.disabled = false;
          if (!d || !d.ok) { acb.checked = !acb.checked; return; }
          r.attended = v;
          at.textContent = v ? '출석' : '미출석';
          att.classList.toggle('on', !!v);
          paintSg();
        })
        .catch(function(){ acb.disabled = false; acb.checked = !acb.checked; });
    });
    att.appendChild(acb); att.appendChild(at); row.appendChild(att);

    if (!friendState(r) && +r.staff !== 1 && +r.paid !== 1 && +r.onsite !== 1 && +r.attended !== 1) {
      var unpBtn = document.createElement('button');
      unpBtn.type = 'button'; unpBtn.className = 'sg-unp-btn'; unpBtn.textContent = '미입금 취소';
      unpBtn.title = '입금 없이 취소한 신청 — 지우지 않고 기록으로 남깁니다';
      unpBtn.addEventListener('click', function(){ unpOpen(r); });
      row.appendChild(unpBtn);
    }
    if (!friendState(r) && +r.staff!==1 && !r.absence && +r.attended!==1 && r.date>=kstToday()) {
      var operatorBtn=inboxButton('운영진 취소',function(){operatorCancelOpen(r);},'sg-unp-btn');
      operatorBtn.dataset.operatorCancel='yes';operatorBtn.hidden=!operatorCancelSupported;
      operatorBtn.title='별도 사유로 신청 취소 (입금·환불 사실은 변경하지 않음)';row.appendChild(operatorBtn);
    }
    if (+r.staff !== 1) {
      var blBtn = document.createElement('button');
      blBtn.type = 'button'; blBtn.className = 'sg-bl-btn'; blBtn.textContent = r.black ? '블랙 수정' : '블랙';
      blBtn.title = '블랙리스트(주의 인물 · 참가 거부 필요) 지정';
      blBtn.addEventListener('click', function(){ blOpen({ id: r.id, name: r.name, email: r.email, level: r.black, reason: r.black_reason }); });
      row.appendChild(blBtn);
    }

    var del = document.createElement('button');
    del.type = 'button'; del.className = 'sg-del'; del.textContent = '삭제';
    del.addEventListener('click', function(){
      if (!confirm((r.name || '이 신청') + ' — 삭제할까요? 되돌릴 수 없습니다.')) return;
      apiPost({ action:'signup_del', token: ADMIN.token, id: r.id }).then(function(d){
        if (!d || !d.ok) return alert('삭제하지 못했습니다.');
        SG.rows = SG.rows.filter(function(x){ return x.id !== r.id; });
        paintSg();
      });
    });
    /* 휴대폰: 자주 안 보는 칸(이메일·참가일·SNS·경로·신청시간·블랙·삭제)은 «자세히»로 접어 둡니다. PC 에서는 버튼이 보이지 않음 (2026-10-12) */
    var more = document.createElement('button'); more.type = 'button'; more.className = 'sg-more-btn'; more.textContent = '자세히 ▾';
    more.addEventListener('click', function(){ var o = row.classList.toggle('open'); more.textContent = o ? '접기 ▴' : '자세히 ▾'; });
    row.appendChild(more);
    row.appendChild(del);
    uxRow(row,r);return row;
  }



  /* ── 당일 체크인 ─────────────────────────────────────────── */
  function checkinFillDates(){
    var sel=$a('checkin-date'); if(!sel) return;
    var cur=sel.value, days={};
    (SG.rows||[]).forEach(function(r){if(r.date && +r.waitlisted!==1)days[r.date]=1;});
    var arr=Object.keys(days).sort(); sel.innerHTML='';
    arr.forEach(function(d){var o=document.createElement('option');o.value=d;o.textContent=d.replace(/-/g,'.');sel.appendChild(o);});
    if(cur&&days[cur])sel.value=cur;
    else{
      var today=new Date();today.setHours(0,0,0,0);
      var t=arr.find(function(d){return new Date(d+'T00:00:00')>=today;});
      if(t)sel.value=t;else if(arr.length)sel.value=arr[arr.length-1];
    }
  }
  function checkinPaint(){
    var box=$a('checkin-list'),sum=$a('checkin-summary'),d=$a('checkin-date')&&$a('checkin-date').value;
    if(!box||!sum)return;
    var q=(($a('checkin-q')&&$a('checkin-q').value)||'').trim().toLowerCase();
    var rows=(SG.rows||[]).filter(function(r){
      return r.date===d && +r.waitlisted!==1 && (!q || String(r.name||'').toLowerCase().indexOf(q)>=0);
    });
    rows=rows.slice().sort(function(a,b){
      if(+a.attended!==+b.attended)return +b.attended-+a.attended;
      return String(a.name||'').localeCompare(String(b.name||''),'ko');
    });
    var all=(SG.rows||[]).filter(function(r){return r.date===d&&+r.waitlisted!==1;});
    var done=all.filter(function(r){return +r.attended===1;}).length;
    var confirmed=all.filter(sgConfirmed).length;
    sum.innerHTML='<span>출석 '+done+'/'+all.length+'</span><span>참가확정 '+confirmed+'/'+all.length+'</span>';
    var reviewN=all.filter(drinkNeedsReview).length;if(reviewN)sum.appendChild(inboxEl('span','','음료 변경/확인 필요 '+reviewN+'명'));
    box.innerHTML='';
    if(!rows.length){box.innerHTML='<p class="seat-empty">표시할 참가자가 없습니다.</p>';return;}
    rows.forEach(function(r){
      var row=document.createElement('div');row.className='checkin-row'+(+r.attended===1?' done':'');
      var info=document.createElement('div');
      var n=document.createElement('div');n.className='checkin-name';n.textContent=r.name||'이름 없음';
      var meta=document.createElement('div');meta.className='checkin-meta';
      meta.textContent=(+r.staff===1?'스탭 · ':'')+(seatIsJa(r)?'일본':'한국');
      info.appendChild(n);info.appendChild(meta);
      if(drinkNeedsReview(r))info.appendChild(drinkReviewBadge(r,'ko'));
      var pay=document.createElement('span');
      pay.className='checkin-pay'+((+r.staff===1||+r.paid===1||r.referral_state==='approved')?' ok':(+r.onsite===1?' onsite':''));
      pay.textContent=friendState(r)||(+r.staff===1?'스탭':(+r.paid===1?'입금':(+r.onsite===1?'현장결제 승인':'미입금')));
      var go=document.createElement('button');go.type='button';go.className='checkin-go';
      go.textContent=+r.attended===1?'출석 완료':'출석 체크';
      go.addEventListener('click',function(){
        var v=+r.attended===1?0:1;go.disabled=true;
        apiPost({action:'signup_save',token:ADMIN.token,id:r.id,attended:v}).then(function(x){
          go.disabled=false;if(!x||!x.ok)throw new Error('fail');
          r.attended=v;checkinPaint();loadDashboard(true);
        }).catch(function(){go.disabled=false;alert('출석 상태를 저장하지 못했습니다.');});
      });
      row.appendChild(info);row.appendChild(pay);row.appendChild(go);box.appendChild(row);
    });
  }
  on('checkin-date','change',checkinPaint);
  on('checkin-q','input',checkinPaint);

  /* ── 체크인 전용 화면 (현장 휴대폰용) — 2026-10-09 ───────────────
     출석표에 체크하는 것만: 이름 · 음료 · 입금 상태. 이름 줄 전체를 누르면 출석, 다시 누르면 취소.
     누른 줄은 자리를 옮기지 않고 색만 바뀌며, 아래 «되돌리기»로 바로 취소할 수 있습니다.
     검색은 한글 초성(ㅎㄱㄷ)·히라가나/가타카나 구분 없이 됩니다. 저장은 기존 signup_save(attended) 그대로.
     진입: 관리자 막대 «체크인» · 신청자 창 체크인 탭의 큰 버튼 · 주소 끝 #irotomo-checkin (로그인 후 바로) */
  var CK = { f:'all', pending:0, timer:null, toastT:null };
  var CK_CHO = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ';
  function ckCho(s){ return String(s || '').replace(/[가-힣]/g, function(c){ return CK_CHO.charAt(Math.floor((c.charCodeAt(0) - 0xAC00) / 588)); }); }
  function ckNorm(s){ return String(s || '').toLowerCase().replace(/\s+/g, '').replace(/[\u30A1-\u30F6]/g, function(c){ return String.fromCharCode(c.charCodeAt(0) - 0x60); }); }
  /* 로마자 검색(2026-10-10): 가나로 적은 이름은 로마자로 바꿔 비교합니다(たなか ↔ tanaka).
     shi/si · tsu/tu · ou/o 같은 표기 차이는 맞춰서 봅니다. 한자 이름은 읽는 법을 알 수 없어 로마자로는 찾지 못합니다. */
  var CK_RO = (function(){
    var s = 'あa いi うu えe おo かka きki くku けke こko さsa しshi すsu せse そso たta ちchi つtsu てte とto なna にni ぬnu ねne のno はha ひhi ふfu へhe ほho まma みmi むmu めme もmo やya ゆyu よyo らra りri るru れre ろro わwa をo んn がga ぎgi ぐgu げge ごgo ざza じji ずzu ぜze ぞzo だda ぢji づzu でde どdo ばba びbi ぶbu べbe ぼbo ぱpa ぴpi ぷpu ぺpe ぽpo ゃya ゅyu ょyo ぁa ぃi ぅu ぇe ぉo ゔvu';
    var m = {}; s.split(' ').forEach(function(x){ m[x.charAt(0)] = x.slice(1); }); return m;
  })();
  function ckRoma(name){
    return ckNorm(name).replace(/[\u3041-\u3096]/g, function(c){ return CK_RO[c] || ''; });
  }
  function ckRoCanon(s){
    return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z]/g, '').replace(/sh/g, 's').replace(/ch/g, 't').replace(/ts/g, 't').replace(/f/g, 'h')
      .replace(/j/g, 'z').replace(/y/g, '').replace(/ou|oo|oh/g, 'o').replace(/uu/g, 'u').replace(/(.)\1+/g, '$1');
  }
  function ckMatch(r, q){
    q = String(q || '').replace(/\s+/g, ''); if (!q) return true;
    var n = ckNorm(r.name);
    if (n.indexOf(ckNorm(q)) >= 0) return true;
    if (/^[a-zA-Z]+$/.test(q)) { var cq = ckRoCanon(q); return !!cq && ckRoCanon(ckRoma(r.name)).indexOf(cq) >= 0; }
    return /^[ㄱ-ㅎ]+$/.test(q) && ckCho(n).indexOf(q) >= 0;
  }
  /* 불참(2026-10-10): '' 없음 · late 기한 후(당일) 취소 · noshow 연락 없이 불참.
     absPrev — 이 날짜를 뺀 그 사람의 이전 취소·불참 횟수(서버에서 받은 값 기준, 처음 볼 때 한 번 계산) */
  var ABS_LABEL = { late:'기한 후 취소', noshow:'무단 불참', unpaid:'미입금 취소(본인)', unpaid_drop:'미입금 취소(연락 없음)' };
  /* 2026-11-15 미입금 취소 (cf-73) — 입금 전에 본인이 취소했거나(unpaid) 연락이 없어 정리한(unpaid_drop) 신청.
     지우지 않고 기록으로 남기되, 명단표·자리 배정·체크인·잔 수·독촉 대상에서는 빠지도록
     SG.rows 에서 떼어 SG.dropped 에 따로 둡니다(신청 목록 날짜 아래 «미입금 취소» 칸과 원본 CSV 에서만 보임). */
  var UNP_LABEL = { unpaid:'본인 취소', unpaid_drop:'연락 없음 · 정리' };
  function isUnp(r){ return /^unpaid/.test(String(r.absence || '')); }
  function isRefund(r){ return r.absence==='refunded'; }
  function refundVisible(){
    return (SG.refunded||[]).filter(function(r){
      if(SG.filter==='day'&&r.date!==SG.day)return false;
      if(SG.filter==='soon'&&r.date&&r.date<kstToday())return false;
      return !SG.q || SG_COLS.some(function(c){return String(r[c[0]]||'').toLowerCase().includes(SG.q);});
    });
  }
  function cancelMailFeedback(d){
    if(d.mail===true)return alert('취소를 기록했고 안내 메일을 발송했습니다.');
    if(d.already)return alert('이미 환불 후 취소된 신청입니다. 메일을 다시 보내지 않았습니다.');
    alert(d.mail_reason==='no_email'
      ?'취소는 기록했지만 유효한 이메일 주소가 없어 안내 메일을 보내지 못했습니다.'
      :'취소는 기록했지만 안내 메일 발송을 확인하지 못했습니다. 같은 버튼을 다시 누르지 말고 발송 기록을 확인해 주세요.');
  }
  function changeRefund(r,mode,b){
    if(!refundSupported)return;
    var notify=mode==='archive'&&cancelNoticeSupported;
    var question=mode==='archive'
      ? '실제로 환불을 끝냈나요? 신청을 취소합니다. 이 버튼은 송금하지 않습니다. '+(notify?'참가자에게 환불·취소 안내 메일을 보냅니다.':'현재 서버에서는 안내 메일을 보내지 않습니다.')
      : '환불한 신청을 미입금 상태로 복구할까요? 전에 배정된 자리와 출석은 되살리지 않으며, 메일은 보내지 않습니다.';
    if(!confirm((r.name||'신청')+' · '+question))return;
    b.disabled=true;
    var request=notify ? {action:'signup_cancel_notice',token:ADMIN.token,id:r.id,reason:'refund'}
                       : {action:'signup_refund',token:ADMIN.token,id:r.id,mode:mode};
    apiPost(request).then(function(d){
      if(!d||!d.ok)throw Error(d&&d.error||'fail');
      if(SEAT.result&&SEAT.result.date===r.date){SEAT.result=null;seatPaint();}
      blAfterChange();
      if(notify)cancelMailFeedback(d);
    }).catch(function(e){
      b.disabled=false;
      alert(({past:'지난 모임의 신청은 복구할 수 없습니다.',restore_conflict:'같은 이메일로 신청이 있거나 정원이 찼습니다. 명단을 확인해 주세요.',not_paid:'입금이 기록된 일반 신청만 환불 완료로 처리할 수 있습니다.'})[e.message]||'환불 상태를 변경하지 못했습니다. 명단 새로고침 후 다시 시도해 주세요.');
    });
  }
  function refundHistory(list){
    var box=inboxEl('details','unp-box');
    box.dataset.refundReady='yes';
    box.hidden=!refundSupported;
    box.appendChild(inboxEl('summary','','환불 기록 · '+list.length+'명 (운영 명단 제외)'));
    list.forEach(function(r){
      var row=inboxEl('div','unp-row');
      row.append(inboxEl('b','',r.name||'(이름 없음)'),inboxEl('span','unp-info',[r.date,r.nat,'환불 완료'].filter(Boolean).join(' · ')));
      var back=inboxButton('미입금으로 복구',function(){changeRefund(r,'restore',back);},'unp-back');
      back.disabled=!r.date||r.date<kstToday();
      row.appendChild(back);
      box.appendChild(row);
    });
    return box;
  }
  function isOperatorCancel(r){return r.absence==='operator_cancelled';}
  function operatorCancelVisible(){
    return (SG.operatorCancelled||[]).filter(function(r){
      if(SG.filter==='day'&&r.date!==SG.day)return false;
      if(SG.filter==='soon'&&r.date&&r.date<kstToday())return false;
      return !SG.q || SG_COLS.some(function(c){return String(r[c[0]]||'').toLowerCase().includes(SG.q);}) || String(r.operator_cancel_reason||'').toLowerCase().includes(SG.q);
    });
  }
  function operatorRefundLabel(r){return ({pending:'환불 대기',refunded:'환불 완료',not_required:'환불 불필요'})[r.operator_refund_state]||'환불 상태 미확인';}
  function operatorCancelHistory(list){
    var box=inboxEl('details','unp-box');box.open=list.some(function(r){return r.operator_refund_state==='pending';});
    box.appendChild(inboxEl('summary','','운영진 취소 기록 · '+list.length+'명 (운영 명단 제외)'));
    list.forEach(function(r){
      var row=inboxEl('div','unp-row');
      row.append(inboxEl('b','',r.name||'(이름 없음)'),inboxEl('span','unp-info',[r.date,r.nat,+r.paid===1?'입금 확인':+r.onsite===1?'현장결제 승인':'미입금',operatorRefundLabel(r),'사유: '+(r.operator_cancel_reason||'미기재')].filter(Boolean).join(' · ')));
      if(r.operator_cancel_at)row.appendChild(inboxEl('span','unp-info','취소 기록 '+sgCreatedText(r.operator_cancel_at)));
      if(r.operator_refund_at)row.appendChild(inboxEl('span','unp-info','환불 기록 '+sgCreatedText(r.operator_refund_at)));
      if(r.operator_refund_state==='pending'){
        var b=inboxButton('실제 환불 완료 기록',function(){
          if(!operatorCancelSupported)return;
          if(!confirm((r.name||'신청')+' · 실제 계좌 환불을 끝냈나요?\n이 버튼은 송금하거나 메일을 발송하지 않고 환불 완료 사실만 기록합니다.'))return;
          b.disabled=true;
          apiPost({action:'signup_operator_refund',token:ADMIN.token,id:r.id,confirm_refunded:true}).then(function(d){
            if(!d||!d.ok)throw Error(d&&d.error||'fail');loadSignups();
          }).catch(function(){b.disabled=false;alert('기록을 확인하지 못했습니다. 새로고침 후 상태를 확인해 주세요.');});
        },'unp-back');b.dataset.operatorCancel='yes';b.hidden=!operatorCancelSupported;row.appendChild(b);
      }
      box.appendChild(row);
    });return box;
  }
  function operatorCancelOpen(r){
    if(!operatorCancelSupported||r.absence||+r.attended===1)return;
    unpClose();var o=inboxEl('div','unp-dlg');o.id='unp-dlg';
    var card=inboxEl('div','unp-card');card.setAttribute('role','dialog');card.setAttribute('aria-modal','true');card.setAttribute('aria-label','운영진 취소');card.style.maxHeight='90vh';card.style.overflowY='auto';
    card.appendChild(inboxEl('b','unp-t',(r.name||'이 신청')+' · '+r.date+' — 운영진 취소'));
    card.appendChild(inboxEl('p','unp-d','신청 및 사유는 별도 기록으로 남고, 정원·명단·체크인·독촉에서 제외됩니다. '+(+r.paid===1?'입금 확인 기록을 유지하고 환불 대기로 저장합니다.':'실제 입금이 없어 환불 불필요로 기록합니다.')+' 실제 송금은 하지 않습니다.'));
    var label=inboxEl('label','','운영진 내부 취소 사유 (필수, 300자 이하)');label.htmlFor='op-cancel-reason';card.appendChild(label);
    var reason=inboxEl('textarea','');reason.id='op-cancel-reason';reason.maxLength=300;reason.rows=3;reason.placeholder='예: 가입인사 미작성';card.appendChild(reason);
    var nlabel=inboxEl('label','');var notify=inboxEl('input','');notify.type='checkbox';nlabel.append(notify,document.createTextNode(' 참가자에게 취소 안내 메일도 발송'));card.appendChild(nlabel);
    var wrap=inboxEl('div','');wrap.hidden=true;var ml=inboxEl('label','','참가자에게 보여줄 안내 문구 (내부 사유와 별개, 2,000자 이하)');ml.htmlFor='op-cancel-notice';wrap.appendChild(ml);
    var notice=inboxEl('textarea','');notice.id='op-cancel-notice';notice.maxLength=2000;notice.rows=5;notice.style.width='100%';notice.value=remindIsJa(r)?'運営上の理由により、お申し込みをキャンセルいたします。':'운영진 확인 결과, 이번 모임 참가 신청을 취소하게 되었습니다.';wrap.appendChild(notice);
    wrap.appendChild(inboxEl('p','unp-d',+r.paid===1?'입금 확인 및 환불 별도 안내 문구가 자동 추가됩니다. 환불 완료라고 발송하지 않습니다.':'미입금이 취소 사유라는 문구는 자동 삽입하지 않습니다.'));card.appendChild(wrap);
    notify.onchange=function(){wrap.hidden=!notify.checked;};
    var submit=inboxButton('운영진 취소 기록',function(){
      var why=reason.value.trim(),copy=notice.value.trim();
      if(!why){reason.focus();return alert('취소 사유를 입력해 주세요.');}
      if(notify.checked&&!copy){notice.focus();return alert('안내 문구를 입력해 주세요.');}
      if(!confirm((r.name||'신청')+' · 운영진 취소로 기록할까요?'+(notify.checked?'\n입력한 안내 문구를 참가자에게 발송합니다.':'\n메일은 발송하지 않습니다.')))return;
      submit.disabled=true;
      apiPost({action:'signup_operator_cancel',token:ADMIN.token,id:r.id,reason:why,notify:notify.checked,notice:notify.checked?copy:'',expected_date:r.date,expected_name:String(r.name||''),expected_email:String(r.email||''),expected_paid:+r.paid||0,expected_onsite:+r.onsite||0}).then(function(d){
        if(!d||!d.ok)throw Error(d&&d.error||'fail');
        if(SEAT.result&&SEAT.result.date===r.date){SEAT.result=null;seatPaint();}
        unpClose();loadSignups();
        alert('운영진 취소로 기록했습니다.'+(d.refund_state==='pending'?' 실제 환불은 대기 상태입니다.':'')+(notify.checked?(d.mail===true?' 안내 메일 발송 완료.':' 안내 메일 발송은 확인되지 않았습니다. 메일 기록을 확인해 주세요.'):' 메일은 보내지 않았습니다.'));
      }).catch(function(){submit.disabled=false;alert('신청 상태가 바뀌었거나 저장 결과가 불확실합니다. 명단을 새로고침한 뒤 확인하세요.');});
    },'unp-opt');card.appendChild(submit);
    card.appendChild(inboxButton('닫기',function(){if(!submit.disabled)unpClose();},'unp-x'));o.appendChild(card);
    o.addEventListener('click',function(e){if(e.target===o&&!submit.disabled)unpClose();});
    document.body.appendChild(o);reason.focus();
  }
  function sgSetRows(rows){
    rows = rows || [];
    SG.dropped = rows.filter(isUnp);
    SG.refunded=rows.filter(isRefund);
    SG.operatorCancelled=rows.filter(isOperatorCancel);
    SG.rows = rows.filter(function(r){ return !isUnp(r)&&!isRefund(r)&&!isOperatorCancel(r); });
  }
  function unpSave(r, v){
    var notify=!!v&&cancelNoticeSupported;
    var request=notify ? {action:'signup_cancel_notice',token:ADMIN.token,id:r.id,reason:v}
                       : {action:'signup_save',token:ADMIN.token,id:r.id,absence:v};
    return apiPost(request).then(function(d){
      if (!d || !d.ok) throw new Error((d && d.error) || 'fail');
      blAfterChange();   /* 같은 사람의 다른 날짜 누적 횟수도 바뀌므로 명단을 다시 받습니다 */
      if(notify)cancelMailFeedback(d);
    });
  }
  function unpClose(){ var o = $a('unp-dlg'); if (o) o.remove(); }
  function unpOpen(r){
    unpClose();
    var o = document.createElement('div'); o.id = 'unp-dlg'; o.className = 'unp-dlg';
    o.innerHTML = '<div class="unp-card" role="dialog" aria-modal="true" aria-label="미입금 취소">'
      + '<b class="unp-t"></b>'
      + '<p class="unp-d">신청은 지우지 않고 «미입금 취소» 기록으로 남깁니다. 이 날짜의 명단표 · 자리 배정 · 체크인 · 독촉 메일에서 빠지고, 정원에서도 한 자리가 비워집니다.</p>'
      + '<button type="button" class="unp-opt" data-v="unpaid"><b>본인이 취소 연락</b><small>입금 전에 못 온다고 알려 온 경우</small></button>'
      + '<button type="button" class="unp-opt" data-v="unpaid_drop"><b>연락 없음 · 운영자가 정리</b><small>안내(독촉)에도 입금 · 답이 없는 경우</small></button>'
      + '<button type="button" class="unp-x">닫기</button></div>';
    o.querySelector('.unp-d').textContent += cancelNoticeSupported ? ' 참가자에게 선택한 사유로 안내 메일을 보냅니다.' : ' 현재 서버에서는 안내 메일을 보내지 않습니다.';
    o.querySelector('.unp-t').textContent = (r.name || '이 신청') + ' — 미입금 취소';
    o.addEventListener('click', function(e){
      if (e.target === o || e.target.closest('.unp-x')) return unpClose();
      var b = e.target.closest('.unp-opt'); if (!b) return;
      o.querySelectorAll('button').forEach(function(x){ x.disabled = true; });
      unpSave(r, b.getAttribute('data-v')).then(unpClose).catch(function(er){ unpClose(); alert(er.message==='state_changed'?'이미 취소됐거나 신청·결제 상태가 바뀌었습니다. 명단을 새로고침해 주세요.':'저장 결과를 확인하지 못했습니다. 다시 누르기 전에 명단을 새로고침해 주세요.'); });
    });
    document.body.appendChild(o);
  }
  /* 날짜 묶음 아래에 붙는 «미입금 취소» 칸 */
  function unpBox(list){
    var box = document.createElement('details'); box.className = 'unp-box';
    var sm = document.createElement('summary'); sm.textContent = '미입금 취소 ' + list.length + '명 (명단 · 정원에서 제외)'; box.appendChild(sm);
    list.forEach(function(r){
      var row = document.createElement('div'); row.className = 'unp-row';
      var nm = document.createElement('b'); nm.textContent = r.name || '(이름 없음)'; row.appendChild(nm);
      var info = document.createElement('span'); info.className = 'unp-info';
      info.textContent = [r.nat, r.email, UNP_LABEL[r.absence] || '미입금 취소'].filter(Boolean).join(' · '); row.appendChild(info);
      var n = +r.unpaid_count || 1;
      var cnt = document.createElement('span'); cnt.className = 'unp-cnt' + (n > 1 ? ' many' : ''); cnt.textContent = '누적 ' + n + '회'; row.appendChild(cnt);
      var back = document.createElement('button'); back.type = 'button'; back.className = 'unp-back'; back.textContent = '되돌리기';
      back.title = '미입금 취소 표시를 지우고 신청 목록으로 돌려놓습니다';
      back.addEventListener('click', function(){
        if (!confirm((r.name || '이 신청') + ' — 신청 목록으로 되돌릴까요?')) return;
        back.disabled = true;
        unpSave(r, '').catch(function(er){ back.disabled = false; alert('되돌리지 못했습니다. (' + er.message + ')'); });
      });
      row.appendChild(back);
      box.appendChild(row);
    });
    return box;
  }
  function absPrev(r){
    if (r._ap === undefined) r._ap = Math.max(0, (+r.late_count || 0) + (+r.noshow_count || 0) - (r.absence ? 1 : 0));
    return r._ap;
  }
  /* 체크인 화면 언어 (2026-10-12) — 일본인 스태프도 쓸 수 있도록 한국어/日本語 전환. 고른 언어는 이 기기에 기억합니다.
     처음 열 때는 사이트에서 고른 언어를 따릅니다. 신청 목록 등 다른 관리자 화면은 한국어 그대로입니다. */
  var CKT = {
    ko: { dlg:'체크인', close:'닫기', date:'모임 날짜', refresh:'새로고침', loading:'불러오는 중…', att:' 출석',
      search:'이름 검색 · 초성(ㅎㄱㄷ)도 돼요', all:'전체', todo:'미출석', done:'출석', onsite:'현장결제 예정', unpaid:'미입금', abs:'불참',
      onsiteHint:'현장결제가 승인된 분만 표시합니다. 실제 수납 여부는 기록되지 않습니다.', emptyOnsite:'이 날짜에 현장결제 예정자가 없습니다.',
      undo:'되돌리기', late:'기한 후 취소', lateS:'당일·환불 마감 뒤에 취소 연락', noshow:'무단 불참', noshowS:'연락 없이 오지 않음',
      clear:'불참 표시 지우기', wd:['일','월','화','수','목','금','토'], emptyDay:'이 날짜에 신청자가 없습니다.', emptyQ:'찾는 이름이 없습니다.',
      ja:'일본', ko:'한국', staff:'스탭', ppl:'명', noname:'이름 없음', nodrink:'음료 없음',
      drinkReview:'음료 확인', payStaff:'스탭', payPaid:'입금', payOnsite:'현장결제 승인', payUnpaid:'미입금', absBtn:'불참', absMark:' 불참 표시',
      tOn:' 출석', tOff:' 출석 취소', tClear:' 불참 표시 지움', sheetT:' — 불참 표시',
      eAtt:' 출석을 저장하지 못했습니다. 와이파이를 확인하고 다시 눌러 주세요.', eAbs:' 불참 표시를 저장하지 못했습니다', eList:'명단을 불러오지 못했습니다', other:'日本語' },
    ja: { dlg:'チェックイン', close:'閉じる', date:'開催日', refresh:'更新', loading:'読み込み中…', att:' 出席',
      search:'名前で検索（ローマ字もOK）', all:'全員', todo:'未出席', done:'出席', onsite:'当日払い予定', unpaid:'未入金', abs:'欠席',
      onsiteHint:'当日払いが承認された方のみ表示します。現金を受け取ったかどうかは記録されません。', emptyOnsite:'この日に当日払いの予定者はいません。',
      undo:'元に戻す', late:'期限後キャンセル', lateS:'当日・返金締切後にキャンセルの連絡', noshow:'無断欠席', noshowS:'連絡なしで来なかった',
      clear:'欠席の記録を消す', wd:['日','月','火','水','木','金','土'], emptyDay:'この日の申込者はいません。', emptyQ:'該当する名前がありません。',
      ja:'日本', ko:'韓国', staff:'スタッフ', ppl:'名', noname:'名前なし', nodrink:'ドリンクなし',
      drinkReview:'ドリンク確認', payStaff:'スタッフ', payPaid:'入金済み', payOnsite:'当日払い承認済み', payUnpaid:'未入金', absBtn:'欠席', absMark:' の欠席を記録',
      tOn:' 出席', tOff:' 出席を取り消し', tClear:' 欠席の記録を削除', sheetT:' — 欠席の記録',
      eAtt:' の出席を保存できませんでした。Wi-Fiを確認して、もう一度押してください。', eAbs:' の欠席の記録を保存できませんでした', eList:'名簿を読み込めませんでした', other:'한국어' }
  };
  function ckLangInit(){
    if (CK.lang) return;
    var v = '';
    try { v = localStorage.getItem('irotomo-ck-lang') || ''; } catch (e) {}
    CK.lang = (v === 'ko' || v === 'ja') ? v : (document.body.getAttribute('data-lang') === 'ja' ? 'ja' : 'ko');
  }
  function ckT(k){ return (CKT[CK.lang || 'ko'] || CKT.ko)[k]; }
  function ckAbsLabel(a){ return a === 'late' ? ckT('late') : a === 'noshow' ? ckT('noshow') : ''; }
  /* 언어를 바꾸면 화면을 다시 만들고, 보던 날짜·검색어·필터는 그대로 둡니다 */
  function ckSetLang(l){
    CK.lang = l; try { localStorage.setItem('irotomo-ck-lang', l); } catch (e) {}
    var el = $a('ck'); if (!el) return;
    var d = $a('ck-date').value, q = $a('ck-q').value, f = CK.f;
    el.remove(); ckBuild();
    $a('ck').hidden = false;
    ckFillDates(); if (d) $a('ck-date').value = d; $a('ck-q').value = q;
    CK.f = f; $a('ck-f').querySelectorAll('button').forEach(function(x){ x.setAttribute('aria-pressed', String(x.dataset.f === f)); });
    ckPaint();
  }
  function ckPay(r){
    if(friendState(r))return ['referral',CK.lang==='ja'?(r.referral_state==='approved'?'紹介承認・ドリンク無料':'紹介確認中'):r.referral_state==='approved'?'소개 승인 · 음료 무료':'소개 검토 중'];
    if (+r.staff === 1) return ['staff', ckT('payStaff')];
    if (+r.paid === 1) return ['paid', ckT('payPaid')];
    if (+r.onsite === 1) return ['onsite', ckT('payOnsite')];
    return ['unpaid', ckT('payUnpaid')];
  }
  // Approval is not cash collection. Keep checked-in guests in the queue
  // because attendance does not prove payment, but leave out recorded absences.
  function ckOnsite(r){ return !r.absence && ckPay(r)[0] === 'onsite'; }
  function ckDrink(r){
    var d = (ADMIN_DRINK_CATALOG || []).filter(function(x){ return x.id === r.drink; })[0];
    return d ? ((CK.lang === 'ja' && d.ja) ? d.ja : d.ko) : (r.drink ? String(r.drink) : ckT('nodrink'));
  }
  function ckBuild(){
    if ($a('ck')) return;
    ckLangInit();
    var el = document.createElement('div');
    el.id = 'ck'; el.className = 'ck'; el.hidden = true;
    el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', ckT('dlg'));
    (SG.rows || []).forEach(absPrev);
    el.innerHTML =
      '<style>' +
        '@media(max-width:560px){#ck .ck-f{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));overflow:visible}' +
        '#ck .ck-f button{display:flex;justify-content:center;align-items:center;gap:4px;height:auto;min-height:44px;padding:5px;white-space:normal;font-size:12px;line-height:1.2}' +
        '#ck .ck-f button em{margin-left:0;white-space:nowrap}}' +
        '#ck .ck-onsite-note{margin:8px 0 0;color:#DDE2EF;font-size:12px;line-height:1.5}' +
        '#ck .ck-onsite-note[hidden]{display:none}' +
      '</style>' +
      '<div class="ck-top">' +
        '<div class="ck-r1"><button type="button" class="ck-x" id="ck-x" aria-label="' + ckT('close') + '">✕</button>' +
        '<select id="ck-date" aria-label="' + ckT('date') + '"></select>' +
        '<button type="button" class="ck-ref ck-lang" id="ck-lang" lang="' + (CK.lang === 'ja' ? 'ko' : 'ja') + '">' + ckT('other') + '</button>' +
        '<button type="button" class="ck-ref" id="ck-ref">' + ckT('refresh') + '</button></div>' +
        '<div class="ck-prog"><div class="ck-num"><b id="ck-n">0</b><span id="ck-all">/0' + ckT('att') + '</span></div><div class="ck-bar"><i id="ck-bar"></i></div></div>' +
        '<input type="search" id="ck-q" placeholder="' + ckT('search') + '" autocomplete="off" enterkeyhint="search">' +
        '<div class="ck-f" id="ck-f">' +
          '<button type="button" data-f="all" aria-pressed="true">' + ckT('all') + '<em></em></button>' +
          '<button type="button" data-f="todo" aria-pressed="false">' + ckT('todo') + '<em></em></button>' +
          '<button type="button" data-f="done" aria-pressed="false">' + ckT('done') + '<em></em></button>' +
          '<button type="button" data-f="onsite" aria-pressed="false"><span>' + ckT('onsite') + '</span><em></em></button>' +
          '<button type="button" data-f="unpaid" aria-pressed="false">' + ckT('unpaid') + '<em></em></button>' +
          '<button type="button" data-f="abs" aria-pressed="false">' + ckT('abs') + '<em></em></button>' +
          '<button type="button" data-f="drink" aria-pressed="false"><span>' + ckT('drinkReview') + '</span><em></em></button>' +
        '</div>' +
        '<p class="ck-onsite-note" id="ck-onsite-note" hidden>' + ckT('onsiteHint') + '</p>' +
      '</div>' +
      '<div class="ck-list" id="ck-list"></div>' +
      '<div class="ck-toast" id="ck-toast" hidden><span id="ck-toast-t"></span><button type="button" id="ck-undo">' + ckT('undo') + '</button></div>' +
      '<div class="ck-sheet" id="ck-sheet" hidden><div class="ck-sheet-in" role="dialog" aria-labelledby="ck-sheet-t">' +
        '<p class="ck-sheet-t" id="ck-sheet-t"></p>' +
        '<button type="button" data-a="late">' + ckT('late') + '<small>' + ckT('lateS') + '</small></button>' +
        '<button type="button" data-a="noshow">' + ckT('noshow') + '<small>' + ckT('noshowS') + '</small></button>' +
        '<button type="button" data-a="" class="ck-sheet-clear">' + ckT('clear') + '</button>' +
        '<button type="button" data-a="x" class="ck-sheet-x">' + ckT('close') + '</button>' +
      '</div></div>';
    document.body.appendChild(el);
    $a('ck-x').addEventListener('click', ckClose);
    $a('ck-lang').addEventListener('click', function(){ ckSetLang(CK.lang === 'ja' ? 'ko' : 'ja'); });
    $a('ck-sheet').addEventListener('click', function(e){
      if (e.target === this) { ckSheetClose(); return; }
      var b = e.target.closest('button[data-a]'); if (!b) return;
      var r = CK.sheetRow; ckSheetClose();
      if (b.dataset.a !== 'x' && r) ckAbsence(r, b.dataset.a);
    });
    $a('ck-ref').addEventListener('click', function(){ ckRefresh(true); });
    $a('ck-date').addEventListener('change', function(){ $a('ck-q').value = ''; ckPaint(); $a('ck-list').scrollTop = 0; });
    $a('ck-q').addEventListener('input', ckPaint);
    $a('ck-f').addEventListener('click', function(e){
      var b = e.target.closest('button[data-f]'); if (!b) return;
      CK.f = b.dataset.f;
      $a('ck-f').querySelectorAll('button').forEach(function(x){ x.setAttribute('aria-pressed', String(x === b)); });
      ckPaint(); $a('ck-list').scrollTop = 0;
    });
    document.addEventListener('keydown', function(e){ if (e.key !== 'Escape' || !$a('ck') || $a('ck').hidden) return; if (!$a('ck-sheet').hidden) ckSheetClose(); else ckClose(); });
  }
  function ckFillDates(){
    var sel = $a('ck-date'), cur = sel.value, days = {};
    (SG.rows || []).forEach(function(r){ if (r.date && +r.waitlisted !== 1) days[r.date] = 1; });
    var arr = Object.keys(days).sort(), WD = ckT('wd');
    sel.innerHTML = '';
    arr.forEach(function(d){
      var o = document.createElement('option'); o.value = d;
      o.textContent = d.replace(/-/g, '.') + ' (' + WD[new Date(d + 'T00:00:00').getDay()] + ')';
      sel.appendChild(o);
    });
    if (cur && days[cur]) { sel.value = cur; return; }
    var today = kstToday();
    var t = arr.filter(function(d){ return d >= today; })[0];
    if (t) sel.value = t; else if (arr.length) sel.value = arr[arr.length - 1];
  }
  function ckPaint(){
    var box = $a('ck-list'); if (!box) return;
    var d = $a('ck-date').value, q = $a('ck-q').value;
    var all = (SG.rows || []).filter(function(r){ return r.date === d && +r.waitlisted !== 1; });
    var done = all.filter(function(r){ return +r.attended === 1; }).length;
    var unpaid = all.filter(function(r){ return ckPay(r)[0] === 'unpaid'; }).length;
    var onsite = all.filter(ckOnsite).length;
    var absN = all.filter(function(r){ return !!r.absence; }).length;
    all.forEach(absPrev);
    $a('ck-n').textContent = done;
    $a('ck-all').textContent = '/' + all.length + ckT('att');
    $a('ck-bar').style.width = (all.length ? Math.round(done * 100 / all.length) : 0) + '%';
    var cnt = { all:all.length, todo:all.length - done - absN, done:done, onsite:onsite, unpaid:unpaid, abs:absN, drink:all.filter(drinkNeedsReview).length };
    $a('ck-onsite-note').hidden = CK.f !== 'onsite';
    $a('ck-f').querySelectorAll('button').forEach(function(b){ b.querySelector('em').textContent = cnt[b.dataset.f]; });
    var list = all.filter(function(r){
      if (CK.f === 'todo' && (+r.attended === 1 || r.absence)) return false;
      if (CK.f === 'abs' && !r.absence) return false;
      if (CK.f === 'done' && +r.attended !== 1) return false;
      if (CK.f === 'unpaid' && ckPay(r)[0] !== 'unpaid') return false;
      if (CK.f === 'onsite' && !ckOnsite(r)) return false;
      if (CK.f === 'drink' && !drinkNeedsReview(r)) return false;
      return ckMatch(r, q);
    });
    box.innerHTML = '';
    if (!all.length) { box.innerHTML = '<p class="ck-empty">' + ckT('emptyDay') + '</p>'; return; }
    if (!list.length) {
      box.innerHTML = '<p class="ck-empty">' + ckT(CK.f === 'onsite' && !onsite ? 'emptyOnsite' : 'emptyQ') + '</p>';
      return;
    }
    /* 일본 → 한국 → 스탭 묶음, 각 묶음 안은 이름순(순서는 출석해도 바뀌지 않음) */
    var groups = [
      [ckT('ja'), nameSort(list.filter(function(r){ return +r.staff !== 1 && seatIsJa(r); }), true)],
      [ckT('ko'), nameSort(list.filter(function(r){ return +r.staff !== 1 && !seatIsJa(r); }), false)],
      [ckT('staff'), nameSort(list.filter(function(r){ return +r.staff === 1; }), false)]
    ];
    groups.forEach(function(g){
      if (!g[1].length) return;
      var h = document.createElement('p'); h.className = 'ck-sec'; h.textContent = g[0] + ' · ' + g[1].length + ckT('ppl');
      box.appendChild(h);
      g[1].forEach(function(r){
        var wrap = document.createElement('div'); wrap.className = 'ck-r' + (r.absence ? ' abs' : '');
        var b = document.createElement('button'); b.type = 'button'; b.className = 'ck-p';
        b.setAttribute('aria-pressed', String(+r.attended === 1));
        var c = document.createElement('span'); c.className = 'ck-c'; c.setAttribute('aria-hidden', 'true');
        var nm = document.createElement('span'); nm.className = 'ck-nm'; nm.textContent = r.name || ckT('noname');
        var sm = document.createElement('small'); sm.textContent = ckDrink(r);
        if (r.absence) { var ab = document.createElement('b'); ab.className = 'ck-abs'; ab.textContent = ckAbsLabel(r.absence); sm.appendChild(ab); }
        /* 블랙리스트 · 이전 취소·불참 횟수는 참가자 앞에서 보이지 않도록 체크인에는 넣지 않습니다 — 신청 내역에서만 (2026-10-10) */
        nm.appendChild(sm);
        if(drinkNeedsReview(r))nm.appendChild(drinkReviewBadge(r,CK.lang));
        var p = ckPay(r), bd = document.createElement('span'); bd.className = 'ck-b ' + p[0]; bd.textContent = p[1];
        b.appendChild(c); b.appendChild(nm); b.appendChild(bd);
        b.addEventListener('click', function(){ ckToggle(r); });
        var mb = document.createElement('button'); mb.type = 'button'; mb.className = 'ck-m';
        mb.textContent = r.absence ? ckT('absBtn') + ' ✓' : ckT('absBtn'); mb.setAttribute('aria-label', (r.name || '') + ckT('absMark'));
        mb.addEventListener('click', function(){ ckSheetOpen(r); });
        wrap.appendChild(b); wrap.appendChild(mb);
        box.appendChild(wrap);
      });
    });
  }
  function ckToast(r, v){
    var t = $a('ck-toast'); clearTimeout(CK.toastT);
    $a('ck-toast-t').textContent = (r.name || '') + (v ? ckT('tOn') : ckT('tOff'));
    $a('ck-undo').onclick = function(){ t.hidden = true; ckToggle(r, true); };
    t.hidden = false;
    CK.toastT = setTimeout(function(){ t.hidden = true; }, 5000);
  }
  function ckToggle(r, quiet){
    var prev = +r.attended === 1 ? 1 : 0, v = prev ? 0 : 1, prevAbs = r.absence || '';
    r.attended = v; if (v) r.absence = ''; ckPaint(); try { checkinPaint(); } catch (e) {}
    if (navigator.vibrate) { try { navigator.vibrate(v ? 18 : 8); } catch (e) {} }
    if (!quiet) ckToast(r, v); else $a('ck-toast').hidden = true;
    CK.pending++;
    var body = { action:'signup_save', token: ADMIN.token, id: r.id, attended: v };
    if (v && prevAbs) body.absence = '';
    apiPost(body).then(function(x){
      if (!x || !x.ok) throw new Error((x && x.error) || 'fail');
    }).catch(function(){
      r.attended = prev; r.absence = prevAbs; ckPaint(); try { checkinPaint(); } catch (e) {}
      alert((r.name || '') + ckT('eAtt'));
    }).then(function(){ CK.pending--; });
  }
  function ckSheetOpen(r){
    CK.sheetRow = r;
    $a('ck-sheet-t').textContent = (r.name || '') + ckT('sheetT');
    $a('ck-sheet').querySelector('.ck-sheet-clear').hidden = !r.absence;
    $a('ck-sheet').hidden = false;
  }
  function ckSheetClose(){ $a('ck-sheet').hidden = true; CK.sheetRow = null; }
  function ckAbsence(r, a){
    a = a || ''; absPrev(r);
    var prevA = r.absence || '', prevAt = +r.attended === 1 ? 1 : 0;
    if (a === prevA) return;
    r.absence = a; if (a) r.attended = 0;
    ckPaint(); try { checkinPaint(); } catch (e) {}
    var t = $a('ck-toast'); clearTimeout(CK.toastT);
    $a('ck-toast-t').textContent = (r.name || '') + (a ? ' ' + ckAbsLabel(a) : ckT('tClear'));
    $a('ck-undo').onclick = function(){ t.hidden = true; ckAbsence(r, prevA); if (prevAt && !r.attended) ckToggle(r, true); };
    t.hidden = false; CK.toastT = setTimeout(function(){ t.hidden = true; }, 5000);
    CK.pending++;
    apiPost({ action:'signup_save', token: ADMIN.token, id: r.id, absence: a, attended: a ? 0 : prevAt }).then(function(x){
      if (!x || !x.ok) throw new Error((x && x.error) || 'fail');
    }).catch(function(e){
      r.absence = prevA; r.attended = prevAt; ckPaint(); try { checkinPaint(); } catch (er) {}
      alert((r.name || '') + ckT('eAbs') + ' (' + e.message + ')');
    }).then(function(){ CK.pending--; });
  }
  /* 여러 스탭이 각자 휴대폰으로 체크할 수 있도록 서버 명단을 다시 받아 옵니다 (저장 중일 때는 건너뜀) */
  function ckRefresh(manual){
    if (CK.pending) return;
    var b = $a('ck-ref'); if (manual && b) { b.disabled = true; b.textContent = ckT('loading'); }
    apiPost({ action:'signups', token: ADMIN.token }).then(function(d){
      if (!d || !d.ok) throw new Error((d && d.error) || 'fail');
      if (CK.pending) return;
      sgSetRows(d.rows);
      if (d.closed) CLOSED=d.closed;
      if (d.drink_caps) DRINK_CAPS=d.drink_caps;
      if (d.drinks) adminApplyCatalog(d.drinks);
      ckFillDates(); ckPaint(); try { checkinPaint(); } catch (e) {}
    }).catch(function(e){ if (manual) alert(ckT('eList') + ' (' + e.message + ')'); })
      .then(function(){ var bb = $a('ck-ref'); if (bb) { bb.disabled = false; bb.textContent = ckT('refresh'); } });
  }
  function ckOpen(){
    ckBuild();
    var el = $a('ck');
    el.hidden = false; document.documentElement.classList.add('ck-on');
    if ((SG.rows || []).length) { ckFillDates(); ckPaint(); }
    ckRefresh(false);
    clearInterval(CK.timer);
    CK.timer = setInterval(function(){ if (!$a('ck').hidden && !document.hidden) ckRefresh(false); }, 45000);
  }
  function ckClose(){
    var el = $a('ck'); if (!el) return;
    el.hidden = true; $a('ck-toast').hidden = true; ckSheetClose();
    document.documentElement.classList.remove('ck-on');
    clearInterval(CK.timer);
    try { loadDashboard(true); } catch (e) {}
  }
  on('adm-ck-open', 'click', ckOpen);

  /* ── 블랙리스트 (2026-10-10) ─────────────────────────────────
     단계: watch 주의 인물 · deny 참가 거부 필요. 신청은 그대로 받고 관리자 화면(신청 목록·체크인·자리 배정)에만 표시합니다.
     사람 기준은 이메일(없으면 이름). 이메일이 달라도 이름이 같으면 «블랙리스트와 같은 이름»으로 알려 줍니다. */
  var BL_LABEL = { watch:'주의 인물', deny:'참가 거부 필요' };
  var BL = { target:null, rows:[] };
  function blBuild(){
    if ($a('bl-dlg')) return;
    var el = document.createElement('div'); el.id = 'bl-dlg'; el.className = 'bl-dlg'; el.hidden = true;
    el.innerHTML =
      '<div class="bl-in" role="dialog" aria-labelledby="bl-t">' +
        '<p class="bl-t" id="bl-t"></p><p class="bl-sub" id="bl-sub"></p>' +
        '<div class="bl-manual" id="bl-manual" hidden>' +
          '<label>이름<input type="text" id="bl-name" maxlength="60" autocomplete="off" placeholder="신청할 때 쓸 이름"></label>' +
          '<label>이메일 (선택)<input type="email" id="bl-email" maxlength="120" autocomplete="off" placeholder="알면 적어 주세요"></label>' +
          '<p class="bl-hint">이메일을 적으면 같은 이메일로 신청할 때 바로 표시되고, 이름만 적으면 같은 이름으로 신청할 때 «블랙리스트와 같은 이름»으로 알려 드립니다.</p>' +
        '</div>' +
        '<div class="bl-lv">' +
          '<label class="watch"><input type="radio" name="bl-lv" value="watch"><span>주의 인물<small>지켜볼 필요가 있음</small></span></label>' +
          '<label class="deny"><input type="radio" name="bl-lv" value="deny"><span>참가 거부 필요<small>다음 신청은 받지 않는 것이 좋음</small></span></label>' +
        '</div>' +
        '<textarea id="bl-reason" maxlength="300" rows="3" placeholder="사유 (운영자만 봅니다)"></textarea>' +
        '<div class="bl-btns"><button type="button" class="pri" id="bl-save">저장</button><button type="button" id="bl-del">해제</button><button type="button" id="bl-close">닫기</button></div>' +
        '<p class="bl-note">신청은 그대로 받습니다. 신청 내역에만 표시되며(체크인 화면에는 나오지 않음), 같은 이메일로 신청한 기록 모두에 표시됩니다.</p>' +
      '</div>';
    document.body.appendChild(el);
    el.addEventListener('click', function(e){ if (e.target === el) blClose(); });
    $a('bl-close').addEventListener('click', function(){ blClose(); });
    $a('bl-save').addEventListener('click', blSave);
    $a('bl-del').addEventListener('click', blDel);
  }
  function blOpen(t){
    blBuild(); BL.target = t;
    /* cf-71: 직접 추가 — 이름 · 이메일을 적는 칸을 보여 줍니다 */
    $a('bl-manual').hidden = !t.manual;
    $a('bl-sub').hidden = !!t.manual;
    if (t.manual) { $a('bl-name').value = ''; $a('bl-email').value = ''; setTimeout(function(){ $a('bl-name').focus(); }, 60); }
    $a('bl-t').textContent = t.manual ? '블랙리스트에 직접 추가' : (t.name || '이름 없음') + ' — 블랙리스트';
    $a('bl-sub').textContent = t.email || '(이메일 없음 · 이름으로 구분)';
    var lv = t.level || 'watch';
    document.querySelectorAll('#bl-dlg input[name="bl-lv"]').forEach(function(x){ x.checked = (x.value === lv); });
    $a('bl-reason').value = t.reason || '';
    $a('bl-del').hidden = !t.level;
    $a('bl-dlg').hidden = false;
  }
  /* 창을 닫아도 대상(BL.target)은 지우지 않습니다 — 앞선 저장이 늦게 끝나며 다음 대상을 지우는 일이 없도록 */
  function blClose(t){ if (t && BL.target !== t) return; if ($a('bl-dlg')) $a('bl-dlg').hidden = true; }
  function blBody(t){
    t = t || {};
    if (t.manual) return { manual: 1, name: ($a('bl-name').value || '').trim(), email: ($a('bl-email').value || '').trim() };
    return t.id ? { id: t.id } : { pkey: t.pkey };
  }
  function blSave(){
    var lvEl = document.querySelector('#bl-dlg input[name="bl-lv"]:checked');
    var tg = BL.target; if (!tg) return;
    var body = blBody(tg); body.action = 'blacklist_save'; body.token = ADMIN.token;
    if (tg.manual && !body.name && !body.email) { alert('이름이나 이메일 중 하나는 적어 주세요.'); return; }
    if (tg.manual && body.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(body.email)) { alert('이메일 형식을 확인해 주세요.'); return; }
    body.level = lvEl ? lvEl.value : 'watch'; body.reason = $a('bl-reason').value;
    $a('bl-save').disabled = true;
    apiPost(body).then(function(x){
      if (!x || !x.ok) throw new Error((x && x.error) || 'fail');
      blClose(tg); blAfterChange();
    }).catch(function(e){ alert('저장하지 못했습니다 (' + e.message + ')'); })
      .then(function(){ $a('bl-save').disabled = false; });
  }
  function blDel(){
    var t = BL.target; if (!t) return;
    if (!confirm((t.name || '') + ' — 블랙리스트에서 해제할까요?')) return;
    var body = blBody(t); body.action = 'blacklist_del'; body.token = ADMIN.token;
    apiPost(body).then(function(x){
      if (!x || !x.ok) throw new Error((x && x.error) || 'fail');
      blClose(t); blAfterChange();
    }).catch(function(e){ alert('해제하지 못했습니다 (' + e.message + ')'); });
  }
  /* 같은 사람의 다른 날짜 신청에도 표시가 바뀌므로 명단을 다시 받아 옵니다 */
  function blAfterChange(){
    apiPost({ action:'signups', token: ADMIN.token }).then(function(d){
      if (!d || !d.ok) return;
      sgSetRows(d.rows);
      try { paintSg(); } catch (e) {}
      try { checkinPaint(); } catch (e) {}
      try { if ($a('ck') && !$a('ck').hidden) { ckFillDates(); ckPaint(); } } catch (e) {}
      try { seatPaint(); } catch (e) {}
    });
    if ($a('bl-list') && !$a('bl-list').closest('.sg-pane').hidden) blLoad();
  }
  function blLoad(){
    var box = $a('bl-list'); if (!box) return;
    box.innerHTML = '<p class="seat-empty">불러오는 중…</p>';
    apiPost({ action:'blacklist_list', token: ADMIN.token }).then(function(d){
      if (!d || !d.ok) throw new Error((d && d.error) || 'fail');
      BL.rows = d.rows || []; blPaint();
    }).catch(function(e){ box.innerHTML = '<p class="seat-empty">불러오지 못했습니다 (' + esc(e.message) + ')</p>'; });
  }
  function blPaint(){
    var box = $a('bl-list'); if (!box) return;
    var deny = BL.rows.filter(function(x){ return x.level === 'deny'; }).length;
    $a('bl-count').textContent = '참가 거부 필요 ' + deny + '명 · 주의 인물 ' + (BL.rows.length - deny) + '명';
    box.innerHTML = '';
    if (!BL.rows.length) { box.innerHTML = '<p class="seat-empty">블랙리스트에 올린 사람이 없습니다. 신청 목록의 «블랙» 버튼이나 위 «+ 직접 추가»로 올릴 수 있습니다.</p>'; return; }
    BL.rows.slice().sort(function(a, b){ return (a.level === 'deny' ? 0 : 1) - (b.level === 'deny' ? 0 : 1) || (+b.updatedAt - +a.updatedAt); })
    .forEach(function(x){
      var row = document.createElement('div'); row.className = 'bl-row ' + x.level;
      var info = document.createElement('div'); info.className = 'bl-info';
      var nm = document.createElement('b'); nm.textContent = x.name || '이름 없음';
      var lv = document.createElement('span'); lv.className = 'sg-bl ' + x.level; lv.textContent = BL_LABEL[x.level] || x.level;
      var em = document.createElement('small'); em.textContent = (x.email || '이메일 없음') + ' · ' + (x.updatedAt ? new Date(+x.updatedAt).toLocaleDateString('ko-KR') : '');
      var rs = document.createElement('p'); rs.className = 'bl-reason'; rs.textContent = x.reason || '사유 없음';
      info.appendChild(nm); info.appendChild(lv); info.appendChild(em); info.appendChild(rs);
      var ed = document.createElement('button'); ed.type = 'button'; ed.className = 'sg-bl-btn'; ed.textContent = '수정';
      ed.addEventListener('click', function(){ blOpen({ pkey: x.pkey, name: x.name, email: x.email, level: x.level, reason: x.reason }); });
      row.appendChild(info); row.appendChild(ed); box.appendChild(row);
    });
  }
  on('bl-reload', 'click', blLoad);
  on('bl-add', 'click', function(){ blOpen({ manual: true }); });
  on('ck-open', 'click', ckOpen);

  /* ── 자리 배정 ─────────────────────────────────────────────
     국적 비율을 최대한 일정하게 유지하고, 스탭을 먼저 흩어 놓은 뒤
     같은 조합의 반복이 적도록 여러 회차를 랜덤 배정합니다. */
  var SEAT = { result:null, serial:0 };

  function seatIsJa(r){ return /日本|일본/.test(String(r && r.nat || '')); }
  function seatNat(r){ return seatIsJa(r) ? '일본' : '한국'; }
  function seatShuffle(a){
    a = a.slice();
    for (var i=a.length-1;i>0;i--){
      var j=Math.floor(Math.random()*(i+1)), t=a[i]; a[i]=a[j]; a[j]=t;
    }
    return a;
  }
  function seatId(r){ return String(r && r.id || (r.name+'|'+r.createdAt)); }
  /* 자리표에서도 처음 오신 분을 알아볼 수 있게 표시합니다.
     신규는 되도록 재참가자 사이에 섞이는 편이 좋습니다. */
  function seatVisitTag(r){
    if (+r.staff === 1) return null;
    if (+r.prior_visit_count < 0) return null;   /* 이력을 알 수 없는 경우 */
    var prior = +r.prior_visit_count || 0;
    var el = document.createElement('em');
    el.className = 'seat-visit ' + (prior > 0 ? 'repeat' : 'new');
    el.textContent = prior > 0 ? '재' : '新';
    el.title = prior > 0 ? ('재참가 · 이전 기록 ' + prior + '회') : '신규 참가';
    return el;
  }
  function seatPairKey(a,b){ a=seatId(a); b=seatId(b); return a < b ? a+'§'+b : b+'§'+a; }

  function seatFillDates(){
    var sel=$a('seat-date'); if (!sel || !SG.rows) return;
    var current=sel.value, days={};
    SG.rows.forEach(function(r){ if (r.date) days[r.date]=1; });
    var arr=Object.keys(days).sort();
    sel.innerHTML='';
    arr.forEach(function(d){ var o=document.createElement('option'); o.value=d; o.textContent=d.replace(/-/g,'.'); sel.appendChild(o); });
    if (current && days[current]) sel.value=current;
    else {
      var today=new Date(); today.setHours(0,0,0,0);
      var next=arr.find(function(d){ return new Date(d+'T00:00:00')>=today; });
      if (next) sel.value=next; else if (arr.length) sel.value=arr[arr.length-1];
    }
  }

  function seatRows(){
    var d=$a('seat-date') && $a('seat-date').value;
    var paidOnly=$a('seat-paid') && $a('seat-paid').value==='paid';
    return (SG.rows||[]).filter(function(r){
      if (r.date!==d || +r.waitlisted===1) return false;
      /* 기한 후 취소 · 무단 불참으로 표시한 사람은 자리 배정에서 뺍니다 (2026-10-10) */
      if (r.absence) return false;
      if (!paidOnly) return true;
      return sgConfirmed(r);
    });
  }

  /* ── 2차 전용 탭: 참가 체크 + 랜덤번호 ────────────────────
     참가 체크는 신청자 메모 #2차, 랜덤번호 결과는 D1에 날짜별 저장합니다. */
  var AFTER_ORDER = {};

  function afterDate(){ return ($a('after-date') && $a('after-date').value) || ''; }
  function afterRows(d){
    d = d || afterDate();
    return (SG.rows || []).filter(function(r){ return r.date === d && +r.waitlisted!==1; });
  }
  function afterSelected(d){ return afterRows(d).filter(function(r){ return afterHas(r); }); }
  function afterOrderGet(d){ return AFTER_ORDER[d] || []; }

  function afterFillDates(){
    var sel=$a('after-date'); if(!sel) return;
    var current=sel.value, days={};
    (SG.rows||[]).forEach(function(r){ if(r.date && +r.waitlisted!==1) days[r.date]=1; });
    var arr=Object.keys(days).sort(); sel.innerHTML='';
    arr.forEach(function(d){ var o=document.createElement('option'); o.value=d; o.textContent=d.replace(/-/g,'.'); sel.appendChild(o); });
    if(current && days[current]) sel.value=current;
    else {
      var today=new Date(); today.setHours(0,0,0,0);
      var next=arr.find(function(d){ return new Date(d+'T00:00:00')>=today; });
      if(next) sel.value=next; else if(arr.length) sel.value=arr[arr.length-1];
    }
  }

  function afterMeta(r){ if(+r.staff===1) return '스탭'; return seatIsJa(r) ? '일본' : '한국'; }

  function afterLoadOrder(d){
    d=d||afterDate(); if(!d||!ADMIN.token) return Promise.resolve();
    var note=$a('after-result-note'); if(note) note.textContent='저장된 랜덤번호 불러오는 중…';
    return apiPost({action:'after_status',token:ADMIN.token,date:d}).then(function(x){
      if(!x||!x.ok) throw new Error((x&&x.error)||'fail');
      AFTER_ORDER[d]=(x.assignments||[]).sort(function(a,b){return +a.rand_no-+b.rand_no;})
        .map(function(a){return String(a.signup_id);});
      afterRenderResult();
    }).catch(function(){
      if(note) note.textContent='저장된 랜덤번호를 불러오지 못했습니다.';
    });
  }

  function afterClearOrder(d){
    d=d||afterDate(); if(!d) return Promise.resolve();
    delete AFTER_ORDER[d]; afterRenderResult();
    return apiPost({action:'after_clear',token:ADMIN.token,date:d}).catch(function(){});
  }

  function afterSaveOrder(d,ids){
    var assignments=(ids||[]).map(function(id,i){return {signup_id:String(id),rand_no:i+1};});
    return apiPost({action:'after_save',token:ADMIN.token,date:d,assignments:assignments}).then(function(x){
      if(!x||!x.ok) throw new Error((x&&x.error)||'fail');
      AFTER_ORDER[d]=ids.slice();
      afterRenderResult();
      return x;
    });
  }

  function afterSetAndSave(r,on){
    afterSet(r,on);
    var cur=String(r.memo||'');
    var next=on ? (AFTER_RE.test(cur) ? cur : (cur ? cur+' '+AFTER_TAG : AFTER_TAG))
                : cur.replace(AFTER_RE,'').replace(/\s{2,}/g,' ').trim();
    r.memo=next;
    return apiPost({action:'signup_save',token:ADMIN.token,id:r.id,memo:next});
  }

  function afterPaint(){
    var list=$a('after-pick-list'); if(!list) return;
    var d=afterDate(), day=afterRows(d);
    var all=nameSort(day.filter(function(r){return +r.staff!==1 && seatIsJa(r);}),true)
      .concat(nameSort(day.filter(function(r){return +r.staff!==1 && !seatIsJa(r);}),false))
      .concat(nameSort(day.filter(function(r){return +r.staff===1;}),false));
    list.innerHTML='';
    if(!all.length){ list.innerHTML='<p class="seat-empty">이 날짜에 참가자가 없습니다.</p>'; afterRefresh(); return; }
    all.forEach(function(r){
      var b=document.createElement('button'); b.type='button';
      b.className='seat-chip'+(afterHas(r)?' on':'')+(+r.staff===1?' staff':'');
      b.textContent=(r.name||'이름 없음')+' · '+afterMeta(r);
      b.addEventListener('click',function(){
        var on=!afterHas(r); b.disabled=true;
        afterSetAndSave(r,on).then(function(x){
          if(!x||!x.ok) throw new Error('fail');
          b.disabled=false; b.classList.toggle('on',on);
          return afterClearOrder(d);
        }).then(afterRefresh).catch(function(){
          b.disabled=false; afterSet(r,!on); alert('2차 참가 표시를 저장하지 못했습니다.'); afterPaint();
        });
      });
      list.appendChild(b);
    });
    afterRefresh();
  }

  function afterRefresh(){
    var d=afterDate(), selected=afterSelected(d), c=$a('after-count');
    if(c) c.textContent=selected.length+'명 선택';
    afterRenderResult();
  }

  function afterRenderResult(){
    var box=$a('after-result'), note=$a('after-result-note'); if(!box) return;
    var d=afterDate(), selected=afterSelected(d), ids=afterOrderGet(d);
    var byId={}; selected.forEach(function(r){byId[String(r.id)]=r;});
    var selectedIds=selected.map(function(r){return String(r.id);}).sort();
    var orderIds=(ids||[]).map(String), orderSorted=orderIds.slice().sort();
    var valid=selectedIds.length>0 && selectedIds.length===orderSorted.length &&
      selectedIds.every(function(v,i){return v===orderSorted[i];});
    if(!valid){
      box.innerHTML='<p class="seat-empty">'+(selected.length ? selected.length+'명이 선택되었습니다. 「랜덤번호 배정」을 눌러 주세요.' : '참가자를 선택하고 「랜덤번호 배정」을 눌러 주세요.')+'</p>';
      if(note) note.textContent=selected.length ? '1~'+selected.length+'번을 중복 없이 배정합니다.' : '';
      return;
    }
    box.innerHTML='';
    orderIds.forEach(function(id,i){
      var r=byId[id]; if(!r) return;
      var row=document.createElement('div'); row.className='after-order-row';
      var no=document.createElement('span'); no.className='after-order-no'; no.textContent=String(i+1);
      var name=document.createElement('span'); name.className='after-order-name'; name.textContent=r.name||'이름 없음';
      var meta=document.createElement('span'); meta.className='after-order-meta'; meta.textContent=afterMeta(r);
      row.appendChild(no); row.appendChild(name); row.appendChild(meta); box.appendChild(row);
    });
    if(note) note.textContent=orderIds.length+'명 · D1 저장 완료';
  }

  function afterRandomize(){
    var d=afterDate(), arr=afterSelected(d).slice(), note=$a('after-result-note');
    if(!d){ alert('모임 날짜를 선택해 주세요.'); return; }
    if(!arr.length){ alert('먼저 2차 참가자를 선택해 주세요.'); return; }
    for(var i=arr.length-1;i>0;i--){ var j=Math.floor(Math.random()*(i+1)),t=arr[i];arr[i]=arr[j];arr[j]=t; }
    var ids=arr.map(function(r){return String(r.id);});
    if(note) note.textContent='D1에 저장 중…';
    afterSaveOrder(d,ids).catch(function(e){alert('랜덤번호를 저장하지 못했습니다. ('+fail(e)+')');});
  }

  function afterClearAll(){
    var d=afterDate(), list=afterSelected(d);
    if(!list.length) return;
    if(!confirm(list.length+'명의 2차 참가 표시를 모두 해제할까요?')) return;
    Promise.all(list.map(function(r){return afterSetAndSave(r,false);}))
      .then(function(){return afterClearOrder(d);}).then(afterPaint)
      .catch(function(){alert('일부 참가자의 2차 표시를 해제하지 못했습니다. 새로고침 후 확인해 주세요.');afterPaint();});
  }

  function afterCopyResult(){
    var d=afterDate(), ids=afterOrderGet(d), selected=afterSelected(d), byId={};
    selected.forEach(function(r){byId[String(r.id)]=r;});
    if(!ids.length){alert('먼저 랜덤번호를 배정해 주세요.');return;}
    var lines=ids.map(function(id,i){var r=byId[String(id)];return r?((i+1)+'\t'+(r.name||'')+'\t'+afterMeta(r)):'';}).filter(Boolean);
    var txt=lines.join('\n');
    if(navigator.clipboard&&navigator.clipboard.writeText){
      navigator.clipboard.writeText(txt).then(function(){alert('랜덤번호 결과를 복사했습니다.');}).catch(fallback);
    }else fallback();
    function fallback(){
      var ta=document.createElement('textarea');ta.value=txt;ta.style.position='fixed';ta.style.left='-9999px';document.body.appendChild(ta);ta.select();
      try{document.execCommand('copy');alert('랜덤번호 결과를 복사했습니다.');}catch(e){alert('복사하지 못했습니다.');}
      ta.remove();
    }
  }

  on('after-date','change',function(){ afterPaint(); afterLoadOrder(afterDate()); });
  on('after-random','click',afterRandomize);
  on('after-reroll','click',afterRandomize);
  on('after-clear','click',afterClearAll);
  on('after-copy','click',afterCopyResult);

  /* ── 자리 설정 저장 ───────────────────────────────────────
     테이블 구성은 몇 주씩 그대로인 경우가 많습니다.
     본 모임과 2차를 따로 저장해 두고 매주 불러 씁니다.
     2026-10-03부터 서버(D1 meta 'seat_preset')에 저장해 다른 기기에서도 불러옵니다.
     서버에 닿지 않을 때를 대비해 이 브라우저에도 같이 적어 둡니다. */
  var SEAT_KEY = 'irotomo-seat-preset';

  function seatPresetRead(){
    try { return JSON.parse(localStorage.getItem(SEAT_KEY) || '{}') || {}; }
    catch (e) { return {}; }
  }
  function seatPresetSave(){
    var scope = seatPickOn() ? 'after' : 'main';
    var all = seatPresetRead();
    all[scope] = {
      size:   +$a('seat-size').value || 6,
      max:    +$a('seat-max').value || 12,
      rounds: +$a('seat-rounds').value || 1,
      mode:   $a('seat-mode') ? $a('seat-mode').value : 'auto',
      paid:   $a('seat-paid') ? $a('seat-paid').value : 'paid',
      sizes:  seatManualSizesRaw()
    };
    var localOk = true;
    try { localStorage.setItem(SEAT_KEY, JSON.stringify(all)); } catch (e) { localOk = false; }
    var st = $a('seat-state'), label = (scope === 'after' ? '2차' : '본 모임');
    if (st) { st.classList.remove('err'); st.textContent = label + ' 설정을 저장하는 중…'; }
    apiPost({ action:'seat_preset_save', token: ADMIN.token, scope: scope, preset: all[scope] })
      .then(function(d){
        if (!d || !d.ok) throw new Error((d && d.error) || 'fail');
        if (st) { st.classList.remove('err'); st.textContent = label + ' 설정을 서버에 저장했습니다. 다른 기기에서도 불러올 수 있습니다.'; }
      })
      .catch(function(){
        if (!st) return;
        st.textContent = localOk ? '서버에 저장하지 못해 이 기기에만 저장했습니다. 잠시 뒤 다시 눌러 주세요.' : '저장하지 못했습니다.';
        st.classList.add('err');
      });
  }
  function seatPresetLoad(){
    var scope = seatPickOn() ? 'after' : 'main';
    var st = $a('seat-state');
    if (st) { st.classList.remove('err'); st.textContent = '설정을 불러오는 중…'; }
    /* 서버 값을 먼저 쓰고, 서버에 없거나 닿지 않으면 이 기기에 남은 값을 씁니다 */
    apiPost({ action:'seat_preset_get', token: ADMIN.token })
      .then(function(d){
        var p = d && d.ok && d.preset && d.preset[scope];
        if (p) seatPresetApply(scope, p, '서버');
        else seatPresetApply(scope, seatPresetRead()[scope], '이 기기');
      })
      .catch(function(){ seatPresetApply(scope, seatPresetRead()[scope], '이 기기'); });
  }
  function seatPresetApply(scope, p, from){
    var st = $a('seat-state');
    if (!p) {
      if (st) { st.textContent = '저장해 둔 ' + (scope === 'after' ? '2차' : '본 모임') + ' 설정이 없습니다.'; st.classList.add('err'); }
      return;
    }
    $a('seat-size').value = p.size || 6;
    $a('seat-max').value  = p.max || 12;
    if (!seatPickOn()) $a('seat-rounds').value = p.rounds || 1;
    if ($a('seat-paid')) $a('seat-paid').value = p.paid || 'paid';
    if ($a('seat-mode')) $a('seat-mode').value = p.mode || 'auto';
    seatManualPaint();
    if ((p.mode === 'manual') && p.sizes && p.sizes.length) {
      var ins = $a('seat-manual-rows').querySelectorAll('input');
      p.sizes.forEach(function(v, i){ if (ins[i]) ins[i].value = v; });
      seatManualSum();
    }
    SEAT.result = null; seatPaint();
    if (st) { st.classList.remove('err');
      st.textContent = (scope === 'after' ? '2차' : '본 모임') + ' 설정을 불러왔습니다' + (from ? ' (' + from + ')' : '') + '.'; }
  }

  /* ── 2차 참가자 고르기 ────────────────────────────────────
     그날 참가자 전원을 이름 칩으로 깔아 두고, 한 번 탭으로 켜고 끕니다.
     신청 내역을 스크롤하며 찾지 않아도 되도록 현장용으로 따로 둡니다. */
  function seatScope(){ return 'main'; }
  /* 2차는 시작 시각을 직접 넣습니다. 길이는 넉넉히 3시간으로 잡습니다. */
  function seatIntervalMin(){ return 50; }

  function seatPickOn(){
    return false;
  }
  /* 2차는 자리를 한 번만 정하므로 회차 입력을 감추고 1로 고정합니다. */
  function seatScopeSync(){
    var f = $a('seat-rounds') && $a('seat-rounds').closest('label');
    var after = seatPickOn();
    if (f) f.hidden = after;
    var sl = $a('seat-start-l'); if (sl) sl.hidden = !after;
    if (after && $a('seat-rounds')) $a('seat-rounds').value = 1;
  }
  function seatPickPaint(){
    var box = $a('seat-pick'), list = $a('seat-pick-list');
    if (!box || !list) return;
    if (!seatPickOn()) { box.hidden = true; return; }
    box.hidden = false;

    var d = $a('seat-date') && $a('seat-date').value;
    /* 2차 후보는 그날 온 사람 전체입니다 — 입금 여부와 무관하게 보여줍니다 */
    var day = (SG.rows || []).filter(function(r){ return r.date === d; });
    /* 일본인 오십음순 → 한국인 가나다순 → 스탭 순으로 세웁니다.
       현장에서 이름을 눈으로 찾기 쉬워집니다. */
    var all = nameSort(day.filter(function(r){ return +r.staff !== 1 &&  seatIsJa(r); }), true)
      .concat(nameSort(day.filter(function(r){ return +r.staff !== 1 && !seatIsJa(r); }), false))
      .concat(nameSort(day.filter(function(r){ return +r.staff === 1; }), false));

    list.innerHTML = '';
    if (!all.length) {
      list.innerHTML = '<p class="seat-empty">이 날짜에 참가자가 없습니다.</p>';
      seatPickCount(); return;
    }

    all.forEach(function(r){
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'seat-chip' + (afterHas(r) ? ' on' : '') + (+r.staff === 1 ? ' staff' : '');
      b.textContent = (r.name || '이름 없음') + (+r.staff === 1 ? ' ·스탭' : '');
      b.addEventListener('click', function(){
        /* 화면을 먼저 바꾸고, 저장은 뒤따라 보냅니다.
           저장이 늦거나 실패해도 현장에서 고른 상태는 그대로 남습니다. */
        var on = !afterHas(r);
        afterSet(r, on);
        b.classList.toggle('on', on);
        seatPickCount();
        try { seatManualSum(); } catch (e) {}

        var cur = String(r.memo || '');
        var next = on
          ? (AFTER_RE.test(cur) ? cur : (cur ? cur + ' ' + AFTER_TAG : AFTER_TAG))
          : cur.replace(AFTER_RE, '').replace(/\s{2,}/g, ' ').trim();
        r.memo = next;
        apiPost({ action:'signup_save', token: ADMIN.token, id: r.id, memo: next })
          .catch(function(){ /* 저장만 실패 — 화면 선택은 유지합니다 */ });
      });
      list.appendChild(b);
    });
    seatPickCount();
  }
  function seatPickCount(){
    var el = $a('seat-pick-n');
    if (!el) return;
    var d = $a('seat-date') && $a('seat-date').value;
    var n = (SG.rows || []).filter(function(r){
      return r.date === d && afterHas(r);
    }).length;
    el.textContent = n + '명 선택';
  }

  /* ── 테이블별 인원 직접 지정 ──────────────────────────────
     현장 테이블 크기가 제각각일 때 그대로 맞춰 넣습니다.
     합계가 실제 인원과 맞아야 배정이 돌아갑니다. */
  function seatManualOn(){
    return $a('seat-mode') && $a('seat-mode').value === 'manual';
  }
  function seatManualPaint(){
    var box=$a('seat-manual'), rowsBox=$a('seat-manual-rows');
    if(!box||!rowsBox) return;
    if(!seatManualOn()){ box.hidden=true; return; }
    box.hidden=false;

    var n=Math.max(1,Math.min(50,+$a('seat-max').value||1));
    var cap=Math.max(2,+$a('seat-size').value||6);
    var prev=[];
    rowsBox.querySelectorAll('input').forEach(function(x){ prev.push(+x.value||0); });

    rowsBox.innerHTML='';
    for(var i=0;i<n;i++){
      var lab=document.createElement('label');
      var t=document.createElement('span'); t.textContent='TABLE '+(i+1);
      var inp=document.createElement('input');
      inp.type='number'; inp.min='0'; inp.max='20';
      inp.value=String(prev[i]!==undefined?prev[i]:cap);
      inp.addEventListener('input', seatManualSum);
      lab.appendChild(t); lab.appendChild(inp); rowsBox.appendChild(lab);
    }
    seatManualSum();
  }
  function seatManualSizesRaw(){
    var out=[];
    var b=$a('seat-manual-rows');
    if(b) b.querySelectorAll('input').forEach(function(x){ out.push(Math.max(0,+x.value||0)); });
    return out;
  }
  function seatManualSizes(){
    var out=[];
    var b=$a('seat-manual-rows');
    if(b) b.querySelectorAll('input').forEach(function(x){ out.push(Math.max(0,+x.value||0)); });
    return out.filter(function(v){ return v>0; });
  }
  function seatManualSum(){
    var el=$a('seat-manual-sum'); if(!el) return;
    var sizes=seatManualSizes();
    var sum=sizes.reduce(function(a,b){return a+b;},0);
    var need=seatRows().length;
    el.textContent='합계 '+sum+'석 · 배정 대상 '+need+'명';
    el.className = sum===need ? 'ok' : 'bad';
  }

  function seatTableSizes(total, cap, tables, fixed){
    /* 직접 지정한 값이 있으면 섞지 않고 TABLE 번호 순서 그대로 씁니다.
       현장 테이블 크기에 맞춰 넣은 숫자이므로 순서가 바뀌면 안 됩니다. */
    if (fixed && fixed.length) return fixed.slice();
    var base=Math.floor(total/tables), more=total%tables, a=[];
    for (var i=0;i<tables;i++) a.push(base+(i<more?1:0));
    return seatShuffle(a);
  }

  /* 정해진 테이블 크기와 이미 들어간 스탭을 고려해 일본인 정원을 정수로 배분합니다. */
  function seatJaQuota(sizes, tables, totalJa){
    var total=sizes.reduce(function(a,b){return a+b;},0), ratio=total ? totalJa/total : 0;
    var q=[], ideal=[], lo=[], hi=[];
    for (var i=0;i<sizes.length;i++){
      var sj=tables[i].filter(seatIsJa).length;
      var sk=tables[i].length-sj;
      ideal[i]=sizes[i]*ratio;
      lo[i]=sj;
      hi[i]=sizes[i]-sk;
      q[i]=Math.max(lo[i],Math.min(hi[i],Math.floor(ideal[i])));
    }
    function sum(){ return q.reduce(function(a,b){return a+b;},0); }
    while(sum()<totalJa){
      var best=-1, bd=Infinity;
      for(var j=0;j<q.length;j++) if(q[j]<hi[j]){
        var d=Math.pow(q[j]+1-ideal[j],2)-Math.pow(q[j]-ideal[j],2)+Math.random()*1e-6;
        if(d<bd){bd=d;best=j;}
      }
      if(best<0) break; q[best]++;
    }
    while(sum()>totalJa){
      var best2=-1, bd2=Infinity;
      for(var k=0;k<q.length;k++) if(q[k]>lo[k]){
        var d2=Math.pow(q[k]-1-ideal[k],2)-Math.pow(q[k]-ideal[k],2)+Math.random()*1e-6;
        if(d2<bd2){bd2=d2;best2=k;}
      }
      if(best2<0) break; q[best2]--;
    }
    return q;
  }

  function seatRepeatPenalty(person, members, pairs){
    var p=0;
    members.forEach(function(m){ p += pairs[seatPairKey(person,m)] || 0; });
    return p;
  }

  function seatChooseTable(person, candidates, tables, pairs){
    var best=[], score=Infinity;
    candidates.forEach(function(i){
      var s=seatRepeatPenalty(person,tables[i],pairs)*1000 + tables[i].length*0.01 + Math.random()*0.005;
      if(s<score-1e-9){score=s;best=[i];}
      else if(Math.abs(s-score)<1e-9) best.push(i);
    });
    return best.length ? best[Math.floor(Math.random()*best.length)] : -1;
  }

  function seatOneRound(rows, cap, maxTables, pairs, fixed){
    var n=rows.length;
    /* 테이블별 인원을 직접 넣었으면 그 개수가 곧 테이블 수입니다 */
    var tableCount=(fixed && fixed.length) ? fixed.length : Math.ceil(n/cap);
    if(tableCount>maxTables) return {error:'capacity', need:tableCount};
    if(!n) return {error:'empty'};
    var sizes=seatTableSizes(n,cap,tableCount,fixed);
    var tables=[]; for(var i=0;i<tableCount;i++) tables.push([]);

    var staff=seatShuffle(rows.filter(function(r){return +r.staff===1;}));
    var guests=rows.filter(function(r){return +r.staff!==1;});

    /* 스탭은 모든 테이블에 1명씩 들어가기 전에는 같은 테이블에 두지 않습니다. */
    var tableOrder=seatShuffle(Array.from({length:tableCount},function(_,x){return x;}));
    staff.forEach(function(st,idx){
      var candidates=[];
      var minStaff=Infinity;
      for(var t=0;t<tableCount;t++){
        if(tables[t].length>=sizes[t]) continue;
        var sc=tables[t].filter(function(x){return +x.staff===1;}).length;
        if(sc<minStaff){minStaff=sc;candidates=[t];}
        else if(sc===minStaff)candidates.push(t);
      }
      /* 첫 바퀴는 랜덤한 서로 다른 테이블을 우선 */
      if(idx<tableCount){
        var pref=tableOrder[idx];
        if(candidates.indexOf(pref)>=0) candidates=[pref];
      }
      var ti=seatChooseTable(st,candidates,tables,pairs);
      if(ti>=0) tables[ti].push(st);
    });

    var totalJa=rows.filter(seatIsJa).length;
    var quota=seatJaQuota(sizes,tables,totalJa);
    var ja=seatShuffle(guests.filter(seatIsJa));
    var ko=seatShuffle(guests.filter(function(r){return !seatIsJa(r);}));

    function fill(pool,isJaPool){
      pool.forEach(function(p){
        var cand=[];
        for(var t=0;t<tableCount;t++){
          if(tables[t].length>=sizes[t]) continue;
          var curJa=tables[t].filter(seatIsJa).length;
          if(isJaPool ? curJa<quota[t] : (tables[t].length-curJa)<(sizes[t]-quota[t])) cand.push(t);
        }
        /* 수치상 슬롯이 어긋난 예외에는 빈 자리 어디든 사용 */
        if(!cand.length) for(var x=0;x<tableCount;x++) if(tables[x].length<sizes[x]) cand.push(x);
        var ti=seatChooseTable(p,cand,tables,pairs);
        if(ti>=0) tables[ti].push(p);
      });
    }
    /* 더 적은 국적부터 넣으면 비율 슬롯이 안정적으로 맞습니다 */
    if(ja.length<=ko.length){fill(ja,true);fill(ko,false);} else {fill(ko,false);fill(ja,true);}

    /* 테이블 안 표시 순서도 매번 랜덤 */
    tables=tables.map(seatShuffle);
    return {tables:tables,sizes:sizes};
  }

  function seatGenerate(){
    var rows=seatRows(), cap=+$a('seat-size').value||0, maxT=+$a('seat-max').value||0,
        rounds=Math.max(1,Math.min(6,+$a('seat-rounds').value||1));
    var st=$a('seat-state'); if(st){st.textContent='';st.classList.remove('err');}
    if(cap<2 || maxT<1){ if(st){st.textContent='테이블 인원과 최대 테이블 수를 확인해 주세요.';st.classList.add('err');} return; }
    if(!rows.length){ if(st){st.textContent='이 날짜에 배정할 사람이 없습니다.';st.classList.add('err');} return; }
    /* 테이블별로 직접 넣은 인원이 있으면 그대로 씁니다 */
    var manual=null;
    if(seatManualOn()){
      manual=seatManualSizes();
      var msum=manual.reduce(function(a,b){return a+b;},0);
      if(!manual.length){ if(st){st.textContent='테이블별 인원을 넣어 주세요.';st.classList.add('err');} return; }
      if(msum!==rows.length){
        if(st){st.textContent='테이블별 인원 합계가 '+msum+'석인데 배정 대상은 '+rows.length+'명입니다. 숫자를 맞춰 주세요.';st.classList.add('err');}
        return;
      }
    }

    var need=Math.ceil(rows.length/cap);
    if(!manual && need>maxT){
      if(st){st.textContent='현재 '+rows.length+'명 / 테이블당 '+cap+'명 기준으로 최소 '+need+'테이블이 필요합니다. 최대 테이블 수를 늘려 주세요.';st.classList.add('err');}
      $a('seat-body').innerHTML='<p class="seat-empty">정원이 부족해 배정하지 않았습니다.</p>';
      return;
    }

    var pairs={}, out=[];
    for(var r=0;r<rounds;r++){
      /* 여러 후보를 만들어 반복 조합이 가장 적은 것을 고릅니다. */
      var best=null,bestScore=Infinity;
      for(var trial=0;trial<60;trial++){
        var one=seatOneRound(rows,cap,maxT,pairs,manual); if(one.error){best=one;break;}
        var sc=0;
        one.tables.forEach(function(tb){
          for(var i=0;i<tb.length;i++) for(var j=i+1;j<tb.length;j++) sc += pairs[seatPairKey(tb[i],tb[j])]||0;
        });
        sc += Math.random()*0.01;
        if(sc<bestScore){bestScore=sc;best=one;}
      }
      if(!best || best.error){ if(st){st.textContent='배정 중 오류가 생겼습니다.';st.classList.add('err');} return; }
      out.push(best.tables);
      best.tables.forEach(function(tb){
        for(var i=0;i<tb.length;i++) for(var j=i+1;j<tb.length;j++){
          var k=seatPairKey(tb[i],tb[j]); pairs[k]=(pairs[k]||0)+1;
        }
      });
    }
    SEAT.result={date:$a('seat-date').value, rows:rows, rounds:out, cap:cap, maxTables:maxT, serial:++SEAT.serial};
    seatPaint();
    if(st) st.textContent='배정했습니다. 「다시 섞기」를 누르면 같은 조건으로 새로 뽑습니다.';
  }

  function seatPaint(){
    var box=$a('seat-body'), sm=$a('seat-summary'), res=SEAT.result;
    if(!box || !sm) return;
    if(!res){ box.innerHTML='<p class="seat-empty">날짜와 설정을 고른 뒤 「랜덤 배정」을 눌러 주세요.</p>'; sm.innerHTML=''; return; }
    var rows=res.rows, ja=rows.filter(seatIsJa).length, staff=rows.filter(function(r){return +r.staff===1;}).length;
    sm.innerHTML='<span>총 '+rows.length+'명</span><span>일본 '+ja+'명</span><span>한국 '+(rows.length-ja)+'명</span>'+
      '<span>스탭 '+staff+'명</span>'+
      '<span>신규 '+rows.filter(function(r){return +r.staff!==1 && +r.prior_visit_count===0;}).length+'명</span>'+
      '<span>'+res.rounds[0].length+'테이블</span><span>'+res.rounds.length+'회차</span>'+
      ((function(){ var n=(SG.rows||[]).filter(function(r){ return r.date===res.date && r.absence; }).length; return n ? '<span>불참 표시 '+n+'명 제외</span>' : ''; })());
    box.innerHTML='';
    res.rounds.forEach(function(tables,ri){
      var sec=document.createElement('section'); sec.className='seat-round';
      var h=document.createElement('div'); h.className='seat-round-h';
      h.innerHTML='<b>'+(ri+1)+'회차</b><span>같은 조합 반복을 줄여 랜덤 배정</span>'; sec.appendChild(h);
      var grid=document.createElement('div'); grid.className='seat-grid';
      tables.forEach(function(tb,ti){
        var c=document.createElement('article'); c.className='seat-table';
        var jn=tb.filter(seatIsJa).length, sn=tb.filter(function(r){return +r.staff===1;}).length;
        var ch=document.createElement('div'); ch.className='seat-table-h';
        var nw=tb.filter(function(r){return +r.staff!==1 && +r.prior_visit_count===0;}).length;
        ch.innerHTML='<b>TABLE '+(ti+1)+'</b><span>'+tb.length+'명 · 日 '+jn+' / 韓 '+(tb.length-jn)
          +(sn?' · STAFF '+sn:'')+(nw?' · 新 '+nw:'')+'</span>'; c.appendChild(ch);
        var ul=document.createElement('ul'); ul.className='seat-members';
        /* 테이블 안에서도 일본인 → 한국인 순으로 세워 부르기 쉽게 합니다 */
        var ordered=nameSort(tb.filter(function(r){ return seatIsJa(r); }), true)
          .concat(nameSort(tb.filter(function(r){ return !seatIsJa(r); }), false));
        ordered.forEach(function(p){
          var li=document.createElement('li');
          var nm=document.createElement('span'); nm.className='nm'; nm.textContent=p.name||'이름 없음'; li.appendChild(nm);
          var nat=document.createElement('span'); nat.className='nat'; nat.textContent=seatNat(p); li.appendChild(nat);
          if(+p.staff===1){var b=document.createElement('span');b.className='staff';b.textContent='STAFF';li.appendChild(b);}
          var vt=seatVisitTag(p); if(vt) li.appendChild(vt);
          ul.appendChild(li);
        });
        c.appendChild(ul); grid.appendChild(c);
      });
      sec.appendChild(grid); box.appendChild(sec);
    });
  }

  /* ── 자리배정 XLSX : 외부 라이브러리 없이 직접 생성 ────────
     XLSX는 ZIP 안에 XML 파일들이 들어 있는 구조입니다.
     여기서는 필요한 최소 XLSX 구조를 브라우저에서 직접 만들어
     CDN/SheetJS 로딩 없이 바로 다운로드합니다. */

  function seatOrderedTable(tb){
    return nameSort(tb.filter(function(r){return seatIsJa(r);}),true)
      .concat(nameSort(tb.filter(function(r){return !seatIsJa(r);}),false));
  }

  function seatXmlEsc(v){
    return String(v == null ? '' : v)
      .replace(/&/g,'&amp;')
      .replace(/</g,'&lt;')
      .replace(/>/g,'&gt;')
      .replace(/"/g,'&quot;')
      .replace(/'/g,'&apos;');
  }

  function seatColName(n){
    var s='';
    while(n>0){ n--; s=String.fromCharCode(65+(n%26))+s; n=Math.floor(n/26); }
    return s;
  }

  function seatInlineCell(ref, value, style){
    return '<c r="'+ref+'" s="'+(style||0)+'" t="inlineStr"><is><t xml:space="preserve">'
      +seatXmlEsc(value)+'</t></is></c>';
  }

  function seatNumberCell(ref, value, style){
    return '<c r="'+ref+'" s="'+(style||0)+'"><v>'+Number(value||0)+'</v></c>';
  }

  function seatRoundSheetXml(tables, roundNo, date){
    var rows=[];
    var merges=['A1:C1'];
    var r=1;

    rows.push(
      '<row r="1" ht="25" customHeight="1">'
      +seatInlineCell('A1',date+' · '+roundNo+'회차 자리배정',1)
      +'</row>'
    );

    r=2;
    rows.push(
      '<row r="2" ht="20" customHeight="1">'
      +seatInlineCell('A2','테이블',2)
      +seatInlineCell('B2','No.',2)
      +seatInlineCell('C2','이름',2)
      +'</row>'
    );

    r=3;
    tables.forEach(function(tb,ti){
      var ordered=seatOrderedTable(tb);
      if(!ordered.length) return;

      var startRow=r;
      ordered.forEach(function(p,pi){
        var cells='';
        if(pi===0) cells+=seatInlineCell('A'+r,'테이블 '+(ti+1),3);
        cells+=seatNumberCell('B'+r,pi+1,4);
        cells+=seatInlineCell('C'+r,p.name||'이름 없음',5);
        rows.push('<row r="'+r+'" ht="22" customHeight="1">'+cells+'</row>');
        r++;
      });

      if(ordered.length>1){
        merges.push('A'+startRow+':A'+(r-1));
      }
    });

    var mergeXml='<mergeCells count="'+merges.length+'">'
      +merges.map(function(m){return '<mergeCell ref="'+m+'"/>';}).join('')
      +'</mergeCells>';

    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
      +'<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
      +'<sheetViews><sheetView workbookViewId="0"/></sheetViews>'
      +'<sheetFormatPr defaultRowHeight="15"/>'
      +'<cols>'
      +'<col min="1" max="1" width="14" customWidth="1"/>'
      +'<col min="2" max="2" width="7" customWidth="1"/>'
      +'<col min="3" max="3" width="22" customWidth="1"/>'
      +'</cols>'
      +'<sheetData>'+rows.join('')+'</sheetData>'
      +mergeXml
      +'<pageMargins left="0.4" right="0.4" top="0.5" bottom="0.5" header="0.2" footer="0.2"/>'
      +'</worksheet>';
  }

  function seatStylesXml(){
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
      +'<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
      +'<fonts count="3">'
      +'<font><sz val="11"/><name val="Arial"/></font>'
      +'<font><b/><sz val="14"/><color rgb="FF172033"/><name val="Arial"/></font>'
      +'<font><b/><sz val="11"/><color rgb="FF172033"/><name val="Arial"/></font>'
      +'</fonts>'
      +'<fills count="5">'
      +'<fill><patternFill patternType="none"/></fill>'
      +'<fill><patternFill patternType="gray125"/></fill>'
      +'<fill><patternFill patternType="solid"><fgColor rgb="FFF6F1E6"/><bgColor indexed="64"/></patternFill></fill>'
      +'<fill><patternFill patternType="solid"><fgColor rgb="FFF7F8FA"/><bgColor indexed="64"/></patternFill></fill>'
      +'<fill><patternFill patternType="solid"><fgColor rgb="FFFFF9ED"/><bgColor indexed="64"/></patternFill></fill>'
      +'</fills>'
      +'<borders count="2">'
      +'<border><left/><right/><top/><bottom/><diagonal/></border>'
      +'<border>'
      +'<left style="thin"><color rgb="FFB8BDC7"/></left>'
      +'<right style="thin"><color rgb="FFB8BDC7"/></right>'
      +'<top style="thin"><color rgb="FFB8BDC7"/></top>'
      +'<bottom style="thin"><color rgb="FFB8BDC7"/></bottom>'
      +'<diagonal/>'
      +'</border>'
      +'</borders>'
      +'<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>'
      +'<cellXfs count="6">'
      +'<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>'
      +'<xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyAlignment="1"><alignment horizontal="left" vertical="center"/></xf>'
      +'<xf numFmtId="0" fontId="2" fillId="3" borderId="1" xfId="0" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>'
      +'<xf numFmtId="0" fontId="2" fillId="4" borderId="1" xfId="0" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>'
      +'<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>'
      +'<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyAlignment="1"><alignment horizontal="left" vertical="center"/></xf>'
      +'</cellXfs>'
      +'<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>'
      +'</styleSheet>';
  }

  function seatWorkbookXml(roundCount){
    var sheets=[];
    for(var i=1;i<=roundCount;i++){
      sheets.push('<sheet name="'+i+'회차" sheetId="'+i+'" r:id="rId'+i+'"/>');
    }
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
      +'<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" '
      +'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">'
      +'<bookViews><workbookView/></bookViews>'
      +'<sheets>'+sheets.join('')+'</sheets>'
      +'</workbook>';
  }

  function seatWorkbookRelsXml(roundCount){
    var rels=[];
    for(var i=1;i<=roundCount;i++){
      rels.push(
        '<Relationship Id="rId'+i+'" '
        +'Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" '
        +'Target="worksheets/sheet'+i+'.xml"/>'
      );
    }
    rels.push(
      '<Relationship Id="rId'+(roundCount+1)+'" '
      +'Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" '
      +'Target="styles.xml"/>'
    );
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
      +'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
      +rels.join('')
      +'</Relationships>';
  }

  function seatContentTypesXml(roundCount){
    var sheets='';
    for(var i=1;i<=roundCount;i++){
      sheets+='<Override PartName="/xl/worksheets/sheet'+i+'.xml" '
        +'ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>';
    }
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
      +'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
      +'<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
      +'<Default Extension="xml" ContentType="application/xml"/>'
      +'<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'
      +'<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>'
      +sheets
      +'</Types>';
  }

  function seatRootRelsXml(){
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
      +'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
      +'<Relationship Id="rId1" '
      +'Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" '
      +'Target="xl/workbook.xml"/>'
      +'</Relationships>';
  }

  var SEAT_CRC_TABLE=null;
  function seatCrc32(bytes){
    if(!SEAT_CRC_TABLE){
      SEAT_CRC_TABLE=[];
      for(var n=0;n<256;n++){
        var c=n;
        for(var k=0;k<8;k++) c=(c&1)?(0xEDB88320^(c>>>1)):(c>>>1);
        SEAT_CRC_TABLE[n]=c>>>0;
      }
    }
    var crc=0xFFFFFFFF;
    for(var i=0;i<bytes.length;i++){
      crc=SEAT_CRC_TABLE[(crc^bytes[i])&255]^(crc>>>8);
    }
    return (crc^0xFFFFFFFF)>>>0;
  }

  function seatWriteU16(view,off,v){ view.setUint16(off,v,true); }
  function seatWriteU32(view,off,v){ view.setUint32(off,v>>>0,true); }

  function seatZipBlob(files){
    var enc=new TextEncoder();
    var localParts=[];
    var centralParts=[];
    var offset=0;
    var centralSize=0;

    files.forEach(function(file){
      var nameBytes=enc.encode(file.name);
      var dataBytes=typeof file.data==='string' ? enc.encode(file.data) : file.data;
      var crc=seatCrc32(dataBytes);

      var local=new Uint8Array(30+nameBytes.length);
      var lv=new DataView(local.buffer);
      seatWriteU32(lv,0,0x04034b50);
      seatWriteU16(lv,4,20);
      seatWriteU16(lv,6,0x0800); /* UTF-8 */
      seatWriteU16(lv,8,0);      /* STORE */
      seatWriteU16(lv,10,0);
      seatWriteU16(lv,12,0);
      seatWriteU32(lv,14,crc);
      seatWriteU32(lv,18,dataBytes.length);
      seatWriteU32(lv,22,dataBytes.length);
      seatWriteU16(lv,26,nameBytes.length);
      seatWriteU16(lv,28,0);
      local.set(nameBytes,30);

      var central=new Uint8Array(46+nameBytes.length);
      var cv=new DataView(central.buffer);
      seatWriteU32(cv,0,0x02014b50);
      seatWriteU16(cv,4,20);
      seatWriteU16(cv,6,20);
      seatWriteU16(cv,8,0x0800);
      seatWriteU16(cv,10,0);
      seatWriteU16(cv,12,0);
      seatWriteU16(cv,14,0);
      seatWriteU32(cv,16,crc);
      seatWriteU32(cv,20,dataBytes.length);
      seatWriteU32(cv,24,dataBytes.length);
      seatWriteU16(cv,28,nameBytes.length);
      seatWriteU16(cv,30,0);
      seatWriteU16(cv,32,0);
      seatWriteU16(cv,34,0);
      seatWriteU16(cv,36,0);
      seatWriteU32(cv,38,0);
      seatWriteU32(cv,42,offset);
      central.set(nameBytes,46);

      localParts.push(local,dataBytes);
      centralParts.push(central);
      offset += local.length + dataBytes.length;
      centralSize += central.length;
    });

    var end=new Uint8Array(22);
    var ev=new DataView(end.buffer);
    seatWriteU32(ev,0,0x06054b50);
    seatWriteU16(ev,4,0);
    seatWriteU16(ev,6,0);
    seatWriteU16(ev,8,files.length);
    seatWriteU16(ev,10,files.length);
    seatWriteU32(ev,12,centralSize);
    seatWriteU32(ev,16,offset);
    seatWriteU16(ev,20,0);

    return new Blob(
      localParts.concat(centralParts).concat([end]),
      {type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}
    );
  }

  function seatBuildXlsxBlob(res){
    var files=[
      {name:'[Content_Types].xml',data:seatContentTypesXml(res.rounds.length)},
      {name:'_rels/.rels',data:seatRootRelsXml()},
      {name:'xl/workbook.xml',data:seatWorkbookXml(res.rounds.length)},
      {name:'xl/_rels/workbook.xml.rels',data:seatWorkbookRelsXml(res.rounds.length)},
      {name:'xl/styles.xml',data:seatStylesXml()}
    ];

    res.rounds.forEach(function(tables,ri){
      files.push({
        name:'xl/worksheets/sheet'+(ri+1)+'.xml',
        data:seatRoundSheetXml(tables,ri+1,res.date)
      });
    });

    return seatZipBlob(files);
  }

  function seatOfferDownload(blob,filename){
    /* 아이폰·아이패드는 공유 시트(파일 앱에 저장·카톡 전송)로, 공유를 못 열면 아래 링크 방식으로 (2026-10-02) */
    var shared=iroShareFile(blob,filename);
    if(shared){ shared.catch(function(err){ if(!err || err.name!=='AbortError') seatOfferLink(blob,filename); }); return; }
    seatOfferLink(blob,filename);
  }
  function seatOfferLink(blob,filename){
    /* «다운로드 다시 클릭» 링크는 지금 보고 있는 탭(신청 내역/자리 배정)에 띄웁니다 */
    var listPane=$a('sg-body') && $a('sg-body').closest('.sg-pane');
    var link=$a(listPane && !listPane.hidden ? 'sg-download-link' : 'seat-download-link');
    var url=URL.createObjectURL(blob);

    if(link){
      var old=link.dataset.url;
      if(old){ try{URL.revokeObjectURL(old);}catch(e){} }
      link.href=url;
      link.download=filename;
      link.dataset.url=url;
      link.hidden=false;
      link.style.display='inline-flex';
      link.textContent='다운로드 다시 클릭';
    }

    var a=document.createElement('a');
    a.href=url;
    a.download=filename;
    a.rel='noopener';
    a.style.display='none';
    /* 편집 모드의 «링크 막기»에 걸리지 않도록 열려 있는 관리자 창 안에서 누릅니다 */
    (document.querySelector('.adm-dim.on') || document.body).appendChild(a);
    a.click();
    setTimeout(function(){try{a.remove();}catch(e){}},300);
  }

  function seatXlsx(){
    var res=SEAT.result;
    if(!res) return alert('먼저 자리 배정을 해 주세요.');

    var btn=$a('seat-xlsx');
    var oldText=btn?btn.textContent:'';
    try{
      if(btn){btn.disabled=true;btn.textContent='XLSX 만드는 중…';}
      var blob=seatBuildXlsxBlob(res);
      seatOfferDownload(blob,'irotomo-자리배정-'+res.date+'.xlsx');
    }catch(err){
      console.error('native xlsx export failed',err);
      alert('XLSX 파일을 만들지 못했습니다.\n\n'+(err&&err.message?err.message:String(err)));
    }finally{
      if(btn){btn.disabled=false;btn.textContent=oldText||'테이블표 XLSX';}
    }
  }

  /* ── 운영용 테이블표 CSV ─────────────────────────────────
     엑셀에서 바로 열었을 때 아래처럼 보이도록 만듭니다.

       1회차
       테이블 1 | 1 | 김개똥
                | 2 | 이아무개
                | 3 | 상구
       테이블 2 | 1 | ...

     CSV는 셀 병합 자체를 저장할 수 없으므로,
     테이블명은 각 테이블의 첫 번째 행에만 쓰고 아래 행은 비웁니다.
     회차는 실제 생성된 회차 수만큼(1~6회) 자동 출력됩니다. */
  function seatTableCsv(){
    var res=SEAT.result;
    if(!res) return alert('먼저 자리 배정을 해 주세요.');

    var lines=[];
    lines.push([res.date+' 자리배정','',''].map(csvQuote).join(','));
    lines.push('');

    res.rounds.forEach(function(tables,ri){
      lines.push([String(ri+1)+'회차','',''].map(csvQuote).join(','));

      tables.forEach(function(tb,ti){
        /* 관리자 화면과 동일하게 일본 → 한국 순, 각 그룹 안 이름순 */
        var ordered=seatOrderedTable(tb);

        ordered.forEach(function(p,pi){
          lines.push([
            pi===0 ? ('테이블 '+(ti+1)) : '',
            pi+1,
            p.name || '이름 없음'
          ].map(csvQuote).join(','));
        });
      });

      /* 회차 사이 한 줄 비우기 */
      if(ri < res.rounds.length-1) lines.push('');
    });

    triggerCsvDownload(
      'irotomo-테이블표-'+res.date+'.csv',
      lines.join('\r\n')
    );
  }

  function seatCsv(){
    var res=SEAT.result; if(!res) return alert('먼저 자리 배정을 해 주세요.');
    var lines=[['날짜','회차','테이블','구분','이름','국적'].map(csvQuote).join(',')];
    res.rounds.forEach(function(tables,ri){
      tables.forEach(function(tb,ti){
        tb.forEach(function(p){
          lines.push([res.date,ri+1,ti+1,(+p.staff===1?'스탭':'참가자'),p.name||'',seatNat(p)].map(csvQuote).join(','));
        });
      });
    });
    triggerCsvDownload(
      'irotomo-자리배정-'+res.date+'.csv',
      lines.join('\r\n')
    );
  }

  function seatStartMin(){
    if (seatPickOn()) {
      var v = ($a('seat-start') && $a('seat-start').value) || '18:00';
      var a = v.split(':');
      return Math.max(0, Math.min(1439, (+a[0] || 18) * 60 + (+a[1] || 0)));
    }
    var m=/(\d{1,2})\s*:\s*(\d{2})/.exec(String((window.SCHED && SCHED.time) || '15:00'));
    return m ? (+m[1]*60 + +m[2]) : 900;
  }

  function seatLoadStatus(){
    var d=$a('seat-date') && $a('seat-date').value, box=$a('seat-public-state');
    if(!d || !box || !ADMIN.token) return;
    box.className='off'; box.textContent='저장된 자리배정을 불러오는 중…';
    apiPost({action:'seat_status',token:ADMIN.token,date:d,scope:seatScope()}).then(function(x){
      if(!x || !x.ok) throw new Error((x&&x.error)||'fail');
      var st=x.setting, saved=x.assignment_rows||[];

      /* 날짜별 자리배정 조건도 같이 복원합니다. */
      if(st){
        if($a('seat-size')) $a('seat-size').value=+st.table_size||6;
        if($a('seat-max')) $a('seat-max').value=+st.max_tables||12;
        if($a('seat-rounds')) $a('seat-rounds').value=+st.rounds||3;
        if($a('seat-paid')) $a('seat-paid').value=(+st.paid_only===0?'all':'paid');
      }

      if(st && +st.published===1){
        box.className='on';
        box.textContent='현재 참가자에게 공개 중 · 저장된 배정 '+(x.assignments||0)+'건 · '+(+st.rounds||1)+'회차'+(+st.has_pass===1?' · 비밀번호 설정됨':'');
      }else if(st){
        box.className='off';
        box.textContent='현재 비공개 · 저장된 배정 '+(x.assignments||0)+'건'+(+st.has_pass===1?' · 비밀번호 설정됨':'');
      }else{
        box.className='off'; box.textContent='아직 저장된 자리배정이 없습니다.';
      }

      /* 저장된 TABLE 화면을 날짜별로 그대로 복원합니다. */
      if(st && saved.length){
        var roundsN=Math.max(1,+st.rounds||1), rounds=[];
        var people={}, maxTable=0;
        saved.forEach(function(a){
          var t=Math.max(1,+a.table_no||1);
          if(t>maxTable) maxTable=t;
          /* 서버의 seat_status 는 신규/재참가 이력을 돌려주지 않습니다.
             화면에 이미 있는 신청자 목록(SG.rows)에서 같은 사람을 찾아
             prior_visit_count 를 채웁니다. 못 찾으면 뱃지를 숨깁니다. */
          var src=(SG.rows||[]).find(function(x){ return String(x.id)===String(a.signup_id); });
          people[String(a.signup_id)]={
            id:String(a.signup_id), name:a.name || '(삭제된 신청자)', nat:a.nat || '',
            staff:+a.staff||0, paid:+a.paid||0, attended:+a.attended||0, createdAt:+a.createdAt||0,
            prior_visit_count: src ? (+src.prior_visit_count||0) : -1
          };
        });
        for(var ri=0;ri<roundsN;ri++){
          rounds[ri]=Array.from({length:maxTable},function(){return [];});
        }
        saved.forEach(function(a){
          var ri=(+a.round||1)-1, ti=(+a.table_no||1)-1;
          if(rounds[ri] && rounds[ri][ti]) rounds[ri][ti].push(people[String(a.signup_id)]);
        });
        var uniq=Object.keys(people).map(function(k){return people[k];});
        SEAT.result={
          date:d, rows:uniq, rounds:rounds,
          cap:+st.table_size||6, maxTables:+st.max_tables||maxTable,
          serial:++SEAT.serial, saved:true
        };
        seatPaint();
        var msg=$a('seat-state');
        if(msg){
          msg.classList.remove('err');
          msg.textContent='저장된 자리배정을 불러왔습니다. 날짜를 바꿨다가 돌아와도 이 배정이 그대로 표시됩니다.';
        }
      }else{
        SEAT.result=null; seatPaint();
      }
    }).catch(function(){
      box.className='off'; box.textContent='저장된 자리배정을 불러오지 못했습니다.';
      SEAT.result=null; seatPaint();
    });
  }

  function seatAssignmentsPayload(res){
    var a=[];
    res.rounds.forEach(function(tables,ri){
      tables.forEach(function(tb,ti){
        tb.forEach(function(p){ if(p && p.id) a.push({signup_id:String(p.id),round:ri+1,table_no:ti+1}); });
      });
    });
    return a;
  }

  function seatPublish(){
    var res=SEAT.result, st=$a('seat-state'), pass=($a('seat-pass').value||'').trim();
    /* cf-67: 참가자 비밀번호는 참가 날짜(월일 4자리, 예 1012)로 고정합니다. 서버도 날짜를 그대로 받아 줍니다. */
    if(!pass && res && res.date){ pass=res.date.slice(5).replace('-',''); $a('seat-pass').value=pass; }
    if(!res){ alert('먼저 자리 배정을 해 주세요.'); return; }
    if(res.date!==$a('seat-date').value){ alert('현재 선택한 날짜로 다시 자리 배정을 해 주세요.'); return; }
    if(pass.length<3){ $a('seat-pass').focus(); alert('참가자 조회 비밀번호를 3자 이상 입력해 주세요.'); return; }
    var assignments=seatAssignmentsPayload(res);
    if(!assignments.length){ alert('저장할 배정 결과가 없습니다.'); return; }
    if(!confirm(res.date+' 자리배정을 저장하고 참가자에게 공개할까요?\n\n조회 페이지: irotomo.com/seat.html')) return;
    st.classList.remove('err'); st.textContent='저장·공개 중…';
    apiPost({action:'seat_save',token:ADMIN.token,date:res.date,password:pass,scope:seatScope(),
      rounds:res.rounds.length,start_min:seatStartMin(),interval_min:seatIntervalMin(),
      table_size:+$a('seat-size').value||6,max_tables:+$a('seat-max').value||12,
      paid_only:($a('seat-paid').value==='paid'?1:0),assignments:assignments})
      .then(function(d){
        if(!d || !d.ok) throw new Error((d&&d.error)||'fail');
        st.textContent='저장하고 공개했습니다. 날짜별 TABLE 배정도 D1에 보관됩니다.';
        seatLoadStatus();
      }).catch(function(e){
        st.textContent='저장하지 못했습니다 ('+e.message+')'; st.classList.add('err');
      });
  }

  function seatHide(){
    var d=$a('seat-date').value, st=$a('seat-state');
    if(!d) return;
    if(!confirm(d+' 자리 조회를 참가자에게 비공개로 바꿀까요?')) return;
    st.classList.remove('err'); st.textContent='공개 중지 중…';
    apiPost({action:'seat_unpublish',token:ADMIN.token,date:d,scope:seatScope()}).then(function(x){
      if(!x || !x.ok) throw new Error((x&&x.error)||'fail');
      st.textContent='참가자 공개를 중지했습니다.'; seatLoadStatus();
    }).catch(function(e){ st.textContent='공개 중지에 실패했습니다 ('+e.message+')';st.classList.add('err'); });
  }

  on('seat-mode','change',function(){seatManualPaint();SEAT.result=null;seatPaint();});
  on('seat-max','input',function(){if(seatManualOn())seatManualPaint();});
  on('seat-size','input',function(){if(seatManualOn())seatManualPaint();});
  on('seat-save-set','click',seatPresetSave);
  on('seat-load-set','click',seatPresetLoad);
  on('seat-run','click',seatGenerate);
  on('seat-reroll','click',seatGenerate);
  on('seat-xlsx','click',seatXlsx);
  on('seat-table-csv','click',seatTableCsv);
  on('seat-csv','click',seatCsv);
  on('seat-publish','click',seatPublish);
  on('seat-hide','click',seatHide);
  on('seat-date','change',function(){
    setTimeout(function(){ seatManualSum(); },0);
    SEAT.result=null;
    var b=$a('seat-body'); if(b) b.innerHTML='<p class="seat-empty">저장된 자리배정을 불러오는 중…</p>';
    seatLoadStatus();
  });
  on('seat-paid','change',function(){SEAT.result=null;seatManualSum();seatPaint();});

  /* ── 명단표 CSV ───────────────────────────────────────────
     XLSX 방식은 제거하고, 사용자가 쓰던 명단표 형식으로 CSV를 생성합니다.
     일본인 참가자 → 합계 → 한국인 참가자 → 합계 → 스탭 → 합계
     마지막 열에는 출석 여부를 함께 넣습니다. */
  /* ── 이름 정렬 ────────────────────────────────────────────
     한국인은 가나다순, 일본인은 오십음순으로 세웁니다.

     일본어는 카타카나를 히라가나로 바꿔 통일한 뒤 비교합니다.
     한자 이름은 읽는 법을 알 수 없어 오십음순으로 세울 수 없으므로,
     가나로 시작하는 이름을 먼저 두고 한자 이름을 뒤에 붙입니다. */
  function nameKana(v){
    return String(v || '').replace(/[\u30a1-\u30f6]/g, function(c){
      return String.fromCharCode(c.charCodeAt(0) - 0x60);
    });
  }
  /* 첫 글자로 갈래를 나눕니다 — 0 가나 · 1 한글 · 2 한자(그 외) */
  function nameGroup(v){
    var c = String(v || '').trim().charAt(0);
    if (/[\u3041-\u3096\u30a1-\u30f6]/.test(c)) return 0;
    if (/[\uac00-\ud7a3]/.test(c)) return 1;
    return 2;
  }
  function nameSort(list, ja){
    return list.slice().sort(function(a, b){
      var x = String(a.name || ''), y = String(b.name || '');
      if (!ja) return x.localeCompare(y, 'ko');
      /* 일본인 명단은 «가나 → 한글 → 한자» 순으로 묶고 각 묶음 안에서 정렬합니다.
         한자는 읽는 법을 알 수 없어 오십음순으로 세울 수 없으므로 뒤에 둡니다. */
      var gx = nameGroup(x), gy = nameGroup(y);
      if (gx !== gy) return gx - gy;
      if (gx === 1) return x.localeCompare(y, 'ko');
      return nameKana(x).localeCompare(nameKana(y), 'ja');
    });
  }

  function csvQuote(v){
    var t = String(v == null ? '' : v);
    if (/^[=+\-@\t\r]/.test(t)) t = "'" + t;
    return /[",\n\r]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t;
  }

  function rosterCsvLines(rows){
    var HEAD = ['No.','구분','이름','국적','음료','결제상태','메모','출석'];
    var isJa = function(r){ return /日本|일본/.test(String(r.nat || '')); };
    /* 일본인은 오십음순, 한국인은 가나다순으로 세웁니다 */
    var blocks = [
      ['일본인참가자', nameSort(rows.filter(function(r){ return +r.staff !== 1 &&  isJa(r); }), true)],
      ['한국인참가자', nameSort(rows.filter(function(r){ return +r.staff !== 1 && !isJa(r); }), false)],
      ['스탭합계',     nameSort(rows.filter(function(r){ return +r.staff === 1; }), false)]
    ];

    var out = [];
    blocks.forEach(function(b){
      var label = b[0], list = b[1];
      if (!list.length) return;

      out.push(HEAD.map(csvQuote).join(','));

      list.forEach(function(r, idx){
        out.push([
          String(idx + 1),
          (+r.staff === 1 ? '스탭' : '참가자'),
          r.name || '',
          r.nat || '',
          SG_DRINK[r.drink] || '',
          friendState(r)||(+r.paid === 1 ? '입금' : (+r.onsite === 1 ? '현장지불' : '미입금')),
          r.memo || '',
          (+r.attended === 1 ? '✓' : (r.absence ? '불참' : ''))
        ].map(csvQuote).join(','));
      });

      /* 사용자가 쓰던 합계 행 형태를 유지 */
      out.push(['','','','',label,'합계',String(list.length),''].map(csvQuote).join(','));
    });

    return out;
  }

  /* 명단표는 브라우저의 실제 <a download> 링크로 내려받습니다.
     숨겨진 링크를 JS로 강제 클릭하지 않아 Edge/Chrome에서 더 안정적입니다. */
  function rosterCsvText(rows){
    return '\ufeff' + rosterCsvLines(rows).join('\r\n');
  }

  function rosterDataUrl(rows){
    return 'data:text/csv;charset=utf-8,' + encodeURIComponent(rosterCsvText(rows));
  }

  function prepareRosterLink(a, date, rows){
    var list = (rows || SG.rows || []).filter(function(r){
      return !date || r.date === date;
    });

    if (!list.length) {
      a.href = '#';
      a.removeAttribute('download');
      return false;
    }

    a.href = rosterDataUrl(list);
    a.download = 'irotomo-명단표-' + date + '.csv';
    return true;
  }

  on('sg-roster', 'click', function(e){
    var rows = sgVisible();
    if (!rows.length) {
      e.preventDefault();
      alert('내려받을 신청이 없습니다.');
      return;
    }

    var days = {};
    rows.forEach(function(r){ if (r.date) days[r.date] = 1; });
    var keys = Object.keys(days).sort();

    if (!keys.length) {
      e.preventDefault();
      alert('날짜가 지정된 신청자가 없습니다.');
      return;
    }

    /* 여러 날짜가 표시되어도 가장 가까운 앞으로의 모임을 선택합니다. */
    var today = new Date();
    var y = today.getFullYear();
    var m = String(today.getMonth()+1).padStart(2,'0');
    var d = String(today.getDate()).padStart(2,'0');
    var todayKey = y + '-' + m + '-' + d;

    var target = keys.find(function(k){ return k >= todayKey; }) || keys[keys.length - 1];

    /* 중요한 점: preventDefault 하지 않습니다.
       이 클릭 자체의 기본 동작으로 브라우저가 CSV를 내려받습니다. */
    prepareRosterLink(this, target, rows);
  });

  /* 원본 CSV는 기존 기능을 유지하되 공용 helper는 별도로 둡니다. */
  function triggerCsvDownload(filename, text){
    try {
      var blob = new Blob(['\ufeff', String(text || '')], {
        type:'text/csv;charset=utf-8'
      });
      seatOfferDownload(blob,filename);
      return true;
    } catch (e) {
      console.error('csv download failed', e);
      alert('파일을 만들지 못했습니다. 페이지를 새로고침한 뒤 다시 시도해 주세요.');
      return false;
    }
  }

  on('sg-csv', 'click', function(){
    var rows = sgVisible();
    var refunds=refundVisible();
    var opRecords=operatorCancelVisible();
    if (!rows.length&&!refunds.length&&!opRecords.length) return alert('내려받을 신청이 없습니다.');
    /* 미입금 취소 기록도 원본에는 남깁니다 — 화면에 보이는 날짜의 것만 (2026-11-15) */
    var csvDays = {}; rows.forEach(function(r){ csvDays[r.date || ''] = 1; });
    rows = rows.concat((SG.dropped || []).filter(function(r){ return csvDays[r.date || ''] === 1; }),refunds,opRecords);
    var head = ['날짜','구분','이름','국적','이메일','음료','입금','출석','불참','취소·불참 누적','미입금 취소 누적','블랙리스트','SNS','경로','메모','신청시각','운영진 취소 사유','운영진 취소시각','운영진 취소 환불 상태','운영진 환불 확인시각'];
    var q = function(v){ return '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"'; };
    var lines = [head.map(q).join(',')];
    rows.forEach(function(r){
      lines.push([r.date, (+r.staff === 1 ? '스탭' : '참가자'), r.name, r.nat, r.email,
        SG_DRINK[r.drink] || '', friendState(r)||(+r.paid === 1 ? '입금' : (+r.onsite === 1 ? '현장지불' : '미입금')),
        (+r.attended === 1 ? '출석' : '미출석'), (isOperatorCancel(r)?'운영진 취소':isRefund(r)?'환불 완료':(ABS_LABEL[r.absence] || '')), ((isUnp(r)||isRefund(r)||isOperatorCancel(r)) ? (+r.late_count || 0) + (+r.noshow_count || 0) : absPrev(r) + (r.absence ? 1 : 0)), (+r.unpaid_count || 0), (BL_LABEL[r.black] || ''), r.sns, r.src, r.memo,
        new Date(r.createdAt).toLocaleString('ko-KR'), r.operator_cancel_reason||'',r.operator_cancel_at?sgCreatedText(r.operator_cancel_at):'',isOperatorCancel(r)?operatorRefundLabel(r):'',r.operator_refund_at?sgCreatedText(r.operator_refund_at):''].map(q).join(','));
    });
    /* BOM 을 붙여야 엑셀에서 한글이 깨지지 않습니다 */
    triggerCsvDownload(
      'irotomo-signups-' + (SG.filter === 'day' ? SG.day : new Date().toISOString().slice(0,10)) + '.csv',
      lines.join('\r\n')
    );
  });



  /* ══ 2026-10-02 명단 날짜별 보기 · 파일 받기 보완 · 미입금 안내(독촉) 메일 ══ */

  /* 오늘(한국 시각) — 서버의 «지난 모임» 판단과 같은 기준입니다 */
  function kstToday(){ return new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 10); }

  /* ── 날짜별 명단 보기 (지난 모임 포함) ──────────────────── */
  function sgPressFilter(f){
    document.querySelectorAll('#sg-filter button').forEach(function(x){
      x.setAttribute('aria-pressed', String(x.dataset.f === f));
    });
  }
  function sgFillDays(){
    var sel = $a('sg-day'); if (!sel) return;
    var cur = sel.value, days = {}, today = kstToday();
    (SG.rows || []).forEach(function(r){
      if (!/^\d{4}-\d{2}-\d{2}$/.test(String(r.date || ''))) return;
      var d = days[r.date] || (days[r.date] = { n: 0 });
      if (+r.staff !== 1) d.n++;
    });
    (SG.operatorCancelled||[]).forEach(function(r){ if(r.date&&!days[r.date])days[r.date]={n:0}; });
    var keys = Object.keys(days).sort().reverse();
    sel.innerHTML = '';
    var first = document.createElement('option');
    first.value = ''; first.textContent = '날짜별 보기 (지난 모임 포함)';
    sel.appendChild(first);
    keys.forEach(function(k){
      var o = document.createElement('option');
      o.value = k;
      o.textContent = opsDateLabel(k) + (k >= today ? ' · 예정' : '') + ' · ' + days[k].n + '명';
      sel.appendChild(o);
    });
    if (cur && days[cur]) sel.value = cur;
    else if (SG.filter === 'day') { SG.filter = 'soon'; sgPressFilter('soon'); }
  }
  on('sg-day', 'change', function(){
    if (this.value) { SG.filter = 'day'; SG.day = this.value; sgPressFilter(''); }
    else { SG.filter = 'soon'; sgPressFilter('soon'); }
    paintSg();
  });
  document.querySelectorAll('#sg-filter button').forEach(function(b){
    b.addEventListener('click', function(){ var s = $a('sg-day'); if (s) s.value = ''; });
  });

  /* ── 아이폰·아이패드: <a download> 가 잘 안 되므로 공유 시트로 저장(파일 앱·카톡 등) ── */
  function iroIsIOS(){
    return /iP(hone|ad|od)/.test(navigator.userAgent || '') ||
           (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  }
  function iroShareFile(blob, filename){
    try {
      if (!iroIsIOS() || !navigator.share || !navigator.canShare || typeof File !== 'function') return false;
      var f = new File([blob], filename, { type: blob.type || 'text/csv' });
      if (!navigator.canShare({ files: [f] })) return false;
      return navigator.share({ files: [f], title: filename });
    } catch (e) { return false; }
  }
  /* 명단표 링크(data: 주소)도 아이폰에서는 공유 시트로 넘깁니다 */
  on('adm-signups', 'click', function(e){
    var a = e.target.closest && e.target.closest('a[download]');
    if (!a || e.defaultPrevented || !iroIsIOS()) return;
    var href = a.getAttribute('href') || '';
    if (href.indexOf('data:text/csv') !== 0) return;
    var name = a.getAttribute('download') || 'irotomo.csv';
    var text = decodeURIComponent(href.slice(href.indexOf(',') + 1));
    var shared = iroShareFile(new Blob([text], { type: 'text/csv;charset=utf-8' }), name);
    if (!shared) return;
    e.preventDefault();
    shared.catch(function(err){
      if (err && err.name === 'AbortError') return;
      var t = document.createElement('a'); t.href = href; t.download = name; t.style.display = 'none';
      (document.querySelector('.adm-dim.on') || document.body).appendChild(t); t.click(); t.remove();
    });
  });

  /* ── 미입금 안내(독촉) 메일 ──────────────────────────────
     입금·현장지불 처리가 안 된 «다가오는 모임» 참가자에게 보냅니다.
     문구는 보내기 전에 고칠 수 있고, 고친 문구는 이 기기(브라우저)에 저장됩니다.
     {name} → 참가자 이름, {date} → 모임 날짜. 일본인은 일본어, 그 외는 한국어 메일이 나갑니다.
     서버(remind_unpaid, Worker cf-63)가 입금·현장지불·스탭·대기·지난 모임을 한 번 더 걸러 냅니다. */
  var REMIND_KEY = 'irotomo-remind-tpl-v2';
  var REMIND_DEFAULT = {
    "ja": {
      "subject": "【いろとも】{date}の交流会｜ドリンク代のお振込みのご案内",
      "body": "{name} 様\nこんにちは。日韓交流会「いろとも」です。\n\n{date}の交流会にお申し込みいただき、ありがとうございます。\n現時点でドリンク代のご入金が確認できていないため、ご連絡しました。お手数ですが、お申し込み後の受付メールに記載の口座へお振り込みをお願いいたします。すでにお振り込み済みでしたら、行き違いのご連絡となり申し訳ありません。\n\nお振り込みが難しい場合は、このメールにご返信ください。当日の現金払いについてご案内します。\nご入金後のキャンセルに伴う返金は、{deadline}までにご連絡いただいた場合に限ります。\n\nよろしくお願いいたします。\nいろとも"
    },
    "ko": {
      "subject": "[이로토모] {date} 모임 음료비 입금 안내",
      "body": "{name} 님, 안녕하세요. 한일교류회 이로토모입니다.\n\n{date} 모임에 신청해 주셔서 감사합니다.\n아직 음료비 입금이 확인되지 않아 안내드립니다. 신청 후 받으신 접수 메일에 안내된 계좌로 입금 부탁드립니다. 이미 입금하셨다면 이 안내는 그대로 넘겨주시면 됩니다.\n\n송금이 어려우시면 이 메일에 회신해 주세요. 당일 현금 결제 방법을 안내드리겠습니다.\n입금 후 참석이 어려우신 경우, {deadline}까지 취소를 알려주시면 환불이 가능합니다.\n\n감사합니다.\n이로토모 드림"
    }
  };
  // Update old built-in text without overwriting custom wording saved on this device.
  var REMIND_PREVIOUS = {"ja":{"subject":[28,642002857],"body":[460,1016304047]},"ko":{"subject":[25,2926245889],"body":[402,1305355087]}};
  function remindSameAsPrevious(text, signature) {
    if (typeof text !== 'string' || text.length !== signature[0]) return false;
    var h = 2166136261;
    for (var i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
    return (h >>> 0) === signature[1];
  }
  var REMIND_CHUNK = 25;   /* Worker 의 REMIND_MAX 와 같게 */
  var RM = { rows: [], date: '', lang: 'ja', tpl: null };

  function remindIsJa(r){ return /日本|일본|japan/i.test(String(r.nat || '')); }
  function remindEligible(r){
    return !friendState(r)&&!isRefund(r)&&!isUnp(r)&&+r.staff !== 1 && +r.waitlisted !== 1 && +r.paid !== 1 && +r.onsite !== 1 &&
      /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(r.email || '').trim()) &&
      /^\d{4}-\d{2}-\d{2}$/.test(String(r.date || '')) && r.date >= kstToday();
  }
  function remindLoadTpl(){
    try {
      var t = JSON.parse(localStorage.getItem(REMIND_KEY) || 'null');
      if (t && t.ja && t.ko && t.ja.body && t.ko.body) {
        ['ja','ko'].forEach(function(lang){
          ['subject','body'].forEach(function(field){
            if (remindSameAsPrevious(t[lang][field], REMIND_PREVIOUS[lang][field])) {
              t[lang][field] = REMIND_DEFAULT[lang][field];
            }
          });
        });
        return t;
      }
    } catch (e) {}
    return JSON.parse(JSON.stringify(REMIND_DEFAULT));
  }
  function remindBox(){
    var box = $a('adm-remind'); if (box) return box;
    box = document.createElement('div');
    box.className = 'adm-dim'; box.id = 'adm-remind';
    box.innerHTML =
      '<div class="adm-card remind-card" role="dialog" aria-modal="true" aria-labelledby="rm-title">' +
        '<div class="stats-head"><h3 id="rm-title">미입금 안내 메일</h3>' +
          '<button class="x" type="button" data-rm-close aria-label="닫기" style="margin-left:auto">&#10005;</button></div>' +
        '<p class="rm-sub" id="rm-sub"></p>' +
        '<div class="rm-list" id="rm-list"></div>' +
        '<div class="rm-tabs" id="rm-tabs">' +
          '<button type="button" data-l="ja" aria-pressed="true">일본어 메일</button>' +
          '<button type="button" data-l="ko" aria-pressed="false">한국어 메일</button></div>' +
        '<label class="rm-f"><span>제목</span><input type="text" id="rm-subj" maxlength="150"></label>' +
        '<label class="rm-f"><span>본문</span><textarea id="rm-body" rows="14"></textarea></label>' +
        '<p class="rm-hint">{name} 은 참가자 이름, {date} 는 모임 날짜, {deadline} 은 환불 마감(금요일 12:00 · 금 휴일 회차는 목요일 12:00)으로 바뀝니다. 고친 문구는 이 기기에 저장되어 다음에도 그대로 나옵니다.</p>' +
        '<label class="rm-bank"><input type="checkbox" id="rm-bank"> 입금 계좌 안내 상자도 메일 아래에 함께 넣기</label>' +
        '<div class="rm-actions"><button type="button" id="rm-reset">기본 문구로</button><span class="rm-sp"></span>' +
          '<button type="button" data-rm-close>닫기</button>' +
          '<button type="button" class="primary" id="rm-send">보내기</button></div>' +
        '<p class="rm-state" id="rm-state" role="status"></p>' +
      '</div>';
    document.body.appendChild(box);
    box.addEventListener('click', function(e){
      if (e.target === box || (e.target.closest && e.target.closest('[data-rm-close]'))) closeDim(box);
    });
    box.querySelectorAll('#rm-tabs button').forEach(function(b){
      b.addEventListener('click', function(){ remindKeep(); RM.lang = b.dataset.l; remindPaintText(); });
    });
    $a('rm-reset').addEventListener('click', function(){
      if (!confirm('일본어·한국어 메일 문구를 기본 문구로 되돌릴까요?')) return;
      RM.tpl = JSON.parse(JSON.stringify(REMIND_DEFAULT));
      try { localStorage.removeItem(REMIND_KEY); } catch (e) {}
      remindPaintText();
    });
    $a('rm-list').addEventListener('change', remindPaintCount);
    $a('rm-send').addEventListener('click', remindSend);
    return box;
  }
  function remindKeep(){
    if (!RM.tpl) return;
    RM.tpl[RM.lang] = { subject: $a('rm-subj').value, body: $a('rm-body').value };
  }
  function remindPaintText(){
    $a('rm-subj').value = RM.tpl[RM.lang].subject;
    $a('rm-body').value = RM.tpl[RM.lang].body;
    document.querySelectorAll('#rm-tabs button').forEach(function(b){
      b.setAttribute('aria-pressed', String(b.dataset.l === RM.lang));
    });
  }
  function remindChecked(){
    var ids = {};
    document.querySelectorAll('#rm-list input[type=checkbox]').forEach(function(c){
      if (c.checked && !c.disabled) ids[c.value] = 1;
    });
    return RM.rows.filter(function(r){ return ids[String(r.id)]; });
  }
  function remindPaintCount(){
    var sel = remindChecked(), ja = sel.filter(remindIsJa).length;
    var tabs = document.querySelectorAll('#rm-tabs button');
    tabs[0].textContent = '일본어 메일 · ' + ja + '명';
    tabs[1].textContent = '한국어 메일 · ' + (sel.length - ja) + '명';
    var b = $a('rm-send');
    b.textContent = sel.length + '명에게 보내기';
    b.disabled = !sel.length;
  }
  function remindOpen(rows, date){
    var box = remindBox();
    RM.rows = (rows || []).filter(remindEligible);
    RM.date = date || '';
    RM.tpl = remindLoadTpl();
    RM.lang = (RM.rows.length && !RM.rows.some(remindIsJa)) ? 'ko' : 'ja';
    $a('rm-sub').textContent = (date ? opsDateLabel(date) + ' 모임 · ' : '') +
      '입금·현장지불 처리가 안 된 참가자에게 보냅니다. 받을 사람을 확인해 주세요.';
    var list = $a('rm-list');
    list.innerHTML = '';
    if (!RM.rows.length) list.innerHTML = '<p class="st-empty">보낼 대상이 없습니다.</p>';
    RM.rows.forEach(function(r){
      var lab = document.createElement('label'); lab.className = 'rm-who';
      var cb = document.createElement('input'); cb.type = 'checkbox'; cb.checked = true; cb.value = String(r.id);
      var t = document.createElement('span');
      t.textContent = (r.name || '(이름 없음)') + ' · ' + (remindIsJa(r) ? '일본어' : '한국어') + ' · ' + String(r.email || '').trim() +
        (+r.remind_n > 0 ? ' · 이미 ' + r.remind_n + '회 보냄 (' + sgCreatedText(r.remind_at) + ')' : '');
      lab.appendChild(cb); lab.appendChild(t); list.appendChild(lab);
    });
    $a('rm-bank').checked = false;
    $a('rm-state').textContent = '';
    remindPaintText(); remindPaintCount();
    openDim(box);
  }
  function remindSend(){
    remindKeep();
    var sel = remindChecked();
    if (!sel.length) return;
    var jaN = sel.filter(remindIsJa).length, koN = sel.length - jaN;
    var miss = [];
    if (jaN && (!String(RM.tpl.ja.subject).trim() || !String(RM.tpl.ja.body).trim())) miss.push('일본어');
    if (koN && (!String(RM.tpl.ko.subject).trim() || !String(RM.tpl.ko.body).trim())) miss.push('한국어');
    if (miss.length) return alert(miss.join('·') + ' 메일의 제목과 본문을 채워 주세요.');
    if (!confirm(sel.length + '명에게 미입금 안내 메일을 보낼까요?\n(일본어 ' + jaN + '명 · 한국어 ' + koN + '명)')) return;
    try { localStorage.setItem(REMIND_KEY, JSON.stringify(RM.tpl)); } catch (e) {}

    var btn = $a('rm-send'), st = $a('rm-state');
    btn.disabled = true; st.textContent = '보내는 중…';
    var ids = sel.map(function(r){ return r.id; }), chunks = [];
    for (var i = 0; i < ids.length; i += REMIND_CHUNK) chunks.push(ids.slice(i, i + REMIND_CHUNK));
    var res = { sent: [], skipped: [], failed: [], at: Date.now() };
    var base = {
      action: 'remind_unpaid', token: ADMIN.token, bank: $a('rm-bank').checked,
      ja: { subject: RM.tpl.ja.subject, body: RM.tpl.ja.body },
      ko: { subject: RM.tpl.ko.subject, body: RM.tpl.ko.body }
    };
    var WHY = { gone: '삭제된 신청', staff: '스탭', waitlisted: '대기', paid: '이미 입금·현장지불',
                past: '지난 모임', no_email: '이메일 없음', no_text: '문구 비어 있음' };
    function apply(){
      var sent = {};
      res.sent.forEach(function(id){ sent[String(id)] = 1; });
      (SG.rows || []).forEach(function(r){
        if (sent[String(r.id)]) { r.remind_at = res.at; r.remind_n = (+r.remind_n || 0) + 1; }
      });
      document.querySelectorAll('#rm-list .rm-who').forEach(function(lab){
        var c = lab.querySelector('input');
        if (c && sent[c.value]) {
          c.checked = false; c.disabled = true; lab.classList.add('sent');
          if (!/보냄 ✓$/.test(lab.lastChild.textContent)) lab.lastChild.textContent += ' · 보냄 ✓';
        }
      });
      remindPaintCount();
      try { paintSg(); } catch (e) {}
    }
    chunks.reduce(function(p, part){
      return p.then(function(){
        var payload = {}; for (var k in base) payload[k] = base[k];
        payload.ids = part;
        return apiPost(payload).then(function(d){
          if (!d || !d.ok) throw new Error((d && d.error) || 'fail');
          res.sent = res.sent.concat(d.sent || []);
          res.skipped = res.skipped.concat(d.skipped || []);
          res.failed = res.failed.concat(d.failed || []);
          if (d.at) res.at = d.at;
        });
      });
    }, Promise.resolve()).then(function(){
      apply();
      var msg = '보냄 ' + res.sent.length + '명';
      if (res.skipped.length) {
        var why = [];
        res.skipped.forEach(function(x){ var w = WHY[x.why] || x.why; if (why.indexOf(w) < 0) why.push(w); });
        msg += ' · 건너뜀 ' + res.skipped.length + '명 (' + why.join(', ') + ')';
      }
      if (res.failed.length) msg += '\n실패 ' + res.failed.length + '명 — 메일 서버 오류입니다. 잠시 뒤 다시 보내 주세요.';
      st.textContent = msg;
    }).catch(function(e){
      apply();
      var m = String((e && e.message) || e);
      st.textContent =
        m === 'unknown_action' ? 'Worker 가 아직 이전 버전입니다. worker.js(cf-63)를 Cloudflare 에 먼저 배포해 주세요.' :
        m === 'mail_off' ? 'BREVO_KEY 가 설정되지 않아 메일을 보낼 수 없습니다.' :
        m === 'auth' ? '로그인이 만료되었습니다. 새로고침한 뒤 다시 로그인해 주세요.' :
        '보내지 못했습니다 (' + m + ')' + (res.sent.length ? '\n그 전에 ' + res.sent.length + '명에게는 보냈습니다.' : '');
    }).then(function(){ btn.disabled = !remindChecked().length; });
  }

  /* ── 데이터 백업 메일 — 지금 보내기 (Worker cf-64 backup_now) ── */
  on('bk-now', 'click', function(){
    var b = this, st = $a('bk-state');
    if (!confirm('지금 데이터 백업 메일을 보낼까요?\n신청자 명단 등 운영 데이터가 CSV 파일로 첨부됩니다.')) return;
    b.disabled = true; st.textContent = '보내는 중…';
    apiPost({ action: 'backup_now', token: ADMIN.token }).then(function(d){
      if (!d || !d.ok) throw new Error((d && d.error) || 'fail');
      var list = d.tables || [];
      var files = list.filter(function(t){ return +t.rows > 0 && t.note !== 'too_big'; }).length;
      var rows = list.reduce(function(n, t){ return n + (+t.rows || 0); }, 0);
      st.textContent = d.to + ' 로 보냈습니다 · CSV ' + files + '개 · ' + rows + '행' +
        (list.some(function(t){ return t.note === 'too_big'; }) ? ' · 용량이 큰 표는 빠짐(메일 본문 참고)' : '');
    }).catch(function(e){
      var m = String((e && e.message) || e);
      st.textContent =
        m === 'unknown_action' ? 'Worker 가 아직 이전 버전입니다. worker.js(cf-64)를 먼저 배포해 주세요.' :
        m === 'mail_off' ? 'BREVO_KEY 가 설정되지 않아 보낼 수 없습니다.' :
        m === 'auth' ? '로그인이 만료되었습니다. 새로고침한 뒤 다시 로그인해 주세요.' :
        m === 'mail_fail' ? '메일 서버(Brevo)가 받지 않았습니다. 잠시 뒤 다시 시도해 주세요.' :
        '보내지 못했습니다 (' + m + ')';
    }).then(function(){ b.disabled = false; });
  });

  /* ── PC 메인 대표 이미지 ───────────────────────────────────
     모바일(960px 이하)에서는 CSS에서 숨겨 갤러리와 중복되지 않게 합니다. */
  function setHeroState(msg, isErr){
    var el=$a('hero-state'); if(!el) return;
    el.textContent=msg||'';
    el.classList.toggle('err',!!isErr);
    if(msg && !isErr && /저장|완료/.test(msg)){
      setTimeout(function(){ if(el.textContent===msg) el.textContent=''; },1800);
    }
  }

  function pushHero(uri, remove){
    var body={
      action:'hero_image', token:ADMIN.token,
      heroAr:HERO_AR, heroPos:HERO_POS
    };
    if(remove===true){
      body.remove=true;
    }else if(typeof uri==='string'){
      body.b64=uri.split(',')[1]||'';
      body.mime=uri.indexOf('image/png')>=0?'image/png':
                uri.indexOf('image/webp')>=0?'image/webp':'image/jpeg';
    }
    return apiPost(body).then(function(d){
      if(!d || !d.ok) throw new Error((d&&d.error)||'서버가 응답하지 않았습니다');
      return d;
    });
  }

  $a('hero-pick').addEventListener('click',function(e){
    e.stopPropagation(); $a('hero-file').click();
  });

  $a('hero-pos').addEventListener('click',function(e){e.stopPropagation();});
  $a('hero-pos').addEventListener('change',function(){
    HERO_POS=this.value||'center';
    applyHero();
    if(!HERO_ID) return;
    setHeroState('위치 저장 중…');
    pushHero().then(function(){setHeroState('저장됨');})
      .catch(function(e){setHeroState(fail(e).slice(0,48),true);});
  });

  $a('hero-remove').addEventListener('click',function(e){
    e.stopPropagation();
    if(!HERO_ID) return;
    if(!confirm('메인 대표 이미지를 제거하고 기존 로고 화면으로 되돌릴까요?')) return;
    setHeroState('제거 중…');
    pushHero('',true).then(function(){
      HERO_ID=''; HERO_AR='';
      applyHero();
      setHeroState('완료');
    }).catch(function(err){
      setHeroState(fail(err).slice(0,48),true);
    });
  });

  $a('hero-file').addEventListener('change',function(e){
    var file=e.target.files&&e.target.files[0];
    if(!file) return;
    setHeroState('이미지 준비 중…');

    /* 메인 이미지는 실제 화면보다 큰 1800px까지만 남기고 JPEG로 압축합니다.
       생성형 일러스트 PNG도 그대로 수 MB 올리지 않게 합니다. */
    fitImage(
      file,
      [[1800,0.90],[1500,0.88],[1300,0.86],[1100,0.84]],
      1500000,
      false
    ).then(function(r){
      if(!r.uri) throw new Error('이 이미지는 열 수 없습니다.');
      HERO_AR=r.ar;
      setHeroState('업로드 중… '+kb(r.uri));
      return pushHero(r.uri,false);
    }).then(function(d){
      if(d&&d.id) HERO_ID=d.id;
      applyHero();
      setHeroState('저장됨');
    }).catch(function(err){
      setHeroState(fail(err).slice(0,48),true);
      alert('대표 이미지를 저장하지 못했습니다.\n\n'+fail(err));
    }).then(function(){
      $a('hero-file').value='';
    });
  });

  /* ── 로고: 고르는 즉시 따로 저장한다 ─────────────────────── */
  function setState(id, msg, isErr){
    var el = $a(id); if (!el) return;
    el.textContent = msg || '';
    el.classList.toggle('on', !!msg);
    el.classList.toggle('err', !!isErr);
    if (msg && !isErr && /저장|완료/.test(msg)) setTimeout(function(){ setState(id, ''); }, 1800);
  }
  function fail(err){
    var m = String((err && err.message) || err || '알 수 없는 오류');
    if (/unknown_action/.test(m)) {
      return 'Apps Script 가 옛 버전입니다.\n새 Code.gs 를 붙여넣고 저장한 뒤,\n배포 → 배포 관리 → 연필 → 버전 «새 버전» → 배포 를 해주세요.';
    }
    if (/로그인이 만료/.test(m)) m += '\n페이지를 새로고침한 뒤 다시 로그인해 주세요.';
    return m;
  }

  function pushLogo(uri){
    var body = { action:'logo', token:ADMIN.token, logoAr:LOGO_AR, logoSize:LOGO_SIZE };
    if (typeof uri === 'string') {
      body.b64 = uri ? uri.split(',')[1] : '';
      body.mime = uri.indexOf('image/png') >= 0 ? 'image/png' : 'image/jpeg';
    }
    return apiPost(body).then(function(d){
      if (!d || !d.ok) throw new Error((d && d.error) || '서버가 응답하지 않았습니다');
      return d;
    });
  }

  $a('logo-size').addEventListener('click', function(e){ e.stopPropagation(); });
  $a('logo-size').addEventListener('input', function(){ LOGO_SIZE = this.value; applyLogo(); });
  $a('logo-size').addEventListener('change', function(){
    setState('logo-state', '크기 저장 중…');
    pushLogo().then(function(){ setState('logo-state', '저장됨'); })
      .catch(function(e){ setState('logo-state', fail(e).slice(0, 50), true); });
  });

  $a('logo-pick').addEventListener('click', function(e){ e.stopPropagation(); $a('logo-file').click(); });

  $a('logo-reset').addEventListener('click', function(e){
    e.stopPropagation();
    if (!confirm('기본 로고로 되돌릴까요?')) return;
    LOGO = ''; LOGO_ID = ''; LOGO_AR = ''; LOGO_SIZE = '';
    applyLogo(); syncSizeInput();
    setState('logo-state', '되돌리는 중…');
    pushLogo('').then(function(){ setState('logo-state', '완료'); })
      .catch(function(e2){ setState('logo-state', fail(e2).slice(0, 50), true); });
  });

  $a('logo-file').addEventListener('change', function(e){
    var file = e.target.files && e.target.files[0];
    if (!file) return;
    setState('logo-state', '사진 여는 중…');
    fitImage(file, [[1200,0.92],[900,0.88],[700,0.84]], 1000000, true).then(function(r){
      if (!r.uri) throw new Error('이 사진은 열 수 없습니다. JPG 나 PNG 로 저장한 뒤 다시 시도해 주세요.');
      LOGO = r.uri; LOGO_AR = r.ar;
      if (!LOGO_SIZE) LOGO_SIZE = '380';
      applyLogo(); syncSizeInput();
      setState('logo-state', '올리는 중… ' + kb(r.uri));
      return pushLogo(r.uri);
    }).then(function(d){
      if (d && d.id) { LOGO_ID = d.id; LOGO = ''; applyLogo(); }
      setState('logo-state', '저장됨');
    }).catch(function(err){
      setState('logo-state', fail(err).slice(0, 50), true);
      alert('로고를 저장하지 못했습니다.\n\n' + fail(err) + '\n\n연결된 서버: …' + API.slice(-10));
    }).then(function(){ $a('logo-file').value = ''; });
  });

  function syncSizeInput(){
    $a('logo-size').value = parseInt(LOGO_SIZE, 10) || 380;
  }

  /* ── 활동 사진: 고르는 즉시 한 장씩 올린다 ────────────────── */
  var galSlot = 0;

  function pushGallery(){
    var list = GALLERY.filter(function(x){ return x && (x.id || x.b64); })
      .map(function(x){ return x.id ? { id:x.id } : { b64:x.b64 }; });
    return apiPost({ action:'gallery', token:ADMIN.token, gallery:list }).then(function(d){
      if (!d || !d.ok) throw new Error((d && d.error) || '서버가 응답하지 않았습니다');
      GALLERY = (d.ids || []).map(function(id){ return { id:id }; });   /* 다음엔 다시 안 올리도록 */
      renderGallery();
      return d;
    });
  }

  document.querySelectorAll('[data-gal-pick]').forEach(function(b2){
    b2.addEventListener('click', function(e){
      e.stopPropagation(); galSlot = +b2.dataset.galPick; $a('gal-file').click();
    });
  });

  document.querySelectorAll('[data-gal-del]').forEach(function(b2){
    b2.addEventListener('click', function(e){
      e.stopPropagation();
      if (!confirm('이 사진을 지울까요?')) return;
      GALLERY[+b2.dataset.galDel] = null;
      renderGallery();
      setState('gal-state', '지우는 중…');
      pushGallery().then(function(){ setState('gal-state', '완료'); })
        .catch(function(err){ setState('gal-state', fail(err).slice(0, 50), true); });
    });
  });

  $a('gal-file').addEventListener('change', function(e){
    var file = e.target.files && e.target.files[0];
    if (!file) return;
    setState('gal-state', '사진 여는 중…');
    /* 모바일 데이터 절약: 1280px·품질 0.8부터, 약 190KB를 넘으면 한 단계씩 줄임 (2026-09-29) */
    fitImage(file, [[1280,0.8],[1100,0.77],[960,0.74]], 260000, false).then(function(r){
      if (!r.uri) throw new Error('이 사진은 열 수 없습니다. JPG 나 PNG 로 저장한 뒤 다시 시도해 주세요.');
      GALLERY[galSlot] = { b64: r.uri.split(',')[1], uri: r.uri };
      renderGallery();
      setState('gal-state', '올리는 중… ' + kb(r.uri));
      return pushGallery();
    }).then(function(){
      setState('gal-state', '저장됨');
    }).catch(function(err){
      setState('gal-state', fail(err).slice(0, 50), true);
      alert('사진을 저장하지 못했습니다.\n\n' + fail(err) + '\n\n연결된 서버: …' + API.slice(-10));
    }).then(function(){ $a('gal-file').value = ''; });
  });

  /* ── 누적 갤러리: 별도 보관함 / 기존 12장 대표사진은 그대로 ─── */
  (function(){
    var dateEl=$a('archive-date'), pick=$a('archive-pick'), importBtn=$a('archive-import');
    var filesEl=$a('archive-files'), status=$a('archive-progress'), area=$a('archive-manage-list');
    var refresh=$a('archive-refresh'), more=$a('archive-manage-more');
    var cursor=null, busy=false, listing=false, requestNo=0, pendingRefresh=false;
    if(!dateEl || !pick) return;
    function today(){
      try {
        var parts=new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());
        var v={};parts.forEach(function(x){v[x.type]=x.value;});
        return v.year+'-'+v.month+'-'+v.day;
      }catch(e){return new Date().toISOString().slice(0,10);}
    }
    dateEl.value=today();
    var legacyBox=$a('archive-legacy-select');
    window.iroRefreshArchiveLegacy=function(){
      if(!legacyBox)return;
      var selected=new Set(Array.from(legacyBox.querySelectorAll('input:checked')).map(function(x){return x.value;}));
      legacyBox.textContent='';
      GALLERY.forEach(function(g,i){
        if(!g||!g.id)return;
        var lab=document.createElement('label'),im=document.createElement('img'),cb=document.createElement('input'),txt=document.createElement('span');
        im.src=driveUrl(g.id,300);im.alt='대표사진 '+(i+1);im.loading='lazy';
        cb.type='checkbox';cb.value=g.id;cb.setAttribute('data-archive-legacy','');cb.checked=selected.has(g.id);
        txt.textContent=(i+1)+'번 사진 선택';
        lab.appendChild(im);lab.appendChild(cb);lab.appendChild(txt);legacyBox.appendChild(lab);
      });
      if(!legacyBox.children.length)legacyBox.textContent='현재 대표사진이 없습니다.';
    };
    window.iroRefreshArchiveLegacy();
    function say(txt){status.textContent=txt||'';}
    function post(data){
      data.token=ADMIN.token;
      return apiPost(data).then(function(d){if(!d||!d.ok)throw new Error(d&&d.error||'서버 오류');return d;});
    }
    function fetchArchive(extra){
      var q=new URLSearchParams({action:'gallery_archive_list',date:dateEl.value,limit:'24'});
      if(extra)q.set('cursor',extra);
      return fetch(API+'?'+q.toString(),{cache:'no-store'}).then(function(r){return r.json();})
        .then(function(d){if(!d||!d.ok)throw new Error(d&&d.error||'조회 실패');return d;});
    }
    function drawItems(items){
      items.forEach(function(item){
        var fig=document.createElement('figure'),img=document.createElement('img'),del=document.createElement('button');
        img.loading='lazy';img.alt=item.date+' 교류회 사진';img.src=driveUrl(item.key,500);
        del.type='button';del.textContent='보관함에서 삭제';
        del.onclick=function(){
          if(busy||!confirm('이 사진을 누적 보관함에서 삭제할까요?'))return;
          del.disabled=true;
          post({action:'gallery_archive_delete',id:item.id}).then(function(){fig.remove();say('보관함에서 삭제했습니다.');if(window.iroRefreshLatestGallery)window.iroRefreshLatestGallery();})
            .catch(function(e){del.disabled=false;say('삭제 실패: '+fail(e));});
        };
        fig.appendChild(img);fig.appendChild(del);area.appendChild(fig);
      });
    }
    function loadManage(append){
      if(listing){if(!append)pendingRefresh=true;return Promise.resolve();}
      var request=++requestNo,old=append?cursor:null, selectedDate=dateEl.value;
      listing=true;
      if(!append){area.textContent='불러오는 중…';more.hidden=true;}
      return fetchArchive(old).then(function(d){
        if(request!==requestNo || selectedDate!==dateEl.value){pendingRefresh=true;return;}
        if(!append)area.textContent='';
        drawItems(d.items||[]);cursor=d.next_cursor||null;
        more.hidden=!cursor;
        if(!area.children.length)area.textContent='이 날짜의 보관 사진이 없습니다.';
      }).catch(function(e){say('보관함 조회 실패: '+fail(e));})
        .then(function(){listing=false;if(pendingRefresh){pendingRefresh=false;loadManage(false);}});
    }
    dateEl.addEventListener('change',function(){cursor=null;loadManage(false);});
    refresh.addEventListener('click',function(){cursor=null;loadManage(false);});
    more.addEventListener('click',function(){if(cursor)loadManage(true);});
    pick.addEventListener('click',function(){if(!busy)filesEl.click();});
    filesEl.addEventListener('change',async function(){
      var selected=Array.from(filesEl.files||[]);filesEl.value='';
      if(!selected.length)return;
      var date=dateEl.value;
      if(!/^\d{4}-\d{2}-\d{2}$/.test(date)){say('먼저 모임 날짜를 선택해 주세요.');return;}
      if(selected.length>20){say('한 번에 최대 20장까지 선택해 주세요. 나눠서 올리면 계속 누적됩니다.');return;}
      if(!confirm(date+' 모임 사진 '+selected.length+'장을 누적 갤러리에 공개할까요?\n얼굴 및 개인정보 가림 여부를 확인해 주세요.'))return;
      busy=true;pick.disabled=true;importBtn.disabled=true;dateEl.disabled=true;
      var success=0,failed=0;
      try{
        for(var i=0;i<selected.length;i++){
          say('업로드 '+(i+1)+'/'+selected.length+' · '+selected[i].name+' · 성공 '+success+'장');
          try{
            var r=await fitImage(selected[i],[[1280,.8],[1100,.77],[960,.74]],260000,false);   /* 약 190KB 이하로 (2026-09-29) */
            if(!r.uri)throw new Error('지원하지 않는 이미지입니다 (JPG/PNG 권장)');
            var mime=r.uri.slice(5,r.uri.indexOf(';base64'))||'image/jpeg';
            await post({action:'gallery_archive_add',date:date,item:{mime:mime,b64:r.uri.split(',')[1]}});
            success++;
          }catch(e){failed++;console.error('archive photo upload failed:',selected[i].name,e);}
        }
        say('업로드 완료: '+success+'장 성공'+(failed?' · '+failed+'장 실패 (실패 사진만 다시 선택해 주세요)':'')+'.');
      }finally{
        busy=false;pick.disabled=false;importBtn.disabled=false;dateEl.disabled=false;
        cursor=null;loadManage(false);
        if(window.iroRefreshLatestGallery)window.iroRefreshLatestGallery();
      }
    });
    importBtn.addEventListener('click',function(){
      if(busy||!dateEl.value)return;
      var ids=Array.from(legacyBox.querySelectorAll('input[data-archive-legacy]:checked')).map(function(x){return x.value;});
      if(!ids.length){say('먼저 위에서 기존 사진을 선택해 주세요.');return;}
      if(!confirm('선택한 기존 사진 '+ids.length+'장을 '+dateEl.value+' 날짜에 보관할까요?\n원본 대표 갤러리 사진은 그대로 유지됩니다.'))return;
      busy=true;importBtn.disabled=true;
      post({action:'gallery_archive_import',date:dateEl.value,ids:ids}).then(function(d){
        say('기존 사진 '+d.added+'장 보관 · 이미 보관된 '+d.existing+'장'+(d.unsupported?' · 가져오지 못한 '+d.unsupported+'장':''));
        cursor=null;loadManage(false);
        if(window.iroRefreshLatestGallery)window.iroRefreshLatestGallery();
      }).catch(function(e){say('가져오기 실패: '+fail(e));})
        .then(function(){busy=false;importBtn.disabled=false;});
    });
  })();

  /* ── 통계 ────────────────────────────────────────────────── */
  var statDays = 30, STAT = null;

  $a('adm-stats-open').addEventListener('click', function(){ openDim($a('adm-stats')); loadStats(); });
  document.querySelectorAll('.st-range button').forEach(function(b2){
    b2.addEventListener('click', function(){
      statDays = +b2.dataset.d;
      document.querySelectorAll('.st-range button').forEach(function(x){ x.setAttribute('aria-pressed', String(x === b2)); });
      loadStats();
    });
  });

  function loadStats(){
    $a('stats-body').innerHTML = '<p class="st-empty">불러오는 중…</p>';
    apiPost({ action:'stats', token: ADMIN.token, days: statDays }).then(function(d){
      if (!d || !d.ok) throw new Error((d && d.error) || '불러오지 못했습니다');
      STAT = d; renderStats(d);
    }).catch(function(e){
      $a('stats-body').innerHTML = '<p class="st-empty">' + esc(fail(e)) + '</p>';
    });
  }

  function esc2(v){ return String(v).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;'); }

  function barRows(list, total){
    if (!list || !list.length) return '<p class="st-empty" style="padding:18px 0">기록 없음</p>';
    var max = list[0].n || 1;
    return list.slice(0, 8).map(function(x){
      var pct = Math.round(x.n / (total || max) * 100);
      return '<div class="st-row"><span>' + esc2(x.k) + '</span>' +
             '<span class="bar"><i style="width:' + Math.max(2, Math.round(x.n / max * 100)) + '%"></i></span>' +
             '<span class="n">' + x.n + (total ? ' · ' + pct + '%' : '') + '</span></div>';
    }).join('');
  }

  function convTable(d){
    var rows = (d.convert || []).filter(function(x){ return x.v >= 1; }).slice(0, 8);
    if (!rows.length) return '';
    var maxR = rows.reduce(function(m, x){ return Math.max(m, x.r); }, 0) || 1;
    return '<div class="st-sec"><h4>유입 경로별 신청 관련 클릭</h4><table class="st-tbl">' +
      '<tr><th>경로</th><th class="num">방문</th><th class="num">신청 클릭</th><th class="rate">클릭/방문</th></tr>' +
      rows.map(function(x){
        return '<tr' + (x.v < 5 ? ' class="dim"' : '') + '><td>' + esc2(x.k) + '</td>' +
          '<td class="num">' + x.v + '</td><td class="num">' + x.c + '</td>' +
          '<td class="rate"><span><i><b style="width:' + Math.round(x.r / maxR * 100) + '%"></b></i>' +
          '<strong>' + x.r + '%</strong></span></td></tr>';
      }).join('') +
      '</table><p style="font-size:.76rem;color:var(--muted);margin-top:9px">' +
      '버튼 클릭 기준으로 접수 완료와 다르며 100%를 넘을 수 있습니다. 연한 줄은 방문이 5회 미만이라 비율을 믿기 어려운 경로입니다.</p></div>';
  }

  function insight(d){
    if (!d.total) return '아직 쌓인 기록이 없습니다. 방문이 생기면 여기에 요약이 나타납니다.';
    var out = [];
    var avg = (d.total / d.days).toFixed(1);
    out.push('최근 <b>' + d.days + '일</b> 동안 <b>' + d.visitors + '명</b>이 <b>' + d.total + '회</b> 방문했고, 하루 평균 <b>' + avg + '회</b>입니다.');
    if (d.visitors) out.push('이 가운데 <b>' + d.returning + '명</b>이 이틀 이상 다시 찾았습니다(재방문율 <b>' + Math.round(d.returning / d.visitors * 100) + '%</b>).');
    var best = (d.convert || []).filter(function(x){ return x.v >= 5; }).sort(function(a, b2){ return b2.r - a.r; })[0];
    if (best) out.push('방문당 신청 관련 클릭이 가장 많은 경로는 <b>' + best.k + '</b>로, 방문 ' + best.v + '회 중 ' + best.c + '회의 클릭이 기록됐습니다(<b>' + best.r + '%</b>).');
    if (d.lang.length) {
      var ja = (d.lang.filter(function(x){ return x.k === '일본어'; })[0] || {n:0}).n;
      out.push('일본어 화면 비중은 <b>' + Math.round(ja / d.total * 100) + '%</b>입니다.');
    }
    if (d.ref.length) out.push('가장 많은 유입은 <b>' + d.ref[0].k + '</b>(' + d.ref[0].n + '회)입니다.');
    if (d.device.length) out.push('기기는 <b>' + d.device[0].k + '</b>가 ' + Math.round(d.device[0].n / d.total * 100) + '%로 가장 많습니다.');
    var top = 0, ti = 0;
    d.hour.forEach(function(v, i){ if (v > top) { top = v; ti = i; } });
    if (top) out.push('접속이 몰리는 시간대는 <b>' + ti + '시대</b>입니다.');
    if (d.newVisitors) out.push('처음 온 사람은 <b>' + d.newVisitors + '명</b>입니다.');
    return out.join(' ');
  }

  function renderStats(d){
    var daily = d.daily || [];
    var maxD = daily.reduce(function(m, x){ return Math.max(m, x.n); }, 1);
    var bars = daily.map(function(x){
      var h = Math.max(2, Math.round(x.n / maxD * 100));
      var u = x.n ? Math.round((x.u || 0) / x.n * 100) : 0;
      return '<i style="height:' + h + '%" title="' + x.k + ' · 방문 ' + x.n + '회 / 순 방문자 ' + (x.u || 0) + '명">' +
             '<u style="height:' + u + '%"></u></i>';
    }).join('');
    var DOW = ['일','월','화','수','목','금','토'];
    var dowList = (d.dow || []).map(function(n, i){ return { k: DOW[i] + '요일', n: n }; })
      .sort(function(a, b2){ return b2.n - a.n; });
    var hourList = (d.hour || []).map(function(n, i){ return { k: i + '시', n: n }; })
      .filter(function(x){ return x.n; }).sort(function(a, b2){ return b2.n - a.n; });

    $a('stats-body').innerHTML =
      '<div class="st-kpi">' +
        '<div><b>' + d.total + '</b><span>방문</span></div>' +
        '<div><b>' + d.visitors + '</b><span>순 방문자</span></div>' +
        '<div><b>' + (d.visitors ? Math.round(d.returning / d.visitors * 100) : 0) + '%</b><span>재방문율</span></div>' +
        '<div><b>' + (d.total / d.days).toFixed(1) + '</b><span>하루 평균</span></div>' +
      '</div>' +
      (daily.length ? '<div class="st-sec"><h4>일별 방문</h4><div class="st-bars">' + bars + '</div>' +
        '<div class="st-xlab"><span>' + daily[0].k + '</span><span>' + daily[daily.length-1].k + '</span></div>' +
        '<div class="st-legend"><span><em style="background:#C9CEDE"></em>방문</span>' +
        '<span><em style="background:var(--navy)"></em>순 방문자</span></div></div>' : '') +
      opsOutcomes(d) + convTable(d) +
      '<div class="st-sec st-grid">' +
        '<div><h4>언어</h4>' + barRows(d.lang, d.total) + '</div>' +
        '<div><h4>지역(시간대 기준)</h4>' + barRows(d.region, d.total) + '</div>' +
        '<div><h4>유입 경로</h4>' + barRows(d.ref, d.total) + '</div>' +
        '<div><h4>기기</h4>' + barRows(d.device, d.total) + '</div>' +
        '<div><h4>페이지</h4>' + barRows(d.page, d.total) + '</div>' +
        '<div><h4>버튼 클릭</h4>' + barRows((d.event || []).filter(function(x){ return !/^도우미|^(일반|대기) 접수 성공$/.test(x.k); }), 0) + '</div>' +
        /* 자동 답변 도우미 — 열기 · 직접 입력 · 고른 주제 · 답 없음 (2026-10-10) */
        '<div><h4>도우미 (열기 · 고른 질문)</h4>' + barRows((d.event || []).filter(function(x){ return /^도우미/.test(x.k); })
          .map(function(x){ return { k: x.k.replace(/^도우미:?\s*/, '') || x.k, n: x.n }; }), 0) + '</div>' +
        '<div><h4>요일</h4>' + barRows(dowList, d.total) + '</div>' +
        '<div><h4>시간대</h4>' + barRows(hourList, d.total) + '</div>' +
      '</div>' +
      '<div class="st-sec"><h4>요약</h4><p class="st-note">' + insight(d) + '</p></div>' +
      '<div class="st-ai"><h4 style="font-size:.76rem;font-weight:700;letter-spacing:.1em;text-transform:uppercase;color:var(--muted);margin-bottom:11px">AI 분석</h4>' +
        '<div class="row">' +
          '<button class="btn btn-primary" type="button" id="ai-run">분석 받기</button>' +
          '<button class="btn btn-ghost" type="button" id="ai-copy">데이터 복사</button>' +
        '</div><div id="ai-out"></div></div>';

    $a('ai-run').addEventListener('click', runAi);
    $a('ai-copy').addEventListener('click', function(){
      copyText(aiPrompt());
      alert('통계를 복사했습니다. Claude 나 ChatGPT 에 그대로 붙여넣으면 분석해 줍니다.');
    });
  }

  function aiPrompt(){
    var d = STAT; if (!d) return '';
    var fmt = function(t, l){ return t + ': ' + (l || []).map(function(x){ return x.k + ' ' + x.n; }).join(', '); };
    return [
      '아래는 서울에서 매주 일요일에 열리는 한일 언어교류회 "이로토모"의 소개 사이트 방문 통계입니다.',
      '이 모임은 한국인과 일본인이 한 테이블에 앉아 대화하는 자리이고, 사이트는 한국어·일본어 두 언어로 되어 있습니다.',
      '신청은 한국인·일본인 모두 사이트 안의 신청 폼으로 받으며(한국인은 소모임 앱 신청 병행), 백엔드는 Cloudflare Workers + D1으로 운영합니다.',
      '',
      '기간: 최근 ' + d.days + '일',
      '총 방문 ' + d.total + '회 / 순 방문자 ' + d.visitors + '명 / 처음 온 사람 ' + d.newVisitors + '명 / 이틀 이상 재방문 ' + d.returning + '명',
      '유입 경로별 (경로: 방문수, 신청 관련 클릭, 클릭/방문%): ' + (d.convert || []).map(function(x){ return x.k + ' ' + x.v + '/' + x.c + '/' + x.r + '%'; }).join(', '),
      fmt('언어', d.lang),
      fmt('지역(브라우저 시간대 기준)', d.region),
      fmt('유입 경로', d.ref),
      fmt('기기', d.device),
      fmt('페이지', d.page),
      fmt('버튼 클릭 및 접수 응답', d.event),
      '일별 (날짜 방문수/순방문자): ' + (d.daily || []).map(function(x){ return x.k + ' ' + x.n + '/' + (x.u || 0); }).join(', '),
      '요일별(일~토): ' + (d.dow || []).join(', '),
      '시간대별(0~23시): ' + (d.hour || []).join(', '),
      '',
      '다음을 한국어로 답해 주세요.',
      '1) 눈에 띄는 흐름 세 가지 — 숫자를 근거로',
      '2) 일본인 참가자를 늘리기 위해 지금 당장 해볼 만한 것 두 가지',
      '3) 이 데이터만으로는 알 수 없어서 추가로 봐야 할 지표',
      '추측은 추측이라고 밝히고, 표본이 적으면 그 점을 먼저 지적해 주세요.'
    ].join('\n');
  }

  function copyText(t){
    function fallback(){
      var a = document.createElement('textarea'); a.value = t;
      a.style.position = 'fixed'; a.style.opacity = '0';
      document.body.appendChild(a); a.select();
      try { document.execCommand('copy'); } catch (_) {}
      a.remove();
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(t).catch(fallback);
    } else {
      fallback();
    }
  }

  function runAi(){
    var btn = $a('ai-run'), out = $a('ai-out');
    btn.disabled = true; btn.textContent = '분석 중…';
    out.classList.add('on'); out.textContent = 'Claude 가 통계를 읽고 있습니다…';
    apiPost({ action:'ai', token: ADMIN.token, prompt: aiPrompt() }).then(function(d){
      if (d && d.ok) { out.textContent = d.text; return; }
      if (d && d.error === 'nokey') {
        out.textContent = 'AI 분석을 쓰려면 Cloudflare Worker 의 ANTHROPIC_KEY 시크릿에 API 키를 설정해 주세요.\n' +
          '키 없이 쓰시려면 옆의 «데이터 복사» 를 눌러 Claude 나 ChatGPT 에 붙여넣으시면 됩니다.';
        return;
      }
      throw new Error((d && d.error) || '분석에 실패했습니다');
    }).catch(function(e){ out.textContent = fail(e); })
      .then(function(){ btn.disabled = false; btn.textContent = '분석 받기'; });
  }

  /* 저장 */
  $a('adm-save').addEventListener('click', function(){
    var out = {};
    document.querySelectorAll('[data-c]').forEach(function(el){
      var k = el.getAttribute('data-c'), L = langOf(el), v = readEl(el);
      if (v === DEFAULTS[k][L]) return;
      out[k] = out[k] || { ko:'', ja:'' };
      out[k][L] = v;
    });
    var body = { action:'save', token:ADMIN.token, content:out, schedule:SCHED };
    var btn = this; btn.disabled = true; btn.textContent = '저장 중…';
    apiPost(body)
      .then(function(d){
        if (!d.ok) throw new Error(d.error || 'fail');
        snapshotSaved();
        document.querySelectorAll('[data-c]').forEach(mark);
        count();
        btn.textContent = '저장됨';
        setTimeout(function(){ btn.textContent = '저장'; }, 1800);
      })
      .catch(function(err){ alert('저장하지 못했습니다.\n\n' + fail(err)); btn.textContent = '저장'; })
      .then(function(){ btn.disabled = false; });
  });

  /* index.html 쪽에서 부를 수 있게 내보냅니다 */
  ADMIN_JS.api = { openLogin: openLogin, syncTimeInput: syncTimeInput };
