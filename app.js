/* ═══════════════════════════════════════════════════════
   DESIGNFLOW — Core Application (Phase 3)
   ═══════════════════════════════════════════════════════ */
(function () {
  'use strict';

  const STORAGE_KEY = 'designflow_state_v3';
  const MIN_SIZE = 20, MOVE_STEP = 5, MAX_HISTORY = 50, GRID_SNAP = 20;

  const SHAPE_DEFAULTS = {
    rectangle: { w: 160, h: 100, bg: '#6366f1', radius: 8 },
    circle:    { w: 120, h: 120, bg: '#818cf8', radius: 9999 },
    triangle:  { w: 140, h: 120, bg: '#22d3ee', radius: 0 },
    star:      { w: 130, h: 130, bg: '#fbbf24', radius: 0 },
    line:      { w: 200, h: 4,   bg: '#6ee7b7', radius: 2 },
    text:      { w: 200, h: 80,  bg: '#1a2e2e', radius: 8, text: 'Type here…' },
    polygon:   { w: 130, h: 130, bg: '#a78bfa', radius: 0, sides: 5 },
    image:     { w: 200, h: 200, bg: 'transparent', radius: 0 },
  };

  const uid = () => 'el_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7);
  const clamp = (v, mn, mx) => Math.max(mn, Math.min(mx, v));
  const deepClone = o => JSON.parse(JSON.stringify(o));

  // ── STATE ──
  const state = { elements: [], selectedId: null, zoom: 100, gridVisible: true, snapEnabled: false, clipboard: null, canvasBg: '#141f24' };
  const history = { past: [], future: [] };

  const getEl = id => state.elements.find(e => e.id === id) || null;
  const nextZ = () => state.elements.length === 0 ? 1 : Math.max(...state.elements.map(e => e.zIndex)) + 1;

  function pushHistory() {
    history.past.push(deepClone(state.elements));
    if (history.past.length > MAX_HISTORY) history.past.shift();
    history.future = [];
    updateUndoRedo();
  }

  function undo() { if (!history.past.length) return; history.future.push(deepClone(state.elements)); state.elements = history.past.pop(); rebuildCanvas(); updateUndoRedo(); saveState(); }
  function redo() { if (!history.future.length) return; history.past.push(deepClone(state.elements)); state.elements = history.future.pop(); rebuildCanvas(); updateUndoRedo(); saveState(); }

  function updateUndoRedo() {
    btnUndo.disabled = !history.past.length;
    btnRedo.disabled = !history.future.length;
    const hasSel = !!state.selectedId;
    btnDuplicate.disabled = !hasSel;
    btnFlipH.disabled = !hasSel;
    btnFlipV.disabled = !hasSel;
  }

  // ── DOM REFS ──
  const $ = id => document.getElementById(id);
  const canvas = $('canvas'), canvasWrapper = $('canvas-wrapper');
  const layersList = $('layers-list'), layersEmpty = $('layers-empty'), layerCount = $('layer-count');
  const propsEmpty = $('props-empty'), propsForm = $('props-form');
  const textProps = $('text-props'), polygonProps = $('polygon-props');

  const propX = $('prop-x'), propY = $('prop-y'), propW = $('prop-w'), propH = $('prop-h');
  const propRot = $('prop-rotation'), propBg = $('prop-bg'), propBgHex = $('prop-bg-hex');
  const propOpacity = $('prop-opacity'), propOpacityVal = $('prop-opacity-val');
  const propRadius = $('prop-radius'), propRadiusVal = $('prop-radius-val');
  const propText = $('prop-text'), propFontSize = $('prop-font-size');
  const propTextColor = $('prop-text-color'), propTextColorHex = $('prop-text-color-hex');
  const propZIdx = $('prop-zindex'), propSides = $('prop-sides');
  const propStrokeColor = $('prop-stroke-color'), propStrokeHex = $('prop-stroke-hex'), propStrokeWidth = $('prop-stroke-width');
  const propShadowColor = $('prop-shadow-color'), propShadowBlur = $('prop-shadow-blur');
  const propShadowX = $('prop-shadow-x'), propShadowY = $('prop-shadow-y');
  const btnLockToggle = $('btn-lock-toggle'), lockIconU = $('lock-icon-unlocked'), lockIconL = $('lock-icon-locked');
  const btnBold = $('btn-bold'), btnItalic = $('btn-italic');

  const btnAddRect = $('btn-add-rect'), btnAddCircle = $('btn-add-circle');
  const btnAddTriangle = $('btn-add-triangle'), btnAddStar = $('btn-add-star');
  const btnAddLine = $('btn-add-line'), btnAddText = $('btn-add-text');
  const btnAddPolygon = $('btn-add-polygon'), btnAddImage = $('btn-add-image');
  const btnUndo = $('btn-undo'), btnRedo = $('btn-redo'), btnDuplicate = $('btn-duplicate');
  const btnFlipH = $('btn-flip-h'), btnFlipV = $('btn-flip-v');
  const btnGridToggle = $('btn-grid-toggle'), btnSnapToggle = $('btn-snap-toggle');
  const btnZoomIn = $('btn-zoom-in'), btnZoomOut = $('btn-zoom-out'), btnZoomReset = $('btn-zoom-reset');
  const zoomLevel = $('zoom-level');
  const btnExportJSON = $('btn-export-json'), btnExportHTML = $('btn-export-html');
  const btnClearAll = $('btn-clear-all'), btnNewCanvas = $('btn-new-canvas');

  const polygonDialog = $('polygon-dialog'), polygonSidesInput = $('polygon-sides-input');
  const polygonOk = $('polygon-ok'), polygonCancel = $('polygon-cancel');
  const imageUpload = $('image-upload');
  const contextMenu = $('context-menu');

  // Canvas dialog
  const newCanvasDialog = $('new-canvas-dialog');
  const canvasWInput = $('canvas-w'), canvasHInput = $('canvas-h'), canvasBgInput = $('canvas-bg');
  const canvasCreateBtn = $('canvas-create-btn');
  const toolbar = $('toolbar'), appLayout = $('app-layout');

  // ── CLIP PATHS ──
  function getClipPath(type, sides) {
    if (type === 'triangle') return 'polygon(50% 0%, 0% 100%, 100% 100%)';
    if (type === 'star') { const pts = []; for (let i = 0; i < 10; i++) { const a = (Math.PI * i / 5) - Math.PI / 2, r = i % 2 === 0 ? 50 : 20; pts.push(`${(50 + r * Math.cos(a)).toFixed(1)}% ${(50 + r * Math.sin(a)).toFixed(1)}%`); } return `polygon(${pts.join(', ')})`; }
    if (type === 'polygon') { const pts = []; for (let i = 0; i < (sides||5); i++) { const a = (2 * Math.PI * i / (sides||5)) - Math.PI / 2; pts.push(`${(50 + 50 * Math.cos(a)).toFixed(1)}% ${(50 + 50 * Math.sin(a)).toFixed(1)}%`); } return `polygon(${pts.join(', ')})`; }
    return 'none';
  }

  // ── ELEMENT CREATION ──
  function createElement(type, ov = {}, noHist = false) {
    if (!noHist) pushHistory();
    const def = SHAPE_DEFAULTS[type] || SHAPE_DEFAULTS.rectangle;
    const cW = canvas.offsetWidth || 1400, cH = canvas.offsetHeight || 900;
    const data = {
      id: ov.id || uid(), type,
      x: ov.x ?? Math.round(cW / 2 - def.w / 2 + (Math.random() - 0.5) * 100),
      y: ov.y ?? Math.round(cH / 2 - def.h / 2 + (Math.random() - 0.5) * 100),
      width: ov.width ?? def.w, height: ov.height ?? def.h,
      bg: ov.bg ?? def.bg, opacity: ov.opacity ?? 100,
      radius: ov.radius ?? def.radius, rotation: ov.rotation ?? 0,
      zIndex: ov.zIndex ?? nextZ(), text: ov.text ?? (def.text || ''),
      textColor: ov.textColor ?? '#e8f0f0', fontSize: ov.fontSize ?? 16,
      bold: ov.bold ?? false, italic: ov.italic ?? false,
      locked: ov.locked ?? false, sides: ov.sides ?? (def.sides || 5),
      flipH: ov.flipH ?? false, flipV: ov.flipV ?? false,
      strokeColor: ov.strokeColor ?? '#ffffff', strokeWidth: ov.strokeWidth ?? 0,
      shadowColor: ov.shadowColor ?? '#000000', shadowBlur: ov.shadowBlur ?? 0,
      shadowX: ov.shadowX ?? 0, shadowY: ov.shadowY ?? 4,
      imageSrc: ov.imageSrc ?? '',
    };
    data.x = clamp(data.x, 0, cW - data.width);
    data.y = clamp(data.y, 0, cH - data.height);
    state.elements.push(data);
    buildDOM(data);
    renderLayers(); saveState();
    return data;
  }

  function buildDOM(data) {
    const div = document.createElement('div');
    div.id = data.id;
    div.className = 'design-element';
    if (data.type === 'text') div.classList.add('type-text');
    if (data.type === 'image') div.classList.add('type-image');
    if (data.locked) div.classList.add('locked');
    div.dataset.type = data.type;
    if (['triangle', 'star', 'polygon'].includes(data.type)) {
      const inner = document.createElement('div');
      inner.className = 'shape-inner';
      div.appendChild(inner);
    }
    if (data.type === 'image' && data.imageSrc) {
      const img = document.createElement('img');
      img.src = data.imageSrc;
      img.draggable = false;
      div.appendChild(img);
    }
    applyStyles(div, data);
    div.addEventListener('mousedown', onElMouseDown);
    div.addEventListener('contextmenu', onElContextMenu);
    canvas.appendChild(div);
  }

  function applyStyles(div, d) {
    div.style.left = d.x + 'px'; div.style.top = d.y + 'px';
    div.style.width = d.width + 'px'; div.style.height = d.height + 'px';
    div.style.zIndex = d.zIndex; div.style.opacity = d.opacity / 100;

    const tr = [];
    if (d.rotation) tr.push(`rotate(${d.rotation}deg)`);
    if (d.flipH) tr.push('scaleX(-1)');
    if (d.flipV) tr.push('scaleY(-1)');
    div.style.transform = tr.join(' ');

    // Shadow
    if (d.shadowBlur > 0) div.style.filter = `drop-shadow(${d.shadowX}px ${d.shadowY}px ${d.shadowBlur}px ${d.shadowColor})`;
    else div.style.filter = '';

    // Stroke
    if (d.strokeWidth > 0 && !['triangle','star','polygon'].includes(d.type)) {
      div.style.outline = `${d.strokeWidth}px solid ${d.strokeColor}`;
      div.style.outlineOffset = `-${d.strokeWidth}px`;
    } else {
      div.style.outline = ''; div.style.outlineOffset = '';
    }

    if (['triangle', 'star', 'polygon'].includes(d.type)) {
      div.style.backgroundColor = 'transparent'; div.style.borderRadius = '0';
      const inner = div.querySelector('.shape-inner');
      if (inner) { inner.style.backgroundColor = d.bg; inner.style.clipPath = getClipPath(d.type, d.sides); }
    } else if (d.type === 'image') {
      div.style.backgroundColor = 'transparent';
      div.style.borderRadius = d.radius >= 9999 ? '50%' : d.radius + 'px';
    } else {
      div.style.backgroundColor = d.bg;
      div.style.borderRadius = d.radius >= 9999 ? '50%' : d.radius + 'px';
    }

    if (d.type === 'text') {
      div.style.fontSize = d.fontSize + 'px'; div.style.color = d.textColor;
      div.style.fontWeight = d.bold ? '700' : '400';
      div.style.fontStyle = d.italic ? 'italic' : 'normal';
      const textNodes = []; div.childNodes.forEach(n => { if (n.nodeType === Node.TEXT_NODE) textNodes.push(n); });
      textNodes.forEach(n => n.remove());
      div.insertBefore(document.createTextNode(d.text), div.firstChild);
    }
  }

  function syncDOM(d) { const div = document.getElementById(d.id); if (div) { applyStyles(div, d); div.classList.toggle('locked', !!d.locked); } }

  function rebuildCanvas() {
    canvas.querySelectorAll('.design-element').forEach(el => el.remove());
    state.elements.forEach(d => buildDOM(d));
    if (state.selectedId) { const sd = getEl(state.selectedId); if (sd) { const div = document.getElementById(state.selectedId); if (div) { div.classList.add('selected'); createHandles(div); } } else state.selectedId = null; }
    renderLayers(); updateProps();
  }

  // ── SELECTION ──
  function selectEl(id) { deselectAll(); state.selectedId = id; const div = document.getElementById(id); if (!div) return; div.classList.add('selected'); createHandles(div); updateProps(); renderLayers(); updateUndoRedo(); }

  function deselectAll() { if (state.selectedId) { const p = document.getElementById(state.selectedId); if (p) { p.classList.remove('selected'); removeHandles(p); } } state.selectedId = null; updateProps(); renderLayers(); updateUndoRedo(); }

  function createHandles(el) { removeHandles(el); const d = getEl(el.id); if (d && d.locked) return; ['nw','ne','sw','se'].forEach(p => { const h = document.createElement('div'); h.className = `resize-handle ${p}`; h.dataset.handle = p; h.addEventListener('mousedown', onResizeDown); el.appendChild(h); }); const ln = document.createElement('div'); ln.className = 'rotation-line'; el.appendChild(ln); const rot = document.createElement('div'); rot.className = 'rotation-handle'; rot.addEventListener('mousedown', onRotDown); el.appendChild(rot); }

  function removeHandles(el) { el.querySelectorAll('.resize-handle,.rotation-handle,.rotation-line').forEach(h => h.remove()); }

  // ── DRAG ──
  let dragS = null;
  function onElMouseDown(e) {
    if (e.button !== 0) return;
    if (e.target.classList.contains('resize-handle') || e.target.classList.contains('rotation-handle')) return;
    const el = e.currentTarget, d = getEl(el.id); if (!d) return;
    e.stopPropagation(); selectEl(el.id); if (d.locked) return;
    pushHistory();
    dragS = { id: el.id, sx: e.clientX, sy: e.clientY, ox: d.x, oy: d.y };
    el.classList.add('dragging');
    document.addEventListener('mousemove', onDragMove); document.addEventListener('mouseup', onDragEnd);
  }
  function onDragMove(e) { if (!dragS) return; const d = getEl(dragS.id); if (!d) return; const sc = state.zoom / 100; let nx = Math.round(dragS.ox + (e.clientX - dragS.sx) / sc), ny = Math.round(dragS.oy + (e.clientY - dragS.sy) / sc); if (state.snapEnabled) { nx = Math.round(nx / GRID_SNAP) * GRID_SNAP; ny = Math.round(ny / GRID_SNAP) * GRID_SNAP; } d.x = clamp(nx, 0, canvas.offsetWidth - d.width); d.y = clamp(ny, 0, canvas.offsetHeight - d.height); syncDOM(d); updateProps(); }
  function onDragEnd() { if (dragS) { const el = document.getElementById(dragS.id); if (el) el.classList.remove('dragging'); dragS = null; saveState(); } document.removeEventListener('mousemove', onDragMove); document.removeEventListener('mouseup', onDragEnd); }

  // ── RESIZE ──
  let resS = null;
  function onResizeDown(e) { e.stopPropagation(); e.preventDefault(); const el = e.target.parentElement, d = getEl(el.id); if (!d || d.locked) return; pushHistory(); resS = { id: el.id, h: e.target.dataset.handle, sx: e.clientX, sy: e.clientY, ox: d.x, oy: d.y, ow: d.width, oh: d.height }; document.addEventListener('mousemove', onResizeMove); document.addEventListener('mouseup', onResizeEnd); }
  function onResizeMove(e) { if (!resS) return; const d = getEl(resS.id); if (!d) return; const sc = state.zoom / 100, dx = (e.clientX - resS.sx) / sc, dy = (e.clientY - resS.sy) / sc, h = resS.h; let nx = resS.ox, ny = resS.oy, nw = resS.ow, nh = resS.oh; if (h.includes('e')) nw = Math.max(MIN_SIZE, resS.ow + dx); if (h.includes('w')) { nw = Math.max(MIN_SIZE, resS.ow - dx); nx = resS.ox + (resS.ow - nw); } if (h.includes('s')) nh = Math.max(MIN_SIZE, resS.oh + dy); if (h.includes('n')) { nh = Math.max(MIN_SIZE, resS.oh - dy); ny = resS.oy + (resS.oh - nh); } d.x = Math.round(clamp(nx, 0, canvas.offsetWidth - MIN_SIZE)); d.y = Math.round(clamp(ny, 0, canvas.offsetHeight - MIN_SIZE)); d.width = Math.round(nw); d.height = Math.round(nh); syncDOM(d); updateProps(); }
  function onResizeEnd() { resS = null; saveState(); document.removeEventListener('mousemove', onResizeMove); document.removeEventListener('mouseup', onResizeEnd); }

  // ── ROTATE ──
  let rotS = null;
  function onRotDown(e) { e.stopPropagation(); e.preventDefault(); const el = e.target.parentElement, d = getEl(el.id); if (!d || d.locked) return; pushHistory(); const r = el.getBoundingClientRect(); rotS = { id: el.id, cx: r.left + r.width / 2, cy: r.top + r.height / 2 }; document.addEventListener('mousemove', onRotMove); document.addEventListener('mouseup', onRotEnd); }
  function onRotMove(e) { if (!rotS) return; const d = getEl(rotS.id); if (!d) return; let deg = (Math.atan2(e.clientY - rotS.cy, e.clientX - rotS.cx) * 180 / Math.PI) + 90; if (deg < 0) deg += 360; d.rotation = Math.round(deg); syncDOM(d); updateProps(); }
  function onRotEnd() { rotS = null; saveState(); document.removeEventListener('mousemove', onRotMove); document.removeEventListener('mouseup', onRotEnd); }

  // ── LAYERS ──
  const ICONS = { rectangle:'<svg w="14" h="14" viewBox="0 0 14 14"><rect x="2" y="3" width="10" height="8" rx="1" fill="none" stroke="currentColor" stroke-width="1.2"/></svg>', circle:'<svg w="14" h="14" viewBox="0 0 14 14"><circle cx="7" cy="7" r="5" fill="none" stroke="currentColor" stroke-width="1.2"/></svg>', triangle:'<svg w="14" h="14" viewBox="0 0 14 14"><polygon points="7,2 12,12 2,12" fill="none" stroke="currentColor" stroke-width="1.2"/></svg>', star:'<svg w="14" h="14" viewBox="0 0 14 14"><polygon points="7,1 8.8,5 13,5 9.6,8 10.8,13 7,10 3.2,13 4.4,8 1,5 5.2,5" fill="none" stroke="currentColor" stroke-width="1"/></svg>', line:'<svg w="14" h="14" viewBox="0 0 14 14"><line x1="2" y1="12" x2="12" y2="2" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>', text:'<svg w="14" h="14" viewBox="0 0 14 14"><text x="3.5" y="11" font-size="11" font-weight="700" fill="currentColor">T</text></svg>', polygon:'<svg w="14" h="14" viewBox="0 0 14 14"><polygon points="7,1 13,5 11,12 3,12 1,5" fill="none" stroke="currentColor" stroke-width="1"/></svg>', image:'<svg w="14" h="14" viewBox="0 0 14 14"><rect x="2" y="2" w="10" h="10" rx="1" fill="none" stroke="currentColor" stroke-width="1.2"/><circle cx="5" cy="5" r="1.2" fill="currentColor" opacity="0.5"/></svg>' };

  function renderLayers() {
    layersList.innerHTML = '';
    const sorted = [...state.elements].sort((a, b) => b.zIndex - a.zIndex);
    layerCount.textContent = state.elements.length;
    layersEmpty.style.display = state.elements.length ? 'none' : '';
    layersList.style.display = state.elements.length ? '' : 'none';
    sorted.forEach(d => {
      const li = document.createElement('li');
      li.className = 'layer-item' + (d.id === state.selectedId ? ' active' : '') + (d.locked ? ' locked' : '');
      const icon = ICONS[d.type] || ICONS.rectangle;
      const name = d.type === 'text' ? (d.text || 'Text').substring(0, 16) : d.type === 'image' ? 'Image' : d.type.charAt(0).toUpperCase() + d.type.slice(1);
      li.innerHTML = `<span class="layer-icon">${icon}</span><span class="layer-name">${name}</span><div class="layer-actions"><button class="layer-action-btn" data-action="up" title="Bring Fwd">↑</button><button class="layer-action-btn" data-action="down" title="Send Back">↓</button></div>`;
      li.addEventListener('click', e => { if (!e.target.closest('.layer-action-btn')) selectEl(d.id); });
      li.querySelectorAll('.layer-action-btn').forEach(b => b.addEventListener('click', e => { e.stopPropagation(); reorderLayer(d.id, b.dataset.action); }));
      layersList.appendChild(li);
    });
  }

  function reorderLayer(id, dir) { pushHistory(); const s = [...state.elements].sort((a, b) => a.zIndex - b.zIndex); const i = s.findIndex(e => e.id === id); if (i === -1) return; const j = dir === 'up' ? i + 1 : i - 1; if (j < 0 || j >= s.length) return; const t = s[i].zIndex; s[i].zIndex = s[j].zIndex; s[j].zIndex = t; syncDOM(s[i]); syncDOM(s[j]); renderLayers(); updateProps(); saveState(); }

  // ── PROPERTIES ──
  function updateProps() {
    const d = getEl(state.selectedId);
    if (!d) { propsForm.style.display = 'none'; propsEmpty.style.display = ''; return; }
    propsForm.style.display = ''; propsEmpty.style.display = 'none';
    propX.value = d.x; propY.value = d.y; propW.value = d.width; propH.value = d.height;
    propRot.value = d.rotation; propBg.value = d.bg; propBgHex.value = d.bg.toUpperCase();
    propOpacity.value = d.opacity; propOpacityVal.textContent = d.opacity + '%';
    propRadius.value = d.radius >= 9999 ? 200 : d.radius;
    propRadiusVal.textContent = d.radius >= 9999 ? '50%' : d.radius + 'px';
    propZIdx.textContent = d.zIndex;
    propStrokeColor.value = d.strokeColor; propStrokeHex.textContent = d.strokeColor.toUpperCase();
    propStrokeWidth.value = d.strokeWidth;
    propShadowColor.value = d.shadowColor; propShadowBlur.value = d.shadowBlur;
    propShadowX.value = d.shadowX; propShadowY.value = d.shadowY;
    textProps.style.display = d.type === 'text' ? '' : 'none';
    if (d.type === 'text') { propText.value = d.text; propFontSize.value = d.fontSize; propTextColor.value = d.textColor; propTextColorHex.textContent = d.textColor.toUpperCase(); btnBold.classList.toggle('active', d.bold); btnItalic.classList.toggle('active', d.italic); }
    polygonProps.style.display = d.type === 'polygon' ? '' : 'none';
    if (d.type === 'polygon') propSides.value = d.sides;
    lockIconU.style.display = d.locked ? 'none' : ''; lockIconL.style.display = d.locked ? '' : 'none';
    btnLockToggle.classList.toggle('locked', d.locked);
  }

  function bindProps() {
    const numProp = (input, prop, opts = {}) => { input.addEventListener('input', () => { const d = getEl(state.selectedId); if (!d || (d.locked && !opts.force)) return; if (!opts.noHist) pushHistory(); const v = parseInt(input.value) || 0; d[prop] = opts.clamp ? clamp(v, opts.clamp[0], opts.clamp[1]) : v; input.value = d[prop]; syncDOM(d); updateProps(); saveState(); }); };

    numProp(propX, 'x', { clamp: [0, 9999] }); numProp(propY, 'y', { clamp: [0, 9999] });
    numProp(propW, 'width', { clamp: [MIN_SIZE, 9999] }); numProp(propH, 'height', { clamp: [MIN_SIZE, 9999] });
    numProp(propRot, 'rotation'); numProp(propStrokeWidth, 'strokeWidth', { clamp: [0, 20] });
    numProp(propShadowBlur, 'shadowBlur', { clamp: [0, 100], noHist: true });
    numProp(propShadowX, 'shadowX', { noHist: true }); numProp(propShadowY, 'shadowY', { noHist: true });
    numProp(propFontSize, 'fontSize', { clamp: [8, 120] });
    numProp(propSides, 'sides', { clamp: [3, 20] });

    propBg.addEventListener('input', () => { const d = getEl(state.selectedId); if (!d) return; pushHistory(); d.bg = propBg.value; propBgHex.value = propBg.value.toUpperCase(); syncDOM(d); saveState(); });
    propBgHex.addEventListener('change', () => { const d = getEl(state.selectedId); if (!d) return; const h = propBgHex.value.trim(); if (/^#[0-9A-Fa-f]{6}$/.test(h)) { pushHistory(); d.bg = h; propBg.value = h; syncDOM(d); saveState(); } });
    propOpacity.addEventListener('input', () => { const d = getEl(state.selectedId); if (!d) return; d.opacity = parseInt(propOpacity.value); propOpacityVal.textContent = d.opacity + '%'; syncDOM(d); saveState(); });
    propRadius.addEventListener('input', () => { const d = getEl(state.selectedId); if (!d) return; const v = parseInt(propRadius.value); d.radius = v >= 200 ? 9999 : v; propRadiusVal.textContent = d.radius >= 9999 ? '50%' : d.radius + 'px'; syncDOM(d); saveState(); });
    propStrokeColor.addEventListener('input', () => { const d = getEl(state.selectedId); if (!d) return; d.strokeColor = propStrokeColor.value; propStrokeHex.textContent = d.strokeColor.toUpperCase(); syncDOM(d); saveState(); });
    propShadowColor.addEventListener('input', () => { const d = getEl(state.selectedId); if (!d) return; d.shadowColor = propShadowColor.value; syncDOM(d); saveState(); });
    propText.addEventListener('input', () => { const d = getEl(state.selectedId); if (!d || d.type !== 'text') return; d.text = propText.value; syncDOM(d); renderLayers(); saveState(); });
    propTextColor.addEventListener('input', () => { const d = getEl(state.selectedId); if (!d || d.type !== 'text') return; d.textColor = propTextColor.value; propTextColorHex.textContent = propTextColor.value.toUpperCase(); syncDOM(d); saveState(); });

    btnBold.addEventListener('click', () => { const d = getEl(state.selectedId); if (!d || d.type !== 'text') return; pushHistory(); d.bold = !d.bold; syncDOM(d); updateProps(); saveState(); });
    btnItalic.addEventListener('click', () => { const d = getEl(state.selectedId); if (!d || d.type !== 'text') return; pushHistory(); d.italic = !d.italic; syncDOM(d); updateProps(); saveState(); });

    btnLockToggle.addEventListener('click', () => { const d = getEl(state.selectedId); if (!d) return; pushHistory(); d.locked = !d.locked; const div = document.getElementById(d.id); if (div) { div.classList.toggle('locked', d.locked); if (d.locked) removeHandles(div); else createHandles(div); } updateProps(); renderLayers(); saveState(); });

    document.querySelectorAll('.align-btn').forEach(btn => {
      btn.addEventListener('click', () => { const d = getEl(state.selectedId); if (!d || d.locked) return; pushHistory(); const a = btn.dataset.align; const cW = canvas.offsetWidth, cH = canvas.offsetHeight;
        if (a === 'left') d.x = 0; else if (a === 'center-h') d.x = Math.round((cW - d.width) / 2); else if (a === 'right') d.x = cW - d.width; else if (a === 'top') d.y = 0; else if (a === 'center-v') d.y = Math.round((cH - d.height) / 2); else if (a === 'bottom') d.y = cH - d.height;
        syncDOM(d); updateProps(); saveState();
      });
    });
  }

  // ── KEYBOARD ──
  function onKey(e) {
    if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) return;
    if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key === 'z') { e.preventDefault(); undo(); return; }
    if ((e.ctrlKey || e.metaKey) && e.shiftKey && (e.key === 'z' || e.key === 'Z')) { e.preventDefault(); redo(); return; }
    if ((e.ctrlKey || e.metaKey) && e.key === 'd') { e.preventDefault(); duplicateSelected(); return; }
    if ((e.ctrlKey || e.metaKey) && e.key === 'c') { e.preventDefault(); copySelected(); return; }
    if ((e.ctrlKey || e.metaKey) && e.key === 'v') { e.preventDefault(); pasteClipboard(); return; }
    const d = getEl(state.selectedId);
    if ((e.key === 'Delete' || e.key === 'Backspace') && d && !d.locked) { e.preventDefault(); deleteEl(d.id); return; }
    if (d && !d.locked && e.key.startsWith('Arrow')) {
      e.preventDefault(); pushHistory();
      const step = state.snapEnabled ? GRID_SNAP : MOVE_STEP;
      if (e.key === 'ArrowLeft') d.x = clamp(d.x - step, 0, canvas.offsetWidth - d.width);
      if (e.key === 'ArrowRight') d.x = clamp(d.x + step, 0, canvas.offsetWidth - d.width);
      if (e.key === 'ArrowUp') d.y = clamp(d.y - step, 0, canvas.offsetHeight - d.height);
      if (e.key === 'ArrowDown') d.y = clamp(d.y + step, 0, canvas.offsetHeight - d.height);
      syncDOM(d); updateProps(); saveState();
    }
  }

  function deleteEl(id) { pushHistory(); const div = document.getElementById(id); if (div) div.remove(); state.elements = state.elements.filter(e => e.id !== id); if (state.selectedId === id) state.selectedId = null; renderLayers(); updateProps(); updateUndoRedo(); saveState(); }

  function duplicateSelected() { const d = getEl(state.selectedId); if (!d) return; const n = createElement(d.type, { ...deepClone(d), id: undefined, x: d.x + 20, y: d.y + 20, zIndex: nextZ() }); selectEl(n.id); }

  function copySelected() { const d = getEl(state.selectedId); if (d) state.clipboard = deepClone(d); }
  function pasteClipboard() { if (!state.clipboard) return; const n = createElement(state.clipboard.type, { ...deepClone(state.clipboard), id: undefined, x: state.clipboard.x + 30, y: state.clipboard.y + 30, zIndex: nextZ() }); selectEl(n.id); }

  // ── FLIP ──
  function flipH() { const d = getEl(state.selectedId); if (!d || d.locked) return; pushHistory(); d.flipH = !d.flipH; syncDOM(d); saveState(); }
  function flipV() { const d = getEl(state.selectedId); if (!d || d.locked) return; pushHistory(); d.flipV = !d.flipV; syncDOM(d); saveState(); }

  // ── CONTEXT MENU ──
  function onElContextMenu(e) { e.preventDefault(); e.stopPropagation(); selectEl(e.currentTarget.id); showCtxMenu(e.clientX, e.clientY); }

  function showCtxMenu(x, y) { contextMenu.style.display = ''; contextMenu.style.left = x + 'px'; contextMenu.style.top = y + 'px'; }
  function hideCtxMenu() { contextMenu.style.display = 'none'; }

  function bindCtxMenu() {
    document.addEventListener('click', hideCtxMenu);
    contextMenu.querySelectorAll('.ctx-btn').forEach(btn => {
      btn.addEventListener('click', e => { e.stopPropagation(); const a = btn.dataset.action;
        if (a === 'duplicate') duplicateSelected(); else if (a === 'copy') copySelected(); else if (a === 'paste') pasteClipboard();
        else if (a === 'bring-forward') { if (state.selectedId) reorderLayer(state.selectedId, 'up'); }
        else if (a === 'send-backward') { if (state.selectedId) reorderLayer(state.selectedId, 'down'); }
        else if (a === 'flip-h') flipH(); else if (a === 'flip-v') flipV();
        else if (a === 'lock') { const d = getEl(state.selectedId); if (d) { pushHistory(); d.locked = !d.locked; const div = document.getElementById(d.id); if (div) { div.classList.toggle('locked', d.locked); if (d.locked) removeHandles(div); else createHandles(div); } updateProps(); renderLayers(); saveState(); } }
        else if (a === 'delete') { const d = getEl(state.selectedId); if (d && !d.locked) deleteEl(d.id); }
        hideCtxMenu();
      });
    });
  }

  // ── ZOOM & GRID ──
  function setZoom(l) { state.zoom = clamp(l, 25, 300); canvasWrapper.style.transform = `scale(${state.zoom / 100})`; zoomLevel.textContent = state.zoom + '%'; }
  function toggleGrid() { state.gridVisible = !state.gridVisible; canvas.classList.toggle('grid-visible', state.gridVisible); btnGridToggle.classList.toggle('active', state.gridVisible); }
  function toggleSnap() { state.snapEnabled = !state.snapEnabled; btnSnapToggle.classList.toggle('active', state.snapEnabled); }

  // ── IMAGE UPLOAD ──
  function handleImageUpload(e) {
    const file = e.target.files[0]; if (!file) return;
    const reader = new FileReader();
    reader.onload = ev => { const d = createElement('image', { imageSrc: ev.target.result }); selectEl(d.id); };
    reader.readAsDataURL(file);
    imageUpload.value = '';
  }

  // ── PERSISTENCE ──
  function saveState() { try { localStorage.setItem(STORAGE_KEY, JSON.stringify({ elements: state.elements, canvasBg: state.canvasBg, canvasW: canvas.offsetWidth, canvasH: canvas.offsetHeight })); } catch(e) {} }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY); if (!raw) return false;
      const data = JSON.parse(raw); if (!data || !Array.isArray(data.elements)) return false;
      if (data.canvasW) canvas.style.width = data.canvasW + 'px';
      if (data.canvasH) canvas.style.height = data.canvasH + 'px';
      if (data.canvasBg) { state.canvasBg = data.canvasBg; canvas.style.backgroundColor = data.canvasBg; }
      data.elements.forEach(item => createElement(item.type, item, true));
      return data.elements.length > 0;
    } catch(e) { return false; }
  }

  // ── EXPORT ──
  function dlFile(name, content, mime) { const b = new Blob([content], { type: mime }); const u = URL.createObjectURL(b); const a = document.createElement('a'); a.href = u; a.download = name; document.body.appendChild(a); a.click(); document.body.removeChild(a); URL.revokeObjectURL(u); }
  function escHTML(s) { const d = document.createElement('div'); d.textContent = s; return d.innerHTML; }

  function exportJSON() { dlFile('design.json', JSON.stringify(state.elements, null, 2), 'application/json'); }

  function exportHTML() {
    const sorted = [...state.elements].sort((a, b) => a.zIndex - b.zIndex);
    let divs = '';
    sorted.forEach(el => {
      const tr = []; if (el.rotation) tr.push(`rotate(${el.rotation}deg)`); if (el.flipH) tr.push('scaleX(-1)'); if (el.flipV) tr.push('scaleY(-1)');
      const transform = tr.length ? `transform:${tr.join(' ')};` : '';
      const opacity = el.opacity < 100 ? `opacity:${el.opacity/100};` : '';
      const radius = el.radius >= 9999 ? 'border-radius:50%;' : el.radius > 0 ? `border-radius:${el.radius}px;` : '';
      const shadow = el.shadowBlur > 0 ? `filter:drop-shadow(${el.shadowX}px ${el.shadowY}px ${el.shadowBlur}px ${el.shadowColor});` : '';
      const stroke = el.strokeWidth > 0 ? `outline:${el.strokeWidth}px solid ${el.strokeColor};outline-offset:-${el.strokeWidth}px;` : '';
      let content = '', extra = '';
      if (el.type === 'text') { content = escHTML(el.text); extra = `color:${el.textColor};font-family:Inter,sans-serif;font-size:${el.fontSize}px;font-weight:${el.bold?700:400};font-style:${el.italic?'italic':'normal'};padding:10px 14px;word-wrap:break-word;line-height:1.5;`; }
      if (el.type === 'image' && el.imageSrc) content = `<img src="${el.imageSrc}" style="width:100%;height:100%;object-fit:cover;">`;
      if (['triangle','star','polygon'].includes(el.type)) { content = `<div style="width:100%;height:100%;background:${el.bg};clip-path:${getClipPath(el.type,el.sides)};"></div>`; divs += `  <div style="position:absolute;left:${el.x}px;top:${el.y}px;width:${el.width}px;height:${el.height}px;z-index:${el.zIndex};${transform}${opacity}${shadow}">${content}</div>\n`; }
      else divs += `  <div style="position:absolute;left:${el.x}px;top:${el.y}px;width:${el.width}px;height:${el.height}px;background-color:${el.bg};z-index:${el.zIndex};${radius}${transform}${opacity}${shadow}${stroke}${extra}">${content}</div>\n`;
    });
    const html = `<!DOCTYPE html>\n<html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1.0"><title>Exported — DesignFlow</title><link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet"><style>body{margin:0;background:#0e1214;display:flex;justify-content:center;padding:40px;font-family:Inter,sans-serif}.canvas{position:relative;width:${canvas.offsetWidth}px;height:${canvas.offsetHeight}px;background:${state.canvasBg};border-radius:16px}</style></head><body><div class="canvas">\n${divs}</div></body></html>`;
    dlFile('design.html', html, 'text/html');
  }

  function clearAll() { if (!state.elements.length) return; if (!confirm('Remove all elements?')) return; pushHistory(); state.elements.forEach(e => { const div = document.getElementById(e.id); if (div) div.remove(); }); state.elements = []; state.selectedId = null; renderLayers(); updateProps(); updateUndoRedo(); saveState(); }

  // ── CANVAS DIALOG ──
  function setupCanvasDialog() {
    const presetBtns = newCanvasDialog.querySelectorAll('.preset-btn');
    presetBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        presetBtns.forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        canvasWInput.value = btn.dataset.w; canvasHInput.value = btn.dataset.h;
      });
    });

    canvasCreateBtn.addEventListener('click', () => {
      const w = clamp(parseInt(canvasWInput.value) || 1400, 200, 4000);
      const h = clamp(parseInt(canvasHInput.value) || 900, 200, 4000);
      const bg = canvasBgInput.value || '#141f24';
      canvas.style.width = w + 'px'; canvas.style.height = h + 'px';
      canvas.style.backgroundColor = bg; state.canvasBg = bg;
      newCanvasDialog.style.display = 'none';
      toolbar.style.display = ''; appLayout.style.display = '';
      canvas.classList.add('grid-visible');
      saveState();
    });

    // Check if there is saved state — skip dialog if so
    const hasSaved = loadState();
    if (hasSaved) {
      newCanvasDialog.style.display = 'none';
      toolbar.style.display = ''; appLayout.style.display = '';
      canvas.classList.add('grid-visible');
    }
  }

  // ── NEW CANVAS (from toolbar) ──
  function showNewCanvasDialog() {
    if (state.elements.length > 0 && !confirm('Start a new canvas? Current work will be cleared.')) return;
    state.elements.forEach(e => { const div = document.getElementById(e.id); if (div) div.remove(); });
    state.elements = []; state.selectedId = null;
    history.past = []; history.future = [];
    localStorage.removeItem(STORAGE_KEY);
    toolbar.style.display = 'none'; appLayout.style.display = 'none';
    newCanvasDialog.style.display = '';
    renderLayers(); updateProps(); updateUndoRedo();
  }

  // ── POLYGON DIALOG ──
  function showPolyDialog() { polygonSidesInput.value = 5; polygonDialog.style.display = ''; polygonSidesInput.focus(); }
  function hidePolyDialog() { polygonDialog.style.display = 'none'; }

  // ── CANVAS CLICK ──
  canvas.addEventListener('mousedown', e => { if (e.target === canvas || (e.target.classList.contains('shape-inner') && !e.target.closest('.design-element'))) deselectAll(); });
  canvas.addEventListener('contextmenu', e => { if (e.target === canvas) { e.preventDefault(); hideCtxMenu(); } });

  // ── INIT ──
  function init() {
    btnAddRect.addEventListener('click', () => { const d = createElement('rectangle'); selectEl(d.id); });
    btnAddCircle.addEventListener('click', () => { const d = createElement('circle'); selectEl(d.id); });
    btnAddTriangle.addEventListener('click', () => { const d = createElement('triangle'); selectEl(d.id); });
    btnAddStar.addEventListener('click', () => { const d = createElement('star'); selectEl(d.id); });
    btnAddLine.addEventListener('click', () => { const d = createElement('line'); selectEl(d.id); });
    btnAddText.addEventListener('click', () => { const d = createElement('text'); selectEl(d.id); });
    btnAddPolygon.addEventListener('click', showPolyDialog);
    btnAddImage.addEventListener('click', () => imageUpload.click());
    imageUpload.addEventListener('change', handleImageUpload);

    polygonOk.addEventListener('click', () => { const s = clamp(parseInt(polygonSidesInput.value) || 5, 3, 20); hidePolyDialog(); const d = createElement('polygon', { sides: s }); selectEl(d.id); });
    polygonCancel.addEventListener('click', hidePolyDialog);
    polygonDialog.addEventListener('click', e => { if (e.target === polygonDialog) hidePolyDialog(); });

    btnUndo.addEventListener('click', undo); btnRedo.addEventListener('click', redo);
    btnDuplicate.addEventListener('click', duplicateSelected);
    btnFlipH.addEventListener('click', flipH); btnFlipV.addEventListener('click', flipV);
    btnGridToggle.addEventListener('click', toggleGrid);
    btnSnapToggle.addEventListener('click', toggleSnap);
    btnZoomIn.addEventListener('click', () => setZoom(state.zoom + 10));
    btnZoomOut.addEventListener('click', () => setZoom(state.zoom - 10));
    btnZoomReset.addEventListener('click', () => setZoom(100));
    btnExportJSON.addEventListener('click', exportJSON);
    btnExportHTML.addEventListener('click', exportHTML);
    btnClearAll.addEventListener('click', clearAll);
    btnNewCanvas.addEventListener('click', showNewCanvasDialog);

    // Theme toggle
    const btnThemeToggle = $('btn-theme-toggle');
    const themeIconMoon = $('theme-icon-moon');
    const themeIconSun = $('theme-icon-sun');
    const THEME_KEY = 'designflow_theme';

    function applyTheme(theme) {
      if (theme === 'light') {
        document.body.classList.add('light-theme');
        themeIconMoon.style.display = 'none';
        themeIconSun.style.display = '';
      } else {
        document.body.classList.remove('light-theme');
        themeIconMoon.style.display = '';
        themeIconSun.style.display = 'none';
      }
      try { localStorage.setItem(THEME_KEY, theme); } catch(e) {}
    }

    // Restore saved theme
    const savedTheme = localStorage.getItem(THEME_KEY) || 'dark';
    applyTheme(savedTheme);

    btnThemeToggle.addEventListener('click', () => {
      const current = document.body.classList.contains('light-theme') ? 'light' : 'dark';
      applyTheme(current === 'dark' ? 'light' : 'dark');
    });

    bindProps(); bindCtxMenu();
    document.addEventListener('keydown', onKey);
    setupCanvasDialog();
    renderLayers(); updateProps(); updateUndoRedo();
    console.log('%c✦ DesignFlow Editor loaded', 'color: #818cf8; font-weight: bold; font-size: 14px;');
  }

  init();
})();
