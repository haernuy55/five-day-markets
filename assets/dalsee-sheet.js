/* 뿌리소반 · 달씨 통합 바텀시트 (오늘의 한마디 · 랜덤 뽑기 · 사용법·앱 설치)
   - / 와 /market/ 이 같은 시트·CSS·동작을 공유한다.
   - 외부 API·폰트·라이브러리 없이 같은 출처의 assets/search-markets.json · market/data.json 만 읽는다.
   - 오일장 장날 규칙은 index.html 과 동일: 날짜 % 5 가 장날(days)의 나머지와 같은지로 계산한다. */
(function () {
  'use strict';
  if (window.__tsDalsee) return;
  window.__tsDalsee = true;

  var doc = document;
  var root = doc.documentElement;
  var reduceMotion = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  /* ── 경로: GitHub Pages(/five-day-markets/)와 로컬 서버 모두에서 같은 상대 규칙 (unified-search.js 와 동일) ── */
  var BASE_PATH = (function () {
    var p = location.pathname || '/';
    var i = p.indexOf('/five-day-markets/');
    if (i >= 0) return p.slice(0, i + '/five-day-markets/'.length);
    if (/\/market\/?$/.test(p)) return p.replace(/market\/?$/, '');
    if (/\/link\/?$/.test(p)) return p.replace(/link\/?$/, '');
    return p.replace(/[^\/]*$/, '');
  })();
  var URL_HOME = BASE_PATH;
  var URL_MARKET = BASE_PATH + 'market/';
  var SRC_MARKETS = BASE_PATH + 'assets/search-markets.json';
  var SRC_DATA = BASE_PATH + 'market/data.json';
  var DALSEE = BASE_PATH + 'assets/dalsee/';
  var IMG = {
    idle: DALSEE + 'app-states/01-idle.svg',
    error: DALSEE + 'app-states/09-error.svg',
    wink: DALSEE + 'eyes/05-wink.svg',
    smile: DALSEE + 'eyes/06-smile.svg',
    spin: DALSEE + 'moods/08-spin.svg',
    icon: DALSEE + 'app-icon-180.png'
  };

  var CYC = { 0: '5·10', 1: '1·6', 2: '2·7', 3: '3·8', 4: '4·9' };
  var WEEK = ['일', '월', '화', '수', '목', '금', '토'];

  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }
  function pad2(n) { return n < 10 ? '0' + n : '' + n; }
  function md(iso) { /* '2026-12-25' → '12.25' */
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ''));
    return m ? m[2] + '.' + m[3] : String(iso || '');
  }
  function comma(n) {
    var x = Number(n);
    return isFinite(x) ? x.toLocaleString('ko-KR') : '';
  }
  function monthsLabel(months) { /* [11,12,1,2] → '11~2월', 12개월 → '연중' */
    var arr = (months || []).filter(function (m) { return m >= 1 && m <= 12; }).slice().sort(function (a, b) { return a - b; });
    if (!arr.length) return '';
    if (arr.length >= 12) return '연중';
    var runs = [], s0 = arr[0], prev = arr[0];
    for (var i = 1; i < arr.length; i++) {
      if (arr[i] === prev + 1) { prev = arr[i]; continue; }
      runs.push([s0, prev]); s0 = arr[i]; prev = arr[i];
    }
    runs.push([s0, prev]);
    return runs.map(function (r) { return r[0] === r[1] ? r[0] + '월' : r[0] + '~' + r[1] + '월'; }).join('·');
  }
  function kstNow() { /* 브라우저 시간대와 무관하게 한국시간 기준 일자 */
    var now = new Date();
    return new Date(now.getTime() + now.getTimezoneOffset() * 60000 + 9 * 3600000);
  }

  /* ── CSS (무인양품 톤 #F6F4EF / 흰 카드 #FFFFFF, 고대비 #2B2926 · #6E6A63) ── */
  var CSS = [
    'html.ds-open,html.ds-open body{overflow:hidden}',
    '.ds-ov{position:fixed;inset:0;z-index:130;background:rgba(24,21,16,.45);display:flex;align-items:flex-end;justify-content:center;-webkit-tap-highlight-color:transparent}',
    '.ds-ov[hidden]{display:none!important}',
    '.ds-ov [hidden]{display:none!important}',
    '.ds-sheet{position:relative;width:100%;max-width:520px;max-height:88vh;max-height:88dvh;display:flex;flex-direction:column;background:#F6F4EF;color:#2B2926;border-radius:20px 20px 0 0;box-shadow:0 -10px 36px rgba(24,21,16,.22);overflow:hidden;padding-bottom:env(safe-area-inset-bottom);font-family:"Pretendard Variable",Pretendard,"Noto Sans KR",-apple-system,BlinkMacSystemFont,"Apple SD Gothic Neo","Malgun Gothic",system-ui,sans-serif;font-size:15px;line-height:1.55;letter-spacing:-.01em;text-align:left;word-break:keep-all;overflow-wrap:anywhere}',
    '.ds-sheet button{font-family:inherit;color:inherit;background:none;border:0;padding:0;cursor:pointer}',
    '.ds-sheet a{text-decoration:none}',
    '.ds-sheet p{margin:0}',
    '.ds-sheet h2,.ds-sheet h3{margin:0}',
    '.ds-sheet img{display:block}',
    '@media (min-width:560px){.ds-ov{align-items:center;padding:24px}.ds-sheet{border-radius:20px;max-height:86vh}}',
    '@media (prefers-reduced-motion: no-preference){.ds-ov:not([hidden]) .ds-sheet{animation:ds-up .24s cubic-bezier(.2,.7,.2,1)}@keyframes ds-up{from{opacity:.35;transform:translateY(28px)}to{opacity:1;transform:none}}.ds-sheet .ds-orbit{animation:ds-orbit .4s cubic-bezier(.4,0,.2,1)}@keyframes ds-orbit{from{transform:rotate(0deg)}to{transform:rotate(360deg)}}}',
    '@media (prefers-reduced-motion: reduce){.ds-sheet .ds-orbit{animation:none}}',
    '.ds-sheet .ds-top{flex:none;display:flex;align-items:center;gap:12px;padding:14px 16px 10px;background:#F6F4EF}',
    '.ds-sheet .ds-hero{flex:none;width:60px;height:60px;padding:0;border-radius:50%;display:flex;align-items:center;justify-content:center}',
    '.ds-sheet .ds-hero img{width:60px;height:60px}',
    '.ds-sheet .ds-hero:focus-visible{outline:2px solid #8C4A32;outline-offset:2px}',
    '.ds-sheet .ds-titles{flex:1;min-width:0}',
    '.ds-sheet .ds-title{font-size:18px;font-weight:800;letter-spacing:-.03em;line-height:1.25;color:#2B2926}',
    '.ds-sheet .ds-sub{margin-top:2px;font-size:13px;font-weight:600;line-height:1.35;color:#6E6A63}',
    '.ds-sheet .ds-close{flex:none;min-width:44px;height:44px;padding:0 10px;border:1px solid #E6E0D6!important;border-radius:999px;background:#FFFFFF!important;color:#565044!important;font-size:13px;font-weight:700;letter-spacing:-.01em;display:inline-flex;align-items:center;justify-content:center;text-align:center}',
    '.ds-sheet .ds-close:active{background:#F4EAE3!important}',
    '.ds-sheet .ds-close:focus-visible{outline:2px solid #8C4A32;outline-offset:2px}',
    '.ds-sheet .ds-body{flex:1;min-height:0;overflow-y:auto;-webkit-overflow-scrolling:touch;overscroll-behavior:contain;padding:4px 16px 18px;display:flex;flex-direction:column;gap:10px}',
    '.ds-sheet .ds-card{background:#FFFFFF;border:1px solid #E6E0D6;border-radius:14px;padding:14px;box-shadow:0 1px 0 rgba(43,41,38,.03)}',
    '.ds-sheet .ds-kicker{margin-bottom:6px;font-size:12px;font-weight:800;letter-spacing:.02em;color:#7A3F2A}',
    '.ds-sheet .ds-date{margin-bottom:8px;font-size:13px;font-weight:700;color:#565044}',
    '.ds-sheet .ds-line{font-size:15px;line-height:1.65;color:#2B2926}',
    '.ds-sheet .ds-line + .ds-line{margin-top:7px}',
    '.ds-sheet .ds-line b{font-weight:800}',
    '.ds-sheet .ds-badge{display:inline-block;margin-right:6px;padding:1px 8px;border-radius:999px;background:#F4EAE3;color:#6E3A26;font-size:12px;font-weight:800;line-height:1.5;vertical-align:1px;letter-spacing:0}',
    '.ds-sheet .ds-dim{font-size:13px;font-weight:600;color:#6E6A63}',
    '.ds-sheet .ds-move{font-size:15px}',
    '.ds-sheet .ds-tag{display:inline-block;padding:0 6px;border-radius:999px;font-size:12px;font-weight:800;line-height:1.55;vertical-align:1px}',
    '.ds-sheet .ds-tag.ds-down{background:#EBF1F4;color:#3C5C6B}',
    '.ds-sheet .ds-tag.ds-up{background:#F7EDE7;color:#96452F}',
    '.ds-sheet .ds-down{color:#3C5C6B;font-weight:800}',
    '.ds-sheet .ds-up{color:#96452F;font-weight:800}',
    '.ds-sheet .ds-won{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:13px;font-weight:600;color:#565044;letter-spacing:-.02em}',
    '.ds-sheet .ds-warn{margin-top:7px;font-size:13px;font-weight:700;color:#6E6A63}',
    '.ds-sheet .ds-links{display:flex;flex-wrap:wrap;gap:8px;margin-top:12px}',
    '.ds-sheet .ds-link{display:inline-flex;align-items:center;min-height:40px;padding:0 13px;border:1px solid #E6E0D6;border-radius:999px;background:#FBFAF6;color:#7A3F2A;font-size:13px;font-weight:800;letter-spacing:-.01em}',
    '.ds-sheet .ds-link:active{background:#F4EAE3}',
    '.ds-sheet .ds-link:focus-visible{outline:2px solid #8C4A32;outline-offset:2px}',
    '.ds-sheet .ds-actions{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}',
    '.ds-sheet .ds-btn{min-height:46px;padding:9px 6px;border:1px solid #E6E0D6!important;border-radius:10px;background:#FFFFFF!important;color:#2B2926!important;font-size:13px;font-weight:800;letter-spacing:-.02em;line-height:1.25;display:flex;align-items:center;justify-content:center;gap:5px;text-align:center;white-space:nowrap}',
    '.ds-sheet .ds-btn:active{transform:scale(.98);background:#FBF8F1!important}',
    '.ds-sheet .ds-btn:focus-visible{outline:2px solid #8C4A32;outline-offset:2px}',
    '.ds-sheet .ds-btn[aria-expanded="true"]{border-color:#8C4A32!important;background:#F4EAE3!important}',
    '@media (max-width:359px){.ds-sheet .ds-btn{font-size:12px;padding:9px 2px}}',
    '.ds-sheet .ds-result-tag{display:inline-block;padding:2px 8px;border-radius:999px;background:#F4EAE3;color:#6E3A26;font-size:12px;font-weight:800;letter-spacing:0}',
    '.ds-sheet .ds-result-name{margin-top:7px;font-size:18px;font-weight:800;letter-spacing:-.03em;line-height:1.35;color:#2B2926}',
    '.ds-sheet .ds-result-sub{margin-top:3px;font-size:13px;font-weight:600;line-height:1.5;color:#6E6A63}',
    '.ds-sheet .ds-result-desc{margin-top:6px;font-size:13px;line-height:1.6;color:#565044}',
    '.ds-sheet .ds-go{display:inline-flex;align-items:center;justify-content:center;margin-top:10px;min-height:44px;padding:0 16px;border-radius:999px;background:#8C4A32;color:#FFFFFF;font-size:13px;font-weight:800;letter-spacing:-.01em}',
    '.ds-sheet .ds-go:active{opacity:.82}',
    '.ds-sheet .ds-go:focus-visible{outline:2px solid #8C4A32;outline-offset:2px}',
    '.ds-sheet .ds-guide h3{margin:14px 0 6px;font-size:13px;font-weight:800;color:#2B2926;display:flex;align-items:center;gap:6px}',
    '.ds-sheet .ds-guide h3:first-child{margin-top:0}',
    '.ds-sheet .ds-guide h3::before{content:"";flex:none;width:3px;height:13px;border-radius:2px;background:#8C4A32;display:inline-block}',
    '.ds-sheet .ds-guide p,.ds-sheet .ds-guide li{font-size:13px;line-height:1.65;color:#2B2926}',
    '.ds-sheet .ds-guide b{font-weight:800}',
    '.ds-sheet .ds-ul{margin:0;padding-left:16px;display:flex;flex-direction:column;gap:4px}',
    '.ds-sheet .ds-os{margin-top:6px;padding:9px 10px;border-radius:10px;background:#FBF8F1;border:1px solid #E6E0D6;font-size:13px;line-height:1.6}',
    '.ds-sheet .ds-appicon{display:flex;align-items:center;gap:8px;margin-top:10px;font-size:12px;font-weight:600;color:#6E6A63;line-height:1.45}',
    '.ds-sheet .ds-appicon img{flex:none;width:32px;height:32px;border-radius:10px;border:1px solid #E6E0D6;background:#FFFFFF}',
    '.ds-sheet .ds-foot{margin:2px 2px 0;font-size:12px;font-weight:600;line-height:1.55;color:#6E6A63}',
    '.ds-sheet .ds-loading{padding:4px 0;font-size:13px;font-weight:600;color:#6E6A63}',
    '.ds-sheet .ds-err{padding:6px 4px 2px;text-align:center}',
    '.ds-sheet .ds-err img{width:56px;height:56px;margin:0 auto 4px}',
    '.ds-sheet .ds-err p{font-size:13px;font-weight:700;color:#2B2926}',
    '.ds-sheet .ds-retry{margin-top:8px;min-height:40px;padding:0 14px;border:1px solid #E6E0D6!important;border-radius:999px;background:#FBFAF6!important;color:#2B2926!important;font-size:13px;font-weight:700;display:inline-flex;align-items:center;justify-content:center;text-align:center}'
  ].join('\n');

  var styleEl = doc.createElement('style');
  styleEl.id = 'ds-style';
  styleEl.textContent = CSS;
  doc.head.appendChild(styleEl);

  /* ── DOM ── */
  var ov = doc.createElement('div');
  ov.className = 'ds-ov';
  ov.id = 'dsOv';
  ov.hidden = true;
  ov.innerHTML =
    '<div class="ds-sheet" id="dsSheet" role="dialog" aria-modal="true" aria-labelledby="dsTitle" aria-describedby="dsSub">' +
      '<div class="ds-top">' +
        '<button type="button" class="ds-hero" id="dsHero" aria-label="달씨와 인사하기">' +
          '<img id="dsHeroImg" src="' + IMG.idle + '" width="60" height="60" alt="" data-state="idle">' +
        '</button>' +
        '<div class="ds-titles">' +
          '<h2 class="ds-title" id="dsTitle">달씨</h2>' +
          '<p class="ds-sub" id="dsSub">뿌리소반 안내</p>' +
        '</div>' +
        '<button type="button" class="ds-close" id="dsClose">닫기</button>' +
      '</div>' +
      '<div class="ds-body" id="dsBody">' +
        '<section class="ds-card ds-today" id="dsToday" aria-label="오늘의 달씨 한마디">' +
          '<p class="ds-kicker">오늘의 달씨 한마디</p>' +
          '<div id="dsTodayBody" aria-live="polite"><p class="ds-loading" role="status">오늘 정보를 불러오는 중…</p></div>' +
          '<div class="ds-links">' +
            '<a class="ds-link" id="dsGoOil" href="' + URL_HOME + '?view=cal">오늘 오일장 보기 →</a>' +
            '<a class="ds-link" id="dsGoMarket" href="' + URL_MARKET + '">오늘 시세 보기 →</a>' +
          '</div>' +
        '</section>' +
        '<section class="ds-card ds-qa" id="dsQa" aria-label="달씨에게 물어보기">' +
          '<div class="ds-qa-head">' +
            '<h3 class="ds-qa-title">💬 달씨에게 물어보기</h3>' +
            '<span class="ds-qa-meta">장부 기반 · 무료</span>' +
          '</div>' +
          '<div class="ds-qa-chips" id="dsQaChips" role="group" aria-label="자주 묻는 질문"></div>' +
          '<form class="ds-qa-form" id="dsQaForm" autocomplete="off" novalidate>' +
            '<input type="text" class="ds-qa-input" id="dsQaInput" maxlength="80" placeholder="예: 토요일 경상 장터, 딸기 시세, 배추 보관" aria-label="달씨에게 질문하기" enterkeyhint="send">' +
            '<button type="submit" class="ds-qa-send" id="dsQaSend">묻기</button>' +
          '</form>' +
          '<div class="ds-qa-log" id="dsQaLog" aria-live="polite"></div>' +
          '<p class="ds-qa-note">뿌리소반에 저장된 공개 데이터 안에서만 답해요. 없는 정보는 지어내지 않아요.</p>' +
        '</section>' +
        '<div class="ds-actions">' +
          '<button type="button" class="ds-btn" id="dsRandom">🎲 랜덤 뽑기</button>' +
          '<button type="button" class="ds-btn" id="dsGuideBtn" aria-expanded="false" aria-controls="dsGuidePanel">📖 사용법 · 앱 설치</button>' +
        '</div>' +
        '<section class="ds-card ds-result" id="dsResult" hidden aria-live="polite" aria-label="랜덤 추천"></section>' +
        '<section class="ds-card ds-guide" id="dsGuidePanel" hidden aria-label="사용법 · 앱 설치">' +
          '<h3>보는 법</h3>' +
          '<ul class="ds-ul">' +
            '<li><b>오일장 · 파머스마켓</b> — 장날과 다가오는 일정을 확인해요.</li>' +
            '<li><b>제철시세</b> — 가락·구리 도매시세와 KAMIS 수산·축산 시세를 봐요.</li>' +
            '<li><b>🔍 검색</b> — 장터·시세·제철 도감·수산·축산을 한 번에 찾아요.</li>' +
          '</ul>' +
          '<h3>가격 기준</h3>' +
          '<p>가락·구리는 공영도매시장 <b>경락가</b>, 수산·축산은 <b>KAMIS 전국 평균(소매·중도매)</b> 기준이에요. 실제 구매가와 다를 수 있어요. 거래일과 공식 출처를 항상 함께 표기해요.</p>' +
          '<h3>홈 화면에 앱처럼 추가</h3>' +
          '<p class="ds-os"><b>아이폰 (Safari)</b> 하단 공유 버튼 → <b>홈 화면에 추가</b> → <b>추가</b></p>' +
          '<p class="ds-os"><b>안드로이드 (Chrome)</b> 우측 상단 <b>⋮</b> → <b>홈 화면에 추가</b> (또는 <b>앱 설치</b>)</p>' +
          '<div class="ds-appicon"><img id="dsGuideIcon" src="' + IMG.icon + '" width="32" height="32" alt="뿌리소반 앱 아이콘"><span>홈 화면에 추가하면 이 아이콘으로 열려요.</span></div>' +
        '</section>' +
        '<p class="ds-foot" id="dsFoot">데이터 기준일 · 불러오는 중…</p>' +
      '</div>' +
    '</div>';
  doc.body.appendChild(ov);

  var sheet = ov.querySelector('#dsSheet');
  var closeBtn = ov.querySelector('#dsClose');
  var heroBtn = ov.querySelector('#dsHero');
  var heroImg = ov.querySelector('#dsHeroImg');
  var todayBody = ov.querySelector('#dsTodayBody');
  var foot = ov.querySelector('#dsFoot');
  var randomBtn = ov.querySelector('#dsRandom');
  var guideBtn = ov.querySelector('#dsGuideBtn');
  var guidePanel = ov.querySelector('#dsGuidePanel');
  var result = ov.querySelector('#dsResult');

  var btn = doc.getElementById('dalseeBtn');
  var btnImg = doc.getElementById('dalseeImg');
  var btnBase = (btn && btn.getAttribute('data-base')) || (BASE_PATH + 'assets/dalsee/');

  var S = {
    open: false, mk: null, data: null, mkErr: false, dataErr: false,
    mkLoading: false, dataLoading: false, pending: 0, waiters: [],
    lastFocus: null, lastPick: null, guideOpen: false
  };

  /* ── 자료 불러오기 (search-markets.json 은 세션 1회, data.json 은 열 때마다 no-store) ── */
  function fetchJSON(url, cacheMode) {
    return fetch(url, { cache: cacheMode || 'default' }).then(function (res) {
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return res.json();
    });
  }
  function afterFetch() {
    S.pending = Math.max(0, S.pending - 1);
    renderToday();
    renderFoot();
    if (S.pending === 0) {
      var w = S.waiters.slice();
      S.waiters = [];
      for (var i = 0; i < w.length; i++) { try { w[i](); } catch (e) {} }
    }
  }
  function whenReady(cb) {
    if (S.pending === 0) cb(); else S.waiters.push(cb);
  }
  function fetchMk() {
    if (S.mkLoading) return;
    S.mkLoading = true; S.mkErr = false; S.pending++;
    fetchJSON(SRC_MARKETS, 'default').then(function (j) {
      S.mk = j; S.mkLoading = false; afterFetch();
    }).catch(function () {
      S.mkLoading = false; if (!S.mk) S.mkErr = true; afterFetch();
    });
  }
  function fetchData() {
    if (S.dataLoading) return;
    S.dataLoading = true; S.dataErr = false; S.pending++;
    fetchJSON(SRC_DATA, 'no-store').then(function (j) {
      S.data = j; S.dataLoading = false; S.dataErr = false; afterFetch();
    }).catch(function () {
      S.dataLoading = false; if (!S.data) S.dataErr = true; afterFetch();
    });
  }

  /* ── 오늘의 한마디: 실제 자료에서 계산 ── */
  function oilDows(o) { /* "3·8" → [3], "2·4·7·9" → [2,4], "5·10" → [0] */
    var out = [], parts = String(o && o.days || '').split(/[^0-9]+/);
    for (var i = 0; i < parts.length; i++) {
      if (!parts[i]) continue;
      var m = parseInt(parts[i], 10) % 5;
      if (out.indexOf(m) < 0) out.push(m);
    }
    return out;
  }
  function openToday(mk, now) {
    var dow = now.getDate() % 5;
    var list = (mk.oil || []).filter(function (o) { return oilDows(o).indexOf(dow) >= 0; });
    list.sort(function (a, b) {
      return ((b.feat ? 1 : 0) - (a.feat ? 1 : 0)) ||
        ((Number(b.stores) || 0) - (Number(a.stores) || 0)) ||
        String(a.name).localeCompare(String(b.name), 'ko');
    });
    return { dow: dow, list: list };
  }
  function latestPrices(data) { /* 시세판 「오늘의 등락 요약」과 같은 기준: 가락시장 상 등급 */
    var latest = data.price_date || '';
    var pool = (data.items || []).filter(function (it) {
      if (it.market !== '가락시장' || it.grade !== '상') return false;
      if (latest && it.price_date && it.price_date !== latest) return false;
      return it.change_pct != null && isFinite(Number(it.change_pct)) && it.prev_price != null && it.price != null;
    });
    var down = null, up = null;
    for (var i = 0; i < pool.length; i++) {
      var p = Number(pool[i].change_pct);
      if (Math.round(p * 10) < 0 && (!down || p < Number(down.change_pct))) down = pool[i];
      if (Math.round(p * 10) > 0 && (!up || p > Number(up.change_pct))) up = pool[i];
    }
    return { latest: latest, prev: data.prev_date || '', down: down, up: up };
  }
  function pctAbs(it) { return Math.abs(Number(it.change_pct)).toFixed(1) + '%'; }
  function priceText(it) {
    return comma(it.prev_price) + ' → ' + comma(it.price) + '원 · ' + esc(it.unit || '');
  }

  function todayHTML() {
    var mk = S.mk, data = S.data;
    if (!mk && !data) {
      if (S.mkErr && S.dataErr && S.pending === 0) {
        return '<div class="ds-err"><img src="' + IMG.error + '" width="56" height="56" alt="" aria-hidden="true">' +
          '<p>지금 정보를 불러오지 못했어요.</p>' +
          '<button type="button" class="ds-retry" id="dsRetry">다시 불러오기</button></div>';
      }
      return '<p class="ds-loading" role="status">오늘 정보를 불러오는 중…</p>';
    }

    var now = kstNow();
    var dow = now.getDate() % 5;
    var out = '<p class="ds-date">' + (now.getMonth() + 1) + '월 ' + now.getDate() + '일 (' + WEEK[now.getDay()] + ') · ' + CYC[dow] + '장</p>';

    /* 1) 오일장 */
    if (mk) {
      var t = openToday(mk, now);
      var total = (mk.oil || []).length;
      if (t.list.length) {
        var reps = t.list.slice(0, 2).map(function (o) {
          return '<b>' + esc(o.name) + '</b>(' + esc([o.region, o.sub].filter(Boolean).join(' ')) + ')';
        });
        out += '<p class="ds-line"><span class="ds-badge">오일장</span> 오늘 열리는 오일장 <b>' + t.list.length + '곳</b> <span class="ds-dim">(전국 ' + total + '곳 중)</span> — 대표 ' + reps.join(', ') + '</p>';
      } else {
        out += '<p class="ds-line"><span class="ds-badge">오일장</span> 오늘은 ' + CYC[dow] + '장이 서는 날이 아니에요.</p>';
      }
    } else if (S.mkErr) {
      out += '<p class="ds-warn">오일장 정보를 불러오지 못했어요.</p>';
    }

    /* 2) 도매시세 — 가장 많이 내린 품목 1개, 오른 품목 1개 */
    if (data) {
      var pr = latestPrices(data);
      if (pr.down || pr.up) {
        out += '<p class="ds-line"><span class="ds-badge">시세</span> <span class="ds-dim">가락시장 상 등급 · ' + md(pr.latest) + ' 기준 (전일 ' + md(pr.prev) + ' 대비)</span></p>';
        if (pr.down) {
          out += '<p class="ds-line ds-move"><span class="ds-tag ds-down">하락 1위</span> <b>' + esc(pr.down.name) + '</b> <span class="ds-down">▼ ' + pctAbs(pr.down) + '</span> <span class="ds-won">' + priceText(pr.down) + '</span></p>';
        }
        if (pr.up) {
          out += '<p class="ds-line ds-move"><span class="ds-tag ds-up">상승 1위</span> <b>' + esc(pr.up.name) + '</b> <span class="ds-up">▲ ' + pctAbs(pr.up) + '</span> <span class="ds-won">' + priceText(pr.up) + '</span></p>';
        }
      } else {
        out += '<p class="ds-line"><span class="ds-badge">시세</span> 가락시장 상 등급 ' + md(data.price_date || '') + ' 기준 등락 품목이 없어요.</p>';
      }
    } else if (S.dataErr) {
      out += '<p class="ds-warn">도매시세 정보를 불러오지 못했어요.</p>';
    }
    return out;
  }

  function renderToday() {
    if (!todayBody) return;
    todayBody.innerHTML = todayHTML();
  }
  function renderFoot() {
    if (!foot) return;
    var parts = ['데이터 기준일'];
    if (S.data && S.data.price_date) parts.push('도매시세 ' + String(S.data.price_date).replace(/-/g, '.'));
    if (S.mk && S.mk.oil_updated) parts.push('오일장 ' + S.mk.oil_updated);
    if (S.mk && S.mk.farmers_updated) parts.push('파머스마켓 ' + S.mk.farmers_updated);
    foot.textContent = parts.length > 1 ? parts.join(' · ') : '데이터 기준일 · 불러오는 중…';
  }

  /* ── 랜덤 뽑기 ── */
  function pickRandom() {
    var mk = S.mk, data = S.data;
    var types = [];
    if (mk && mk.oil && mk.oil.length) types.push('oil');
    if (mk && mk.farmers && mk.farmers.length) types.push('farm');
    if (data && data.varieties && data.varieties.length) types.push('variety');
    if (!types.length) return null;
    var type = types[Math.floor(Math.random() * types.length)];
    var list = type === 'oil' ? mk.oil : (type === 'farm' ? mk.farmers : data.varieties);
    var item = null, key = '', tries = 0;
    do {
      item = list[Math.floor(Math.random() * list.length)];
      key = type + ':' + (item.i != null ? item.i : item.id);
      tries++;
    } while (key === S.lastPick && list.length > 1 && tries < 8);
    S.lastPick = key;
    return { type: type, item: item };
  }
  function randomHTML(pick) {
    var tag = '', name = '', sub = '', desc = '', link = '';
    if (pick.type === 'oil') {
      var o = pick.item;
      tag = '오일장';
      name = o.name;
      sub = [o.region, o.sub, (o.days ? o.days + '장' : (o.cycle || ''))].filter(Boolean).join(' · ');
      desc = o.note ? o.note : (o.stores ? '점포 ' + comma(o.stores) + '곳' : (o.type || ''));
      link = URL_HOME + '?open=' + encodeURIComponent(String(o.i));
    } else if (pick.type === 'farm') {
      var f = pick.item;
      tag = '파머스마켓';
      name = f.name;
      sub = [f.area, f.schedule, f.hours].filter(Boolean).join(' · ');
      desc = String(f.features || '').split(/\s*\/\s*/)[0];
      link = URL_HOME + '?tab=fm&q=' + encodeURIComponent(f.name);
    } else {
      var v = pick.item;
      tag = '제철 도감';
      name = (v.emoji ? v.emoji + ' ' : '') + v.name;
      var vseason = String(v.season || '').split(/\s*·\s*/)[0].trim() || monthsLabel(v.months);
      sub = [v.group, vseason].filter(Boolean).join(' · ');
      desc = v.taste || v.sub || '';
      link = URL_MARKET + '?tab=catalog&q=' + encodeURIComponent(v.name);
    }
    return '<p class="ds-kicker">달씨가 골라 봤어요</p>' +
      '<p class="ds-result-tag">' + tag + '</p>' +
      '<p class="ds-result-name">' + esc(name) + '</p>' +
      (sub ? '<p class="ds-result-sub">' + esc(sub) + '</p>' : '') +
      (desc ? '<p class="ds-result-desc">' + esc(desc) + '</p>' : '') +
      '<a class="ds-go" id="dsResultGo" href="' + link + '">바로 보러 가기 →</a>';
  }
  function doRandom() {
    var pick = pickRandom();
    if (!pick) {
      result.hidden = false;
      result.innerHTML = '<div class="ds-err"><img src="' + IMG.error + '" width="56" height="56" alt="" aria-hidden="true">' +
        '<p>지금은 뽑을 자료를 불러오지 못했어요.</p></div>';
      return;
    }
    result.innerHTML = randomHTML(pick);
    result.hidden = false;
    try { result.scrollIntoView({ block: 'nearest', behavior: reduceMotion ? 'auto' : 'smooth' }); } catch (e) {}
  }

  var heroTimer = null, randomTimer = null;
  function resetHero() {
    if (!heroImg) return;
    heroImg.classList.remove('ds-orbit');
    heroImg.src = IMG.idle;
    heroImg.setAttribute('data-state', 'idle');
  }
  function spinHero() {
    if (!heroImg) return;
    if (heroTimer) clearTimeout(heroTimer);
    heroImg.src = IMG.spin;
    heroImg.setAttribute('data-state', 'spin');
    heroImg.classList.remove('ds-orbit');
    if (!reduceMotion) { void heroImg.offsetWidth; heroImg.classList.add('ds-orbit'); }
    heroTimer = setTimeout(resetHero, 1200);
  }
  function runRandom() {
    spinHero();
    if (randomTimer) clearTimeout(randomTimer);
    randomTimer = setTimeout(function () { randomTimer = null; doRandom(); }, reduceMotion ? 60 : 420);
  }

  /* ── 사용법 · 앱 설치 패널 ── */
  function toggleGuide(force) {
    S.guideOpen = force == null ? !S.guideOpen : !!force;
    guidePanel.hidden = !S.guideOpen;
    guideBtn.setAttribute('aria-expanded', S.guideOpen ? 'true' : 'false');
    if (S.guideOpen) {
      setTimeout(function () {
        try { guidePanel.scrollIntoView({ block: 'nearest', behavior: reduceMotion ? 'auto' : 'smooth' }); } catch (e) {}
      }, 30);
    }
  }

  /* ── 열기 / 닫기 ── */
  function openSheet() {
    if (S.open) return;
    if (window.__tsSearch && typeof window.__tsSearch.isOpen === 'function' && window.__tsSearch.isOpen()) {
      try { window.__tsSearch.close(true); } catch (e) {}
    }
    S.open = true;
    S.lastFocus = doc.activeElement;
    ov.hidden = false;
    root.classList.add('ds-open');
    renderToday();
    renderFoot();
    if (!S.mk) fetchMk();
    fetchData();
    try { closeBtn.focus({ preventScroll: true }); } catch (e) { try { closeBtn.focus(); } catch (e2) {} }
  }
  function closeSheet(skipFocus) {
    if (!S.open) return;
    S.open = false;
    ov.hidden = true;
    root.classList.remove('ds-open');
    if (!skipFocus) {
      var f = S.lastFocus || btn;
      if (f && f.focus) { try { f.focus({ preventScroll: true }); } catch (e) { try { f.focus(); } catch (e2) {} } }
    }
  }

  /* ── 헤더 달씨: 누르면 윙크/웃는 눈 중 1회 인사 + 시트 열림 ── */
  var greetIdx = 0, greetTimer = null, heroIdx = 0;
  function headerGreet() {
    if (!btnImg) return;
    var seq = [{ url: btnBase + 'eyes/05-wink.svg', state: 'wink' }, { url: btnBase + 'eyes/06-smile.svg', state: 'smile' }];
    var r = seq[greetIdx % seq.length];
    greetIdx = (greetIdx + 1) % seq.length;
    if (greetTimer) clearTimeout(greetTimer);
    btnImg.src = r.url;
    btnImg.setAttribute('data-state', r.state);
    greetTimer = setTimeout(function () {
      greetTimer = null;
      btnImg.src = btnBase + 'app-states/01-idle.svg';
      btnImg.setAttribute('data-state', 'idle');
    }, 1600);
  }
  if (btn) {
    btn.addEventListener('click', function () {
      headerGreet();
      openSheet();
    });
  }

  /* ── 시트 내부 이벤트 ── */
  closeBtn.addEventListener('click', function () { closeSheet(false); });
  heroBtn.addEventListener('click', function () {
    if (!heroImg) return;
    if (heroTimer) clearTimeout(heroTimer);
    var seq = [
      { url: IMG.wink, state: 'wink' }, { url: IMG.smile, state: 'smile' }, { url: IMG.spin, state: 'spin' }
    ];
    var r = seq[heroIdx % seq.length];
    heroIdx = (heroIdx + 1) % seq.length;
    heroImg.src = r.url;
    heroImg.setAttribute('data-state', r.state);
    heroImg.classList.remove('ds-orbit');
    if (r.state === 'spin' && !reduceMotion) { void heroImg.offsetWidth; heroImg.classList.add('ds-orbit'); }
    heroTimer = setTimeout(resetHero, r.state === 'spin' ? 900 : 1100);
  });
  randomBtn.addEventListener('click', function () {
    if (S.pending > 0 && !S.mk && !S.data) { whenReady(runRandom); return; }
    runRandom();
  });
  guideBtn.addEventListener('click', function () { toggleGuide(); });

  ov.addEventListener('click', function (ev) {
    if (ev.target === ov) { closeSheet(false); return; }
    var t = ev.target;
    if (!t || !t.closest) return;
    if (t.closest('.ds-retry')) {
      if (!S.mk) fetchMk();
      if (!S.data) fetchData();
      renderToday();
    }
  });
  doc.addEventListener('keydown', function (ev) {
    if (ev.key === 'Escape' && S.open) {
      ev.preventDefault();
      ev.stopPropagation();
      closeSheet(false);
    }
  }, true);
  ov.addEventListener('keydown', function (ev) {
    if (ev.key !== 'Tab' || !S.open) return;
    var f = [].slice.call(sheet.querySelectorAll('button, a[href], [tabindex]:not([tabindex="-1"])')).filter(function (el) {
      return !el.disabled && !el.hidden && el.offsetParent !== null;
    });
    if (!f.length) return;
    var first = f[0], last = f[f.length - 1];
    if (ev.shiftKey && doc.activeElement === first) { ev.preventDefault(); last.focus(); }
    else if (!ev.shiftKey && doc.activeElement === last) { ev.preventDefault(); first.focus(); }
  });

  /* 검색 버튼을 누르면 열려 있던 달씨 시트를 닫는다 */
  var searchBtn = doc.getElementById('siteSearchBtn');
  if (searchBtn) searchBtn.addEventListener('click', function () { if (S.open) closeSheet(true); });

  /* 가벼운 사전 로드 (헤더 인사·시트 반응용) */
  setTimeout(function () {
    [DALSEE + 'eyes/05-wink.svg', DALSEE + 'eyes/06-smile.svg', DALSEE + 'moods/08-spin.svg', DALSEE + 'app-states/09-error.svg']
      .forEach(function (u) { var pre = new Image(); pre.src = u; });
  }, 400);

  /* 외부에서 상태 확인용 (dalsee-qa.js 가 같은 자료를 읽도록 최소 API 노출) */
  window.__tsDalsee = {
    open: openSheet, close: closeSheet, isOpen: function () { return S.open; },
    base: { home: URL_HOME, market: URL_MARKET },
    getState: function () {
      return { mk: S.mk, data: S.data, mkErr: S.mkErr, dataErr: S.dataErr, pending: S.pending, mkLoading: S.mkLoading, dataLoading: S.dataLoading };
    },
    ensure: function () {
      if (!S.mk && !S.mkLoading) fetchMk();
      if (!S.data && !S.dataLoading) fetchData();
    },
    whenReady: whenReady,
    kstNow: kstNow
  };

  /* '달씨에게 물어보기' 모듈(assets/dalsee-qa.js)을 HTML 변경 없이 자동 로드 + 캐시 버스팅 */
  (function loadQaScript() {
    if (doc.getElementById('dsQaScript')) return;
    var sc = doc.createElement('script');
    sc.id = 'dsQaScript';
    sc.src = BASE_PATH + 'assets/dalsee-qa.js?v=20261226';
    sc.async = true;
    (doc.head || doc.documentElement).appendChild(sc);
  })();
})();
