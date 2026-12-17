/* phi-mask 엔진: 글에서 개인정보를 찾아(detect) 표시로 바꾸고(mask) 되돌린다(restore).
   브라우저(window.PhiMask)와 node(require) 양쪽에서 쓴다. 네트워크를 쓰지 않는다. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.PhiMask = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /* ── 종류 ─────────────────────────────────────────── */
  // type → [묶음, 표시 이름]
  var TYPES = {
    custom:   ['custom',  '가림'],
    rrn:      ['id',      '주민번호'],
    email:    ['contact', '이메일'],
    phone:    ['contact', '전화'],
    birth:    ['date',    '생년월일'],
    id:       ['id',      '번호'],
    patient:  ['name',    '환자'],
    staff:    ['name',    '의료진'],
    person:   ['name',    '인물'],
    address:  ['contact', '주소'],
    date:     ['date',    '날짜'],
    hospital: ['place',   '병원'],
    room:     ['place',   '병실'],
    age:      ['age',     '나이']
  };
  var GROUPS = [
    ['name', '이름'], ['date', '날짜'], ['id', '번호'], ['contact', '연락처·주소'],
    ['place', '병원·병실'], ['age', '90세 이상'], ['custom', '직접 가림']
  ];
  var PRI = ['custom', 'rrn', 'email', 'phone', 'birth', 'id', 'patient', 'staff', 'person',
             'address', 'date', 'hospital', 'room', 'age'];

  /* ── 이름 규칙에 쓰는 낱말 ─────────────────────────── */
  var SURNAMES = '김이박최정강조윤장임한오서신권황안송류유전홍고문양손배백허남심노하곽성차주우구민진지엄채원천방공현함변염여추도소석선설마길연위표명반라왕금옥육맹탁봉';
  var SURNAMES2 = ['남궁', '황보', '제갈', '선우', '사공', '서문', '독고', '동방'];
  var GIVEN = '가강건경관광구규근기길나남다대덕도동두라란람래련령로리린림만명문미민범병보복봉빈상서석선설섭성세소솔송수숙순승시식신아안애양연열엽영예옥완용우욱운웅원유윤율은익인일임자재정제종주준중지진찬창채철춘충태택하학한해헌혁현형혜호홍화환효훈휘희흥균금단담루별봄새샘슬온을이초평필향탁표국권겸결곤늘랑목묵백삼훤름빛';
  // 성씨로 시작하고 이름 글자로 이루어졌지만 이름이 아닌 낱말
  var NOT_NAME = ('전임의 전문의 장인 하나 주임 조현병 유전성 전신성 신경성 선천성 정상인 성인 노인 여성 남성 ' +
    '이전 이번 이런 현재 최근 주요 양성 음성 정상 안정 진행 조기 초기 전원 신규 임신 유산 원내 한국 한명 ' +
    '여러 모든 일반 민간 정신 지인 연인 주인 성도 신도 고인 장애인 한국인 소아 남아 여아 고령 노령 고령자 ' +
    '연구 연구자 연구원 이용자 유병자 지원자 양성자 전기 주기 정기 장기 하지 선생 원장 여러분 이분 ' +
    '전신 정신과 신경 신장 심장 우울 안내 주의 주로 이상 이하 이후 이내 이미 이제 정도 정리 지금 지난 ' +
    '진단 진료 조금 조치 유지 유의 전체 전달 전화 한번 한참 현상 성상 성별 성명 구성 구분 고민 고지 ' +
    '공유 공지 문의 문진 민원 반영 방문 배정 변경 서명 선정 설명 소견 손상 송부 신청 신환 안정 양호 ' +
    '연기 연장 연세 오전 오후 우선 원인 유선 임의 장애 전신 조정 주문 지원 지정 차이 채용 천천 추정 ' +
    '소화기 정형 성형 이식 배상 올림 도움 도착 하루 하나님 함께 허용 현지인 홍보 고유 고정 남은 노인성 마음 명의 반대 변동 봉합').split(' ');
  var NOT_VALUE = ['미상', '없음', '해당없음', '본인', '동일', '상동', '확인', '미기재', '익명', '비공개',
                   '남자', '여자', '남성', '여성', '선생님', '교수님', '미정', '불명'];
  var HOSP_STOP = ('타 외부 개인 대학 종합 상급종합 요양 로컬 동네 근처 인근 해당 다른 본 국회 전문 일반 지역 ' +
    '협력 연고지 일차 이차 삼차 한방 치과 정신 재활 어린이 동물 시 구 도 군 타과 상급 공공 민간 국립 ' +
    '시립 도립 군 대형 중소 소형 이 그 저 우리 같은 어느 모든 각 큰 작은 준종합').split(' ');

  function isSurname(w) {
    return SURNAMES.indexOf(w[0]) >= 0 || SURNAMES2.indexOf(w.slice(0, 2)) >= 0;
  }
  // 성 + 이름 글자로 된 한글 이름처럼 보이는가
  function nameLike(w) {
    if (!/^[가-힣]{2,4}$/.test(w) || NOT_NAME.indexOf(w) >= 0) return false;
    var s2 = SURNAMES2.indexOf(w.slice(0, 2)) >= 0 && w.length >= 3;
    if (!s2 && SURNAMES.indexOf(w[0]) < 0) return false;
    var rest = w.slice(s2 ? 2 : 1);
    for (var i = 0; i < rest.length; i++) if (GIVEN.indexOf(rest[i]) < 0) return false;
    return true;
  }

  function esc(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
  function validMD(m, d) { return m >= 1 && m <= 12 && d >= 1 && d <= 31; }

  var MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };

  /* ── 찾기 ─────────────────────────────────────────── */
  function detect(text, opts) {
    opts = opts || {};
    var raw = [];
    var thisYY = (opts.today ? new Date(opts.today) : new Date()).getFullYear() % 100;

    function add(s, e, type, extra) {
      while (s < e && /\s/.test(text[s])) s++;
      while (e > s && /\s/.test(text[e - 1])) e--;
      if (e <= s) return;
      var o = { start: s, end: e, type: type, text: text.slice(s, e) };
      if (extra) for (var k in extra) o[k] = extra[k];
      raw.push(o);
    }
    function each(re, fn) {
      re.lastIndex = 0;
      var m;
      while ((m = re.exec(text))) {
        if (m[0] === '') { re.lastIndex++; continue; }
        fn(m);
      }
    }
    function grp(m, n) { return m.indices[n]; }

    // 직접 넣은 낱말
    (opts.extra || []).forEach(function (term) {
      term = String(term).trim();
      if (!term) return;
      each(new RegExp(esc(term), 'gi'), function (m) { add(m.index, m.index + m[0].length, 'custom'); });
    });

    // 주민등록번호 (뒷자리가 이미 가려진 것도)
    each(/(?<!\d)\d{6}\s?[-–]\s?[1-8](?:\d{6}|[\d*Xx●○]{6})(?!\d)/g, function (m) {
      add(m.index, m.index + m[0].length, 'rrn');
    });
    each(/(?<!\d)(\d{2})(\d{2})(\d{2})[1-8]\d{6}(?!\d)/g, function (m) {
      if (validMD(+m[2], +m[3])) add(m.index, m.index + m[0].length, 'rrn');
    });

    each(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, function (m) {
      add(m.index, m.index + m[0].length, 'email');
    });

    each(/(?<![\d-])(?:\+82[-\s]?)?0?1[016-9][-.\s]?\d{3,4}[-.\s]?\d{4}(?![\d-])/g, function (m) {
      add(m.index, m.index + m[0].length, 'phone');
    });
    each(/(?<![\d-])0(?:2|[3-6]\d)[-.)\s]\s?\d{3,4}[-.\s]\d{4}(?![\d-])/g, function (m) {
      add(m.index, m.index + m[0].length, 'phone');
    });

    // 이름표가 붙은 번호
    var ID_LABEL = '(?:환자\\s?(?:등록)?\\s?번호|등록\\s?번호|병록\\s?번호|차트\\s?번호|수진자?\\s?번호|접수\\s?번호|' +
      '검체\\s?번호|처방\\s?번호|바코드(?:\\s?번호)?|보험증?\\s?번호|증\\s?번호|면허\\s?번호|의사\\s?면허|사번|' +
      '[Cc]hart\\s?(?:[Nn]o\\.?|#)|MRN|[Pp]atient\\s?ID|PID|[Pp]t\\.?\\s?ID|[Uu]nit\\s?[Nn]o\\.?|' +
      '[Aa]ccession\\s?(?:[Nn]o\\.?|#)|[Ss]pecimen\\s?(?:[Nn]o\\.?|ID)|[Hh]osp(?:ital)?\\.?\\s?[Nn]o\\.?|ID)';
    each(new RegExp('(?<![A-Za-z가-힣])' + ID_LABEL + '\\s*[:：#]?\\s*(?:제\\s?)?([A-Za-z0-9][A-Za-z0-9-]{3,})', 'dg'), function (m) {
      if (/\d/.test(m[1])) add(grp(m, 1)[0], grp(m, 1)[1], 'id');
    });

    /* 날짜 */
    var dates = [];
    function addDate(s, e, y, mo, d) {
      if (y && !validMD(mo, d)) return;
      dates.push({ s: s, e: e, y: y, m: mo, d: d });
    }
    each(/(?<!\d)(?<!\d\.)((?:19|20)\d{2})\s?([-.\/])\2?\s?(\d{1,2})\s?\2\s?(\d{1,2})(?!\d)/g, function (m) {
      addDate(m.index, m.index + m[0].length, +m[1], +m[3], +m[4]);
    });
    each(/((?:19|20)\d{2})\s?년\s?(\d{1,2})\s?월\s?(\d{1,2})\s?일/g, function (m) {
      addDate(m.index, m.index + m[0].length, +m[1], +m[2], +m[3]);
    });
    each(/(?<![\d.\/-])(\d{2})([-.\/])(\d{1,2})\2(\d{1,2})(?![\d\/-]|\.\d)/g, function (m) {
      var yy = +m[1];
      addDate(m.index, m.index + m[0].length, (yy <= thisYY + 1 ? 2000 : 1900) + yy, +m[3], +m[4]);
    });
    each(/(?<!\d)((?:19|20)\d{2})(0[1-9]|1[0-2])(0[1-9]|[12]\d|3[01])(?!\d)/g, function (m) {
      addDate(m.index, m.index + m[0].length, +m[1], +m[2], +m[3]);
    });
    each(/\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+((?:19|20)\d{2})\b/gi, function (m) {
      addDate(m.index, m.index + m[0].length, +m[3], MONTHS[m[1].toLowerCase()], +m[2]);
    });
    each(/\b(\d{1,2})(?:st|nd|rd|th)?\s+(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.?,?\s+((?:19|20)\d{2})\b/gi, function (m) {
      addDate(m.index, m.index + m[0].length, +m[3], MONTHS[m[2].toLowerCase()], +m[1]);
    });
    // 해와 달만: 2024.08, 2026년 7월 → 그 달 1일로 센다
    each(/(?<!\d)(?<!\d\.)((?:19|20)\d{2})\.\s?(0?[1-9]|1[0-2])(?!\d|\.\s?\d|\.\.|\s?[-\/]\s?\d{1,2}(?!\d))/g, function (m) {
      addDate(m.index, m.index + m[0].length, +m[1], +m[2], 1);
    });
    each(/((?:19|20)\d{2})\s?년\s?(\d{1,2})\s?월(?!\s?\d)/g, function (m) {
      addDate(m.index, m.index + m[0].length, +m[1], +m[2], 1);
    });
    dates.sort(function (a, b) { return a.s - b.s || b.e - a.e; });

    /* 해가 없는 날짜: 바로 앞에 나온 온전한 날짜의 해를 따른다(없으면 첫 날짜의 해) */
    var full = dates.slice();
    function shortDate(s, e, mo, d) {
      if (!validMD(mo, d)) return;
      var y = 0;
      for (var i = 0; i < full.length; i++) {
        if (full[i].s < e && s < full[i].e) return;   // 이미 잡힌 날짜의 일부
        if (full[i].s < s) y = full[i].y;
      }
      if (!y && full.length) y = full[0].y;
      dates.push({ s: s, e: e, y: y, m: mo, d: d });
    }
    function md(re, mi, di) {
      each(re, function (m) { shortDate(m.indices[mi][0], m.indices[di][1], +m[mi], +m[di]); });
    }
    md(/(?<![\d년]\s?)(?<!\d)(\d{1,2})\s?월\s?(\d{1,2})\s?일/dg, 1, 2);
    // 12/04: 10/10 같은 점수와 헷갈리지 않게 두 수가 같으면 두고, 둘 다 두 자리일 때만
    each(/(?<![\d\/.:-])(0[1-9]|1[0-2])\/(0[1-9]|[12]\d|3[01])(?![\d\/.:-]|\s?(?:점|mmHg|회|개|번))/g, function (m) {
      if (m[1] !== m[2]) shortDate(m.index, m.index + m[0].length, +m[1], +m[2]);
    });
    // 04.08, 03-07: 달이 0으로 시작하면 소수가 아니다
    md(/(?<![\d.\/:-])(0[1-9])[.-](0[1-9]|[12]\d|3[01])(?!\d|[.\/:]\d)/dg, 1, 2);
    // ~ 11-21, ~03-18: 물결 뒤. 앞이 숫자면 참고치 범위(0.95~2.56)라 두고 본다
    md(/(?<![\d.]\s?)~\s?(1[0-2]|0?[1-9])[-.](0?[1-9]|[12]\d|3[01])(?!\d|[.\/:]\d)/dg, 1, 2);
    // 줄 맨 앞의 5.21, 6.03, 8/18 (경과기록의 날짜 줄)
    md(/^[ \t]*(1[0-2]|0?[1-9])\.(0?[1-9]|[12]\d|3[01])(?=[ \t]|$)/dgm, 1, 2);
    each(/^[ \t]*(1[0-2]|0?[1-9])\/(0?[1-9]|[12]\d|3[01])(?=[ \t]+\S)/dgm, function (m) {
      if (+m[1] !== +m[2]) shortDate(m.indices[1][0], m.indices[2][1], +m[1], +m[2]);
    });
    // 2.27 Adm, 1.17부터: 뒤에 입원·기간을 뜻하는 말이 올 때
    md(/(?<![\d.\/-])(1[0-2]|[1-9])\.(0?[1-9]|[12]\d|3[01])(?=\s?(?:adm\b|Adm\b|ADM\b|부터|까지|입원|퇴원))/dg, 1, 2);

    // 생년월일: 이름표 바로 뒤의 날짜
    var birthAt = {};
    each(/(?:생년월일|생\s?일|출생일|DOB|D\.O\.B\.?|[Dd]ate\s[Oo]f\s[Bb]irth|[Bb]irth\s?[Dd]ate|[Bb]irth)\s*[:：]?\s*/g, function (m) {
      var at = m.index + m[0].length;
      var hit = false;
      dates.forEach(function (d) { if (d.s === at) { birthAt[d.s] = 1; hit = true; } });
      if (!hit) {
        var six = /^\d{6}(?!\d)/.exec(text.slice(at, at + 8));
        if (six) add(at, at + 6, 'birth');
      }
    });
    dates.forEach(function (d) {
      if (birthAt[d.s]) add(d.s, d.e, 'birth');
      else add(d.s, d.e, 'date', { date: d.y ? { y: d.y, m: d.m, d: d.d } : null });
    });

    /* 이름 */
    var names = {};   // 글자 → 종류 (문서 전체에 퍼뜨린다)
    var NAME_PRI = { patient: 0, staff: 1, person: 2 };
    function addName(s, e, type) {
      var w = text.slice(s, e).trim();
      if (w.length < 2) return;
      add(s, e, type);
      if (/[*○●]/.test(w)) return;
      if (!(w in names) || NAME_PRI[type] < NAME_PRI[names[w]]) names[w] = type;
    }
    var KO = '[가-힣][가-힣*○●]{1,3}';
    var EN = "[A-Z][A-Za-z'-]+(?:,?[ \\t]+[A-Z][A-Za-z'-]+){0,2}";
    function labeled(labelRe, sep, type, needSurname) {
      each(new RegExp('(?<![A-Za-z가-힣])(?:' + labelRe + ')' + sep + '(' + KO + '|' + EN + ')', 'dg'), function (m) {
        var s = grp(m, 1)[0], w = m[1];
        if (/^[가-힣]/.test(w)) {
          w = w.replace(/(님|씨|환자|교수|선생)$/, '');
          if (w.length > 2) w = w.replace(/(은|는|이|가|의|을|를)$/, function (p) { return nameLike(w) ? p : ''; });
          if (w.length < 2 || NOT_VALUE.indexOf(w) >= 0 || NOT_NAME.indexOf(w) >= 0) return;
          if (needSurname && !isSurname(w)) return;
        } else if (/^(Unknown|None|N\/A|Male|Female|The|This|No|Not)\b/.test(w)) return;
        addName(s, s + w.length, type);
      });
    }
    var COLON = '\\s*[:：]\\s*';
    labeled('환자\\s?(?:성명|이름|명)|성\\s?명|수진자\\s?명?|피검자\\s?명?|[Pp]atient\\s?[Nn]ame|[Pp]t\\.?\\s?[Nn]ame|[Nn]ame|환자', COLON, 'patient', false);
    labeled('이\\s?름', COLON, 'patient', true);
    labeled('환자\\s?(?:성명|명)|성\\s?명|수진자\\s?명', '[ \\t]+', 'patient', true);
    labeled('보호자\\s?(?:성명|명)?|배우자|대리인|연락인', COLON, 'person', false);
    labeled('[가-힣]{1,4}의사|수신의|회신의|협진의|시행의|시술의|검사의|확인의|서명의|' +
            '(?:최초|최종)\\s?(?:작성|수정|서명|확인)자?|입력자|수정자|주치의|담당\\s?의사?|담당\\s?교수|지정의|의뢰\\s?의사?|처방\\s?의사?|판독\\s?의사?|집도의|수술의|마취의|' +
            '전공의|진료\\s?의사?|작성자|기록자|검사자|보고자|확인자|서명|담당\\s?간호사|간호사|' +
            '[Aa]ttending|[Pp]hysician|[Dd]octor|[Rr]eferring(?:\\s[Pp]hysician)?|[Rr]eported\\sby|[Ss]igned\\sby|[Rr]eader',
            COLON, 'staff', false);
    each(new RegExp('\\bDr\\.?\\s?(' + KO + '|[A-Z][a-z]+(?:\\s[A-Z][a-z]+)?)', 'dg'), function (m) {
      addName(grp(m, 1)[0], grp(m, 1)[1], 'staff');
    });
    each(/(?<![가-힣])([가-힣]{2,4})\s?(?:M\.?D\.?|R\.?N\.?)(?![A-Za-z])/dg, function (m) {
      if (nameLike(m[1])) addName(grp(m, 1)[0], grp(m, 1)[1], 'staff');
    });
    // 이름(번호): 홍길동(1234567) — 일곱 자리부터는 환자 번호, 그보다 짧으면 직원 번호로 본다
    each(/(?<![가-힣])([가-힣]{2,4})\s?\(\s?#?(\d{4,10})\s?\)/dg, function (m) {
      var w = m[1];
      if (!isSurname(w) || NOT_NAME.indexOf(w) >= 0 || NOT_VALUE.indexOf(w) >= 0) return;
      addName(grp(m, 1)[0], grp(m, 1)[1], m[2].length >= 7 ? 'patient' : 'staff');
      add(grp(m, 2)[0], grp(m, 2)[1], 'id');
    });
    each(/[\[(]\s?#(\d{4,10})\s?[\])]/dg, function (m) { add(grp(m, 1)[0], grp(m, 1)[1], 'id'); });
    // 과 약자 뒤 괄호 안의 이름: EM(김철수), GS(박영희)
    each(/\b[A-Z]{2,5}\(\s?([가-힣]{2,4})\s?\)/dg, function (m) {
      if (isSurname(m[1]) && NOT_NAME.indexOf(m[1]) < 0) addName(grp(m, 1)[0], grp(m, 1)[1], 'staff');
    });
    // 표의 칸에 홀로 든 세 글자 이름(검사자·확인자 칸): 앞뒤가 두 칸 넘게 비어 있거나 탭
    each(/(?<=[ \u3000]{2}|\t)([가-힣]{3,4})(?=[ \u3000]{2}|\t|[ \t]*$)/dgm, function (m) {
      if (nameLike(m[1])) addName(grp(m, 1)[0], grp(m, 1)[1], 'staff');
    });
    // 직급 뒤의 이름: R2 김철수, 전공의 3년차 김철수
    each(/(?:\bR[1-4]|\d\s?년차|인턴|전임의|펠로우|[Ff]ellow|\bNP|\bPA|\bRN)\s+([가-힣]{2,4})(?![가-힣])/dg, function (m) {
      if (nameLike(m[1])) addName(grp(m, 1)[0], grp(m, 1)[1], 'staff');
    });
    // 맺음말 앞의 이름: 김철수 배상, 김철수(12345) 드림
    each(/(?<![가-힣])([가-힣]{2,4})\s?(?:[\[(][^\])\n]{1,12}[\])]\s?)?(?:배상|드림|올림)(?![가-힣])/dg, function (m) {
      if (nameLike(m[1])) addName(grp(m, 1)[0], grp(m, 1)[1], 'staff');
    });
    // 호칭 앞의 이름: 김철수 환자, 박영희 교수님, 홍길동님
    each(/(?<![가-힣])([가-힣]{2,4})\s?(님|씨|환자|환아|교수|선생|쌤|간호사|과장|원장|전문의|전공의|주치의)/dg, function (m) {
      var w = m[1], suf = m[2];
      if (!nameLike(w)) return;
      var type = /환자|환아/.test(suf) ? 'patient' : /님|씨/.test(suf) ? 'person' : 'staff';
      if (type === 'patient' && w.length < 3) return;
      addName(grp(m, 1)[0], grp(m, 1)[1], type);
    });
    // 이미 가려 쓴 이름: 김*수, 홍○○
    each(/(?<![가-힣])[가-힣][*○●]{1,3}[가-힣]?(?![가-힣])/g, function (m) {
      if (isSurname(m[0])) add(m.index, m.index + m[0].length, 'person');
    });
    // 찾은 이름은 문서 어디에 있든 가린다
    Object.keys(names).forEach(function (w) {
      var re = /^[가-힣]/.test(w)
        ? new RegExp((w.length < 3 ? '(?<![가-힣])' : '') + esc(w), 'g')
        : new RegExp('\\b' + esc(w) + '\\b', 'gi');
      each(re, function (m) { add(m.index, m.index + m[0].length, names[w]); });
    });

    /* 주소 */
    each(/(?:주\s?소|거주지|현주소|[Aa]ddress)\s*[:：]\s*([^\n\t]+?)(?=\s{2,}|\t|\n|$)/dg, function (m) {
      if (NOT_VALUE.indexOf(m[1].trim()) < 0) add(grp(m, 1)[0], grp(m, 1)[1], 'address');
    });
    each(/(?<![가-힣])(?:서울|부산|대구|인천|광주|대전|울산|세종|경기|강원|충북|충남|전북|전남|경북|경남|제주|충청[남북]도|전라[남북]도|경상[남북]도)(?:특별시|광역시|특별자치시|특별자치도|도|시)?\s+[가-힣]{1,6}(?:시|군|구)(?:\s+[가-힣0-9]{1,10}(?:구|읍|면|동|로|길|리|가))*(?:\s*\d{1,5}(?:-\d{1,5})?(?:번지|번길|호)?)?(?:\s+\d{1,4}동)?(?:\s+\d{1,4}호)?/g, function (m) {
      add(m.index, m.index + m[0].length, 'address');
    });

    /* 병원·병실 */
    each(/(?:[가-힣A-Za-z]{2,10}(?:대학교|대)\s)?([가-힣A-Za-z]{1,15}?)(?:병원|의료원|의원)(?![가-힣]*면직)/dg, function (m) {
      var pre = m[1].replace(/(대학교|대학|부속|부설)/g, '');
      if (HOSP_STOP.indexOf(m[1]) >= 0 || HOSP_STOP.indexOf(pre) >= 0) return;
      if (m[0] === m[1] + '의원' && /국회|시|구|도|군$/.test(m[1])) return;
      if (m[1].length < 2 && m[0].indexOf(' ') < 0) return;
      add(m.index, m.index + m[0].length, 'hospital');
    });
    var DEPT = ('혈액종양 감염 소화기 호흡기 순환기 심장 신장 내분비 내분비대사 류마티스 알레르기 종양 일반 신경 정형 성형 ' +
      '흉부 심장혈관흉부 소아 소아청소년 이식 혈관 유방 대장항문 간담췌 위장관 본원 타원 타병원 외부 개인 로컬 동네 가정의학 ' +
      '재활의학 영상의학 핵의학 방사선종양학 마취통증의학 응급의학 진단검사의학 병리 비뇨의학 정신건강의학 정신 산부인 피부 ' +
      '이비인후 구강악안면 치과 통합 노년 입원 외상 중환자 상급 대학').split(' ');
    var SPEC = '병원|의료원|의원|내과|안과|외과|이비인후과|피부과|소아과|소아청소년과|정형외과|신경외과|산부인과|비뇨기과|비뇨의학과|신경과|정신과|가정의학과|치과|한의원|클리닉|센터|약국';
    function clinic(s, e, name) {
      var pre = name.replace(new RegExp('\\s?(?:' + SPEC + ')$'), '').replace(/\s/g, '');
      pre = pre.replace(/(정형|신경|산부인|이비인후|비뇨기|비뇨의학|소아청소년|가정의학)$/, '');
      if (!pre || DEPT.indexOf(pre) >= 0 || HOSP_STOP.indexOf(pre) >= 0) return;
      add(s, e, 'hospital');
    }
    // (마리아 의원), (김철수내과): 괄호 안에 통째로 든 기관 이름
    each(new RegExp('\\(\\s*([가-힣A-Za-z][가-힣A-Za-z ]{1,14}?\\s?(?:' + SPEC + '))\\s*\\)', 'dg'), function (m) {
      clinic(m.indices[1][0], m.indices[1][1], m[1]);
    });
    // 사람 이름을 딴 의원: 김철수내과, 박영희 안과
    each(new RegExp('(?<![가-힣])([가-힣]{2,4})\\s?(?:' + SPEC + ')(?:의원)?(?![가-힣])', 'dg'), function (m) {
      if (nameLike(m[1])) add(m.index, m.index + m[0].length, 'hospital');
    });
    // LMC(…), 동네의원(…): 괄호 안은 기관 이름
    each(/(?:LMC|local|Local|동네\s?의원|개인\s?의원|타\s?병원|타원)\s?\(\s*([^)\n]{2,20}?)\s*\)/dg, function (m) {
      add(m.indices[1][0], m.indices[1][1], 'hospital');
    });
    // 분원·지역 이름이 홀로 쓰인 것: 칠곡 시행 불가, 분당에서 전원
    each(/(?<![가-힣A-Za-z])(칠곡|분당|일산|양산|화순|구로|안암|동탄|평촌|해운대|보라매|상계|목동|신촌|은평|의정부|부천|천안|창원|광명|송도|용인|안산|강남|강북|여의도|부평|세브란스|아산|삼성|성모|인천|대구|부산|대전|울산|서울|청주|춘천|제주|포항|경주|안동|김해|순천|목포|익산|군산|평택)(?=에서|으로|로\s|에\s|병원|분원|본원|\s|[^가-힣A-Za-z]|$)/dg, function (m) {
      add(m.indices[1][0], m.indices[1][1], 'hospital');
    });
    // 영문 병원 이름과 약자
    each(/\b(?:[A-Z][A-Za-z.'-]+\s){1,4}(?:University\s)?(?:Hospital|Medical\sCent(?:er|re)|Clinic)\b/g, function (m) {
      if (!/^(The|This|Our|Other|Local|Outside|Another|Private|General|University|Refer|Transfer)\s/.test(m[0])) add(m.index, m.index + m[0].length, 'hospital');
    });
    // 다른 뜻이 없는 약자는 어디서나
    each(/\b(?:SNUH|SNUBH|SNUCH|KUMC|KUAH|KUGH|YUMC|YUHS|KHMC|KHUH|CNUH|CNUHH|PNUH|PNUYH|KNUH|KNUCH|JNUH|JBUH|CBNUH|GNUH|GNUCH|DSMC|KMUH|EUMC|HYUH|HYUMC|AJMC|AUMC|CAUH|SCHMC|SCHUH|IJPH|KBSMC|WKUH|YNUH|KYUH|DUIH|DKUH|GMC|ISH|NHIMC|BRMH|Severance|Sinchon\sSeverance|Gangnam\sSeverance)\b/g, function (m) {
      add(m.index, m.index + m[0].length, 'hospital');
    });
    // 다른 뜻도 있는 약자(SMC·AMC·CMC…)나 처음 보는 약자는 병원 자리일 때만: at SMC, from AMC, SMC에서
    var ABBR = '([A-Z]{1,5}(?:MC|UH|NUH|H))';
    function hospAbbr(m) {
      if (/^(LMC|MH|PMH|FH|SH|OH|PH|ICH|SDH|EDH|SAH|IVH|ADH|LDH|TSH|FSH|GH|LH|PTH|BPH|LVH|RVH|PPH|PAH|DAH|NPH|IIH|MCH|CMH|ACTH|AIH|CAH|DISH|FISH)$/.test(m[1])) return;
      add(m.indices[1][0], m.indices[1][1], 'hospital');
    }
    each(new RegExp('(?:\\b(?:at|from|via)\\s|@\\s?)' + ABBR + '\\b', 'dg'), hospAbbr);
    each(new RegExp('\\b' + ABBR + '\\s?(?=에서|으로|로\\s?전원|외래|내원|입원|전원|의뢰|진료|수술|f\\/u|F\\/U|OPD|ER\\b)', 'dg'), hospAbbr);

    each(/(?<![\d.])\d{1,3}\s?[A-Za-z]?\s?병동/g, function (m) { add(m.index, m.index + m[0].length, 'room'); });
    each(/(?<![\d.])\d{3,4}\s?호실?(?![가-힣])/g, function (m) { add(m.index, m.index + m[0].length, 'room'); });
    each(/(?:병동|병실|침상)\s*[:：]\s*([A-Za-z0-9가-힣-]{1,12})/dg, function (m) {
      add(grp(m, 1)[0], grp(m, 1)[1], 'room');
    });

    /* 90세 이상 */
    each(/(?<![\d.])(9\d|1[0-2]\d)(?=\s?(?:세|살|y\/?o\b|yrs?\b|years?[\s-]old|-year-old|Y\/[MF]|\/[MF]\b))/g, function (m) {
      add(m.index, m.index + m[0].length, 'age');
    });

    /* 겹치는 것은 앞선 종류, 그다음 긴 것이 이긴다 */
    raw.sort(function (a, b) {
      return PRI.indexOf(a.type) - PRI.indexOf(b.type) || (b.end - b.start) - (a.end - a.start) || a.start - b.start;
    });
    var out = [];
    raw.forEach(function (sp) {
      for (var i = 0; i < out.length; i++) if (sp.start < out[i].end && out[i].start < sp.end) return;
      out.push(sp);
    });
    out.sort(function (a, b) { return a.start - b.start; });
    out.forEach(function (sp) { sp.group = TYPES[sp.type][0]; sp.key = keyOf(sp); });
    return out;
  }

  function keyOf(sp) {
    var t = sp.text;
    if (sp.type === 'phone' || sp.type === 'rrn' || sp.type === 'id') t = t.replace(/[^A-Za-z0-9]/g, '');
    else t = t.replace(/\s+/g, ' ').trim();
    return TYPES[sp.type][0] + '|' + t.toLowerCase();
  }

  function dayNumber(d) { return Math.round(Date.UTC(d.y, d.m - 1, d.d) / 86400000); }

  // 간격을 적는 꼴: 한 해가 안 되면 날 수(58), 넘으면 달력으로 센 해와 남은 날(3y58d)
  function span(fromDay, days) {
    if (days < 365) return String(days);
    var a = new Date(fromDay * 86400000), b = new Date((fromDay + days) * 86400000);
    var y = b.getUTCFullYear() - a.getUTCFullYear();
    var anniv = Date.UTC(a.getUTCFullYear() + y, a.getUTCMonth(), a.getUTCDate());
    if (anniv > b.getTime()) { y--; anniv = Date.UTC(a.getUTCFullYear() + y, a.getUTCMonth(), a.getUTCDate()); }
    if (y < 1) return String(days);
    return y + 'y' + Math.round((b.getTime() - anniv) / 86400000) + 'd';
  }

  /* ── 가리기 ───────────────────────────────────────── */
  // opts: dateMode 'relative'(기본) | 'mask' | 'keep', offKeys[], offGroups[]
  function mask(text, spans, opts) {
    opts = opts || {};
    var mode = opts.dateMode || 'relative';
    var offKeys = {}, offGroups = {};
    (opts.offKeys || []).forEach(function (k) { offKeys[k] = 1; });
    (opts.offGroups || []).forEach(function (g) { offGroups[g] = 1; });
    function isOff(sp) {
      return offKeys[sp.key] || offGroups[sp.group] || (mode === 'keep' && sp.type === 'date');
    }

    // 기준일(D0) = 가장 자주 나오는 날(보통 이번 내원일). 같으면 이른 날. 그 전의 날은 [D-n].
    var base = null;
    if (mode === 'relative') {
      var freq = {}, best = 0;
      spans.forEach(function (sp) {
        if (sp.type !== 'date' || !sp.date || isOff(sp)) return;
        var n = dayNumber(sp.date);
        freq[n] = (freq[n] || 0) + 1;
        if (freq[n] > best || (freq[n] === best && n < base)) { best = freq[n]; base = n; }
      });
    }

    var tokenOf = {}, counter = {}, map = [], counts = {}, segments = [], out = '', pos = 0;
    function token(sp) {
      if (sp.type === 'age') return '90+';
      if (sp.type === 'date' && mode === 'relative' && sp.date) {
        var diff = dayNumber(sp.date) - base;
        return '[D' + (diff < 0 ? '-' : '+') + span(Math.min(dayNumber(sp.date), base), Math.abs(diff)) + ']';
      }
      var k = sp.type + '|' + sp.key;
      if (!tokenOf[k]) {
        var label = TYPES[sp.type][1];
        counter[label] = (counter[label] || 0) + 1;
        tokenOf[k] = '[' + label + counter[label] + ']';
      }
      return tokenOf[k];
    }
    var seen = {};
    spans.forEach(function (sp) {
      if (sp.start < pos) return;
      if (sp.start > pos) { segments.push({ kind: 'text', text: text.slice(pos, sp.start) }); out += text.slice(pos, sp.start); }
      if (isOff(sp)) {
        segments.push({ kind: 'off', text: sp.text, key: sp.key, group: sp.group, type: sp.type });
        out += sp.text;
      } else {
        var tk = token(sp);
        segments.push({ kind: 'mask', text: tk, orig: sp.text, key: sp.key, group: sp.group, type: sp.type });
        out += tk;
        counts[sp.group] = (counts[sp.group] || 0) + 1;
        if (sp.type !== 'age' && !seen[tk]) { seen[tk] = 1; map.push({ token: tk, orig: sp.text, type: sp.type }); }
      }
      pos = sp.end;
    });
    if (pos < text.length) { segments.push({ kind: 'text', text: text.slice(pos) }); out += text.slice(pos); }
    return { text: out, segments: segments, map: map, counts: counts };
  }

  /* ── 되돌리기 ─────────────────────────────────────── */
  function restore(text, map) {
    var sorted = map.slice().sort(function (a, b) { return b.token.length - a.token.length; });
    sorted.forEach(function (e) { text = text.split(e.token).join(e.orig); });
    return text;
  }

  return { detect: detect, mask: mask, restore: restore, TYPES: TYPES, GROUPS: GROUPS, nameLike: nameLike };
});
