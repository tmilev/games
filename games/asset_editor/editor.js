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
    this.color = '#f59e0b';
    this.fileName = 'untitled.png';
    this.isDrawing = false;
    this.undoStack = [];
    this.redoStack = [];

    this.workCanvas = document.createElement('canvas');
    this.workCtx = this.workCanvas.getContext('2d');

    this.initPalette();
    this.bindEvents();
    if (!this.restoreFromLocalStorage()) {
      this.resetCanvas(32, 32, 'untitled.png');
    }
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

  setColor(hex) {
    this.color = hex;
    this.colorPicker.value = hex;
    this.colorHex.textContent = hex;
  }

  setTool(tool) {
    this.tool = tool;
    const buttons = document.querySelectorAll('.tool-btn');
    for (let i = 0; i < buttons.length; i++) {
      buttons[i].classList.toggle('active', buttons[i].dataset.tool === tool);
    }
  }

  resetCanvas(w, h, name) {
    this.width = w;
    this.height = h;
    this.fileName = name;
    this.zoom = Math.max(4, Math.min(24, Math.floor(512 / Math.max(w, h))));
    this.workCanvas.width = w;
    this.workCanvas.height = h;
    this.workCtx.clearRect(0, 0, w, h);
    this.previewCanvas.width = w;
    this.previewCanvas.height = h;
    this.editorCanvas.width = w * this.zoom;
    this.editorCanvas.height = h * this.zoom;
    this.undoStack = [];
    this.redoStack = [];
    this.updateStatus();
    this.render();
  }

  updateStatus() {
    this.statusText.textContent = `${this.width} x ${this.height} • ${this.fileName}`;
  }

  pushUndo() {
    this.undoStack.push(this.workCtx.getImageData(0, 0, this.width, this.height));
    if (this.undoStack.length > 50) {
      this.undoStack.shift();
    }
    this.redoStack = [];
  }

  undo() {
    if (this.undoStack.length === 0) {
      return;
    }
    this.redoStack.push(this.workCtx.getImageData(0, 0, this.width, this.height));
    const prev = this.undoStack.pop();
    this.workCtx.putImageData(prev, 0, 0);
    this.render();
  }

  redo() {
    if (this.redoStack.length === 0) {
      return;
    }
    this.undoStack.push(this.workCtx.getImageData(0, 0, this.width, this.height));
    const next = this.redoStack.pop();
    this.workCtx.putImageData(next, 0, 0);
    this.render();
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
    if (activeTool === 'pencil') {
      this.workCtx.fillStyle = this.color;
      this.workCtx.fillRect(x, y, 1, 1);
    } else if (activeTool === 'eraser') {
      this.workCtx.clearRect(x, y, 1, 1);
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
    const temp = document.createElement('canvas');
    temp.width = this.width;
    temp.height = this.height;
    temp.getContext('2d').drawImage(this.workCanvas, 0, 0);

    const isDownscale = targetW < this.width || targetH < this.height;
    this.resetCanvas(targetW, targetH, this.fileName);
    this.workCtx.imageSmoothingEnabled = isDownscale;
    this.workCtx.drawImage(temp, 0, 0, targetW, targetH);
    this.workCtx.imageSmoothingEnabled = false;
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

  downloadPng() {
    const link = document.createElement('a');
    link.download = this.fileName;
    link.href = this.workCanvas.toDataURL('image/png');
    link.click();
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
    this.ctx.drawImage(this.workCanvas, 0, 0, w, h);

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

    this.previewCtx.clearRect(0, 0, this.width, this.height);
    this.previewCtx.drawImage(this.workCanvas, 0, 0);
  }

  bindEvents() {
    this.colorPicker.addEventListener('input', (e) => {
      this.setColor(e.target.value);
    });

    const toolButtons = document.querySelectorAll('.tool-btn');
    for (let i = 0; i < toolButtons.length; i++) {
      toolButtons[i].addEventListener('click', () => {
        this.setTool(toolButtons[i].dataset.tool);
      });
    }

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
    this.editorCanvas.addEventListener('mousedown', (e) => {
      const { x, y } = this.getPixelCoords(e);
      if (e.button === 2) {
        this.paintAt(x, y, 'eyedropper');
        return;
      }
      this.pushUndo();
      this.isDrawing = true;
      this.paintAt(x, y);
    });

    window.addEventListener('mousemove', (e) => {
      if (!this.isDrawing || this.tool === 'fill' || this.tool === 'eyedropper') {
        return;
      }
      const { x, y } = this.getPixelCoords(e);
      this.paintAt(x, y);
    });

    window.addEventListener('mouseup', () => {
      if (this.isDrawing) {
        this.isDrawing = false;
        this.saveToLocalStorage();
      }
    });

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
