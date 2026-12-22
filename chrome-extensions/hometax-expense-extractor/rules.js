/*!
 * rules.js — 한국 세무 실무 기준 경비 분류 엔진
 *
 *  · 표의 머리글을 표준 필드로 매핑한다.
 *  · 가맹점·품목·증빙 종류의 키워드로 계정과목을 정한다.
 *  · 부가세 매입세액공제(공제/불공제/확인필요)와 필요경비 인정 여부를 함께 태깅한다.
 *  · 참고용 분류다. 최종 판단은 거래 증빙과 사업 형태(법인/개인, 과세/면세)를 함께 보고 해야 한다.
 */
(function (root) {
  'use strict';

  /* ------------------------------------------------------------------ *
   * 1. 표준 필드
   * ------------------------------------------------------------------ */

  var FIELDS = {
    date: /(거래\s*일자|승인\s*일자|사용\s*일자|이용\s*일자|매입\s*일자|결제\s*일|거래일|승인일|사용일|이용일|일자|날짜|거래\s*월)/,
    vendor: /(가맹점\s*명?|상호\s*명?|거래\s*처|사업자\s*명|이용\s*처|판매\s*자|매입\s*처|업체\s*명?|가맹\s*점|점포\s*명?|수취\s*인)/,
    bizNo: /(사업자\s*번호|사업자\s*등록\s*번호|사업자\s*등록)/,
    supply: /(공급\s*가액|공급\s*가|과세\s*표준|품목\s*금액|공급\s*대가)/,
    tax: /(부가\s*세액?|세액|VAT|매입\s*세액)/,
    total: /(합계\s*금액|합계|총\s*액|승인\s*금액|이용\s*금액|결제\s*금액|청구\s*금액|매입\s*금액|금액|공급\s*총액)/,
    type: /(증빙\s*종류|증빙\s*구분|증빙|거래\s*구분|구분|종류|과세\s*유형)/,
    memo: /(품목|상품\s*명?|내역|적요|비고|사용\s*내역|거래\s*내용|상세)/,
    card: /(카드\s*명?|카드\s*번호|결제\s*수단|승인\s*번호)/
  };

  var STANDARD_HEADERS = [
    '거래일자', '가맹점', '사업자번호', '공급가액', '부가세', '합계금액',
    '증빙종류', '계정과목', '부가세공제', '필요경비', '판단근거', '비고'
  ];

  /* ------------------------------------------------------------------ *
   * 2. 값 정리
   * ------------------------------------------------------------------ */

  function normalizeAmount(value) {
    if (value == null) return 0;
    if (typeof value === 'number') return Math.round(value);
    var s = String(value).trim();
    if (!s || /^-+$/.test(s)) return 0;
    var neg = false;
    if (/^\(.*\)$/.test(s)) { neg = true; s = s.slice(1, -1); }
    if (s.indexOf('-') === 0) { neg = true; s = s.slice(1); }
    s = s.replace(/[₩원\s,]/g, '').replace(/[^\d.]/g, '');
    if (!s) return 0;
    if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, ''); // 1.200.000 표기
    var n = parseFloat(s);
    if (isNaN(n)) return 0;
    n = Math.round(n);
    return neg ? -n : n;
  }

  function parseDate(value) {
    var s = String(value || '').trim();
    if (!s) return '';
    var m = s.match(/(\d{4})[.\-\/년\s]*(\d{1,2})[.\-\/월\s]*(\d{1,2})/);
    if (m) {
      return m[1] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[3]).slice(-2);
    }
    m = s.match(/^(\d{2})[.\-\/](\d{1,2})[.\-\/](\d{1,2})$/);
    if (m) {
      var yyyy = parseInt(m[1], 10) >= 70 ? '19' + m[1] : '20' + m[1];
      return yyyy + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[3]).slice(-2);
    }
    m = s.match(/^(\d{4})(\d{2})(\d{2})$/);
    if (m) return m[1] + '-' + m[2] + '-' + m[3];
    m = s.match(/(\d{1,2})[.\-\/](\d{1,2})/);
    if (m) {
      var y = new Date().getFullYear();
      return y + '-' + ('0' + m[1]).slice(-2) + '-' + ('0' + m[2]).slice(-2);
    }
    return s;
  }

  function normalizeBizNo(value) {
    var digits = String(value || '').replace(/\D/g, '');
    if (digits.length !== 10) return { raw: String(value || '').trim(), digits: digits, valid: false, formatted: '' };
    var w = [1, 3, 7, 1, 3, 7, 1, 3, 5];
    var sum = 0;
    for (var i = 0; i < 9; i++) sum += parseInt(digits.charAt(i), 10) * w[i];
    sum += Math.floor(parseInt(digits.charAt(8), 10) * 5 / 10);
    var check = (10 - (sum % 10)) % 10;
    var valid = check === parseInt(digits.charAt(9), 10);
    return {
      raw: String(value || '').trim(),
      digits: digits,
      valid: valid,
      formatted: digits.slice(0, 3) + '-' + digits.slice(3, 5) + '-' + digits.slice(5)
    };
  }

  function cellToText(cell) {
    if (cell == null) return '';
    return String(cell).replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim();
  }

  /* ------------------------------------------------------------------ *
   * 3. 머리글 매핑
   * ------------------------------------------------------------------ */

  function detectField(header) {
    var h = cellToText(header);
    if (!h) return null;
    // '합계'·'금액' 열이 여럿일 때를 대비해 우선순위가 높은 것부터 검사한다.
    var order = ['date', 'bizNo', 'supply', 'tax', 'total', 'vendor', 'type', 'memo', 'card'];
    for (var i = 0; i < order.length; i++) {
      if (FIELDS[order[i]].test(h)) return order[i];
    }
    return null;
  }

  function mapHeaders(headers) {
    var map = {};
    var confidence = 0;
    headers.forEach(function (h, idx) {
      var f = detectField(h);
      if (!f) return;
      var hText = cellToText(h);
      // '합계' 열에 '금액'이 겹치는 경우 등: 비어 있는 필드만 채운다.
      if (map[f] == null) { map[f] = idx; confidence++; }
      else if (f === 'total' && /합계|총/.test(hText)) { map[f] = idx; }
    });
    return { map: map, matched: confidence };
  }

  /**
   * 표(headers + rows) → 표준 레코드 배열
   * @param {string[]} headers
   * @param {string[][]} rows
   * @param {{source?:string, evidenceDefault?:string}} ctx
   */
  function mapRows(headers, rows, ctx) {
    ctx = ctx || {};
    var hm = mapHeaders(headers || []);
    var map = hm.map;
    var out = [];
    (rows || []).forEach(function (cells, i) {
      if (!cells || !cells.length) return;
      var joined = cells.map(cellToText).join(' ');
      if (!joined.trim()) return;
      // 머리글 반복 행과 합계 행은 건너뛴다.
      var firstText = cellToText(cells[0]);
      if (/^(합계|총계|소계|계|누계|합계금액|총합계)$/.test(firstText)) return;
      if (map.date != null && /거래\s*일자|승인\s*일자|사용\s*일자|작성\s*일자/.test(cellToText(cells[map.date]))) return;

      function val(field) { return map[field] != null ? cellToText(cells[map[field]]) : ''; }
      var supply = normalizeAmount(val('supply'));
      var tax = normalizeAmount(val('tax'));
      var total = normalizeAmount(val('total'));
      if (!total && supply) total = supply + tax;
      if (!supply && total && tax) supply = total - tax;

      var record = {
        index: out.length + 1,
        date: parseDate(val('date')),
        dateRaw: val('date'),
        vendor: val('vendor'),
        bizNoRaw: val('bizNo'),
        supply: supply,
        tax: tax,
        total: total,
        evidence: val('type') || ctx.evidenceDefault || '',
        memo: val('memo'),
        card: val('card'),
        source: ctx.source || '',
        rawCells: cells.map(cellToText)
      };
      var biz = normalizeBizNo(record.bizNoRaw);
      record.bizNo = biz.formatted || record.bizNoRaw;
      record.bizValid = record.bizNoRaw ? biz.valid : null;
      out.push(record);
    });
    return out;
  }

  /* ------------------------------------------------------------------ *
   * 4. 분류 규칙
   *
   *  vat     : 'deduct' 매입세액공제 / 'non' 불공제 / 'check' 확인필요
   *  expense : 'yes' 필요경비 인정 / 'no' 불인정 / 'check' 확인필요
   *  strong  : 가중치 2 (브랜드·업종 고유 명칭)
   * ------------------------------------------------------------------ */

  var RULES = [
    {
      id: 'penalty', account: '세금과공과', vat: 'non', expense: 'no',
      kw: ['벌금', '과태료', '범칙금', '과징금', '가산세', '이자세', '징수금'],
      note: '벌금·과태료·가산세는 필요경비 불인정'
    },
    {
      id: 'taxes', account: '세금과공과', vat: 'non', expense: 'yes',
      kw: ['국세', '지방세', '법인세', '소득세', '주민세', '면허세', '취득세', '재산세', '등록세', '인지세', '원천세'],
      note: '세금 납부액(부가세 대납분은 자산·채무 정리)'
    },
    {
      id: 'social', account: '세금과공과', vat: 'non', expense: 'yes',
      kw: ['국민연금', '건강보험', '고용보험', '산재보험', '4대보험', '장기요양', '노인장기요양'],
      note: '4대보험료 — 사업주 부담분은 필요경비'
    },
    {
      id: 'insurance', account: '보험료', vat: 'non', expense: 'yes',
      kw: ['화재보험', '자동차보험', '단체보험', '배상책임', '생명보험', '보증보험', '보험료'],
      note: '보험료(자동차보험은 업무용 사용분만)'
    },
    {
      id: 'vehicle', account: '차량유지비', vat: 'non', expense: 'check',
      strong: ['GS칼텍스', 'SK에너지', '에쓰오일', 'S-OIL', '현대오일뱅크', '오일뱅크', '카센터', '타이어'],
      kw: ['주유', '주유소', '세차', '정비', '부품', '엔진오일', '경유', '휘발유', 'LPG', '충전소', '렌터카'],
      note: '비영업용 승용차 관련 매입세액은 불공제(부가세법 §39). 업무용 승용차 운행기록으로 필요경비 판단'
    },
    {
      id: 'entertain_hard', account: '접대비', vat: 'deduct', expense: 'yes',
      strong: ['노래방', '유흥', '단란', '이자카야', '룸살롱', '카지노'],
      kw: ['접대', '골프', '주점', '술집', '호프', '안마', '사우나', '위스키', '양주', '고급주', '바베큐'],
      note: '기업업무추진비 — 한도(매출·수입금액 기준)와 적격증빙 확인'
    },
    {
      id: 'entertain_gift', account: '접대비', vat: 'deduct', expense: 'yes',
      kw: ['선물', '명절', '한우', '갈비', '과일세트', '상품권', '기프티콘', '화환', '축의', '부의', '경조'],
      note: '거래처 제공 목적이면 접대비. 임직원 대상이면 복리후생비'
    },
    {
      id: 'welfare', account: '복리후생비', vat: 'deduct', expense: 'yes',
      strong: ['구내식당', '정수기', '커피머신'],
      kw: ['급식', '식대', '간식', '다과', '생수', '탕비', '휴게실', '단체복', '야유회', '워크숍', '사내', '복지', '직원', '임직원'],
      note: '임직원 전체를 대상으로 한 지출인지 확인(특정인 전용이면 급여로 볼 수 있음)'
    },
    {
      id: 'meeting', account: '회의비', vat: 'deduct', expense: 'yes',
      kw: ['회의', '회의실', '대관', '세미나', '워크샵', '컨퍼런스'],
      note: '회의·세미나 장소 사용료. 식대가 섞여 있으면 복리후생비·접대비로 분리'
    },
    {
      id: 'travel', account: '여비교통비', vat: 'non', expense: 'yes',
      strong: ['KTX', 'SRT', '코레일', '대한항공', '아시아나', '제주항공', '진에어', '티웨이', '에어부산', '카카오T', '하이패스'],
      kw: ['철도', '기차', '항공', '공항', '숙박', '호텔', '모텔', '리조트', '펜션', '택시', '우버', '고속버스', '시외버스', '버스', '지하철', '주차', '통행료', '출장'],
      note: '여객운송·숙박은 면세/영세율이라 매입세액공제 불가'
    },
    {
      id: 'telecom', account: '통신비', vat: 'deduct', expense: 'yes',
      strong: ['SKT', 'KT', 'LG유플러스', '유플러스', 'KTENS', '드림라인'],
      kw: ['통신', '휴대폰', '핸드폰', '인터넷', '전화요금', '요금제', '인터넷전화', '우체국'],
      note: '사업용 회선·번호 여부 확인(개인 통합청구액은 사업 사용분만)'
    },
    {
      id: 'supplies', account: '소모품비', vat: 'deduct', expense: 'yes',
      strong: ['다이소'],
      kw: ['문구', '오피스', '복사용지', '토너', '잉크', '사무용품', '사무용', '필기', '파일', '바인더', '포장재'],
      note: '1개 단위 소액 비품. 내용연수 1년 이상·고액이면 비품(자산)으로'
    },
    {
      id: 'books', account: '도서인쇄비', vat: 'non', expense: 'yes',
      strong: ['교보문고', '영풍문고', '예스24', '알라딘', '반디앤루니스'],
      kw: ['서점', '도서', '책자', '인쇄', '출력', '명함', '현수막', '제본'],
      note: '도서는 면세(매입세액 불공제), 인쇄물은 과세 — 증빙 종류 확인'
    },
    {
      id: 'ads', account: '광고선전비', vat: 'deduct', expense: 'yes',
      strong: ['네이버', '구글', '메타', '인스타그램', '페이스북', '유튜브', '애드센스'],
      kw: ['광고', '애드', '배너', '전단', '홍보', '판촉', '키워드', '프로모션', '협찬'],
      note: '광고 매체 사용료. 3년 이상 효과가 있는 것은 자산 처리 검토'
    },
    {
      id: 'rent', account: '임차료', vat: 'deduct', expense: 'yes',
      kw: ['월세', '임대료', '임차', '전세', '보증금', '사무실', '공유오피스'],
      note: '면세 사업장(주택·토지) 임차는 세금계산서가 없어 불공제'
    },
    {
      id: 'utility', account: '수도광열비', vat: 'deduct', expense: 'yes',
      strong: ['한국전력', '도시가스'],
      kw: ['전기요금', '가스요금', '수도', '상하수도', '에너지', '관리비', '냉난방'],
      note: '전기·가스·수도 사용료'
    },
    {
      id: 'fee', account: '지급수수료', vat: 'deduct', expense: 'yes',
      strong: ['배달의민족', '배민', '쿠팡이츠', '요기요', 'AWS', '아마존웹서비스'],
      kw: ['수수료', '배달', '구독', '월정액', '이용료', '클라우드', '번역', '대행', '컨설팅', '플랫폼', '결제대행', 'PG'],
      note: '역무 대가. 인적용역(프리랜서)은 원천세 신고 대상'
    },
    {
      id: 'delivery', account: '운반비', vat: 'deduct', expense: 'yes',
      strong: ['대한통운', '한진', '롯데택배', '우체국택배', 'CJ대한통운'],
      kw: ['택배', '운송', '화물', '배송', '퀵', '용달'],
      note: '판매·매입에 따르는 운송비'
    },
    {
      id: 'repair', account: '수선비', vat: 'deduct', expense: 'yes',
      kw: ['수리', '교체', '유지보수', 'AS', '에어컨', '보일러', '도배', '누수'],
      note: '원상회복 수준이면 수선비, 가치 증가면 자본적지출'
    },
    {
      id: 'education', account: '교육훈련비', vat: 'non', expense: 'yes',
      kw: ['학원', '교육', '강의', '인강', '연수', '온라인클래스', '클래스', '자격증', '교재'],
      note: '교육용역은 면세(매입세액 불공제). 업무 관련성 확인'
    },
    {
      id: 'salary', account: '급여', vat: 'non', expense: 'yes',
      kw: ['급여', '인건비', '아르바이트', '프리랜서', '용역비', '상여', '퇴직금', '일당'],
      note: '인건비 — 3.3% 원천세 신고 대상 여부 확인'
    },
    {
      id: 'purchase', account: '상품·원재료매입', vat: 'deduct', expense: 'yes',
      kw: ['매입', '원재료', '상품', '재고', '부자재', '도매'],
      note: '매출원가 성격 — 기말재고 반영 필요'
    }
  ];

  var ACCOUNTS = RULES.map(function (r) { return r.account; })
    .filter(function (v, i, a) { return a.indexOf(v) === i; })
    .concat(['기타(판단필요)']);

  var VAT_LABEL = { deduct: '공제', non: '불공제', check: '확인필요' };
  var EXPENSE_LABEL = { yes: '인정', no: '불인정', check: '확인필요' };

  function haystackOf(record) {
    return [record.vendor, record.memo, record.evidence, record.card]
      .filter(Boolean).join(' ').toLowerCase();
  }

  /**
   * @param {object} record mapRows() 결과
   * @returns {{account:string, vat:string, expense:string, note:string, tags:string[], confidence:string, ruleId:string, matched:string[]}}
   */
  function classify(record) {
    record = record || {};
    var hay = haystackOf(record);
    var best = null;
    var bestScore = 0;
    var bestMatched = [];

    RULES.forEach(function (rule, order) {
      var matched = [];
      var score = 0;
      (rule.strong || []).forEach(function (kw) {
        if (hay.indexOf(String(kw).toLowerCase()) !== -1) { matched.push(kw); score += 3; }
      });
      (rule.kw || []).forEach(function (kw) {
        if (hay.indexOf(String(kw).toLowerCase()) !== -1) { matched.push(kw); score += 1; }
      });
      if (score === 0) return;
      // 점수가 같으면 앞선(더 구체적인) 규칙을 유지한다.
      if (score > bestScore) {
        bestScore = score;
        best = rule;
        bestMatched = matched;
      }
    });

    var account = best ? best.account : '기타(판단필요)';
    var vat = best ? best.vat : 'check';
    var expense = best ? best.expense : 'check';    var note = best ? best.note : '키워드 미일치 — 계정과목을 직접 확인하세요';
    var ruleId = best ? best.id : 'unmatched';
    var tags = [];

    /* --- 문맥 보정 --- */
    var hasStaff = /직원|임직원|사내|전직원|알바/.test(hay);
    var hasGuest = /거래처|고객|바이어|외부|협력사/.test(hay);

    if (account === '접대비' && hasStaff && !hasGuest) {
      account = '복리후생비';
      ruleId = 'welfare_override';
      note = '임직원 대상 지출 — 복리후생비로 분류(전 직원 공통 여부 확인)';
      tags.push('직원대상');
    }
    if ((account === '복리후생비' || account === '회의비') && hasGuest) {
      account = '접대비';
      ruleId = 'entertain_override';
      note = '거래처·외부인 대상 — 접대비로 분류(한도·적격증빙 확인)';
      tags.push('거래처대상');
    }

    /* --- 금액·증빙 기반 보정 --- */
    if (best && vat !== 'non') {
      if (record.tax > 0) vat = 'deduct';
      else if (record.tax === 0) {
        vat = 'check';
        tags.push('세액없음');
        note = (note ? note + '. ' : '') + '부가세액이 0 — 면세 거래이거나 세액 미기재';
      }
    }
    if (account === '접대비' && record.total >= 30000) {
      tags.push('3만원초과');
      note = (note ? note + '. ' : '') + '건당 3만원 초과 — 적격증빙 필수';
    }
    if (account === '접대비' && record.total >= 10000 && record.total < 30000 && !record.bizNoRaw) {
      tags.push('증빙확인');
    }
    if (record.bizNoRaw) {
      var biz = normalizeBizNo(record.bizNoRaw);
      if (biz.digits.length === 10 && !biz.valid) {
        tags.push('사업자번호오류');
        note = (note ? note + '. ' : '') + '사업자번호 체크섬 오류 — 증빙을 다시 확인하세요';
      }
    }
    if (!record.bizNoRaw && !record.evidence) {
      tags.push('증빙미확인');
    }
    if (/현금|계좌이체/.test(hay) && account === '접대비') {
      tags.push('적격증빙필요');
    }

    var confidence = bestScore >= 3 ? '높음' : bestScore >= 2 ? '보통' : bestScore >= 1 ? '낮음' : '없음';
    return {
      account: account,
      vat: vat,
      expense: expense,
      note: note,
      tags: tags,
      confidence: confidence,
      ruleId: ruleId,
      matched: bestMatched
    };
  }

  /** 표준 레코드 + 분류 결과를 하나로 합친다. */
  function classifyAll(records) {
    return (records || []).map(function (r) {
      var c = classify(r);
      return Object.assign({}, r, {
        account: c.account,
        vat: c.vat,
        expense: c.expense,
        note: c.note,
        tags: c.tags,
        confidence: c.confidence,
        ruleId: c.ruleId,
        matched: c.matched
      });
    });
  }

  /* ------------------------------------------------------------------ *
   * 5. 요약
   * ------------------------------------------------------------------ */

  function summarize(records) {
    var byAccount = {};
    var byVat = { deduct: { count: 0, total: 0, tax: 0 }, non: { count: 0, total: 0, tax: 0 }, check: { count: 0, total: 0, tax: 0 } };
    var byExpense = { yes: { count: 0, total: 0 }, no: { count: 0, total: 0 }, check: { count: 0, total: 0 } };
    var byMonth = {};
    var totals = { count: 0, supply: 0, tax: 0, total: 0 };
    var flagged = [];

    (records || []).forEach(function (r) {
      totals.count++;
      totals.supply += r.supply || 0;
      totals.tax += r.tax || 0;
      totals.total += r.total || 0;

      var a = byAccount[r.account] || (byAccount[r.account] = { account: r.account, count: 0, supply: 0, tax: 0, total: 0 });
      a.count++; a.supply += r.supply || 0; a.tax += r.tax || 0; a.total += r.total || 0;

      var v = byVat[r.vat] || byVat.check;
      v.count++; v.total += r.total || 0; v.tax += r.tax || 0;
      var e = byExpense[r.expense] || byExpense.check;
      e.count++; e.total += r.total || 0;

      var m = (r.date || '').slice(0, 7) || '미상';
      var mo = byMonth[m] || (byMonth[m] = { month: m, count: 0, total: 0, tax: 0 });
      mo.count++; mo.total += r.total || 0; mo.tax += r.tax || 0;

      if ((r.tags || []).length) flagged.push(r);
    });

    return {
      totals: totals,
      byAccount: Object.keys(byAccount).map(function (k) { return byAccount[k]; })
        .sort(function (a, b) { return b.total - a.total; }),
      byVat: byVat,
      byExpense: byExpense,
      byMonth: Object.keys(byMonth).sort().map(function (k) { return byMonth[k]; }),
      flagged: flagged,
      flaggedCount: flagged.length
    };
  }

  var API = {
    FIELDS: FIELDS,
    STANDARD_HEADERS: STANDARD_HEADERS,
    ACCOUNTS: ACCOUNTS,
    RULES: RULES,
    VAT_LABEL: VAT_LABEL,
    EXPENSE_LABEL: EXPENSE_LABEL,
    normalizeAmount: normalizeAmount,
    parseDate: parseDate,
    normalizeBizNo: normalizeBizNo,
    detectField: detectField,
    mapHeaders: mapHeaders,
    mapRows: mapRows,
    classify: classify,
    classifyAll: classifyAll,
    summarize: summarize
  };

  root.HXEERules = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof globalThis !== 'undefined' ? globalThis : this);
