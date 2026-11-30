/* RR AI Training Platform — SOP 路徑圖（2026-11-30）
 * 講師、TL、專員都看得到；資料是排程 rrqp_sop.py 每天同步的上線版 SOP（db.js m_sopIndex／m_sopGet）。
 * 定位（11-30 Chris）：講義和 SOP Tool 的實際路線有落差 → 給學員一個對照環境。兩個分頁：
 *   教學場景：講師依講義切的小段（講義、頁碼、名稱中／英、起點、停止點），目錄＝講義（順序）→ 場景（頁碼）；講師在這頁直接新增、編輯
 *   SOP 全圖：一支 SOP 一張圖（同一支 SOP 裡不切斷，跳到別支 SOP 才畫成連結方塊），用來查完整路線
 * 網址：#/sop（有教學場景就開教學場景）、#/sop/home（教學場景首頁）、#/sop/L001（場景，?edit=1 編輯）、#/sop/new?start=節點&h=H01（新增）、
 *   #/sop/H01（講義）、#/sop/hnew（新增講義）、#/sop/notes（改版後失效的備註）、#/sop/SOP55（SOP 全圖的那支 SOP）；後面加 ?n=節點 → 選取並捲到那個節點
 * 講義備註跟著節點（sopNotes/main），分「講義與 SOP 不同」和「一般說明」，英文由講師另外填（不走 DMS 翻譯）
 *   （第 1 版的 #/sop/SOP55_Node80 會轉成 #/sop/SOP55?n=SOP55_Node80）
 * SOP 全圖的目錄：SOP1（場景判斷）放第一個；SOP1 第一個系統節點的分支（Review／Dispute）當分組，照 SOP1 的順序列出跳進去的 SOP，
 *   一支 SOP 有好幾個起點時列在底下（點了捲到那一段）；不是從 SOP1 進去的上線 SOP 放「其他流程」；測試用的 SOP 不列。
 * 路徑圖：每個起點往右畫成一棵樹（有好幾個起點就由上往下排），走到判決／結束；同一個節點第二次出現畫「同上」；
 *   節點太多時先收合較深的層。點節點在右邊側欄看完整內容、選項（→ 類型・名稱）、從 SOP1 走到起點的條件。
 */
(() => {
  'use strict';

  let X = null;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const U = (zh, en) => (document.documentElement.lang === 'en' ? en : zh);
  const TEST = /(live[ _]?test|\[LT\]|^LT\b|\btest sop\b)/i;          // 測試用的 SOP：Live_Test_SOP、[LT] …、LT SOP、test sop template
  const TEST_NODE = /^\s*\[(LiveTest|LT)\]/i;                           // SOP1 開頭的白名單測試節點：走 Default 分支、不顯示在條件裡
  const AUTO_OPEN = 120;                                               // 一開始最多展開幾個節點，其餘收合
  // 卡片（2026-11-30 照 SOP Tool 的樣子）：標題 HH、專員選多一行問題 QH、每個選項一列 RH；寬 CW；欄距 GX、列距 GY（CSS 的高度要跟這裡一致）
  const CW = 250, HH = 44, QH = 22, RH = 30, PT = 8, PB = 4, GX = 72, GY = 16;

  let LIST = null;              // 上線中的 SOP（不含測試）：[{ taskbot, name, flowId, version, fetchedAt }]
  const SOPS = {};              // taskbot → SOP（m_sopGet）
  const LOADING = {};           // taskbot → Promise
  let CAT = null;               // 目錄（SOP1 載入後算一次）
  const PG = { tab: '', q: '', zoom: 1, sel: '', closed: {}, sop: '', view: '', mode: '', base: '', lesson: '', route: false, max: false, hl: null, pend: '' };   // hl：從「從哪裡跳進來」點過來時標橘色的那一列 { n, to }；pend：畫好後要「只展開這條路線」的節點   // tab：teach／full；closed：SOP 或 L:場景 → { 節點路徑: true }

  // ───────── 資料 ─────────
  const tbOf = (nid) => (String(nid || '').match(/^(SOP\d+)_/) || [])[1] || '';
  const nodeOf = (nid) => { const sp = SOPS[tbOf(nid)]; return sp ? sp.nodes[nid] : null; };
  const isLive = (tb) => !!(LIST || []).find((x) => x.taskbot === tb);
  const listItem = (tb) => (LIST || []).find((x) => x.taskbot === tb) || {};
  // SOP 的字：排程翻好存在 SOP 的 tx；EN 時換成英文（找不到就用原文）
  function tx(s) {
    if (!s || document.documentElement.lang !== 'en') return s || '';
    for (const k in SOPS) { const t = SOPS[k].tx; if (t && t[s]) return t[s]; }
    return s;
  }
  async function loadList() {
    if (LIST) return LIST;
    const r = await X.api('m_sopIndex');
    LIST = (r.items || []).filter((x) => !TEST.test(x.name || ''))
      .sort((a, b) => (parseInt(a.taskbot.slice(3), 10) || 0) - (parseInt(b.taskbot.slice(3), 10) || 0));
    return LIST;
  }
  function loadSop(tb) {
    if (SOPS[tb]) return Promise.resolve(SOPS[tb]);
    if (!LOADING[tb]) LOADING[tb] = X.api('m_sopGet', { taskbot: tb }).then((r) => { SOPS[tb] = r.sop; return r.sop; }).finally(() => { delete LOADING[tb]; });
    return LOADING[tb];
  }
  /** 全部上線 SOP 載入（搜尋要用；一次 4 份） */
  let ALL = null, ALLDONE = false;
  function loadAll(onStep) {
    if (ALL) return ALL;
    const todo = LIST.map((x) => x.taskbot).filter((tb) => !SOPS[tb]);
    let k = 0;
    const next = () => (k >= todo.length ? Promise.resolve() : loadSop(todo[k++]).catch(() => null).then(() => { if (onStep) onStep(); return next(); }));
    ALL = Promise.all([next(), next(), next(), next()]).then(() => { ALLDONE = true; });
    return ALL;
  }

  // 一個節點往下的路：專員選的選項、系統的分支，其他節點只有一條（to）
  function nexts(n) {
    if (!n) return [];
    if (n.type === 'manual') return (n.options || []).map((o) => ({ label: o.label || '', to: o.to || null }));
    if (n.type === 'system') return (n.branches || []).map((b) => ({ label: b.label || '', to: b.to || null }));
    return n.to ? [{ label: '', to: n.to }] : [];
  }
  // 測試節點（SOP1 的白名單判斷）：直接走 Default
  function skipTest(nid) {
    for (let i = 0; i < 5; i++) {
      const n = nodeOf(nid);
      if (!n || !TEST_NODE.test(n.name || '')) return nid;
      const d = (n.branches || []).find((b) => b.default) || (n.branches || []).slice(-1)[0];
      if (!d || !d.to) return nid;
      nid = d.to;
    }
    return nid;
  }
  const isFinal = (n) => n && (n.type === 'judge' || n.type === 'end');
  const nodeTitle = (n) => tx(n.type === 'manual' ? (n.question || n.name) : (n.name || n.text));
  // 進入點的名稱：DMS 節點名稱常寫成「哪方提交疑似證據…(編輯造假起點)」→ 括號裡有字就用括號裡的（編輯造假），只有「(起點)」就拿掉
  function shortName(n) {
    const s = String(n.name || n.question || '').trim(), m = s.match(/^(.*?)[（(]([^（()）]*?)起點[)）]\s*$/);
    return m ? (m[2].trim() || m[1].trim()) : s;
  }
  const TYPE = {
    manual: ['專員選', 'Agent choice'], system: ['系統判讀', 'System'], pending: ['Pending', 'Pending'], note: ['Note and Reminder', 'Note and Reminder'],
    message: ['訊息', 'Message'], validate: ['Validate Proof', 'Validate Proof'], judge: ['判決', 'Judge'], end: ['結束', 'End'],
  };
  const typeName = (t) => (TYPE[t] ? U(TYPE[t][0], TYPE[t][1]) : String(t || '').replace(/^dms\./, '').replace(/_/g, ' '));
  const typeCls = (t) => (t === 'manual' || t === 'system' || t === 'judge' || t === 'end' ? t : 'act');
  const pointId = (nid) => { const tb = tbOf(nid), sp = SOPS[tb]; return sp && sp.flowId ? nid.replace(tb + '_', sp.flowId + '_') : nid; };

  // 選項清單、方塊上用的短名稱：節點名稱（專員選的整段問題只在側欄上方顯示）
  const optName = (n) => tx(n.name || n.question || n.text || '');

  // ───────── 目錄（SOP 全圖） ─────────
  /** SOP1 → 分組（第一個系統節點的分支）→ 依 SOP 收在一起的起點；每個起點記住從 SOP1 走過來的條件（最短的路） */
  function buildCatalog() {
    const s1 = SOPS.SOP1;
    if (!s1) return null;
    const start = skipTest(s1.root), top = nodeOf(start);
    const heads = nexts(top).filter((x) => x.to);
    // 每個 SOP1 節點歸給「最近」的分組（Review 的路有幾條會接到 Dispute 的節點，那些節點算 Dispute 的）
    const own = {};
    heads.forEach((h, gi) => {
      const q = [[h.to, 0]], seen = { [h.to]: 1 };
      while (q.length) {
        const [nid, d] = q.shift();
        if (tbOf(nid) !== 'SOP1') continue;
        if (!own[nid] || own[nid].d > d) own[nid] = { g: gi, d };
        nexts(nodeOf(nid)).forEach((x) => { if (x.to && !seen[x.to]) { seen[x.to] = 1; q.push([x.to, d + 1]); } });
      }
    });
    const placed = { SOP1: 1 }, entries = {};          // entries：SOP → [{ id, path }]（所有分組合起來，給路徑圖用）
    const groups = heads.map((h, gi) => {
      const items = [], byTb = {}, done = {};
      // 「怎麼走到這裡」用最短的路（深度優先會先繞進直播單之類的旁支）：從分組起點廣度優先，記住每個節點是從哪裡、選哪個來的
      const from = { [h.to]: null }, q = [h.to];
      while (q.length) {
        const nid = q.shift(), n = nodeOf(nid);
        if (tbOf(nid) !== 'SOP1' || !n || (own[nid] || {}).g !== gi) continue;
        nexts(n).forEach((x) => { if (x.to && !(x.to in from)) { from[x.to] = { nid, label: x.label }; q.push(x.to); } });
      }
      const pathTo = (nid) => {
        const out = [];
        for (let p = from[nid], k = 0; p && k < 200; p = from[p.nid], k++) if (!TEST_NODE.test((nodeOf(p.nid) || {}).name || '')) out.unshift(p);
        return [{ nid: start, label: h.label }].concat(out);
      };
      // 照 SOP1 的順序（深度優先）找跳出去的節點
      const walk = (nid, vis) => {
        if (!nid || vis[nid]) return;
        const tb = tbOf(nid);
        if (tb !== 'SOP1') {
          if (done[nid] || !isLive(tb)) return;
          done[nid] = 1;
          const e = { id: nid, path: pathTo(nid) };
          if (!entries[tb]) entries[tb] = [];
          if (!entries[tb].some((x) => x.id === nid)) entries[tb].push(e);
          if (placed[tb] && !byTb[tb]) return;          // 已經列在前一個分組（例如違禁品 Review、Dispute 都會跳）
          placed[tb] = 1;
          if (!byTb[tb]) { byTb[tb] = { tb, name: listItem(tb).name || tb }; items.push(byTb[tb]); }
          return;
        }
        if ((own[nid] || {}).g !== gi) return;
        const n = nodeOf(nid);
        if (!n) return;
        const v = Object.assign({}, vis, { [nid]: 1 });
        nexts(n).forEach((x) => walk(x.to, v));
      };
      walk(h.to, {});
      return { label: h.label, items };
    });
    const others = LIST.filter((x) => !placed[x.taskbot]).map((x) => ({ tb: x.taskbot, name: x.name || x.taskbot }));
    return { start, groups, others, entries, own };
  }
  // 起點的名稱：DMS 節點名稱（括號裡寫「…起點」的用括號裡的字）；同一支 SOP 名稱重複時前面加上走到這裡的最後一個條件（愛買、神腦）
  function entryName(tb, e) {
    const n = nodeOf(e.id), nm = (x) => { const m = nodeOf(x.id); return m ? shortName(m) : x.id; };
    if (!n) return e.id;
    const dup = (CAT.entries[tb] || []).filter((x) => nm(x) === nm(e)).length > 1, last = e.path[e.path.length - 1];
    return (dup && last ? tx(last.label) + '：' : '') + tx(shortName(n));
  }
  const sopTitle = (tb) => (tb === 'SOP1' ? U('場景判斷', 'Scene recognition') : listItem(tb).name || tb);

  // ───────── 講義、教學場景、講義備註（第 2 步） ─────────
  let LES = { handouts: {}, lessons: {}, notes: {} };
  const isT = () => !!(X && X.me && X.me.isTeacher);
  async function loadLes() { LES = await X.api('m_lessons'); return LES; }
  const lName = (l) => (l ? U(l.name.zh, l.name.en || l.name.zh) : '');
  const noteOf = (nid) => LES.notes[nid] || null;
  const noteText = (n) => U(n.zh, n.en || n.zh);
  const handoutList = () => Object.entries(LES.handouts).map(([id, h]) => Object.assign({ id }, h)).sort((a, b) => (a.order || 0) - (b.order || 0));
  const pageNum = (p) => parseFloat(String(p || '').replace(/[^\d.]/g, '')) || 9999;
  const lessonsOf = (hid) => Object.entries(LES.lessons).map(([id, l]) => Object.assign({ id }, l)).filter((l) => (l.handout || '') === hid)
    .sort((a, b) => pageNum(a.page) - pageNum(b.page) || lName(a).localeCompare(lName(b)));
  const pageTxt = (p) => (p ? 'p.' + p : '');
  // SOP 改版後：起點、停止點在現在的上線版找不到（那支 SOP 載入了才判斷得出來）
  function lessonIssue(l) {
    const gone = (nid) => SOPS[tbOf(nid)] && !nodeOf(nid);
    if (gone(l.start) || !isLive(tbOf(l.start))) return U('起點在新版已刪除', 'Start node removed');
    if ((l.stops || []).some(gone)) return U('停止點在新版已刪除', 'Stop node removed');
    return '';
  }
  const orphanNotes = () => Object.keys(LES.notes).filter((nid) => (SOPS[tbOf(nid)] && !nodeOf(nid)) || !isLive(tbOf(nid)));
  // 講師看教學場景時：把場景和備註用到的 SOP 先載入，才看得出改版後失效的
  function loadLessonSops() {
    const tbs = {};
    Object.values(LES.lessons).forEach((l) => [l.start].concat(l.stops || []).forEach((n) => { tbs[tbOf(n)] = 1; }));
    Object.keys(LES.notes).forEach((n) => { tbs[tbOf(n)] = 1; });
    return Promise.all(Object.keys(tbs).filter((tb) => isLive(tb) && !SOPS[tb]).map((tb) => loadSop(tb).catch(() => null)));
  }

  // ───────── 路徑樹 ─────────
  /** 共用：從起點往下長樹。opt.same＝只畫這支 SOP（SOP 全圖）；沒有 same 時跨 SOP 繼續畫（教學場景），但跳回 SOP1 畫成連結；opt.stops＝停止點
   *  kind：node（正常節點）、ref（同上）、sop（跳到別支 SOP，連結方塊）、jump（跳到沒上線的 SOP）、wait（SOP 還沒載入）、dead（沒有下一步）
   *  key＝從根到這個節點的路徑（收合狀態用） */
  function grow(starts, opt) {
    const first = {}, roots = [], need = {}, stops = opt.stops || {};
    let count = 0;
    // 廣度優先（2026-11-30）：同一個節點出現在好幾條路上時，算在離起點最近的那條；深度優先會先繞進遠路（例如逾鑑賞期→回 SOP1→…→Node772），主線就歪了
    const q = [];
    const mk = (nid, label, key, depth) => {
      const t = { nid, label, key, depth, kids: [], kind: 'node' };
      if (!nid) { t.kind = 'dead'; return t; }
      const tb = tbOf(nid);
      if (opt.same ? tb !== opt.same : tb === 'SOP1' && opt.base !== 'SOP1') { t.kind = isLive(tb) ? 'sop' : 'jump'; return t; }
      if (!SOPS[tb]) { if (isLive(tb)) { need[tb] = 1; t.kind = 'wait'; } else t.kind = 'jump'; return t; }
      if (!nodeOf(nid)) { t.kind = 'dead'; return t; }
      if (first[nid]) { t.kind = 'ref'; return t; }
      first[nid] = key;
      q.push(t);
      return t;
    };
    starts.forEach((e) => { const t = mk(e.id, '', String(roots.length), 0); t.entry = e; roots.push(t); });
    if (opt.head && !first[opt.head]) { const t = mk(opt.head, '', String(roots.length), 0); t.entry = { id: opt.head, path: [], head: true }; roots.push(t); }
    while (q.length) {
      const t = q.shift(), n = nodeOf(t.nid);
      count++;
      if (stops[t.nid] && t.depth > 0) t.stop = true;
      if (count > 3000 || isFinal(n)) continue;
      nexts(n).forEach((x, i) => { t.kids.push(mk(x.to, x.label, t.key + '.' + i, t.depth + 1)); });
    }
    return { roots, first, count, need: Object.keys(need) };
  }
  /** SOP 全圖：每個起點一棵樹（SOP1 跳進來的起點，加上 SOP 自己的開頭如果還沒畫到） */
  function buildTree(tb) {
    const sop = SOPS[tb];
    const starts = tb === 'SOP1' ? [{ id: CAT ? CAT.start : skipTest(sop.root), path: [] }] : ((CAT && CAT.entries[tb]) || []).slice();
    const tr = grow(starts, { same: tb, head: tb === 'SOP1' ? '' : sop.root });
    tr.total = Object.keys(sop.nodes).length;
    return tr;
  }
  /** 教學場景：從起點走到判決／結束或停止點，跨 SOP 繼續畫；還沒載入的 SOP 載完再畫 */
  async function buildLesson(start, stops) {
    const st = {}; (stops || []).forEach((n) => { st[n] = 1; });
    let tr = null;
    for (let i = 0; i < 6; i++) {
      tr = grow([{ id: start, path: [] }], { base: tbOf(start), stops: st });
      if (!tr.need.length) break;
      await Promise.all(tr.need.map((tb) => loadSop(tb).catch(() => null)));
    }
    return tr;
  }
  // 一開始的收合：停止點一律收起來；通往停止點的路一定展開（2026-11-30 Chris：停止點被收在深層找不到）
  // routeOnly（場景設定「只畫通往停止點的路線」）：主線全開，其他岔路只畫下一步、收合；否則節點多的只展開前幾層（不超過 AUTO_OPEN 個）
  function autoClose(tr, routeOnly) {
    const closed = {}, levels = [], stops = [];
    const mark = (t) => { if (t.kind !== 'node') return false; let on = !!t.stop; t.kids.forEach((k) => { if (mark(k) && !t.stop) on = true; }); t.onRoute = on; if (t.stop) stops.push(t.key); return on; };
    tr.roots.forEach(mark);
    if (routeOnly && stops.length) {
      // 主線上的節點：不在主線上的子節點先不畫卡片（'h:'＋key），只在那一列右邊放「+」，點了才長出來
      const f = (t) => { if (t.kind !== 'node' || !t.kids.length) return; if (t.stop || !t.onRoute) { closed[t.key] = true; return; }
        t.kids.forEach((k) => { if (k.kind === 'node' && !k.onRoute) closed['h:' + k.key] = true; }); t.kids.forEach(f); };
      tr.roots.forEach(f);
      return closed;
    }
    const scan = (t) => { if (t.kind !== 'node') return; if (t.stop && t.kids.length) closed[t.key] = true; (levels[t.depth] = levels[t.depth] || []).push(t); if (!t.stop) t.kids.forEach(scan); };
    tr.roots.forEach(scan);
    let sum = 0, d = 0;
    for (; d < levels.length; d++) { if (sum + levels[d].length > AUTO_OPEN && d > 1) break; sum += levels[d].length; }
    if (d < levels.length) (levels[d - 1] || []).forEach((t) => { if (t.kids.length) closed[t.key] = true; });
    stops.forEach((k) => openTo(tr, closed, k));
    return closed;
  }
  const hidden = (t, closed) => (closed[t.key] ? t.kids.length : 0);
  // 畫面上看得到的節點數
  const visibleCount = (tr, closed) => { let c = 0; const f = (t) => { if (t.kind !== 'node' || closed['h:' + t.key]) return; c++; if (!closed[t.key]) t.kids.forEach(f); }; tr.roots.forEach(f); return c; };
  // 卡片的每一列：專員選＝選項、系統判讀＝分支、其他（動作、判決）＝一列內容。kid 是那一列接到的子節點
  function rowsOf(t) {
    const n = nodeOf(t.nid);
    if (n.type === 'manual' || n.type === 'system') return nexts(n).map((x, i) => ({ text: tx(x.label), kid: t.kids[i] || null }));
    return [{ text: tx(n.text && !isFinal(n) ? n.text : n.name || n.text || ''), kid: t.kids[0] || null, end: isFinal(n) }];
  }
  const cardH = (t) => HH + PT + (nodeOf(t.nid).type === 'manual' ? QH : 0) + Math.max(1, rowsOf(t).length) * RH + PB;
  const rowY = (t, i) => HH + PT + (nodeOf(t.nid).type === 'manual' ? QH : 0) + i * RH + 13;
  const nodeKids = (t, closed) => (closed[t.key] ? [] : t.kids.filter((k) => k.kind === 'node' && !closed['h:' + k.key]));
  // 位置：x 照深度、y 由上往下排；父卡片和第一張子卡片對齊（起點在左上角）。不是節點的去向（跳到別支 SOP、同上…）標在那一列的右邊，不另外畫卡片
  // 好幾個起點時由上往下排，每段上面留一列放起點名稱
  const HEAD_H = 26;
  function layout(tr, closed) {
    const boxes = [], edges = [], heads = [];
    let y = 0;
    const place = (t) => {
      const h = cardH(t), kids = nodeKids(t, closed);
      t.x = t.depth * (CW + GX); t.h = h;
      if (!kids.length) { t.y = y; y += h + GY; }
      else { kids.forEach(place); t.y = kids[0].y; if (y < t.y + h + GY) y = t.y + h + GY; }
      boxes.push(t);
      kids.forEach((k) => edges.push([t, k, t.kids.indexOf(k)]));
    };
    tr.roots.forEach((r, i) => {
      if (tr.roots.length > 1 || (r.entry.path || []).length) { heads.push({ y, r }); y += HEAD_H; }
      if (r.kind === 'node') place(r);
      if (i < tr.roots.length - 1) y += 22;
    });
    const w = boxes.length ? Math.max(...boxes.map((b) => b.x)) + CW + 8 : 300;
    return { boxes, edges, heads, w, h: y };
  }

  // ───────── 路由 ─────────
  // PG.mode：full（SOP 全圖）、lesson（看教學場景）、edit（編輯教學場景）；PG.base＝節點編號縮寫用的 SOP
  let CUR = null;    // 目前畫面上的樹：{ tr, closed }
  let ED = null;     // 編輯中的教學場景：{ id, handout, page, zh, en, start, stops }
  async function route(arg, ctx) {
    X = ctx;
    let [id, qs] = String(arg || '').split('?');
    const qp = (k) => decodeURIComponent(((qs || '').match(new RegExp('(?:^|&)' + k + '=([^&]+)')) || [])[1] || '');
    let pick = qp('n');
    // 第 1 版的場景網址（#/sop/SOP55_Node80）→ 那支 SOP，選取那個節點
    if (/^SOP\d+_Node\d+$/.test(id)) { pick = pick || id; id = tbOf(id); }
    const main = X.shell('sop', `<div class="sm-page"><aside class="sm-side card" id="smSide"><div class="empty-state"><span class="spin"></span></div></aside>
      <section class="sm-main" id="smMain"><div class="card empty-state"><span class="spin"></span></div></section></div>`);
    try {
      await Promise.all([loadList(), loadLes()]);
      if (isLive('SOP1')) await loadSop('SOP1');
      if (!CAT) CAT = buildCatalog();
      // 有好幾個起點的 SOP，目錄要用節點名稱 → 先載入那幾支（SOP60、SOP79…）
      const multi = CAT ? Object.keys(CAT.entries).filter((tb) => CAT.entries[tb].length > 1) : [];
      await Promise.all(multi.map((tb) => loadSop(tb).catch(() => null)));
      if (isT()) await loadLessonSops();
    } catch (e) { X.showError(e, main); return; }
    // 有教學場景時預設開教學場景，沒有就開 SOP 全圖
    if (/^SOP\d+$/.test(id)) PG.tab = 'full';
    else if (id) PG.tab = 'teach';
    else if (!PG.tab) PG.tab = Object.keys(LES.lessons).length ? 'teach' : 'full';
    PG.view = id || '';
    if (pick) PG.sel = pick;
    if (PG.tab === 'full') {
      const tb = id || PG.sop || 'SOP1';
      if (PG.sop !== tb) { PG.sel = pick || ''; PG.zoom = 1; }
      PG.sop = tb;
      drawSide();
      drawSop(pick);
      return;
    }
    if (!(id === 'new' || qp('edit'))) ED = null;
    drawSide();
    if (/^L\d+$/.test(id)) { if (qp('edit') && isT()) drawEditor(id); else drawLesson(id, pick); }
    else if (id === 'new' && isT()) drawEditor('', qp('start'), qp('h'));
    else if (/^H\d+$/.test(id) || (id === 'hnew' && isT())) drawHandout(id === 'hnew' ? '' : id);
    else if (id === 'notes' && isT()) drawOrphans();
    else drawTeach();
  }

  function drawSide() {
    const box = $('#smSide');
    if (!box) return;
    const tab = (k, zh, en) => `<button type="button" class="sm-tab ${PG.tab === k ? 'on' : ''}" data-tab="${k}">${esc(U(zh, en))}</button>`;
    const ph = PG.tab === 'teach' ? U('搜尋教學場景、講義', 'Search lessons and handouts') : U('搜尋 SOP、文字、節點編號', 'Search SOPs, text or node ID');
    let h = `<div class="sm-tabs">${tab('teach', '教學場景', 'Lessons')}${tab('full', 'SOP 全圖', 'All SOPs')}</div>
      <div class="sm-search"><input id="smQ" type="search" placeholder="${esc(ph)}" value="${esc(PG.q)}" autocomplete="off"></div><div id="smRes"></div><div id="smCat">`;
    if (PG.tab === 'teach') h += teachCat();
    else if (!CAT) h += `<div class="small muted pad">${esc(U('找不到場景判斷（SOP1）', 'Scene recognition (SOP1) not found'))}</div>`;
    else {
      const cur = PG.sop;
      const row = (tb) => `<a class="sm-row ${tb === cur ? 'on' : ''}" href="#/sop/${esc(tb)}">${esc(sopTitle(tb))}<span class="sm-sub">${esc(tb)}</span></a>`
        + ((CAT.entries[tb] || []).length > 1 ? CAT.entries[tb].map((e) => `<a class="sm-row sub ${tb === cur && PG.sel === e.id ? 'on2' : ''}" href="#/sop/${esc(tb)}?n=${esc(e.id)}">${esc(entryName(tb, e))}</a>`).join('') : '');
      h += row('SOP1');
      CAT.groups.forEach((g) => { h += `<div class="sm-grp">${esc(tx(g.label))}</div>` + g.items.map((it) => row(it.tb)).join(''); });
      if (CAT.others.length) h += `<div class="sm-grp">${esc(U('其他流程', 'Other flows'))}</div>` + CAT.others.map((o) => row(o.tb)).join('');
    }
    box.innerHTML = h + '</div>';
    $$('[data-tab]', box).forEach((b) => { b.onclick = () => { if (PG.tab === b.dataset.tab) return; PG.tab = b.dataset.tab; PG.q = ''; location.hash = PG.tab === 'teach' ? '#/sop/home' : '#/sop/' + (PG.sop || 'SOP1'); }; });
    const q = $('#smQ');
    let tm = null;
    q.addEventListener('input', () => { clearTimeout(tm); tm = setTimeout(() => { PG.q = q.value.trim(); search(); }, 250); });
    if (PG.q) search();
    // 目前的項目捲到目錄中間（不用 scrollIntoView：會連整頁一起捲）
    const on = $('.sm-row.on', box);
    if (on && (on.offsetTop < box.scrollTop || on.offsetTop > box.scrollTop + box.clientHeight - 40)) box.scrollTop = on.offsetTop - box.clientHeight / 2;
  }
  // 教學場景的目錄：講義（照順序）→ 場景（照頁碼）；沒有講義的放最後
  function teachCat() {
    const row = (l) => { const iss = isT() ? lessonIssue(l) : '';
      return `<a class="sm-row sub ${PG.view === l.id ? 'on' : ''}" href="#/sop/${esc(l.id)}" ${iss ? `title="${esc(iss)}"` : ''}>${esc(lName(l))}<span class="sm-sub ${iss ? 'warn' : ''}">${esc(iss ? U('要重設', 'Fix') : pageTxt(l.page))}</span></a>`; };
    let h = '';
    handoutList().forEach((ho) => {
      h += `<div class="sm-hd"><a class="${PG.view === ho.id ? 'on' : ''}" href="#/sop/${esc(ho.id)}">${esc(ho.name)}</a>${isT() ? `<a class="sm-add" href="#/sop/new?h=${esc(ho.id)}">${esc(U('＋ 場景', '+ Lesson'))}</a>` : ''}</div>`;
      const ls = lessonsOf(ho.id);
      h += ls.length ? ls.map(row).join('') : `<div class="small soft" style="padding:2px 22px 6px">${esc(U('還沒有場景', 'No lessons yet'))}</div>`;
    });
    const loose = lessonsOf('');
    if (loose.length) h += `<div class="sm-hd"><span>${esc(U('沒有對應講義', 'No handout'))}</span></div>` + loose.map(row).join('');
    if (!h) h = `<div class="small muted pad">${esc(U('講師還沒有建立教學場景。', 'No lessons yet.'))}</div>`;
    if (isT()) {
      h += `<div class="sm-tools2"><a class="sm-add" href="#/sop/hnew">${esc(U('＋ 新增講義', '+ Handout'))}</a>
        ${handoutList().length ? '' : `<a class="sm-add" href="#/sop/new">${esc(U('＋ 新增場景', '+ Lesson'))}</a>`}</div>`;
      const orph = orphanNotes().length;
      if (orph) h += `<a class="sm-row ${PG.view === 'notes' ? 'on' : ''}" href="#/sop/notes"><span class="warn-t">${esc(U(`備註節點已刪除 ${orph} 則`, `${orph} notes on removed nodes`))}</span></a>`;
    }
    return h;
  }

  // ───────── 教學場景：首頁、講義、場景、編輯 ─────────
  function drawTeach() {
    const box = $('#smMain');
    if (!box) return;
    const hs = handoutList(), loose = lessonsOf('');
    if (!Object.keys(LES.lessons).length && !hs.length) {
      box.innerHTML = `<div class="card empty-state"><h2>${esc(U('還沒有教學場景', 'No lessons yet'))}</h2>
        <p>${esc(isT() ? U('先在左邊「＋ 新增講義」建立講義，再到講義底下新增場景；也可以在「SOP 全圖」點節點，從那裡建立。', 'Add a handout on the left, then add lessons under it. You can also start a lesson from a node in All SOPs.')
          : U('講師會依講義建立教學場景，對照講義每一段在 SOP Tool 實際會走的路線。在那之前，可以先到「SOP 全圖」查看完整路徑。', 'Trainers will add lessons that match each part of the handouts to the actual SOP Tool route. Meanwhile, see All SOPs for the full routes.'))}</p>
        <button class="btn" type="button" id="smToFull">${esc(U('查看 SOP 全圖', 'See all SOPs'))}</button></div>`;
      $('#smToFull').onclick = () => { PG.tab = 'full'; location.hash = '#/sop/' + (PG.sop || 'SOP1'); };
      return;
    }
    const card = (title, link, ls, hid) => `<div class="card sm-ho"><div class="row" style="gap:8px;align-items:center"><h2 style="margin:0">${title}</h2>${link ? `<a class="small" href="${esc(link)}" target="_blank" rel="noopener">${esc(U('開啟講義', 'Open handout'))}</a>` : ''}
        <span class="spacer"></span>${hid && isT() ? `<a class="btn sm" href="#/sop/new?h=${esc(hid)}">${esc(U('＋ 場景', '+ Lesson'))}</a>` : ''}</div>
      ${ls.length ? `<table class="list"><tbody>${ls.map((l) => `<tr class="click" data-l="${esc(l.id)}"><td style="width:70px" class="small soft">${esc(pageTxt(l.page))}</td><td>${esc(lName(l))}</td><td class="small soft">${esc(tbOf(l.start))}</td></tr>`).join('')}</tbody></table>`
        : `<div class="small soft">${esc(U('還沒有場景', 'No lessons yet'))}</div>`}</div>`;
    box.innerHTML = hs.map((ho) => card(esc(ho.name), ho.link, lessonsOf(ho.id), ho.id)).join('') + (loose.length ? card(esc(U('沒有對應講義', 'No handout')), '', loose, '') : '');
    $$('[data-l]', box).forEach((tr) => { tr.onclick = () => { location.hash = '#/sop/' + tr.dataset.l; }; });
  }

  // 講義：名稱、連結、順序、底下的場景；講師可改、刪除（底下沒有場景才能刪）
  function drawHandout(hid) {
    const box = $('#smMain'), ho = hid ? LES.handouts[hid] : { name: '', link: '' };
    if (!box) return;
    if (!ho) { box.innerHTML = `<div class="card empty-state">${esc(U('找不到這份講義', 'Handout not found'))}</div>`; return; }
    const ls = hid ? lessonsOf(hid) : [], ids = handoutList().map((x) => x.id), pos = ids.indexOf(hid);
    box.innerHTML = `<div class="card sm-head">
        ${isT() ? `<div class="form sm-form"><label>${esc(U('講義名稱', 'Handout name'))}<input id="hoName" value="${esc(ho.name)}" maxlength="80"></label>
          <label>${esc(U('講義連結（選填）', 'Link (optional)'))}<input id="hoLink" value="${esc(ho.link || '')}" placeholder="https://"></label></div>
          <div class="row" style="gap:8px"><button class="btn brand" type="button" id="hoSave">${esc(U('儲存', 'Save'))}</button>
            ${hid ? `<button class="btn" type="button" data-mv="-1" ${pos <= 0 ? 'disabled' : ''}>${esc(U('上移', 'Up'))}</button><button class="btn" type="button" data-mv="1" ${pos >= ids.length - 1 ? 'disabled' : ''}>${esc(U('下移', 'Down'))}</button>` : ''}
            <span class="spacer"></span>${hid ? `<button class="btn ghost" type="button" id="hoDel">${esc(U('刪除講義', 'Delete handout'))}</button>` : ''}</div>`
          : `<h1 style="margin:0">${esc(ho.name)}</h1>${ho.link ? `<a href="${esc(ho.link)}" target="_blank" rel="noopener">${esc(U('開啟講義', 'Open handout'))}</a>` : ''}`}
      </div>
      ${hid ? `<div class="card sm-ho"><div class="row" style="gap:8px"><h2 style="margin:0">${esc(U('教學場景', 'Lessons'))}</h2><span class="spacer"></span>${isT() ? `<a class="btn sm" href="#/sop/new?h=${esc(hid)}">${esc(U('＋ 場景', '+ Lesson'))}</a>` : ''}</div>
        ${ls.length ? `<table class="list"><tbody>${ls.map((l) => `<tr class="click" data-l="${esc(l.id)}"><td style="width:70px" class="small soft">${esc(pageTxt(l.page))}</td><td>${esc(lName(l))}</td><td class="small soft">${esc(tbOf(l.start))}</td></tr>`).join('')}</tbody></table>` : `<div class="small soft">${esc(U('還沒有場景', 'No lessons yet'))}</div>`}</div>` : ''}`;
    $$('[data-l]', box).forEach((tr) => { tr.onclick = () => { location.hash = '#/sop/' + tr.dataset.l; }; });
    if (!isT()) return;
    $('#hoSave').onclick = async (ev) => {
      ev.target.disabled = true;
      try { const r = await X.api('l_handoutSave', { id: hid, name: $('#hoName').value, link: $('#hoLink').value }); X.toast(U('已儲存', 'Saved')); await loadLes(); location.hash = '#/sop/' + r.id; if (hid === r.id) route(r.id, X); }
      catch (e) { X.toast(e.message, 6000); ev.target.disabled = false; }
    };
    $$('[data-mv]', box).forEach((b) => { b.onclick = async () => {
      const a = ids.slice(), j = pos + Number(b.dataset.mv); [a[pos], a[j]] = [a[j], a[pos]];
      try { await X.api('l_handoutOrder', { ids: a }); await loadLes(); drawSide(); drawHandout(hid); } catch (e) { X.toast(e.message, 6000); }
    }; });
    if ($('#hoDel')) $('#hoDel').onclick = async () => {
      if (!(await X.confirmBox(U(`刪除講義「${ho.name}」？`, `Delete handout "${ho.name}"?`), U('刪除', 'Delete')))) return;
      try { await X.api('l_handoutDel', { id: hid }); await loadLes(); location.hash = '#/sop/home'; } catch (e) { X.toast(e.message, 6000); }
    };
  }

  // 看教學場景
  async function drawLesson(lid, focus) {
    const box = $('#smMain'), l = LES.lessons[lid];
    if (!box) return;
    if (!l) { box.innerHTML = `<div class="card empty-state">${esc(U('找不到這個教學場景', 'Lesson not found'))}</div>`; return; }
    box.innerHTML = `<div class="card empty-state"><span class="spin"></span></div>`;
    try { await loadSop(tbOf(l.start)); } catch (e) { X.showError(e, box); return; }
    const iss = lessonIssue(l), ho = LES.handouts[l.handout];
    const tr = await buildLesson(l.start, l.stops);
    const key = 'L:' + lid;
    if (!PG.closed[key]) PG.closed[key] = autoClose(tr, l.routeOnly);
    const closed = PG.closed[key];
    if (focus && tr.first[focus]) openTo(tr, closed, tr.first[focus]);
    PG.mode = 'lesson'; PG.route = !!l.routeOnly; PG.base = tbOf(l.start);
    if (PG.lesson !== lid) { PG.sel = focus || ''; PG.zoom = 1; PG.lesson = lid; }
    // 標題下的 SOP：只算畫面上看得到的節點（收合起來的不算）
    const tbs = [];
    const seenTb = (t) => { if (t.kind !== 'node' || closed['h:' + t.key]) return; if (!tbs.includes(tbOf(t.nid))) tbs.push(tbOf(t.nid)); if (!closed[t.key]) t.kids.forEach(seenTb); };
    tr.roots.forEach(seenTb);
    box.innerHTML = `<div class="card sm-head">
        <div class="row" style="gap:8px;align-items:center;flex-wrap:wrap"><h1 style="margin:0">${esc(lName(l))}</h1>
          ${ho ? `<span class="small muted">${esc(ho.name)} ${esc(pageTxt(l.page))}</span>${ho.link ? `<a class="small" href="${esc(ho.link)}" target="_blank" rel="noopener">${esc(U('開啟講義', 'Open handout'))}</a>` : ''}` : ''}
          <span class="spacer"></span>${isT() ? `<a class="btn sm" href="#/sop/${esc(lid)}?edit=1">${esc(U('編輯', 'Edit'))}</a>` : ''}<button class="btn sm" type="button" id="smLink">${esc(U('複製連結', 'Copy link'))}</button></div>
        ${iss && isT() ? `<div class="banner warn">${esc(iss)}${esc(U('：SOP 改版了，請按「編輯」重新選。', ': the SOP has changed. Edit the lesson to fix it.'))}</div>` : ''}
        <div class="small soft">${esc(tbs.join(' → '))}・${esc(U(`${visibleCount(tr, closed)} 個節點`, `${visibleCount(tr, closed)} nodes`))}${(l.stops || []).length ? '・' + esc(U(`停止點 ${(l.stops || []).length} 個`, `${(l.stops || []).length} stop points`)) : ''}${l.updBy ? '・' + esc(U('更新 ', 'Updated by ') + l.updBy.split('@')[0]) : ''}</div>
      </div>${canvasCard()}`;
    CUR = { tr, closed };
    bindCanvas(tr, closed);
    $('#smLink').onclick = () => copyLink('#/sop/' + lid + (PG.sel ? '?n=' + PG.sel : ''));
    if (PG.sel && tr.first[PG.sel]) showDetail();
    if (focus) setTimeout(() => scrollToKey(tr.first[focus]), 30);
  }

  // 編輯教學場景：講義、頁碼、名稱（中／英）、起點；預覽圖上點節點設停止點、寫備註
  async function drawEditor(lid, start0, h0) {
    const box = $('#smMain');
    if (!box) return;
    const l = lid ? LES.lessons[lid] : null;
    if (lid && !l) { box.innerHTML = `<div class="card empty-state">${esc(U('找不到這個教學場景', 'Lesson not found'))}</div>`; return; }
    if (!ED || ED.id !== lid || (!lid && (start0 || h0))) {
      ED = l ? { id: lid, handout: l.handout || '', page: l.page || '', zh: l.name.zh, en: l.name.en || '', start: l.start, stops: (l.stops || []).slice(), routeOnly: !!l.routeOnly }
        : { id: '', handout: h0 || '', page: '', zh: '', en: '', start: /^SOP\d+_Node\d+$/.test(start0) ? start0 : '', stops: [], routeOnly: false };
      PG.sel = ''; PG.zoom = 1;
    }
    PG.mode = 'edit'; PG.base = tbOf(ED.start);
    if (ED.start) { try { await loadSop(tbOf(ED.start)); } catch (e) { X.showError(e, box); return; } }
    const hs = handoutList(), sn = ED.start ? nodeOf(ED.start) : null;
    box.innerHTML = `<div class="card sm-head">
        <div class="row" style="gap:8px"><h1 style="margin:0">${esc(lid ? U('編輯教學場景', 'Edit lesson') : U('新增教學場景', 'New lesson'))}</h1><span class="spacer"></span>
          ${lid ? `<button class="btn sm-del" type="button" id="edDel">${esc(U('刪除', 'Delete'))}</button>` : ''}<a class="btn" href="${lid ? '#/sop/' + esc(lid) : '#/sop/home'}">${esc(U('取消', 'Cancel'))}</a><button class="btn brand" type="button" id="edSave">${esc(U('儲存', 'Save'))}</button></div>
        <div class="sm-eg">
          <label>${esc(U('講義', 'Handout'))}<select id="edH"><option value="">${esc(U('（沒有對應講義）', '(No handout)'))}</option>${hs.map((h) => `<option value="${esc(h.id)}" ${h.id === ED.handout ? 'selected' : ''}>${esc(h.name)}</option>`).join('')}</select></label>
          <label>${esc(U('頁碼', 'Page'))}<input id="edP" value="${esc(ED.page)}" maxlength="20" placeholder="12"></label>
          <label>${esc(U('場景名稱', 'Lesson name'))}<input id="edZh" value="${esc(ED.zh)}" maxlength="80"></label>
          <label>${esc(U('英文名稱（選填，給 BPO）', 'English name (optional)'))}<input id="edEn" value="${esc(ED.en)}" maxlength="120"></label>
          <label class="wide">${esc(U('起點', 'Start'))}<div class="sm-start">${sn ? `<span><b>${esc(ED.start)}</b>　${esc(optName(sn))}</span>` : `<span class="soft">${esc(U('還沒選', 'Not chosen'))}</span>`}
            <input id="edQ" type="search" placeholder="${esc(U('搜尋節點文字或編號來更換', 'Search text or node ID'))}" autocomplete="off"></div><div id="edRes" class="sm-pick"></div></label>
          ${sn ? `<label class="wide">${esc(U('停止點（可以多個；路線畫到這裡就停）', 'Stop points (optional, more than one is fine)'))}<div class="sm-start">
            ${ED.stops.map((nid) => { const n = nodeOf(nid); return `<span class="sm-chip">${esc(shortId(nid))}　${esc(n ? optName(n) : U('（找不到）', '(missing)'))}<a data-rm="${esc(nid)}">${esc(U('移除', 'Remove'))}</a></span>`; }).join('')}
            <input id="edS" type="search" placeholder="${esc(U('搜尋這條路線上的節點文字或編號來加入', 'Search nodes on this route to add'))}" autocomplete="off"></div><div id="edSRes" class="sm-pick"></div></label>
          <label class="wide sm-ck"><span><input type="checkbox" id="edRoute" ${ED.routeOnly ? 'checked' : ''}> ${esc(U('只畫通往停止點的路線（其他岔路只畫下一步、收合）', 'Only draw the routes to the stop points (other branches show one step, collapsed)'))}</span></label>` : ''}
        </div>
        <div class="small soft" id="edInfo"></div>
      </div>${ED.start && sn ? canvasCard(U('預覽：點節點設停止點或寫講義備註', 'Preview: click a node to set a stop point or add a note')) : `<div class="card empty-state">${esc(U('選好起點後，這裡會畫出路線', 'Choose a start node to preview the route'))}</div>`}`;
    const keep = () => { ED.handout = $('#edH').value; ED.page = $('#edP').value; ED.zh = $('#edZh').value; ED.en = $('#edEn').value; };
    $$('#edH, #edP, #edZh, #edEn', box).forEach((el) => el.addEventListener('change', keep));
    let tm = null;
    $('#edQ').addEventListener('input', (ev) => { clearTimeout(tm); tm = setTimeout(() => pickStart(ev.target.value), 250); });
    $('#edSave').onclick = async (ev) => {
      keep();
      ev.target.disabled = true;
      try {
        const r = await X.api('l_lessonSave', { id: ED.id, handout: ED.handout, page: ED.page, name: { zh: ED.zh, en: ED.en }, start: ED.start, stops: ED.stops, routeOnly: ED.routeOnly });
        X.toast(U('已儲存', 'Saved')); ED = null; delete PG.closed['L:' + r.id]; await loadLes(); location.hash = '#/sop/' + r.id;
      } catch (e) { X.toast(e.message, 6000); ev.target.disabled = false; }
    };
    if ($('#edDel')) $('#edDel').onclick = async () => {
      if (!(await X.confirmBox(U(`刪除教學場景「${ED.zh}」？`, `Delete lesson "${ED.zh}"?`), U('刪除', 'Delete')))) return;
      try { await X.api('l_lessonDel', { id: lid }); ED = null; await loadLes(); location.hash = '#/sop/home'; } catch (e) { X.toast(e.message, 6000); }
    };
    if (!ED.start || !sn) return;
    PG.base = tbOf(ED.start); PG.route = ED.routeOnly;
    $$('[data-rm]', box).forEach((a) => { a.onclick = () => { keep(); ED.stops = ED.stops.filter((x) => x !== a.dataset.rm); drawEditor(ED.id, '', ''); }; });
    $('#edRoute').onchange = (ev) => { keep(); ED.routeOnly = ev.target.checked; drawEditor(ED.id, '', ''); };
    let tm2 = null;
    $('#edS').addEventListener('input', (ev) => { clearTimeout(tm2); tm2 = setTimeout(() => pickStop(ev.target.value, keep), 200); });
    const tr = await buildLesson(ED.start, ED.stops);
    const closed = autoClose(tr, ED.routeOnly);
    CUR = { tr, closed };
    const n = visibleCount(tr, closed);
    $('#edInfo').innerHTML = esc(U(`${n} 個節點・停止點 ${ED.stops.length} 個`, `${n} nodes · ${ED.stops.length} stop points`)) + (n > 40 ? `　<span class="warn-t">${esc(U('節點有點多，可以加停止點或拆成兩個場景', 'This is large: add stop points or split it'))}</span>` : '');
    bindCanvas(tr, closed);
    if (PG.sel && tr.first[PG.sel]) showDetail();
  }
  // 起點搜尋：同出題的規則（215、Node215、SOP1_Node215、文字）；判決、結束節點不能當起點
  async function pickStart(q) {
    const box = $('#edRes');
    if (!box) return;
    const k = String(q || '').trim().toLowerCase();
    if (!k) { box.innerHTML = ''; return; }
    if (LIST.some((x) => !SOPS[x.taskbot])) { box.innerHTML = `<div class="small muted pad"><span class="spin"></span> ${esc(U('載入 SOP 中…', 'Loading SOPs…'))}</div>`; await loadAll(); }
    const hits = findNodes(k).filter((x) => !isFinal(nodeOf(x))).slice(0, 30);
    box.innerHTML = hits.length ? hits.map((nid) => `<div class="sm-ph" data-s="${esc(nid)}"><b>${esc(optName(nodeOf(nid)))}</b><span>${esc(nid)}　${esc(sopTitle(tbOf(nid)))}</span></div>`).join('')
      : `<div class="small muted pad">${esc(U('找不到符合的節點', 'No matching nodes'))}</div>`;
    $$('[data-s]', box).forEach((el) => { el.onclick = () => {
      ED.handout = $('#edH').value; ED.page = $('#edP').value; ED.zh = $('#edZh').value; ED.en = $('#edEn').value;
      ED.start = el.dataset.s; ED.stops = []; PG.sel = '';
      if (!ED.zh) ED.zh = shortName(nodeOf(ED.start)).slice(0, 80);
      drawEditor(ED.id, '', '');
    }; });
  }
  // 停止點搜尋：只找這條路線上的節點（起點除外）
  function pickStop(q, keep) {
    const box = $('#edSRes'), tr = CUR && CUR.tr;
    if (!box || !tr) return;
    const k = String(q || '').trim().toLowerCase();
    if (!k) { box.innerHTML = ''; return; }
    const on = tr.first, hits = findNodes(k).filter((nid) => on[nid] && nid !== ED.start && !ED.stops.includes(nid)).slice(0, 30);
    box.innerHTML = hits.length ? hits.map((nid) => `<div class="sm-ph" data-st="${esc(nid)}"><b>${esc(optName(nodeOf(nid)))}</b><span>${esc(nid)}　${esc(typeName(nodeOf(nid).type))}</span></div>`).join('')
      : `<div class="small muted pad">${esc(U('這條路線上找不到符合的節點', 'No matching nodes on this route'))}</div>`;
    $$('[data-st]', box).forEach((el) => { el.onclick = () => { keep(); ED.stops = ED.stops.concat([el.dataset.st]); drawEditor(ED.id, '', ''); }; });
  }
  function findNodes(k) {
    const m = k.match(/^(?:(sop\d+)_(?:f\d+_)?)?(?:node)?(\d+)$/), out = [];
    LIST.forEach((x) => { const sp = SOPS[x.taskbot]; if (!sp) return;
      Object.entries(sp.nodes).forEach(([nid, n]) => {
        const num = (nid.match(/_Node(\d+)$/i) || [])[1];
        if (m && num === m[2] && (!m[1] || m[1] === x.taskbot.toLowerCase())) { out.unshift(nid); return; }
        if ((!m || /^\d+$/.test(k)) && [n.name, n.question, tx(n.name), tx(n.question)].join(' ').toLowerCase().includes(k)) out.push(nid);
      }); });
    return out;
  }

  // 改版後找不到節點的備註（講師）：列出來刪除
  function drawOrphans() {
    const box = $('#smMain');
    if (!box) return;
    const ids = orphanNotes();
    box.innerHTML = `<div class="card sm-head"><h1 style="margin:0">${esc(U('備註節點已刪除', 'Notes on removed nodes'))}</h1>
      <div class="small soft">${esc(U('這些備註寫的節點在現在的上線版 SOP 找不到了（SOP 改版）。內容可以複製到新的節點再刪除。', 'These nodes no longer exist in the live SOP. Copy the note to the new node, then delete it.'))}</div></div>
      <div class="card sm-ho">${ids.length ? `<table class="list"><tbody>${ids.map((nid) => { const n = LES.notes[nid];
        return `<tr><td style="width:150px" class="small">${esc(nid)}</td><td>${esc(n.zh)}${n.en ? `<div class="small soft">${esc(n.en)}</div>` : ''}</td><td style="width:80px"><button class="btn sm ghost" type="button" data-del="${esc(nid)}">${esc(U('刪除', 'Delete'))}</button></td></tr>`; }).join('')}</tbody></table>`
        : `<div class="small soft">${esc(U('沒有需要處理的備註', 'Nothing to fix'))}</div>`}</div>`;
    $$('[data-del]', box).forEach((b) => { b.onclick = async () => {
      try { await X.api('n_noteSave', { node: b.dataset.del, zh: '' }); await loadLes(); drawSide(); drawOrphans(); } catch (e) { X.toast(e.message, 6000); }
    }; });
  }

  // ───────── SOP 全圖 ─────────
  async function drawSop(focus) {
    const box = $('#smMain'), tb = PG.sop;
    if (!box) return;
    if (!isLive(tb)) { box.innerHTML = `<div class="card empty-state">${esc(U('找不到這支 SOP（可能已下線）', 'SOP not found (it may be offline)'))}</div>`; return; }
    try { await loadSop(tb); } catch (e) { X.showError(e, box); return; }
    PG.mode = 'full'; PG.base = tb;
    if (PG.hl && tbOf(PG.hl.n) !== tb) PG.hl = null;
    const tr = buildTree(tb);
    if (!PG.closed[tb]) PG.closed[tb] = autoClose(tr);
    const closed = PG.closed[tb];
    if (focus && tr.first[focus]) openTo(tr, closed, tr.first[focus]);
    const it = listItem(tb), ne = tr.roots.filter((r) => !r.entry.head && r.entry.path.length).length;
    box.innerHTML = `<div class="card sm-head">
        <div class="row" style="gap:8px;align-items:center;flex-wrap:wrap"><h1 style="margin:0">${esc(sopTitle(tb))}</h1><span class="small muted">${esc(tb)}</span>
          <span class="spacer"></span><button class="btn sm" type="button" id="smLink">${esc(U('複製連結', 'Copy link'))}</button></div>
        <div class="small soft">${esc(it.flowId || '')}${it.fetchedAt ? '・' + esc(U('更新 ', 'Updated ') + it.fetchedAt) : ''}・${esc(U(`${tr.total} 個節點`, `${tr.total} nodes`))}${ne > 1 ? '・' + esc(U(`從場景判斷進來的起點 ${ne} 個`, `${ne} entry points from scene recognition`)) : ''}</div>
      </div>${canvasCard()}`;
    CUR = { tr, closed };
    bindCanvas(tr, closed);
    $('#smLink').onclick = () => copyLink('#/sop/' + tb + (PG.sel ? '?n=' + PG.sel : ''));
    if (PG.pend && tr.first[PG.pend]) { const f = PG.pend; PG.pend = ''; focusPath(f); return; }
    PG.pend = '';
    if (PG.sel && tr.first[PG.sel]) showDetail();
    if (focus) setTimeout(() => scrollToKey(tr.first[focus]), 30);
  }
  function copyLink(h) { const u = location.origin + location.pathname + h; try { navigator.clipboard.writeText(u); X.toast(U('已複製連結', 'Link copied')); } catch (_) { X.toast(u, 6000); } }

  // ───────── 路徑圖（三種畫面共用） ─────────
  function canvasCard(hint) {
    return `<div class="card sm-canvas-card ${PG.max ? 'sm-max' : ''}">
        <div class="sm-tools"><button class="btn sm" type="button" data-z="-1">−</button><span class="small" id="smZ">${Math.round(PG.zoom * 100)}%</span><button class="btn sm" type="button" data-z="1">＋</button>
          <button class="btn sm" type="button" id="smOpen">${esc(U('全部展開', 'Expand all'))}</button><button class="btn sm" type="button" id="smShut">${esc(U('全部收合', 'Collapse all'))}</button><button class="btn sm" type="button" id="smClose">${esc(U('還原', 'Reset'))}</button>
          <button class="btn sm" type="button" id="smMax">${esc(PG.max ? U('縮小', 'Exit full screen') : U('放大', 'Full screen'))}</button>
          ${hint ? `<span class="small soft">${esc(hint)}</span>` : ''}
          <span class="spacer"></span><span class="sm-legend"><i class="c-man"></i>${esc(typeName('manual'))}<i class="c-sys"></i>${esc(typeName('system'))}<i class="c-act"></i>${esc(U('動作／判決', 'Action / judge'))}<i class="diff"></i>${esc(U('講義與 SOP 不同', 'Differs from handout'))}<i class="stop"></i>${esc(U('停止點', 'Stop point'))}</span></div>
        <div class="sm-body"><div class="sm-canvas" id="smCv"></div><aside class="sm-detail" id="smDet" hidden></aside></div>
      </div>`;
  }
  function bindCanvas(tr, closed) {
    const box = $('#smMain');
    drawCanvas(tr, closed);
    $$('[data-z]', box).forEach((b) => { b.onclick = () => { PG.zoom = Math.min(1.5, Math.max(0.4, Math.round((PG.zoom + Number(b.dataset.z) * 0.1) * 10) / 10)); $('#smZ').textContent = Math.round(PG.zoom * 100) + '%'; drawCanvas(tr, closed); }; });
    $('#smOpen').onclick = () => { Object.keys(closed).forEach((k) => delete closed[k]); drawCanvas(tr, closed); };
    // 全部收合：每個起點只剩那一張卡片（2026-11-30 Chris）；還原＝回到剛打開的樣子（講師設定的主線、停止點）
    $('#smShut').onclick = () => { Object.keys(closed).forEach((k) => delete closed[k]); tr.roots.forEach((r) => { if (r.kind === 'node') closed[r.key] = true; }); drawCanvas(tr, closed); };
    $('#smClose').onclick = () => { Object.keys(closed).forEach((k) => delete closed[k]); Object.assign(closed, autoClose(tr, PG.mode !== 'full' && PG.route)); drawCanvas(tr, closed); };
    // 放大（2026-11-30 Chris：呈現區域太小）：路徑圖＋側欄蓋滿整個瀏覽器畫面；Esc 或「縮小」回來
    $('#smMax').onclick = () => setMax(!PG.max);
  }
  function setMax(on) {
    PG.max = !!on;
    const c = $('.sm-canvas-card'), b = $('#smMax');
    if (c) c.classList.toggle('sm-max', PG.max);
    if (b) b.textContent = PG.max ? U('縮小', 'Exit full screen') : U('放大', 'Full screen');
    document.body.classList.toggle('sm-noscroll', PG.max);
  }
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && PG.max && $('.sm-canvas-card')) setMax(false); });
  window.addEventListener('hashchange', () => { if (PG.max && !/^#\/sop\b/.test(location.hash)) { PG.max = false; document.body.classList.remove('sm-noscroll'); } });
  // 只展開這條路線（2026-11-30 Chris：上課先全部收合，找到節點後只展開那一條）：起點到這個節點只畫這一條線上的卡片，
  // 路上其他選項不畫卡片（列右邊「+」）、這個節點後面收合、其他起點收合
  function focusPath(nid) {
    const { tr, closed } = CUR, key = tr.first[nid];
    if (!key) return;
    Object.keys(closed).forEach((k) => delete closed[k]);
    const parts = key.split('.'), onPath = {};
    for (let i = 1; i <= parts.length; i++) onPath[parts.slice(0, i).join('.')] = 1;
    const walk = (t) => {
      if (t.kind !== 'node') return;
      if (!onPath[t.key]) return;
      if (t.key === key) { if (t.kids.some((k) => k.kind === 'node')) closed[t.key] = true; return; }
      t.kids.forEach((k) => { if (k.kind !== 'node') return; if (onPath[k.key]) walk(k); else closed['h:' + k.key] = true; });
    };
    tr.roots.forEach((r) => { if (r.kind !== 'node') return; if (onPath[r.key]) walk(r); else closed[r.key] = true; });
    PG.sel = nid; drawCanvas(tr, closed); showDetail(); scrollToKey(key);
  }
  // 展開到某個節點：把它所有祖先的收合拿掉
  function openTo(tr, closed, key) {
    const parts = String(key).split('.');
    for (let i = 1; i < parts.length; i++) delete closed[parts.slice(0, i).join('.')];
    for (let i = 2; i <= parts.length; i++) delete closed['h:' + parts.slice(0, i).join('.')];
  }
  // 只捲路徑圖的框，不捲整頁
  function scrollToKey(key) {
    const el = key && $(`#smCv [data-k="${key}"]`), cv = $('#smCv');
    if (!el || !cv) return;
    const z = PG.zoom;
    cv.scrollTo({ left: Math.max(0, parseFloat(el.style.left) * z - cv.clientWidth / 2 + (CW / 2) * z), top: Math.max(0, parseFloat(el.style.top) * z - 60), behavior: 'smooth' });
  }

  function drawCanvas(tr, closed) {
    const cv = $('#smCv');
    if (!cv) return;
    const L = layout(tr, closed), z = PG.zoom;
    const ln = L.edges.map(([a, b, i]) => { const x1 = a.x + CW, y1 = a.y + rowY(a, i), x2 = b.x, y2 = b.y + HH / 2, mx = (x1 + x2) / 2;
      return `<path d="M${x1} ${y1} C${mx} ${y1} ${mx} ${y2} ${x2} ${y2}"/><circle cx="${x1}" cy="${y1}" r="3.5"/><circle cx="${x2}" cy="${y2}" r="3.5"/>`; }).join('');
    const hd = L.heads.map((h) => `<div class="sm-entry" style="top:${h.y}px">${esc(h.r.entry.head ? U('SOP 開頭', 'Start of SOP') : U('起點：', 'Entry: ') + entryName(PG.sop, h.r.entry))}</div>`).join('');
    const bx = L.boxes.map((t) => cardHtml(t, closed)).join('');
    cv.innerHTML = `<div class="sm-zoom" style="width:${L.w * z}px;height:${L.h * z}px"><div class="sm-inner" style="width:${L.w}px;height:${L.h}px;transform:scale(${z})">
      <svg class="sm-lines" width="${L.w}" height="${L.h}" aria-hidden="true">${ln}</svg>${hd}${bx}</div></div>`;
    $$('.sm-c', cv).forEach((el) => el.addEventListener('click', (ev) => {
      const tg = ev.target.closest('[data-tg]');
      // 一次只展開一層（2026-11-30 Chris）：打開的節點底下的節點先維持收合；「−」整段收起來
      if (tg) {
        ev.stopPropagation();
        const k2 = tg.dataset.tg, t = L.boxes.find((b) => b.key === k2);
        if (closed[k2]) { delete closed[k2]; if (t) t.kids.forEach((c) => { if (c.kind === 'node' && c.kids.some((g) => g.kind === 'node')) closed[c.key] = true; }); } else closed[k2] = true;
        drawCanvas(tr, closed); return;
      }
      // 岔路的「+」：長出那張卡片（它底下先收合）
      const sh = ev.target.closest('[data-show]');
      if (sh) { ev.stopPropagation(); delete closed['h:' + sh.dataset.show]; closed[sh.dataset.show] = true; const t = L.boxes.find((b) => b.kids.some((k) => k.key === sh.dataset.show)); const k = t && t.kids.find((x) => x.key === sh.dataset.show); if (k && !k.kids.some((g) => g.kind === 'node')) delete closed[sh.dataset.show]; drawCanvas(tr, closed); return; }
      // 列右邊的標記：JUMP FLOW（別支 SOP）、回場景判斷、同上
      const tag = ev.target.closest('[data-go-kind]');
      if (tag) {
        ev.stopPropagation();
        const k = tag.dataset.goKind, nid = tag.dataset.go;
        if (k === 'ref') { selectNode(nid); return; }
        if (k === 'sop' && PG.mode !== 'edit') { PG.tab = 'full'; location.hash = '#/sop/' + tbOf(nid) + '?n=' + nid; }
        return;
      }
      PG.sel = el.dataset.n; $$('.sm-c.sel', cv).forEach((x) => x.classList.remove('sel')); el.classList.add('sel'); showDetail();
    }));
  }
  function selectNode(nid) {
    const { tr, closed } = CUR;
    openTo(tr, closed, tr.first[nid]); PG.sel = nid; drawCanvas(tr, closed); showDetail(); scrollToKey(tr.first[nid]);
  }
  // 節點編號：同一支 SOP 只寫 Node 幾號，跨 SOP 寫完整（SOP51_Node1）
  const shortId = (nid) => (tbOf(nid) === PG.base ? String(nid).replace(/^SOP\d+_/, '') : nid);

  // 卡片：藍＝系統判讀、黃＝專員選、綠＝動作／判決／結束（同 SOP Tool）
  const cardCls = (t) => (t === 'system' ? 'c-sys' : t === 'manual' ? 'c-man' : 'c-act');
  function rowTag(kid, closed) {
    if (!kid) return '';
    if (kid.kind === 'node' && closed['h:' + kid.key]) return `<span class="sm-tag more" data-show="${esc(kid.key)}" title="${esc(optName(nodeOf(kid.nid)))}">+</span>`;
    if (kid.kind === 'sop') {
      const back = tbOf(kid.nid) === 'SOP1';
      return `<span class="sm-tag ${back ? 'back' : ''}" data-go-kind="sop" data-go="${esc(kid.nid)}" title="${esc(back ? U('回到場景判斷', 'Back to scene recognition') : U(`跳到 ${tbOf(kid.nid)}・`, `Go to ${tbOf(kid.nid)} · `) + sopTitle(tbOf(kid.nid)))}">${esc(back ? U('回場景判斷', 'BACK TO SCENE') : 'JUMP FLOW')}</span>`;
    }
    if (kid.kind === 'ref') { const n = nodeOf(kid.nid); return `<span class="sm-tag ref" data-go-kind="ref" data-go="${esc(kid.nid)}" title="${esc(n ? optName(n) : kid.nid)}">${esc(U('同上 ', 'SEE ') + shortId(kid.nid))}</span>`; }
    if (kid.kind === 'jump') return `<span class="sm-tag off" title="${esc(U(`跳到 ${tbOf(kid.nid)}（沒有上線）`, `Goes to ${tbOf(kid.nid)} (not live)`))}">JUMP FLOW</span>`;
    if (kid.kind === 'wait') return `<span class="sm-tag off">${esc(U('載入中', 'LOADING'))}</span>`;
    return '';
  }
  function cardHtml(t, closed) {
    const n = nodeOf(t.nid), nt = noteOf(t.nid), rows = rowsOf(t), nk = t.kids.filter((k) => k.kind === 'node').length, hid = closed[t.key] && nk;
    const tg = nk ? `<button type="button" class="sm-tg" data-tg="${esc(t.key)}" title="${esc(hid ? U('展開下一層', 'Expand one level') : U('收合', 'Collapse'))}">${hid ? (t.stop ? U('後續 +', 'More +') : '+') + nk : '−'}</button>` : '';
    const q = n.type === 'manual' ? `<div class="sm-q" title="${esc(tx(n.question || ''))}">${esc(tx(n.question || n.name || ''))}</div>` : '';
    const hl = (r) => PG.hl && PG.hl.n === t.nid && r.kid && r.kid.nid === PG.hl.to;
    const rw = rows.map((r) => `<div class="sm-r ${r.end ? 'end' : ''} ${hl(r) ? 'hl' : ''}"><span class="sm-rt" title="${esc(r.text)}">${esc(r.text)}</span>${r.end ? '<span class="sm-tag endt">END</span>' : rowTag(r.kid, closed)}</div>`).join('');
    return `<div class="sm-c ${cardCls(n.type)} ${t.nid === PG.sel ? 'sel' : ''} ${t.stop ? 'stop' : ''} ${nt ? 'nt-' + nt.kind : ''}" data-n="${esc(t.nid)}" data-k="${esc(t.key)}" style="left:${t.x}px;top:${t.y}px;width:${CW}px;height:${t.h}px">
      <div class="sm-ch"><span class="sm-ct" title="${esc(optName(n))}">${esc(optName(n))}</span><span class="sm-cid">${nt ? `<b class="sm-nb">${esc(U('註', 'Note'))}</b>` : ''}${t.stop ? `<b class="sm-sb">${esc(U('停止點', 'Stop'))}</b>` : ''}${esc(shortId(t.nid).replace(/^Node/, ''))}</span>${tg}</div>
      <div class="sm-cb">${q}${rw}</div></div>`;
  }

  // ───────── 從哪裡跳進來（2026-11-30 Chris：SOP 全圖只畫一支 SOP，要看得到別支 SOP 從哪裡跳進來） ─────────
  // 全部上線 SOP 載入後掃一次：別支 SOP 的節點，選項／分支接到這支 SOP 的，就是上游（測試節點不算）
  let UP = null;
  function upIndex() {
    if (UP) return UP;
    UP = {};
    Object.keys(SOPS).filter(isLive).forEach((stb) => {
      const sp = SOPS[stb];
      Object.keys(sp.nodes).forEach((src) => {
        const sn = sp.nodes[src];
        if (TEST_NODE.test(sn.name || '')) return;
        nexts(sn).forEach((x) => { const ttb = tbOf(x.to); if (x.to && ttb !== stb) (UP[ttb] = UP[ttb] || []).push({ src, to: x.to, label: x.label }); });
      });
    });
    const num = (nid) => parseInt(tbOf(nid).slice(3), 10) || 0;
    Object.values(UP).forEach((a) => a.sort((p, q) => num(p.src) - num(q.src) || p.src.localeCompare(q.src)));
    return UP;
  }
  // SOP1 的節點寫它屬於哪個分組（Review／Dispute）
  const groupOf = (src) => { if (tbOf(src) !== 'SOP1' || !CAT || !CAT.own[src]) return ''; return tx((CAT.groups[CAT.own[src].g] || {}).label || ''); };
  function upHtml(tb) {
    const hd = (c) => `<div class="sm-dh sm-uph"><span>${esc(U('從哪裡跳進來', 'Entered from'))}</span>${c}</div>`;
    if (!ALLDONE) return hd('') + `<div class="small soft"><span class="spin"></span> ${esc(U('載入 SOP 中…', 'Loading SOPs…'))}</div>`;
    const list = upIndex()[tb] || [];
    if (!list.length) return hd('') + `<div class="small soft">${esc(U('沒有別支 SOP 跳進來', 'No other SOP jumps here'))}</div>`;
    const tos = [];
    list.forEach((u) => { if (!tos.includes(u.to)) tos.push(u.to); });
    const eName = (to) => { const m = nodeOf(to); return m ? tx(shortName(m)) : to; };
    const row = (u) => { const sn = nodeOf(u.src), g = groupOf(u.src), hl = PG.hl && PG.hl.n === u.src && PG.hl.to === u.to;
      return `<button type="button" class="sm-up ${hl ? 'hl' : ''}" data-up="${esc(u.src)}" data-to="${esc(u.to)}">
        <span class="sm-up1"><b>${esc(tbOf(u.src) + ' ' + sopTitle(tbOf(u.src)))}</b>${g ? `<i>${esc(g)}</i>` : ''}</span>
        <span>${esc(sn ? optName(sn) : u.src)}${u.label ? ` › ${esc(U('選項「', 'option "') + tx(u.label) + U('」', '"'))}` : ''}</span>
        <span class="small soft">${esc(pointId(u.src))}</span></button>`; };
    const body = tos.length === 1
      ? `<div class="small soft">${esc(U(`跳進「${eName(tos[0])}」的上游節點`, `Upstream nodes that jump to "${eName(tos[0])}"`))}</div><div class="sm-ups">${list.map(row).join('')}</div>`
      : tos.map((to) => `<div class="small soft">${esc(U(`跳進「${eName(to)}」`, `Into "${eName(to)}"`))}</div><div class="sm-ups">${list.filter((u) => u.to === to).map(row).join('')}</div>`).join('');
    return hd(`<span class="soft">${esc(U(`${list.length} 處`, `${list.length}`))}</span>`) + body;
  }
  // 點上游：換到那支 SOP 的全圖，只展開到那個節點，跳過來的那一列標橘色；瀏覽器上一頁回來
  function bindUp(nid) {
    const box = $('#smUpBox');
    if (!box) return;
    $$('[data-up]', box).forEach((b) => { b.onclick = () => { PG.tab = 'full'; PG.hl = { n: b.dataset.up, to: b.dataset.to }; PG.pend = b.dataset.up; location.hash = '#/sop/' + tbOf(b.dataset.up) + '?n=' + b.dataset.up; }; });
    if (ALLDONE) return;
    loadAll().then(() => { const bx = $('#smUpBox'); if (bx && PG.sel === nid) { bx.innerHTML = upHtml(tbOf(nid)); bindUp(nid); } });
  }

  // ───────── 側欄（選取的節點） ─────────
  // 完整文字、講義備註、動作、選項（→ 類型・名稱 編號）、節點 ID；SOP 全圖的起點另外列出從 SOP1 走過來的條件
  // 點選項：圖裡有的節點就選取並捲過去；不在圖裡的別支 SOP 就換到 SOP 全圖的那支
  // 講師：SOP 全圖可以「從這裡建立教學場景」；編輯時可以設停止點；三種畫面都能寫講義備註
  function showDetail(editNote) {
    const box = $('#smDet'), nid = PG.sel, n = nodeOf(nid), tr = CUR && CUR.tr;
    if (!box || !tr) return;
    if (!n) { box.hidden = true; return; }
    box.hidden = false;
    const full = n.type === 'manual' ? (n.question || '') : (n.text || '');
    // 選項做成按鈕（2026-11-30 Chris：跟卡片的列一樣，點了跳到下一個節點）；下一個節點的名稱、ID 放在滑鼠停留的提示
    const sel = n.type === 'manual' || n.type === 'system';
    const opts = nexts(n).map((x, i) => {
      const to = x.to ? nodeOf(x.to) : null, otb = tbOf(x.to), inTree = !!(x.to && tr.first[x.to]);
      const rules = n.type === 'system' ? ((n.branches || [])[i] || {}).rules || [] : [];
      const text = sel ? tx(x.label) : to ? optName(to) : '';
      if (!x.to) return `<div class="sm-ob none"><span>${esc(text || U('（沒有下一步）', '(none)'))}</span></div>`;
      const out = !inTree && otb !== tbOf(nid), back = out && otb === 'SOP1';
      const tag = out ? `<span class="sm-tag ${back ? 'back' : isLive(otb) ? '' : 'off'}">${esc(back ? U('回場景判斷', 'BACK TO SCENE') : 'JUMP FLOW')}</span>` : '';
      const tip = to ? `${typeName(to.type)}・${optName(to)}　${pointId(x.to)}` : `${U('跳到 ', 'Go to ')}${otb}・${sopTitle(otb)}`;
      const hl = PG.hl && PG.hl.n === nid && PG.hl.to === x.to;
      return `<button type="button" class="sm-ob ${hl ? 'hl' : ''}" data-nx="${esc(x.to)}" title="${esc(tip)}"><span>${esc(text || U('下一步', 'Next'))}${rules.length ? `<small>${rules.map((r) => esc(`${r.varName || r.var} ${r.op} ${(r.value || []).join(', ')}`)).join('<br>')}</small>` : ''}</span>${tag}</button>`;
    }).join('');
    const acts = [].concat(n.pending || [], n.note || [], n.buttons || []).map((b) => `<div class="sm-act">${esc(b.button_text || '')}${b.remark ? `<div class="small soft">Remark：${esc(b.remark)}</div>` : ''}${b.real_return_reason ? `<div class="small soft">${esc(U('真實退貨原因：', 'Real return reason: ') + b.real_return_reason)}</div>` : ''}</div>`).join('');
    const ent = PG.mode === 'full' ? tr.roots.find((r) => r.nid === nid && (r.entry.path || []).length) : null;
    const path = ent ? ent.entry.path.filter((p) => p.label).map((p) => esc(tx(p.label))).join('<i>›</i>') : '';
    const nt = noteOf(nid), isStart = PG.mode === 'edit' && ED && nid === ED.start, isStop = PG.mode === 'edit' && ED && ED.stops.includes(nid);
    const noteHtml = editNote ? `<div class="sm-ne"><div class="seg" role="group"><button type="button" data-k="diff" class="${!nt || nt.kind === 'diff' ? 'on' : ''}">${esc(U('講義與 SOP 不同', 'Differs from handout'))}</button><button type="button" data-k="info" class="${nt && nt.kind === 'info' ? 'on' : ''}">${esc(U('一般說明', 'General'))}</button></div>
        <textarea id="ntZh" rows="3" placeholder="${esc(U('備註（中文）', 'Note (Chinese)'))}">${esc(nt ? nt.zh : '')}</textarea>
        <textarea id="ntEn" rows="3" placeholder="${esc(U('英文（選填，給 BPO；沒填會顯示中文）', 'English (optional)'))}">${esc(nt ? nt.en || '' : '')}</textarea>
        <div class="row" style="gap:6px"><button class="btn sm brand" type="button" id="ntSave">${esc(U('儲存備註', 'Save note'))}</button><button class="btn sm" type="button" id="ntCancel">${esc(U('取消', 'Cancel'))}</button><span class="spacer"></span>${nt ? `<button class="btn sm ghost" type="button" id="ntDel">${esc(U('刪除', 'Delete'))}</button>` : ''}</div></div>`
      : nt ? `<div class="sm-note k-${nt.kind}"><b>${esc(nt.kind === 'diff' ? U('講義與 SOP 不同', 'Differs from handout') : U('講義備註', 'Note'))}</b><div>${esc(noteText(nt))}</div>${isT() ? `<a class="sm-go" id="ntEdit">${esc(U('編輯備註', 'Edit note'))}</a>` : ''}</div>`
        : isT() ? `<a class="sm-go" id="ntEdit">${esc(U('＋ 講義備註', '+ Note'))}</a>` : '';
    box.innerHTML = `<div class="row" style="gap:6px"><span class="chip">${esc(typeName(n.type))}</span><span class="spacer"></span><button class="btn sm ghost" type="button" id="smDetX">${esc(U('關閉', 'Close'))}</button></div>
      <div class="sm-dt">${esc(optName(n))}</div>
      ${full && full !== n.name ? `<div class="sm-full">${esc(tx(full))}</div>` : ''}
      <div class="small soft">ID: ${esc(pointId(nid))} <a class="sm-go" id="smCopyId">${esc(U('複製', 'Copy'))}</a></div>
      <div class="sm-dact"><button class="btn sm" type="button" id="smFocus">${esc(U('只展開這條路線', 'Show only this path'))}</button>
        ${PG.mode === 'edit' && !isStart ? `<button class="btn sm ${isStop ? 'brand' : ''}" type="button" id="edStop">${esc(isStop ? U('取消停止點', 'Remove stop point') : U('設為停止點', 'Set as stop point'))}</button>` : ''}
        ${PG.mode === 'full' && isT() && !isFinal(n) ? `<a class="btn sm" href="#/sop/new?start=${esc(nid)}">${esc(U('從這裡建立教學場景', 'Start a lesson here'))}</a>` : ''}</div>
      ${noteHtml}
      ${path ? `<div class="sm-dh">${esc(U('從場景判斷走到這裡', 'From scene recognition'))}</div><div class="sm-path">${path}</div>` : ''}
      ${acts ? `<div class="sm-acts">${acts}</div>` : ''}
      ${opts ? `<div class="sm-dh">${esc(n.type === 'system' ? U('系統分支', 'Branches') : n.type === 'manual' ? U('選項', 'Options') : U('下一步', 'Next'))}</div><div class="sm-obs">${opts}</div>` : ''}
      ${n.codes && n.codes.length ? `<div class="small soft">${esc(U('代碼：', 'Codes: ') + n.codes.join('、'))}</div>` : ''}
      ${PG.mode === 'full' && tbOf(nid) !== 'SOP1' ? `<div id="smUpBox">${upHtml(tbOf(nid))}</div>` : ''}`;
    $('#smCopyId').onclick = () => { try { navigator.clipboard.writeText(pointId(nid)); X.toast(U('已複製 ', 'Copied ') + pointId(nid)); } catch (_) { /* 複製失敗不影響 */ } };
    $('#smFocus').onclick = () => focusPath(nid);
    $('#smDetX').onclick = () => { PG.sel = ''; box.hidden = true; $$('#smCv .sm-c.sel').forEach((x) => x.classList.remove('sel')); };
    $$('[data-nx]', box).forEach((b) => { b.onclick = () => {
      const to = b.dataset.nx;
      if (CUR.tr.first[to]) { selectNode(to); return; }
      if (PG.mode !== 'edit' && isLive(tbOf(to))) { PG.tab = 'full'; location.hash = '#/sop/' + tbOf(to) + '?n=' + to; }
    }; });
    bindUp(nid);
    if ($('#edStop')) $('#edStop').onclick = () => {
      ED.stops = isStop ? ED.stops.filter((x) => x !== nid) : ED.stops.concat([nid]);
      drawEditor(ED.id, '', '');
    };
    if ($('#ntEdit')) $('#ntEdit').onclick = () => showDetail(true);
    if (editNote) {
      let kind = !nt || nt.kind === 'diff' ? 'diff' : 'info';
      $$('.sm-ne [data-k]', box).forEach((b) => { b.onclick = () => { kind = b.dataset.k; $$('.sm-ne [data-k]', box).forEach((x) => x.classList.toggle('on', x === b)); }; });
      const save = async (zh) => {
        try { await X.api('n_noteSave', { node: nid, kind, zh, en: zh ? $('#ntEn').value : '' }); await loadLes(); X.toast(U('已儲存', 'Saved')); drawCanvas(CUR.tr, CUR.closed); showDetail(); }
        catch (e) { X.toast(e.message, 6000); }
      };
      $('#ntSave').onclick = () => save($('#ntZh').value.trim());
      $('#ntCancel').onclick = () => showDetail();
      if ($('#ntDel')) $('#ntDel').onclick = () => save('');
      $('#ntZh').focus();
    }
  }

  // ───────── 搜尋 ─────────
  // 教學場景：場景名稱、講義名稱、頁碼；SOP 全圖：SOP 名稱、節點文字、節點編號（215、Node215、SOP1_Node215、SOP1_F140_Node215），結果依 SOP 分組
  async function search() {
    const res = $('#smRes'), cat = $('#smCat');
    if (!res) return;
    const k = PG.q.toLowerCase();
    if (!k) { res.innerHTML = ''; cat.hidden = false; return; }
    cat.hidden = true;
    if (PG.tab === 'teach') {
      const ls = Object.entries(LES.lessons).map(([id, l]) => Object.assign({ id }, l)).filter((l) => [l.name.zh, l.name.en, (LES.handouts[l.handout] || {}).name, pageTxt(l.page)].join(' ').toLowerCase().includes(k));
      res.innerHTML = ls.length ? ls.map((l) => `<a class="sm-row" href="#/sop/${esc(l.id)}">${esc(lName(l))}<span class="sm-sub">${esc(((LES.handouts[l.handout] || {}).name || '') + ' ' + pageTxt(l.page))}</span></a>`).join('')
        : `<div class="small muted pad">${esc(U('找不到符合的教學場景', 'No matching lessons'))}</div>`;
      return;
    }
    if (LIST.some((x) => !SOPS[x.taskbot])) {
      const prog = () => { const r = $('#smRes'); if (r && PG.q) r.innerHTML = `<div class="small muted pad"><span class="spin"></span> ${esc(U('載入 SOP 中…', 'Loading SOPs…'))} ${LIST.filter((x) => SOPS[x.taskbot]).length} / ${LIST.length}</div>`; };
      prog();
      await loadAll(prog);
      if (PG.q.toLowerCase() !== k) return;
    }
    const hits = findNodes(k), by = {};
    hits.forEach((nid) => { (by[tbOf(nid)] = by[tbOf(nid)] || []).push(nid); });
    const out = [];
    LIST.forEach((x) => {
      const nm = sopTitle(x.taskbot), byName = (nm + ' ' + x.taskbot).toLowerCase().includes(k), nodes = by[x.taskbot] || [];
      if (byName || nodes.length) out.push({ tb: x.taskbot, nm, nodes, byName });
    });
    out.sort((a, b) => (b.byName - a.byName) || (b.nodes.length - a.nodes.length));
    res.innerHTML = out.length ? `<div class="small muted pad">${esc(U(`${out.length} 支 SOP 符合`, `${out.length} SOPs match`))}</div>` + out.slice(0, 40).map((o) => `<div class="sm-hit">
        <a class="sm-row ${o.tb === PG.sop ? 'on' : ''}" href="#/sop/${esc(o.tb)}">${esc(o.nm)}<span class="sm-sub">${esc(o.tb)}${o.nodes.length ? `<b class="sm-cnt"> ${o.nodes.length}</b>` : ''}</span></a>
        ${o.nodes.slice(0, 4).map((nid) => `<a class="sm-hn" href="#/sop/${esc(o.tb)}?n=${esc(nid)}"><b>${esc(nodeTitle(nodeOf(nid)))}</b><span>${esc(nid.replace(/^SOP\d+_/, ''))}</span></a>`).join('')}
        ${o.nodes.length > 4 ? `<div class="small soft" style="padding:0 10px 4px">${esc(U(`還有 ${o.nodes.length - 4} 個`, `${o.nodes.length - 4} more`))}</div>` : ''}</div>`).join('')
      : `<div class="small muted pad">${esc(U('找不到符合的 SOP 或節點', 'No matching SOPs or nodes'))}</div>`;
  }

  window.RRQP_SOPMAP = { route };
})();
