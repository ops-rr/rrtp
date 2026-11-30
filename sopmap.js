/* RR AI Training Platform — SOP 路徑圖（2026-11-30）
 * 講師、TL、專員都看得到；資料是排程 rrqp_sop.py 每天同步的上線版 SOP（db.js m_sopIndex／m_sopGet）。
 * 定位（11-30 Chris）：講義和 SOP Tool 的實際路線有落差 → 給學員一個對照環境。兩個分頁：
 *   教學場景：講師依講義切的小段（名稱、起點、停止點、講義頁碼、備註）——第 2 步做，現在先放說明
 *   SOP 全圖：一支 SOP 一張圖（同一支 SOP 裡不切斷，跳到別支 SOP 才畫成連結方塊），用來查完整路線
 * 網址：#/sop（預設分頁）、#/sop/SOP55（SOP 全圖的那支 SOP）、後面加 ?n=SOP55_Node91 → 選取並捲到那個節點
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
  const BOX_W = 220, BOX_H = 78, GAP_X = 56, GAP_Y = 14;

  let LIST = null;              // 上線中的 SOP（不含測試）：[{ taskbot, name, flowId, version, fetchedAt }]
  const SOPS = {};              // taskbot → SOP（m_sopGet）
  const LOADING = {};           // taskbot → Promise
  let CAT = null;               // 目錄（SOP1 載入後算一次）
  const PG = { tab: '', q: '', zoom: 1, sel: '', closed: {}, sop: '' };   // tab：teach／full；closed：SOP → { 節點路徑: true }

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
  let ALL = null;
  function loadAll(onStep) {
    if (ALL) return ALL;
    const todo = LIST.map((x) => x.taskbot).filter((tb) => !SOPS[tb]);
    let k = 0;
    const next = () => (k >= todo.length ? Promise.resolve() : loadSop(todo[k++]).catch(() => null).then(() => { if (onStep) onStep(); return next(); }));
    ALL = Promise.all([next(), next(), next(), next()]);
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
    return { start, groups, others, entries };
  }
  // 起點的名稱：DMS 節點名稱（括號裡寫「…起點」的用括號裡的字）；同一支 SOP 名稱重複時前面加上走到這裡的最後一個條件（愛買、神腦）
  function entryName(tb, e) {
    const n = nodeOf(e.id), nm = (x) => { const m = nodeOf(x.id); return m ? shortName(m) : x.id; };
    if (!n) return e.id;
    const dup = (CAT.entries[tb] || []).filter((x) => nm(x) === nm(e)).length > 1, last = e.path[e.path.length - 1];
    return (dup && last ? tx(last.label) + '：' : '') + tx(shortName(n));
  }
  const sopTitle = (tb) => (tb === 'SOP1' ? U('場景判斷', 'Scene recognition') : listItem(tb).name || tb);

  // ───────── 路徑樹 ─────────
  /** 一支 SOP 的路徑：每個起點一棵樹（SOP1 跳進來的起點，加上 SOP 自己的開頭如果還沒畫到）。
   *  kind：node（正常節點）、ref（同上）、sop（跳到別支 SOP，連結方塊）、jump（跳到沒上線的 SOP）、dead（沒有下一步）
   *  key＝從根到這個節點的路徑（收合狀態用） */
  function buildTree(tb) {
    const sop = SOPS[tb], first = {}, roots = [];
    let count = 0;
    const mk = (nid, label, key, depth) => {
      const t = { nid, label, key, depth, kids: [], kind: 'node' };
      if (!nid) { t.kind = 'dead'; return t; }
      if (tbOf(nid) !== tb) { t.kind = isLive(tbOf(nid)) ? 'sop' : 'jump'; return t; }
      const n = nodeOf(nid);
      if (!n) { t.kind = 'dead'; return t; }
      if (first[nid]) { t.kind = 'ref'; return t; }
      first[nid] = key; count++;
      if (count > 3000 || isFinal(n)) return t;
      nexts(n).forEach((x, i) => { t.kids.push(mk(x.to, x.label, key + '.' + i, depth + 1)); });
      return t;
    };
    const starts = tb === 'SOP1' ? [{ id: CAT ? CAT.start : skipTest(sop.root), path: [] }] : ((CAT && CAT.entries[tb]) || []).slice();
    starts.forEach((e, i) => { const t = mk(e.id, '', String(i), 0); t.entry = e; roots.push(t); });
    if (sop.root && !first[sop.root] && tb !== 'SOP1') { const t = mk(sop.root, '', String(roots.length), 0); t.entry = { id: sop.root, path: [], head: true }; roots.push(t); }
    return { roots, first, count, total: Object.keys(sop.nodes).length };
  }
  // 一開始的收合：節點多的 SOP 只展開前幾層（不超過 AUTO_OPEN 個）
  function autoClose(tr) {
    const closed = {}, levels = [];
    const scan = (t) => { if (t.kind !== 'node') return; (levels[t.depth] = levels[t.depth] || []).push(t); t.kids.forEach(scan); };
    tr.roots.forEach(scan);
    let sum = 0, d = 0;
    for (; d < levels.length; d++) { if (sum + levels[d].length > AUTO_OPEN && d > 1) break; sum += levels[d].length; }
    if (d < levels.length) (levels[d - 1] || []).forEach((t) => { if (t.kids.length) closed[t.key] = true; });
    return closed;
  }
  const hidden = (t, closed) => (closed[t.key] ? t.kids.length : 0);
  // 位置：x 照深度、y 照葉子順序；父節點和第一個子節點對齊。好幾個起點時由上往下排，每段上面留一列放起點名稱
  const HEAD_H = 26;
  function layout(tr, closed) {
    const boxes = [], edges = [], heads = [];
    let y = 0;
    const place = (t) => {
      const kids = closed[t.key] ? [] : t.kids;
      if (!kids.length) { t.y = y; y += BOX_H + GAP_Y; }
      else { kids.forEach(place); t.y = kids[0].y; }
      t.x = t.depth * (BOX_W + GAP_X);
      boxes.push(t);
      kids.forEach((k) => edges.push([t, k]));
    };
    tr.roots.forEach((r, i) => {
      if (tr.roots.length > 1 || r.entry.path.length) { heads.push({ y, r }); y += HEAD_H; }
      const y0 = y;
      place(r);
      if (i < tr.roots.length - 1) y += 22;
      r.y0 = y0;
    });
    const w = Math.max(...boxes.map((b) => b.x)) + BOX_W + 8;
    return { boxes, edges, heads, w, h: y };
  }

  // ───────── 畫面 ─────────
  async function route(arg, ctx) {
    X = ctx;
    let [id, qs] = String(arg || '').split('?');
    let pick = decodeURIComponent(((qs || '').match(/(?:^|&)n=([^&]+)/) || [])[1] || '');
    // 第 1 版的場景網址（#/sop/SOP55_Node80）→ 那支 SOP，選取那個節點
    if (/^SOP\d+_Node\d+$/.test(id)) { pick = pick || id; id = tbOf(id); }
    const main = X.shell('sop', `<div class="sm-page"><aside class="sm-side card" id="smSide"><div class="empty-state"><span class="spin"></span></div></aside>
      <section class="sm-main" id="smMain"><div class="card empty-state"><span class="spin"></span></div></section></div>`);
    try {
      await loadList();
      if (isLive('SOP1')) await loadSop('SOP1');
      if (!CAT) CAT = buildCatalog();
      // 有好幾個起點的 SOP，目錄要用節點名稱 → 先載入那幾支（SOP60、SOP79…）
      const multi = CAT ? Object.keys(CAT.entries).filter((tb) => CAT.entries[tb].length > 1) : [];
      await Promise.all(multi.map((tb) => loadSop(tb).catch(() => null)));
    } catch (e) { X.showError(e, main); return; }
    // 教學場景（第 2 步）還沒有 → 預設 SOP 全圖
    if (id) PG.tab = 'full';
    if (!PG.tab) PG.tab = 'full';
    const tb = id || (PG.tab === 'full' ? PG.sop || 'SOP1' : '');
    if (PG.sop !== tb) { PG.sel = ''; PG.zoom = 1; }
    PG.sop = tb;
    if (pick) PG.sel = pick;
    drawSide();
    if (PG.tab === 'teach') drawTeach(); else drawSop(pick);
  }

  function drawSide() {
    const box = $('#smSide');
    if (!box) return;
    const tab = (k, zh, en) => `<button type="button" class="sm-tab ${PG.tab === k ? 'on' : ''}" data-tab="${k}">${esc(U(zh, en))}</button>`;
    let h = `<div class="sm-tabs">${tab('teach', '教學場景', 'Lessons')}${tab('full', 'SOP 全圖', 'All SOPs')}</div>
      <div class="sm-search"><input id="smQ" type="search" placeholder="${esc(U('搜尋 SOP、文字、節點編號', 'Search SOPs, text or node ID'))}" value="${esc(PG.q)}" autocomplete="off"></div><div id="smRes"></div><div id="smCat">`;
    if (PG.tab === 'teach') h += `<div class="small muted pad">${esc(U('講師還沒有建立教學場景。', 'No lessons yet.'))}</div>`;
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
    $$('[data-tab]', box).forEach((b) => { b.onclick = () => { PG.tab = b.dataset.tab; if (PG.tab === 'teach') { history.replaceState(null, '', '#/sop'); drawSide(); drawTeach(); } else location.hash = '#/sop/' + (PG.sop || 'SOP1'); }; });
    const q = $('#smQ');
    let tm = null;
    q.addEventListener('input', () => { clearTimeout(tm); tm = setTimeout(() => { PG.q = q.value.trim(); search(); }, 250); });
    if (PG.q) search();
    // 目前的 SOP 捲到目錄中間（不用 scrollIntoView：會連整頁一起捲）
    const on = $('.sm-row.on', box);
    if (on && (on.offsetTop < box.scrollTop || on.offsetTop > box.scrollTop + box.clientHeight - 40)) box.scrollTop = on.offsetTop - box.clientHeight / 2;
  }

  // 教學場景（第 2 步）：先放說明
  function drawTeach() {
    const box = $('#smMain');
    if (!box) return;
    box.innerHTML = `<div class="card empty-state"><h2>${esc(U('還沒有教學場景', 'No lessons yet'))}</h2>
      <p>${esc(U('講師會依講義建立教學場景，對照講義每一段在 SOP Tool 實際會走的路線。在那之前，可以先到「SOP 全圖」查看完整路徑。', 'Trainers will add lessons that match each part of the handouts to the actual SOP Tool route. Meanwhile, see All SOPs for the full routes.'))}</p>
      <button class="btn" type="button" id="smToFull">${esc(U('查看 SOP 全圖', 'See all SOPs'))}</button></div>`;
    $('#smToFull').onclick = () => { PG.tab = 'full'; location.hash = '#/sop/' + (PG.sop || 'SOP1'); };
  }

  async function drawSop(focus) {
    const box = $('#smMain'), tb = PG.sop;
    if (!box) return;
    if (!isLive(tb)) { box.innerHTML = `<div class="card empty-state">${esc(U('找不到這支 SOP（可能已下線）', 'SOP not found (it may be offline)'))}</div>`; return; }
    try { await loadSop(tb); } catch (e) { X.showError(e, box); return; }
    const tr = buildTree(tb);
    if (!PG.closed[tb]) PG.closed[tb] = autoClose(tr);
    const closed = PG.closed[tb];
    if (focus && tr.first[focus]) openTo(tr, closed, tr.first[focus]);
    const it = listItem(tb), ne = tr.roots.filter((r) => !r.entry.head && r.entry.path.length).length;
    box.innerHTML = `<div class="card sm-head">
        <div class="row" style="gap:8px;align-items:baseline;flex-wrap:wrap"><h1 style="margin:0">${esc(sopTitle(tb))}</h1><span class="small muted">${esc(tb === 'SOP1' ? 'SOP1' : tb)}</span>
          <span class="spacer"></span><button class="btn sm" type="button" id="smLink">${esc(U('複製連結', 'Copy link'))}</button></div>
        <div class="small soft">${esc(it.flowId || '')}${it.fetchedAt ? '・' + esc(U('更新 ', 'Updated ') + it.fetchedAt) : ''}・${esc(U(`${tr.total} 個節點`, `${tr.total} nodes`))}${ne > 1 ? '・' + esc(U(`從場景判斷進來的起點 ${ne} 個`, `${ne} entry points from scene recognition`)) : ''}</div>
      </div>
      <div class="card sm-canvas-card">
        <div class="sm-tools"><button class="btn sm" type="button" data-z="-1">−</button><span class="small" id="smZ">${Math.round(PG.zoom * 100)}%</span><button class="btn sm" type="button" data-z="1">＋</button>
          <button class="btn sm" type="button" id="smOpen">${esc(U('全部展開', 'Expand all'))}</button><button class="btn sm" type="button" id="smClose">${esc(U('收合', 'Collapse'))}</button>
          <span class="spacer"></span><span class="sm-legend"><i class="manual"></i>${esc(typeName('manual'))}<i class="system"></i>${esc(typeName('system'))}<i class="act"></i>${esc(U('專員動作', 'Agent action'))}<i class="scene"></i>${esc(U('跳到其他 SOP', 'Other SOP'))}<i class="judge"></i>${esc(typeName('judge'))}</span></div>
        <div class="sm-body"><div class="sm-canvas" id="smCv"></div><aside class="sm-detail" id="smDet" hidden></aside></div>
      </div>`;
    const draw = () => { drawCanvas(tr, closed); };
    draw();
    $('#smLink').onclick = () => { const u = location.origin + location.pathname + '#/sop/' + tb + (PG.sel ? '?n=' + PG.sel : ''); try { navigator.clipboard.writeText(u); X.toast(U('已複製連結', 'Link copied')); } catch (_) { X.toast(u, 6000); } };
    $$('[data-z]', box).forEach((b) => { b.onclick = () => { PG.zoom = Math.min(1.5, Math.max(0.4, Math.round((PG.zoom + Number(b.dataset.z) * 0.1) * 10) / 10)); $('#smZ').textContent = Math.round(PG.zoom * 100) + '%'; draw(); }; });
    $('#smOpen').onclick = () => { Object.keys(closed).forEach((k) => delete closed[k]); draw(); };
    $('#smClose').onclick = () => { Object.assign(closed, autoClose(tr)); draw(); };
    if (PG.sel && tr.first[PG.sel]) showDetail(tr);
    if (focus) setTimeout(() => scrollToKey(tr.first[focus]), 30);
  }
  // 展開到某個節點：把它所有祖先的收合拿掉
  function openTo(tr, closed, key) {
    const parts = String(key).split('.');
    for (let i = 1; i < parts.length; i++) delete closed[parts.slice(0, i).join('.')];
  }
  // 只捲路徑圖的框，不捲整頁
  function scrollToKey(key) {
    const el = key && $(`#smCv [data-k="${key}"]`), cv = $('#smCv');
    if (!el || !cv) return;
    const z = PG.zoom;
    cv.scrollTo({ left: Math.max(0, parseFloat(el.style.left) * z - cv.clientWidth / 2 + 110 * z), top: Math.max(0, parseFloat(el.style.top) * z - 60), behavior: 'smooth' });
  }

  function drawCanvas(tr, closed) {
    const cv = $('#smCv');
    if (!cv) return;
    const L = layout(tr, closed), z = PG.zoom;
    const ln = L.edges.map(([a, b]) => { const x1 = a.x + BOX_W, y1 = a.y + BOX_H / 2, x2 = b.x, y2 = b.y + BOX_H / 2, mx = (x1 + x2) / 2;
      return `<path d="M${x1} ${y1} C${mx} ${y1} ${mx} ${y2} ${x2} ${y2}"/>`; }).join('');
    const hd = L.heads.map((h) => `<div class="sm-entry" style="top:${h.y}px">${esc(h.r.entry.head ? U('SOP 開頭', 'Start of SOP') : U('起點：', 'Entry: ') + entryName(PG.sop, h.r.entry))}</div>`).join('');
    const bx = L.boxes.map((t) => boxHtml(t, closed)).join('');
    cv.innerHTML = `<div class="sm-zoom" style="width:${L.w * z}px;height:${L.h * z}px"><div class="sm-inner" style="width:${L.w}px;height:${L.h}px;transform:scale(${z})">
      <svg class="sm-lines" width="${L.w}" height="${L.h}" aria-hidden="true">${ln}</svg>${hd}${bx}</div></div>`;
    $$('.sm-n', cv).forEach((el) => el.addEventListener('click', (ev) => {
      const tg = ev.target.closest('[data-tg]');
      if (tg) { ev.stopPropagation(); if (closed[tg.dataset.tg]) delete closed[tg.dataset.tg]; else closed[tg.dataset.tg] = true; drawCanvas(tr, closed); return; }
      const k = el.dataset.kind, nid = el.dataset.n;
      if (k === 'sop') { location.hash = '#/sop/' + tbOf(nid) + '?n=' + nid; return; }
      if (k === 'ref') { selectNode(tr, closed, nid); return; }
      if (k !== 'node') return;
      PG.sel = nid; $$('.sm-n.sel', cv).forEach((x) => x.classList.remove('sel')); el.classList.add('sel'); showDetail(tr);
    }));
  }
  function selectNode(tr, closed, nid) {
    openTo(tr, closed, tr.first[nid]); PG.sel = nid; drawCanvas(tr, closed); showDetail(tr); scrollToKey(tr.first[nid]);
  }
  // 節點編號：同一支 SOP 只寫 Node 幾號，跨 SOP 寫完整（SOP51_Node1）
  const shortId = (nid) => (tbOf(nid) === PG.sop ? String(nid).replace(/^SOP\d+_/, '') : nid);

  function boxHtml(t, closed) {
    const pos = `style="left:${t.x}px;top:${t.y}px;width:${BOX_W}px;height:${BOX_H}px"`;
    const lab = t.label ? `<div class="sm-lab" title="${esc(tx(t.label))}">${esc(tx(t.label))}</div>` : '';
    if (t.kind !== 'node') {
      const n = t.nid ? nodeOf(t.nid) : null;
      const txt = t.kind === 'sop' ? U(`跳到 ${tbOf(t.nid)}・`, `Go to ${tbOf(t.nid)} · `) + sopTitle(tbOf(t.nid))
        : t.kind === 'ref' ? U('同上：', 'Same as above: ') + (n ? optName(n) : t.nid)
        : t.kind === 'jump' ? U(`跳到 ${tbOf(t.nid)}（沒有上線）`, `Goes to ${tbOf(t.nid)} (not live)`) : U('沒有下一步', 'No next step');
      return `<div class="sm-n k-${t.kind}" data-kind="${t.kind}" data-n="${esc(t.nid || '')}" data-k="${esc(t.key)}" ${pos}>${lab}<div class="sm-tt">${esc(txt)}</div>
        ${t.nid ? `<div class="sm-id">${esc(shortId(t.nid))}</div>` : ''}</div>`;
    }
    const n = nodeOf(t.nid), hid = hidden(t, closed);
    const tg = t.kids.length ? `<button type="button" class="sm-tg" data-tg="${esc(t.key)}" title="${esc(hid ? U('展開', 'Expand') : U('收合', 'Collapse'))}">${hid ? '+' + countUnder(t) : '−'}</button>` : '';
    return `<div class="sm-n t-${typeCls(n.type)} ${t.nid === PG.sel ? 'sel' : ''}" data-kind="node" data-n="${esc(t.nid)}" data-k="${esc(t.key)}" ${pos} title="${esc(nodeTitle(n))}">
      ${lab}<div class="sm-ty">${esc(typeName(n.type))}<span>${esc(shortId(t.nid))}</span></div><div class="sm-tt">${esc(nodeTitle(n))}</div>${tg}</div>`;
  }
  const countUnder = (t) => t.kids.reduce((s, k) => s + 1 + (k.kind === 'node' ? countUnder(k) : 0), 0);

  // 選取的節點（右邊側欄）：完整文字、動作、選項（→ 類型・名稱 編號，2026-11-30 Chris 統一格式）、節點 ID；起點另外列出從 SOP1 走過來的條件
  // 點選項：同一支 SOP 的節點就選取並捲過去；別支 SOP 就換到那支
  function showDetail(tr) {
    const box = $('#smDet'), n = nodeOf(PG.sel), closed = PG.closed[PG.sop] || {};
    if (!box) return;
    if (!n) { box.hidden = true; return; }
    box.hidden = false;
    const full = n.type === 'manual' ? (n.question || '') : (n.text || '');
    const opts = nexts(n).map((x, i) => {
      const to = x.to ? nodeOf(x.to) : null, other = x.to && tbOf(x.to) !== PG.sop;
      const rules = n.type === 'system' ? ((n.branches || [])[i] || {}).rules || [] : [];
      const what = !x.to ? esc(U('（沒有下一步）', '(none)'))
        : other ? `${esc(U(`跳到 ${tbOf(x.to)}・`, `Go to ${tbOf(x.to)} · `))}<a href="#/sop/${esc(tbOf(x.to))}?n=${esc(x.to)}">${esc(sopTitle(tbOf(x.to)))}</a>`
        : to ? `${esc(typeName(to.type))}・<a class="sm-go" data-go="${esc(x.to)}">${esc(optName(to))}</a>` : esc(x.to);
      return `<li><div>${esc(tx(x.label) || U('下一步', 'Next'))}</div>${rules.length ? `<div class="small soft">${rules.map((r) => esc(`${r.varName || r.var} ${r.op} ${(r.value || []).join(', ')}`)).join('<br>')}</div>` : ''}
        <div class="small sm-to">→ ${what}${x.to ? ` <span class="soft">${esc(shortId(x.to))}</span>` : ''}</div></li>`;
    }).join('');
    const acts = [].concat(n.pending || [], n.note || [], n.buttons || []).map((b) => `<div class="sm-act">${esc(b.button_text || '')}${b.remark ? `<div class="small soft">Remark：${esc(b.remark)}</div>` : ''}${b.real_return_reason ? `<div class="small soft">${esc(U('真實退貨原因：', 'Real return reason: ') + b.real_return_reason)}</div>` : ''}</div>`).join('');
    const ent = tr.roots.find((r) => r.nid === PG.sel && r.entry.path.length);
    const path = ent ? ent.entry.path.filter((p) => p.label).map((p) => esc(tx(p.label))).join('<i>›</i>') : '';
    box.innerHTML = `<div class="row" style="gap:6px"><span class="chip">${esc(typeName(n.type))}</span><span class="spacer"></span><button class="btn sm ghost" type="button" id="smDetX">${esc(U('關閉', 'Close'))}</button></div>
      <div class="sm-dt">${esc(nodeTitle(n))}</div>
      <div class="small soft">ID: ${esc(pointId(PG.sel))} <a class="sm-go" id="smCopyId">${esc(U('複製', 'Copy'))}</a></div>
      ${full && full !== n.name && full !== n.question ? `<div class="sm-full">${esc(tx(full))}</div>` : full && n.type === 'manual' && n.name && n.name !== n.question ? `<div class="small soft">${esc(tx(n.name))}</div>` : ''}
      ${path ? `<div class="sm-dh">${esc(U('從場景判斷走到這裡', 'From scene recognition'))}</div><div class="sm-path">${path}</div>` : ''}
      ${acts ? `<div class="sm-acts">${acts}</div>` : ''}
      ${opts ? `<div class="sm-dh">${esc(n.type === 'system' ? U('系統分支', 'Branches') : n.type === 'manual' ? U('選項', 'Options') : U('下一步', 'Next'))}</div><ul class="sm-opts">${opts}</ul>` : ''}
      ${n.codes && n.codes.length ? `<div class="small soft">${esc(U('代碼：', 'Codes: ') + n.codes.join('、'))}</div>` : ''}`;
    $('#smCopyId').onclick = () => { try { navigator.clipboard.writeText(pointId(PG.sel)); X.toast(U('已複製 ', 'Copied ') + pointId(PG.sel)); } catch (_) { /* 複製失敗不影響 */ } };
    $('#smDetX').onclick = () => { PG.sel = ''; box.hidden = true; $$('#smCv .sm-n.sel').forEach((x) => x.classList.remove('sel')); };
    $$('[data-go]', box).forEach((a) => { a.onclick = () => selectNode(tr, closed, a.dataset.go); });
  }

  // ───────── 搜尋：SOP 名稱、節點文字、節點編號（215、Node215、SOP1_Node215、SOP1_F140_Node215），結果依 SOP 分組 ─────────
  async function search() {
    const res = $('#smRes'), cat = $('#smCat');
    if (!res) return;
    const k = PG.q.toLowerCase();
    if (!k) { res.innerHTML = ''; cat.hidden = false; return; }
    cat.hidden = true;
    if (LIST.some((x) => !SOPS[x.taskbot])) {
      const prog = () => { const r = $('#smRes'); if (r && PG.q) r.innerHTML = `<div class="small muted pad"><span class="spin"></span> ${esc(U('載入 SOP 中…', 'Loading SOPs…'))} ${LIST.filter((x) => SOPS[x.taskbot]).length} / ${LIST.length}</div>`; };
      prog();
      await loadAll(prog);
      if (PG.q.toLowerCase() !== k) return;
    }
    const m = k.match(/^(?:(sop\d+)_(?:f\d+_)?)?(?:node)?(\d+)$/);
    const hit = (nid, n) => {
      const num = (nid.match(/_Node(\d+)$/i) || [])[1];
      if (m && num === m[2] && (!m[1] || m[1] === tbOf(nid).toLowerCase())) return true;
      return (!m || /^\d+$/.test(k)) && [n.name, n.question, tx(n.name), tx(n.question)].join(' ').toLowerCase().includes(k);
    };
    const out = [];
    LIST.forEach((x) => {
      const sp = SOPS[x.taskbot];
      if (!sp) return;
      const nm = sopTitle(x.taskbot), byName = (nm + ' ' + x.taskbot).toLowerCase().includes(k);
      const nodes = Object.keys(sp.nodes).filter((nid) => hit(nid, sp.nodes[nid]));
      if (byName || nodes.length) out.push({ tb: x.taskbot, nm, nodes, byName });
    });
    out.sort((a, b) => (b.byName - a.byName) || (b.nodes.length - a.nodes.length));
    res.innerHTML = out.length ? `<div class="small muted pad">${esc(U(`${out.length} 支 SOP 符合`, `${out.length} SOPs match`))}</div>` + out.slice(0, 40).map((o) => `<div class="sm-hit">
        <a class="sm-row ${o.tb === PG.sop && PG.tab === 'full' ? 'on' : ''}" href="#/sop/${esc(o.tb)}">${esc(o.nm)}<span class="sm-sub">${esc(o.tb)}${o.nodes.length ? `<b class="sm-cnt"> ${o.nodes.length}</b>` : ''}</span></a>
        ${o.nodes.slice(0, 4).map((nid) => `<a class="sm-hn" href="#/sop/${esc(o.tb)}?n=${esc(nid)}"><b>${esc(nodeTitle(nodeOf(nid)))}</b><span>${esc(nid.replace(/^SOP\d+_/, ''))}</span></a>`).join('')}
        ${o.nodes.length > 4 ? `<div class="small soft" style="padding:0 10px 4px">${esc(U(`還有 ${o.nodes.length - 4} 個`, `${o.nodes.length - 4} more`))}</div>` : ''}</div>`).join('')
      : `<div class="small muted pad">${esc(U('找不到符合的 SOP 或節點', 'No matching SOPs or nodes'))}</div>`;
  }

  window.RRQP_SOPMAP = { route };
})();
