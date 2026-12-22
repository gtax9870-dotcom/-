/*!
 * analyzer.js — 크리에이터 글/영상 점검 엔진
 *
 *  입력: {platform, title, body, description, tags[], url}
 *  출력: 100점 만점 점수 + 영역별 점수 + 문제 목록 + 원클릭 수정 제안
 *
 *  플랫폼: naver(블로그) · tistory · youtube(스튜디오 설명/제목/태그)
 *  브라우저 확장 페이지와 테스트(Node)에서 함께 쓴다.
 */
(function (root) {
  'use strict';

  /* ------------------------------------------------------------------ *
   * 1. 사전
   * ------------------------------------------------------------------ */

  // 플랫폼별 권장 범위
  var PROFILES = {
    naver: {
      label: '네이버 블로그',
      titleMin: 20, titleMax: 40,
      bodyMin: 1500, bodyWarn: 800,
      tagMin: 10, tagMax: 30,
      linkMax: 6
    },
    tistory: {
      label: '티스토리',
      titleMin: 18, titleMax: 45,
      bodyMin: 1200, bodyWarn: 700,
      tagMin: 5, tagMax: 15,
      linkMax: 8
    },
    youtube: {
      label: '유튜브',
      titleMin: 15, titleMax: 60,     // 모바일 목록에서 60자 전후로 잘림
      bodyMin: 300, bodyWarn: 150,    // 설명란
      tagMin: 3, tagMax: 15,
      linkMax: 5
    }
  };

  // 위험도 high = 정책상 즉시 문제, med = 노출·품질 저하, low = 권장
  var BANNED = [
    { group: '도박·사행성', level: 'high', words: ['도박', '카지노', '바카라', '파워볼', '토토', '사설토토', '스포츠토토', '슬롯머신', '복권방', '배팅'] },
    { group: '불법·성인', level: 'high', words: ['조건만남', '출장마사지', '오피', '야동', '성인사이트', '불법촬영', '몰카'] },
    { group: '대출·금융 과장', level: 'high', words: ['무직자대출', '당일대출', '신불자대출', '대출상담', '100% 승인', '무이자 대출', '원금보장', '수익보장', '확정수익', '고수익 보장'] },
    { group: '투자 리딩', level: 'high', words: ['리딩방', '주식 리딩', '급등주', '폭등주', '선물 매매', '코인 급등', '세력주', '작전주'] },
    { group: '의료·건강 과장', level: 'med', words: ['완치', '부작용 없음', '치료 보장', '다이어트 보장', '처방 없이', '특효약'] },
    { group: '허위·과장 표현', level: 'med', words: ['최저가', '국내 1위', '업계 1위', '유일한', '평생 보장', '효과 보장', '부작용 없는'] },
    { group: '낚시성 제목', level: 'med', words: ['충격', '경악', '소름', '역대급', '미친', '무조건', '완벽 정리', '이거 모르면'] },
    { group: '저품질·어뷰징 신호', level: 'med', words: ['맞구독', '상호구독', '서이추', '품앗이', '단체 카톡', '공구 문의', '원문 복사', '무단 배포', '펌글'] }
  ];

  // AI가 쓴 티가 나는 상투 표현
  var AI_PHRASES = [
    '결론적으로', '요약하자면', '정리하자면', '이처럼', '이와 같이', '따라서', '즉,',
    '다양한', '핵심적인', '중요한 점은', '주목할 만한', '살펴보겠습니다', '알아보겠습니다',
    '정리해 보겠습니다', '마지막으로', '첫째', '둘째', '셋째', '이를 통해', '나아가',
    '더불어', '시사하는 바가 큽니다', '귀중한', '매우 중요합니다', '라고 할 수 있습니다',
    '할 필요가 있습니다', '총정리', '완벽 가이드', '모든 것을 알아보세요', '폭넓게',
    '유용한 정보', '도움이 되셨길 바랍니다'
  ];

  var SHORTENER_HOSTS = ['bit.ly', 't.co', 'me2.do', 'url.kr', 'buly.kr', 'han.gl', 'vo.la', 's.id', 'tinyurl.com'];
  var RISKY_HOSTS = ['casino', 'bet', 'porn', 'adult', 'av.', 'sex', 'loan-', 'toto'];

  var STOPWORDS = ['그리고', '그러나', '하지만', '그래서', '또한', '정말', '너무', '매우', '아주',
    '이것', '저것', '것은', '것을', '수가', '있다', '있습니다', '합니다', '했습니다', '하는',
    '위해', '대해', '부터', '까지', '에서', '으로', '라고', '라는', '같은', '때문에', '오늘',
    '우리', '여러분', '제가', '저는', '그냥', '이제', '다시', '다음', '경우', '때문', '모두',
    // 문체·군더더기 (태그로 쓰면 의미가 없음)
    '결론적으로', '요약', '요약하면', '정리', '정리하면', '내용', '방법', '부분', '정도', '때',
    '곳', '등', '및', '수', '않습니다', '어렵지', '하겠습니다', '보겠습니다', '드리겠습니다',
    '있도록', '하는데', '합니다만', '입니다', '습니다', '그것', '무엇', '어떤', '이런', '그런',
    '저런', '한번', '한 번', '먼저', '마지막', '첫째', '둘째', '셋째',
    '결론적', '핵심적', '다양', '살펴', '정리해', '보겠'];

  var JOSA = ['에서는', '에서도', '으로는', '이라는', '이라고', '에서', '으로', '에게', '까지',
    '부터', '보다', '처럼', '만큼', '하고', '하여', '해서', '은', '는', '이', '가', '을', '를',
    '의', '에', '도', '로', '와', '과', '만'];

  /** '발급은' → '발급' 처럼 조사만 떼어 낸다(2글자 이상 남을 때만). */
  function stripJosa(word) {
    for (var i = 0; i < JOSA.length; i++) {
      var j = JOSA[i];
      if (word.length > j.length + 1 && word.slice(-j.length) === j) {
        return word.slice(0, word.length - j.length);
      }
    }
    return word;
  }

  /* ------------------------------------------------------------------ *
   * 2. 기본 측정
   * ------------------------------------------------------------------ */

  function countChars(s) {
    return Array.from(String(s || '')).length;
  }

  function countCharsNoSpace(s) {
    return countChars(String(s || '').replace(/\s/g, ''));
  }

  function emojiCount(s) {
    var m = String(s || '').match(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}]/gu);
    return m ? m.length : 0;
  }

  function splitSentences(text) {
    return String(text || '')
      .replace(/\n+/g, ' ')
      .split(/(?<=[.!?。？！])\s+|\n/)
      .map(function (s) { return s.trim(); })
      .filter(function (s) { return countChars(s) > 1; });
  }

  function splitParagraphs(text) {
    return String(text || '').split(/\n\s*\n|\n/).map(function (s) { return s.trim(); }).filter(Boolean);
  }

  function stdDev(nums) {
    if (!nums.length) return 0;
    var mean = nums.reduce(function (a, b) { return a + b; }, 0) / nums.length;
    var v = nums.reduce(function (a, b) { return a + (b - mean) * (b - mean); }, 0) / nums.length;
    return Math.sqrt(v);
  }

  function extractLinks(text) {
    var out = [];
    var re = /(https?:\/\/[^\s)\]"'<>]+)/g;
    var m;
    while ((m = re.exec(String(text || ''))) !== null) out.push(m[1]);
    var md = /\[[^\]]*\]\((https?:\/\/[^)\s]+)\)/g;
    while ((m = md.exec(String(text || ''))) !== null) out.push(m[1]);
    return out.filter(function (v, i, a) { return a.indexOf(v) === i; });
  }

  function hostOf(url) {
    try { return new URL(url).hostname.toLowerCase(); } catch (e) { return ''; }
  }

  /** 빈도 기반 핵심 키워드 후보 (한글 2글자 이상, 영문 3글자 이상) */
  function keywordCandidates(text, limit) {
    var counts = {};
    var tokens = String(text || '')
      .replace(/https?:\/\/\S+/g, ' ')
      .replace(/[^\uAC00-\uD7A3a-zA-Z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter(Boolean);
    tokens.forEach(function (t) {
      var w = stripJosa(t.toLowerCase());
      if (w.length < 2) return;
      if (/^[0-9]+$/.test(w)) return;
      if (STOPWORDS.indexOf(w) !== -1) return;
      counts[w] = (counts[w] || 0) + 1;
    });
    return Object.keys(counts)
      .map(function (k) { return { word: k, count: counts[k] }; })
      .sort(function (a, b) { return b.count - a.count; })
      .slice(0, limit || 8);
  }

  /** 부분 일치 빈도 (한국어 조사 대응) */
  function countOccurrences(haystack, needle) {
    if (!needle) return 0;
    var h = String(haystack || '').toLowerCase();
    var n = String(needle).toLowerCase().trim();
    if (!n) return 0;
    var count = 0;
    var idx = 0;
    while ((idx = h.indexOf(n, idx)) !== -1) { count++; idx += n.length; }
    return count;
  }

  /* ------------------------------------------------------------------ *
   * 3. 점검 항목
   * ------------------------------------------------------------------ */

  function pushIssue(issues, category, severity, message, fix, id) {
    issues.push({ id: id || null, category: category, severity: severity, message: message, fix: fix || '' });
  }

  function checkTitle(ctx, add) {
    var title = ctx.title || '';
    var len = countChars(title);
    var p = ctx.profile;

    if (!title.trim()) {
      add('high', '제목이 비어 있습니다.', '검색 결과에서 클릭을 부르는 제목을 넣으세요.', 'title_empty');
      return;
    }
    if (len < 10) add('high', '제목이 ' + len + '자로 너무 짧습니다.', '핵심 키워드가 들어간 ' + p.titleMin + '~' + p.titleMax + '자 제목을 권장합니다.', 'title_short');
    else if (len < p.titleMin) add('med', '제목이 ' + len + '자입니다. 권장 ' + p.titleMin + '~' + p.titleMax + '자보다 짧습니다.', '핵심 키워드 + 독자가 얻는 결과를 붙여 조금 늘리세요.', 'title_narrow');
    else if (len > p.titleMax + 10) add('high', '제목이 ' + len + '자로 목록에서 잘립니다.', p.titleMax + '자 안으로 줄이세요.', 'title_long');
    else if (len > p.titleMax) add('med', '제목이 ' + len + '자입니다. ' + p.titleMax + '자까지만 표시되는 곳이 있습니다.', '앞쪽 30자 안에 핵심을 넣으세요.', 'title_over');

    if (ctx.primaryKeyword && !title.toLowerCase().includes(ctx.primaryKeyword.toLowerCase())) {
      add('high', '제목에 핵심 키워드 「' + ctx.primaryKeyword + '」가 없습니다.', '제목 앞부분에 키워드를 자연스럽게 넣으세요.', 'title_keyword');
    }
    if (/[!?]{2,}/.test(title)) add('low', '제목에 느낌표·물음표가 반복됩니다.', '한 번만 쓰세요.', 'title_punct');
    if (emojiCount(title) >= 3) add('med', '제목에 이모지가 ' + emojiCount(title) + '개 있습니다.', '이모지는 1개 이하가 검색·피드에서 안정적입니다.', 'title_emoji');
    if (/^[\[\(【]/.test(title) && /[\]\)】]/.test(title.slice(0, 20))) {
      add('low', '제목이 대괄호로 시작합니다.', '대괄호는 키워드보다 앞에 오면 키워드 인식에 불리합니다.', 'title_bracket');
    }
  }

  function checkBody(ctx, add) {
    var body = ctx.body || '';
    var len = countChars(body);           // 공백 포함 — 국내 블로그 기준(1,500자)과 같은 척도
    var p = ctx.profile;
    var paragraphs = splitParagraphs(body);
    var sentences = splitSentences(body);

    if (!body.trim()) {
      add('high', '본문(설명)이 비어 있습니다.', '검색 유입을 위해 본문을 채우세요.', 'body_empty');
      return;
    }
    if (len < p.bodyWarn) add('high', '본문 ' + len + '자 — 내용 부족으로 노출이 제한될 수 있습니다.', '최소 ' + p.bodyMin.toLocaleString('ko-KR') + '자 이상으로 늘리세요.', 'body_veryshort');
    else if (len < p.bodyMin) add('med', '본문 ' + len + '자 — 권장 ' + p.bodyMin.toLocaleString('ko-KR') + '자에 못 미칩니다.', '사례·수치·경험을 2~3문단 더하세요.', 'body_short');

    if (paragraphs.length <= 2 && len > 300) {
      add('med', '문단이 ' + paragraphs.length + '개뿐입니다.', '3~4문장마다 문단을 나누고 소제목을 넣으세요.', 'body_oneparagraph');
    }
    if (sentences.length >= 5) {
      var lens = sentences.map(countChars);
      var avg = lens.reduce(function (a, b) { return a + b; }, 0) / lens.length;
      if (avg > 85) add('med', '평균 문장 길이가 ' + Math.round(avg) + '자입니다.', '한 문장을 40~60자로 끊으세요.', 'body_longsentence');
      else if (avg < 12) add('low', '평균 문장이 ' + Math.round(avg) + '자로 매우 짧습니다.', '문장을 이어 읽기 좋게 다듬으세요.', 'body_staccato');
      if (sentences.length >= 8 && stdDev(lens) < 8) {
        add('med', '문장 길이가 거의 균일합니다(편차 ' + stdDev(lens).toFixed(1) + ').', '짧은 문장과 긴 문장을 섞으면 사람이 쓴 느낌이 납니다.', 'body_uniform');
      }
    }
    // 같은 말로 시작하는 문장 반복
    if (sentences.length >= 6) {
      var heads = {};
      sentences.forEach(function (s) {
        var head = s.slice(0, 6);
        heads[head] = (heads[head] || 0) + 1;
      });
      var worst = Object.keys(heads).sort(function (a, b) { return heads[b] - heads[a]; })[0];
      if (worst && heads[worst] / sentences.length >= 0.4 && heads[worst] >= 3) {
        add('med', '문장 ' + heads[worst] + '개가 「' + worst + '」로 시작합니다.', '시작 표현을 바꾸세요.', 'body_repeat_start');
      }
    }
    // 소제목 유무
    var hasSubhead = /(^|\n)\s*(#{2,4}\s|■|▶|◆|\d+[\.\)]\s)/m.test(body);
    if (!hasSubhead && len > 800) {
      add('low', '소제목(중간 제목)이 없습니다.', '2~3문단마다 소제목을 넣으면 체류 시간이 늘어납니다.', 'body_noheading');
    }
  }

  function checkKeyword(ctx, add) {
    var body = ctx.body || '';
    var title = ctx.title || '';
    var kw = String(ctx.primaryKeyword || '').trim();
    if (!kw) {
      add('med', '핵심 키워드가 지정되지 않았습니다.', '검색을 노리는 키워드 1개를 정해 제목·첫 문단에 넣으세요.', 'kw_none');
      return;
    }
    var inBody = countOccurrences(body, kw);
    var chars = countChars(body) || 1;
    // 한국어는 어절 밀도(%)가 낮게 나와서 1,000자당 언급 횟수로 본다.
    var density = +(inBody / chars * 1000).toFixed(1);

    if (inBody === 0) add('high', '본문에 「' + kw + '」가 한 번도 나오지 않습니다.', '첫 100자 안에 한 번, 이후 2~3회 자연스럽게 넣으세요.', 'kw_missing');
    else if (density < 3) add('med', '「' + kw + '」가 1,000자당 ' + density + '회로 적습니다.', '2~3회 더 언급하거나 관련 소제목을 넣으세요.', 'kw_low');
    else if (density > 32) add('high', '「' + kw + '」가 1,000자당 ' + density + '회 — 키워드 반복(스터핑) 위험.', '동의어와 문장으로 풀어 쓰세요.', 'kw_stuffing');
    else if (density > 20) add('med', '「' + kw + '」가 1,000자당 ' + density + '회로 다소 많습니다.', '반복을 줄이고 사례를 늘리세요.', 'kw_high');

    if (!String(title).toLowerCase().includes(kw.toLowerCase())) {
      add('med', '제목에 「' + kw + '」가 없습니다.', '제목 앞쪽에 넣으세요.', 'kw_title');
    }
    var first100 = body.slice(0, 120);
    if (countOccurrences(first100, kw) === 0) {
      add('low', '첫 문단(120자)에 「' + kw + '」가 없습니다.', '도입부에 키워드를 한 번 넣으세요.', 'kw_intro');
    }
  }

  function checkPolicy(ctx, add) {
    var all = [ctx.title, ctx.body, ctx.description, (ctx.tags || []).join(' ')].filter(Boolean).join('\n');
    var lower = all.toLowerCase();
    var highHits = [];
    var medHits = [];

    BANNED.forEach(function (group) {
      group.words.forEach(function (w) {
        if (lower.indexOf(w.toLowerCase()) === -1) return;
        (group.level === 'high' ? highHits : medHits).push(w + '(' + group.group + ')');
      });
    });

    if (highHits.length) {
      add('high', '정책 위험 표현: ' + highHits.slice(0, 4).join(', '), '해당 표현은 노출 제한·계정 제재로 이어질 수 있습니다. 삭제하거나 맥락을 바꾸세요.', 'policy_high');
    }
    if (medHits.length) {
      add('med', '과장·저품질 표현: ' + medHits.slice(0, 4).join(', '), '근거 있는 표현으로 바꾸세요.', 'policy_med');
    }

    var tags = ctx.tags || [];
    if (tags.length > ctx.profile.tagMax) {
      add('med', '해시태그·태그가 ' + tags.length + '개입니다(권장 ' + ctx.profile.tagMax + '개 이하).', '관련도 높은 태그만 남기세요.', 'policy_tags');
    }

    var links = extractLinks(all);
    var shorteners = links.filter(function (l) {
      var h = hostOf(l);
      return SHORTENER_HOSTS.some(function (s) { return h === s || h.endsWith('.' + s); });
    });
    var risky = links.filter(function (l) {
      var h = hostOf(l);
      return RISKY_HOSTS.some(function (r) { return h.indexOf(r) !== -1; });
    });
    if (risky.length) add('high', '위험 도메인 링크 ' + risky.length + '개가 있습니다.', '해당 링크를 제거하세요.', 'policy_risky_link');
    if (shorteners.length) add('med', '단축 URL ' + shorteners.length + '개 — 스팸 필터가 경계합니다.', '원래 주소로 바꾸세요.', 'policy_shortlink');
    if (links.length > ctx.profile.linkMax) {
      add('med', '외부 링크가 ' + links.length + '개입니다(권장 ' + ctx.profile.linkMax + '개 이하).', '본문 링크를 줄이고 필요한 링크만 남기세요.', 'policy_links');
    }
    if (/쿠팡파트너스|제휴|어필리에이트|affiliate|공동구매/i.test(all) && !/대가|수수료를 받|제공받/.test(all)) {
      add('low', '제휴·구매 링크가 있으나 대가 표기가 없습니다.', '「이 글은 수수료를 제공받습니다」 같은 문구를 넣으세요.', 'policy_disclosure');
    }
  }

  function checkTags(ctx, add) {
    var tags = (ctx.tags || []).map(function (t) { return String(t).trim(); }).filter(Boolean);
    var p = ctx.profile;
    if (!tags.length) {
      add('low', '태그·해시태그가 없습니다.', p.tagMin + '~' + p.tagMax + '개를 추가하세요.', 'tags_none');
      return;
    }
    if (tags.length < p.tagMin) add('low', '태그가 ' + tags.length + '개입니다(권장 ' + p.tagMin + '개 이상).', '검색될 만한 동의어 태그를 더하세요.', 'tags_few');
    if (tags.length > p.tagMax) add('med', '태그가 ' + tags.length + '개 — 과다 태그는 감점 요인이 됩니다.', p.tagMax + '개 이하로 줄이세요.', 'tags_many');
    var seen = {};
    var dup = [];
    tags.forEach(function (t) {
      var k = t.toLowerCase().replace(/^#/, '');
      if (seen[k]) dup.push(t); else seen[k] = 1;
    });
    if (dup.length) add('low', '중복 태그: ' + dup.slice(0, 3).join(', '), '중복을 지우고 다른 키워드로 바꾸세요.', 'tags_dup');
    var longOnes = tags.filter(function (t) { return countChars(t.replace(/^#/, '')) > 20; });
    if (longOnes.length) add('low', '너무 긴 태그 ' + longOnes.length + '개', '20자 이내로 줄이세요.', 'tags_long');
    if (ctx.primaryKeyword && !seen[ctx.primaryKeyword.toLowerCase()]) {
      add('med', '핵심 키워드 「' + ctx.primaryKeyword + '」가 태그에 없습니다.', '첫 번째 태그로 넣으세요.', 'tags_keyword');
    }
  }

  function checkAi(ctx, add) {
    var text = [ctx.title, ctx.body, ctx.description].filter(Boolean).join('\n');
    if (!text.trim()) return;

    // 마크다운 잔여 기호
    var mdHits = [];
    if (/\*\*[^*\n]+\*\*/.test(text)) mdHits.push('**굵게**');
    if (/(^|\n)\s*#{1,6}\s/.test(text)) mdHits.push('### 제목');
    if (/(^|\n)\s*-{3,}\s*($|\n)/.test(text)) mdHits.push('--- 구분선');
    if (/(^|\n)\s*\|\s*[^\n]*\|/.test(text)) mdHits.push('| 표 |');
    if (/\[[^\]\n]+\]\([^)\n]+\)/.test(text)) mdHits.push('[링크](주소)');
    if (/`{1,3}[^`\n]+`{1,3}/.test(text)) mdHits.push('`코드`');
    if (mdHits.length) {
      add('high', '마크다운 기호가 그대로 남아 있습니다: ' + mdHits.join(', '), '에디터에서 서식으로 바꾸거나 기호를 지우세요.', 'ai_markdown');
    }

    // AI 상투어
    var phraseHits = [];
    AI_PHRASES.forEach(function (p) {
      var c = countOccurrences(text, p);
      if (c > 0) phraseHits.push(p + (c > 1 ? '×' + c : ''));
    });
    if (phraseHits.length >= 6) {
      add('high', 'AI 상투 표현이 ' + phraseHits.length + '종 나옵니다: ' + phraseHits.slice(0, 5).join(', '), '한 문장씩 내 말로 다시 쓰세요.', 'ai_phrases');
    } else if (phraseHits.length >= 3) {
      add('med', 'AI 상투 표현 ' + phraseHits.length + '종: ' + phraseHits.join(', '), '절반 이상 다른 표현으로 바꾸세요.', 'ai_phrases_med');
    } else if (phraseHits.length) {
      add('low', 'AI 상투 표현: ' + phraseHits.join(', '), '한두 개만 바꿔도 인상이 달라집니다.', 'ai_phrases_low');
    }

    // 접속사 남발
    ['또한', '따라서', '그러나', '즉,'].forEach(function (w) {
      var c = countOccurrences(text, w);
      if (c >= 4) add('med', '「' + w + '」를 ' + c + '번 썼습니다.', '절반은 지우거나 문장을 이어 붙이세요.', 'ai_conj_' + w);
    });

    // 종결어미 균일
    var sentences = splitSentences(ctx.body || '');
    if (sentences.length >= 10) {
      var formal = sentences.filter(function (s) { return /(습니다|입니다|합니다|됩니다)[.!?]?$/.test(s); }).length;
      if (formal / sentences.length > 0.9) {
        add('med', '문장 ' + sentences.length + '개 중 ' + formal + '개가 「~습니다」로 끝납니다.', '의문·감탄·짧은 단문을 섞으세요.', 'ai_ending');
      }
    }

    // 불릿 나열 비율
    var lines = String(ctx.body || '').split('\n').filter(function (l) { return l.trim(); });
    if (lines.length >= 8) {
      var bullets = lines.filter(function (l) { return /^\s*([-*•·]|\d+[.)])\s+/.test(l); }).length;
      if (bullets / lines.length > 0.5) {
        add('med', '줄 ' + lines.length + '개 중 ' + bullets + '개가 목록 형식입니다.', '목록은 3~5개만 쓰고 나머지는 문장으로 풀어 쓰세요.', 'ai_bullets');
      }
    }

    // 이모지 남발
    var em = emojiCount(text);
    if (em >= 8) add('low', '이모지 ' + em + '개 — 과하면 광고처럼 보입니다.', '3개 이하로 줄이세요.', 'ai_emoji');
  }

  /* ------------------------------------------------------------------ *
   * 4. 종합
   * ------------------------------------------------------------------ */

  var CATEGORIES = [
    { id: 'title', label: '제목', max: 15, fn: checkTitle },
    { id: 'body', label: '본문', max: 20, fn: checkBody },
    { id: 'keyword', label: '키워드', max: 20, fn: checkKeyword },
    { id: 'policy', label: '정책·금칙어', max: 20, fn: checkPolicy },
    { id: 'tags', label: '태그', max: 10, fn: checkTags },
    { id: 'ai', label: 'AI 쇠맛·마크다운', max: 15, fn: checkAi }
  ];

  var DEDUCT = { high: 6, med: 3, low: 1 };

  function analyze(input) {
    input = input || {};
    var platform = PROFILES[input.platform] ? input.platform : 'naver';
    var tags = input.tags || [];
    if (typeof tags === 'string') {
      tags = tags.split(/[,\s#]+/).filter(Boolean);
    }
    var body = input.body || '';
    var description = input.description || '';
    var ctx = {
      platform: platform,
      profile: PROFILES[platform],
      title: String(input.title || ''),
      body: body,
      description: description,
      tags: tags,
      url: input.url || '',
      primaryKeyword: ''
    };

    // 키워드가 없으면 빈도로 추정
    var auto = false;
    if (input.primaryKeyword && String(input.primaryKeyword).trim()) {
      ctx.primaryKeyword = String(input.primaryKeyword).trim();
    } else {
      var cands = keywordCandidates([ctx.title, body, description].join(' '), 1);
      if (cands.length) { ctx.primaryKeyword = cands[0].word; auto = true; }
    }

    var issues = [];
    var categories = CATEGORIES.map(function (cat) {
      var list = [];
      var add = function (severity, message, fix, id) {
        pushIssue(list, cat.id, severity, message, fix, id);
      };
      cat.fn(ctx, add);
      var penalty = list.reduce(function (a, i) { return a + (DEDUCT[i.severity] || 1); }, 0);
      var score = Math.max(0, cat.max - penalty);
      // 제목·본문이 아예 비어 있으면 해당 영역은 0점
      if (list.some(function (i) { return i.id === 'title_empty' || i.id === 'body_empty'; })) score = 0;
      list.forEach(function (i) { issues.push(i); });
      return { id: cat.id, label: cat.label, score: score, max: cat.max, count: list.length };
    });

    var score = categories.reduce(function (a, c) { return a + c.score; }, 0);
    var highCount = issues.filter(function (i) { return i.severity === 'high'; }).length;
    if (highCount > 1) score -= Math.min(24, (highCount - 1) * 6);
    // 정책 위반 표현은 다른 영역이 좋아도 발행할 수 없는 수준으로 묶는다.
    if (issues.some(function (i) { return i.id === 'policy_high' || i.id === 'policy_risky_link'; })) {
      score = Math.min(score, 40);
    }
    score = Math.max(0, Math.min(100, Math.round(score)));

    var stats = {
      titleChars: countChars(ctx.title),
      titleCharsNoSpace: countCharsNoSpace(ctx.title),
      bodyChars: countChars(body),
      bodyCharsCompact: countCharsNoSpace(body),
      paragraphs: splitParagraphs(body).length,
      sentences: splitSentences(body).length,
      avgSentenceLength: (function () {
        var s = splitSentences(body);
        if (!s.length) return 0;
        return Math.round(s.reduce(function (a, x) { return a + countChars(x); }, 0) / s.length);
      })(),
      keywords: keywordCandidates([ctx.title, body, description].join(' '), 8),
      primaryKeyword: ctx.primaryKeyword,
      keywordAuto: auto,
      keywordCount: ctx.primaryKeyword ? countOccurrences(body, ctx.primaryKeyword) : 0,
      keywordDensity: ctx.primaryKeyword && countChars(body)
        ? +(countOccurrences(body, ctx.primaryKeyword) / countChars(body) * 1000).toFixed(1)
        : 0,
      tags: tags.length,
      links: extractLinks([ctx.title, body, description].join(' ')).length,
      emoji: emojiCount([ctx.title, body].join(' ')),
      markdown: /\*\*|(^|\n)#{2,}\s|\[[^\]]+\]\(/.test([ctx.title, body].join('\n'))
    };

    return {
      platform: platform,
      platformLabel: PROFILES[platform].label,
      score: score,
      grade: score >= 85 ? '좋음' : score >= 70 ? '양호' : score >= 50 ? '개선 필요' : '위험',
      categories: categories,
      issues: issues,
      stats: stats,
      suggestions: buildSuggestions(ctx, stats, issues)
    };
  }

  function buildSuggestions(ctx, stats, issues) {
    var out = [];
    var has = function (id) { return issues.some(function (i) { return i.id === id; }); };

    if (has('ai_markdown') || /\*\*|###/.test(ctx.body)) {
      out.push({
        id: 'clean_markdown',
        label: '마크다운 기호 지운 본문',
        text: cleanMarkdown(ctx.body)
      });
    }
    if (has('title_emoji') || has('title_long') || countChars(ctx.title) > ctx.profile.titleMax) {
      out.push({
        id: 'clean_title',
        label: '정리한 제목(' + Math.min(countChars(ctx.title), ctx.profile.titleMax) + '자)',
        text: shortenTitle(ctx.title, ctx.profile.titleMax)
      });
    }
    if (has('tags_none') || has('tags_few') || has('tags_many')) {
      var titleLower = (ctx.title || '').toLowerCase();
      var strong = stats.keywords.filter(function (k) {
        return k.count >= 2 || titleLower.indexOf(k.word) !== -1;
      }).map(function (k) { return k.word; });
      var base = [ctx.primaryKeyword].concat(strong.length >= 3 ? strong : stats.keywords.map(function (k) { return k.word; }));
      var tags = [];
      base.forEach(function (t) {
        if (!t) return;
        if (tags.indexOf(t) === -1) tags.push(t);
      });
      out.push({
        id: 'suggest_tags',
        label: '추천 태그 ' + Math.min(tags.length, ctx.profile.tagMax) + '개',
        text: tags.slice(0, ctx.profile.tagMax).join(', ')
      });
    }
    if (has('body_short') || has('body_veryshort') || has('body_oneparagraph')) {
      out.push({
        id: 'body_plan',
        label: '본문 보강 체크리스트',
        text: [
          '1) 독자가 겪는 상황 1문장 (첫 문단, 키워드 포함)',
          '2) 내 경험·수치 2가지',
          '3) 방법·순서 3단계 (소제목 2개)',
          '4) 흔한 실수 1가지 + 해결',
          '5) 마무리: 다음에 할 일 1문장'
        ].join('\n')
      });
    }
    if (ctx.primaryKeyword && !(ctx.title || '').toLowerCase().includes(ctx.primaryKeyword.toLowerCase())) {
      out.push({
        id: 'title_with_keyword',
        label: '키워드 넣은 제목 예시',
        text: ctx.primaryKeyword + ' — ' + (ctx.title || '').replace(/^[\[\(【].*?[\]\)】]\s*/, '').slice(0, Math.max(6, ctx.profile.titleMax - countChars(ctx.primaryKeyword) - 3))
      });
    }
    return out;
  }

  function cleanMarkdown(text) {
    return String(text || '')
      .replace(/^\s*\|[\s:|-]+\|\s*$/gm, '')
      .replace(/^\s*[-*_]\s*[-*_]\s*[-*_][-*_\s]*$/gm, '')
      .replace(/```[\s\S]*?```/g, function (m) { return m.replace(/```[a-z]*\n?/g, ''); })
      .replace(/\*\*([^*]+)\*\*/g, '$1')
      .replace(/__([^_]+)__/g, '$1')
      .replace(/(^|\s)\*([^*\n]+)\*/g, '$1$2')
      .replace(/~~([^~]+)~~/g, '$1')
      .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
      .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '$1 ($2)')
      .replace(/`([^`]+)`/g, '$1')
      .replace(/^\s*#{1,6}\s+/gm, '')
      .replace(/^\s*>\s?/gm, '')
      .replace(/^\s*[-*+]\s+/gm, '· ')
      .replace(/^\s*-{3,}\s*$/gm, '')
      .replace(/^\s*\|(.*)\|\s*$/gm, function (line) {
        return line.replace(/^\s*\|\s?|\s?\|\s*$/g, '').split('|').map(function (c) { return c.trim(); }).join(' · ');
      })
      .replace(/\n{3,}/g, '\n\n')
      .trim();
  }

  function shortenTitle(title, max) {
    var t = String(title || '')
      .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, '')
      .replace(/[*#`_|>]/g, '')
      .replace(/\s{2,}/g, ' ')
      .replace(/^[\s\-–—:]+|[\s\-–—:]+$/g, '');
    if (countChars(t) <= max) return t;
    var cut = Array.from(t).slice(0, max - 1).join('');
    var lastSpace = cut.lastIndexOf(' ');
    if (lastSpace > max * 0.6) cut = cut.slice(0, lastSpace);
    return cut.trim() + '…';
  }

  var API = {
    PROFILES: PROFILES,
    BANNED: BANNED,
    AI_PHRASES: AI_PHRASES,
    CATEGORIES: CATEGORIES,
    analyze: analyze,
    keywordCandidates: keywordCandidates,
    stripJosa: stripJosa,
    cleanMarkdown: cleanMarkdown,
    shortenTitle: shortenTitle,
    countOccurrences: countOccurrences,
    countChars: countChars,
    extractLinks: extractLinks,
    splitSentences: splitSentences,
    stdDev: stdDev
  };

  root.CSCCAnalyzer = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof globalThis !== 'undefined' ? globalThis : this);
