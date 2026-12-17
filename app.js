/* 화면. 글은 변수에만 두고 어디에도 저장하거나 보내지 않는다. */
(function () {
  'use strict';
  var P = window.PhiMask;
  var $ = function (id) { return document.getElementById(id); };
  var src = $('src'), out = $('out'), groups = $('groups'), terms = $('terms');
  var reply = $('reply'), restored = $('restored'), floatBtn = $('floatBtn'), toast = $('toast');

  var S = { extra: [], offKeys: {}, offGroups: {}, result: null, sample: true };
  var NOTE = '아래 글에서 [환자1], [병원1] 같은 대괄호 표시는 개인정보를 가린 자리입니다. ' +
             '[D+0]은 기준일, [D+n]은 그 n일 뒤, [D-n]은 n일 전, [D-3y58d]는 3년 58일 전이라는 뜻이니 표시를 그대로 써서 답해 주세요.\n\n';

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }

  function render() {
    var text = src.value;
    var spans = P.detect(text, { extra: S.extra });
    var r = S.result = P.mask(text, spans, {
      dateMode: $('dateMode').value,
      offKeys: Object.keys(S.offKeys),
      offGroups: Object.keys(S.offGroups)
    });

    out.textContent = '';
    r.segments.forEach(function (seg) {
      if (seg.kind === 'text') { out.appendChild(el('span', 'plain', seg.text)); return; }
      var b = el('button', 'tok g-' + seg.group + (seg.kind === 'off' ? ' off' : ''), seg.text);
      b.type = 'button';
      b.dataset.key = seg.key;
      b.title = seg.kind === 'off' ? '누르면 다시 가립니다' : '원래 글자: ' + seg.orig + ' (누르면 가리지 않음)';
      out.appendChild(b);
    });

    // 종류별 개수: 누르면 그 종류를 통째로 끄고 켠다
    groups.textContent = '';
    var present = {};
    spans.forEach(function (sp) { present[sp.group] = (present[sp.group] || 0) + 1; });
    var any = false;
    P.GROUPS.forEach(function (g) {
      if (!present[g[0]]) return;
      any = true;
      var off = !!S.offGroups[g[0]];
      var c = el('button', 'gchip g-' + g[0] + (off ? ' off' : ''));
      c.type = 'button';
      c.dataset.group = g[0];
      c.setAttribute('aria-pressed', String(!off));
      c.title = off ? '누르면 이 종류를 다시 가립니다' : '누르면 이 종류를 가리지 않습니다';
      c.appendChild(document.createTextNode(g[1]));
      c.appendChild(el('b', '', String(off ? present[g[0]] : (r.counts[g[0]] || 0))));
      groups.appendChild(c);
    });
    if (!any) groups.appendChild(el('span', 'none', text.trim() ? '찾은 개인정보가 없습니다. 그래도 한 번 훑어보세요.' : ''));

    // 가리지 않고 둔 것이 있으면 결과 위에 알린다
    var left = [], mode = $('dateMode').value, nDate = 0;
    spans.forEach(function (sp) { if (sp.type === 'date') nDate++; });
    if (mode === 'keep' && nDate && !S.offGroups.date) left.push('날짜 ' + nDate + '곳 (날짜: 그대로 둠)');
    P.GROUPS.forEach(function (g) { if (S.offGroups[g[0]] && present[g[0]]) left.push(g[1] + ' ' + present[g[0]] + '곳'); });
    var nKeys = Object.keys(S.offKeys).length;
    if (nKeys) left.push('직접 푼 표시 ' + nKeys + '가지');
    $('warn').hidden = !left.length;
    $('warnText').textContent = '가리지 않은 것: ' + left.join(', ');

    terms.textContent = '';
    S.extra.forEach(function (t, i) {
      var b = el('button', 'term g-custom', t);
      b.type = 'button';
      b.dataset.i = i;
      b.title = '누르면 뺍니다';
      terms.appendChild(b);
    });

    $('sampleBadge').hidden = !S.sample;
    renderBack();
  }

  function renderBack() {
    restored.textContent = reply.value && S.result ? P.restore(reply.value, S.result.map) : '';
  }

  var timer;
  function later() { clearTimeout(timer); timer = setTimeout(render, 120); }

  function setText(t, isSample) {
    src.value = t;
    S.sample = !!isSample;
    S.offKeys = {};
    render();
  }

  function say(msg) {
    toast.textContent = msg;
    toast.hidden = false;
    clearTimeout(say.t);
    say.t = setTimeout(function () { toast.hidden = true; }, 1800);
  }

  function copy(text, msg) {
    function fallback() {
      var ta = el('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      var ok = false;
      try { ok = document.execCommand('copy'); } catch (e) { /* 아래에서 알린다 */ }
      ta.remove();
      say(ok ? msg : '복사하지 못했습니다. 결과를 직접 골라 복사하세요.');
    }
    if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(text).then(function () { say(msg); }, fallback);
    else fallback();
  }

  /* 입력 */
  src.addEventListener('input', function () { S.sample = false; later(); });
  $('dateMode').addEventListener('change', render);
  $('sampleBtn').addEventListener('click', function () { setText(window.PHI_SAMPLE, true); });
  $('clearBtn').addEventListener('click', function () {
    S.extra = [];
    reply.value = '';
    setText('', false);
    src.focus();
  });

  function readFile(f) {
    if (!f) return;
    if (f.size > 5 * 1024 * 1024) { say('5MB보다 큰 파일은 열지 않습니다.'); return; }
    var fr = new FileReader();
    fr.onload = function () {
      var buf = fr.result, t = new TextDecoder('utf-8').decode(buf);
      // 옛 병원 프로그램이 내보낸 EUC-KR 파일
      if ((t.match(/\uFFFD/g) || []).length > 2) {
        try { t = new TextDecoder('euc-kr').decode(buf); } catch (e) { /* utf-8 그대로 */ }
      }
      if (/\u0000/.test(t)) { say('글자로 된 파일(txt·csv)만 열 수 있습니다.'); return; }
      setText(t.replace(/\r\n?/g, '\n'), false);
    };
    fr.onerror = function () { say('파일을 읽지 못했습니다.'); };
    fr.readAsArrayBuffer(f);
  }
  $('openBtn').addEventListener('click', function () { $('file').click(); });
  $('file').addEventListener('change', function () { readFile(this.files[0]); this.value = ''; });
  src.addEventListener('dragover', function (e) { e.preventDefault(); src.classList.add('drag'); });
  src.addEventListener('dragleave', function () { src.classList.remove('drag'); });
  src.addEventListener('drop', function (e) {
    src.classList.remove('drag');
    if (e.dataTransfer.files.length) { e.preventDefault(); readFile(e.dataTransfer.files[0]); }
  });

  /* 표시 하나·종류 하나 끄고 켜기 */
  out.addEventListener('click', function (e) {
    var b = e.target.closest('.tok');
    if (!b) return;
    var k = b.dataset.key;
    if (S.offKeys[k]) delete S.offKeys[k]; else S.offKeys[k] = 1;
    render();
  });
  groups.addEventListener('click', function (e) {
    var c = e.target.closest('.gchip');
    if (!c) return;
    var g = c.dataset.group;
    if (S.offGroups[g]) delete S.offGroups[g]; else S.offGroups[g] = 1;
    render();
  });

  /* 더 가릴 낱말 */
  function addTerm(t) {
    t = t.trim();
    if (!t) return;
    if (S.extra.indexOf(t) < 0) S.extra.push(t);
    delete S.offKeys['custom|' + t.toLowerCase()];
    render();
  }
  $('addForm').addEventListener('submit', function (e) {
    e.preventDefault();
    addTerm($('addTerm').value);
    $('addTerm').value = '';
  });
  terms.addEventListener('click', function (e) {
    var b = e.target.closest('.term');
    if (!b) return;
    S.extra.splice(+b.dataset.i, 1);
    render();
  });

  // 결과에서 글자를 끌어 고르면 뜨는 단추
  function picked() {
    var sel = window.getSelection();
    if (!sel || sel.isCollapsed || sel.rangeCount !== 1) return '';
    var a = sel.anchorNode, f = sel.focusNode;
    if (a !== f || a.nodeType !== 3 || !a.parentNode.classList.contains('plain') || !out.contains(a)) return '';
    var t = sel.toString();
    return /\n/.test(t) || t.trim().length < 1 || t.length > 60 ? '' : t.trim();
  }
  function showFloat() {
    var t = picked();
    if (!t) { floatBtn.hidden = true; return; }
    var rect = window.getSelection().getRangeAt(0).getBoundingClientRect();
    floatBtn.hidden = false;
    floatBtn.dataset.term = t;
    var x = Math.min(rect.left + window.scrollX, window.scrollX + document.documentElement.clientWidth - floatBtn.offsetWidth - 12);
    floatBtn.style.left = Math.max(8, x) + 'px';
    floatBtn.style.top = (rect.bottom + window.scrollY + 6) + 'px';
  }
  document.addEventListener('selectionchange', function () { clearTimeout(showFloat.t); showFloat.t = setTimeout(showFloat, 150); });
  floatBtn.addEventListener('mousedown', function (e) { e.preventDefault(); });
  floatBtn.addEventListener('click', function () {
    addTerm(floatBtn.dataset.term || '');
    floatBtn.hidden = true;
    window.getSelection().removeAllRanges();
  });

  $('warnReset').addEventListener('click', function () {
    S.offKeys = {}; S.offGroups = {};
    $('dateMode').value = 'relative';
    render();
  });

  /* 복사·되돌리기 */
  $('copyBtn').addEventListener('click', function () {
    if (!S.result || !S.result.text.trim()) { say('복사할 글이 없습니다.'); return; }
    var masked = S.result.map.length > 0;
    copy(($('note').checked && masked ? NOTE : '') + S.result.text, '가린 글을 복사했습니다');
  });
  reply.addEventListener('input', renderBack);
  $('copyBack').addEventListener('click', function () {
    if (!restored.textContent) { say('되돌린 글이 없습니다.'); return; }
    copy(restored.textContent, '되돌린 글을 복사했습니다');
  });

  setText(window.PHI_SAMPLE, true);
})();
