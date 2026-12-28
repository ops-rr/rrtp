/* RR AI Training Platform — SeaTalk 通知的共用規則（2026-12-28）
 * 網站（notify.js、db.js）和 Apps Script（RRTP_Notify.gs）用同一份：參數代入、@ 誰、檢查、什麼時候發。
 * 改了這個檔，Apps Script 的 RRTP_NtCore.gs 也要一起換（內容一樣）。這裡不讀資料庫、不碰畫面。
 */
const RRTP_NT = (() => {
  const SITE = 'https://ops-rr.github.io/rrtp/', MIN = 60000, AT = '{@對象}', MAX_TEXT = 3500;
  // 測驗種類：x＝DMS 考題、q＝變化題
  const TOKENS = [['測驗編號', 'id'], ['測驗名稱', 'title'], ['日期', 'date'], ['時段', 'time'], ['作答分鐘', 'minutes'], ['案件數', 'cases'], ['題數', 'questions'], ['滿分', 'points'],
    ['測驗連結', 'quiz link'], ['我的測驗連結', 'my results link'], ['出席連結', 'attendance link'], ['批改連結', 'grading link']];
  const TOK_REL = [['交卷人數', 'submitted'], ['缺考人數', 'absent'], ['平均分數', 'average']];      // 公布成績後才有
  const WHO = ['none', 'all', 'sub', 'abs', 'unit', 'custom'];
  const p2 = (n) => String(n).padStart(2, '0');
  const tw = (ms) => { const d = new Date(Number(ms) + 8 * 3600000); return { y: d.getUTCFullYear(), m: d.getUTCMonth(), d: d.getUTCDate(), w: d.getUTCDay(), h: d.getUTCHours(), i: d.getUTCMinutes() }; };
  const mails = (v) => [...new Set((Array.isArray(v) ? v : String(v || '').split(/[\s,;，、；]+/)).map((x) => String(x).trim().toLowerCase()).filter((x) => /^[^\s@<>"]+@[^\s@<>"]+$/.test(x)))];
  /** TW 才能收私訊；BPO 的信箱不在公司的 SeaTalk 組織 */
  const isTw = (e) => /@shopee\.com$/i.test(e);
  const tokOf = (k, when) => TOKENS.concat(when === 'after' ? TOK_REL : []).find((x) => x[0] === k.trim() || x[1] === k.trim().toLowerCase());
  const isAt = (k) => ['@對象', '@who'].includes(k.trim().toLowerCase());

  /** 測驗（兩種資料格式）→ 通知用的樣子；res＝公布時的結果 { sub:[], abs:[], avg } */
  function quizOf(kind, id, s, res) {
    return { kind, id, title: s.title, start: Number(s.startAt), end: Number(s.endAt), min: s.minutes, cases: kind === 'x' ? s.caseCount || (s.caseIds || []).length : null, qs: s.questionCount || (s.qids || []).length,
      points: kind === 'x' ? s.points || 100 : 100, mode: kind === 'x' ? s.mode || 'exam' : 'exam', cat: s.cat || '', groups: s.groups || [], mails: s.assignees || [], res: res || null };
  }
  function values(q, lang) {
    const a = tw(q.start), b = tw(q.end), en = lang === 'en', MO = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const day = (x) => (en ? `${MO[x.m]} ${x.d} (${WD[x.w]})` : `${x.m + 1}/${x.d}（${'日一二三四五六'[x.w]}）`), ap = (x) => (x.h < 12 ? 'AM' : 'PM'), h12 = (x) => `${x.h % 12 || 12}:${p2(x.i)}`, h24 = (x) => `${p2(x.h)}:${p2(x.i)}`;
    const same = a.y === b.y && a.m === b.m && a.d === b.d, x = q.kind === 'x', r = q.res || {}, t = q.title && typeof q.title === 'object' ? (en ? q.title.en || q.title.zh : q.title.zh || q.title.en) : q.title, cnt = (l) => (Array.isArray(l) ? l.length : '—');
    // 跨日的測驗：時段的結束也寫日期
    const time = en ? `${h12(a)}${same && ap(a) === ap(b) ? '' : ' ' + ap(a)}–${same ? '' : day(b) + ' '}${h12(b)} ${ap(b)}` : `${h24(a)}–${same ? '' : day(b) + ' '}${h24(b)}`;
    return { id: q.id, title: t || (en ? '(no title)' : '（沒有名稱）'), date: day(a), time, minutes: q.min, cases: q.cases === null ? '—' : q.cases, questions: q.qs, points: q.points,
      'quiz link': `${SITE}#/${x ? 'x' : 's'}/${q.id}`, 'my results link': SITE + '#/mine', 'attendance link': `${SITE}#/${x ? 'xsession' : 'session'}/${q.id}?view=progress`, 'grading link': x ? `${SITE}#/xsession/${q.id}?view=grade&by=q` : `${SITE}#/grading/${q.id}`,
      submitted: cnt(r.sub), absent: cnt(r.abs), average: r.avg === undefined || r.avg === null ? '—' : r.avg };
  }
  /** 組出內容。at＝@ 的文字（SeaTalk 標籤或畫面上的名字）；沒放 {@對象} 就放第一行。f＝固定文字怎麼處理（畫面用來轉義、標紅） */
  function render(n, q, at, f) {
    const v = values(q, n.lang), g = f || {}, plain = g.text || ((s) => s), on = n.how === 'dm' || n.who === 'none' ? '' : at || '', text = String(n.text || '');
    let out = '', last = 0, used = false;
    for (const m of text.matchAll(/\{([^{}\n]+)\}/g)) {
      out += plain(text.slice(last, m.index)); last = m.index + m[0].length;
      const k = tokOf(m[1], n.when);
      if (isAt(m[1])) { out += on; used = true; } else out += k ? plain(String(v[k[1]])) : g.bad ? g.bad(m[0]) : m[0];
    }
    out += plain(text.slice(last));
    return (on && !used ? on + '\n' : '') + out;
  }
  const hasAt = (n) => [...String(n.text || '').matchAll(/\{([^{}\n]+)\}/g)].some((m) => isAt(m[1]));
  const badTok = (n) => [...String(n.text || '').matchAll(/\{([^{}\n]+)\}/g)].map((m) => m[1]).filter((k) => !isAt(k) && !tokOf(k, n.when));

  /** 要通知誰（email）；單位由呼叫的人給名單 units[code]＝[email] */
  function people(n, q, units) {
    const all = mails(q.mails), r = q.res || {};
    if (n.who === 'all') return all;
    if (n.who === 'sub') return mails(r.sub || []);
    if (n.who === 'abs') return mails(r.abs || []);
    if (n.who === 'unit') return mails((units || {})[n.unit] || []);
    return n.who === 'custom' ? mails(n.mails) : [];
  }

  /**
   * 檢查一則通知。err＝要擋下來、warn＝只提醒；[中文, 英文]
   * c＝{ groups:[{code,name,via}], units:[{code,name,mem:[{n,tw,st}]}] }；q 沒給＝範本（不檢查和測驗有關的）
   */
  function check(n, q, c) {
    const err = [], warn = [], b = badTok(n), dm = n.how === 'dm', g = ((c && c.groups) || []).find((x) => x.code === n.grp), u = ((c && c.units) || []).find((x) => x.code === n.unit);
    if (!String(n.text || '').trim()) err.push(['還沒寫內容', 'Write a message']);
    else if (String(n.text).length > MAX_TEXT) err.push([`內容太長，最多 ${MAX_TEXT} 字`, `Too long: max ${MAX_TEXT} characters`]);
    if (b.length) { const l = b.map((x) => `{${x}}`).join('、'), rel = n.when === 'before' && b.some((x) => tokOf(x, 'after')); err.push([`認不得的參數：${l}${rel ? '（公布成績後才有）' : ''}`, `Unknown field: ${l}${rel ? ' (only after results are released)' : ''}`]); }
    if (!['before', 'after'].includes(n.when)) err.push(['請選發送時機', 'Choose when to send']);
    if (!(Number(n.min) >= 0 && Number(n.min) <= 10080)) err.push(['分鐘要介於 0–10080', 'Minutes must be 0–10080']);
    if (!['hook', 'bot', 'dm'].includes(n.how)) err.push(['請選通知方式', 'Choose how to send']);
    if (!dm && !n.grp) err.push(['請選群組', 'Choose a group']);
    else if (!dm && c && (!g || g.via !== n.how)) err.push([`群組「${g ? g.name : n.grp}」不能用這個方式發，或已經不開放給 RRTP 使用，請改選其他群組`, `Group "${g ? g.name : n.grp}" is not available. Choose another group`]);
    if (!WHO.includes(n.who) || (dm && n.who === 'none')) err.push(['私訊要選收件人', 'Choose recipients']);
    if (n.when === 'before' && (n.who === 'sub' || n.who === 'abs')) err.push(['開始前還不知道誰交卷、誰缺考', 'Submitted / absent agents are only known after release']);
    const cm = mails(n.mails);
    if (n.who === 'custom' && !cm.length) err.push(['請填指定的人的 email', 'Enter at least one email']);
    if (n.who === 'unit' && c && !u) err.push(['請選單位', 'Choose a unit']);
    // 人數：單位看成員；交卷、缺考的人公布前還不知道，用應考名單算上限
    const l = n.who === 'unit' ? ((u && u.mem) || []).map((x) => x.tw) : n.who === 'custom' ? cm.map(isTw) : n.who === 'none' || !q ? [] : (q.res && n.who !== 'all' ? people(n, q) : mails(q.mails)).map(isTw), t = l.filter(Boolean).length, o = l.length - t;
    if (n.who === 'unit' && u && !l.length) err.push([`單位「${u.name}」目前沒有人`, `Unit "${u.name}" has no members`]);
    if (dm && o && !t) err.push([`收件人都是 BPO（${o} 位），不能私訊，請改用群組`, `All ${o} recipients are BPO and cannot get direct messages. Use a group`]);
    else if (dm && o) warn.push([`其中 ${o} 位 BPO 不能私訊，只會發給 ${t} 位 TW。BPO 請另外加一則群組通知`, `${o} BPO recipients cannot get direct messages; only ${t} TW will. Add a group notification for BPO`]);
    if (!dm && l.length > 10) warn.push([`會在群組 @ ${n.who === 'sub' || n.who === 'abs' ? '最多 ' : ''}${l.length} 個人，建議改成不 @`, `This will mention up to ${l.length} people in the group. Consider "No mention"`]);
    const no = !dm && u && n.who === 'unit' ? u.mem.filter((x) => !x.tw && !x.st).map((x) => x.n) : [];
    if (no.length) warn.push([`${no.join('、')} 還沒登記 SeaTalk ID，會收不到 @。請到 RRACT 的使用者名單補上`, `${no.join(', ')}: no SeaTalk ID yet, so the mention will not reach them. Add it in RRACT`]);
    else if (!dm && o && n.who !== 'unit') warn.push(['BPO 要先在 RRACT 的使用者名單登記 SeaTalk ID 才 @ 得到', 'BPO agents need a SeaTalk ID in RRACT to be mentioned']);
    if (hasAt(n) && (dm || n.who === 'none')) warn.push(dm ? ['私訊不用 @，內容裡的「@對象」會自動拿掉', 'Direct messages have no mention; {@who} will be removed'] : ['內容有「@對象」，但選了「不 @ 人」，會自動拿掉', '{@who} will be removed because "No mention" is selected']);
    if (q && q.kind === 'q' && /\{\s*(案件數|cases)\s*\}/i.test(n.text || '')) warn.push(['變化題沒有案件數，{案件數} 會顯示「—」', 'Variant quizzes have no cases; {cases} shows "—"']);
    return { err, warn };
  }

  /** 什麼時候發。rel＝公布成績的時間（沒公布＝0）。回傳 { st, at?, why? } */
  function schedule(n, q, rel, now) {
    if (n.when === 'after') {
      if (q.mode !== 'exam') return { st: 'skip', why: '練習沒有公布成績' };
      return rel ? { st: 'plan', at: Math.max(now, rel + n.min * MIN) } : { st: 'wait' };
    }
    return q.start <= now ? { st: 'skip', why: '測驗已經開始，沒有發送' } : { st: 'plan', at: Math.max(now, q.start - n.min * MIN) };
  }
  /** 發送前再確認一次，不該發就回傳原因。s＝測驗文件（沒有＝已刪除） */
  function stale(d, s, now) {
    if (!s) return '測驗已刪除';
    if (d.when === 'after') return s.released ? '' : '成績沒有公布';
    if (s.ended) return '測驗已提前結束';
    return !d.force && now >= Number(s.startAt) ? '測驗已經開始，沒有發送' : '';
  }
  /** 存進資料庫的欄位；多的丟掉 */
  function clean(n) {
    const o = { name: String(n.name || '').trim().slice(0, 60), when: n.when === 'after' ? 'after' : 'before', min: Math.max(0, Math.round(Number(n.min) || 0)), how: ['hook', 'bot', 'dm'].includes(n.how) ? n.how : '', lang: n.lang === 'en' ? 'en' : 'zh', text: String(n.text || '').replace(/\r/g, '') };
    if (o.how === 'bot' && n.thr === false) o.thr = false;      // 不接在同一場的討論串，單獨發（2026-12-28b）；沒有這個欄位＝接在同一串
    return Object.assign(o, { grp: o.how === 'dm' ? '' : String(n.grp || ''), who: WHO.includes(n.who) ? n.who : 'none', unit: n.who === 'unit' ? String(n.unit || '') : '', mails: n.who === 'custom' ? mails(n.mails) : [] });
  }
  /** 通知預設：類別＋組別對到的範本，多組別合在一起、不重複。規則的 grp 空白＝這個類別不分組別 */
  function defaults(conf, kind, cat, groups, mode) {
    const T = (conf && conf.tpl) || [], ids = kind === 'q' ? (conf && conf.defQ) || [] : ((conf && conf.def) || []).filter((d) => d.cat === cat && (!d.grp || (groups || []).includes(d.grp))).flatMap((d) => d.tpl || []);
    return [...new Set(ids)].map((id) => T.find((t) => t.id === id)).filter((t) => t && (mode !== 'practice' || t.when === 'before'));
  }
  return { SITE, AT, MAX_TEXT, TOKENS, TOK_REL, tw, mails, isTw, quizOf, values, render, hasAt, badTok, people, check, schedule, stale, clean, defaults };
})();
if (typeof window !== 'undefined') window.RRTP_NT_CORE = RRTP_NT;
