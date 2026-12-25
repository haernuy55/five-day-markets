/* 뿌리소반 · 통합 검색 (정적 클라이언트 전용)
   - 오일장 · 파머스마켓: assets/search-markets.json
   - 도매 시세 · 제철 도감 · 수산·축산: market/data.json (매번 새로 불러와 아침 갱신을 그대로 반영)
   - 추가 백엔드 없음. 실패한 자료는 건너뛰고 나머지만 보여 준다. */
(function () {
  'use strict';
  if (window.__tsUnifiedSearch) return;
  window.__tsUnifiedSearch = true;

  var doc = document;
  var root = doc.documentElement;
  var reduceMotion = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  /* ── 경로: GitHub Pages(/five-day-markets/)와 로컬 서버 모두에서 같은 상대 규칙 ── */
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

  var PAGE = (doc.getElementById('mklist') && doc.querySelector('.tabbar')) ? 'home'
    : doc.getElementById('board') ? 'market'
    : doc.querySelector('.hub') ? 'link' : 'other';

  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }
  function norm(v) {
    return String(v == null ? '' : v).toLowerCase().replace(/\s+/g, '');
  }
  function tokens(q) {
    return String(q == null ? '' : q).toLowerCase().trim().split(/\s+/).filter(Boolean).map(norm);
  }
  function won(n) { return Number(n).toLocaleString('ko-KR'); }
  function pctText(pct) {
    if (pct == null || isNaN(Number(pct))) return '—';
    var r = Math.round(Number(pct) * 10) / 10;
    if (r === 0) return '— 보합';
    return (r > 0 ? '▲ ' : '▼ ') + Math.abs(r).toFixed(1) + '%';
  }
  function monthsLabel(months) {
    var arr = (months || []).filter(function (m) { return m >= 1 && m <= 12; }).slice().sort(function (a, b) { return a - b; });
    if (!arr.length) return '';
    if (arr.length >= 12) return '연중';
    var runs = [], s = arr[0], prev = arr[0];
    for (var i = 1; i < arr.length; i++) {
      if (arr[i] === prev + 1) { prev = arr[i]; continue; }
      runs.push([s, prev]); s = arr[i]; prev = arr[i];
    }
    runs.push([s, prev]);
    return runs.map(function (r) { return r[0] === r[1] ? r[0] + '월' : r[0] + '~' + r[1] + '월'; }).join('·');
  }

  /* ── CSS ── */
  var CSS = [
    'html.us-open,html.us-open body{overflow:hidden}',
    '.us-ov{position:fixed;inset:0;z-index:120;background:rgba(24,21,16,.42);display:flex;justify-content:center;align-items:flex-start}',
    '.us-ov[hidden],.us-ov [hidden]{display:none!important}',
    '.us-sheet{width:100%;max-width:760px;height:100%;max-height:100dvh;background:var(--site-bg,#F7F5F0);color:var(--site-ink,#2F2A24);display:flex;flex-direction:column;box-shadow:0 12px 40px rgba(0,0,0,.16);overflow:hidden}',
    '@media (min-width:700px){.us-sheet{height:auto;max-height:84vh;margin-top:6vh;border:1px solid var(--site-line,#E7E1D5);border-radius:18px}}',
    '@media (prefers-reduced-motion: no-preference){.us-ov:not([hidden]) .us-sheet{animation:us-in .2s ease}@keyframes us-in{from{opacity:.4;transform:translateY(10px)}to{opacity:1;transform:none}}}',
    '.us-head{display:flex;align-items:center;gap:8px;padding:10px 12px;border-bottom:1px solid var(--site-line,#E7E1D5);background:var(--site-bg,#F7F5F0);flex:none}',
    '.us-ico{font-size:17px;flex:none}',
    '.us-input{flex:1;min-width:0;height:44px;border:1px solid var(--site-line,#E7E1D5);border-radius:12px;background:var(--site-paper2,#FBFAF6);color:var(--site-ink,#2F2A24);font-family:inherit;font-size:16px;font-weight:600;padding:0 12px;outline:none;-webkit-appearance:none;appearance:none}',
    '.us-input::placeholder{color:var(--site-muted,#8A8172);font-weight:500;font-size:15px}',
    '.us-input:focus{border-color:var(--site-active,#8C4A32);box-shadow:0 0 0 2px var(--site-wash,#F4EAE3)}',
    '.us-input::-webkit-search-cancel-button{-webkit-appearance:none;display:none}',
    '.us-clear{flex:none;width:34px;height:34px;border-radius:50%;border:1px solid var(--site-line,#E7E1D5);background:var(--site-paper2,#FBFAF6);color:var(--site-muted,#8A8172);font-size:18px;line-height:1;display:flex;align-items:center;justify-content:center}',
    '.us-close{flex:none;height:38px;padding:0 4px 0 6px;border:0;background:none;color:var(--site-muted,#8A8172);font-family:inherit;font-size:14px;font-weight:700}',
    '.us-body{flex:1;min-height:0;overflow-y:auto;-webkit-overflow-scrolling:touch;overscroll-behavior:contain;padding:14px 14px 28px}',
    '.us-intro-t{font-size:15px;font-weight:800;color:var(--site-ink,#2F2A24);margin:2px 0 10px}',
    '.us-chips{display:flex;flex-wrap:wrap;gap:8px}',
    '.us-chip{height:38px;padding:0 14px;border:1px solid var(--site-line,#E7E1D5);border-radius:999px;background:var(--site-paper2,#FBFAF6);color:var(--site-ink,#2F2A24);font-family:inherit;font-size:15px;font-weight:700}',
    '.us-chip:active{background:var(--site-wash,#F4EAE3)}',
    '.us-counts{margin:12px 2px 0;font-size:13px;line-height:1.65;color:var(--site-muted,#8A8172);word-break:keep-all}',
    '.us-note{margin:0 0 12px;padding:9px 12px;border:1px dashed var(--site-line,#E7E1D5);border-radius:10px;font-size:13px;line-height:1.55;color:var(--site-muted,#8A8172);background:var(--site-paper2,#FBFAF6)}',
    '.us-group{margin:0 0 18px}',
    '.us-gh{display:flex;align-items:baseline;justify-content:space-between;gap:8px;margin:0 2px 7px;font-size:14.5px;font-weight:800;color:var(--site-ink,#2F2A24)}',
    '.us-gh .us-gn{font-size:12.5px;font-weight:700;color:var(--site-muted,#8A8172)}',
    '.us-list{display:flex;flex-direction:column;gap:6px}',
    '.us-item{display:block;width:100%;text-align:left;border:1px solid var(--site-line,#E7E1D5);border-radius:12px;background:var(--site-paper2,#FBFAF6);padding:10px 12px;color:var(--site-ink,#2F2A24);font-family:inherit;cursor:pointer}',
    '.us-item:active{background:var(--site-wash,#F4EAE3)}',
    '.us-item-t{display:block;font-size:16px;font-weight:800;line-height:1.4;letter-spacing:-.02em}',
    '.us-item-s{display:block;margin-top:2px;font-size:13.5px;line-height:1.5;color:var(--site-muted,#8A8172);word-break:keep-all}',
    '.us-item-tag{display:inline-block;margin-left:6px;padding:1px 7px;border-radius:6px;border:1px solid var(--site-line,#E7E1D5);font-size:12px;font-weight:700;color:var(--site-muted,#8A8172);vertical-align:2px;letter-spacing:0}',
    '.us-empty{padding:26px 6px 10px;text-align:center}',
    '.us-empty b{display:block;font-size:16px;color:var(--site-ink,#2F2A24);margin-bottom:6px;word-break:break-all}',
    '.us-empty span{display:block;font-size:14px;color:var(--site-muted,#8A8172);margin-bottom:16px}',
    '.us-empty .us-chips{justify-content:center}',
    '.us-hit{box-shadow:0 0 0 2px var(--site-active,#8C4A32)!important;scroll-margin-top:calc(var(--sitenav-h,0px) + var(--filterh,0px) + 14px)}',
    '.us-intro-head{display:flex;align-items:center;gap:8px;margin:2px 0 10px}',
    '.us-intro-head .us-intro-t{margin:0}',
    '.us-dalsee{flex:none;display:block;width:52px;height:52px}',
    '.us-empty .us-dalsee{width:72px;height:72px;margin:0 auto 10px}',
    '@media (prefers-reduced-motion: reduce){.us-item,.us-chip,.us-input{transition:none}}'
  ].join('\n');

  var styleEl = doc.createElement('style');
  styleEl.id = 'us-style';
  styleEl.textContent = CSS;
  doc.head.appendChild(styleEl);

  /* ── 검색 버튼: 헤더 우측 원형 아이콘(#siteSearchBtn)에 연결 (페이지에 딱 1개) ── */
  var trigger = doc.getElementById('siteSearchBtn');
  if (!trigger) {
    var siteHead = doc.querySelector('.site-head');
    if (siteHead) {
      trigger = doc.createElement('button');
      trigger.type = 'button';
      trigger.id = 'siteSearchBtn';
      trigger.className = 'site-search-btn';
      trigger.setAttribute('aria-label', '전체 통합 검색');
      trigger.innerHTML = '<span aria-hidden="true">🔍</span>';
      var dalseeBtn = siteHead.querySelector('#dalseeBtn');
      siteHead.insertBefore(trigger, dalseeBtn || null);
    }
  }

  /* ── 오버레이 DOM ── */
  var ov = doc.createElement('div');
  ov.className = 'us-ov';
  ov.id = 'usOv';
  ov.hidden = true;
  ov.innerHTML =
    '<div class="us-sheet" role="dialog" aria-modal="true" aria-label="통합 검색">' +
      '<div class="us-head">' +
        '<span class="us-ico" aria-hidden="true">🔍</span>' +
        '<input id="usInput" class="us-input" type="search" inputmode="search" enterkeyhint="search" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="장터·시세·도감·수산 검색" aria-label="통합 검색어">' +
        '<button type="button" class="us-clear" id="usClear" aria-label="검색어 지우기" hidden>×</button>' +
        '<button type="button" class="us-close" id="usClose" aria-label="검색 닫기">닫기</button>' +
      '</div>' +
      '<div class="us-body" id="usBody"></div>' +
    '</div>';
  doc.body.appendChild(ov);

  var input = ov.querySelector('#usInput');
  var bodyEl = ov.querySelector('#usBody');
  var clearBtn = ov.querySelector('#usClear');
  var closeBtn = ov.querySelector('#usClose');

  var S = {
    open: false, mk: null, data: null,
    mkLoading: false, mkErr: false, dataLoading: false, dataErr: false,
    prep: null, prepMk: undefined, prepData: undefined,
    lastFocus: null
  };

  /* ── 자료 불러오기 ── */
  function fetchJSON(url, cacheMode) {
    return fetch(url, { cache: cacheMode || 'default' }).then(function (res) {
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return res.json();
    });
  }
  function ensureSources() {
    if (!S.mk && !S.mkLoading) {
      S.mkLoading = true;
      S.mkErr = false;
      fetchJSON(SRC_MARKETS, 'default').then(function (j) {
        S.mk = j; S.mkLoading = false;
        if (S.open) render();
      }).catch(function () {
        S.mkLoading = false; S.mkErr = true;
        if (S.open) render();
      });
    }
    if (!S.dataLoading) {
      S.dataLoading = true;
      fetchJSON(SRC_DATA, 'no-store').then(function (j) {
        S.data = j; S.dataLoading = false; S.dataErr = false;
        if (S.open) render();
      }).catch(function () {
        S.dataLoading = false;
        if (!S.data) S.dataErr = true;   /* 이전에 받아 둔 값이 있으면 그대로 쓴다 */
        if (S.open) render();
      });
    }
  }

  function buildPrep() {
    var out = { oil: [], farm: [], items: [], vars: [], kamis: [] };
    if (S.mk) {
      out.oil = (S.mk.oil || []).map(function (o) {
        return { r: o, n: norm(o.name), h: norm([o.name, o.region, o.sido, o.sub, o.addr, o.days, o.cycle, o.note || '', o.type || ''].join(' ')) };
      });
      out.farm = (S.mk.farmers || []).map(function (f) {
        return { r: f, n: norm(f.name), h: norm([f.name, f.region, f.area, f.place, f.schedule, f.hours, f.features || '', f.note || ''].join(' ')) };
      });
    }
    if (S.data) {
      out.items = (S.data.items || []).map(function (it) {
        return { r: it, n: norm(it.name), h: norm([it.name, it.category, it.market, it.grade, it.unit, it.variety_note || ''].join(' ')) };
      });
      out.vars = (S.data.varieties || []).map(function (v) {
        var extra = (v.vars || []).map(function (x) { return (x.name || '') + ' ' + (x.desc || ''); }).join(' ');
        return { r: v, n: norm(v.name), h: norm([v.name, v.sub, v.group, v.season, v.region, v.taste, extra].join(' ')) };
      });
      var k = S.data.kamis;
      if (k) {
        [['seafood_retail', '수산물 소매'], ['seafood_wholesale', '수산물 도매'], ['livestock_retail', '축산물 소매']].forEach(function (m) {
          (k[m[0]] || []).forEach(function (row) {
            out.kamis.push({ r: row, mode: m[0], modeLabel: m[1], n: norm(row.name), h: norm([row.name, row.variety, row.grade, row.unit, m[1]].join(' ')) });
          });
        });
      }
    }
    return out;
  }
  function getPrep() {
    if (!S.prep || S.prepMk !== S.mk || S.prepData !== S.data) {
      S.prep = buildPrep(); S.prepMk = S.mk; S.prepData = S.data;
    }
    return S.prep;
  }

  function matchScore(qt, item, nameOnlyForSingle) {
    if (!qt.length) return 0;
    var n = item.n, h = item.h;
    for (var i = 0; i < qt.length; i++) {
      var t = qt[i];
      var single = nameOnlyForSingle && t.length === 1;
      var ok = n.indexOf(t) >= 0 || (!single && h.indexOf(t) >= 0);
      if (!ok) return 0;
    }
    var full = qt.join('');
    if (n === full) return 100;
    if (n.indexOf(full) === 0) return 80;
    if (n.indexOf(full) >= 0) return 60;
    var allName = true;
    for (var j = 0; j < qt.length; j++) if (n.indexOf(qt[j]) < 0) { allName = false; break; }
    if (allName) return 50;
    if (n.indexOf(qt[0]) >= 0) return 40;
    return 30;
  }
  function pick(list, qt, nameOnlyForSingle) {
    var out = [];
    for (var i = 0; i < list.length; i++) {
      var sc = matchScore(qt, list[i], nameOnlyForSingle);
      if (sc > 0) out.push({ item: list[i], sc: sc, i: i });
    }
    out.sort(function (a, b) { return (b.sc - a.sc) || (a.i - b.i); });
    return out.map(function (x) { return x.item; });
  }

  /* ── 결과 HTML ── */
  var CHIPS = ['딸기', '감귤', '무', '방어', '닭', '언양', '모란', '마르쉐'];
  function chipsHTML() {
    return '<div class="us-chips">' + CHIPS.map(function (c) {
      return '<button type="button" class="us-chip" data-q="' + esc(c) + '">' + esc(c) + '</button>';
    }).join('') + '</div>';
  }
  function countsHTML() {
    var mk = S.mk, d = S.data;
    var oil = mk ? (mk.oil || []).length : '–';
    var farm = mk ? (mk.farmers || []).length : '–';
    var items = d ? (d.items || []).length : '–';
    var vars = d ? (d.varieties || []).length : '–';
    var kamis = '–';
    if (d && d.kamis) {
      kamis = ((d.kamis.seafood_retail || []).length + (d.kamis.seafood_wholesale || []).length + (d.kamis.livestock_retail || []).length);
    }
    var waiting = (S.mkLoading || S.dataLoading) && (!S.mk || !S.data);
    return '<p class="us-counts">검색할 수 있어요 — 오일장 <b>' + oil + '</b>곳 · 파머스마켓 <b>' + farm + '</b>곳 · 도매 시세 <b>' + items + '</b>품목 · 제철 도감 <b>' + vars + '</b>종 · 수산·축산 시세 <b>' + kamis + '</b>표' + (waiting ? ' · <span>자료를 불러오는 중…</span>' : '') + '</p>';
  }
  function noticesHTML() {
    var out = '';
    if (S.mkErr) out += '<p class="us-note">오일장·파머스마켓 목록을 불러오지 못했어요. 잠시 뒤 다시 열어 주세요.</p>';
    if (S.dataErr && !S.data) out += '<p class="us-note">도매 시세·제철 도감·수산·축산 자료를 불러오지 못했어요. 시장 검색은 그대로 쓸 수 있어요.</p>';
    return out;
  }
  function introHTML() {
    return noticesHTML() +
      '<div class="us-intro-head"><img class="us-dalsee" src="' + DALSEE + 'app-states/05-search.svg" width="52" height="52" alt="" aria-hidden="true"><p class="us-intro-t">무엇을 찾으세요?</p></div>' + chipsHTML() + countsHTML() +
      '<p class="us-counts">장터 이름·지역·장날로 찾거나, 과일·채소·수산·축산 시세와 제철 도감을 함께 찾아요.</p>';
  }
  function groupHTML(icon, title, total, listHTML, more) {
    if (!total) return '';
    return '<section class="us-group"><h3 class="us-gh"><span>' + icon + ' ' + esc(title) + '</span><span class="us-gn">' + total + '건</span></h3>' +
      '<div class="us-list">' + listHTML + '</div>' + (more ? '<p class="us-counts">' + more + '</p>' : '') + '</section>';
  }
  function itemHTML(attrs, name, tag, sub) {
    return '<button type="button" class="us-item" ' + attrs + '>' +
      '<span class="us-item-t">' + esc(name) + (tag ? '<span class="us-item-tag">' + esc(tag) + '</span>' : '') + '</span>' +
      (sub ? '<span class="us-item-s">' + esc(sub) + '</span>' : '') + '</button>';
  }

  var LIMITS = { oil: 8, farm: 8, item: 10, vars: 10, kamis: 12 };

  function resultsHTML(qRaw) {
    var qt = tokens(qRaw);
    var prep = getPrep();
    var out = noticesHTML();

    /* 1. 오일장 */
    var oil = pick(prep.oil, qt, false);
    var oilShown = oil.slice(0, LIMITS.oil);
    out += groupHTML('🏮', '오일장', oil.length, oilShown.map(function (x) {
      var o = x.r;
      var sub = [o.region, o.sub, (o.cycle ? o.cycle + '장' : (o.days ? o.days + '일' : '')), o.addr].filter(Boolean).join(' · ');
      return itemHTML('data-t="oil" data-i="' + o.i + '" data-n="' + esc(o.name) + '"', o.name, (o.feat ? '대표' : '') || (o.days ? o.days : ''), sub);
    }).join(''), oil.length > oilShown.length ? ('전체 ' + oil.length + '곳 중 ' + oilShown.length + '곳만 보여요. 검색어를 좁혀 보세요.') : '');

    /* 2. 파머스마켓 */
    var farm = pick(prep.farm, qt, false);
    var farmShown = farm.slice(0, LIMITS.farm);
    out += groupHTML('🌾', '파머스마켓', farm.length, farmShown.map(function (x) {
      var f = x.r;
      var sub = [f.area, f.schedule, f.hours].filter(Boolean).join(' · ');
      return itemHTML('data-t="farm" data-i="' + f.i + '" data-n="' + esc(f.name) + '"', f.name, f.schedule || '', sub);
    }).join(''), '');

    /* 3. 도매 시세 */
    var items = pick(prep.items, qt, false);
    var itemsShown = items.slice(0, LIMITS.item);
    out += groupHTML('🥬', '도매 시세', items.length, itemsShown.map(function (x) {
      var it = x.r;
      var tab = it.category === '국산 과일' ? 'produce' : (it.category === '국산 채소' ? 'veg' : 'all');
      var grade = it.grade ? it.grade + ' · ' : '';
      var sub = [it.category, grade + it.unit, won(it.price) + '원', pctText(it.change_pct), '기준일 ' + (it.price_date || S.data.price_date || ''), '출처 ' + it.market].filter(Boolean).join(' · ');
      return itemHTML('data-t="item" data-tab="' + tab + '" data-i="' + esc(it.id) + '" data-n="' + esc(it.name) + '"', it.name, it.market, sub);
    }).join(''), items.length > itemsShown.length ? ('전체 ' + items.length + '건 중 ' + itemsShown.length + '건만 보여요.') : '');

    /* 4. 제철 도감 */
    var vars = pick(prep.vars, qt, true);
    var varsShown = vars.slice(0, LIMITS.vars);
    out += groupHTML('📖', '제철 도감', vars.length, varsShown.map(function (x) {
      var v = x.r;
      var ml = monthsLabel(v.months);
      var sub = [ml, v.sub, v.taste].filter(Boolean).join(' · ');
      return itemHTML('data-t="var" data-tab="catalog" data-i="' + esc(v.id) + '" data-n="' + esc(v.name) + '"', (v.emoji ? v.emoji + ' ' : '') + v.name, v.group || '', sub);
    }).join(''), vars.length > varsShown.length ? ('전체 ' + vars.length + '종 중 ' + varsShown.length + '종만 보여요.') : '');

    /* 5. 수산·축산 시세 (KAMIS) */
    var kamis = pick(prep.kamis, qt, false);
    var kamisShown = kamis.slice(0, LIMITS.kamis);
    var survey = (S.data && S.data.kamis && S.data.kamis.survey_date) || '';
    out += groupHTML('🐟', '수산·축산 시세', kamis.length, kamisShown.map(function (x) {
      var row = x.r;
      var g = String(row.grade || '').trim();
      var variety = (row.variety || '') + (g && g !== '-' && g !== row.variety ? ' · ' + g : '');
      var pct = null;
      if (row.prev_avg_price != null && Number(row.prev_avg_price) !== 0) {
        pct = (Number(row.avg_price) - Number(row.prev_avg_price)) / Number(row.prev_avg_price) * 100;
      }
      var sub = [variety, row.unit_sz + row.unit, won(Math.round(row.avg_price)) + '원', pctText(pct), '조사일 ' + survey, 'KAMIS ' + x.modeLabel].filter(Boolean).join(' · ');
      return itemHTML('data-t="kamis" data-tab="kamis" data-mode="' + x.mode + '" data-i="' + esc(row.item_cd) + '" data-n="' + esc(row.name) + '"', row.name, x.modeLabel, sub);
    }).join(''), kamis.length > kamisShown.length ? ('전체 ' + kamis.length + '표 중 ' + kamisShown.length + '표만 보여요. 검색어를 좁혀 보세요.') : '');

    if (!oil.length && !farm.length && !items.length && !vars.length && !kamis.length) {
      return out + '<div class="us-empty"><img class="us-dalsee" src="' + DALSEE + 'app-states/08-empty.svg" width="72" height="72" alt="" aria-hidden="true"><b>‘' + esc(qRaw.trim()) + '’에 맞는 결과가 없어요</b><span>검색어를 바꾸거나 아래 추천어를 눌러 보세요</span>' + chipsHTML() + '</div>';
    }
    if (S.dataLoading && !S.data) {
      out += '<p class="us-counts">도매 시세·제철 도감·수산·축산 자료를 불러오는 중…</p>';
    }
    return out;
  }

  function render() {
    var q = input.value || '';
    clearBtn.hidden = !q;
    if (!tokens(q).length) {
      bodyEl.innerHTML = introHTML();
      return;
    }
    bodyEl.innerHTML = resultsHTML(q);
    /* 결과가 갱신되면 맨 위부터 보이도록 */
    bodyEl.scrollTop = 0;
  }

  /* ── 열기 / 닫기 ── */
  function openOverlay() {
    if (S.open) return;
    S.open = true;
    S.lastFocus = doc.activeElement;
    ov.hidden = false;
    root.classList.add('us-open');
    render();
    try { input.focus({ preventScroll: true }); } catch (e) { input.focus(); }
    setTimeout(function () {
      if (!S.open) return;
      if (doc.activeElement !== input) { try { input.focus({ preventScroll: true }); } catch (e2) { input.focus(); } }
      try { input.setSelectionRange(input.value.length, input.value.length); } catch (e3) {}
    }, 40);
    ensureSources();
  }
  function closeOverlay(skipFocus) {
    if (!S.open) return;
    S.open = false;
    ov.hidden = true;
    root.classList.remove('us-open');
    if (!skipFocus) {
      var f = S.lastFocus;
      if (f && f.focus) { try { f.focus({ preventScroll: true }); } catch (e) { try { f.focus(); } catch (e2) {} } }
    }
  }
  function setQuery(q) {
    input.value = q;
    render();
    try { input.focus({ preventScroll: true }); } catch (e) {}
    try { input.setSelectionRange(input.value.length, input.value.length); } catch (e2) {}
  }

  /* ── 이동: 결과를 누르면 알맞은 페이지·탭으로 ── */
  function navigate(el) {
    var t = el.getAttribute('data-t');
    var n = el.getAttribute('data-n') || '';
    var url = '';
    if (t === 'oil') {
      url = URL_HOME + '?open=' + encodeURIComponent(el.getAttribute('data-i') || '0');
    } else if (t === 'farm') {
      url = URL_HOME + '?tab=fm&q=' + encodeURIComponent(n);
    } else if (t === 'item') {
      url = URL_MARKET + '?tab=' + encodeURIComponent(el.getAttribute('data-tab') || 'all') + '&q=' + encodeURIComponent(n);
    } else if (t === 'var') {
      url = URL_MARKET + '?tab=catalog&q=' + encodeURIComponent(n);
    } else if (t === 'kamis') {
      url = URL_MARKET + '?tab=kamis&q=' + encodeURIComponent(n) + '&mode=' + encodeURIComponent(el.getAttribute('data-mode') || '');
    }
    if (!url) return;
    closeOverlay(true);
    location.href = url;
  }

  /* ── 이벤트 ── */
  if (trigger) trigger.addEventListener('click', openOverlay);
  closeBtn.addEventListener('click', function () { closeOverlay(false); });
  clearBtn.addEventListener('click', function () { setQuery(''); });
  input.addEventListener('input', function () { render(); });
  input.addEventListener('keydown', function (ev) {
    if (ev.key === 'Enter') {
      var first = bodyEl.querySelector('.us-item');
      if (first) { ev.preventDefault(); navigate(first); }
    }
  });
  ov.addEventListener('click', function (ev) {
    if (ev.target === ov) { closeOverlay(false); return; }
    if (!ev.target || !ev.target.closest) return;
    var chip = ev.target.closest('.us-chip');
    if (chip) { setQuery(chip.getAttribute('data-q') || ''); return; }
    var it = ev.target.closest('.us-item');
    if (it) { navigate(it); return; }
  });
  doc.addEventListener('keydown', function (ev) {
    if (ev.key === 'Escape' && S.open) {
      ev.preventDefault();
      ev.stopPropagation();
      closeOverlay(false);
    }
  }, true);

  /* ── 딥링크: 결과를 눌러 넘어온 페이지에서 그 항목을 펼치고 표시 ── */
  function qparams() {
    var o = {};
    try {
      new URLSearchParams(location.search).forEach(function (v, k) { o[k] = v; });
    } catch (e) {}
    return o;
  }
  function later(fn, ms) { return setTimeout(fn, ms == null ? 0 : ms); }
  function highlight(el) {
    if (!el) return;
    el.classList.add('us-hit');
    later(function () { el.classList.remove('us-hit'); }, 2600);
    later(function () {
      try { el.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'center' }); }
      catch (e) { try { el.scrollIntoView(); } catch (e2) {} }
    }, 80);
  }
  function waitFor(find, done, timeout) {
    var t0 = Date.now();
    (function tick() {
      var el = null;
      try { el = find(); } catch (e) {}
      if (el) { done(el); return; }
      if (Date.now() - t0 > (timeout || 7000)) { done(null); return; }
      later(tick, 90);
    })();
  }

  function homeDeepLink() {
    var p = qparams();
    if (p.open == null && p.q == null && p.tab == null) return;
    function tab(v) { var b = doc.querySelector('.tab[data-view="' + v + '"]'); if (b) b.click(); }
    function findSec() {
      var fs = doc.getElementById('findSec');
      if (fs) { try { fs.scrollIntoView(); } catch (e) { try { fs.scrollIntoView(); } catch (e2) {} } }
    }
    if (p.open != null && /^\d+$/.test(p.open)) {
      tab('home');
      later(function () {
        var el = doc.getElementById('mk-' + p.open);
        if (!el) return;
        var body = el.querySelector('.mk-d');
        if (body && body.hidden) {
          var h = el.querySelector('.mk-h');
          if (h) h.click(); else body.hidden = false;
        }
        highlight(el);
      }, 70);
      return;
    }
    if (p.tab === 'fm' || p.tab === 'farmers') {
      tab('fm');
      if (p.q) {
        later(function () {
          var qn = norm(p.q);
          var cards = [].slice.call(doc.querySelectorAll('#fmlist .fmc'));
          var hit = null;
          for (var i = 0; i < cards.length; i++) {
            var h = cards[i].querySelector('h3');
            if (h && norm(h.textContent).indexOf(qn) >= 0) { hit = cards[i]; break; }
          }
          if (hit) highlight(hit);
        }, 90);
      }
      return;
    }
    if (p.q != null || p.tab === 'find') {
      /* 전국 379곳 찾기는 오일장 화면(#findSec) 안으로 이동됨 */
      tab('home');
      var fq = doc.getElementById('fq');
      if (fq && p.q != null) {
        later(function () {
          fq.value = p.q;
          try { fq.dispatchEvent(new Event('input', { bubbles: true })); } catch (e) { fq.dispatchEvent(new Event('input')); }
          later(function () {
            var first = doc.querySelector('#mklist .mk:not([hidden])');
            if (first) highlight(first); else findSec();
          }, 70);
        }, 40);
      } else {
        later(findSec, 40);
      }
    }
  }

  function findMarketCard(filter, qn) {
    var sel, nameSel;
    if (filter === 'study' || filter === 'catalog') { sel = '#board .vcard'; nameSel = '.card-name'; }
    else if (filter === 'kamis') { sel = '#board .kcard'; }
    else { sel = '#board .card:not(.vcard)'; nameSel = '.card-name'; }
    var cards = [].slice.call(doc.querySelectorAll(sel));
    var contains = null;
    for (var i = 0; i < cards.length; i++) {
      var key = '';
      if (filter === 'kamis') key = norm(cards[i].getAttribute('data-kname'));
      else {
        var nm = cards[i].querySelector(nameSel);
        key = norm(nm ? nm.textContent : '');
      }
      if (key === qn) return cards[i];
      if (!contains && key.indexOf(qn) >= 0) contains = cards[i];
    }
    return contains;
  }

  function marketDeepLink() {
    var p = qparams();
    if (p.tab == null && p.q == null) return;
    var map = {
      produce: '국산 과일', fruit: '국산 과일', '국산 과일': '국산 과일',
      veg: '국산 채소', vegetable: '국산 채소', '국산 채소': '국산 채소',
      catalog: 'study', study: 'study', kamis: 'kamis', all: 'all'
    };
    var filter = map[p.tab || ''] || 'all';
    if (window.__rsMarket && typeof window.__rsMarket.setFilter === 'function') {
      /* 품종공부(catalog)는 시세 필터 칩이 아니라 상단 탭으로 연다 */
      window.__rsMarket.setFilter(filter, { keepUrl: true });
    } else {
      var pill = doc.querySelector('.filters .pill[data-filter="' + filter + '"]');
      if (!pill && filter === 'study') { var ct = doc.querySelector('.site-tab[data-stab="catalog"]'); if (ct) ct.click(); }
      else { if (!pill) pill = doc.querySelector('.filters .pill[data-filter="all"]'); if (pill) pill.click(); }
    }
    var rawQ = p.q || '';
    if (!rawQ) return;

    waitFor(function () {
      if (filter === 'study') return doc.querySelector('#board .vcard');
      if (filter === 'kamis') return doc.querySelector('#board .kcard');
      return doc.querySelector('#board .card, #board .kcard, #board .state:not(:empty)');
    }, function () {
      later(function () { applyMarketTarget(filter, rawQ, p.mode || ''); }, 100);
    }, 8000);
  }

  function applyMarketTarget(filter, rawQ, mode) {
    var qn = norm(rawQ);
    if (filter === 'kamis') {
      /* 원하는 구분(수산물 소매·도매·축산물 소매)을 먼저 고른 뒤 품목 카드 찾기 */
      var modeBtn = mode ? doc.querySelector('#board [data-km="' + mode + '"]') : null;
      if (modeBtn) modeBtn.click();
      var hit = findMarketCard('kamis', qn);
      if (!hit) {
        var btns = [].slice.call(doc.querySelectorAll('#board [data-km]'));
        for (var i = 0; i < btns.length && !hit; i++) {
          if (btns[i] === modeBtn) continue;
          btns[i].click();
          hit = findMarketCard('kamis', qn);
        }
      }
      if (!hit) {
        /* 제철 수산물 예고 티켓에서 이름 찾기 */
        var tickets = [].slice.call(doc.querySelectorAll('#board [data-sea]'));
        for (var k = 0; k < tickets.length; k++) {
          var nm = tickets[k].querySelector('.nm');
          if (nm && norm(nm.textContent).indexOf(qn) >= 0) { hit = tickets[k]; break; }
        }
      }
      if (hit) highlight(hit);
      return;
    }
    if (filter === 'study') {
      var vhit = findMarketCard('study', qn);
      if (!vhit) {
        var allMonth = doc.querySelector('#board [data-sm="0"]');
        if (allMonth) { allMonth.click(); vhit = findMarketCard('study', qn); }
      }
      if (!vhit) {
        var gpills = [].slice.call(doc.querySelectorAll('#board [data-sg]'));
        for (var j = 0; j < gpills.length && !vhit; j++) {
          if (norm(gpills[j].textContent).indexOf('전체') >= 0) continue;
          gpills[j].click();
          vhit = findMarketCard('study', qn);
        }
      }
      if (vhit) highlight(vhit);
      return;
    }
    var card = findMarketCard(filter, qn);
    if (!card && filter !== 'all') {
      var allPill = doc.querySelector('.filters .pill[data-filter="all"]');
      if (allPill) { allPill.click(); card = findMarketCard('all', qn); }
    }
    if (card) highlight(card);
  }

  /* ── 시작 ── */
  function boot() {
    if (PAGE === 'home') homeDeepLink();
    else if (PAGE === 'market') marketDeepLink();
  }
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', boot);
  else boot();

  /* 외부에서 열기/닫기 확인용 */
  window.__tsSearch = { open: openOverlay, close: closeOverlay, isOpen: function () { return S.open; } };
})();
