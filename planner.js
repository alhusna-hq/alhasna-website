/* ═══════════════════════════════════════════════════════
   AL-HASANI HOME CENTER — ROOM PLANNER  (vanilla JS)
   2.5D showroom · photo cutouts placed on a perspective floor
   ═══════════════════════════════════════════════════════ */
(function () {
  'use strict';

  var CATALOG = window.HC_CATALOG || [];
  var CATEGORIES = window.HC_CATEGORIES || [];

  /* ── Perspective model — MUST match the clip-paths in planner.css ── */
  var ROOM = { yN: 1.00, yF: 0.40, cx: 0.5, hN: 0.5, hF: 0.26, g: 2.6 };
  var ROOM_W_CM = 470;          // real-world width of the near floor edge
  var STORE_KEY = 'hc_planner_v1';

  var stage = document.getElementById('stage');
  var layer = document.getElementById('furnitureLayer');
  var controls = document.getElementById('controls');
  var dropRing = document.getElementById('dropRing');
  var W = 0, H = 0, pxPerCmNear = 1;

  var items = [];               // placed furniture
  var selected = null;
  var history = [];
  var uidSeq = 1;

  /* ───────── projection helpers ───────── */
  function pAt(fz) { return fz / (fz + ROOM.g * (1 - fz)); }
  function project(fx, fz) {
    var p = pAt(fz);
    var half = ROOM.hN + (ROOM.hF - ROOM.hN) * p;
    return {
      x: (ROOM.cx + (fx - 0.5) * 2 * half) * W,
      y: (ROOM.yN + (ROOM.yF - ROOM.yN) * p) * H,
      scale: half / ROOM.hN
    };
  }
  function unproject(px, py) {
    var p = (py / H - ROOM.yN) / (ROOM.yF - ROOM.yN);
    p = Math.max(0, Math.min(1, p));
    var fz = p * ROOM.g / (1 - p + p * ROOM.g);
    var half = ROOM.hN + (ROOM.hF - ROOM.hN) * p;
    var fx = 0.5 + (px / W - ROOM.cx) / (2 * half);
    return { fx: Math.max(0, Math.min(1, fx)), fz: fz };
  }
  function measure() {
    var r = stage.getBoundingClientRect();
    W = r.width; H = r.height;
    pxPerCmNear = (W * 2 * ROOM.hN) / ROOM_W_CM;
  }

  /* ───────── catalog data ───────── */
  function byId(id) { for (var i = 0; i < CATALOG.length; i++) if (CATALOG[i].id === id) return CATALOG[i]; return null; }
  function isPlaceable(c) { return c && c.placement !== 'scene'; }
  function wallFz(c) { return c.category === 'Beds' ? 0.74 : 0.9; }

  /* ═══════════ CATALOG UI ═══════════ */
  var grid = document.getElementById('catalogGrid');
  var chipsWrap = document.getElementById('categoryChips');
  var searchInput = document.getElementById('searchInput');
  var searchClear = document.getElementById('searchClear');
  var emptyMsg = document.getElementById('catalogEmpty');
  var activeCat = 'All';
  var query = '';

  function buildChips() {
    var html = '<button class="pl-chip active" data-cat="All">All<span class="pl-chip-n">' + CATALOG.length + '</span></button>';
    CATEGORIES.forEach(function (c) {
      var n = CATALOG.filter(function (x) { return x.category === c; }).length;
      html += '<button class="pl-chip" data-cat="' + c + '">' + c + '<span class="pl-chip-n">' + n + '</span></button>';
    });
    chipsWrap.innerHTML = html;
    chipsWrap.querySelectorAll('.pl-chip').forEach(function (b) {
      b.addEventListener('click', function () {
        activeCat = b.getAttribute('data-cat');
        chipsWrap.querySelectorAll('.pl-chip').forEach(function (x) { x.classList.remove('active'); });
        b.classList.add('active');
        renderCatalog();
      });
    });
  }

  function renderCatalog() {
    var q = query.trim().toLowerCase();
    var list = CATALOG.filter(function (c) {
      if (activeCat !== 'All' && c.category !== activeCat) return false;
      if (q && (c.name + ' ' + c.category).toLowerCase().indexOf(q) === -1) return false;
      return true;
    });
    grid.innerHTML = '';
    list.forEach(function (c) {
      var scene = !isPlaceable(c);
      var card = document.createElement('div');
      card.className = 'pcard' + (scene ? ' pcard--scene' : '');
      card.setAttribute('data-id', c.id);
      card.innerHTML =
        '<div class="pcard-thumb">' +
          '<span class="pcard-badge' + (scene ? ' pcard-badge--scene' : '') + '">' + c.category + '</span>' +
          '<img src="' + c.src + '" alt="' + c.name + '" draggable="false" loading="lazy" />' +
          (scene ? '' : '<button class="pcard-add" title="Add to room" aria-label="Add ' + c.name + '">+</button>') +
        '</div>' +
        '<div class="pcard-info"><div class="pcard-name">' + c.name + '</div>' +
        '<div class="pcard-cat">' + (scene ? 'Inspiration · not placeable' : c.category) + '</div></div>';
      grid.appendChild(card);

      if (scene) {
        card.addEventListener('click', function () { openLightbox(c); });
      } else {
        attachCardDrag(card, c);
      }
    });
    emptyMsg.hidden = list.length !== 0;
  }

  searchInput.addEventListener('input', function () {
    query = searchInput.value; searchClear.hidden = !query; renderCatalog();
  });
  searchClear.addEventListener('click', function () {
    query = ''; searchInput.value = ''; searchClear.hidden = true; renderCatalog(); searchInput.focus();
  });

  /* ═══════════ ADD / DRAG FROM CATALOG ═══════════ */
  function attachCardDrag(card, c) {
    var addBtn = card.querySelector('.pcard-add');
    if (addBtn) addBtn.addEventListener('click', function (e) { e.stopPropagation(); addItem(c); });

    card.addEventListener('pointerdown', function (e) {
      if (e.button !== undefined && e.button !== 0) return;
      if (e.target.closest('.pcard-add')) return;
      var startX = e.clientX, startY = e.clientY, moved = false, ghost = null;

      function move(ev) {
        var dx = ev.clientX - startX, dy = ev.clientY - startY;
        if (!moved && Math.abs(dx) + Math.abs(dy) > 6) {
          moved = true;
          ghost = makeGhost(c.src); document.body.appendChild(ghost);
          closeCatalogDrawer();
        }
        if (moved) {
          ghost.style.left = ev.clientX + 'px'; ghost.style.top = ev.clientY + 'px';
          var over = overStage(ev);
          dropRing.hidden = !over;
          if (over) { var pt = stagePoint(ev); dropRing.style.left = pt.x + 'px'; dropRing.style.top = pt.y + 'px'; }
        }
      }
      function up(ev) {
        document.removeEventListener('pointermove', move);
        document.removeEventListener('pointerup', up);
        dropRing.hidden = true;
        if (ghost) ghost.remove();
        if (!moved) { addItem(c); return; }
        if (overStage(ev)) { var pt = stagePoint(ev); var f = unproject(pt.x, pt.y); addItem(c, f.fx, f.fz); }
      }
      document.addEventListener('pointermove', move);
      document.addEventListener('pointerup', up);
    });
  }

  function makeGhost(src) {
    var g = document.createElement('div');
    g.className = 'pl-ghost';
    g.style.cssText = 'position:fixed;z-index:9999;pointer-events:none;width:130px;height:130px;margin:-65px 0 0 -65px;' +
      'display:flex;align-items:center;justify-content:center;opacity:.92;transition:none;';
    g.innerHTML = '<img src="' + src + '" style="max-width:100%;max-height:100%;object-fit:contain;filter:drop-shadow(0 10px 16px rgba(0,0,0,.4))">';
    return g;
  }
  function overStage(ev) {
    var r = stage.getBoundingClientRect();
    return ev.clientX >= r.left && ev.clientX <= r.right && ev.clientY >= r.top && ev.clientY <= r.bottom;
  }
  function stagePoint(ev) { var r = stage.getBoundingClientRect(); return { x: ev.clientX - r.left, y: ev.clientY - r.top }; }

  /* ═══════════ FURNITURE ═══════════ */
  function addItem(c, fx, fz, opts) {
    if (!isPlaceable(c)) return;
    pushHistory();
    var wall = c.placement === 'wall';
    if (fx == null) fx = 0.5 + (Math.random() - 0.5) * 0.12;
    if (fz == null) fz = wall ? wallFz(c) : 0.46;
    if (wall) fz = wallFz(c);
    var it = {
      uid: uidSeq++, id: c.id, item: c,
      fx: clamp(fx, 0.04, 0.96), fz: clamp(fz, 0.06, 0.96),
      sizeMul: (opts && opts.sizeMul) || 1, flip: (opts && opts.flip) || false, turn: (opts && opts.turn) || 0
    };
    items.push(it);
    buildEl(it);
    render(it);
    select(it);
    stage.classList.add('has-items');
    save();
  }

  function buildEl(it) {
    var el = document.createElement('div');
    el.className = 'furn spawn';
    el.setAttribute('data-uid', it.uid);
    var shadow = document.createElement('div'); shadow.className = 'furn-shadow';
    var img = document.createElement('img'); img.src = it.item.src; img.draggable = false; img.alt = it.item.name;
    var ring = document.createElement('div'); ring.className = 'furn-ring';
    el.appendChild(shadow); el.appendChild(img); el.appendChild(ring);
    layer.appendChild(el);
    it.el = el; it.img = img; it.shadow = shadow;
    el.addEventListener('pointerdown', function (e) { startItemDrag(e, it); });
    setTimeout(function () { el.classList.remove('spawn'); }, 420);
  }

  function render(it) {
    var pj = project(it.fx, it.fz);
    var w = it.item.widthCm * pxPerCmNear * pj.scale * it.sizeMul;
    var h = w * (it.item.h / it.item.w);
    it.el.style.width = w + 'px';
    it.el.style.height = h + 'px';
    it.el.style.transform = 'translate(' + (pj.x - w / 2) + 'px,' + (pj.y - h) + 'px)';
    it.el.style.setProperty('--tx', (pj.x - w / 2) + 'px');
    it.el.style.setProperty('--ty', (pj.y - h) + 'px');
    it.el.style.zIndex = Math.round((1 - it.fz) * 10000);
    // turn -> turntable illusion via horizontal scale
    var sx = Math.cos(it.turn * Math.PI / 180);
    var dir = (sx < 0 ? -1 : 1) * (it.flip ? -1 : 1);
    it.img.style.transform = 'scaleX(' + (dir * Math.max(0.22, Math.abs(sx))) + ')';
    // contact shadow
    var shW = w * 0.94, shH = Math.max(7, w * 0.17 * (0.55 + 0.45 * pj.scale));
    it.shadow.style.width = shW + 'px';
    it.shadow.style.height = shH + 'px';
    it.shadow.style.left = (w - shW) / 2 + 'px';
    it.shadow.style.top = (h - shH * 0.62) + 'px';
    it.shadow.style.opacity = stage.getAttribute('data-showroom') === 'off' ? '0.5' : '0.85';
  }
  function renderAll() { measure(); items.forEach(render); }

  /* ── drag existing item ── */
  function startItemDrag(e, it) {
    if (e.button !== undefined && e.button !== 0) return;
    e.preventDefault();
    select(it);
    var r = stage.getBoundingClientRect();
    var pj = project(it.fx, it.fz);
    var grabX = (e.clientX - r.left) - pj.x;   // offset between pointer and contact point
    var grabY = (e.clientY - r.top) - pj.y;
    var moved = false;
    pushHistory();
    it.el.classList.add('dragging');
    try { it.el.setPointerCapture(e.pointerId); } catch (err) {}

    function move(ev) {
      moved = true;
      var px = (ev.clientX - r.left) - grabX;
      var py = (ev.clientY - r.top) - grabY;
      var f = unproject(px, py);
      if (it.item.placement === 'wall') { it.fz = wallFz(it.item); it.fx = clamp(f.fx, 0.05, 0.95); }
      else { it.fx = clamp(f.fx, 0.02, 0.98); it.fz = clamp(f.fz, 0.06, 0.96); }
      render(it);
    }
    function up(ev) {
      it.el.removeEventListener('pointermove', move);
      it.el.removeEventListener('pointerup', up);
      it.el.classList.remove('dragging');
      try { it.el.releasePointerCapture(ev.pointerId); } catch (err) {}
      if (!moved) history.pop();   // a tap shouldn't create an undo step
      else save();
    }
    it.el.addEventListener('pointermove', move);
    it.el.addEventListener('pointerup', up);
  }

  function removeItem(it) {
    pushHistory();
    var i = items.indexOf(it); if (i >= 0) items.splice(i, 1);
    if (it.el) it.el.remove();
    if (selected === it) deselect();
    if (!items.length) stage.classList.remove('has-items');
    save();
  }

  /* ═══════════ SELECTION + CONTROLS ═══════════ */
  var ctrlName = document.getElementById('ctrlName');
  var ctrlSize = document.getElementById('ctrlSize');
  var ctrlTurn = document.getElementById('ctrlTurn');

  function select(it) {
    if (selected && selected.el) selected.el.classList.remove('selected');
    selected = it; it.el.classList.add('selected');
    ctrlName.textContent = it.item.name;
    ctrlSize.value = it.sizeMul;
    ctrlTurn.value = it.turn;
    controls.hidden = false;
  }
  function deselect() {
    if (selected && selected.el) selected.el.classList.remove('selected');
    selected = null; controls.hidden = true;
  }

  ctrlSize.addEventListener('input', function () { if (!selected) return; selected.sizeMul = parseFloat(ctrlSize.value); render(selected); });
  ctrlSize.addEventListener('change', save);
  ctrlTurn.addEventListener('input', function () { if (!selected) return; selected.turn = parseInt(ctrlTurn.value, 10); render(selected); });
  ctrlTurn.addEventListener('change', save);
  document.getElementById('ctrlFlip').addEventListener('click', function () { if (!selected) return; pushHistory(); selected.flip = !selected.flip; render(selected); save(); });
  document.getElementById('ctrlForward').addEventListener('click', function () { if (!selected) return; pushHistory(); selected.fz = clamp(selected.fz - 0.06, 0.06, 0.96); render(selected); save(); });
  document.getElementById('ctrlBack').addEventListener('click', function () { if (!selected) return; pushHistory(); selected.fz = clamp(selected.fz + 0.06, 0.06, 0.96); render(selected); save(); });
  document.getElementById('ctrlDup').addEventListener('click', function () {
    if (!selected) return;
    addItem(selected.item, clamp(selected.fx + 0.06, 0.04, 0.96), selected.fz,
      { sizeMul: selected.sizeMul, flip: selected.flip, turn: selected.turn });
  });
  document.getElementById('ctrlDelete').addEventListener('click', function () { if (selected) removeItem(selected); });

  stage.addEventListener('pointerdown', function (e) {
    if (e.target === stage || e.target.closest('.room')) deselect();
  });

  /* ═══════════ PRESETS + SHOWROOM ═══════════ */
  var presetSelect = document.getElementById('presetSelect');
  var showroomToggle = document.getElementById('showroomToggle');

  presetSelect.addEventListener('change', function () { stage.setAttribute('data-preset', presetSelect.value); save(); });
  showroomToggle.addEventListener('click', function () {
    var on = stage.getAttribute('data-showroom') === 'on';
    stage.setAttribute('data-showroom', on ? 'off' : 'on');
    showroomToggle.setAttribute('aria-checked', on ? 'false' : 'true');
    items.forEach(render); save();
  });

  /* ═══════════ TOOLBAR ═══════════ */
  document.getElementById('clearBtn').addEventListener('click', function () {
    if (!items.length) return;
    if (!confirm('Remove all furniture from the room?')) return;
    pushHistory();
    items.slice().forEach(function (it) { if (it.el) it.el.remove(); });
    items = []; deselect(); stage.classList.remove('has-items'); save();
  });
  var undoBtn = document.getElementById('undoBtn');
  undoBtn.addEventListener('click', undo);

  function pushHistory() {
    history.push(serialize());
    if (history.length > 40) history.shift();
    undoBtn.disabled = history.length === 0;
  }
  function undo() {
    if (!history.length) return;
    var snap = history.pop();
    restore(snap, true);
    undoBtn.disabled = history.length === 0;
    save();
  }

  /* help + lightbox */
  var helpModal = document.getElementById('helpModal');
  function showHelp(v) { helpModal.hidden = !v; }
  document.getElementById('helpBtn').addEventListener('click', function () { showHelp(true); });
  document.getElementById('helpClose').addEventListener('click', function () { showHelp(false); });
  document.getElementById('helpVeil').addEventListener('click', function () { showHelp(false); });

  function openLightbox(c) {
    var m = document.createElement('div'); m.className = 'pl-modal';
    m.innerHTML = '<div class="pl-modal-veil"></div><div class="pl-modal-card" style="max-width:680px;padding:0;overflow:hidden">' +
      '<button class="pl-modal-x" style="color:#fff;z-index:2">&times;</button>' +
      '<img src="' + c.src + '" alt="' + c.name + '" style="width:100%;display:block">' +
      '<div style="padding:16px 20px"><div style="font-family:var(--font-display);font-size:20px;font-weight:600">' + c.name + '</div>' +
      '<div style="font-size:12.5px;color:var(--hc-ink-soft);margin-top:3px">Room Inspiration — for ideas only</div></div></div>';
    document.body.appendChild(m);
    function close() { m.remove(); }
    m.querySelector('.pl-modal-veil').addEventListener('click', close);
    m.querySelector('.pl-modal-x').addEventListener('click', close);
  }

  /* catalogue drawer (mobile) */
  var catalog = document.getElementById('catalog');
  var fab = document.getElementById('catalogFab');
  fab.addEventListener('click', function () { catalog.classList.toggle('open'); });
  function closeCatalogDrawer() { catalog.classList.remove('open'); }

  /* ═══════════ PERSISTENCE ═══════════ */
  function serialize() {
    return JSON.stringify({
      preset: stage.getAttribute('data-preset'),
      showroom: stage.getAttribute('data-showroom'),
      items: items.map(function (it) { return { id: it.id, fx: it.fx, fz: it.fz, sizeMul: it.sizeMul, flip: it.flip, turn: it.turn }; })
    });
  }
  var saveTimer = null;
  function save() { clearTimeout(saveTimer); saveTimer = setTimeout(function () { try { localStorage.setItem(STORE_KEY, serialize()); } catch (e) {} }, 250); }

  function restore(snap, isUndo) {
    var data; try { data = JSON.parse(snap); } catch (e) { return; }
    items.slice().forEach(function (it) { if (it.el) it.el.remove(); });
    items = []; deselect();
    if (data.preset) { stage.setAttribute('data-preset', data.preset); presetSelect.value = data.preset; }
    if (data.showroom) { stage.setAttribute('data-showroom', data.showroom); showroomToggle.setAttribute('aria-checked', data.showroom === 'on' ? 'true' : 'false'); }
    (data.items || []).forEach(function (d) {
      var c = byId(d.id); if (!c || !isPlaceable(c)) return;
      var it = { uid: uidSeq++, id: d.id, item: c, fx: d.fx, fz: d.fz, sizeMul: d.sizeMul || 1, flip: !!d.flip, turn: d.turn || 0 };
      items.push(it); buildEl(it); render(it);
    });
    stage.classList.toggle('has-items', items.length > 0);
  }

  /* ═══════════ INIT ═══════════ */
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

  function init() {
    measure();
    buildChips();
    renderCatalog();
    var saved = null; try { saved = localStorage.getItem(STORE_KEY); } catch (e) {}
    if (saved) restore(saved);
    renderAll();
    if (typeof ResizeObserver !== 'undefined') new ResizeObserver(function () { renderAll(); }).observe(stage);
    else window.addEventListener('resize', renderAll);
    document.addEventListener('keydown', function (e) {
      if ((e.key === 'Delete' || e.key === 'Backspace') && selected && document.activeElement === document.body) { e.preventDefault(); removeItem(selected); }
      if (e.key === 'Escape') { deselect(); showHelp(false); }
    });
  }

  if (CATALOG.length) init();
  else { var g = document.getElementById('catalogGrid'); if (g) g.innerHTML = '<p class="pl-empty">Catalogue failed to load.</p>'; }
})();
