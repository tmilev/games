const DEFAULT_PALETTE = [
  '#000000', '#1e293b', '#475569', '#94a3b8', '#e2e8f0', '#ffffff',
  '#7f1d1d', '#dc2626', '#f97316', '#facc15', '#eab308', '#a16207',
  '#14532d', '#16a34a', '#4ade80', '#0f766e', '#06b6d4', '#38bdf8',
  '#1e3a8a', '#2563eb', '#6366f1', '#7e22ce', '#d946ef', '#f43f5e'
];

class AssetEditor {
  constructor() {
    this.editorCanvas = document.getElementById('editorCanvas');
    this.ctx = this.editorCanvas.getContext('2d');
    this.previewCanvas = document.getElementById('previewCanvas');
    this.previewCtx = this.previewCanvas.getContext('2d');
    this.colorPicker = document.getElementById('colorPicker');
    this.colorHex = document.getElementById('colorHex');
    this.statusText = document.getElementById('statusText');
    this.sizeSelect = document.getElementById('sizeSelect');

    this.width = 32;
    this.height = 32;
    this.zoom = 16;
    this.showGrid = true;
    this.tool = 'pencil';
    this.brushSize = 1;
    this.color = '#f59e0b';
    this.colorHue = 38;
    this.colorSat = 0.96;
    this.colorVal = 0.96;
    this.fileName = 'untitled.png';
    this.isDrawing = false;
    this.undoStack = [];
    this.redoStack = [];

    this.layers = [];
    this.activeLayerIndex = 0;
    this.cropStart = null;
    this.cropCurrent = null;
    this.lassoPoints = [];
    this.lassoSelection = null; // { canvas, x, y, w, h, offsetX, offsetY }
    this.isDraggingLasso = false;
    this.lassoDragStart = null;

    this.initPalette();
    this.initColorWheel();
    this.initColorWheel();
    this.bindEvents();
    if (!this.restoreFromLocalStorage()) {
      this.resetCanvas(32, 32, 'untitled.png');
    }
    this.initCloud();
  }

  initPalette() {
    const paletteEl = document.getElementById('palette');
    for (let i = 0; i < DEFAULT_PALETTE.length; i++) {
      const hex = DEFAULT_PALETTE[i];
      const btn = document.createElement('button');
      btn.className = 'swatch';
      btn.style.background = hex;
      btn.title = hex;
      btn.addEventListener('click', () => {
        this.setColor(hex);
      });
      paletteEl.appendChild(btn);
    }
  }

  initColorWheel() {
    const wheel = document.getElementById('colorWheel');
    if (!wheel) {
      return;
    }
    const ctx = wheel.getContext('2d');
    const size = wheel.width;
    const radius = size / 2;
    const img = ctx.createImageData(size, size);
    const d = img.data;

    const hsvToRgb = (h, s, v) => {
      const c = v * s;
      const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
      const m = v - c;
      let r = 0;
      let g = 0;
      let b = 0;
      if (h < 60) { r = c; g = x; }
      else if (h < 120) { r = x; g = c; }
      else if (h < 180) { g = c; b = x; }
      else if (h < 240) { g = x; b = c; }
      else if (h < 300) { r = x; b = c; }
      else { r = c; b = x; }
      return [
        Math.round((r + m) * 255),
        Math.round((g + m) * 255),
        Math.round((b + m) * 255)
      ];
    };

    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const dx = x - radius;
        const dy = y - radius;
        const dist = Math.hypot(dx, dy);
        const idx = (y * size + x) * 4;
        if (dist <= radius) {
          const hue = ((Math.atan2(dy, dx) * 180) / Math.PI + 360) % 360;
          const sat = dist / radius;
          const [r, g, b] = hsvToRgb(hue, sat, 1);
          d[idx] = r;
          d[idx + 1] = g;
          d[idx + 2] = b;
          d[idx + 3] = 255;
        }
      }
    }
    ctx.putImageData(img, 0, 0);

    let picking = false;
    const pickAt = (e) => {
      const rect = wheel.getBoundingClientRect();
      const px = Math.floor(e.clientX - rect.left);
      const py = Math.floor(e.clientY - rect.top);
      const dx = px - radius;
      const dy = py - radius;
      if (Math.hypot(dx, dy) > radius) {
        return;
      }
      const data = ctx.getImageData(px, py, 1, 1).data;
      if (data[3] > 0) {
        const toHex = (n) => n.toString(16).padStart(2, '0');
        this.setColor(`#${toHex(data[0])}${toHex(data[1])}${toHex(data[2])}`);
      }
    };

    wheel.addEventListener('mousedown', (e) => {
      picking = true;
      pickAt(e);
    });
    window.addEventListener('pointermove', (e) => {
      if (picking) {
        pickAt(e);
      }
    });
    window.addEventListener('mouseup', () => {
      picking = false;
    });

    const colorModeBtn = document.getElementById('colorModeBtn');
    const paletteEl = document.getElementById('palette');
    if (colorModeBtn && paletteEl) {
      colorModeBtn.addEventListener('click', () => {
        const showWheel = wheel.hidden;
        wheel.hidden = !showWheel;
        paletteEl.hidden = showWheel;
        colorModeBtn.textContent = showWheel ? 'Palette' : 'Wheel';
      });
    }
  }

  hsvToHex(h, s, v) {
    const c = v * s;
    const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
    const m = v - c;
    let r = 0;
    let g = 0;
    let b = 0;
    if (h < 60) { r = c; g = x; }
    else if (h < 120) { r = x; g = c; }
    else if (h < 180) { g = c; b = x; }
    else if (h < 240) { g = x; b = c; }
    else if (h < 300) { r = x; b = c; }
    else { r = c; b = x; }
    const toHex = (n) => Math.round((n + m) * 255).toString(16).padStart(2, '0');
    return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
  }

  initColorWheel() {
    this.wheelCanvas = document.getElementById('colorWheelCanvas');
    if (!this.wheelCanvas) {
      return;
    }
    this.wheelCtx = this.wheelCanvas.getContext('2d');
    this.drawColorWheel();

    let pickingWheel = false;
    const pickFromWheel = (e) => {
      const rect = this.wheelCanvas.getBoundingClientRect();
      const cx = rect.width / 2;
      const cy = rect.height / 2;
      const dx = (e.clientX - rect.left) - cx;
      const dy = (e.clientY - rect.top) - cy;
      const dist = Math.hypot(dx, dy);
      const radius = cx;
      const sat = Math.min(1, dist / radius);
      let deg = (Math.atan2(dy, dx) * 180) / Math.PI;
      if (deg < 0) {
        deg += 360;
      }
      this.colorHue = deg;
      this.colorSat = sat;
      this.setColor(this.hsvToHex(this.colorHue, this.colorSat, this.colorVal));
      this.drawColorWheel();
    };

    this.wheelCanvas.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (this.wheelCanvas.setPointerCapture) {
        this.wheelCanvas.setPointerCapture(e.pointerId);
      }
      pickingWheel = true;
      pickFromWheel(e);
    });
    window.addEventListener('pointermove', (e) => {
      if (pickingWheel) {
        pickFromWheel(e);
      }
    });
    const stopWheel = () => {
      pickingWheel = false;
    };
    window.addEventListener('pointerup', stopWheel);
    window.addEventListener('pointercancel', stopWheel);

    const brightnessInput = document.getElementById('brightnessInput');
    const brightnessValue = document.getElementById('brightnessValue');
    if (brightnessInput && brightnessValue) {
      brightnessInput.addEventListener('input', () => {
        const pct = parseInt(brightnessInput.value, 10);
        this.colorVal = pct / 100;
        brightnessValue.textContent = `${pct}%`;
        this.setColor(this.hsvToHex(this.colorHue, this.colorSat, this.colorVal));
        this.drawColorWheel();
      });
    }
  }

  drawColorWheel() {
    if (!this.wheelCanvas || !this.wheelCtx) {
      return;
    }
    const w = this.wheelCanvas.width;
    const h = this.wheelCanvas.height;
    const cx = w / 2;
    const cy = h / 2;
    const radius = cx;
    const img = this.wheelCtx.createImageData(w, h);
    const data = img.data;

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const dx = x - cx;
        const dy = y - cy;
        const dist = Math.hypot(dx, dy);
        const idx = (y * w + x) * 4;
        if (dist > radius) {
          data[idx + 3] = 0;
          continue;
        }
        let deg = (Math.atan2(dy, dx) * 180) / Math.PI;
        if (deg < 0) {
          deg += 360;
        }
        const sat = dist / radius;
        const v = this.colorVal;
        const c = v * sat;
        const xVal = c * (1 - Math.abs(((deg / 60) % 2) - 1));
        const m = v - c;
        let r = 0;
        let g = 0;
        let b = 0;
        if (deg < 60) { r = c; g = xVal; }
        else if (deg < 120) { r = xVal; g = c; }
        else if (deg < 180) { g = c; b = xVal; }
        else if (deg < 240) { g = xVal; b = c; }
        else if (deg < 300) { r = xVal; b = c; }
        else { r = c; b = xVal; }
        data[idx] = Math.round((r + m) * 255);
        data[idx + 1] = Math.round((g + m) * 255);
        data[idx + 2] = Math.round((b + m) * 255);
        data[idx + 3] = 255;
      }
    }
    this.wheelCtx.putImageData(img, 0, 0);

    // Draw indicator ring
    const rad = (this.colorHue * Math.PI) / 180;
    const ix = cx + Math.cos(rad) * this.colorSat * radius;
    const iy = cy + Math.sin(rad) * this.colorSat * radius;
    this.wheelCtx.strokeStyle = this.colorVal > 0.5 ? '#0f172a' : '#f8fafc';
    this.wheelCtx.lineWidth = 2;
    this.wheelCtx.beginPath();
    this.wheelCtx.arc(ix, iy, 5, 0, Math.PI * 2);
    this.wheelCtx.stroke();
  }

  setColor(hex) {
    this.color = hex;
    this.colorPicker.value = hex;
    if (document.activeElement !== this.colorHex) {
      this.colorHex.value = hex;
    }
  }

  setTool(tool) {
    this.tool = tool;
    const buttons = document.querySelectorAll('.tool-btn');
    for (let i = 0; i < buttons.length; i++) {
      buttons[i].classList.toggle('active', buttons[i].dataset.tool === tool);
    }
  }

  get activeLayer() {
    return this.layers[this.activeLayerIndex];
  }

  get workCanvas() {
    return this.activeLayer ? this.activeLayer.canvas : null;
  }

  get workCtx() {
    return this.activeLayer ? this.activeLayer.ctx : null;
  }

  createLayer(name, w, h, opacity = 1, visible = true) {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    return {
      name,
      canvas,
      ctx: canvas.getContext('2d'),
      opacity,
      visible
    };
  }

  addLayer() {
    const layer = this.createLayer(`Layer ${this.layers.length + 1}`, this.width, this.height);
    this.layers.push(layer);
    this.activeLayerIndex = this.layers.length - 1;
    this.renderLayersList();
    this.render();
    this.saveToLocalStorage();
  }

  deleteActiveLayer() {
    if (this.layers.length <= 1) {
      return;
    }
    this.layers.splice(this.activeLayerIndex, 1);
    this.activeLayerIndex = Math.max(0, Math.min(this.activeLayerIndex, this.layers.length - 1));
    this.renderLayersList();
    this.render();
    this.saveToLocalStorage();
  }

  renderLayersList() {
    const list = document.getElementById('layersList');
    const opacityInput = document.getElementById('layerOpacityInput');
    const opacityValue = document.getElementById('layerOpacityValue');
    if (!list) {
      return;
    }
    list.textContent = '';

    for (let i = this.layers.length - 1; i >= 0; i--) {
      const layer = this.layers[i];
      const item = document.createElement('div');
      item.className = 'layer-item' + (i === this.activeLayerIndex ? ' active' : '');

      const visCheck = document.createElement('input');
      visCheck.type = 'checkbox';
      visCheck.checked = layer.visible;
      visCheck.addEventListener('click', (e) => {
        e.stopPropagation();
        layer.visible = visCheck.checked;
        this.render();
        this.saveToLocalStorage();
      });

      const nameSpan = document.createElement('span');
      nameSpan.className = 'layer-name';
      nameSpan.textContent = layer.name;

      const opBadge = document.createElement('span');
      opBadge.className = 'layer-opacity-badge mono';
      opBadge.textContent = `${Math.round(layer.opacity * 100)}%`;

      item.addEventListener('click', () => {
        this.activeLayerIndex = i;
        this.renderLayersList();
      });

      item.appendChild(visCheck);
      item.appendChild(nameSpan);
      item.appendChild(opBadge);
      list.appendChild(item);
    }

    if (this.activeLayer && opacityInput && opacityValue) {
      const pct = Math.round(this.activeLayer.opacity * 100);
      opacityInput.value = pct;
      opacityValue.textContent = `${pct}%`;
    }
  }

  resetCanvas(w, h, name) {
    this.width = w;
    this.height = h;
    this.fileName = name;
    this.zoom = Math.max(4, Math.min(24, Math.floor(512 / Math.max(w, h))));
    this.layers = [this.createLayer('Layer 1', w, h)];
    this.activeLayerIndex = 0;
    this.previewCanvas.width = w;
    this.previewCanvas.height = h;
    this.editorCanvas.width = w * this.zoom;
    this.editorCanvas.height = h * this.zoom;
    this.undoStack = [];
    this.redoStack = [];
    this.updateStatus();
    this.renderLayersList();
    this.render();
  }

  updateStatus() {
    this.statusText.textContent = `${this.width} x ${this.height} • ${this.fileName}`;
  }

  captureSnapshot() {
    return {
      width: this.width,
      height: this.height,
      activeLayerIndex: this.activeLayerIndex,
      layers: this.layers.map((layer) => ({
        name: layer.name,
        opacity: layer.opacity,
        visible: layer.visible,
        imageData: layer.ctx.getImageData(0, 0, this.width, this.height)
      }))
    };
  }

  restoreSnapshot(snap) {
    this.width = snap.width;
    this.height = snap.height;
    this.zoom = Math.max(4, Math.min(24, Math.floor(512 / Math.max(snap.width, snap.height))));
    this.previewCanvas.width = snap.width;
    this.previewCanvas.height = snap.height;
    this.editorCanvas.width = snap.width * this.zoom;
    this.editorCanvas.height = snap.height * this.zoom;
    document.getElementById('widthInput').value = snap.width;
    document.getElementById('heightInput').value = snap.height;

    this.layers = snap.layers.map((saved) => {
      const layer = this.createLayer(saved.name, snap.width, snap.height, saved.opacity, saved.visible);
      layer.ctx.putImageData(saved.imageData, 0, 0);
      return layer;
    });
    this.activeLayerIndex = Math.max(0, Math.min(snap.activeLayerIndex, this.layers.length - 1));
    this.updateStatus();
    this.renderLayersList();
    this.render();
    this.saveToLocalStorage();
  }

  pushUndo() {
    this.undoStack.push(this.captureSnapshot());
    if (this.undoStack.length > 50) {
      this.undoStack.shift();
    }
    this.redoStack = [];
  }

  undo() {
    if (this.undoStack.length === 0) {
      return;
    }
    if (this.lassoSelection) {
      this.workCtx.drawImage(this.lassoSelection.canvas, this.lassoSelection.x, this.lassoSelection.y);
    }
    this.lassoSelection = null;
    this.lassoPoints = [];
    this.isDraggingLasso = false;
    this.redoStack.push(this.captureSnapshot());
    this.restoreSnapshot(this.undoStack.pop());
  }

  redo() {
    if (this.redoStack.length === 0) {
      return;
    }
    this.lassoSelection = null;
    this.lassoPoints = [];
    this.isDraggingLasso = false;
    this.undoStack.push(this.captureSnapshot());
    this.restoreSnapshot(this.redoStack.pop());
  }

  flipHorizontal() {
    this.pushUndo();
    const copy = document.createElement('canvas');
    copy.width = this.width;
    copy.height = this.height;
    copy.getContext('2d').drawImage(this.workCanvas, 0, 0);
    this.workCtx.clearRect(0, 0, this.width, this.height);
    this.workCtx.save();
    this.workCtx.translate(this.width, 0);
    this.workCtx.scale(-1, 1);
    this.workCtx.drawImage(copy, 0, 0);
    this.workCtx.restore();
    this.render();
  }

  getPixelCoords(e) {
    const rect = this.editorCanvas.getBoundingClientRect();
    const x = Math.floor((e.clientX - rect.left) / this.zoom);
    const y = Math.floor((e.clientY - rect.top) / this.zoom);
    return { x, y };
  }

  paintAt(x, y, toolOverride = null) {
    if (x < 0 || y < 0 || x >= this.width || y >= this.height) {
      return;
    }
    const activeTool = toolOverride || this.tool;
    const offset = Math.floor(this.brushSize / 2);
    if (activeTool === 'pencil') {
      this.workCtx.fillStyle = this.color;
      this.workCtx.fillRect(x - offset, y - offset, this.brushSize, this.brushSize);
    } else if (activeTool === 'eraser') {
      this.workCtx.clearRect(x - offset, y - offset, this.brushSize, this.brushSize);
    } else if (activeTool === 'eyedropper') {
      const data = this.workCtx.getImageData(x, y, 1, 1).data;
      if (data[3] > 0) {
        const toHex = (n) => n.toString(16).padStart(2, '0');
        this.setColor(`#${toHex(data[0])}${toHex(data[1])}${toHex(data[2])}`);
      }
      this.setTool('pencil');
    } else if (activeTool === 'fill') {
      this.floodFill(x, y);
    }
    this.render();
  }

  floodFill(startX, startY) {
    const img = this.workCtx.getImageData(0, 0, this.width, this.height);
    const d = img.data;
    const idx = (startY * this.width + startX) * 4;
    const targetR = d[idx];
    const targetG = d[idx + 1];
    const targetB = d[idx + 2];
    const targetA = d[idx + 3];

    const fillR = parseInt(this.color.slice(1, 3), 16);
    const fillG = parseInt(this.color.slice(3, 5), 16);
    const fillB = parseInt(this.color.slice(5, 7), 16);

    if (targetR === fillR && targetG === fillG && targetB === fillB && targetA === 255) {
      return;
    }

    const stack = [[startX, startY]];
    const visited = new Uint8Array(this.width * this.height);
    while (stack.length > 0) {
      const [cx, cy] = stack.pop();
      if (cx < 0 || cy < 0 || cx >= this.width || cy >= this.height) {
        continue;
      }
      const p = cy * this.width + cx;
      if (visited[p]) {
        continue;
      }
      const i = p * 4;
      if (d[i] !== targetR || d[i + 1] !== targetG || d[i + 2] !== targetB || d[i + 3] !== targetA) {
        continue;
      }
      visited[p] = 1;
      d[i] = fillR;
      d[i + 1] = fillG;
      d[i + 2] = fillB;
      d[i + 3] = 255;
      stack.push([cx + 1, cy], [cx - 1, cy], [cx, cy + 1], [cx, cy - 1]);
    }
    this.workCtx.putImageData(img, 0, 0);
  }

  getTargetDimensions() {
    const widthInput = document.getElementById('widthInput');
    const heightInput = document.getElementById('heightInput');
    const w = Math.max(1, Math.min(256, parseInt(widthInput.value, 10) || 32));
    const h = Math.max(1, Math.min(256, parseInt(heightInput.value, 10) || 32));
    widthInput.value = w;
    heightInput.value = h;
    return { w, h };
  }

  resizeCanvas(targetW, targetH) {
    this.pushUndo();
    const isDownscale = targetW < this.width || targetH < this.height;
    const oldLayers = this.layers;
    this.width = targetW;
    this.height = targetH;
    this.zoom = Math.max(4, Math.min(24, Math.floor(512 / Math.max(targetW, targetH))));
    this.previewCanvas.width = targetW;
    this.previewCanvas.height = targetH;
    this.editorCanvas.width = targetW * this.zoom;
    this.editorCanvas.height = targetH * this.zoom;

    this.layers = oldLayers.map((old) => {
      const next = this.createLayer(old.name, targetW, targetH, old.opacity, old.visible);
      next.ctx.imageSmoothingEnabled = isDownscale;
      next.ctx.drawImage(old.canvas, 0, 0, targetW, targetH);
      next.ctx.imageSmoothingEnabled = false;
      return next;
    });

    this.updateStatus();
    this.renderLayersList();
    this.render();
    this.saveToLocalStorage();
  }

  commitLassoSelection() {
    if (!this.lassoSelection) {
      return;
    }
    this.workCtx.drawImage(this.lassoSelection.canvas, this.lassoSelection.x, this.lassoSelection.y);
    this.lassoSelection = null;
    this.render();
    this.saveToLocalStorage();
  }

  extractLassoSelection() {
    if (this.lassoPoints.length < 3) {
      this.lassoPoints = [];
      this.render();
      return;
    }
    let minX = this.width;
    let minY = this.height;
    let maxX = 0;
    let maxY = 0;
    for (let i = 0; i < this.lassoPoints.length; i++) {
      const p = this.lassoPoints[i];
      if (p.x < minX) { minX = p.x; }
      if (p.y < minY) { minY = p.y; }
      if (p.x > maxX) { maxX = p.x; }
      if (p.y > maxY) { maxY = p.y; }
    }
    const w = maxX - minX + 1;
    const h = maxY - minY + 1;
    if (w < 1 || h < 1) {
      this.lassoPoints = [];
      this.render();
      return;
    }

    this.pushUndo();
    const selCanvas = document.createElement('canvas');
    selCanvas.width = w;
    selCanvas.height = h;
    const selCtx = selCanvas.getContext('2d');

    // Clip to polygon and copy pixels from active layer
    selCtx.save();
    selCtx.beginPath();
    selCtx.moveTo(this.lassoPoints[0].x - minX + 0.5, this.lassoPoints[0].y - minY + 0.5);
    for (let i = 1; i < this.lassoPoints.length; i++) {
      selCtx.lineTo(this.lassoPoints[i].x - minX + 0.5, this.lassoPoints[i].y - minY + 0.5);
    }
    selCtx.closePath();
    selCtx.clip();
    selCtx.drawImage(this.workCanvas, minX, minY, w, h, 0, 0, w, h);
    selCtx.restore();

    // Erase selected region from active layer
    this.workCtx.save();
    this.workCtx.beginPath();
    this.workCtx.moveTo(this.lassoPoints[0].x + 0.5, this.lassoPoints[0].y + 0.5);
    for (let i = 1; i < this.lassoPoints.length; i++) {
      this.workCtx.lineTo(this.lassoPoints[i].x + 0.5, this.lassoPoints[i].y + 0.5);
    }
    this.workCtx.closePath();
    this.workCtx.clip();
    this.workCtx.clearRect(minX, minY, w, h);
    this.workCtx.restore();

    this.lassoSelection = { canvas: selCanvas, x: minX, y: minY, w, h };
    this.lassoPoints = [];
    this.render();
  }

  cropToRect(rx, ry, rw, rh) {
    if (rw < 1 || rh < 1) {
      return;
    }
    this.pushUndo();
    const oldLayers = this.layers;
    this.width = rw;
    this.height = rh;
    this.zoom = Math.max(4, Math.min(24, Math.floor(512 / Math.max(rw, rh))));
    this.previewCanvas.width = rw;
    this.previewCanvas.height = rh;
    this.editorCanvas.width = rw * this.zoom;
    this.editorCanvas.height = rh * this.zoom;

    document.getElementById('widthInput').value = rw;
    document.getElementById('heightInput').value = rh;

    this.layers = oldLayers.map((old) => {
      const next = this.createLayer(old.name, rw, rh, old.opacity, old.visible);
      next.ctx.drawImage(old.canvas, rx, ry, rw, rh, 0, 0, rw, rh);
      return next;
    });

    this.updateStatus();
    this.renderLayersList();
    this.render();
    this.saveToLocalStorage();
  }

  saveToLocalStorage() {
    try {
      const payload = {
        width: this.width,
        height: this.height,
        fileName: this.fileName,
        dataUrl: this.workCanvas.toDataURL('image/png')
      };
      localStorage.setItem('drpg_asset_editor_autosave', JSON.stringify(payload));
    } catch (e) {
      // Ignore storage quota errors
    }
  }

  restoreFromLocalStorage() {
    try {
      const raw = localStorage.getItem('drpg_asset_editor_autosave');
      if (!raw) {
        return false;
      }
      const saved = JSON.parse(raw);
      if (!saved || !saved.dataUrl || !saved.width || !saved.height) {
        return false;
      }
      const img = new Image();
      img.onload = () => {
        this.resetCanvas(saved.width, saved.height, saved.fileName || 'untitled.png');
        this.workCtx.drawImage(img, 0, 0);
        this.render();
      };
      img.src = saved.dataUrl;
      return true;
    } catch (e) {
      return false;
    }
  }

  loadFile(file) {
    if (!file) {
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const rescaleCheckbox = document.getElementById('rescaleOnOpenCheckbox');
        const shouldRescale = rescaleCheckbox && rescaleCheckbox.checked;
        if (shouldRescale) {
          const { w, h } = this.getTargetDimensions();
          const isDownscale = w < img.width || h < img.height;
          this.resetCanvas(w, h, file.name);
          this.workCtx.imageSmoothingEnabled = isDownscale;
          this.workCtx.drawImage(img, 0, 0, w, h);
          this.workCtx.imageSmoothingEnabled = false;
        } else {
          this.resetCanvas(img.width, img.height, file.name);
          this.workCtx.drawImage(img, 0, 0);
        }
        this.render();
        this.saveToLocalStorage();
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  }

  exportPngDataUrl() {
    const out = document.createElement('canvas');
    out.width = this.width;
    out.height = this.height;
    const outCtx = out.getContext('2d');
    for (let i = 0; i < this.layers.length; i++) {
      const layer = this.layers[i];
      if (!layer.visible) {
        continue;
      }
      outCtx.globalAlpha = layer.opacity;
      outCtx.drawImage(layer.canvas, 0, 0);
    }
    outCtx.globalAlpha = 1;
    return out.toDataURL('image/png');
  }

  downloadPng() {
    const link = document.createElement('a');
    link.download = this.fileName;
    link.href = this.exportPngDataUrl();
    link.click();
  }

  async initCloud() {
    const rightPanel = document.getElementById('rightPanel');
    const rightPanelToggle = document.getElementById('rightPanelToggle');
    if (rightPanel && rightPanelToggle) {
      if (localStorage.getItem('asset_editor_right_panel_collapsed') === 'true') {
        rightPanel.classList.add('collapsed');
        rightPanelToggle.textContent = '\u00AB';
        rightPanelToggle.title = 'Expand panel';
      }
      rightPanelToggle.addEventListener('click', () => {
        const isCollapsed = rightPanel.classList.toggle('collapsed');
        localStorage.setItem('asset_editor_right_panel_collapsed', String(isCollapsed));
        rightPanelToggle.textContent = isCollapsed ? '\u00AB' : '\u00BB';
        rightPanelToggle.title = isCollapsed ? 'Expand panel' : 'Collapse panel';
      });
    }

    const cloudSaveBtn = document.getElementById('cloudSaveBtn');
    const cloudSaveAsBtn = document.getElementById('cloudSaveAsBtn');
    const cloudSectionTitle = document.getElementById('cloudSectionTitle');
    const cloudList = document.getElementById('cloudList');
    if (!cloudSaveBtn || !cloudList) {
      return;
    }
    try {
      const res = await fetch('/api/session');
      if (!res.ok) {
        return;
      }
      const data = await res.json();
      if (!data.ok) {
        return;
      }
      cloudSaveBtn.hidden = false;
      if (cloudSaveAsBtn) {
        const saveAsBox = document.getElementById('saveAsBox');
        const saveAsInput = document.getElementById('saveAsInput');
        cloudSaveAsBtn.hidden = false;
        const closeSaveAs = () => {
          saveAsBox.hidden = true;
          cloudSaveAsBtn.textContent = 'Save As to Cloud';
          cloudSaveAsBtn.classList.remove('btn-confirm-save');
        };
        const submitSaveAs = () => {
          const newName = saveAsInput.value.trim();
          if (!newName) {
            return;
          }
          this.fileName = newName;
          this.updateStatus();
          closeSaveAs();
          this.saveToCloud();
        };
        cloudSaveAsBtn.addEventListener('click', () => {
          if (!saveAsBox.hidden) {
            submitSaveAs();
            return;
          }
          saveAsBox.hidden = false;
          cloudSaveAsBtn.textContent = 'Confirm Save As';
          cloudSaveAsBtn.classList.add('btn-confirm-save');
          saveAsInput.value = this.fileName;
          saveAsInput.classList.remove('flash');
          void saveAsInput.offsetWidth;
          saveAsInput.classList.add('flash');
          saveAsInput.focus();
          saveAsInput.select();
        });
        saveAsInput.addEventListener('keydown', (e) => {
          if (e.key === 'Enter') {
            submitSaveAs();
          } else if (e.key === 'Escape') {
            closeSaveAs();
          }
        });
      }
      if (cloudSectionTitle) {
        cloudSectionTitle.hidden = false;
      }
      cloudList.hidden = false;
      this.cloudArtworks = [];
      cloudSaveBtn.addEventListener('click', () => this.saveToCloud());
      await this.loadCloudArtworks();
    } catch (err) {
      // Offline / unauthenticated
    }
  }

  loadDataUrl(dataUrl, name) {
    const img = new Image();
    img.onload = () => {
      this.resetCanvas(img.width, img.height, name);
      this.layers[0].ctx.drawImage(img, 0, 0);
      this.render();
    };
    img.src = dataUrl;
  }

  async loadCloudArtworks() {
    const res = await fetch('/api/artworks');
    if (!res.ok) {
      return;
    }
    const data = await res.json();
    if (!data.ok || !Array.isArray(data.artworks)) {
      return;
    }
    data.artworks.sort((a, b) => (a.name || '').localeCompare(b.name || ''));
    this.cloudArtworks = data.artworks;
    this.renderCloudArtworks();
  }

  renderCloudArtworks() {
    const cloudList = document.getElementById('cloudList');
    const filterInput = document.getElementById('cloudFilterInput');
    if (filterInput) {
      filterInput.hidden = false;
    }
    const query = filterInput ? filterInput.value.trim().toLowerCase() : '';
    const artworks = this.cloudArtworks || [];
    cloudList.textContent = '';
    let shownCount = 0;
    for (let i = 0; i < artworks.length; i++) {
      const art = artworks[i];
      const displayName = art.name || 'untitled.png';
      if (query && !displayName.toLowerCase().includes(query)) {
        continue;
      }
      shownCount++;
      const row = document.createElement('div');
      row.className = 'cloud-item';

      const loadBtn = document.createElement('button');
      loadBtn.className = 'btn cloud-load-btn';
      loadBtn.textContent = `${displayName}\u200E`;
      loadBtn.title = `${displayName} (${art.width || '?'}x${art.height || '?'})`;

      let confirming = false;
      loadBtn.addEventListener('click', () => {
        if (confirming) {
          this.deleteFromCloud(art.id);
          return;
        }
        this.loadDataUrl(art.dataUrl, art.name || 'artwork.png');
      });

      const replaceBtn = document.createElement('button');
      replaceBtn.className = 'btn cloud-replace-btn';
      replaceBtn.textContent = '\u{1F504}';
      replaceBtn.title = 'Override another artwork with this one (renames & deletes this extra copy)';
      replaceBtn.addEventListener('click', () => {
        this.openReplaceArtworkPicker(art, row);
      });

      const delBtn = document.createElement('button');
      delBtn.className = 'btn cloud-delete-btn';
      delBtn.textContent = '\u{1F5D1}\u{FE0F}';
      delBtn.title = 'Delete artwork';
      delBtn.addEventListener('click', () => {
        confirming = !confirming;
        if (confirming) {
          loadBtn.textContent = 'Confirm delete?';
          loadBtn.classList.add('btn-danger');
        } else {
          loadBtn.textContent = `${displayName}\u200E`;
          loadBtn.classList.remove('btn-danger');
        }
      });

      row.appendChild(loadBtn);
      row.appendChild(replaceBtn);
      row.appendChild(delBtn);
      cloudList.appendChild(row);
    }
    const cloudSectionTitle = document.getElementById('cloudSectionTitle');
    if (cloudSectionTitle) {
      cloudSectionTitle.textContent = query
        ? `My Artworks (${shownCount} / ${artworks.length})`
        : `My Artworks (${artworks.length})`;
    }
  }

  openReplaceArtworkPicker(sourceArt, anchorRow) {
    const existing = document.getElementById('cloudReplaceBox');
    if (existing) {
      existing.remove();
    }
    const box = document.createElement('div');
    box.id = 'cloudReplaceBox';
    box.className = 'cloud-replace-box';

    const label = document.createElement('div');
    label.className = 'cloud-replace-label';
    label.textContent = `Override which artwork with "${sourceArt.name}"?`;
    box.appendChild(label);

    const searchInput = document.createElement('input');
    searchInput.type = 'text';
    searchInput.className = 'cloud-filter-input';
    searchInput.placeholder = 'Type to search target filename...';
    box.appendChild(searchInput);

    const select = document.createElement('select');
    select.className = 'cloud-replace-select';
    select.size = 5;
    const artworks = this.cloudArtworks || [];
    const populateOptions = (filterText) => {
      const q = (filterText || '').trim().toLowerCase();
      select.textContent = '';
      for (let i = 0; i < artworks.length; i++) {
        const target = artworks[i];
        if (target.id === sourceArt.id) {
          continue;
        }
        const tName = target.name || 'untitled.png';
        if (q && !tName.toLowerCase().includes(q)) {
          continue;
        }
        const opt = document.createElement('option');
        opt.value = target.name || '';
        opt.textContent = tName;
        select.appendChild(opt);
      }
      if (select.options.length > 0) {
        select.selectedIndex = 0;
      }
    };
    populateOptions('');
    box.appendChild(select);

    const btnRow = document.createElement('div');
    btnRow.className = 'cloud-replace-actions';

    const confirmBtn = document.createElement('button');
    confirmBtn.type = 'button';
    confirmBtn.className = 'btn btn-primary';
    confirmBtn.textContent = 'Override';
    const doOverride = async () => {
      if (!select.value) {
        return;
      }
      confirmBtn.disabled = true;
      await this.overrideCloudArtwork(sourceArt, select.value);
      box.remove();
    };
    confirmBtn.addEventListener('click', doOverride);

    searchInput.addEventListener('input', () => populateOptions(searchInput.value));
    searchInput.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        box.remove();
      } else if (e.key === 'Enter') {
        e.preventDefault();
        doOverride();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        select.focus();
      }
    });
    select.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        box.remove();
      } else if (e.key === 'Enter') {
        e.preventDefault();
        doOverride();
      }
    });

    const cancelBtn = document.createElement('button');
    cancelBtn.type = 'button';
    cancelBtn.className = 'btn';
    cancelBtn.textContent = 'Cancel';
    cancelBtn.addEventListener('click', () => box.remove());

    btnRow.appendChild(confirmBtn);
    btnRow.appendChild(cancelBtn);
    box.appendChild(btnRow);
    anchorRow.insertAdjacentElement('afterend', box);
    searchInput.focus();
  }

  async overrideCloudArtwork(sourceArt, targetName) {
    if (!sourceArt || !targetName) {
      return;
    }
    const postRes = await fetch('/api/artworks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: targetName,
        dataUrl: sourceArt.dataUrl,
        width: sourceArt.width || this.width,
        height: sourceArt.height || this.height
      })
    });
    if (!postRes.ok) {
      return;
    }
    if (sourceArt.id) {
      await fetch('/api/artworks', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: sourceArt.id })
      });
    }
    await this.loadCloudArtworks();
  }

  async deleteFromCloud(id) {
    if (!id) {
      return;
    }
    const res = await fetch('/api/artworks', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id })
    });
    if (res.ok) {
      await this.loadCloudArtworks();
    }
  }

  async saveToCloud() {
    const res = await fetch('/api/artworks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: this.fileName,
        dataUrl: this.exportPngDataUrl(),
        width: this.width,
        height: this.height
      })
    });
    if (res.ok) {
      await this.loadCloudArtworks();
    }
  }

  render() {
    const w = this.editorCanvas.width;
    const h = this.editorCanvas.height;
    this.ctx.clearRect(0, 0, w, h);

    // Checkerboard background
    const half = Math.max(4, Math.floor(this.zoom / 2));
    for (let y = 0; y < h; y += half) {
      for (let x = 0; x < w; x += half) {
        const even = ((x / half) + (y / half)) % 2 === 0;
        this.ctx.fillStyle = even ? '#1e293b' : '#0f172a';
        this.ctx.fillRect(x, y, half, half);
      }
    }

    this.ctx.imageSmoothingEnabled = false;
    this.previewCtx.clearRect(0, 0, this.width, this.height);
    for (let i = 0; i < this.layers.length; i++) {
      const layer = this.layers[i];
      if (!layer.visible) {
        continue;
      }
      this.ctx.globalAlpha = layer.opacity;
      this.ctx.drawImage(layer.canvas, 0, 0, w, h);
      this.previewCtx.globalAlpha = layer.opacity;
      this.previewCtx.drawImage(layer.canvas, 0, 0);
    }
    this.ctx.globalAlpha = 1;
    this.previewCtx.globalAlpha = 1;

    if (this.showGrid && this.zoom >= 6) {
      this.ctx.strokeStyle = 'rgba(148, 163, 184, 0.2)';
      this.ctx.lineWidth = 1;
      this.ctx.beginPath();
      for (let x = 0; x <= this.width; x++) {
        this.ctx.moveTo(x * this.zoom + 0.5, 0);
        this.ctx.lineTo(x * this.zoom + 0.5, h);
      }
      for (let y = 0; y <= this.height; y++) {
        this.ctx.moveTo(0, y * this.zoom + 0.5);
        this.ctx.lineTo(w, y * this.zoom + 0.5);
      }
      this.ctx.stroke();
    }

    if (this.cropStart && this.cropCurrent) {
      const cx = Math.min(this.cropStart.x, this.cropCurrent.x);
      const cy = Math.min(this.cropStart.y, this.cropCurrent.y);
      const cw = Math.abs(this.cropCurrent.x - this.cropStart.x) + 1;
      const ch = Math.abs(this.cropCurrent.y - this.cropStart.y) + 1;
      this.ctx.save();
      this.ctx.strokeStyle = '#38bdf8';
      this.ctx.lineWidth = 2;
      this.ctx.setLineDash([4, 4]);
      this.ctx.strokeRect(cx * this.zoom + 1, cy * this.zoom + 1, cw * this.zoom - 2, ch * this.zoom - 2);
      this.ctx.restore();
    }

    if (this.lassoPoints.length > 1) {
      this.ctx.save();
      this.ctx.strokeStyle = '#facc15';
      this.ctx.lineWidth = 2;
      this.ctx.setLineDash([4, 4]);
      this.ctx.beginPath();
      this.ctx.moveTo((this.lassoPoints[0].x + 0.5) * this.zoom, (this.lassoPoints[0].y + 0.5) * this.zoom);
      for (let i = 1; i < this.lassoPoints.length; i++) {
        this.ctx.lineTo((this.lassoPoints[i].x + 0.5) * this.zoom, (this.lassoPoints[i].y + 0.5) * this.zoom);
      }
      this.ctx.closePath();
      this.ctx.stroke();
      this.ctx.restore();
    }

    if (this.lassoSelection) {
      const sel = this.lassoSelection;
      this.ctx.save();
      this.ctx.imageSmoothingEnabled = false;
      this.ctx.drawImage(sel.canvas, sel.x * this.zoom, sel.y * this.zoom, sel.w * this.zoom, sel.h * this.zoom);
      this.ctx.strokeStyle = '#38bdf8';
      this.ctx.lineWidth = 2;
      this.ctx.setLineDash([4, 4]);
      this.ctx.strokeRect(sel.x * this.zoom + 1, sel.y * this.zoom + 1, sel.w * this.zoom - 2, sel.h * this.zoom - 2);
      this.ctx.restore();
    }
  }

  bindEvents() {
    this.colorPicker.addEventListener('input', (e) => {
      this.setColor(e.target.value);
    });
    const cloudFilterInput = document.getElementById('cloudFilterInput');
    if (cloudFilterInput) {
      cloudFilterInput.addEventListener('input', () => {
        this.renderCloudArtworks();
      });
    }
    this.colorHex.addEventListener('input', (e) => {
      let raw = e.target.value.trim();
      if (!raw.startsWith('#')) {
        raw = '#' + raw;
      }
      if (/^#[0-9a-fA-F]{6}$/.test(raw)) {
        this.setColor(raw.toLowerCase());
      }
    });
    this.colorHex.addEventListener('change', (e) => {
      let raw = e.target.value.trim();
      if (!raw.startsWith('#')) {
        raw = '#' + raw;
      }
      if (/^#[0-9a-fA-F]{3}$/.test(raw)) {
        raw = '#' + raw[1] + raw[1] + raw[2] + raw[2] + raw[3] + raw[3];
      }
      if (/^#[0-9a-fA-F]{6}$/.test(raw)) {
        this.colorHex.value = raw.toLowerCase();
        this.setColor(raw.toLowerCase());
      } else {
        this.colorHex.value = this.color;
      }
    });

    const toolButtons = document.querySelectorAll('.tool-btn');
    for (let i = 0; i < toolButtons.length; i++) {
      toolButtons[i].addEventListener('click', () => {
        this.setTool(toolButtons[i].dataset.tool);
      });
    }

    document.getElementById('brushSizeInput').addEventListener('input', (e) => {
      this.brushSize = parseInt(e.target.value, 10) || 1;
      document.getElementById('brushSizeValue').textContent = `${this.brushSize}px`;
    });

    document.getElementById('addLayerBtn').addEventListener('click', () => this.addLayer());
    document.getElementById('deleteLayerBtn').addEventListener('click', () => this.deleteActiveLayer());
    document.getElementById('layerOpacityInput').addEventListener('input', (e) => {
      if (!this.activeLayer) {
        return;
      }
      const pct = parseInt(e.target.value, 10);
      this.activeLayer.opacity = pct / 100;
      document.getElementById('layerOpacityValue').textContent = `${pct}%`;
      this.renderLayersList();
      this.render();
      this.saveToLocalStorage();
    });

    document.getElementById('undoBtn').addEventListener('click', () => this.undo());
    document.getElementById('redoBtn').addEventListener('click', () => this.redo());
    document.getElementById('flipBtn').addEventListener('click', () => this.flipHorizontal());
    document.getElementById('gridBtn').addEventListener('click', (e) => {
      this.showGrid = !this.showGrid;
      e.target.classList.toggle('active', this.showGrid);
      this.render();
    });

    const widthInput = document.getElementById('widthInput');
    const heightInput = document.getElementById('heightInput');

    this.sizeSelect.addEventListener('change', () => {
      const s = parseInt(this.sizeSelect.value, 10);
      widthInput.value = s;
      heightInput.value = s;
    });

    document.getElementById('newBtn').addEventListener('click', () => {
      const { w, h } = this.getTargetDimensions();
      this.resetCanvas(w, h, 'untitled.png');
      this.saveToLocalStorage();
    });

    document.getElementById('resizeBtn').addEventListener('click', () => {
      const { w, h } = this.getTargetDimensions();
      this.resizeCanvas(w, h);
    });

    document.getElementById('fileInput').addEventListener('change', (e) => {
      this.loadFile(e.target.files[0]);
    });

    document.getElementById('saveBtn').addEventListener('click', () => this.downloadPng());

    const dropZone = document.getElementById('dropZone');
    dropZone.addEventListener('dragover', (e) => e.preventDefault());
    dropZone.addEventListener('drop', (e) => {
      e.preventDefault();
      if (e.dataTransfer.files.length > 0) {
        this.loadFile(e.dataTransfer.files[0]);
      }
    });

    this.editorCanvas.addEventListener('contextmenu', (e) => e.preventDefault());
    this.editorCanvas.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'mouse') {
        e.preventDefault();
      }
      if (this.editorCanvas.setPointerCapture) {
        this.editorCanvas.setPointerCapture(e.pointerId);
      }
      const { x, y } = this.getPixelCoords(e);
      if (e.button === 2) {
        this.paintAt(x, y, 'eyedropper');
        return;
      }
      if (this.tool === 'lasso') {
        if (this.lassoSelection) {
          const sel = this.lassoSelection;
          if (x >= sel.x && x < sel.x + sel.w && y >= sel.y && y < sel.y + sel.h) {
            this.isDraggingLasso = true;
            this.lassoDragStart = { x: x - sel.x, y: y - sel.y };
            return;
          }
          this.commitLassoSelection();
        }
        this.lassoPoints = [{ x, y }];
        this.render();
        return;
      }
      if (this.tool === 'crop') {
        this.cropStart = { x, y };
        this.cropCurrent = { x, y };
        this.render();
        return;
      }
      this.pushUndo();
      this.isDrawing = true;
      this.paintAt(x, y);
    });

    window.addEventListener('pointermove', (e) => {
      if (this.tool === 'lasso') {
        const { x, y } = this.getPixelCoords(e);
        if (this.isDraggingLasso && this.lassoSelection) {
          this.lassoSelection.x = x - this.lassoDragStart.x;
          this.lassoSelection.y = y - this.lassoDragStart.y;
          this.render();
          return;
        }
        if (this.lassoPoints.length > 0) {
          this.lassoPoints.push({ x, y });
          this.render();
          return;
        }
      }
      if (this.tool === 'crop' && this.cropStart) {
        const { x, y } = this.getPixelCoords(e);
        this.cropCurrent = { x, y };
        this.render();
        return;
      }
      if (!this.isDrawing || this.tool === 'fill' || this.tool === 'eyedropper') {
        return;
      }
      const { x, y } = this.getPixelCoords(e);
      this.paintAt(x, y);
    });

    const handlePointerUp = () => {
      if (this.tool === 'lasso') {
        if (this.isDraggingLasso) {
          this.isDraggingLasso = false;
          this.render();
          return;
        }
        if (this.lassoPoints.length > 0) {
          this.extractLassoSelection();
          return;
        }
      }
      if (this.tool === 'crop' && this.cropStart && this.cropCurrent) {
        const cx = Math.min(this.cropStart.x, this.cropCurrent.x);
        const cy = Math.min(this.cropStart.y, this.cropCurrent.y);
        const cw = Math.abs(this.cropCurrent.x - this.cropStart.x) + 1;
        const ch = Math.abs(this.cropCurrent.y - this.cropStart.y) + 1;
        this.cropStart = null;
        this.cropCurrent = null;
        this.cropToRect(cx, cy, cw, ch);
        return;
      }
      if (this.isDrawing) {
        this.isDrawing = false;
        this.saveToLocalStorage();
      }
    };
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerUp);

    window.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) {
          this.redo();
        } else {
          this.undo();
        }
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        this.redo();
      } else if (e.key.toLowerCase() === 'b') {
        this.setTool('pencil');
      } else if (e.key.toLowerCase() === 'e') {
        this.setTool('eraser');
      } else if (e.key.toLowerCase() === 'g') {
        this.setTool('fill');
      } else if (e.key.toLowerCase() === 'i') {
        this.setTool('eyedropper');
      }
    });
  }
}

new AssetEditor();
