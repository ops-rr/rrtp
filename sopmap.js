/* RR AI Training Platform — SOP 路徑圖（2026-11-30）
 * 講師、TL、專員都看得到；資料是排程 rrqp_sop.py 每天同步的上線版 SOP（db.js m_sopIndex／m_sopGet）。
 * 網址：#/sop（目錄）、#/sop/SOP1（場景判斷）、#/sop/SOP55_Node80（自動場景＝SOP1 跳出去的節點）、#/sop/SOP88（其他流程，從那支 SOP 的開頭）
 *       後面加 ?n=SOP55_Node91 → 打開時選取並捲到那個節點（搜尋結果、講義連結用）
 * 場景怎麼分：SOP1（Scene Recognition Flow）第一個系統節點的分支（Review／Dispute）當分組；SOP1 跳到別支 SOP 的每個節點就是一個場景，
 *   照 SOP1 的順序排，同一支 SOP 有好幾個進入點時收在一起。不是從 SOP1 進去的上線 SOP 放「其他流程」。測試用的 SOP 不列。
 * 路徑圖：從場景起點往下畫成橫向的樹，走到判決／結束為止；跨到別支 SOP 繼續畫，但碰到「別的場景的起點」就畫成連結方塊、不展開。
 *   同一個節點第二次出現畫成「同上」方塊（點了跳到第一次出現的位置）。節點太多時先收合較深的層，講師／專員自己展開。
 * 第 2 步（教學場景、場景名稱、講義備註）、第 3 步（測驗中開關）另外做。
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
  let MEMBERS = null;           // 搜尋用：場景 id → 這個場景畫得到的節點（全部 SOP 載完才算）
  const PG = { q: '', zoom: 1, sel: '', closed: {}, scene: '' };   // closed：場景 id → { 節點路徑: true }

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
    if (!LOADING[tb]) LOADING[tb] = X.api('m_sopGet', { taskbot: tb }).then((r) => { SOPS[tb] = r.sop; MEMBERS = null; return r.sop; }).finally(() => { delete LOADING[tb]; });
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

  // ───────── 目錄 ─────────
  /** SOP1 → 分組（第一個系統節點的分支）→ 依 SOP 收在一起的進入點；每個進入點記住從 SOP1 走過來的條件 */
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
      const walk = (nid, path, vis) => {
        if (!nid || vis[nid]) return;
        const tb = tbOf(nid);
        if (tb !== 'SOP1') {
          if (done[nid] || !isLive(tb)) return;
          done[nid] = 1;
          if (!byTb[tb]) { byTb[tb] = { tb, name: listItem(tb).name || tb, entries: [] }; items.push(byTb[tb]); }
          byTb[tb].entries.push({ id: nid, tb, path: pathTo(nid) });
          return;
        }
        if ((own[nid] || {}).g !== gi) return;
        const n = nodeOf(nid);
        if (!n) return;
        const v = Object.assign({}, vis, { [nid]: 1 });
        nexts(n).forEach((x) => walk(x.to, null, v));
      };
      walk(h.to, null, {});
      return { label: h.label, items };
    });
    const used = { SOP1: 1 };
    groups.forEach((g) => g.items.forEach((it) => { used[it.tb] = 1; }));
    const others = LIST.filter((x) => !used[x.taskbot]).map((x) => ({ tb: x.taskbot, name: x.name || x.taskbot }));
    // 場景 id → 場景（自動場景用進入點的節點編號；其他流程、場景判斷用 SOP 代號）
    const scenes = { SOP1: { id: 'SOP1', kind: 'root', name: U('場景判斷', 'Scene recognition'), tb: 'SOP1', start: start, path: [] } };
    groups.forEach((g) => g.items.forEach((it) => it.entries.forEach((e) => {
      if (scenes[e.id]) return;
      const multi = it.entries.length > 1;
      scenes[e.id] = { id: e.id, kind: 'auto', tb: e.tb, start: e.id, path: e.path, group: g.label, sopName: it.name, multi, dupLabel: '' };
    })));
    others.forEach((o) => { scenes[o.tb] = { id: o.tb, kind: 'other', tb: o.tb, start: '', path: [], sopName: o.name }; });
    return { groups, others, scenes };
  }
  // 同一支 SOP 的進入點名稱一樣時（SOP45 的兩個「賣家爭議原因」），前面加上走到這裡的最後一個條件（愛買、神腦）；那支 SOP 載入後才算得出來
  function markDup() {
    CAT.groups.forEach((g) => g.items.forEach((it) => {
      const nm = (e) => { const n = nodeOf(e.id); return n ? shortName(n) : e.id; };
      it.entries.forEach((e) => { const last = e.path[e.path.length - 1], sc = CAT.scenes[e.id];
        if (sc && sc.tb === e.tb) sc.dupLabel = it.entries.filter((o) => nm(o) === nm(e)).length > 1 && last ? last.label : ''; });
    }));
  }
  // 場景名稱：同一支 SOP 只有一個進入點就用 SOP 名稱；好幾個時用進入點節點的名稱
  function sceneName(sc) {
    if (!sc) return '';
    if (sc.kind === 'root') return U('場景判斷', 'Scene recognition');
    if (sc.kind === 'auto' && sc.multi) { const n = nodeOf(sc.start); return n ? (sc.dupLabel ? tx(sc.dupLabel) + '：' : '') + tx(shortName(n)) : sc.start; }
    return sc.sopName || sc.tb;
  }
  function sceneOf(id) {
    if (!id) return null;
    if (CAT && CAT.scenes[id]) return CAT.scenes[id];
    if (/^SOP\d+$/.test(id)) return { id, kind: 'other', tb: id, start: '', path: [], sopName: listItem(id).name || id };
    if (/^SOP\d+_Node\d+$/.test(id)) return { id, kind: 'node', tb: tbOf(id), start: id, path: [], sopName: listItem(tbOf(id)).name || tbOf(id) };
    return null;
  }

  // ───────── 路徑樹 ─────────
  /** 從起點往下的樹。kind：node（正常節點）、ref（同上）、scene（別的場景，不展開）、jump（跳到沒上線的 SOP）、wait（SOP 還沒載入）、dead（沒有下一步）
   *  key＝從根到這個節點的路徑（收合狀態用），need＝還沒載入的 SOP */
  function buildTree(sc) {
    const first = {}, need = {};
    let count = 0;
    const mk = (nid, label, key, depth) => {
      const t = { nid, label, key, depth, kids: [], kind: 'node' };
      if (!nid) { t.kind = 'dead'; return t; }
      const tb = tbOf(nid);
      if (nid !== sc.start && CAT && CAT.scenes[nid] && CAT.scenes[nid].kind === 'auto') { t.kind = 'scene'; return t; }
      if (tb === 'SOP1' && sc.tb !== 'SOP1') { t.kind = 'back'; return t; }           // 子流程跳回場景判斷（例如「仍有其他路線未完成」）：不畫進來
      if (!SOPS[tb]) { if (isLive(tb)) { need[tb] = 1; t.kind = 'wait'; } else t.kind = 'jump'; return t; }
      const n = nodeOf(nid);
      if (!n) { t.kind = 'dead'; return t; }
      if (first[nid]) { t.kind = 'ref'; return t; }
      first[nid] = key; count++;
      if (count > 3000 || isFinal(n)) return t;
      nexts(n).forEach((x, i) => { t.kids.push(mk(x.to, x.label, key + '.' + i, depth + 1)); });
      return t;
    };
    const root = mk(sc.start, '', '0', 0);
    return { root, first, need: Object.keys(need), count };
  }
  // 一開始的收合：節點多的場景只展開前幾層（不超過 AUTO_OPEN 個）
  function autoClose(tr) {
    const closed = {}, levels = [];
    const scan = (t) => { if (t.kind !== 'node') return; (levels[t.depth] = levels[t.depth] || []).push(t); t.kids.forEach(scan); };
    scan(tr.root);
    let sum = 0, d = 0;
    for (; d < levels.length; d++) { if (sum + levels[d].length > AUTO_OPEN && d > 1) break; sum += levels[d].length; }
    if (d < levels.length) (levels[d - 1] || []).forEach((t) => { if (t.kids.length) closed[t.key] = true; });
    return closed;
  }
  const hidden = (t, closed) => (closed[t.key] ? t.kids.length : 0);
  // 位置：x 照深度、y 照葉子順序；父節點和第一個子節點對齊（根節點固定在左上角，大樹打開就看得到起點）
  function layout(tr, closed) {
    const boxes = [], edges = [];
    let slot = 0;
    const place = (t) => {
      const kids = closed[t.key] ? [] : t.kids;
      if (!kids.length) { t.y = slot * (BOX_H + GAP_Y); slot++; }
      else { kids.forEach(place); t.y = kids[0].y; }
      t.x = t.depth * (BOX_W + GAP_X);
      boxes.push(t);
      kids.forEach((k) => edges.push([t, k]));
    };
    place(tr.root);
    const w = Math.max(...boxes.map((b) => b.x)) + BOX_W + 8, h = slot * (BOX_H + GAP_Y);
    return { boxes, edges, w, h };
  }

  // ───────── 畫面 ─────────
  async function route(arg, ctx) {
    X = ctx;
    const [id, qs] = String(arg || '').split('?');
    const pick = ((qs || '').match(/(?:^|&)n=([^&]+)/) || [])[1];
    const main = X.shell('sop', `<div class="sm-page"><aside class="sm-side card" id="smSide"><div class="empty-state"><span class="spin"></span></div></aside>
      <section class="sm-main" id="smMain"><div class="card empty-state"><span class="spin"></span></div></section></div>`);
    try {
      await loadList();
      if (isLive('SOP1')) await loadSop('SOP1');
      if (!CAT) CAT = buildCatalog();
      // 同一支 SOP 有好幾個進入點時，目錄要用節點名稱 → 先載入那幾支（SOP60、SOP79…）
      const multi = CAT ? CAT.groups.flatMap((g) => g.items.filter((it) => it.entries.length > 1).map((it) => it.tb)) : [];
      await Promise.all(multi.map((tb) => loadSop(tb).catch(() => null)));
      if (CAT) markDup();
    } catch (e) { X.showError(e, main); return; }
    const scId = id || 'SOP1';
    if (PG.scene !== scId) { PG.sel = ''; PG.zoom = 1; }
    PG.scene = scId;
    if (pick) PG.sel = decodeURIComponent(pick);
    drawSide();
    drawScene(pick ? decodeURIComponent(pick) : '');
  }

  function drawSide() {
    const box = $('#smSide');
    if (!box) return;
    const cur = PG.scene;
    const row = (sid, label, sub, cls) => `<a class="sm-row ${cls || ''} ${sid === cur ? 'on' : ''}" href="#/sop/${esc(sid)}">${esc(label)}${sub ? `<span class="sm-sub">${esc(sub)}</span>` : ''}</a>`;
    let h = `<div class="sm-search"><input id="smQ" type="search" placeholder="${esc(U('搜尋場景、文字、節點編號', 'Search scenes, text or node ID'))}" value="${esc(PG.q)}" autocomplete="off"></div><div id="smRes"></div><div id="smCat">`;
    if (!CAT) h += `<div class="small muted pad">${esc(U('找不到場景判斷（SOP1）', 'Scene recognition (SOP1) not found'))}</div>`;
    else {
      h += row('SOP1', U('場景判斷', 'Scene recognition'), 'SOP1', 'root');
      CAT.groups.forEach((g) => {
        h += `<div class="sm-grp">${esc(tx(g.label))}</div>`;
        g.items.forEach((it) => {
          if (it.entries.length === 1) { h += row(it.entries[0].id, it.name, it.tb); return; }
          h += `<div class="sm-sop">${esc(it.name)}<span class="sm-sub">${esc(it.tb)}</span></div>`;
          it.entries.forEach((e) => { h += row(e.id, sceneName(CAT.scenes[e.id]), '', 'sub'); });
        });
      });
      if (CAT.others.length) {
        h += `<div class="sm-grp">${esc(U('其他流程', 'Other flows'))}</div>`;
        CAT.others.forEach((o) => { h += row(o.tb, o.name, o.tb); });
      }
    }
    box.innerHTML = h + '</div>';
    const q = $('#smQ');
    let tm = null;
    q.addEventListener('input', () => { clearTimeout(tm); tm = setTimeout(() => { PG.q = q.value.trim(); search(); }, 250); });
    if (PG.q) search();
    // 目前的場景捲到目錄中間（不用 scrollIntoView：會連整頁一起捲）
    const on = $('.sm-row.on', box);
    if (on && (on.offsetTop < box.scrollTop || on.offsetTop > box.scrollTop + box.clientHeight - 40)) box.scrollTop = on.offsetTop - box.clientHeight / 2;
  }

  async function drawScene(focus) {
    const box = $('#smMain');
    if (!box) return;
    const sc = sceneOf(PG.scene);
    if (!sc) { box.innerHTML = `<div class="card empty-state">${esc(U('找不到這個場景', 'Scene not found'))}</div>`; return; }
    try {
      if (!SOPS[sc.tb]) await loadSop(sc.tb);
    } catch (e) { X.showError(e, box); return; }
    if (!sc.start) sc.start = SOPS[sc.tb].root;
    let tr = buildTree(sc);
    // 跨到還沒載入的 SOP：載完再畫（最多 5 輪）
    for (let i = 0; i < 5 && tr.need.length; i++) {
      box.innerHTML = `<div class="card empty-state"><span class="spin"></span> ${esc(U('載入 SOP 中…', 'Loading SOP…'))}</div>`;
      await Promise.all(tr.need.map((tb) => loadSop(tb).catch(() => null)));
      tr = buildTree(sc);
    }
    if (!PG.closed[sc.id]) PG.closed[sc.id] = autoClose(tr);
    const closed = PG.closed[sc.id];
    if (focus && tr.first[focus]) openTo(tr, closed, tr.first[focus]);
    const tbs = Object.keys(tr.first).map(tbOf).filter((v, i, a) => a.indexOf(v) === i);
    const it = listItem(sc.tb);
    // 條件太多（Dispute 的出口常有二十幾步）先只顯示第一個和最後四個，點「…」展開
    const steps = sc.path.filter((p) => p.label).map((p) => `<span title="${esc(nodeOf(p.nid) ? nodeTitle(nodeOf(p.nid)) : p.nid)}">${esc(tx(p.label))}</span>`);
    const path = steps.length > 6 ? `<span class="sm-pshort">${steps[0]}<i>›</i><a class="sm-pmore" id="smPMore">${esc(U(`…中間 ${steps.length - 5} 步`, `…${steps.length - 5} more steps`))}</a><i>›</i>${steps.slice(-4).join('<i>›</i>')}</span><span class="sm-pfull" hidden>${steps.join('<i>›</i>')}</span>`
      : steps.join('<i>›</i>');
    box.innerHTML = `<div class="card sm-head">
        <div class="row" style="gap:8px;align-items:baseline;flex-wrap:wrap"><h1 style="margin:0">${esc(sceneName(sc))}</h1>
          <span class="small muted">${esc(sc.kind === 'auto' && sc.multi ? sc.sopName + '・' : '')}${tbs.map(esc).join(' → ')}</span>
          <span class="spacer"></span><button class="btn sm" type="button" id="smLink">${esc(U('複製連結', 'Copy link'))}</button></div>
        ${path ? `<div class="sm-path"><b>${esc(U('怎麼走到這裡', 'How you get here'))}</b>${path}</div>`
          : sc.kind === 'other' ? `<div class="sm-path">${esc(U('這支 SOP 不在場景判斷的出口上，是從其他 SOP 跳進來的。', 'This SOP is not an exit of scene recognition; other SOPs jump into it.'))}</div>` : ''}
        <div class="small soft">${esc(it.flowId || '')}${it.fetchedAt ? '・' + esc(U('更新 ', 'Updated ') + it.fetchedAt) : ''}・${esc(U(`${tr.count} 個節點`, `${tr.count} nodes`))}</div>
      </div>
      <div class="card sm-canvas-card">
        <div class="sm-tools"><button class="btn sm" type="button" data-z="-1">−</button><span class="small" id="smZ">${Math.round(PG.zoom * 100)}%</span><button class="btn sm" type="button" data-z="1">＋</button>
          <button class="btn sm" type="button" id="smOpen">${esc(U('全部展開', 'Expand all'))}</button><button class="btn sm" type="button" id="smClose">${esc(U('收合', 'Collapse'))}</button>
          <span class="spacer"></span><span class="sm-legend"><i class="manual"></i>${esc(typeName('manual'))}<i class="system"></i>${esc(typeName('system'))}<i class="act"></i>${esc(U('專員動作', 'Agent action'))}<i class="scene"></i>${esc(U('其他場景', 'Other scene'))}<i class="judge"></i>${esc(typeName('judge'))}</span></div>
        <div class="sm-body"><div class="sm-canvas" id="smCv"></div><aside class="sm-detail" id="smDet" hidden></aside></div>
      </div>`;
    const draw = () => { drawCanvas(sc, tr, closed); };
    draw();
    if ($('#smPMore')) $('#smPMore').onclick = () => { $('.sm-pshort', box).hidden = true; $('.sm-pfull', box).hidden = false; };
    $('#smLink').onclick = () => { const u = location.origin + location.pathname + '#/sop/' + sc.id; try { navigator.clipboard.writeText(u); X.toast(U('已複製連結', 'Link copied')); } catch (_) { X.toast(u, 6000); } };
    $$('[data-z]', box).forEach((b) => { b.onclick = () => { PG.zoom = Math.min(1.5, Math.max(0.4, Math.round((PG.zoom + Number(b.dataset.z) * 0.1) * 10) / 10)); $('#smZ').textContent = Math.round(PG.zoom * 100) + '%'; draw(); }; });
    $('#smOpen').onclick = () => { Object.keys(closed).forEach((k) => delete closed[k]); draw(); };
    $('#smClose').onclick = () => { Object.assign(closed, autoClose(tr)); draw(); };
    if (PG.sel) showDetail(sc, tr);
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
    cv.scrollTo({ left: Math.max(0, parseFloat(el.style.left) * z - cv.clientWidth / 2 + 110 * z), top: Math.max(0, parseFloat(el.style.top) * z - cv.clientHeight / 2 + 40 * z), behavior: 'smooth' });
  }

  function drawCanvas(sc, tr, closed) {
    const cv = $('#smCv');
    if (!cv) return;
    const L = layout(tr, closed), z = PG.zoom;
    const ln = L.edges.map(([a, b]) => { const x1 = a.x + BOX_W, y1 = a.y + BOX_H / 2, x2 = b.x, y2 = b.y + BOX_H / 2, mx = (x1 + x2) / 2;
      return `<path d="M${x1} ${y1} C${mx} ${y1} ${mx} ${y2} ${x2} ${y2}"/>`; }).join('');
    const bx = L.boxes.map((t) => boxHtml(t, tr, closed)).join('');
    cv.innerHTML = `<div class="sm-zoom" style="width:${L.w * z}px;height:${L.h * z}px"><div class="sm-inner" style="width:${L.w}px;height:${L.h}px;transform:scale(${z})">
      <svg class="sm-lines" width="${L.w}" height="${L.h}" aria-hidden="true">${ln}</svg>${bx}</div></div>`;
    $$('.sm-n', cv).forEach((el) => el.addEventListener('click', (ev) => {
      const tg = ev.target.closest('[data-tg]');
      if (tg) { ev.stopPropagation(); if (closed[tg.dataset.tg]) delete closed[tg.dataset.tg]; else closed[tg.dataset.tg] = true; drawCanvas(sc, tr, closed); return; }
      const k = el.dataset.kind, nid = el.dataset.n;
      if (k === 'scene') { location.hash = '#/sop/' + nid; return; }
      if (k === 'back') { location.hash = '#/sop/SOP1?n=' + nid; return; }
      if (k === 'ref') { openTo(tr, closed, tr.first[nid]); PG.sel = nid; drawCanvas(sc, tr, closed); showDetail(sc, tr); scrollToKey(tr.first[nid]); return; }
      if (k !== 'node') return;
      PG.sel = nid; $$('.sm-n.sel', cv).forEach((x) => x.classList.remove('sel')); el.classList.add('sel'); showDetail(sc, tr);
    }));
  }

  function boxHtml(t, tr, closed) {
    const pos = `style="left:${t.x}px;top:${t.y}px;width:${BOX_W}px;height:${BOX_H}px"`;
    const lab = t.label ? `<div class="sm-lab" title="${esc(tx(t.label))}">${esc(tx(t.label))}</div>` : '';
    if (t.kind !== 'node') {
      const n = t.nid ? nodeOf(t.nid) : null, sc = t.kind === 'scene' ? sceneOf(t.nid) : null;
      const txt = t.kind === 'scene' ? U('場景：', 'Scene: ') + sceneName(sc)
        : t.kind === 'back' ? U('回到場景判斷：', 'Back to scene recognition: ') + (n ? nodeTitle(n) : t.nid)
        : t.kind === 'ref' ? U('同上：', 'Same as above: ') + (n ? nodeTitle(n) : t.nid)
        : t.kind === 'jump' ? U(`跳到 ${tbOf(t.nid)}（沒有上線）`, `Goes to ${tbOf(t.nid)} (not live)`)
        : t.kind === 'wait' ? U('載入中…', 'Loading…') : U('沒有下一步', 'No next step');
      return `<div class="sm-n k-${t.kind}" data-kind="${t.kind}" data-n="${esc(t.nid || '')}" data-k="${esc(t.key)}" ${pos}>${lab}<div class="sm-tt">${esc(txt)}</div>
        ${t.nid ? `<div class="sm-id">${esc(t.nid)}</div>` : ''}</div>`;
    }
    const n = nodeOf(t.nid), hid = hidden(t, closed);
    const tg = t.kids.length ? `<button type="button" class="sm-tg" data-tg="${esc(t.key)}" title="${esc(hid ? U('展開', 'Expand') : U('收合', 'Collapse'))}">${hid ? '+' + countUnder(t) : '−'}</button>` : '';
    return `<div class="sm-n t-${typeCls(n.type)} ${t.nid === PG.sel ? 'sel' : ''}" data-kind="node" data-n="${esc(t.nid)}" data-k="${esc(t.key)}" ${pos} title="${esc(nodeTitle(n))}">
      ${lab}<div class="sm-ty">${esc(typeName(n.type))}<span>${esc(t.nid.replace(/^SOP\d+_/, ''))}</span></div><div class="sm-tt">${esc(nodeTitle(n))}</div>${tg}</div>`;
  }
  const countUnder = (t) => t.kids.reduce((s, k) => s + 1 + (k.kind === 'node' ? countUnder(k) : 0), 0);

  // 選取的節點（2026-11-30 Chris：原本放在路徑圖下面要一直捲 → 改成路徑圖右邊的側欄）：完整文字、動作、選項／分支（系統節點列出判斷條件）、節點 ID
  // 點選項：那個節點在這張圖裡就選取並捲過去；是別的場景就換場景
  function showDetail(sc, tr) {
    const box = $('#smDet'), n = nodeOf(PG.sel), closed = PG.closed[sc.id] || {};
    if (!box) return;
    if (!n) { box.hidden = true; return; }
    box.hidden = false;
    const full = n.type === 'manual' ? (n.question || '') : (n.text || '');
    const opts = nexts(n).map((x, i) => {
      const to = x.to ? nodeOf(x.to) : null, sc2 = x.to && CAT && CAT.scenes[x.to] && CAT.scenes[x.to].kind === 'auto' && x.to !== sc.start ? CAT.scenes[x.to] : null;
      const rules = n.type === 'system' ? ((n.branches || [])[i] || {}).rules || [] : [];
      const go = sc2 ? `<a href="#/sop/${esc(x.to)}">${esc(U('場景：', 'Scene: ') + sceneName(sc2))}</a>`
        : to && tr.first[x.to] ? `<a class="sm-go" data-go="${esc(x.to)}">${esc(nodeTitle(to))}</a>` : esc(to ? nodeTitle(to) : x.to || U('（沒有下一步）', '(none)'));
      return `<li><div>${esc(tx(x.label) || U('下一步', 'Next'))}</div>${rules.length ? `<div class="small soft">${rules.map((r) => esc(`${r.varName || r.var} ${r.op} ${(r.value || []).join(', ')}`)).join('<br>')}</div>` : ''}
        <div class="small">→ ${go}${x.to ? ` <span class="soft">${esc(x.to.replace(/^SOP\d+_/, ''))}</span>` : ''}</div></li>`;
    }).join('');
    const acts = [].concat(n.pending || [], n.note || [], n.buttons || []).map((b) => `<div class="sm-act">${esc(b.button_text || '')}${b.remark ? `<div class="small soft">Remark：${esc(b.remark)}</div>` : ''}${b.real_return_reason ? `<div class="small soft">${esc(U('真實退貨原因：', 'Real return reason: ') + b.real_return_reason)}</div>` : ''}</div>`).join('');
    box.innerHTML = `<div class="row" style="gap:6px"><span class="chip">${esc(typeName(n.type))}</span><span class="spacer"></span><button class="btn sm ghost" type="button" id="smDetX">${esc(U('關閉', 'Close'))}</button></div>
      <div class="sm-dt">${esc(nodeTitle(n))}</div>
      <div class="small soft">ID: ${esc(pointId(PG.sel))} <a class="sm-go" id="smCopyId">${esc(U('複製', 'Copy'))}</a></div>
      ${full && full !== n.name && full !== n.question ? `<div class="sm-full">${esc(tx(full))}</div>` : full && n.type === 'manual' && n.name && n.name !== n.question ? `<div class="small soft">${esc(tx(n.name))}</div>` : ''}
      ${acts ? `<div class="sm-acts">${acts}</div>` : ''}
      ${opts ? `<div class="sm-dh">${esc(n.type === 'system' ? U('系統分支', 'Branches') : n.type === 'manual' ? U('選項', 'Options') : U('下一步', 'Next'))}</div><ul class="sm-opts">${opts}</ul>` : ''}
      ${n.codes && n.codes.length ? `<div class="small soft">${esc(U('代碼：', 'Codes: ') + n.codes.join('、'))}</div>` : ''}`;
    $('#smCopyId').onclick = () => { try { navigator.clipboard.writeText(pointId(PG.sel)); X.toast(U('已複製 ', 'Copied ') + pointId(PG.sel)); } catch (_) { /* 複製失敗不影響 */ } };
    $('#smDetX').onclick = () => { PG.sel = ''; box.hidden = true; $$('#smCv .sm-n.sel').forEach((x) => x.classList.remove('sel')); };
    $$('[data-go]', box).forEach((a) => { a.onclick = () => {
      const nid = a.dataset.go;
      openTo(tr, closed, tr.first[nid]); PG.sel = nid; drawCanvas(sc, tr, closed); showDetail(sc, tr); scrollToKey(tr.first[nid]);
    }; });
  }

  // ───────── 搜尋：場景名稱、節點文字、節點編號（215、Node215、SOP1_Node215、SOP1_F140_Node215） ─────────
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
    if (!MEMBERS) {
      MEMBERS = {};
      Object.values(CAT ? CAT.scenes : {}).forEach((sc) => {
        const s2 = Object.assign({}, sc, { start: sc.start || (SOPS[sc.tb] || {}).root });
        if (s2.start) MEMBERS[sc.id] = buildTree(s2).first;
      });
    }
    const m = k.match(/^(?:(sop\d+)_(?:f\d+_)?)?(?:node)?(\d+)$/);
    const hit = (nid, n) => {
      const num = (nid.match(/_Node(\d+)$/i) || [])[1];
      if (m && num === m[2] && (!m[1] || m[1] === tbOf(nid).toLowerCase())) return true;
      return (!m || /^\d+$/.test(k)) && [n.name, n.question, tx(n.name), tx(n.question)].join(' ').toLowerCase().includes(k);
    };
    const out = [];
    Object.entries(MEMBERS).forEach(([sid, first]) => {
      const sc = CAT.scenes[sid], nm = sceneName(sc), byName = nm.toLowerCase().includes(k) || (sc.sopName || '').toLowerCase().includes(k);
      const nodes = Object.keys(first).filter((nid) => { const n = nodeOf(nid); return n && hit(nid, n); });
      if (byName || nodes.length) out.push({ sid, nm, nodes, byName });
    });
    out.sort((a, b) => (b.byName - a.byName) || (b.nodes.length - a.nodes.length));
    res.innerHTML = out.length ? `<div class="small muted pad">${esc(U(`${out.length} 個場景符合`, `${out.length} scenes match`))}</div>` + out.slice(0, 40).map((o) => `<div class="sm-hit">
        <a class="sm-row ${o.sid === PG.scene ? 'on' : ''}" href="#/sop/${esc(o.sid)}">${esc(o.nm)}${o.nodes.length ? `<span class="sm-cnt">${o.nodes.length}</span>` : ''}</a>
        ${o.nodes.slice(0, 4).map((nid) => `<a class="sm-hn" href="#/sop/${esc(o.sid)}?n=${esc(nid)}"><b>${esc(nodeTitle(nodeOf(nid)))}</b><span>${esc(nid)}</span></a>`).join('')}
        ${o.nodes.length > 4 ? `<div class="small soft" style="padding:0 10px 4px">${esc(U(`還有 ${o.nodes.length - 4} 個`, `${o.nodes.length - 4} more`))}</div>` : ''}</div>`).join('')
      : `<div class="small muted pad">${esc(U('找不到符合的場景或節點', 'No matching scenes or nodes'))}</div>`;
  }

  window.RRQP_SOPMAP = { route };
})();
