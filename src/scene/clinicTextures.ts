import * as THREE from 'three';

function makeCanvas(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function finalizeColorTexture(
  canvas: HTMLCanvasElement,
  maxAnisotropy: number,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, Math.max(1, maxAnisotropy));
  if (repeatX !== 1 || repeatY !== 1) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
  }
  tex.needsUpdate = true;
  return tex;
}

function finalizeLinearTexture(
  canvas: HTMLCanvasElement,
  maxAnisotropy: number,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.NoColorSpace;
  tex.anisotropy = Math.min(8, Math.max(1, maxAnisotropy));
  if (repeatX !== 1 || repeatY !== 1) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
  }
  tex.needsUpdate = true;
  return tex;
}

/** Warm travertine/marble lobby porcelain tiles with paired roughness & bump maps */
export function createFloorTileTexture(maxAnisotropy: number): {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const [c, ctx] = makeCanvas(512, 512);
  ctx.fillStyle = '#ece9e2';
  ctx.fillRect(0, 0, 512, 512);

  // Matching linear roughness & bump maps
  const [rc, rctx] = makeCanvas(512, 512);
  rctx.fillStyle = '#383838'; // ~0.22 honed/polished marble reflection
  rctx.fillRect(0, 0, 512, 512);

  const [bc, bctx] = makeCanvas(512, 512);
  bctx.fillStyle = '#eaeaea';
  bctx.fillRect(0, 0, 512, 512);

  const tile = 256;
  for (let ty = 0; ty < 2; ty++) {
    for (let tx = 0; tx < 2; tx++) {
      const grad = ctx.createLinearGradient(tx * tile, ty * tile, (tx + 1) * tile, (ty + 1) * tile);
      if ((tx + ty) % 2 === 0) {
        grad.addColorStop(0, '#f3f0ea');
        grad.addColorStop(0.55, '#ece8e0');
        grad.addColorStop(1, '#e6e1d7');
      } else {
        grad.addColorStop(0, '#ece8e0');
        grad.addColorStop(0.5, '#f2efe9');
        grad.addColorStop(1, '#e4dfd5');
      }
      ctx.fillStyle = grad;
      ctx.fillRect(tx * tile + 3, ty * tile + 3, tile - 6, tile - 6);

      // Multi-layered soft mineral marble veining
      for (let v = 0; v < 3; v++) {
        ctx.strokeStyle = v === 0 ? 'rgba(165, 158, 146, 0.24)' : 'rgba(195, 188, 176, 0.16)';
        ctx.lineWidth = v === 0 ? 2.4 : 1.1;
        ctx.beginPath();
        const oy = 32 + v * 72 + tx * 24;
        ctx.moveTo(tx * tile + 6, ty * tile + oy);
        ctx.bezierCurveTo(
          tx * tile + 85,
          ty * tile + oy + 36 - v * 16,
          tx * tile + 165,
          ty * tile + oy - 24 + v * 22,
          tx * tile + 248,
          ty * tile + oy + 20
        );
        ctx.stroke();

        // Subtle roughness breakup along veins
        rctx.strokeStyle = 'rgba(92, 92, 92, 0.28)';
        rctx.lineWidth = 3;
        rctx.beginPath();
        rctx.moveTo(tx * tile + 6, ty * tile + oy);
        rctx.bezierCurveTo(
          tx * tile + 85,
          ty * tile + oy + 36 - v * 16,
          tx * tile + 165,
          ty * tile + oy - 24 + v * 22,
          tx * tile + 248,
          ty * tile + oy + 20
        );
        rctx.stroke();
      }

      // Fine natural mineral speckles
      for (let i = 0; i < 90; i++) {
        const px = tx * tile + 8 + ((i * 37 + tx * 19 + ty * 41) % (tile - 16));
        const py = ty * tile + 8 + ((i * 53 + tx * 29 + ty * 13) % (tile - 16));
        ctx.fillStyle = i % 3 === 0 ? 'rgba(130, 145, 148, 0.12)' : 'rgba(170, 162, 150, 0.13)';
        ctx.fillRect(px, py, 2 + (i % 2), 1.5);
      }

      // Subtle bevel edge highlight around each slab
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.42)';
      ctx.lineWidth = 2;
      ctx.strokeRect(tx * tile + 4, ty * tile + 4, tile - 8, tile - 8);
    }
  }

  // Grout seams (matte + recessed in bump map)
  const drawGrid = (cCtx: CanvasRenderingContext2D, color: string, width: number) => {
    cCtx.strokeStyle = color;
    cCtx.lineWidth = width;
    cCtx.strokeRect(0, 0, 512, 512);
    cCtx.beginPath();
    cCtx.moveTo(256, 0);
    cCtx.lineTo(256, 512);
    cCtx.moveTo(0, 256);
    cCtx.lineTo(512, 256);
    cCtx.stroke();
  };
  drawGrid(ctx, '#c3beb4', 5);
  drawGrid(rctx, '#dedede', 7);
  drawGrid(bctx, '#262626', 6);

  return {
    map: finalizeColorTexture(c, maxAnisotropy, 10, 10),
    roughnessMap: finalizeLinearTexture(rc, maxAnisotropy, 10, 10),
    bumpMap: finalizeLinearTexture(bc, maxAnisotropy, 10, 10),
  };
}

/** Vertical light-oak architectural slat wood texture with matching bump map */
export function createOakWoodTexture(maxAnisotropy: number, repeatX = 2, repeatY = 1): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 512);
  ctx.fillStyle = '#bfa07a';
  ctx.fillRect(0, 0, 512, 512);

  const slats = 16;
  const w = 512 / slats;
  for (let i = 0; i < slats; i++) {
    const shade = (i % 4) * 5 - 7;
    const g = ctx.createLinearGradient(i * w, 0, i * w + w, 0);
    g.addColorStop(0, `rgb(${180 + shade}, ${148 + shade}, ${108 + shade})`);
    g.addColorStop(0.25, `rgb(${208 + shade}, ${175 + shade}, ${134 + shade})`);
    g.addColorStop(0.75, `rgb(${198 + shade}, ${165 + shade}, ${124 + shade})`);
    g.addColorStop(1, `rgb(${172 + shade}, ${140 + shade}, ${100 + shade})`);
    ctx.fillStyle = g;
    ctx.fillRect(i * w + 1, 0, w - 4, 512);

    // Fine longitudinal oak grain lines
    for (let f = 0; f < 10; f++) {
      ctx.fillStyle = f % 2 === 0 ? 'rgba(120, 84, 48, 0.16)' : 'rgba(242, 218, 186, 0.15)';
      ctx.fillRect(i * w + 3 + ((f * 7 + i * 3) % (w - 8)), 0, 1.3, 512);
    }

    // Crisp dark shadow groove between acoustic slats
    ctx.fillStyle = 'rgba(42, 28, 16, 0.72)';
    ctx.fillRect(i * w + w - 3.5, 0, 3.5, 512);
  }
  return finalizeColorTexture(c, maxAnisotropy, repeatX, repeatY);
}

/** Warm architectural plaster wall texture with subtle micro-grain */
export function createPlasterWallTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#f3f1ec';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 650; i++) {
    const x = (i * 73) % 256;
    const y = (i * 41) % 256;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(206, 200, 190, 0.14)' : 'rgba(255, 255, 255, 0.22)';
    ctx.fillRect(x, y, 6 + (i % 5), 6 + (i % 4));
  }
  return finalizeColorTexture(c, maxAnisotropy, 3, 2);
}

/** Acoustic architectural ceiling grid texture */
export function createCeilingGridTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 512);
  ctx.fillStyle = '#f6f7f8';
  ctx.fillRect(0, 0, 512, 512);
  // Subtle micro-perforation dots
  ctx.fillStyle = 'rgba(180, 188, 198, 0.16)';
  for (let y = 12; y < 512; y += 16) {
    for (let x = 12; x < 512; x += 16) {
      ctx.fillRect(x, y, 2, 2);
    }
  }
  // Thin anodized T-bar grid seams
  ctx.strokeStyle = '#d3d9e0';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, 508, 508);
  ctx.beginPath();
  ctx.moveTo(256, 0);
  ctx.lineTo(256, 512);
  ctx.moveTo(0, 256);
  ctx.lineTo(512, 256);
  ctx.stroke();
  return finalizeColorTexture(c, maxAnisotropy, 7, 10);
}

/** Woven upholstery fabric texture for waiting area benches */
export function createFabricTexture(maxAnisotropy: number, baseHex: string): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 4) {
    ctx.fillStyle = y % 8 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.08)';
    ctx.fillRect(0, y, 256, 2);
  }
  for (let x = 0; x < 256; x += 4) {
    ctx.fillStyle = x % 8 === 0 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.06)';
    ctx.fillRect(x, 0, 2, 256);
  }
  return finalizeColorTexture(c, maxAnisotropy, 2, 2);
}

/** Outdoor plaza stone paver texture with realistic mortar variation */
export function createPlazaPaverTexture(maxAnisotropy: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const [c, ctx] = makeCanvas(512, 512);
  const [bc, bctx] = makeCanvas(512, 512);
  ctx.fillStyle = '#d3d0c8';
  ctx.fillRect(0, 0, 512, 512);
  bctx.fillStyle = '#404040';
  bctx.fillRect(0, 0, 512, 512);

  const rows = 4;
  const cols = 4;
  const pw = 512 / cols;
  const ph = 512 / rows;
  for (let r = 0; r < rows; r++) {
    const offset = r % 2 === 0 ? 0 : pw / 2;
    for (let col = -1; col <= cols; col++) {
      const shade = ((r * 7 + col * 11 + 20) % 5) * 4 - 8;
      ctx.fillStyle = `rgb(${214 + shade}, ${210 + shade}, ${202 + shade})`;
      ctx.fillRect(col * pw + offset + 4, r * ph + 4, pw - 8, ph - 8);
      bctx.fillStyle = '#dedede';
      bctx.fillRect(col * pw + offset + 4, r * ph + 4, pw - 8, ph - 8);
    }
  }
  // Fine stone aggregate speckle
  for (let i = 0; i < 900; i++) {
    const sx = (i * 89) % 512;
    const sy = (i * 53) % 512;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(90, 86, 78, 0.14)' : 'rgba(255, 255, 255, 0.14)';
    ctx.fillRect(sx, sy, 2, 2);
  }
  return {
    map: finalizeColorTexture(c, maxAnisotropy, 9, 6),
    bumpMap: finalizeLinearTexture(bc, maxAnisotropy, 9, 6),
  };
}

/** Smooth sunlit sky gradient dome texture */
export function createSkyDomeTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(64, 512);
  const g = ctx.createLinearGradient(0, 0, 0, 512);
  g.addColorStop(0.0, '#6ba3d4');
  g.addColorStop(0.32, '#9ec6e4');
  g.addColorStop(0.50, '#d8ebf2');
  g.addColorStop(0.56, '#e7ece8');
  g.addColorStop(1.0, '#c8d2c6');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 512);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** Clean analog wall clock face for lobby & consultation suite */
export function createClockFaceTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(128, 128, 124, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#1e2c3f';
  ctx.lineWidth = 6;
  ctx.stroke();
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 - Math.PI / 2;
    const inner = i % 3 === 0 ? 86 : 98;
    ctx.strokeStyle = i % 3 === 0 ? '#0f1f38' : '#64748b';
    ctx.lineWidth = i % 3 === 0 ? 6 : 3;
    ctx.beginPath();
    ctx.moveTo(128 + Math.cos(a) * inner, 128 + Math.sin(a) * inner);
    ctx.lineTo(128 + Math.cos(a) * 112, 128 + Math.sin(a) * 112);
    ctx.stroke();
  }
  ctx.fillStyle = '#0d7a75';
  ctx.font = '700 18px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('SMART CLINIC', 128, 178);
  return finalizeColorTexture(c, maxAnisotropy);
}

/** Lobby digital info screen (public departments & hours, zero private patient data) */
export function createLobbyInfoScreenTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 320);
  const g = ctx.createLinearGradient(0, 0, 512, 320);
  g.addColorStop(0, '#0c1f37');
  g.addColorStop(1, '#103c4c');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 320);

  ctx.fillStyle = '#0d7a75';
  ctx.fillRect(0, 0, 512, 54);
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 22px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('OUTPATIENT DEPARTMENTS', 24, 34);

  const rows = [
    ['General Medicine', 'Room 101', 'Open'],
    ['Cardiology', 'Room 102', 'Open'],
    ['Pediatrics', 'Room 103', 'Open'],
    ['Orthopedics', 'Room 104', 'Open'],
  ];
  rows.forEach(([dept, room, state], idx) => {
    const y = 92 + idx * 46;
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.beginPath();
    ctx.roundRect(22, y - 22, 468, 36, 8);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = '600 18px "DM Sans", system-ui, sans-serif';
    ctx.fillText(dept, 38, y + 3);
    ctx.fillStyle = '#93d9d3';
    ctx.font = '500 16px "IBM Plex Mono", monospace';
    ctx.fillText(room, 302, y + 3);
    ctx.fillStyle = '#6ee7b7';
    ctx.fillText(state, 418, y + 3);
  });

  ctx.fillStyle = 'rgba(255,255,255,0.7)';
  ctx.font = '500 14px "DM Sans", system-ui, sans-serif';
  ctx.fillText('Hours: Mon – Sat · 8:00 AM – 8:00 PM · Pharmacy On-Site', 24, 294);
  return finalizeColorTexture(c, maxAnisotropy);
}

/** Illuminated exterior clinic facade board */
export function createClinicSignTexture(maxAnisotropy: number, title: string, subtitle: string): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(1024, 256);
  // Deep navy architectural plate
  const grad = ctx.createLinearGradient(0, 0, 1024, 256);
  grad.addColorStop(0, '#0b1930');
  grad.addColorStop(1, '#12314f');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1024, 256);

  // Subtle top/bottom teal trim
  ctx.fillStyle = '#19a39b';
  ctx.fillRect(0, 0, 1024, 10);
  ctx.fillRect(0, 246, 1024, 10);

  // Medical cross badge
  ctx.fillStyle = '#0d7a75';
  ctx.beginPath();
  ctx.roundRect(68, 62, 132, 132, 24);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(118, 88, 32, 80);
  ctx.fillRect(94, 112, 80, 32);

  // Brand typography
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 84px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, 236, 108);

  ctx.fillStyle = '#7fe0d8';
  ctx.font = '500 32px "DM Sans", system-ui, sans-serif';
  ctx.fillText(subtitle, 238, 174);

  return finalizeColorTexture(c, maxAnisotropy);
}

/** Overhead lobby directional sign */
export function createDirectionalSignTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(1024, 256);
  ctx.fillStyle = '#0f223d';
  ctx.fillRect(0, 0, 1024, 256);
  ctx.fillStyle = '#16a39a';
  ctx.fillRect(0, 244, 1024, 12);

  const items = [
    { x: 40, label: '← Waiting Area', sub: 'Lounge & Seating' },
    { x: 300, label: '↓ Registration', sub: 'Check-In Desk' },
    { x: 560, label: '↑ Consult Rooms', sub: 'Rooms 101 – 104' },
    { x: 810, label: 'Pharmacy →', sub: 'Dispensary' },
  ];

  items.forEach((it, idx) => {
    if (idx > 0) {
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      ctx.fillRect(it.x - 18, 56, 2, 140);
    }
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 28px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(it.label, it.x, 108);
    ctx.fillStyle = '#9ddfd9';
    ctx.font = '400 20px "DM Sans", system-ui, sans-serif';
    ctx.fillText(it.sub, it.x, 152);
  });

  return finalizeColorTexture(c, maxAnisotropy);
}

/** Individual wall/door plaque */
export function createDoorPlaqueTexture(
  maxAnisotropy: number,
  heading: string,
  subheading: string,
  statusText?: string,
  available = true
): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 220);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, 512, 220);
  ctx.fillStyle = '#0f223d';
  ctx.fillRect(0, 0, 512, 18);
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, 508, 216);

  ctx.fillStyle = '#0d7a75';
  ctx.font = '700 32px "IBM Plex Mono", monospace';
  ctx.fillText(heading, 28, 72);

  ctx.fillStyle = '#0f1f38';
  ctx.font = '600 28px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(subheading, 28, 122);

  if (statusText) {
    ctx.fillStyle = available ? '#047857' : '#64748b';
    ctx.font = '600 22px "DM Sans", system-ui, sans-serif';
    ctx.fillText(statusText, 28, 174);
  }
  return finalizeColorTexture(c, maxAnisotropy);
}

/** Frosted glass door center band */
export function createDoorDecalTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 256);
  ctx.fillStyle = 'rgba(224, 242, 241, 0.85)';
  ctx.fillRect(0, 0, 512, 256);
  ctx.fillStyle = '#0d7a75';
  ctx.fillRect(0, 0, 512, 8);
  ctx.fillRect(0, 248, 512, 8);
  ctx.fillStyle = '#0f223d';
  ctx.font = '700 44px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('SMART CLINIC', 256, 114);
  ctx.fillStyle = '#0d7a75';
  ctx.font = '500 24px "DM Sans", system-ui, sans-serif';
  ctx.fillText('OUTPATIENT CARE', 256, 166);
  return finalizeColorTexture(c, maxAnisotropy);
}

/** Minimal botanical / calm abstract clinic wall artwork */
export function createWallArtTexture(maxAnisotropy: number, variant: 'teal' | 'sage'): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 384);
  ctx.fillStyle = variant === 'teal' ? '#eef7f6' : '#f2f5f2';
  ctx.fillRect(0, 0, 512, 384);

  // Layered serene curves
  ctx.fillStyle = variant === 'teal' ? '#8ecac6' : '#9fb8a8';
  ctx.beginPath();
  ctx.arc(160, 290, 170, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = variant === 'teal' ? '#0d7a75' : '#356c69';
  ctx.beginPath();
  ctx.arc(360, 180, 120, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = variant === 'teal' ? '#0f223d' : '#1f3a4d';
  ctx.beginPath();
  ctx.arc(250, 130, 52, 0, Math.PI * 2);
  ctx.fill();

  // Inner soft border
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 18;
  ctx.strokeRect(9, 9, 494, 366);
  return finalizeColorTexture(c, maxAnisotropy);
}

/** Live dynamic reception desk computer screen */
export interface MonitorTextureController {
  texture: THREE.CanvasTexture;
  draw: (mode: 'standby' | 'active' | 'confirmed', detail?: string) => void;
}

export function createMonitorScreen(maxAnisotropy: number): MonitorTextureController {
  const [canvas, ctx] = makeCanvas(512, 320);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = Math.min(8, Math.max(1, maxAnisotropy));

  const draw = (mode: 'standby' | 'active' | 'confirmed', detail?: string) => {
    if (mode === 'standby') {
      const grad = ctx.createLinearGradient(0, 0, 512, 320);
      grad.addColorStop(0, '#0c2340');
      grad.addColorStop(1, '#0d5e5b');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 512, 320);

      ctx.fillStyle = '#ffffff';
      ctx.font = '700 30px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText('Smart Clinic Desk', 40, 74);

      ctx.fillStyle = '#7fe0d8';
      ctx.font = '500 18px "DM Sans", system-ui, sans-serif';
      ctx.fillText('Patient Registration Terminal · Ready', 40, 112);

      // Subtle dashboard card preview lines
      ctx.fillStyle = 'rgba(255,255,255,0.12)';
      ctx.beginPath();
      ctx.roundRect(40, 146, 200, 110, 12);
      ctx.roundRect(262, 146, 210, 110, 12);
      ctx.fill();

      ctx.fillStyle = '#d1fae5';
      ctx.font = '600 16px "IBM Plex Mono", monospace';
      ctx.fillText('QUEUE SYNC ACTIVE', 58, 198);
      ctx.fillStyle = '#e2e8f0';
      ctx.fillText('AWAITING VISITOR', 280, 198);
    } else if (mode === 'active') {
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(0, 0, 512, 320);
      ctx.fillStyle = '#0d7a75';
      ctx.fillRect(0, 0, 512, 54);
      ctx.fillStyle = '#ffffff';
      ctx.font = '700 22px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText('Patient Registration Active', 24, 34);

      // Form field preview bars
      for (let i = 0; i < 4; i++) {
        ctx.fillStyle = '#cbd5e1';
        ctx.fillRect(28, 82 + i * 50, 140, 10);
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = i === 0 ? '#0d7a75' : '#cbd5e1';
        ctx.lineWidth = 2;
        ctx.fillRect(28, 98 + i * 50, 456, 24);
        ctx.strokeRect(28, 98 + i * 50, 456, 24);
      }
      ctx.fillStyle = '#0d7a75';
      ctx.font = '600 15px "DM Sans", system-ui, sans-serif';
      ctx.fillText(detail || 'Completing intake details on screen…', 28, 300);
    } else {
      ctx.fillStyle = '#edf7f6';
      ctx.fillRect(0, 0, 512, 320);
      ctx.fillStyle = '#047857';
      ctx.fillRect(0, 0, 512, 58);
      ctx.fillStyle = '#ffffff';
      ctx.font = '700 22px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText('Registration Complete', 24, 36);

      ctx.fillStyle = '#0f1f38';
      ctx.font = '700 54px "IBM Plex Mono", monospace';
      ctx.fillText(detail || 'TOKEN ISSUED', 28, 165);
      ctx.fillStyle = '#0d7a75';
      ctx.font = '500 20px "DM Sans", system-ui, sans-serif';
      ctx.fillText('Please proceed to the Waiting Area', 28, 224);
    }
    texture.needsUpdate = true;
  };

  draw('standby');
  return { texture, draw };
}

/** Soft radial contact shadow plane texture */
export function createContactShadowTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(128, 128);
  const g = ctx.createRadialGradient(64, 64, 6, 64, 64, 62);
  g.addColorStop(0, 'rgba(9, 19, 36, 0.34)');
  g.addColorStop(0.55, 'rgba(9, 19, 36, 0.14)');
  g.addColorStop(1, 'rgba(9, 19, 36, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

/** Consultation room glowing clinical display (neutral UI, no fabricated diagnosis) */
export function createMedicalMonitorTexture(
  maxAnisotropy: number,
  doctorName = 'Consulting Doctor',
  roomLabel = 'Room 101'
): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 320);
  ctx.fillStyle = '#0c1f33';
  ctx.fillRect(0, 0, 512, 320);

  ctx.fillStyle = '#0d7a75';
  ctx.fillRect(0, 0, 512, 46);
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 20px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(`SMART CLINIC · ${roomLabel.toUpperCase()}`, 20, 29);

  ctx.fillStyle = '#7fe0d8';
  ctx.font = '500 16px "DM Sans", system-ui, sans-serif';
  ctx.fillText(doctorName, 22, 76);

  // Subtle decorative grid
  ctx.strokeStyle = 'rgba(127, 224, 216, 0.12)';
  ctx.lineWidth = 1;
  for (let gx = 20; gx < 492; gx += 32) {
    ctx.beginPath();
    ctx.moveTo(gx, 98);
    ctx.lineTo(gx, 250);
    ctx.stroke();
  }
  for (let gy = 98; gy <= 250; gy += 30) {
    ctx.beginPath();
    ctx.moveTo(20, gy);
    ctx.lineTo(492, gy);
    ctx.stroke();
  }

  // Stylized neutral ECG wave line (visual only)
  ctx.strokeStyle = '#34d399';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(24, 180);
  const pts = [
    [70, 180], [88, 168], [104, 180], [122, 180], [134, 200], [146, 120], [158, 216], [170, 180],
    [206, 180], [224, 166], [242, 180], [274, 180], [286, 198], [298, 118], [310, 214], [322, 180],
    [358, 180], [376, 166], [394, 180], [428, 180], [440, 198], [452, 124], [464, 210], [486, 180],
  ];
  pts.forEach(([x, y]) => ctx.lineTo(x, y));
  ctx.stroke();

  ctx.fillStyle = 'rgba(255,255,255,0.6)';
  ctx.font = '500 14px "IBM Plex Mono", monospace';
  ctx.fillText('CLINICAL WORKSTATION · READY (NO PATIENT DATA)', 22, 286);

  return finalizeColorTexture(c, maxAnisotropy);
}

/** Clean minimal educational clinic wall chart */
export function createAnatomyChartTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(384, 512);
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, 384, 512);
  ctx.fillStyle = '#0f223d';
  ctx.fillRect(0, 0, 384, 56);
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 22px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('WELLNESS GUIDE', 24, 36);

  // Clean geometric calm health icons/blocks
  const items = [
    { y: 98, color: '#0d7a75', title: 'Regular Check-Ups', sub: 'Preventive outpatient care' },
    { y: 210, color: '#1d63b8', title: 'Hydration & Rest', sub: 'Daily recovery fundamentals' },
    { y: 322, color: '#2f855a', title: 'Balanced Nutrition', sub: 'Whole foods & vitamins' },
    { y: 420, color: '#0f223d', title: 'Follow-Up Visits', sub: 'Track care plan with doctor' },
  ];
  items.forEach((it) => {
    ctx.fillStyle = it.color;
    ctx.beginPath();
    ctx.roundRect(24, it.y, 44, 44, 10);
    ctx.fill();
    ctx.fillStyle = '#0f1f38';
    ctx.font = '700 22px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(it.title, 84, it.y + 18);
    ctx.fillStyle = '#52637a';
    ctx.font = '400 16px "DM Sans", system-ui, sans-serif';
    ctx.fillText(it.sub, 84, it.y + 42);
  });

  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 6;
  ctx.strokeRect(3, 3, 378, 506);
  return finalizeColorTexture(c, maxAnisotropy);
}

/** Pharmacy main illuminated header banner */
export function createPharmacyBannerTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(1024, 200);
  const grad = ctx.createLinearGradient(0, 0, 1024, 200);
  grad.addColorStop(0, '#0a4a48');
  grad.addColorStop(1, '#0d7a75');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1024, 200);

  ctx.fillStyle = '#7fe0d8';
  ctx.fillRect(0, 188, 1024, 12);

  // Medical cross badge
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.roundRect(52, 46, 108, 108, 20);
  ctx.fill();
  ctx.fillStyle = '#0d7a75';
  ctx.fillRect(92, 66, 28, 68);
  ctx.fillRect(72, 86, 68, 28);

  ctx.fillStyle = '#ffffff';
  ctx.font = '700 66px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillText('PHARMACY · DISPENSARY', 188, 86);
  ctx.fillStyle = '#d1fae5';
  ctx.font = '500 26px "DM Sans", system-ui, sans-serif';
  ctx.fillText('Prescription Pickup · Illustrative 3D Display', 190, 144);

  return finalizeColorTexture(c, maxAnisotropy);
}

/** Organized pharmacy rack category strip label */
export function createShelfHeaderTexture(maxAnisotropy: number, label: string, accent: string): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 84);
  ctx.fillStyle = '#0f223d';
  ctx.fillRect(0, 0, 512, 84);
  ctx.fillStyle = accent;
  ctx.fillRect(0, 0, 18, 84);
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 32px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 38, 43);
  return finalizeColorTexture(c, maxAnisotropy);
}

/** Clean fictional medicine box label texture (non-real packaging) */
export function createMedicineBoxTexture(
  maxAnisotropy: number,
  stripeColor: string,
  codeText: string
): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(128, 128);
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = stripeColor;
  ctx.fillRect(0, 0, 128, 34);
  ctx.fillRect(0, 108, 128, 20);
  ctx.fillStyle = '#0f223d';
  ctx.font = '700 20px "IBM Plex Mono", monospace';
  ctx.fillText(codeText, 12, 66);
  ctx.fillStyle = '#94a3b8';
  ctx.fillRect(12, 82, 84, 6);
  ctx.fillRect(12, 94, 60, 5);
  return finalizeColorTexture(c, maxAnisotropy);
}

/** Interior illuminated EXIT sign above glass doors */
export function createExitSignTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(384, 128);
  ctx.fillStyle = '#065f46';
  ctx.fillRect(0, 0, 384, 128);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 8;
  ctx.strokeRect(8, 8, 368, 112);
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 68px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('EXIT', 192, 66);
  return finalizeColorTexture(c, maxAnisotropy);
}

