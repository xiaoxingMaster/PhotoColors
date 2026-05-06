const fileInput = document.getElementById('fileInput');
const uploadBox = document.getElementById('uploadBox');
const uploadPreview = document.getElementById('uploadPreview');
const uploadMeta = document.getElementById('uploadMeta');
const mainImage = document.getElementById('mainImage');
const photoFrame = document.getElementById('photoFrame');
const paletteGrid = document.getElementById('paletteGrid');
const poster = document.getElementById('poster');
const canvas = document.getElementById('workCanvas');
const titleInput = document.getElementById('titleInput');
const posterTitle = document.getElementById('posterTitle');
const radiusInput = document.getElementById('radiusInput');
const blurInput = document.getElementById('blurInput');
const cardSizeInput = document.getElementById('cardSizeInput');
const resetCardBtn = document.getElementById('resetCardBtn');
const paletteCard = document.getElementById('paletteCard');
const copyToast = document.getElementById('copyToast');
const downloadBtn = document.getElementById('downloadBtn');
const randomBtn = document.getElementById('randomBtn');
const bgButtons = document.querySelectorAll('[data-bg]');
const bgStyleButtons = document.querySelectorAll('[data-bg-style]');
const layoutButtons = document.querySelectorAll('[data-layout]');

let imageObjectUrl = '';
let extractedColors = [];
let bgMode = 'auto';
let bgStyle = 'aurora';
let layoutMode = 'balanced';
let cardScale = .72;
let dragCurrent = { x: 0, y: 0 };
let dragTarget = { x: 0, y: 0 };
let dragVelocity = { x: 0, y: 0 };
let isDraggingCard = false;
let lastPointer = { x: 0, y: 0 };
let dragRafStarted = false;

titleInput.addEventListener('input', () => posterTitle.textContent = titleInput.value || 'PhotoColors');
radiusInput.addEventListener('input', () => document.documentElement.style.setProperty('--radius', `${radiusInput.value}px`));
blurInput.addEventListener('input', () => document.documentElement.style.setProperty('--blur', `${blurInput.value}px`));
cardSizeInput?.addEventListener('input', () => {
  cardScale = Number(cardSizeInput.value) / 100;
  document.documentElement.style.setProperty('--card-scale', cardScale);
  clampDragTarget();
});
resetCardBtn?.addEventListener('click', () => {
  dragTarget.x = 0; dragTarget.y = 0;
  dragVelocity.x = 0; dragVelocity.y = 0;
});
document.documentElement.style.setProperty('--card-scale', cardScale);

bgButtons.forEach(btn => btn.addEventListener('click', () => {
  bgButtons.forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  bgMode = btn.dataset.bg;
  updateBackground();
}));

bgStyleButtons.forEach(btn => btn.addEventListener('click', () => {
  bgStyleButtons.forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  bgStyle = btn.dataset.bgStyle;
  document.body.dataset.bgStyle = bgStyle;
  updateBackground();
}));
document.body.dataset.bgStyle = bgStyle;

layoutButtons.forEach(btn => btn.addEventListener('click', () => {
  layoutButtons.forEach(b => b.classList.remove('active'));
  btn.classList.add('active');

  layoutMode = btn.dataset.layout || 'balanced';
  applyLayoutPreset(layoutMode, false);
}));
applyLayoutPreset(layoutMode, true);
updateBackground();


function applyLayoutPreset(mode = 'balanced', immediate = false) {
  poster.dataset.layout = mode;
  document.body.dataset.layout = mode;

  const presets = {
    balanced: { scale: 72, x: 0, y: 0 },
    focus: { scale: 64, x: 0, y: 0 },
    compact: { scale: 76, x: 0, y: 0 },
    ai: { scale: 68, x: 0, y: 0 }
  };

  const preset = presets[mode] || presets.balanced;
  cardScale = preset.scale / 100;

  if (cardSizeInput) cardSizeInput.value = String(preset.scale);
  document.documentElement.style.setProperty('--card-scale', cardScale);

  if (mode === 'ai') {
    requestAnimationFrame(() => applyAiLayout(immediate));
    return;
  }

  dragTarget.x = preset.x;
  dragTarget.y = preset.y;
  dragVelocity.x = 0;
  dragVelocity.y = 0;

  if (immediate) {
    dragCurrent.x = preset.x;
    dragCurrent.y = preset.y;
    applyCardTransform();
  }

  requestAnimationFrame(() => {
    clampDragTarget();
    if (immediate) applyCardTransform();
  });
}

fileInput.addEventListener('change', async (e) => {
  await handleImageFile(e.target.files?.[0]);
});

async function handleImageFile(file) {
  if (!file) return;

  if (!file.type.startsWith('image/')) {
    showCopyToast('请上传图片文件');
    return;
  }

  if (imageObjectUrl) URL.revokeObjectURL(imageObjectUrl);
  imageObjectUrl = URL.createObjectURL(file);

  mainImage.src = imageObjectUrl;
  if (uploadPreview) uploadPreview.src = imageObjectUrl;

  await waitImage(mainImage);
  photoFrame.classList.remove('empty');

  uploadBox?.classList.add('has-image');
  uploadBox?.classList.remove('drag-over');

  if (uploadMeta) {
    const size = `${mainImage.naturalWidth} × ${mainImage.naturalHeight}`;
    const name = file.name || 'Pasted image';
    uploadMeta.textContent = `${name} · ${size}`;
  }

  extractedColors = extractPalette(mainImage, 6);
  renderPalette(extractedColors);

  if (layoutMode === 'ai') applyAiLayout(false);
  else resetCardPosition(false);

  updateBackground();
}


// 拖拽上传
['dragenter', 'dragover'].forEach(type => {
  uploadBox?.addEventListener(type, (e) => {
    e.preventDefault();
    e.stopPropagation();
    uploadBox.classList.add('drag-over');
  });
});

['dragleave', 'drop'].forEach(type => {
  uploadBox?.addEventListener(type, (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (type === 'dragleave' && uploadBox.contains(e.relatedTarget)) return;
    uploadBox.classList.remove('drag-over');
  });
});

uploadBox?.addEventListener('drop', async (e) => {
  const file = [...(e.dataTransfer?.files || [])].find(f => f.type.startsWith('image/'));
  if (!file) {
    showCopyToast('没有检测到图片文件');
    return;
  }
  await handleImageFile(file);
});

// 粘贴上传：复制图片后，在页面任意位置按 Cmd/Ctrl + V
window.addEventListener('paste', async (e) => {
  const items = [...(e.clipboardData?.items || [])];
  const imageItem = items.find(item => item.type.startsWith('image/'));
  if (!imageItem) return;

  const blob = imageItem.getAsFile();
  if (!blob) return;

  const pastedFile = new File([blob], `pasted-${Date.now()}.png`, { type: blob.type || 'image/png' });
  await handleImageFile(pastedFile);
  showCopyToast('已粘贴图片');
});

randomBtn.addEventListener('click', () => {
  if (!mainImage.src) return;
  extractedColors = extractPalette(mainImage, 6, true);
  renderPalette(extractedColors);
  updateBackground();
});

downloadBtn.addEventListener('click', async () => {
  if (!mainImage.src) return alert('请先上传图片');
  const output = await renderPosterToCanvas();
  const a = document.createElement('a');
  a.download = 'photocolors-poster.png';
  a.href = output.toDataURL('image/png');
  a.click();
});

function waitImage(img) {
  return new Promise((resolve, reject) => {
    if (img.complete && img.naturalWidth) resolve();
    img.onload = resolve;
    img.onerror = reject;
  });
}

function extractPalette(img, count = 6, shuffle = false) {
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const size = 180;
  const ratio = img.naturalWidth / img.naturalHeight;
  canvas.width = ratio >= 1 ? size : Math.round(size * ratio);
  canvas.height = ratio >= 1 ? Math.round(size / ratio) : size;
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
  const buckets = new Map();

  for (let i = 0; i < data.length; i += 4 * (shuffle ? 2 : 1)) {
    const a = data[i + 3];
    if (a < 180) continue;
    let r = data[i], g = data[i+1], b = data[i+2];
    const max = Math.max(r,g,b), min = Math.min(r,g,b);
    const sat = max === 0 ? 0 : (max - min) / max;
    const light = (max + min) / 510;
    if (light > .96 || light < .04) continue;
    r = Math.round(r / 16) * 16;
    g = Math.round(g / 16) * 16;
    b = Math.round(b / 16) * 16;
    const key = `${r},${g},${b}`;
    const score = 1 + sat * 1.4 + (1 - Math.abs(light - .55)) * .8;
    buckets.set(key, (buckets.get(key) || 0) + score);
  }

  let sorted = [...buckets.entries()]
    .sort((a,b) => b[1] - a[1])
    .map(([key]) => key.split(',').map(Number));
  if (shuffle) sorted = sorted.sort(() => Math.random() - .5);

  const picked = [];
  for (const rgb of sorted) {
    if (picked.every(p => colorDistance(p, rgb) > 62)) picked.push(rgb);
    if (picked.length >= count) break;
  }
  while (picked.length < count) picked.push([208,208,200]);

  return picked.map(rgb => rgbToHex(...softenIfNeeded(rgb)));
}

function softenIfNeeded([r,g,b]) {
  const max = Math.max(r,g,b), min = Math.min(r,g,b);
  const light = (max + min) / 510;
  if (light > .9) return [224,224,224];
  return [r,g,b];
}

function colorDistance(a, b) {
  return Math.hypot(a[0]-b[0], a[1]-b[1], a[2]-b[2]);
}

function rgbToHex(r,g,b) {
  return '#' + [r,g,b].map(v => Math.max(0, Math.min(255, v)).toString(16).padStart(2, '0')).join('').toUpperCase();
}

function hexToRgb(hex) {
  const clean = hex.replace('#','');
  return [parseInt(clean.slice(0,2),16), parseInt(clean.slice(2,4),16), parseInt(clean.slice(4,6),16)];
}

function renderPalette(colors) {
  paletteGrid.innerHTML = colors.map(c => `
    <button class="colorItem" type="button" data-color="${c}" aria-label="复制色值 ${c}" title="点击复制 ${c}">
      <div class="swatch" style="background:${c}"></div>
      <div class="hexText">${c}</div>
    </button>`).join('');
}

async function copyColor(color, item) {
  const ok = await copyText(color);
  showCopyToast(ok ? `已复制 ${color}` : `复制失败，请手动复制 ${color}`);

  if (item) {
    item.classList.remove('copied');
    void item.offsetWidth;
    item.classList.add('copied');
  }
}

async function copyText(text) {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }

    const input = document.createElement('textarea');
    input.value = text;
    input.readOnly = true;
    input.style.position = 'fixed';
    input.style.top = '0';
    input.style.left = '0';
    input.style.width = '1px';
    input.style.height = '1px';
    input.style.opacity = '0';
    input.style.pointerEvents = 'none';
    document.body.appendChild(input);
    input.focus();
    input.select();
    input.setSelectionRange(0, input.value.length);

    let ok = false;
    try {
      ok = document.execCommand('copy');
    } finally {
      document.body.removeChild(input);
    }
    return ok;
  } catch (err) {
    console.warn('Copy failed:', err);
    return false;
  }
}

let copyToastTimer = null;
function showCopyToast(text) {
  if (!copyToast) return;
  copyToast.textContent = text;
  copyToast.classList.add('show');
  clearTimeout(copyToastTimer);
  copyToastTimer = setTimeout(() => copyToast.classList.remove('show'), 1350);
}

function updateBackground() {
  const fallback = ['#9C806E', '#C7B49D', '#6B7770', '#E9D8C7', '#343434', '#F4EFE8'];
  const colors = extractedColors.length ? extractedColors : fallback;

  let color = colors[0];
  if (bgMode === 'dark') color = '#54514E';
  if (bgMode === 'soft') color = mix(colors[0], '#FFFFFF', .42);
  if (bgMode === 'auto') color = mix(colors[0], '#202020', .22);

  const a = mix(colors[0], '#FFFFFF', bgStyle === 'dark' ? .06 : .30);
  const b = mix(colors[1] || colors[0], '#FFFFFF', bgStyle === 'dark' ? .10 : .36);
  const c = mix(colors[2] || colors[0], '#111111', bgStyle === 'dark' ? .42 : .22);
  const d = mix(colors[3] || color, '#FFFFFF', bgStyle === 'dark' ? .08 : .46);
  const e = mix(colors[4] || color, '#111111', bgStyle === 'dark' ? .50 : .30);

  const page = bgStyle === 'dark'
    ? mix(color, '#080A0E', .72)
    : bgStyle === 'clean'
      ? mix(color, '#F6F3ED', .82)
      : mix(color, '#EEE8DD', .58);

  poster.style.setProperty('--poster-bg', color);
  poster.style.background = color;

  document.body.dataset.bgStyle = bgStyle;
  document.documentElement.style.setProperty('--ambient-a', a);
  document.documentElement.style.setProperty('--ambient-b', b);
  document.documentElement.style.setProperty('--ambient-c', c);
  document.documentElement.style.setProperty('--ambient-d', d);
  document.documentElement.style.setProperty('--ambient-e', e);
  document.documentElement.style.setProperty('--page-bg', page);
  document.documentElement.style.setProperty('--page-bg-deep', mix(color, bgStyle === 'dark' ? '#000000' : '#1B1B1B', .36));
  document.documentElement.style.setProperty('--preview-glow-a', a);
  document.documentElement.style.setProperty('--preview-glow-b', b);
}

function mix(hex1, hex2, amount) {
  const a = hexToRgb(hex1), b = hexToRgb(hex2);
  const rgb = a.map((v,i) => Math.round(v * (1 - amount) + b[i] * amount));
  return rgbToHex(...rgb);
}


function resetCardPosition(immediate = true) {
  dragTarget.x = 0;
  dragTarget.y = 0;
  dragVelocity.x = 0;
  dragVelocity.y = 0;
  if (immediate) {
    dragCurrent.x = 0;
    dragCurrent.y = 0;
    applyCardTransform();
  }
}

function getDragBounds() {
  const frameW = photoFrame.clientWidth || 624;
  const frameH = photoFrame.clientHeight || 760;
  const safe = 18;

  const rawW = paletteCard.offsetWidth || (frameW - safe * 2);
  const rawH = paletteCard.offsetHeight || 250;
  const cardW = rawW * cardScale;
  const cardH = rawH * cardScale;

  // 以色卡默认“水平居中、底部 18px”为基准。
  // x: 允许左右拖到视觉边缘距图片区域 18px。
  // y: 允许上边距/下边距都严格保持 18px。
  const maxX = Math.max(0, (frameW - cardW) / 2 - safe);
  const minY = Math.min(0, safe * 2 + cardH - frameH);
  const maxY = 0;

  return { frameW, frameH, cardW, cardH, safe, minX: -maxX, maxX, minY, maxY };
}

function clampDragTarget() {
  if (!photoFrame || !paletteCard) return;
  const b = getDragBounds();
  dragTarget.x = Math.max(b.minX, Math.min(b.maxX, dragTarget.x));
  dragTarget.y = Math.max(b.minY, Math.min(b.maxY, dragTarget.y));
}

function applyCardTransform() {
  paletteCard?.style.setProperty('--card-x', `${dragCurrent.x.toFixed(2)}px`);
  paletteCard?.style.setProperty('--card-y', `${dragCurrent.y.toFixed(2)}px`);
}

function startCardAnimator() {
  if (dragRafStarted) return;
  dragRafStarted = true;
  const stiffness = 0.145;
  const damping = 0.745;
  const rest = 0.015;

  const tick = () => {
    const dx = dragTarget.x - dragCurrent.x;
    const dy = dragTarget.y - dragCurrent.y;
    dragVelocity.x += dx * stiffness;
    dragVelocity.y += dy * stiffness;
    dragVelocity.x *= damping;
    dragVelocity.y *= damping;
    dragCurrent.x += dragVelocity.x;
    dragCurrent.y += dragVelocity.y;

    if (Math.abs(dx) < rest && Math.abs(dy) < rest && Math.abs(dragVelocity.x) < rest && Math.abs(dragVelocity.y) < rest) {
      dragCurrent.x = dragTarget.x;
      dragCurrent.y = dragTarget.y;
      dragVelocity.x = 0;
      dragVelocity.y = 0;
    }
    applyCardTransform();
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}



function applyAiLayout(immediate = false) {
  if (!mainImage.src || photoFrame.classList.contains('empty')) {
    dragTarget.x = 0;
    dragTarget.y = 0;
    if (immediate) {
      dragCurrent.x = 0;
      dragCurrent.y = 0;
      applyCardTransform();
    }
    return;
  }

  const best = findBestCardPosition();
  dragTarget.x = best.x;
  dragTarget.y = best.y;
  dragVelocity.x = 0;
  dragVelocity.y = 0;
  clampDragTarget();

  if (immediate) {
    dragCurrent.x = dragTarget.x;
    dragCurrent.y = dragTarget.y;
    applyCardTransform();
  }

  paletteCard?.classList.add('ai-placed');
  clearTimeout(applyAiLayout._timer);
  applyAiLayout._timer = setTimeout(() => paletteCard?.classList.remove('ai-placed'), 760);
}

function findBestCardPosition() {
  const b = getDragBounds();

  // 候选点：下中、下左、下右、中左、中右、上中
  const candidates = [
    { x: 0, y: b.maxY, name: 'bottom-center' },
    { x: b.minX, y: b.maxY, name: 'bottom-left' },
    { x: b.maxX, y: b.maxY, name: 'bottom-right' },
    { x: b.minX, y: (b.minY + b.maxY) * .54, name: 'middle-left' },
    { x: b.maxX, y: (b.minY + b.maxY) * .54, name: 'middle-right' },
    { x: 0, y: b.minY, name: 'top-center' }
  ];

  const metrics = sampleImageMetrics();
  let best = candidates[0];
  let bestScore = Infinity;

  for (const c of candidates) {
    const rect = dragToNormalizedRect(c.x, c.y, b);
    const detail = regionAverage(metrics.detail, rect, metrics.w, metrics.h);
    const brightness = regionAverage(metrics.brightness, rect, metrics.w, metrics.h);
    const centerPenalty = Math.abs(c.x) < 1 ? 0.08 : 0;
    const topPenalty = c.y === b.minY ? 0.18 : 0;
    const bottomBonus = c.y === b.maxY ? -0.10 : 0;

    // 分数越低越适合放色卡：低细节、不过亮不过暗、偏底部优先
    const brightnessPenalty = Math.abs(brightness - .52) * .18;
    const score = detail + brightnessPenalty + centerPenalty + topPenalty + bottomBonus;

    if (score < bestScore) {
      bestScore = score;
      best = c;
    }
  }

  return best;
}

function dragToNormalizedRect(x, y, b) {
  const baseLeft = (b.frameW - b.cardW) / 2;
  const baseTop = b.frameH - b.cardH - b.safe;
  const left = baseLeft + x;
  const top = baseTop + y;

  return {
    x0: Math.max(0, Math.min(1, left / b.frameW)),
    y0: Math.max(0, Math.min(1, top / b.frameH)),
    x1: Math.max(0, Math.min(1, (left + b.cardW) / b.frameW)),
    y1: Math.max(0, Math.min(1, (top + b.cardH) / b.frameH))
  };
}

function sampleImageMetrics() {
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const w = 48;
  const h = 58;
  canvas.width = w;
  canvas.height = h;
  ctx.drawImage(mainImage, 0, 0, w, h);
  const data = ctx.getImageData(0, 0, w, h).data;
  const brightness = new Float32Array(w * h);
  const detail = new Float32Array(w * h);

  for (let i = 0, p = 0; i < data.length; i += 4, p++) {
    brightness[p] = (data[i] * .299 + data[i+1] * .587 + data[i+2] * .114) / 255;
  }

  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const idx = y * w + x;
      const gx = Math.abs(brightness[idx - 1] - brightness[idx + 1]);
      const gy = Math.abs(brightness[idx - w] - brightness[idx + w]);
      detail[idx] = Math.min(1, (gx + gy) * 2.6);
    }
  }

  return { w, h, brightness, detail };
}

function regionAverage(arr, rect, w, h) {
  const x0 = Math.floor(rect.x0 * w);
  const y0 = Math.floor(rect.y0 * h);
  const x1 = Math.max(x0 + 1, Math.ceil(rect.x1 * w));
  const y1 = Math.max(y0 + 1, Math.ceil(rect.y1 * h));

  let sum = 0;
  let count = 0;
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      sum += arr[y * w + x] || 0;
      count++;
    }
  }
  return count ? sum / count : 0;
}


let pointerDownInfo = null;
let activePointerId = null;
let didMoveCard = false;
let pointerIsDown = false;

function clearCardPointerState() {
  pointerIsDown = false;
  isDraggingCard = false;
  didMoveCard = false;
  activePointerId = null;
  pointerDownInfo = null;
  paletteCard?.classList.remove('dragging');
}

paletteCard?.addEventListener('pointerdown', (e) => {
  if (photoFrame.classList.contains('empty')) return;

  // 鼠标只允许左键触发拖拽，避免 hover / 右键 / 触控板异常状态误触
  if (e.pointerType === 'mouse' && e.button !== 0) return;

  pointerIsDown = true;
  activePointerId = e.pointerId;
  didMoveCard = false;

  pointerDownInfo = {
    x: e.clientX,
    y: e.clientY,
    color: e.target.closest('.colorItem')?.dataset?.color || ''
  };

  lastPointer.x = e.clientX;
  lastPointer.y = e.clientY;

  try {
    paletteCard.setPointerCapture(e.pointerId);
  } catch (_) {}
});

paletteCard?.addEventListener('pointermove', (e) => {
  // 关键修复：没有真实按下时，悬浮移动绝不响应
  if (!pointerIsDown || !pointerDownInfo || activePointerId !== e.pointerId) return;

  // 鼠标场景下再次校验 buttons，防止浏览器丢失 pointerup 后仍处于拖拽状态
  if (e.pointerType === 'mouse' && e.buttons !== 1) {
    clearCardPointerState();
    return;
  }

  const totalDx = e.clientX - pointerDownInfo.x;
  const totalDy = e.clientY - pointerDownInfo.y;
  const moved = Math.hypot(totalDx, totalDy);

  // 超过阈值才进入拖拽，轻点仍然走复制
  if (moved > 5) {
    isDraggingCard = true;
    didMoveCard = true;
    paletteCard.classList.add('dragging');
  }

  if (!isDraggingCard) return;

  const dx = e.clientX - lastPointer.x;
  const dy = e.clientY - lastPointer.y;

  dragTarget.x += dx;
  dragTarget.y += dy;
  dragVelocity.x = dx * .42;
  dragVelocity.y = dy * .42;

  lastPointer.x = e.clientX;
  lastPointer.y = e.clientY;

  clampDragTarget();
  e.preventDefault();
});

paletteCard?.addEventListener('pointerup', async (e) => {
  if (!pointerIsDown || activePointerId !== e.pointerId) return;

  const color = pointerDownInfo?.color || '';
  const shouldCopy = color && !didMoveCard;

  try {
    paletteCard.releasePointerCapture(e.pointerId);
  } catch (_) {}

  clearCardPointerState();
  clampDragTarget();

  if (shouldCopy) {
    const item = e.target.closest('.colorItem') || paletteGrid.querySelector(`[data-color="${color}"]`);
    await copyColor(color, item);
  }
});

paletteCard?.addEventListener('pointercancel', clearCardPointerState);
paletteCard?.addEventListener('lostpointercapture', () => {
  if (!pointerIsDown) return;
  clearCardPointerState();
});

window.addEventListener('blur', clearCardPointerState);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) clearCardPointerState();
});

window.addEventListener('resize', clampDragTarget);
startCardAnimator();

async function renderPosterToCanvas() {
  const scale = 2;
  const W = 720, H = 1020;
  const out = document.createElement('canvas');
  out.width = W * scale;
  out.height = H * scale;
  const ctx = out.getContext('2d');
  ctx.scale(scale, scale);

  ctx.fillStyle = getComputedStyle(poster).backgroundColor;
  ctx.fillRect(0, 0, W, H);

  ctx.fillStyle = getComputedStyle(posterTitle).color;
  ctx.font = '800 48px system-ui, -apple-system, sans-serif';
  ctx.fillText(posterTitle.textContent || 'PhotoColors', 48, 112);

  drawTopIcons(ctx);

  const frame = { x: 48, y: 194, w: 624, h: 760, r: Number(radiusInput.value) };
  roundClip(ctx, frame.x, frame.y, frame.w, frame.h, frame.r);
  drawCoverImage(ctx, mainImage, frame.x, frame.y, frame.w, frame.h);
  ctx.restore();

  const cardBaseX = frame.x + 38;
  const cardBaseY = frame.y + frame.h - 32 - 250;
  const cardW = frame.w - 76;
  const cardH = 250;
  ctx.save();
  ctx.translate(cardBaseX + cardW / 2 + dragCurrent.x, cardBaseY + cardH + dragCurrent.y);
  ctx.scale(cardScale, cardScale);
  drawGlassCard(ctx, -cardW / 2, -cardH, cardW, cardH, 30);
  drawPaletteOnCanvas(ctx, -cardW / 2, -cardH, cardW, cardH);
  ctx.restore();
  return out;
}

function roundClip(ctx, x,y,w,h,r) {
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(x+r,y); ctx.arcTo(x+w,y,x+w,y+h,r); ctx.arcTo(x+w,y+h,x,y+h,r); ctx.arcTo(x,y+h,x,y,r); ctx.arcTo(x,y,x+w,y,r); ctx.closePath();
  ctx.clip();
}
function drawCoverImage(ctx, img, x,y,w,h) {
  const ir = img.naturalWidth / img.naturalHeight;
  const cr = w / h;
  let sw = img.naturalWidth, sh = img.naturalHeight, sx = 0, sy = 0;
  if (ir > cr) { sw = img.naturalHeight * cr; sx = (img.naturalWidth - sw) / 2; }
  else { sh = img.naturalWidth / cr; sy = (img.naturalHeight - sh) / 2; }
  ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
}
function drawGlassCard(ctx, x,y,w,h,r) {
  ctx.save();
  ctx.globalAlpha = .35;
  ctx.fillStyle = '#F0F0EB';
  roundedRect(ctx, x,y,w,h,r); ctx.fill();
  ctx.globalAlpha = .85;
  ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = 1.6; roundedRect(ctx, x,y,w,h,r); ctx.stroke();
  ctx.restore();
}
function drawPaletteOnCanvas(ctx, x,y,w,h) {
  const positions = [
    [x + w*.19, y + 74], [x + w*.50, y + 74], [x + w*.81, y + 74],
    [x + w*.19, y + 182], [x + w*.50, y + 182], [x + w*.81, y + 182]
  ];
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  extractedColors.forEach((c, i) => {
    const [cx, cy] = positions[i];
    ctx.fillStyle = c;
    ctx.beginPath(); ctx.arc(cx, cy - 22, 49, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.font = '800 22px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.shadowColor = 'rgba(0,0,0,.28)'; ctx.shadowBlur = 10;
    ctx.fillText(c, cx, cy + 58);
    ctx.shadowBlur = 0;
  });
}
function drawTopIcons(ctx) {
  const cream = getComputedStyle(posterTitle).color;
  ctx.strokeStyle = cream; ctx.fillStyle = cream; ctx.lineWidth = 2;
  const centers = [[430,83], [538,83], [646,83]];
  centers.forEach(([x,y]) => { ctx.beginPath(); ctx.arc(x,y,46,0,Math.PI*2); ctx.stroke(); });
  ctx.lineWidth = 4; ctx.lineCap = 'round';
  // plus
  ctx.beginPath(); ctx.moveTo(430,58); ctx.lineTo(430,108); ctx.moveTo(405,83); ctx.lineTo(455,83); ctx.stroke();
  // arrow
  ctx.beginPath(); ctx.moveTo(538,52); ctx.lineTo(538,112); ctx.moveTo(512,86); ctx.lineTo(538,112); ctx.lineTo(564,86); ctx.stroke();
  // simple gear placeholder
  ctx.font = '44px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('⚙', 646, 83);
}
function roundedRect(ctx, x,y,w,h,r) {
  ctx.beginPath(); ctx.moveTo(x+r,y); ctx.arcTo(x+w,y,x+w,y+h,r); ctx.arcTo(x+w,y+h,x,y+h,r); ctx.arcTo(x,y+h,x,y,r); ctx.arcTo(x,y,x+w,y,r); ctx.closePath();
}


function handleBackgroundPointer(e) {
  const x = e.clientX / Math.max(1, window.innerWidth);
  const y = e.clientY / Math.max(1, window.innerHeight);
  document.documentElement.style.setProperty('--mx', x.toFixed(4));
  document.documentElement.style.setProperty('--my', y.toFixed(4));
}
window.addEventListener('pointermove', handleBackgroundPointer, { passive: true });
updateBackground();
