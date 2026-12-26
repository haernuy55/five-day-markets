/* 뿌리소반 · 달씨에게 물어보기 1단계 (장부 기반 · 외부 전송 0 · API 키 0 · localStorage 저장 0)
   - assets/dalsee-sheet.js 가 시트 안 #dsQa 구역을 만들고 이 파일을 동적으로 불러온다(?v= 캐시 버스팅).
   - 읽는 자료: assets/search-markets.json (oil 379곳 · farmers 8곳 · oil_updated · farmers_updated)와
     market/data.json (items 19표 · varieties 40종 · kamis 수산·축산 조사표) 뿐이다.
   - 가격 신호는 market/index.html 의 computePriceSignal 과 같은 규칙(당일 제외 직전 10 유효 거래일 중앙값 ±10%).
   - 대화 기록은 메모리(최근 6말풍선)에만 둔다. 새로고침·외부 저장 없음. */
(function () {
  'use strict';
  if (window.__tsDalseeQa) return;
  var api = window.__tsDalsee;
  if (!api || typeof api.getState !== 'function') return;

  var qa = document.getElementById('dsQa');
  var chipsEl = document.getElementById('dsQaChips');
  var formEl = document.getElementById('dsQaForm');
  var inputEl = document.getElementById('dsQaInput');
  var sendEl = document.getElementById('dsQaSend');
  var logEl = document.getElementById('dsQaLog');
  if (!qa || !chipsEl || !formEl || !inputEl || !logEl) return;
  window.__tsDalseeQa = true;

  var reduceMotion = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  var BASE = api.base || {};
  var URL_HOME = BASE.home || './';
  var URL_MARKET = BASE.market || 'market/';
  var WEEK = ['일', '월', '화', '수', '목', '금', '토'];
  var CYC = { 0: '5·10', 1: '1·6', 2: '2·7', 3: '3·8', 4: '4·9' };
  var DEFAULT_CHIPS = ['오늘 열리는 장터', '최근보다 싼 제철 과채', '감귤 고르는 법', '12월 수산 제철'];
  var MAX_BUBBLES = 6;

  /* ── 공통 도우미 ── */
  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }
  function comma(n) {
    var x = Math.round(Number(n));
    if (!isFinite(x)) return '';
    return String(x).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }
  function pad2(n) { return n < 10 ? '0' + n : '' + n; }
  function md(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ''));
    return m ? m[2] + '.' + m[3] : String(iso || '');
  }
  function dotDate(iso) { return String(iso || '').slice(0, 10).replace(/-/g, '.'); }
  function signedPct(v) {
    var r = Math.round(Number(v) * 10) / 10;
    if (r === 0) return '0.0%';
    return (r > 0 ? '+' : '-') + Math.abs(r).toFixed(1) + '%';
  }
  function addDays(d, n) { return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n); }
  function shortDate(d) { return pad2(d.getMonth() + 1) + '.' + pad2(d.getDate()); }
  function shortSido(s) {
    var m = { '경기도': '경기', '경상북도': '경북', '경상남도': '경남', '전남광주통합특별시': '전남·광주', '전북특별자치도': '전북', '충청남도': '충남', '충청북도': '충북', '강원특별자치도': '강원', '제주특별자치도': '제주', '울산광역시': '울산', '대구광역시': '대구', '인천광역시': '인천', '대전광역시': '대전' };
    return m[String(s || '')] || String(s || '');
  }
  function dateWithWd(d) { return (d.getMonth() + 1) + '월 ' + d.getDate() + '일 (' + WEEK[d.getDay()] + ')'; }

  /* ── 품목 사전 (정적 별칭 표) ──
     boundaryRe: 낱글자(배·무·파·굴·김·조기)가 다른 낱말 안에서 잘못 잡히지 않게 앞뒤를 막는다. */
  function boundaryRe(word) {
    var p = '은|는|이|가|을|를|의|도|만|에|에서|야|요|값|시세|가격|얼마|한|좀|랑|하고|이랑|이요|인가요|줄|만';
    return new RegExp('(?:^|[^가-힣])(' + word + '(?:' + p + ')?)(?=[\\s?.!,~]|$)');
  }
  var CONCEPTS = [
    /* 도매시세(가락·구리) + 제철 도감 (13종) */
    { key: '감귤', label: '감귤', produce: '감귤', variety: '감귤', emoji: '🍊', aliases: ['감귤', '귤'] },
    { key: '딸기', label: '딸기', produce: '딸기', variety: '딸기', emoji: '🍓', aliases: ['딸기'] },
    { key: '사과', label: '사과', produce: '사과', variety: '사과', emoji: '🍎', aliases: ['사과'] },
    { key: '배', label: '배', produce: '배', variety: '배', emoji: '🍐', re: boundaryRe('배') },
    { key: '단감', label: '단감', produce: '단감', variety: '단감', emoji: '🍊', aliases: ['단감'] },
    { key: '샤인머스캣', label: '샤인머스캣', produce: '샤인머스캣', variety: '샤인머스캣', emoji: '🍇', aliases: ['샤인머스캣', '샤인머스켓', '샤인', '포도'] },
    { key: '배추', label: '배추', produce: '배추', variety: '배추', emoji: '🥬', aliases: ['배추'] },
    { key: '무', label: '무', produce: '무', variety: '무', emoji: '🥬', aliases: ['무우', '월동무', '다발무', '열무'], re: boundaryRe('무') },
    { key: '시금치', label: '시금치', produce: '시금치', variety: '시금치', emoji: '🌿', aliases: ['시금치', '섬초', '포항초'] },
    { key: '봄동', label: '봄동', produce: '봄동', variety: '봄동', emoji: '🥬', aliases: ['봄동'] },
    { key: '대파', label: '대파', produce: '대파', variety: '대파', emoji: '🌱', aliases: ['대파', '쪽파', '깐쪽파', '실파'], re: boundaryRe('파') },
    { key: '애호박', label: '애호박', produce: '애호박', variety: '애호박', emoji: '🥒', aliases: ['애호박', '호박'] },
    { key: '오이', label: '오이', produce: '오이', variety: '오이', emoji: '🥒', aliases: ['오이', '다다기', '취청'] },
    /* 수산 도감 (KAMIS 조사표에 있는 이름 + 없는 이름) */
    { key: '방어', label: '방어', variety: '방어', emoji: '🐟', aliases: ['방어'] },
    { key: '굴', label: '굴', variety: '굴', kamis: '굴', emoji: '🦪', aliases: ['생굴'], re: boundaryRe('굴') },
    { key: '꼬막', label: '꼬막', variety: '꼬막', emoji: '🐚', aliases: ['꼬막'] },
    { key: '조기', label: '조기', variety: '참조기·굴비', kamis: '조기', emoji: '🐟', aliases: ['참조기', '굴비'], re: boundaryRe('조기') },
    { key: '과메기', label: '과메기', variety: '과메기', emoji: '🐟', aliases: ['과메기'] },
    { key: '가리비', label: '가리비', variety: '홍가리비', kamis: '가리비', emoji: '🐚', aliases: ['홍가리비', '가리비'] },
    { key: '삼치', label: '삼치', variety: '삼치', kamis: '삼치', emoji: '🐟', aliases: ['삼치'] },
    { key: '물메기', label: '물메기', variety: '물메기', emoji: '🐟', aliases: ['물메기'] },
    { key: '고등어', label: '고등어', variety: '고등어', kamis: '고등어', emoji: '🐟', aliases: ['고등어'] },
    { key: '바지락', label: '바지락', variety: '바지락', emoji: '🐚', aliases: ['바지락'] },
    /* 수입 과채 도감 (17종) */
    { key: '수입 포도', label: '수입 포도', variety: '수입 포도', emoji: '🍇', aliases: ['수입 포도', '수입포도'] },
    { key: '오렌지', label: '오렌지', variety: '오렌지', emoji: '🍊', aliases: ['오렌지'] },
    { key: '바나나', label: '바나나', variety: '바나나', emoji: '🍌', aliases: ['바나나'] },
    { key: '망고', label: '망고', variety: '망고', emoji: '🥭', aliases: ['망고'] },
    { key: '골드파인애플', label: '골드파인애플', variety: '골드파인애플', emoji: '🍍', aliases: ['골드파인애플'] },
    { key: '파인애플', label: '파인애플', variety: '파인애플', emoji: '🍍', aliases: ['파인애플'] },
    { key: '아보카도', label: '아보카도', variety: '아보카도', emoji: '🥑', aliases: ['아보카도'] },
    { key: '자몽', label: '자몽', variety: '자몽', emoji: '🍊', aliases: ['자몽'] },
    { key: '석류', label: '석류', variety: '석류', emoji: '🍎', aliases: ['석류'] },
    { key: '양상추', label: '양상추', variety: '양상추', emoji: '🥬', aliases: ['양상추'] },
    { key: '브로콜리', label: '브로콜리', variety: '브로콜리', emoji: '🥦', aliases: ['브로콜리'] },
    { key: '양파', label: '양파', variety: '양파', emoji: '🧅', aliases: ['양파'] },
    { key: '당근', label: '당근', variety: '당근', emoji: '🥕', aliases: ['당근'] },
    { key: '양배추', label: '양배추', variety: '양배추', emoji: '🥬', aliases: ['양배추'] },
    { key: '단호박', label: '단호박', variety: '단호박', emoji: '🎃', aliases: ['단호박'] },
    { key: '생표고', label: '생표고', variety: '생표고', emoji: '🍄', aliases: ['생표고', '표고버섯', '표고'] },
    { key: '마늘쫑', label: '마늘쫑', variety: '마늘쫑', emoji: '🌱', aliases: ['마늘쫑', '마늘종'] },
    /* KAMIS 수산 조사표만 있는 품목 */
    { key: '꽁치', label: '꽁치', kamis: '꽁치', emoji: '🐟', aliases: ['꽁치'] },
    { key: '갈치', label: '갈치', kamis: '갈치', emoji: '🐟', aliases: ['갈치'] },
    { key: '명태', label: '명태', kamis: '명태', emoji: '🐟', aliases: ['명태', '동태'] },
    { key: '물오징어', label: '물오징어', kamis: '물오징어', emoji: '🦑', aliases: ['물오징어', '오징어'] },
    { key: '마른오징어', label: '마른오징어', kamis: '마른오징어', emoji: '🦑', aliases: ['마른오징어', '건오징어'] },
    { key: '마른멸치', label: '마른멸치', kamis: '마른멸치', emoji: '🐟', aliases: ['마른멸치', '멸치'] },
    { key: '멸치액젓', label: '멸치액젓', kamis: '멸치액젓', emoji: '🧂', aliases: ['멸치액젓'] },
    { key: '마른미역', label: '마른미역', kamis: '마른미역', emoji: '🌿', aliases: ['마른미역', '미역'] },
    { key: '김', label: '김', kamis: '김', emoji: '🌿', re: boundaryRe('김') },
    { key: '건다시마', label: '다시마', kamis: '건다시마', emoji: '🌿', aliases: ['건다시마', '다시마'] },
    { key: '새우젓', label: '새우젓', kamis: '새우젓', emoji: '🧂', aliases: ['새우젓'] },
    { key: '새우', label: '새우', kamis: '새우', emoji: '🦐', aliases: ['새우'] },
    { key: '전복', label: '전복', kamis: '전복', emoji: '🐚', aliases: ['전복'] },
    { key: '꽃게', label: '꽃게', kamis: '꽃게', emoji: '🦀', aliases: ['꽃게'] },
    { key: '홍합', label: '홍합', kamis: '홍합', emoji: '🐚', aliases: ['홍합'] },
    { key: '천일염', label: '천일염', kamis: '천일염', emoji: '🧂', aliases: ['천일염'] },
    /* KAMIS 축산 조사표 */
    { key: '소', label: '소고기', kamis: '소', emoji: '🥩', aliases: ['소고기', '쇠고기', '한우'] },
    { key: '돼지', label: '돼지고기', kamis: '돼지', emoji: '🥩', aliases: ['돼지고기', '돼지', '삼겹살', '목살', '목심', '앞다리', '돼지갈비'] },
    { key: '수입 소고기', label: '수입 소고기', kamis: '수입 소고기', emoji: '🥩', aliases: ['수입 소고기', '수입소고기', '미국산 소고기', '호주산 소고기'] },
    { key: '수입 돼지고기', label: '수입 돼지고기', kamis: '수입 돼지고기', emoji: '🥩', aliases: ['수입 돼지고기', '수입돼지고기', '수입 삼겹살', '수입삼겹살'] },
    { key: '닭', label: '닭', kamis: '닭', emoji: '🍗', aliases: ['닭고기', '닭', '치킨', '육계', '토종닭'] },
    { key: '계란', label: '계란', kamis: '계란', emoji: '🥚', aliases: ['계란', '달걀'] },
    { key: '우유', label: '우유', kamis: '우유', emoji: '🥛', aliases: ['우유'] }
  ];

  function findConcept(t) {
    var best = null;
    function consider(c, idx, len) {
      if (len < 2) return;
      if (idx < 0) return;
      if (!best || idx < best.idx || (idx === best.idx && len > best.len)) best = { c: c, idx: idx, len: len };
    }
    for (var i = 0; i < CONCEPTS.length; i++) {
      var c = CONCEPTS[i];
      var al = c.aliases || [];
      for (var j = 0; j < al.length; j++) {
        var at = t.indexOf(al[j]);
        if (at >= 0) consider(c, at, al[j].length);
      }
      if (c.re) {
        var m = c.re.exec(t);
        if (m && m[1]) {
          var g = m[1];
          var start = m.index + (m[0].length - m[0].replace(/^[^가-힣]+/, '').length);
          consider(c, start, g.length);
        }
      }
    }
    return best ? best.c : null;
  }

  /* ── 자료 접근 ── */
  function buildVarietyMap(varieties) {
    var map = {};
    (varieties || []).forEach(function (v) { if (v && v.name && !map[v.name]) map[v.name] = v; });
    return map;
  }
  function varietyOf(concept, data) {
    if (!concept || !concept.variety || !data) return null;
    var vs = data.varieties || [];
    for (var i = 0; i < vs.length; i++) if (vs[i].name === concept.variety) return vs[i];
    return null;
  }
  function produceItemsOf(concept, data) {
    if (!concept || !concept.produce || !data) return [];
    return (data.items || []).filter(function (it) { return it.name === concept.produce; });
  }
  var KAMIS_MODES = [
    { key: 'seafood_retail', label: '수산물 소매' },
    { key: 'seafood_wholesale', label: '수산물 도매(중도매)' },
    { key: 'livestock_retail', label: '축산물 소매' }
  ];
  function kamisRowsFor(concept, data) {
    if (!concept || !data || !data.kamis) return null;
    var qn = concept.kamis || concept.variety || concept.label;
    if (!qn) return null;
    for (var i = 0; i < KAMIS_MODES.length; i++) {
      var key = KAMIS_MODES[i].key;
      var rows = (data.kamis[key] || []).filter(function (r) { return r.name === qn; });
      if (rows.length) return { mode: KAMIS_MODES[i], rows: rows };
    }
    return null;
  }

  /* ── 가격 신호: market/index.html 의 computePriceSignal 과 같은 규칙 ── */
  function medianOf(nums) {
    var a = nums.slice().sort(function (x, y) { return x - y; });
    var k = a.length;
    if (!k) return null;
    return k % 2 ? a[(k - 1) / 2] : (a[k / 2 - 1] + a[k / 2]) / 2;
  }
  function computePriceSignal(item, varietyMap, fallbackDate) {
    item = item || {};
    var cur = String(item.price_date || fallbackDate || '');
    var P = Number(item.price);
    var prev = [];
    var series = item.series || [];
    for (var i = 0; i < series.length; i++) {
      var p = series[i];
      if (!p || p.length < 2) continue;
      if (String(p[0]) === cur) continue;
      var v = Number(p[1]);
      if (!(v > 0)) continue;
      prev.push([String(p[0]), v]);
    }
    prev.sort(function (a, b) { return a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0; });
    prev = prev.slice(-10);
    var n = prev.length;
    var map = varietyMap || {};
    var vari = Object.prototype.hasOwnProperty.call(map, item.name) ? map[item.name] : null;
    var m = /^(\d{4})-(\d{2})/.exec(cur);
    var month = m ? parseInt(m[2], 10) : ((api.kstNow && api.kstNow().getMonth() + 1) || (new Date().getMonth() + 1));
    var season = null;
    if (vari && Object.prototype.toString.call(vari.months) === '[object Array]') season = vari.months.indexOf(month) >= 0 ? 'in' : 'off';
    var sig = { status: 'insufficient', label: '비교 자료 부족', n: n, median: null, diffPct: null, season: season, variety: vari, month: month };
    if (!(P > 0) || n < 7) return sig;
    var med = medianOf(prev.map(function (q) { return q[1]; }));
    var diff = (P / med - 1) * 100;
    sig.median = med;
    sig.diffPct = diff;
    if (diff <= -10) { sig.status = 'low'; sig.label = '최근 같은 조건보다 낮아요'; }
    else if (diff > 10) { sig.status = 'high'; sig.label = '최근 같은 조건보다 높아요'; }
    else { sig.status = 'similar'; sig.label = '최근 같은 조건과 비슷해요'; }
    return sig;
  }
  function sigTag(sig) {
    var cls = sig.status === 'low' ? 'ds-qa-low' : sig.status === 'high' ? 'ds-qa-high' : sig.status === 'similar' ? 'ds-qa-same' : 'ds-qa-na';
    return '<span class="ds-qa-tag ' + cls + '">' + esc(sig.label) + '</span>';
  }
  function sigEvidence(sig) {
    if (sig.status === 'insufficient') return '유효 거래일 ' + sig.n + '건 · 최소 7거래일 필요';
    return '직전 ' + sig.n + '거래일 중앙값 ' + comma(Math.round(sig.median)) + '원 대비 ' + signedPct(sig.diffPct);
  }

  /* ── 딥링크 (기존 unified-search.js 딥링크 규칙과 동일) ── */
  function linkHomeCal() { return URL_HOME + '?view=cal'; }
  function linkHomeOpen(i) { return URL_HOME + '?open=' + encodeURIComponent(String(i)); }
  function linkHomeFarmers() { return URL_HOME + '?tab=fm'; }
  function linkMarketAll() { return URL_MARKET; }
  function linkCatalogTab() { return URL_MARKET + '?tab=catalog'; }
  function linkMarketCatalog(name) { return URL_MARKET + '?tab=catalog&q=' + encodeURIComponent(name); }
  function linkMarketPrice(name, category) {
    var tab = category === '국산 과일' ? 'produce' : (category === '국산 채소' ? 'veg' : 'all');
    return URL_MARKET + '?tab=' + tab + '&q=' + encodeURIComponent(name);
  }
  function linkMarketKamis(qname, mode) {
    return URL_MARKET + '?tab=kamis&q=' + encodeURIComponent(qname) + (mode ? '&mode=' + encodeURIComponent(mode) : '');
  }
  function linkMarketKamisTab() { return URL_MARKET + '?tab=kamis'; }

  /* ── 날짜·지역·이름 해석 ── */
  function oilDows(o) {
    var out = [], parts = String(o && o.days || '').split(/[^0-9]+/);
    for (var i = 0; i < parts.length; i++) {
      if (!parts[i]) continue;
      var m = parseInt(parts[i], 10) % 5;
      if (out.indexOf(m) < 0) out.push(m);
    }
    return out;
  }
  function parseDate(t, today) {
    function add(n) { return addDays(today, n); }
    if (/주말/.test(t)) {
      var wd = today.getDay(), dates = [];
      if (wd === 6) { dates = [add(0), add(1)]; }
      else if (wd === 0) { dates = [add(0)]; }
      else { var toSat = (6 - wd + 7) % 7; dates = [add(toSat), add(toSat + 1)]; }
      return { explicit: true, dates: dates, label: '주말', weekend: true };
    }
    if (/모레/.test(t)) return { explicit: true, dates: [add(2)], label: '모레' };
    if (/내일/.test(t)) return { explicit: true, dates: [add(1)], label: '내일' };
    if (/오늘/.test(t)) return { explicit: true, dates: [add(0)], label: '오늘' };
    if (/글피/.test(t)) return { explicit: true, dates: [add(3)], label: '글피' };
    var m = /(월|화|수|목|금|토|일)\s?요일|(월|화|수|목|금|토|일)욜/.exec(t);
    if (m) {
      var ch = m[1] || m[2];
      var want = '일월화수목금토'.indexOf(ch);
      var off = (want - today.getDay() + 7) % 7;
      return { explicit: true, dates: [add(off)], label: ch + '요일' };
    }
    return { explicit: false, dates: [add(0)], label: '오늘' };
  }
  function isGwangju(o) {
    return o && o.sido === '전남광주통합특별시' && /구$/.test(String(o.sub || ''));
  }
  var REGION_TESTS = [
    { label: '경북', re: /(경상북도|경북)/, oil: function (o) { return o.sido === '경상북도'; }, fm: function (f) { return /경상북도|경북|포항|경주|안동|구미|영주|김천|상주|문경/.test(fmHay(f)); } },
    { label: '경남', re: /(경상남도|경남)/, oil: function (o) { return o.sido === '경상남도'; }, fm: function (f) { return /경상남도|경남|창원|진주|김해|거창|통영/.test(fmHay(f)); } },
    { label: '전북', re: /(전라북도|전북)/, oil: function (o) { return o.sido === '전북특별자치도'; }, fm: function (f) { return /전라북도|전북|전주|군산|익산|완주/.test(fmHay(f)); } },
    { label: '전남', re: /(전라남도|전남)/, oil: function (o) { return o.sido === '전남광주통합특별시' && !isGwangju(o); }, fm: function (f) { return /전라남도|전남|순천|여수|목포|담양|나주|해남/.test(fmHay(f)); } },
    { label: '충북', re: /(충청북도|충북)/, oil: function (o) { return o.sido === '충청북도'; }, fm: function (f) { return /충청북도|충북|청주|충주|제천/.test(fmHay(f)); } },
    { label: '충남', re: /(충청남도|충남)/, oil: function (o) { return o.sido === '충청남도'; }, fm: function (f) { return /충청남도|충남|천안|당진|공주|보령|홍성|아산/.test(fmHay(f)); } },
    { label: '경기', re: /경기/, oil: function (o) { return o.sido === '경기도'; }, fm: function (f) { return /경기|양평|과천|수원|용인|성남/.test(fmHay(f)); } },
    { label: '강원', re: /(강원특별자치도|강원도|강원)/, oil: function (o) { return o.region === '강원'; }, fm: function (f) { return /강원|춘천|원주|강릉/.test(fmHay(f)); } },
    { label: '제주', re: /(제주특별자치도|제주도|제주)/, oil: function (o) { return o.region === '제주'; }, fm: function (f) { return /제주/.test(fmHay(f)); } },
    { label: '서울', re: /서울/, oil: function (o) { return /서울/.test(o.sido + ' ' + (o.addr || '')); }, fm: function (f) { return /서울/.test(fmHay(f)); } },
    { label: '부산', re: /부산/, oil: function (o) { return /부산/.test(o.sido + ' ' + (o.addr || '')); }, fm: function (f) { return /부산/.test(fmHay(f)); } },
    { label: '대구', re: /대구/, oil: function (o) { return o.sido === '대구광역시'; }, fm: function (f) { return /대구/.test(fmHay(f)); } },
    { label: '인천', re: /인천/, oil: function (o) { return /인천/.test(o.sido); }, fm: function (f) { return /인천/.test(fmHay(f)); } },
    { label: '대전', re: /대전/, oil: function (o) { return /대전/.test(o.sido); }, fm: function (f) { return /대전/.test(fmHay(f)); } },
    { label: '울산', re: /울산/, oil: function (o) { return o.sido === '울산광역시'; }, fm: function (f) { return /울산/.test(fmHay(f)); } },
    { label: '세종', re: /세종/, oil: function (o) { return /세종/.test(o.sido + ' ' + (o.addr || '')); }, fm: function (f) { return /세종/.test(fmHay(f)); } },
    { label: '광주', re: /광주/, oil: isGwangju, fm: function (f) { return /광주/.test(fmHay(f)); } },
    { label: '수도권', re: /수도권/, oil: function (o) { return o.region === '수도권'; }, fm: function (f) { return f.region === '수도권'; } },
    { label: '충청', re: /충청(도|권)?/, oil: function (o) { return o.region === '충청'; }, fm: function (f) { return /충청|충남|충북|당진|천안|청주|제천/.test(fmHay(f)); } },
    { label: '전라', re: /전라(도|권)?/, oil: function (o) { return o.region === '전라'; }, fm: function (f) { return /전라|전남|전북|광주/.test(fmHay(f)); } },
    { label: '경상', re: /(경상(도|권)?|영남)/, oil: function (o) { return o.region === '경상'; }, fm: function (f) { return /경상|경북|경남|대구|울산|부산/.test(fmHay(f)); } }
  ];
  var REGION_WORDS = ['수도권', '강원', '강원도', '충청', '충청도', '충청권', '전라', '전라도', '전라권', '경상', '경상도', '경상권', '영남', '제주', '제주도', '경기', '경기도', '경북', '경상북도', '경남', '경상남도', '전남', '전라남도', '전북', '전라북도', '충남', '충청남도', '충북', '충청북도', '서울', '부산', '대구', '인천', '광주', '대전', '울산', '세종'];
  function fmHay(f) { return [f.region, f.area, f.place, f.name].join(' '); }
  function parseRegion(t) {
    for (var i = 0; i < REGION_TESTS.length; i++) {
      if (REGION_TESTS[i].re.test(t)) return REGION_TESTS[i];
    }
    return null;
  }
  var TOKEN_STOP = {};
  // '경상북도'처럼 '도'가 떼어져 '경상북'이 남는 경우도 지역 낱말로 본다.
  REGION_WORDS = REGION_WORDS.concat(['경상북', '경상남', '전라북', '전라남', '충청북', '충청남']);
  ('오늘 내일 모레 글피 주말 이번 다음 장터 오일장 장날 5일장 열리는 열려 열어 열어요 어디 어디서 어디야 어디에 어디서는 서는 시장 장 언제 언제서 언제야 근처 추천 좀 알려줘 알려주세요 뭐 뭐가 있어 있나 있어요 어떤 데 곳 지역 파머스마켓 농부시장 파머스 마켓 오늘은 내일은 모레는 영업 하는 하는곳 해 해요 요 가 갈 볼 만한 시세 가격 얼마 얼마야 가요 같은 나 나요 거 건 것 수 그 이 저 오늘도 내일도 지금 이번주 다음주 저번 어느 몇일 며칠 무슨 날 장날이야 열리나요 서나요').split(/\s+/).forEach(function (w) { TOKEN_STOP[w] = 1; });
  function extractTokens(t) {
    return t.replace(/[?!.,~()"'\/]/g, ' ').split(/\s+/).map(function (w) {
      return w.replace(/(에서|으로|까지|부터|이고|이랑|하고|은|는|이|가|을|를|의|도|만|에|야|요|임|인가요|인지)$/, '').trim();
    }).filter(function (w) {
      return w.length >= 2 && !TOKEN_STOP[w] && !/^\d+$/.test(w) && REGION_WORDS.indexOf(w) < 0 && !/월$/.test(w) && !/요일$/.test(w);
    });
  }
  function matchOilByName(tokens, oil) {
    if (!tokens.length) return [];
    var out = [], seen = {};
    for (var i = 0; i < oil.length; i++) {
      var o = oil[i];
      var nm = String(o.name || ''), sub = String(o.sub || '');
      for (var j = 0; j < tokens.length; j++) {
        var tok = tokens[j];
        if (tok.length < 2) continue;
        if (nm.indexOf(tok) >= 0 || sub.indexOf(tok) >= 0) {
          if (!seen[o.i]) { seen[o.i] = 1; out.push(o); }
          break;
        }
      }
      if (out.length > 30) break;
    }
    return out;
  }

  /* ── 범위 밖 안내 ── */
  var RE_OOB = /(레시피|요리|반찬|조리법|만드는\s?법|만들기|만들어|해먹|먹는\s?법|맛집|식당|카페|날씨|기온|미세먼지|강수|뉴스|주식|주가|환율|비트코인|코인|부동산|로또|경기\s?결과|축구|야구)/;

  /* ── 응답 만들기 ── */
  function ln(html, cls) { return { html: html, cls: cls || '' }; }
  function answer(kind, lines, links, chips) { return { kind: kind, lines: lines || [], links: links || [], chips: chips || [] }; }

  function oobAnswer(t, concept, st) {
    var data = st && st.data;
    var lines = [ln('그 질문은 아직 뿌리소반 장부에 없어서 답하기 어려워요. 장터·시세·고르는 법·보관법·제철 중에서 물어봐 주세요!')];
    var chips = [];
    if (concept) {
      var hasP = produceItemsOf(concept, data).length > 0;
      var hasK = !!(kamisRowsFor(concept, data));
      var v = varietyOf(concept, data);
      var nm = concept.label;
      if (hasP || hasK) {
        chips.push({ label: nm + ' 시세', q: nm + ' 시세' });
        chips.push({ label: nm + ' 고르는 법', q: nm + ' 고르는 법' });
      } else if (v) {
        chips.push({ label: nm + ' 고르는 법', q: nm + ' 고르는 법' });
        chips.push({ label: nm + ' 제철', q: nm + ' 제철' });
      }
      if (chips.length) lines.push(ln('혹시 <b>' + esc(nm) + '</b>에 대해 궁금한 거라면 아래처럼 물어봐 주세요.', 'ds-qa-dim'));
    }
    if (!chips.length) {
      chips = [
        { label: '오늘 열리는 장터', q: '오늘 열리는 장터' },
        { label: '최근보다 싼 제철 과채', q: '최근보다 싼 제철 과채' }
      ];
    }
    return answer('oob', lines, [], chips.slice(0, 2));
  }

  function errorAnswer(msg) {
    return answer('error', [ln(esc(msg))], [], []);
  }

  /* 2) 도매 경락가·시장 비교 */
  function priceAnswer(concept, data) {
    var items = produceItemsOf(concept, data);
    items.sort(function (a, b) { return (a.market === '가락시장' ? 0 : 1) - (b.market === '가락시장' ? 0 : 1); });
    var vm = buildVarietyMap(data.varieties);
    var lines = [];
    lines.push(ln('📊 <b>' + esc(concept.label) + '</b> 도매 경락가 · ' + esc(md(data.price_date)) + ' 기준 (전일 ' + esc(md(data.prev_date)) + ' 대비)', 'ds-qa-h'));
    items.forEach(function (it) {
      var sig = computePriceSignal(it, vm, data.price_date);
      var pct = Number(it.change_pct);
      var cls = Math.round(pct * 10) > 0 ? 'ds-qa-up' : (Math.round(pct * 10) < 0 ? 'ds-qa-down' : '');
      lines.push(ln('<b>' + esc(it.market) + '</b> · ' + esc(it.grade) + ' · ' + esc(it.unit) + ' — <b>' + comma(it.price) + '원</b>' +
        (isFinite(pct) ? ' <span class="' + cls + '">' + signedPct(pct) + '</span>' : '') +
        ' · 최저 ' + comma(it.low) + '~최고 ' + comma(it.high) + '원', 'ds-qa-item'));
      lines.push(ln(sigTag(sig) + ' ' + esc(sigEvidence(sig)), 'ds-qa-sig'));
    });
    var g = items.filter(function (it) { return it.market === '가락시장'; })[0];
    if (g && g.variety_note) lines.push(ln(esc(g.variety_note), 'ds-qa-dim'));
    lines.push(ln('기준: 공영도매시장 경락가 · 가락시장 상 등급, 구리시장 전체 등급 · 품질·소매가와 다름', 'ds-qa-dim'));
    var links = [];
    if (items.length) links.push({ label: '가락·구리 시세 보기 →', href: linkMarketPrice(items[0].name, items[0].category) });
    var v = varietyOf(concept, data);
    if (v) links.push({ label: v.name + ' 도감 펼치기 →', href: linkMarketCatalog(v.name) });
    var chips = [];
    if (v) chips.push({ label: concept.label + ' 고르는 법', q: concept.label + ' 고르는 법' });
    chips.push({ label: '최근보다 싼 제철 과채', q: '최근보다 싼 제철 과채' });
    return answer('price', lines, links, chips.slice(0, 2));
  }

  function filterKamisRows(rows, t, concept) {
    var pick = null;
    function has(re) { return re.test(t); }
    if (concept.key === '돼지' || concept.key === '수입 돼지고기') {
      if (has(/삼겹살/)) pick = '삼겹살';
      else if (has(/목심|목살/)) pick = '목심';
      else if (has(/앞다리/)) pick = '앞다리';
      else if (has(/갈비/)) pick = '갈비';
    } else if (concept.key === '소') {
      if (has(/안심/)) pick = '안심';
      else if (has(/등심/)) pick = '등심';
      else if (has(/설도/)) pick = '설도';
      else if (has(/양지/)) pick = '양지';
      else if (has(/갈비/)) pick = '갈비';
    } else if (concept.key === '수입 소고기') {
      if (has(/미국/)) pick = '미국산';
      else if (has(/호주/)) pick = '호주산';
      else if (has(/갈비살/)) pick = '갈비살';
      else if (has(/갈비/)) pick = '갈비';
    } else if (concept.key === '닭') {
      if (has(/육계|생닭/)) pick = '육계(kg)';
      else if (has(/토종닭/)) pick = '토종닭17호';
    } else if (concept.key === '계란') {
      if (has(/30구/)) pick = 'XL30구';
      else if (has(/10구/)) pick = 'XL10구';
      if (has(/등급란/)) pick = '등급란';
      else if (has(/일반란/)) pick = '일반란';
    } else if (concept.key === '고등어') {
      var q = null;
      if (has(/국산/)) q = '국산';
      else if (has(/수입/)) q = '수입';
      if (has(/염장|간고등어/)) pick = '염장';
      else if (has(/냉장/)) pick = '냉장';
      else if (has(/냉동/)) pick = '냉동';
      if (q) { var f = rows.filter(function (r) { return String(r.variety).indexOf(q) >= 0; }); if (f.length) rows = f; }
    }
    if (pick) {
      var f2 = rows.filter(function (r) { return String(r.variety).indexOf(pick) >= 0 || String(r.grade).indexOf(pick) >= 0; });
      if (f2.length) return f2;
    }
    return rows;
  }

  /* 5) 수산·축산 참고 시세 (KAMIS) */
  function kamisAnswer(concept, data, t) {
    var kr = kamisRowsFor(concept, data);
    if (!kr) return noPriceAnswer(concept, data, t);
    var rows = filterKamisRows(kr.rows.slice(), t || '', concept);
    if (!rows.length) rows = kr.rows;
    var k = data.kamis;
    var emoji = concept.emoji || (kr.mode.key === 'livestock_retail' ? '🥩' : '🐟');
    var lines = [];
    lines.push(ln(emoji + ' <b>' + esc(concept.kamis || concept.label) + '</b> · KAMIS ' + esc(kr.mode.label) + ' 전국 평균 · ' + esc(dotDate(k.survey_date)) + ' 조사', 'ds-qa-h'));
    var show = rows.slice(0, 4);
    show.forEach(function (r) {
      var g = String(r.grade || '').trim();
      var label = r.variety + (g && g !== '-' && g !== r.variety ? ' · ' + g : '');
      var unit = String(r.unit_sz || '') + String(r.unit || '');
      lines.push(ln('<b>' + esc(label) + '</b> · ' + esc(unit) + ' — <b>' + comma(Math.round(r.avg_price)) + '원</b> · ' + esc(String(r.market_count)) + '개 시장 · ' + comma(r.min_price) + '~' + comma(r.max_price) + '원', 'ds-qa-item'));
    });
    if (rows.length > show.length) lines.push(ln('외 ' + (rows.length - show.length) + '개 품종·등급 더 있어요.', 'ds-qa-dim'));
    lines.push(ln('KAMIS 전국 평균 참고 · 품질·실구매가와 다름', 'ds-qa-dim'));
    var links = [{ label: '수산·축산 시세 보기 →', href: linkMarketKamis(kr.rows[0].name, kr.mode.key) }];
    var v = varietyOf(concept, data);
    if (v) links.push({ label: v.name + ' 도감 펼치기 →', href: linkMarketCatalog(v.name) });
    var chips = [];
    if (v) chips.push({ label: concept.label + ' 고르는 법', q: concept.label + ' 고르는 법' });
    chips.push({ label: '최근보다 싼 제철 과채', q: '최근보다 싼 제철 과채' });
    return answer('kamis', lines, links, chips.slice(0, 2));
  }

  function noPriceAnswer(concept, data, t) {
    var v = varietyOf(concept, data);
    var lines = [];
    var name = v ? v.name : concept.label;
    lines.push(ln(esc(name) + '은(는) 아직 도매시세 표·KAMIS 조사표에 없어서 가격을 보여드릴 수 없어요.', 'ds-qa-h'));
    if (v) {
      lines.push(ln('제철: ' + esc(v.season || ('도감 기준 ' + (v.months || []).join('·') + '월')) +
        (v.region ? ' · 산지: ' + esc(v.region) : '') + (v.taste ? ' · 맛: ' + esc(v.taste) : ''), 'ds-qa-item'));
      lines.push(ln('기준: 뿌리소반 제철 도감(유통 일반 정보) · 도매 경락가와 다름', 'ds-qa-dim'));
    }
    var links = [];
    if (v) links.push({ label: v.name + ' 도감 펼치기 →', href: linkMarketCatalog(v.name) });
    links.push({ label: '가락 시세 보기 →', href: linkMarketAll() });
    var chips = v ? [{ label: name + ' 고르는 법', q: name + ' 고르는 법' }, { label: '12월 수산 제철', q: '12월 수산 제철' }] : [{ label: '오늘 열리는 장터', q: '오늘 열리는 장터' }];
    return answer('noprice', lines, links, chips.slice(0, 2));
  }

  function guideMissingAnswer(concept, data) {
    var lines = [ln(esc(concept.label) + '은(는) 아직 뿌리소반 도감에 고르는 법·보관법이 없어요. 장터·다른 품목·제철 중에서 물어봐 주세요!', 'ds-qa-h')];
    var chips = [];
    if (kamisRowsFor(concept, data)) chips.push({ label: concept.label + ' 시세', q: concept.label + ' 시세' });
    chips.push({ label: '오늘 열리는 장터', q: '오늘 열리는 장터' });
    return answer('oob', lines, [], chips.slice(0, 2));
  }

  /* 4) 고르는 법 · 손질 · 보관 · 품종 차이 · 제철 */
  function priceRefLine(concept, data, vm) {
    var items = produceItemsOf(concept, data);
    if (items.length) {
      var it = items[0];
      var sig = computePriceSignal(it, vm, data.price_date);
      return '참고 시세: <b>' + esc(it.market + ' ' + it.grade + ' ' + it.unit) + ' ' + comma(it.price) + '원</b> (' + esc(md(it.price_date)) + ' 기준) · ' + esc(sig.label);
    }
    var kr = kamisRowsFor(concept, data);
    if (kr && kr.rows.length) {
      var r = kr.rows[0];
      var g = String(r.grade || '').trim();
      var lbl = r.variety + (g && g !== '-' && g !== r.variety ? ' · ' + g : '');
      return '참고 시세: KAMIS ' + esc(kr.mode.label) + ' ' + esc(lbl) + ' <b>' + comma(Math.round(r.avg_price)) + '원/' + esc(String(r.unit_sz || '') + String(r.unit || '')) + '</b> (' + esc(dotDate(data.kamis.survey_date)) + ' 조사)';
    }
    return '';
  }
  function guideAnswer(concept, data, facets) {
    var v = varietyOf(concept, data);
    if (!v) return guideMissingAnswer(concept, data);
    var vm = buildVarietyMap(data.varieties);
    var lines = [];
    lines.push(ln((v.emoji ? v.emoji + ' ' : '') + '<b>' + esc(v.name) + '</b>' + (v.sub ? ' <span class="ds-qa-subin">' + esc(v.sub) + '</span>' : ''), 'ds-qa-h'));
    if (facets.picks) {
      lines.push(ln('고르는 법', 'ds-qa-sub'));
      (v.picks || []).forEach(function (p) { lines.push(ln(esc(p), 'ds-qa-item')); });
    }
    if (facets.prep && v.prep) {
      lines.push(ln('손질', 'ds-qa-sub'));
      lines.push(ln(esc(v.prep)));
    }
    if (facets.storage && v.storage) {
      lines.push(ln('보관', 'ds-qa-sub'));
      lines.push(ln(esc(v.storage)));
    }
    if (facets.vars) {
      lines.push(ln('품종 차이', 'ds-qa-sub'));
      (v.vars || []).slice(0, 5).forEach(function (x) {
        lines.push(ln('<b>' + esc(x.name) + '</b> — ' + esc(x.desc || x.period || ''), 'ds-qa-item'));
      });
      var faqs = Object.prototype.toString.call(v.faq) === '[object Array]' ? v.faq : (v.faq ? [v.faq] : []);
      faqs.slice(0, 2).forEach(function (f) {
        if (f && f.q && f.a) {
          lines.push(ln(esc(f.q), 'ds-qa-sub'));
          lines.push(ln(esc(f.a)));
        }
      });
    }
    if (facets.season) {
      lines.push(ln('제철·산지', 'ds-qa-sub'));
      if (v.season) lines.push(ln('제철: ' + esc(v.season), 'ds-qa-item'));
      if (v.region) lines.push(ln('산지: ' + esc(v.region), 'ds-qa-item'));
      if (!v.season && !v.region) {
        if (v.origins && v.origins.length) {
          lines.push(ln('산지: ' + esc(v.origins.slice(0, 3).map(function (o) { return o.place + '(' + o.period + ')'; }).join(' · ')), 'ds-qa-item'));
        }
      }
      if (v.taste) lines.push(ln('맛: ' + esc(v.taste), 'ds-qa-item'));
      if (!v.season && v.months && v.months.length) lines.push(ln('도감 기준 제철: ' + esc(v.months.length >= 12 ? '연중' : v.months.join('·') + '월'), 'ds-qa-item'));
    }
    var ref = priceRefLine(concept, data, vm);
    if (ref) lines.push(ln(ref, 'ds-qa-ref'));
    var links = [{ label: v.name + ' 도감 펼치기 →', href: linkMarketCatalog(v.name) }];
    var hasP = produceItemsOf(concept, data).length > 0;
    var hasK = !!kamisRowsFor(concept, data);
    if (hasP) {
      var first = produceItemsOf(concept, data)[0];
      links.push({ label: concept.label + ' 시세 보기 →', href: linkMarketPrice(first.name, first.category) });
    } else if (hasK) {
      var kr = kamisRowsFor(concept, data);
      links.push({ label: '수산·축산 시세 보기 →', href: linkMarketKamis(kr.rows[0].name, kr.mode.key) });
    }
    var chips = [];
    if (hasP || hasK) chips.push({ label: concept.label + ' 시세', q: concept.label + ' 시세' });
    if (!facets.storage && v.storage) chips.push({ label: concept.label + ' 보관법', q: concept.label + ' 보관법' });
    if (!facets.picks && v.picks && v.picks.length) chips.push({ label: concept.label + ' 고르는 법', q: concept.label + ' 고르는 법' });
    if (!chips.length) chips.push({ label: '최근보다 싼 제철 과채', q: '최근보다 싼 제철 과채' });
    return answer('guide', lines, links, chips.slice(0, 2));
  }

  /* 3) 제철·하락률 추천 */
  function produceSignalRows(data, scope, vm) {
    var rows = [];
    (data.items || []).forEach(function (it) {
      if (it.market !== '가락시장' || it.grade !== '상') return;
      if (it.category !== '국산 과일' && it.category !== '국산 채소') return;
      if (scope && scope !== '전체' && it.category !== scope) return;
      var sig = computePriceSignal(it, vm, data.price_date);
      if (sig.season !== 'in') return;
      rows.push({ it: it, sig: sig });
    });
    var low = rows.filter(function (r) { return r.sig.status === 'low'; }).sort(function (a, b) { return a.sig.diffPct - b.sig.diffPct; });
    var high = rows.filter(function (r) { return r.sig.status === 'high'; }).sort(function (a, b) { return b.sig.diffPct - a.sig.diffPct; });
    return { all: rows, low: low, high: high };
  }
  function dropRankingAnswer(data, month, scope) {
    var vm = buildVarietyMap(data.varieties);
    var sg = produceSignalRows(data, scope, vm);
    var lowTop = sg.low.slice(0, 3);
    var scopeTxt = scope === '국산 과일' ? '국산 과일' : (scope === '국산 채소' ? '국산 채소' : '제철 과채');
    var lines = [];
    lines.push(ln('🍂 ' + month + '월 ' + esc(scopeTxt) + ' · 최근 중앙값 대비 하락률 TOP 3 (가격순 아님)', 'ds-qa-h'));
    if (lowTop.length) {
      lowTop.forEach(function (r) {
        lines.push(ln('<b>' + esc(r.it.name) + '</b> · ' + esc(r.it.grade + ' ' + r.it.unit) + ' · <b>' + comma(r.it.price) + '원</b> ' +
          sigTag(r.sig) + ' — ' + esc(sigEvidence(r.sig)), 'ds-qa-item'));
      });
    } else {
      lines.push(ln('지금 ' + esc(scopeTxt) + ' 중 최근 7~10거래일 중앙값보다 10% 이상 낮은 품목이 없어요.', 'ds-qa-item'));
    }
    var nset = {};
    sg.all.forEach(function (r) { if (r.sig.n) nset[r.sig.n] = 1; });
    var ns = Object.keys(nset).map(Number).sort(function (a, b) { return a - b; });
    var nTxt = ns.length ? (ns.length === 1 ? ns[0] + '거래일' : ns[0] + '~' + ns[ns.length - 1] + '거래일') : '7~10거래일';
    lines.push(ln('기준: 가락시장 상 등급 경락가(' + esc(data.price_date) + ') · 동일 품목·시장·등급·단위의 직전 ' + esc(nTxt) + ' 중앙값 대비 등락률 · 가격순 아님 · 품질·소매가 보장 아님', 'ds-qa-dim'));
    var links = [
      { label: '가락 시세 보기 →', href: linkMarketAll() },
      { label: '제철 도감 펼치기 →', href: linkCatalogTab() }
    ];
    var chips = [];
    if (lowTop.length) {
      chips.push({ label: lowTop[0].it.name + ' 시세', q: lowTop[0].it.name + ' 시세' });
      chips.push({ label: lowTop[0].it.name + ' 고르는 법', q: lowTop[0].it.name + ' 고르는 법' });
    } else {
      chips.push({ label: '제철 과채 뭐 있어?', q: '제철 과채 뭐 있어?' });
    }
    return answer('season', lines, links, chips.slice(0, 2));
  }
  function produceSeasonAnswer(data, month, scope) {
    var list = (data.varieties || []).filter(function (v) {
      if (v.kind !== 'domestic') return false;
      if (v.group !== '국산 과일' && v.group !== '국산 채소') return false;
      if (scope && scope !== '전체' && v.group !== scope) return false;
      return (v.months || []).indexOf(month) >= 0;
    });
    var fruit = list.filter(function (v) { return v.group === '국산 과일'; });
    var veg = list.filter(function (v) { return v.group === '국산 채소'; });
    var lines = [];
    lines.push(ln('🗓 ' + month + '월 제철 ' + (scope === '국산 과일' ? '국산 과일' : (scope === '국산 채소' ? '국산 채소' : '국산 과일·채소')) + ' 도감', 'ds-qa-h'));
    if (fruit.length) lines.push(ln('<b>과일</b>: ' + fruit.map(function (v) { return (v.emoji ? v.emoji + ' ' : '') + esc(v.name); }).join(' · '), 'ds-qa-item'));
    if (veg.length) lines.push(ln('<b>채소</b>: ' + veg.map(function (v) { return (v.emoji ? v.emoji + ' ' : '') + esc(v.name); }).join(' · '), 'ds-qa-item'));
    if (!list.length) lines.push(ln('도감에 ' + month + '월 제철로 표시된 국산 과일·채소가 없어요.', 'ds-qa-item'));
    lines.push(ln('기준: 뿌리소반 제철 도감(varieties.months) · 유통 일반 정보라 해마다 2~4주 차이', 'ds-qa-dim'));
    var links = [
      { label: '제철 도감 펼치기 →', href: linkCatalogTab() },
      { label: '가락 시세 보기 →', href: linkMarketAll() }
    ];
    var chips = [{ label: '최근보다 싼 제철 과채', q: '최근보다 싼 제철 과채' }];
    if (fruit.length) chips.push({ label: fruit[0].name + ' 고르는 법', q: fruit[0].name + ' 고르는 법' });
    return answer('season', lines, links, chips.slice(0, 2));
  }
  function parseMonth(t) {
    var m = /(\d{1,2})\s?월/.exec(t);
    if (m) { var n = parseInt(m[1], 10); if (n >= 1 && n <= 12) return n; }
    return null;
  }
  function seafoodSeasonAnswer(t, data, month, seafoodWord, livestockWord) {
    var wantSeafood = seafoodWord || !livestockWord;
    var wantLivestock = livestockWord || !seafoodWord;
    var lines = [];
    var links = [];
    var chips = [];
    var sea = [];
    if (wantSeafood) {
      sea = (data.varieties || []).filter(function (v) { return v.kind === 'seafood' && (v.months || []).indexOf(month) >= 0; });
      lines.push(ln('🌊 ' + month + '월 제철 수산물 도감 (' + sea.length + '종)', 'ds-qa-h'));
      if (sea.length) {
        lines.push(ln(sea.map(function (v) { return (v.emoji ? v.emoji + ' ' : '') + esc(v.name); }).join(' · '), 'ds-qa-item'));
      } else {
        lines.push(ln('도감에 ' + month + '월 제철로 표시된 수산물이 없어요.', 'ds-qa-item'));
      }
    }
    if (wantLivestock) {
      if (!wantSeafood) lines.push(ln('🥩 ' + month + '월 축산 제철', 'ds-qa-h'));
      lines.push(ln('🥩 축산물은 제철 도감 품목이 따로 없어요. KAMIS 축산물 소매 시세표에서 품목별 평균가를 확인할 수 있어요.', 'ds-qa-item'));
    }
    lines.push(ln('가격 비교는 데이터가 더 쌓이면 보여드릴게요. 수산·축산은 KAMIS 전국 평균(소매·중도매) 시세표만 참고해요.', 'ds-qa-dim'));
    links.push({ label: '수산·축산 시세 보기 →', href: linkMarketKamisTab() });
    links.push({ label: '제철 도감 펼치기 →', href: linkCatalogTab() });
    if (sea.length) {
      chips.push({ label: sea[0].name + ' 고르는 법', q: sea[0].name + ' 고르는 법' });
      if (sea[1]) chips.push({ label: sea[1].name + ' 고르는 법', q: sea[1].name + ' 고르는 법' });
    } else {
      chips.push({ label: '최근보다 싼 제철 과채', q: '최근보다 싼 제철 과채' });
    }
    return answer('season', lines, links, chips.slice(0, 2));
  }

  function priceGuideAnswer() {
    var lines = [
      ln('어느 품목 시세가 궁금해요? 품목명을 함께 물어봐 주세요.', 'ds-qa-h'),
      ln('예: <b>딸기 시세</b>, <b>감귤 얼마야?</b>, <b>최근보다 싼 제철 과채</b> — 지금은 제철 과채 도매 경락가(가락·구리)와 KAMIS 수산·축산 평균가를 볼 수 있어요.', 'ds-qa-item')
    ];
    var links = [{ label: '가락 시세 보기 →', href: linkMarketAll() }];
    var chips = [
      { label: '딸기 시세', q: '딸기 시세' },
      { label: '최근보다 싼 제철 과채', q: '최근보다 싼 제철 과채' }
    ];
    return answer('price', lines, links, chips);
  }

  /* 1) 장터 일정·지역 찾기 */
  function fmSeasonOK(f, d) {
    var s = String(f.schedule || '');
    var month = d.getMonth() + 1;
    var ranges = s.match(/(\d{1,2})\s*~\s*(\d{1,2})\s*월/g) || [];
    if (ranges.length) {
      var ok = false;
      ranges.forEach(function (r) {
        var m = /(\d{1,2})\s*~\s*(\d{1,2})\s*월/.exec(r);
        if (m) { var a = +m[1], b = +m[2]; if (month >= a && month <= b) ok = true; }
      });
      if (!ok) return false;
    }
    return true;
  }
  function fmOnDate(f, d) {
    var s = String(f.schedule || '');
    if (/회/.test(s) && !/매주/.test(s)) return false;
    if (!fmSeasonOK(f, d)) return false;
    var dow = d.getDay();
    if (dow === 6 || dow === 0) {
      if (s.indexOf('주말') >= 0) return true;
      if (dow === 6 && s.indexOf('토') >= 0) return true;
      if (dow === 0 && s.indexOf('일') >= 0) return true;
      return false;
    }
    return s.indexOf(WEEK[dow]) >= 0;
  }
  function nextOpenDates(o, today, count) {
    var out = [];
    for (var k = 0; k < 40 && out.length < count; k++) {
      var d = addDays(today, k);
      if (oilDows(o).indexOf(d.getDate() % 5) >= 0) out.push(d);
    }
    return out;
  }
  function marketAnswer(t, data, mk, dateInfo, regionInfo, nameMatches) {
    var oil = mk.oil || [];
    var now = api.kstNow();
    var today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    var lines = [];
    var links = [];
    var chips = [];
    var filtered = oil;
    if (regionInfo) filtered = filtered.filter(regionInfo.oil);
    if (nameMatches && nameMatches.length) {
      var ids = {};
      nameMatches.forEach(function (o) { ids[o.i] = 1; });
      filtered = filtered.filter(function (o) { return ids[o.i]; });
    }
    filtered = filtered.slice().sort(function (a, b) {
      return ((Number(b.stores) || 0) - (Number(a.stores) || 0)) || String(a.name).localeCompare(String(b.name), 'ko');
    });

    /* 시장 이름을 찾았고 날짜를 묻지 않은 '언제 서?' → 장날 일정 안내 */
    var specific = !!(nameMatches && nameMatches.length);
    if (specific && !dateInfo.explicit && /(언제|며칠|무슨\s?날|장날)/.test(t)) {
      var showList = filtered.slice(0, 3);
      if (!showList.length) {
        lines.push(ln('그 이름의 오일장은 장부에 없어요. 다른 지역·시장 이름으로 물어봐 주세요.', 'ds-qa-h'));
      }
      showList.forEach(function (o, oi) {
        lines.push(ln('📅 <b>' + esc(o.name) + '</b> · ' + esc([shortSido(o.sido), o.sub].filter(Boolean).join(' ')) + ' · ' + esc(o.days) + '장' + (o.stores ? ' · 점포 ' + comma(o.stores) + '곳' : ''), oi === 0 ? 'ds-qa-h' : 'ds-qa-item'));
        var nd = nextOpenDates(o, today, 3);
        if (nd.length) lines.push(ln('다음 장날: ' + nd.map(function (d) { return shortDate(d) + '(' + WEEK[d.getDay()] + ')'; }).join(' · '), 'ds-qa-item'));
      });
      lines.push(ln('기준일 ' + esc(mk.oil_updated) + ' · 실제 휴장은 방문 전 확인', 'ds-qa-dim'));
      if (showList[0]) links.push({ label: (showList[0].name.length > 14 ? '장터' : showList[0].name) + ' 보기 →', href: linkHomeOpen(showList[0].i) });
      links.push({ label: '오일장 달력 보기 →', href: linkHomeCal() });
      chips.push({ label: '오늘 열리는 장터', q: '오늘 열리는 장터' });
      if (!dateInfo.weekend) chips.push({ label: '이번 주말 장터', q: '이번 주말 장터' });
      return answer('market', lines, links, chips.slice(0, 2));
    }

    var scopeLabel = regionInfo ? regionInfo.label : (specific ? '' : '전국');
    if (!filtered.length) {
      lines.push(ln((scopeLabel ? esc(scopeLabel) + ' ' : '') + '오일장이 장부에 없어요. 장부는 전국 오일장 379곳 기준이라 다른 지역·시장 이름으로 물어봐 주세요.', 'ds-qa-h'));
      lines.push(ln('기준일 ' + esc(mk.oil_updated) + ' · 실제 휴장은 방문 전 확인', 'ds-qa-dim'));
      links.push({ label: '오일장 달력 보기 →', href: linkHomeCal() });
      chips.push({ label: '오늘 열리는 장터', q: '오늘 열리는 장터' });
      return answer('market', lines, links, chips.slice(0, 2));
    }

    var topMarket = null;
    var fmList = [];
    dateInfo.dates.forEach(function (d) {
      var cycle = CYC[d.getDate() % 5];
      var list = filtered.filter(function (o) { return oilDows(o).indexOf(d.getDate() % 5) >= 0; });
      list.sort(function (a, b) { return ((Number(b.stores) || 0) - (Number(a.stores) || 0)) || String(a.name).localeCompare(String(b.name), 'ko'); });
      var dayTitle;
      if (dateInfo.weekend) dayTitle = WEEK[d.getDay()] + '요일 ' + shortDate(d);
      else if (dateInfo.label === '오늘' || dateInfo.label === '내일' || dateInfo.label === '모레' || dateInfo.label === '글피') dayTitle = dateInfo.label + ' · ' + shortDate(d) + ' (' + WEEK[d.getDay()] + ')';
      else dayTitle = dateInfo.label + ' ' + shortDate(d);
      lines.push(ln('📅 ' + esc(dayTitle) + ' · ' + esc(cycle) + '장', 'ds-qa-h'));
      if (list.length) {
        if (!topMarket) topMarket = list[0];
        var top = list.slice(0, 3).map(function (o) {
          return '<b>' + esc(o.name) + '</b>(' + esc(o.sub || '') + ', ' + comma(o.stores || 0) + '곳)';
        }).join(' · ');
        lines.push(ln((scopeLabel ? esc(scopeLabel) + ' ' : '') + '오일장 <b>' + list.length + '곳</b> — ' + top + (list.length > 3 ? ' <span class="ds-qa-dim-in">외 ' + (list.length - 3) + '곳</span>' : ''), 'ds-qa-item'));
      } else {
        var nd = null, nl = 0;
        for (var k = 1; k <= 7; k++) {
          var dd = addDays(d, k);
          var l2 = filtered.filter(function (o) { return oilDows(o).indexOf(dd.getDate() % 5) >= 0; });
          if (l2.length) { nd = dd; nl = l2.length; break; }
        }
        var msg = (scopeLabel ? esc(scopeLabel) + ' ' : '') + esc(dayTitle) + '에는 서는 오일장이 없어요.';
        if (nd) msg += ' 다음 장날은 ' + shortDate(nd) + '(' + WEEK[nd.getDay()] + ' · ' + esc(CYC[nd.getDate() % 5]) + '장) <b>' + nl + '곳</b>이에요.';
        lines.push(ln(msg, 'ds-qa-item'));
      }
      /* 파머스마켓: 같은 날·같은 지역이면 함께 안내 */
      (mk.farmers || []).forEach(function (f) {
        if (!fmOnDate(f, d)) return;
        if (regionInfo && regionInfo.fm && !regionInfo.fm(f)) return;
        for (var z = 0; z < fmList.length; z++) if (fmList[z].i === f.i) return;
        fmList.push(f);
      });
    });

    if (fmList.length) {
      fmList.slice(0, 2).forEach(function (f) {
        lines.push(ln('🌾 파머스마켓 <b>' + esc(f.name) + '</b> · ' + esc(f.schedule || '') + (f.hours ? ' · ' + esc(f.hours) : '') + ' · ' + esc(String(f.area || '').split('·')[0].trim()), 'ds-qa-item'));
      });
      if (fmList.length > 2) lines.push(ln('파머스마켓 외 ' + (fmList.length - 2) + '곳 더 있어요.', 'ds-qa-dim'));
    }
    var foot = '기준일 ' + mk.oil_updated + ' · 실제 휴장은 방문 전 확인' + (fmList.length ? ' · 파머스마켓 ' + mk.farmers_updated : '');
    lines.push(ln(esc(foot), 'ds-qa-dim'));

    if (topMarket) {
      var tnm = topMarket.name;
      links.push({ label: (tnm.length > 14 ? '대표 장터' : tnm) + ' 보기 →', href: linkHomeOpen(topMarket.i) });
    }
    links.push({ label: '오일장 달력 보기 →', href: linkHomeCal() });
    if (fmList.length) links.push({ label: '파머스마켓 보기 →', href: linkHomeFarmers() });
    if (!dateInfo.explicit || dateInfo.label !== '오늘') chips.push({ label: '오늘 열리는 장터', q: '오늘 열리는 장터' });
    if (!dateInfo.weekend) chips.push({ label: '이번 주말 장터', q: '이번 주말 장터' });
    return answer('market', lines, links.slice(0, 3), chips.slice(0, 2));
  }

  /* ── 질문 → 응답 (6유형 + 범위 밖) ── */
  function buildAnswer(q, st) {
    var t = String(q || '').toLowerCase().replace(/\s+/g, ' ').trim();
    var mk = st.mk, data = st.data;
    var concept = findConcept(t);
    if (RE_OOB.test(t)) return oobAnswer(t, concept, st);

    var now = api.kstNow();
    var today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    var dateInfo = parseDate(t, today);
    var regionInfo = parseRegion(t);
    var tokens = extractTokens(t);
    var nameMatches = (mk && tokens.length) ? matchOilByName(tokens, mk.oil || []) : [];

    var strongMarket = /(오일장|5일장|장터|장날|파머스마켓|농부시장|파머스\s?마켓|장\s?보러|장보러|장\s?서는|장서는)/.test(t);
    var placeMarket = !!(regionInfo && /(시장|장|장날)/.test(t)) || (nameMatches.length > 0 && (dateInfo.explicit || /(시장|장|언제|열어|열려|열리는|서는)/.test(t)));
    var genericMarket = dateInfo.explicit && /(열리는|열려|열어|어디|장|시장)/.test(t) && !concept && !/(시세|가격|얼마|제철|고르는|보관|손질|품종)/.test(t);
    if (strongMarket || placeMarket || genericMarket) {
      if (!mk) return errorAnswer('오일장 자료를 지금 불러오지 못했어요. 잠시 뒤 다시 물어봐 주세요.');
      return marketAnswer(t, data, mk, dateInfo, regionInfo, nameMatches);
    }

    var hasGuide = /(고르는|고르기|고를|골라|선별|좋은|신선|싱싱)/.test(t);
    var hasPrep = /(손질|씻|다듬|자르|깎|까)/.test(t);
    var hasStorage = /(보관|냉장|냉동|상온|실온|얼리|얼려|오래)/.test(t);
    var hasVar = /(품종|차이|종류|다르|다를|다름)/.test(t);
    var hasSeason = /(제철|언제|나오|출하|맛|산지|어느\s?철)/.test(t);
    var hasPrice = /(시세|얼마|가격|경락|도매|단가|값|비싸|비싼|싸|싼|저렴|하락|상승|올랐|올라|내렸|내려|떨어|폭락|급등|비교)/.test(t);
    var hasRecommend = /(추천|싼|싸게|저렴|하락|낮은|떨어진|내린|가성비)/.test(t);
    var seafoodWord = /(수산|해산물|해물|생선|어패류|어류)/.test(t);
    var livestockWord = /(축산|고기|정육|육류)/.test(t);
    var monthQ = parseMonth(t);
    var curMonth = now.getMonth() + 1;

    if (concept) {
      if (!data) return errorAnswer('시세·도감 자료를 지금 불러오지 못했어요. 잠시 뒤 다시 물어봐 주세요.');
      var facets = { picks: hasGuide, prep: hasPrep, storage: hasStorage, vars: hasVar, season: hasSeason };
      var anyFacet = facets.picks || facets.prep || facets.storage || facets.vars || facets.season;
      var wantPrice = hasPrice || hasRecommend;
      var hasP = produceItemsOf(concept, data).length > 0;
      var kr = kamisRowsFor(concept, data);
      var vari = varietyOf(concept, data);
      if (wantPrice) {
        if (hasP) return priceAnswer(concept, data);
        if (kr) return kamisAnswer(concept, data, t);
        return noPriceAnswer(concept, data, t);
      }
      if (anyFacet) {
        if (vari) return guideAnswer(concept, data, facets);
        if (kr) return kamisAnswer(concept, data, t);
        return guideMissingAnswer(concept, data);
      }
      /* 품목 이름만 물었을 때: 시세 있는 품목은 시세, 수산·축산은 KAMIS, 도감만 있으면 제철 요약 */
      if (hasP) return priceAnswer(concept, data);
      if (kr) return kamisAnswer(concept, data, t);
      if (vari) return guideAnswer(concept, data, { picks: false, prep: false, storage: false, vars: false, season: true });
      return oobAnswer(t, concept, st);
    }

    /* 품목이 없는 질문 */
    var cat = '전체';
    if (/(과채|국산\s?과채)/.test(t)) cat = '전체';
    else if (/과일/.test(t) && !/(채소|야채)/.test(t)) cat = '국산 과일';
    else if (/(채소|야채)/.test(t) && !/과일/.test(t)) cat = '국산 채소';
    var month = monthQ || curMonth;

    if (seafoodWord || livestockWord) {
      if (!data) return errorAnswer('시세·도감 자료를 지금 불러오지 못했어요. 잠시 뒤 다시 물어봐 주세요.');
      return seafoodSeasonAnswer(t, data, month, seafoodWord, livestockWord);
    }
    var askingProduce = /(과채|과일|채소|야채|제철)/.test(t);
    var recommendWord = hasRecommend || /(뭐\s?사|뭐가\s?싸|뭐\s?살까|장\s?볼만|장볼|사도\s?돼)/.test(t);
    if (recommendWord && (askingProduce || !/(가격|시세|어디|장터)/.test(t))) {
      if (!data) return errorAnswer('시세·도감 자료를 지금 불러오지 못했어요. 잠시 뒤 다시 물어봐 주세요.');
      return dropRankingAnswer(data, month, cat);
    }
    if (askingProduce) {
      if (!data) return errorAnswer('시세·도감 자료를 지금 불러오지 못했어요. 잠시 뒤 다시 물어봐 주세요.');
      return produceSeasonAnswer(data, month, cat);
    }
    if (/(가락|구리|도매|경락)/.test(t) || /^(오늘|지금|이번)?\s?(시세|가격|도매시세|시세표)\s?(가|는|를|을|요|어때|알려줘|보여줘|궁금해|얼마)?\s*[?.!]*$/.test(t)) return priceGuideAnswer();
    return oobAnswer(t, concept, st);
  }

  function resolveAnswer(q) {
    var st = api.getState();
    var mk = st.mk, data = st.data;
    var anyErr = st.mkErr || st.dataErr;
    if (!mk && !data) {
      if (anyErr || st.pending === 0) return errorAnswer('지금 자료를 불러오지 못해서 대답하기 어려워요. 잠시 뒤 달씨 시트를 다시 열어 주세요.');
    }
    try {
      return buildAnswer(q, st);
    } catch (e) {
      return errorAnswer('답을 정리하다가 잠시 막혔어요. 다른 말로 다시 물어봐 주세요.');
    }
  }

  /* ── 화면 그리기 ── */
  var CSS = [
    '.ds-sheet .ds-qa-head{display:flex;align-items:baseline;justify-content:space-between;gap:8px;flex-wrap:wrap}',
    '.ds-sheet .ds-qa-title{font-size:15px;font-weight:800;letter-spacing:-.02em;line-height:1.35;color:#2B2926}',
    '.ds-sheet .ds-qa-meta{font-size:12px;font-weight:600;color:#6E6A63;line-height:1.4;letter-spacing:0}',
    '.ds-sheet .ds-qa-chips{display:flex;flex-wrap:wrap;gap:6px;margin-top:10px}',
    '.ds-sheet .ds-qa-chip{display:inline-flex;align-items:center;justify-content:center;min-height:40px;padding:0 12px;border:1px solid #E6E0D6!important;border-radius:999px;background:#FBFAF6!important;color:#7A3F2A!important;font-size:13px;font-weight:800;letter-spacing:-.01em;line-height:1.25;text-align:center}',
    '.ds-sheet .ds-qa-chip:active{background:#F4EAE3!important}',
    '.ds-sheet .ds-qa-chip:focus-visible{outline:2px solid #8C4A32;outline-offset:2px}',
    '.ds-sheet .ds-qa-form{display:flex;gap:6px;margin-top:10px}',
    '.ds-sheet .ds-qa-input{flex:1;min-width:0;height:44px;margin:0;padding:0 12px;border:1px solid #C9C2B4;border-radius:10px;background:#FFFFFF;color:#2B2926;font-family:inherit;font-size:16px;line-height:1.4;letter-spacing:-.01em;-webkit-appearance:none;appearance:none}',
    '.ds-sheet .ds-qa-input::placeholder{color:#6E6A63;opacity:1}',
    '.ds-sheet .ds-qa-input:focus{outline:2px solid #8C4A32;outline-offset:1px;border-color:#8C4A32}',
    '.ds-sheet .ds-qa-send{flex:none;min-width:56px;min-height:44px;padding:0 14px;border:0;border-radius:10px;background:#8C4A32!important;color:#FFFFFF!important;font-size:15px;font-weight:800;letter-spacing:-.01em;line-height:1.25;display:inline-flex;align-items:center;justify-content:center}',
    '.ds-sheet .ds-qa-send:active{opacity:.85}',
    '.ds-sheet .ds-qa-send:focus-visible{outline:2px solid #8C4A32;outline-offset:2px}',
    '.ds-sheet .ds-qa-log{display:flex;flex-direction:column;gap:8px;margin-top:12px}',
    '.ds-sheet .ds-qa-log:empty{margin-top:0}',
    '.ds-sheet .ds-qa-q{align-self:flex-end;max-width:88%;padding:9px 12px;border-radius:14px;background:#F4EAE3;color:#2B2926;font-size:13px;font-weight:700;line-height:1.55;overflow-wrap:anywhere}',
    '.ds-sheet .ds-qa-a{align-self:stretch;padding:12px 13px;border:1px solid #E6E0D6;border-radius:14px;background:#FFFFFF;color:#2B2926}',
    '.ds-sheet .ds-qa-line{font-size:15px;line-height:1.62;color:#2B2926;letter-spacing:-.01em;overflow-wrap:anywhere}',
    '.ds-sheet .ds-qa-line + .ds-qa-line{margin-top:6px}',
    '.ds-sheet .ds-qa-line b{font-weight:800}',
    '.ds-sheet .ds-qa-line.ds-qa-h{font-weight:800;letter-spacing:-.02em}',
    '.ds-sheet .ds-qa-line.ds-qa-sub{margin-top:10px;font-size:13px;font-weight:800;color:#7A3F2A;letter-spacing:0}',
    '.ds-sheet .ds-qa-line.ds-qa-item{position:relative;padding-left:11px;font-size:13px;line-height:1.6}',
    '.ds-sheet .ds-qa-line.ds-qa-item::before{content:"";position:absolute;left:1px;top:8px;width:4px;height:4px;border-radius:50%;background:#8C4A32}',
    '.ds-sheet .ds-qa-line.ds-qa-dim{font-size:13px;font-weight:600;line-height:1.55;color:#565044}',
    '.ds-sheet .ds-qa-line.ds-qa-sig{margin-top:2px;font-size:13px;font-weight:600;line-height:1.55;color:#2B2926}',
    '.ds-sheet .ds-qa-line.ds-qa-ref{margin-top:10px;padding-top:8px;border-top:1px solid #EDE8DF;font-size:13px;font-weight:700;line-height:1.55;color:#565044}',
    '.ds-sheet .ds-qa-line.ds-qa-wait{font-size:13px;font-weight:600;color:#6E6A63}',
    '.ds-sheet .ds-qa-subin{font-size:13px;font-weight:600;color:#565044;letter-spacing:0}',
    '.ds-sheet .ds-qa-dim-in{font-size:13px;font-weight:600;color:#565044}',
    '.ds-sheet .ds-qa-links{display:flex;flex-wrap:wrap;gap:8px;margin-top:10px}',
    '.ds-sheet .ds-qa-go{display:inline-flex;align-items:center;justify-content:center;min-height:44px;padding:0 14px;border:1px solid #8C4A32;border-radius:999px;background:#FBFAF6;color:#7A3F2A;font-size:13px;font-weight:800;letter-spacing:-.01em;line-height:1.25;text-align:center}',
    '.ds-sheet .ds-qa-go:active{background:#F4EAE3}',
    '.ds-sheet .ds-qa-go:focus-visible{outline:2px solid #8C4A32;outline-offset:2px}',
    '.ds-sheet .ds-qa-sugg{display:flex;flex-wrap:wrap;gap:6px;margin-top:10px}',
    '.ds-sheet .ds-qa-tag{display:inline-block;padding:0 7px;border-radius:999px;font-size:12px;font-weight:800;line-height:1.6;vertical-align:1px;letter-spacing:0}',
    '.ds-sheet .ds-qa-tag.ds-qa-low{background:#EBF1F4;color:#3C5C6B}',
    '.ds-sheet .ds-qa-tag.ds-qa-high{background:#F7EDE7;color:#96452F}',
    '.ds-sheet .ds-qa-tag.ds-qa-same{background:#F1EEE7;color:#565044}',
    '.ds-sheet .ds-qa-tag.ds-qa-na{background:#F1EEE7;color:#565044}',
    '.ds-sheet .ds-qa-down{color:#3C5C6B;font-weight:800}',
    '.ds-sheet .ds-qa-up{color:#96452F;font-weight:800}',
    '.ds-sheet .ds-qa-note{margin-top:10px;font-size:12px;font-weight:600;line-height:1.55;color:#6E6A63}',
    '@media (max-width:359px){.ds-sheet .ds-qa-chip{font-size:12px;padding:0 10px}}'
  ].join('\n');
  var styleEl = document.createElement('style');
  styleEl.id = 'dsQaStyle';
  styleEl.textContent = CSS;
  document.head.appendChild(styleEl);

  /* 기본 질문 칩 4개 */
  DEFAULT_CHIPS.forEach(function (label) {
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'ds-qa-chip';
    b.setAttribute('data-q', label);
    b.textContent = label;
    chipsEl.appendChild(b);
  });

  function renderAnswerHtml(ans) {
    var html = '';
    for (var i = 0; i < ans.lines.length; i++) {
      var l = ans.lines[i];
      html += '<p class="ds-qa-line' + (l.cls ? ' ' + l.cls : '') + '">' + l.html + '</p>';
    }
    if (ans.links && ans.links.length) {
      html += '<div class="ds-qa-links">';
      for (var a = 0; a < ans.links.length; a++) {
        html += '<a class="ds-qa-go" href="' + esc(ans.links[a].href) + '">' + esc(ans.links[a].label) + '</a>';
      }
      html += '</div>';
    }
    if (ans.chips && ans.chips.length) {
      html += '<div class="ds-qa-sugg" role="group" aria-label="이어서 물어보기">';
      for (var c = 0; c < ans.chips.length; c++) {
        html += '<button type="button" class="ds-qa-chip" data-q="' + esc(ans.chips[c].q) + '">' + esc(ans.chips[c].label) + '</button>';
      }
      html += '</div>';
    }
    return html;
  }

  function trimLog() {
    while (logEl.children.length > MAX_BUBBLES) logEl.removeChild(logEl.firstChild);
  }
  function scrollLatest(el) {
    setTimeout(function () {
      var target = el || logEl.lastElementChild;
      if (!target) return;
      try { target.scrollIntoView({ block: 'nearest', behavior: reduceMotion ? 'auto' : 'smooth' }); } catch (e) {}
    }, 40);
  }
  function appendQuestion(q) {
    var d = document.createElement('div');
    d.className = 'ds-qa-q';
    d.textContent = q;
    logEl.appendChild(d);
    trimLog();
    return d;
  }
  function appendAnswerShell(innerHtml) {
    var d = document.createElement('div');
    d.className = 'ds-qa-a';
    d.setAttribute('data-kind', '');
    d.innerHTML = innerHtml || '';
    logEl.appendChild(d);
    trimLog();
    return d;
  }
  function paintAnswer(el, ans) {
    if (!el || !el.parentNode) return;
    el.setAttribute('data-kind', ans.kind || '');
    el.innerHTML = renderAnswerHtml(ans);
    scrollLatest(el);
  }

  function ask(raw) {
    var q = String(raw == null ? '' : raw).replace(/\s+/g, ' ').trim();
    if (!q) { try { inputEl.focus(); } catch (e) {} return; }
    q = q.slice(0, 80);
    var qEl = appendQuestion(q);
    var st = api.getState();
    var needWait = st.pending > 0 || (!st.mk && !st.mkErr) || (!st.data && !st.dataErr);
    if (needWait) {
      var aEl = appendAnswerShell('<p class="ds-qa-line ds-qa-wait" role="status">장부를 펼쳐 보는 중…</p>');
      scrollLatest(aEl);
      if (api.ensure) api.ensure();
      api.whenReady(function () { paintAnswer(aEl, resolveAnswer(q)); });
    } else {
      var ans = resolveAnswer(q);
      var aEl2 = appendAnswerShell('');
      paintAnswer(aEl2, ans);
    }
    scrollLatest(qEl);
    void qEl;
  }

  chipsEl.addEventListener('click', function (ev) {
    var t = ev.target;
    if (!t || !t.closest) return;
    var b = t.closest('.ds-qa-chip[data-q]');
    if (b) ask(b.getAttribute('data-q') || b.textContent);
  });
  logEl.addEventListener('click', function (ev) {
    var t = ev.target;
    if (!t || !t.closest) return;
    var b = t.closest('.ds-qa-chip[data-q]');
    if (b) ask(b.getAttribute('data-q') || b.textContent);
  });
  formEl.addEventListener('submit', function (ev) {
    if (ev && ev.preventDefault) ev.preventDefault();
    var v = inputEl.value;
    if (!String(v || '').trim()) { try { inputEl.focus(); } catch (e) {} return; }
    inputEl.value = '';
    ask(v);
  });

  /* 테스트·확인용 (화면에는 영향 없음) */
  window.__tsDalseeQa = {
    ask: ask,
    answerFor: function (q) { return resolveAnswer(q); },
    computePriceSignal: function (item, varieties) { return computePriceSignal(item, buildVarietyMap(varieties)); },
    __private: { computePriceSignal: computePriceSignal, produceSignalRows: produceSignalRows, buildVarietyMap: buildVarietyMap }
  };
})();
