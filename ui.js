/* RR AI Training Platform — 全站共用的小工具（2026-12-24 介面整理）
 * 日期格式、記住篩選、確認／輸入視窗、離開提醒、瀏覽器分頁名稱。app.js、exam.js、cases.js、sopmap.js 都用這一份。
 */
(() => {
  'use strict';

  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const U = (zh, en) => (document.documentElement.lang === 'en' ? en : zh);
  const p2 = (n) => String(n).padStart(2, '0');

  // ───────── 日期：今年的不寫年份，不是今年的才寫；沒有時間＝— ─────────
  const toD = (v) => { if (!v) return null; const d = new Date(v); return isNaN(d) ? null : d; };
  const day = (d, full) => `${full || d.getFullYear() !== new Date().getFullYear() ? d.getFullYear() + '/' : ''}${p2(d.getMonth() + 1)}/${p2(d.getDate())}`;
  const hm = (d) => `${p2(d.getHours())}:${p2(d.getMinutes())}`;
  /** 12/23 09:15 */
  const dt = (v) => { const d = toD(v); return d ? `${day(d)} ${hm(d)}` : '—'; };
  /** 2026/12/23 09:15（匯出 CSV、滑過去看的完整時間） */
  const dtFull = (v) => { const d = toD(v); return d ? `${day(d, true)} ${hm(d)}` : ''; };
  /** 12/23 */
  const dd = (v) => { const d = toD(v); return d ? day(d) : '—'; };
  /** 開放時間：同一天只寫一次日期 */
  const range = (a, b) => {
    const x = toD(a), y = toD(b);
    if (!x || !y) return dt(a || b);
    return `${dt(a)} – ${day(x, true) === day(y, true) ? hm(y) : dt(b)}`;
  };
  // 畫面用：滑過去看得到完整年月日
  const dtH = (v) => (toD(v) ? `<span class="nowrap" title="${dtFull(v)}">${dt(v)}</span>` : '—');
  const rangeH = (a, b) => `<span title="${dtFull(a)} – ${dtFull(b)}">${range(a, b)}</span>`;

  // ───────── 記住篩選：long＝隔天打開也記得（localStorage）；沒有 long＝關掉分頁就清掉 ─────────
  const box = (long) => (long ? localStorage : sessionStorage);
  const keep = {
    get(k, long) { try { return box(long).getItem('rrqp2:f:' + k) || ''; } catch (_) { return ''; } },
    set(k, v, long) { try { if (v === '' || v == null) box(long).removeItem('rrqp2:f:' + k); else box(long).setItem('rrqp2:f:' + k, v); } catch (_) { /* 存不了就不記 */ } },
  };

  // ───────── 視窗 ─────────
  const openM = new Set();
  const closeModals = () => [...openM].forEach((f) => f(null));      // 例如時間到自動交卷：把還開著的確認視窗關掉
  function modal(html, { wide = false, onMount } = {}) {
    return new Promise((resolve) => {
      const bg = document.createElement('div'), back = document.activeElement;
      bg.className = 'modal-bg';
      bg.innerHTML = `<div class="modal ${wide ? 'wide' : ''}" role="dialog" aria-modal="true">${html}</div>`;
      document.body.appendChild(bg);
      const close = (v) => {
        openM.delete(close); bg.remove(); document.removeEventListener('keydown', onKey); window.removeEventListener('hashchange', onHash);
        if (back && back.isConnected && back.focus) back.focus({ preventScroll: true });
        resolve(v);
      };
      openM.add(close);
      const onKey = (e) => { if (e.key === 'Escape' && bg === [...document.querySelectorAll('.modal-bg')].pop()) close(null); };
      const onHash = () => close(null);      // 換頁時視窗一起關
      document.addEventListener('keydown', onKey); window.addEventListener('hashchange', onHash);
      bg.addEventListener('mousedown', (e) => { if (e.target === bg) close(null); });
      bg.addEventListener('click', (e) => { const b = e.target.closest('[data-close]'); if (b) close(b.dataset.close); });
      if (onMount) onMount(bg.firstElementChild, close);
      const f = bg.querySelector('[data-focus]') || bg.querySelector('input:not([type=checkbox]):not([type=radio]), textarea');
      if (f) f.focus();
    });
  }
  const foot = (html) => `<div class="row modal-foot">${html}</div>`;
  /** 確認：第一行當標題、其他當說明；danger＝刪除這類動作（紅色按鈕）。回傳 true／false */
  function confirmBox(msg, okLabel, cancelLabel, danger = false) {
    // 只有一行時，問句當標題、後面的說明放第二段
    const one = String(msg).split('\n').filter((x) => x.trim()), m = one.length === 1 && /^([^？?]*[？?])\s*(\S[\s\S]*)$/.exec(one[0]);
    const [head1, ...rest] = m ? [m[1], m[2]] : one;
    return modal(`<h2>${esc(head1)}</h2>${rest.length ? `<div class="muted pre">${esc(rest.join('\n'))}</div>` : ''}
      ${foot(`<button class="btn" data-close="">${esc(cancelLabel || U('取消', 'Cancel'))}</button><button class="btn ${danger ? 'del' : 'brand'}" data-close="ok" data-focus>${esc(okLabel || U('確定', 'OK'))}</button>`)}`).then((v) => v === 'ok');
  }
  /** 輸入：fields＝[{ k, label, value, ph, type, required }]；回傳 { k: 值 }，取消＝null */
  function inputBox(title, fields, okLabel) {
    return modal(`<h2>${esc(title)}</h2><form class="form2">${fields.map((f) => `<label for="ib_${f.k}">${esc(f.label)}</label>
        <input type="${f.type || 'text'}" id="ib_${f.k}" value="${esc(f.value || '')}" placeholder="${esc(f.ph || '')}">`).join('')}<button type="submit" hidden></button></form>
      ${foot(`<button class="btn" data-close="" type="button">${U('取消', 'Cancel')}</button><button class="btn brand" data-ib type="button">${esc(okLabel || U('確定', 'OK'))}</button>`)}`,
    { onMount: (el, close) => {
      const go = () => {
        const out = {};
        for (const f of fields) {
          const x = el.querySelector('#ib_' + f.k); out[f.k] = x.value.trim();
          if (f.required && !out[f.k]) { x.classList.add('bad'); x.focus(); return; }
        }
        close(out);
      };
      el.querySelector('[data-ib]').onclick = go;
      el.querySelector('form').onsubmit = (e) => { e.preventDefault(); go(); };
    } });
  }
  /** 還沒儲存就離開：g＝{ title, body, save }；save 存在時多一顆「儲存並離開」。回傳 true＝可以離開 */
  async function leaveBox(g) {
    const v = await modal(`<h2>${esc(g.title || U('有未儲存的修改', 'You have unsaved changes'))}</h2>${g.body ? `<div class="muted pre">${esc(g.body)}</div>` : ''}
      ${foot(`<button class="btn" data-close="drop">${esc(g.dropLabel || U('不儲存，直接離開', 'Leave without saving'))}</button><button class="btn ${g.save ? '' : 'brand'}" data-close="">${U('留在這一頁', 'Stay')}</button>
        ${g.save ? `<button class="btn brand" data-close="save" data-focus>${U('儲存並離開', 'Save and leave')}</button>` : ''}`)}`);
    if (v === 'save') return !!(await g.save());
    return v === 'drop';
  }

  // 「更多」選單：點外面就收起來
  const more = (inner, sm) => (inner.trim() ? `<details class="mmenu"><summary class="btn ${sm ? 'sm' : ''}">${U('更多', 'More')}</summary><div class="mmenu-pop">${inner}</div></details>` : '');
  document.addEventListener('click', (e) => document.querySelectorAll('details.mmenu[open]').forEach((d) => { if (!d.contains(e.target) || e.target.closest('.mmenu-pop .btn, .mmenu-pop a')) d.open = false; }));

  // ───────── 瀏覽器分頁名稱 ─────────
  const SITE = 'RR AI Training Platform';
  const title = (s) => { document.title = s || SITE; };

  // 載入失敗：清楚寫「不是沒有資料」，附重新載入
  const loadFail = (head, body, id) => `<div class="banner err failbox"><div><b>${esc(head)}</b><div>${esc(body)}</div></div><button class="btn brand" type="button" id="${id || 'rfx'}">${U('重新載入', 'Reload')}</button></div>`;

  /** 頁面標題列：返回連結、標題＋狀態、右邊按鈕、下面一行說明；按鈕位置全站固定 */
  const head = ({ back, title: tt, chips = '', acts = '', meta = '' }) => `<div class="hd">${back ? `<a class="back" href="${back[0]}">← ${esc(back[1])}</a>` : ''}
    <div class="row"><h1>${tt}</h1>${chips}${acts ? `<div class="acts">${acts}</div>` : ''}</div>${meta ? `<div class="small soft">${meta}</div>` : ''}</div>`;
  /** 摘要列：items＝[[名稱, 內容]] */
  const strip = (items) => `<div class="card strip">${items.map(([k, v]) => `<div><span class="small soft">${k}</span><b>${v}</b></div>`).join('')}</div>`;
  /** 數字小卡：items＝[[名稱, 數字, 說明, 是不是紅字]] */
  const kpis = (items) => `<div class="kpis">${items.filter(Boolean).map(([k, v, d, bad]) => `<div class="kpi"><span title="${esc(k)}">${k}</span><b class="${bad ? 'bad' : ''}">${v}</b><span>${d || ''}</span></div>`).join('')}</div>`;
  const rateBar = (r) => (r === null || r === undefined ? '<span class="soft">—</span>' : `<span class="rt"><span class="rt-t"><i style="width:${Math.round(r * 100)}%;background:${r >= 0.8 ? 'var(--ok)' : r >= 0.6 ? '#B45309' : 'var(--err)'}"></i></span><b>${Math.round(r * 100)}%</b></span>`);

  window.RRQP_UI = { head, strip, kpis, rateBar, esc, U, dt, dtFull, dd, range, dtH, rangeH, keep, modal, closeModals, confirmBox, inputBox, leaveBox, more, title, loadFail };
})();
