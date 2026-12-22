import * as THREE from 'three';
import {
  createAnatomyChartTexture,
  createClockFaceTexture,
  createDoorDecalTexture,
  createDoorPlaqueTexture,
  createFabricTexture,
  createLobbyInfoScreenTexture,
  createMedicalMonitorTexture,
  createMedicineBoxTexture,
  createPharmacyBannerTexture,
  createShelfHeaderTexture,
  createWallArtTexture,
  MonitorTextureController,
} from './clinicTextures';

export interface HumanRig {
  group: THREE.Group;
  headPivot: THREE.Group;
  torsoPivot: THREE.Group;
  rightArmPivot: THREE.Group;
  mouthMesh: THREE.Mesh;
  leftEye: THREE.Mesh;
  rightEye: THREE.Mesh;
}

export type ReceptionistRig = HumanRig;

export interface ConsultationDoorRig {
  group: THREE.Group;
  doorLeafPivot: THREE.Group;
  plaqueMat: THREE.MeshStandardMaterial;
}

export interface ConsultationRoomRig {
  group: THREE.Group;
  doctor: HumanRig;
  monitorMat: THREE.MeshStandardMaterial;
  setDoctorInfo: (maxAniso: number, name: string, room: string) => void;
}

export interface PharmacyInteriorRig {
  group: THREE.Group;
  staff: HumanRig;
}

export interface SlidingDoorsRig {
  group: THREE.Group;
  leftPanel: THREE.Group;
  rightPanel: THREE.Group;
}

export interface WalkingStaffRig {
  group: THREE.Group;
  leftLeg: THREE.Mesh;
  rightLeg: THREE.Mesh;
  leftArm: THREE.Mesh;
  rightArm: THREE.Mesh;
}

function addContactShadow(
  parent: THREE.Object3D,
  shadowTex: THREE.Texture,
  w: number,
  d: number,
  y = 0.008
): void {
  const geo = new THREE.PlaneGeometry(w, d);
  const mat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.72,
  });
  const m = new THREE.Mesh(geo, mat);
  m.rotation.x = -Math.PI / 2;
  m.position.y = y;
  parent.add(m);
}

/**
 * Multi-part composite Reception Desk (oak front slats, Corian counter,
 * recessed toe-kick, glass divider, dual monitors, keyboard, mouse, phone, clipboard, sanitizer).
 */
export function buildReceptionDesk(
  oakTex: THREE.Texture,
  monitorCtrl: MonitorTextureController,
  shadowTex: THREE.Texture
): THREE.Group {
  const desk = new THREE.Group();
  desk.name = 'reception-desk';
  addContactShadow(desk, shadowTex, 4.9, 2.2, 0.008);

  const toeMat = new THREE.MeshStandardMaterial({ color: 0x162235, roughness: 0.7, metalness: 0.2 });
  const oakMat = new THREE.MeshStandardMaterial({ map: oakTex, roughness: 0.62, metalness: 0.04 });
  const corianMat = new THREE.MeshStandardMaterial({ color: 0xf7f8fa, roughness: 0.28, metalness: 0.06 });
  const metalMat = new THREE.MeshStandardMaterial({ color: 0xbac3ce, roughness: 0.25, metalness: 0.85 });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xdff5f3,
    transparent: true,
    opacity: 0.34,
    roughness: 0.08,
    metalness: 0.05,
    depthWrite: false,
  });
  const darkPlastic = new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.45, metalness: 0.15 });

  // Recessed toe-kick
  const toe = new THREE.Mesh(new THREE.BoxGeometry(4.1, 0.12, 1.05), toeMat);
  toe.position.set(0, 0.06, 0);
  desk.add(toe);

  // Main oak body (front-facing toward +Z entrance) with real 3D architectural oak slat ribs
  const body = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.94, 1.12), oakMat);
  body.position.set(0, 0.59, 0);
  body.castShadow = true;
  body.receiveShadow = true;
  desk.add(body);

  // Real physical vertical timber slats across the reception facade for crisp specular & shadow catch
  const slatMat = new THREE.MeshStandardMaterial({ color: 0xc8a982, roughness: 0.52, metalness: 0.03 });
  for (let i = 0; i < 34; i++) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.9, 0.035), slatMat);
    slat.position.set(-1.98 + i * 0.12, 0.59, 0.57);
    slat.castShadow = true;
    slat.receiveShadow = true;
    desk.add(slat);
  }

  // Brushed brass/aluminum trim band wrapping top edge of oak slats
  const brassTrim = new THREE.Mesh(
    new THREE.BoxGeometry(4.24, 0.025, 0.05),
    new THREE.MeshStandardMaterial({ color: 0xc4b08e, roughness: 0.22, metalness: 0.88 })
  );
  brassTrim.position.set(0, 1.045, 0.585);
  desk.add(brassTrim);

  // Subtle illuminated teal cove strip under transaction ledge
  const strip = new THREE.Mesh(
    new THREE.BoxGeometry(4.22, 0.03, 0.03),
    new THREE.MeshStandardMaterial({
      color: 0x16a39a,
      emissive: 0x16a39a,
      emissiveIntensity: 0.85,
      roughness: 0.28,
    })
  );
  strip.position.set(0, 1.01, 0.575);
  desk.add(strip);

  // Lower worktop surface (for keyboard & receptionist arms)
  const worktop = new THREE.Mesh(new THREE.BoxGeometry(4.28, 0.06, 1.24), corianMat);
  worktop.position.set(0, 1.07, -0.02);
  worktop.receiveShadow = true;
  desk.add(worktop);

  // Raised front visitor counter ledge
  const ledge = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.05, 0.38), corianMat);
  ledge.position.set(0, 1.26, 0.45);
  ledge.castShadow = true;
  ledge.receiveShadow = true;
  desk.add(ledge);

  const riser = new THREE.Mesh(new THREE.BoxGeometry(3.76, 0.18, 0.1), corianMat);
  riser.position.set(0, 1.16, 0.38);
  desk.add(riser);

  // Side accent glass sneeze-guard divider (keeps receptionist clearly visible)
  const dividerLeft = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.58, 0.02), glassMat);
  dividerLeft.position.set(-1.32, 1.56, 0.38);
  desk.add(dividerLeft);
  const dividerRight = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.58, 0.02), glassMat);
  dividerRight.position.set(1.32, 1.56, 0.38);
  desk.add(dividerRight);

  // Chrome standoff brackets for dividers
  [-1.82, -0.82, 0.82, 1.82].forEach((bx) => {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.62, 10), metalMat);
    post.position.set(bx, 1.56, 0.38);
    desk.add(post);
  });

  // Primary Registration Computer Monitor (slightly angled toward visitor/desk side)
  const monGroup = new THREE.Group();
  monGroup.name = 'registration-computer';
  monGroup.position.set(0.95, 1.1, 0.06);
  monGroup.rotation.y = -0.35;

  const base = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.02, 0.18), metalMat);
  base.position.y = 0.01;
  monGroup.add(base);
  const neck = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.24, 0.04), metalMat);
  neck.position.set(0, 0.13, -0.04);
  monGroup.add(neck);
  const bezel = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.42, 0.03), darkPlastic);
  bezel.position.set(0, 0.33, 0);
  bezel.castShadow = true;
  monGroup.add(bezel);
  const screen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.61, 0.37),
    new THREE.MeshStandardMaterial({
      map: monitorCtrl.texture,
      emissiveMap: monitorCtrl.texture,
      emissive: 0xffffff,
      emissiveIntensity: 0.68,
      roughness: 0.18,
    })
  );
  // Front-facing screen slightly visible to visitor when zoomed
  screen.position.set(0, 0.33, 0.017);
  monGroup.add(screen);
  // Mirror display on rear bezel so receptionist also has an active display
  const rearScreen = screen.clone();
  rearScreen.rotation.y = Math.PI;
  rearScreen.position.set(0, 0.33, -0.017);
  monGroup.add(rearScreen);
  desk.add(monGroup);

  // Keyboard & mouse on desk
  const keyboard = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.02, 0.14), darkPlastic);
  keyboard.position.set(0.1, 1.11, -0.22);
  desk.add(keyboard);
  const mouse = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.025, 0.1), metalMat);
  mouse.position.set(0.4, 1.11, -0.22);
  desk.add(mouse);

  // Desk phone
  const phoneBase = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.06, 0.22), darkPlastic);
  phoneBase.position.set(-0.95, 1.13, -0.1);
  desk.add(phoneBase);
  const handset = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.04, 0.22), metalMat);
  handset.position.set(-0.99, 1.175, -0.1);
  desk.add(handset);

  // Clipboard & registration paper stack
  const papers = new THREE.Mesh(
    new THREE.BoxGeometry(0.24, 0.03, 0.32),
    new THREE.MeshStandardMaterial({ color: 0xfefefe, roughness: 0.9 })
  );
  papers.position.set(-0.48, 1.115, 0.14);
  papers.rotation.y = 0.18;
  desk.add(papers);
  const clipboard = new THREE.Mesh(
    new THREE.BoxGeometry(0.22, 0.016, 0.3),
    new THREE.MeshStandardMaterial({ color: 0x0d7a75, roughness: 0.6 })
  );
  clipboard.position.set(-1.38, 1.29, 0.45);
  clipboard.rotation.y = -0.22;
  desk.add(clipboard);

  // Hand sanitizer bottle on visitor counter
  const bottle = new THREE.Mesh(
    new THREE.CylinderGeometry(0.045, 0.048, 0.16, 12),
    new THREE.MeshStandardMaterial({ color: 0xe2f3f2, roughness: 0.22, metalness: 0.05 })
  );
  bottle.position.set(1.58, 1.36, 0.46);
  desk.add(bottle);
  const pump = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.04, 0.06), darkPlastic);
  pump.position.set(1.58, 1.46, 0.46);
  desk.add(pump);

  // Small brochure stand
  const holder = new THREE.Mesh(
    new THREE.BoxGeometry(0.18, 0.24, 0.08),
    new THREE.MeshStandardMaterial({ color: 0x0d7a75, roughness: 0.45 })
  );
  holder.position.set(-1.62, 1.4, 0.46);
  holder.rotation.y = 0.2;
  desk.add(holder);

  // Pen cup with pens + small desk lamp on worktop
  const penCup = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.034, 0.1, 12), darkPlastic);
  penCup.position.set(-0.22, 1.15, -0.02);
  desk.add(penCup);
  const penA = new THREE.Mesh(
    new THREE.CylinderGeometry(0.005, 0.005, 0.14, 6),
    new THREE.MeshStandardMaterial({ color: 0x0d7a75, roughness: 0.4 })
  );
  penA.position.set(-0.21, 1.2, -0.02);
  penA.rotation.z = 0.16;
  desk.add(penA);
  const penB = new THREE.Mesh(
    new THREE.CylinderGeometry(0.005, 0.005, 0.13, 6),
    new THREE.MeshStandardMaterial({ color: 0x1d63b8, roughness: 0.4 })
  );
  penB.position.set(-0.23, 1.19, -0.01);
  penB.rotation.z = -0.18;
  desk.add(penB);

  // Reception desk gooseneck LED task lamp
  const lampBase = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 0.02, 14), metalMat);
  lampBase.position.set(-1.38, 1.11, -0.14);
  desk.add(lampBase);
  const lampCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-1.38, 1.12, -0.14),
    new THREE.Vector3(-1.38, 1.48, -0.18),
    new THREE.Vector3(-1.26, 1.54, -0.08),
  ]);
  desk.add(new THREE.Mesh(new THREE.TubeGeometry(lampCurve, 14, 0.011, 8, false), metalMat));
  const lampShade = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.09, 14), darkPlastic);
  lampShade.position.set(-1.24, 1.5, -0.06);
  lampShade.rotation.z = -0.5;
  desk.add(lampShade);

  // Receptionist ergonomic 5-star caster swivel chair behind desk
  const chair = new THREE.Group();
  chair.position.set(0, 0, -0.92);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.028, 0.3), metalMat);
    arm.position.set(Math.sin(a) * 0.14, 0.055, Math.cos(a) * 0.14);
    arm.rotation.y = a;
    chair.add(arm);
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.024, 8), darkPlastic);
    wheel.rotation.z = Math.PI / 2;
    wheel.position.set(Math.sin(a) * 0.28, 0.026, Math.cos(a) * 0.28);
    chair.add(wheel);
  }
  const cPole = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.038, 0.44, 10), metalMat);
  cPole.position.y = 0.28;
  chair.add(cPole);
  const seatMat = new THREE.MeshPhysicalMaterial({ color: 0x26384d, roughness: 0.72, sheen: 0.4, sheenRoughness: 0.65 });
  const cSeat = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.09, 0.52), seatMat);
  cSeat.position.y = 0.52;
  chair.add(cSeat);
  const cBack = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.64, 0.08), seatMat);
  cBack.position.set(0, 0.89, -0.22);
  cBack.rotation.x = -0.08;
  chair.add(cBack);
  desk.add(chair);

  return desk;
}

/**
 * Welcoming seated receptionist with articulated torso/head/right-arm/eyes/smile.
 * Dressed in a crisp teal healthcare blazer & lanyard badge.
 */
export function buildReceptionist(): ReceptionistRig {
  const group = new THREE.Group();
  group.name = 'receptionist';

  const skinMat = new THREE.MeshStandardMaterial({ color: 0xd9a882, roughness: 0.62, metalness: 0.02 });
  const coatMat = new THREE.MeshStandardMaterial({ color: 0x0d7a75, roughness: 0.72, metalness: 0.04 });
  const shirtMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.78 });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0x1e1917, roughness: 0.68 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: 0x1f2b3d, roughness: 0.8 });
  const badgeMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.35 });
  const eyeMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.2 });

  // Seated lap & thighs
  const lap = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.16, 0.44), pantsMat);
  lap.position.set(0, 0.62, 0.05);
  group.add(lap);

  // Articulated torso pivot
  const torsoPivot = new THREE.Group();
  torsoPivot.position.set(0, 0.72, -0.02);
  group.add(torsoPivot);

  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.16, 0.56, 16), coatMat);
  torso.scale.set(1.22, 1, 0.78);
  torso.position.y = 0.28;
  torso.castShadow = true;
  torsoPivot.add(torso);

  // Crisp inner collar V-neck
  const shirt = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.24, 0.16), shirtMat);
  shirt.position.set(0, 0.46, 0.08);
  torsoPivot.add(shirt);

  // ID badge & lanyard
  const lanyard = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.012, 8, 20, Math.PI), pantsMat);
  lanyard.rotation.z = Math.PI;
  lanyard.position.set(0, 0.52, 0.11);
  torsoPivot.add(lanyard);
  const badge = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.11, 0.012), badgeMat);
  badge.position.set(0.09, 0.36, 0.145);
  torsoPivot.add(badge);

  // Left arm resting gently near keyboard
  const leftArm = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.048, 0.46, 12), coatMat);
  leftArm.position.set(-0.24, 0.32, 0.12);
  leftArm.rotation.x = -0.82;
  leftArm.rotation.z = 0.18;
  torsoPivot.add(leftArm);

  // Right arm pivot (raises softly during welcoming greeting)
  const rightArmPivot = new THREE.Group();
  rightArmPivot.position.set(0.24, 0.48, 0.02);
  torsoPivot.add(rightArmPivot);

  const rUpper = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.048, 0.42, 12), coatMat);
  rUpper.position.set(0.02, -0.16, 0.12);
  rUpper.rotation.x = -0.85;
  rightArmPivot.add(rUpper);
  const rHand = new THREE.Mesh(new THREE.SphereGeometry(0.052, 12, 12), skinMat);
  rHand.position.set(0.02, -0.26, 0.28);
  rightArmPivot.add(rHand);

  // Articulated Head Pivot
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.58, 0.01);
  torsoPivot.add(headPivot);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.064, 0.12, 12), skinMat);
  neck.position.y = 0.04;
  headPivot.add(neck);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.145, 22, 20), skinMat);
  head.scale.set(0.95, 1.08, 0.98);
  head.position.y = 0.2;
  head.castShadow = true;
  headPivot.add(head);

  // Styled neat hair cap + low bun
  const hairTop = new THREE.Mesh(new THREE.SphereGeometry(0.152, 20, 16, 0, Math.PI * 2, 0, Math.PI * 0.62), hairMat);
  hairTop.position.set(0, 0.22, -0.015);
  hairTop.rotation.x = -0.22;
  headPivot.add(hairTop);
  const hairBun = new THREE.Mesh(new THREE.SphereGeometry(0.075, 14, 14), hairMat);
  hairBun.position.set(0, 0.19, -0.15);
  headPivot.add(hairBun);

  // Subtle nose
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.019, 0.045, 8), skinMat);
  nose.rotation.x = Math.PI / 2;
  nose.position.set(0, 0.19, 0.148);
  headPivot.add(nose);

  // Ears
  [-0.136, 0.136].forEach((ex) => {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.026, 8, 8), skinMat);
    ear.scale.set(0.45, 1.0, 0.75);
    ear.position.set(ex, 0.195, -0.005);
    headPivot.add(ear);
  });

  // Eyebrows
  [-0.048, 0.048].forEach((bx) => {
    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.009, 0.012), hairMat);
    brow.position.set(bx, 0.256, 0.134);
    brow.rotation.z = bx < 0 ? 0.08 : -0.08;
    headPivot.add(brow);
  });

  // Layered realistic eyes (sclera + dark iris)
  const scleraMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.18 });
  const leftEye = new THREE.Mesh(new THREE.SphereGeometry(0.018, 12, 10), scleraMat);
  leftEye.position.set(-0.048, 0.225, 0.123);
  const lIris = new THREE.Mesh(new THREE.SphereGeometry(0.011, 10, 10), eyeMat);
  lIris.position.set(0, 0, 0.011);
  leftEye.add(lIris);
  headPivot.add(leftEye);

  const rightEye = new THREE.Mesh(new THREE.SphereGeometry(0.018, 12, 10), scleraMat);
  rightEye.position.set(0.048, 0.225, 0.123);
  const rIris = new THREE.Mesh(new THREE.SphereGeometry(0.011, 10, 10), eyeMat);
  rIris.position.set(0, 0, 0.011);
  rightEye.add(rIris);
  headPivot.add(rightEye);

  // Subtle welcoming smile arc
  const mouthMesh = new THREE.Mesh(
    new THREE.TorusGeometry(0.032, 0.007, 8, 16, Math.PI),
    new THREE.MeshStandardMaterial({ color: 0x9c4c48, roughness: 0.45 })
  );
  mouthMesh.rotation.z = Math.PI;
  mouthMesh.position.set(0, 0.158, 0.132);
  headPivot.add(mouthMesh);

  return { group, headPivot, torsoPivot, rightArmPivot, mouthMesh, leftEye, rightEye };
}

/** Row of 3 modern upholstered clinic waiting chairs with woven fabric & rounded cushions */
export function buildWaitingBench(
  shadowTex: THREE.Texture,
  accentColor = 0x166865,
  maxAnisotropy = 4
): THREE.Group {
  const bench = new THREE.Group();
  addContactShadow(bench, shadowTex, 2.35, 0.9, 0.008);

  const hexStr = '#' + accentColor.toString(16).padStart(6, '0');
  const fabricTex = createFabricTexture(maxAnisotropy, hexStr);
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x3b4859, roughness: 0.26, metalness: 0.82 });
  const cushionMat = new THREE.MeshPhysicalMaterial({
    map: fabricTex,
    roughness: 0.84,
    metalness: 0.0,
    sheen: 0.45,
    sheenRoughness: 0.65,
  });
  const armMat = new THREE.MeshStandardMaterial({ color: 0xc8a982, roughness: 0.5 });

  // Horizontal steel beam + tapered architectural legs
  const beam = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.06, 0.08), frameMat);
  beam.position.set(0, 0.38, 0);
  bench.add(beam);

  [-0.86, 0.86].forEach((lx) => {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.022, 0.4, 12), frameMat);
    leg.position.set(lx, 0.2, 0);
    leg.castShadow = true;
    bench.add(leg);
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.028, 0.5), frameMat);
    foot.position.set(lx, 0.014, 0);
    bench.add(foot);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.032, 0.4), armMat);
    arm.position.set(lx, 0.62, 0.03);
    arm.castShadow = true;
    bench.add(arm);
    const armPost = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.24, 8), frameMat);
    armPost.position.set(lx, 0.5, 0.03);
    bench.add(armPost);
  });

  // 3 sculpted rounded seats with front bolster edge
  [-0.58, 0, 0.58].forEach((sx) => {
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.08, 0.44), cushionMat);
    seat.position.set(sx, 0.45, 0.03);
    seat.castShadow = true;
    seat.receiveShadow = true;
    bench.add(seat);
    const frontRoll = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.5, 12), cushionMat);
    frontRoll.rotation.z = Math.PI / 2;
    frontRoll.position.set(sx, 0.45, 0.25);
    bench.add(frontRoll);

    const back = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.46, 0.075), cushionMat);
    back.position.set(sx, 0.72, -0.18);
    back.rotation.x = -0.12;
    back.castShadow = true;
    bench.add(back);
    const topRoll = new THREE.Mesh(new THREE.CylinderGeometry(0.0375, 0.0375, 0.48, 12), cushionMat);
    topRoll.rotation.z = Math.PI / 2;
    topRoll.position.set(sx, 0.945, -0.206);
    bench.add(topRoll);
  });

  return bench;
}

/** Calm abstract seated waiting-area visitor (zero private info) */
export function buildSeatedPatient(shirtColor: number, skinColor: number, hairColor: number): THREE.Group {
  const g = new THREE.Group();
  const shirt = new THREE.MeshStandardMaterial({ color: shirtColor, roughness: 0.8 });
  const pants = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.85 });
  const skin = new THREE.MeshStandardMaterial({ color: skinColor, roughness: 0.65 });
  const hair = new THREE.MeshStandardMaterial({ color: hairColor, roughness: 0.72 });

  const hips = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.14, 0.34), pants);
  hips.position.set(0, 0.54, 0.04);
  g.add(hips);
  const shins = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.42, 0.15), pants);
  shins.position.set(0, 0.23, 0.25);
  g.add(shins);
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.14, 0.48, 12), shirt);
  torso.scale.set(1.15, 1, 0.76);
  torso.position.set(0, 0.83, -0.02);
  torso.castShadow = true;
  g.add(torso);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.125, 16, 14), skin);
  head.position.set(0, 1.21, 0);
  head.castShadow = true;
  g.add(head);
  const cap = new THREE.Mesh(new THREE.SphereGeometry(0.13, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.58), hair);
  cap.position.set(0, 1.23, -0.01);
  g.add(cap);
  return g;
}

/** Fluted ceramic planter with sculpted drooping botanical leaves */
export function buildIndoorPlant(shadowTex: THREE.Texture, scale = 1): THREE.Group {
  const g = new THREE.Group();
  g.scale.setScalar(scale);
  addContactShadow(g, shadowTex, 0.96, 0.96, 0.008);

  const potMat = new THREE.MeshStandardMaterial({ color: 0xece8e1, roughness: 0.4, metalness: 0.05 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xd8d1c5, roughness: 0.36 });
  const soilMat = new THREE.MeshStandardMaterial({ color: 0x3b2e22, roughness: 0.95 });
  const leafMats = [
    new THREE.MeshStandardMaterial({ color: 0x265f44, roughness: 0.46, side: THREE.DoubleSide }),
    new THREE.MeshStandardMaterial({ color: 0x347a57, roughness: 0.42, side: THREE.DoubleSide }),
    new THREE.MeshStandardMaterial({ color: 0x458e67, roughness: 0.44, side: THREE.DoubleSide }),
  ];

  // Lathe-sculpted rounded ceramic vessel
  const potProfile = [
    new THREE.Vector2(0.01, 0),
    new THREE.Vector2(0.18, 0),
    new THREE.Vector2(0.24, 0.16),
    new THREE.Vector2(0.27, 0.38),
    new THREE.Vector2(0.25, 0.52),
    new THREE.Vector2(0.22, 0.52),
  ];
  const pot = new THREE.Mesh(new THREE.LatheGeometry(potProfile, 24), potMat);
  pot.castShadow = true;
  pot.receiveShadow = true;
  g.add(pot);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.245, 0.018, 8, 24), rimMat);
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.52;
  g.add(rim);

  const soil = new THREE.Mesh(new THREE.CircleGeometry(0.22, 18), soilMat);
  soil.rotation.x = -Math.PI / 2;
  soil.position.y = 0.49;
  g.add(soil);

  // Curved natural botanical leaf shape
  const leafShape = new THREE.Shape();
  leafShape.moveTo(0, 0);
  leafShape.quadraticCurveTo(0.12, 0.12, 0.08, 0.34);
  leafShape.quadraticCurveTo(0, 0.44, 0, 0.44);
  leafShape.quadraticCurveTo(-0.08, 0.34, -0.12, 0.12);
  leafShape.quadraticCurveTo(0, 0, 0, 0);
  const leafGeo = new THREE.ShapeGeometry(leafShape, 6);

  // Stems + radiating layered leaf blades
  const count = 13;
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2 + (i % 3) * 0.18;
    const height = 0.42 + (i % 4) * 0.18;
    const spread = 0.14 + (i % 3) * 0.11;
    const stemCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(Math.cos(angle) * 0.04, 0.48, Math.sin(angle) * 0.04),
      new THREE.Vector3(Math.cos(angle) * spread * 0.65, 0.52 + height * 0.6, Math.sin(angle) * spread * 0.65),
      new THREE.Vector3(Math.cos(angle) * spread, 0.52 + height, Math.sin(angle) * spread),
    ]);
    g.add(new THREE.Mesh(new THREE.TubeGeometry(stemCurve, 6, 0.008, 5, false), leafMats[0]));

    const leaf = new THREE.Mesh(leafGeo, leafMats[i % 3]);
    leaf.position.set(Math.cos(angle) * spread, 0.52 + height, Math.sin(angle) * spread);
    leaf.rotation.order = 'YXZ';
    leaf.rotation.y = -angle + Math.PI / 2;
    leaf.rotation.x = 0.85 + (i % 3) * 0.18;
    leaf.scale.setScalar(0.85 + (i % 3) * 0.15);
    leaf.castShadow = true;
    g.add(leaf);
  }

  return g;
}

/** Outdoor manicured courtyard tree */
export function buildCourtyardTree(scale = 1): THREE.Group {
  const g = new THREE.Group();
  g.scale.setScalar(scale);
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.14, 0.22, 2.2, 10),
    new THREE.MeshStandardMaterial({ color: 0x6b533b, roughness: 0.92 })
  );
  trunk.position.y = 1.1;
  trunk.castShadow = true;
  g.add(trunk);

  const crownColors = [0x3d7351, 0x4b8760, 0x326243];
  [
    [0, 2.9, 0, 1.25],
    [-0.55, 2.55, 0.4, 0.85],
    [0.55, 2.6, -0.35, 0.9],
  ].forEach(([x, y, z, r], i) => {
    const c = new THREE.Mesh(
      new THREE.IcosahedronGeometry(r, 1),
      new THREE.MeshStandardMaterial({ color: crownColors[i], roughness: 0.78 })
    );
    c.position.set(x, y, z);
    c.castShadow = true;
    g.add(c);
  });
  return g;
}

/** Twin automatic sliding glass entrance doors */
export function buildSlidingGlassDoors(maxAnisotropy: number): SlidingDoorsRig {
  const group = new THREE.Group();
  group.name = 'entrance-doors';

  const frameMat = new THREE.MeshStandardMaterial({ color: 0x1e2c3f, roughness: 0.28, metalness: 0.82 });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xd9f2f0,
    transparent: true,
    opacity: 0.34,
    roughness: 0.06,
    metalness: 0.05,
    depthWrite: false,
  });
  const handleMat = new THREE.MeshStandardMaterial({ color: 0xd1d5db, roughness: 0.2, metalness: 0.9 });
  const decalTex = createDoorDecalTexture(maxAnisotropy);
  const decalMat = new THREE.MeshStandardMaterial({
    map: decalTex,
    transparent: true,
    opacity: 0.88,
    roughness: 0.35,
  });

  const makePanel = (side: -1 | 1): THREE.Group => {
    const p = new THREE.Group();
    const w = 1.56;
    const h = 2.7;

    // Aluminum perimeter rails
    const top = new THREE.Mesh(new THREE.BoxGeometry(w, 0.08, 0.07), frameMat);
    top.position.y = h - 0.04;
    p.add(top);
    const bottom = new THREE.Mesh(new THREE.BoxGeometry(w, 0.14, 0.07), frameMat);
    bottom.position.y = 0.07;
    p.add(bottom);
    const left = new THREE.Mesh(new THREE.BoxGeometry(0.07, h, 0.07), frameMat);
    left.position.set(-w / 2 + 0.035, h / 2, 0);
    p.add(left);
    const right = new THREE.Mesh(new THREE.BoxGeometry(0.07, h, 0.07), frameMat);
    right.position.set(w / 2 - 0.035, h / 2, 0);
    p.add(right);

    // Clear glass pane
    const pane = new THREE.Mesh(new THREE.BoxGeometry(w - 0.12, h - 0.2, 0.025), glassMat);
    pane.position.y = h / 2 + 0.03;
    pane.renderOrder = 2;
    p.add(pane);

    // Frosted horizontal logo band
    const band = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.14, 0.44), decalMat);
    band.position.set(0, 1.35, 0.018);
    p.add(band);
    const bandBack = band.clone();
    bandBack.rotation.y = Math.PI;
    bandBack.position.z = -0.018;
    p.add(bandBack);

    // Vertical stainless pull handle near center seam
    const hx = side === -1 ? w / 2 - 0.2 : -w / 2 + 0.2;
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.65, 10), handleMat);
    handle.position.set(hx, 1.18, 0.08);
    p.add(handle);
    const handleIn = handle.clone();
    handleIn.position.z = -0.08;
    p.add(handleIn);

    p.position.x = side * (w / 2);
    return p;
  };

  const leftPanel = makePanel(-1);
  const rightPanel = makePanel(1);
  group.add(leftPanel, rightPanel);

  // Overhead lintel header housing the sliding track & motion sensor pod
  const header = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.24, 0.22), frameMat);
  header.position.set(0, 2.82, 0);
  group.add(header);
  const sensor = new THREE.Mesh(
    new THREE.BoxGeometry(0.24, 0.06, 0.08),
    new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.25, metalness: 0.5 })
  );
  sensor.position.set(0, 2.94, 0.12);
  group.add(sensor);
  const sensorBack = sensor.clone();
  sensorBack.position.z = -0.12;
  group.add(sensorBack);

  // Flush brushed-aluminum floor sliding threshold track
  const track = new THREE.Mesh(
    new THREE.BoxGeometry(3.6, 0.015, 0.16),
    handleMat
  );
  track.position.set(0, 0.008, 0);
  group.add(track);

  return { group, leftPanel, rightPanel };
}

/** Consultation room oak door with hinged leaf pivot, frosted window strip & live doctor plaque */
export function buildConsultationDoor(
  maxAnisotropy: number,
  roomLabel: string,
  department: string,
  statusText: string,
  available: boolean
): ConsultationDoorRig {
  const group = new THREE.Group();
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x1e2c3f, roughness: 0.35, metalness: 0.5 });
  const doorMat = new THREE.MeshStandardMaterial({ color: 0xc2a37c, roughness: 0.55 });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xdff2f0,
    transparent: true,
    opacity: 0.62,
    roughness: 0.2,
  });

  // Outer perimeter frame posts (leaves doorway opening unobstructed when swung open)
  const leftPost = new THREE.Mesh(new THREE.BoxGeometry(0.1, 2.42, 0.16), frameMat);
  leftPost.position.set(-0.63, 1.21, 0);
  group.add(leftPost);
  const rightPost = new THREE.Mesh(new THREE.BoxGeometry(0.1, 2.42, 0.16), frameMat);
  rightPost.position.set(0.63, 1.21, 0);
  group.add(rightPost);
  const lintel = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.1, 0.16), frameMat);
  lintel.position.set(0, 2.37, 0);
  group.add(lintel);

  // Hinged leaf pivot at left edge (-0.58, 0, 0.04) so rotating Y swings inward
  const doorLeafPivot = new THREE.Group();
  doorLeafPivot.position.set(-0.58, 0, 0.04);
  group.add(doorLeafPivot);

  const leaf = new THREE.Mesh(new THREE.BoxGeometry(1.16, 2.32, 0.06), doorMat);
  leaf.position.set(0.58, 1.16, 0);
  leaf.castShadow = true;
  doorLeafPivot.add(leaf);

  const strip = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.4, 0.02), glassMat);
  strip.position.set(0.88, 1.38, 0.036);
  doorLeafPivot.add(strip);

  const lever = new THREE.Mesh(
    new THREE.BoxGeometry(0.14, 0.03, 0.07),
    new THREE.MeshStandardMaterial({ color: 0xd1d5db, roughness: 0.22, metalness: 0.85 })
  );
  lever.position.set(1.02, 1.04, 0.065);
  doorLeafPivot.add(lever);

  const plaqueTex = createDoorPlaqueTexture(maxAnisotropy, roomLabel, department, statusText, available);
  const plaqueMat = new THREE.MeshStandardMaterial({ map: plaqueTex, roughness: 0.4 });
  const plaque = new THREE.Mesh(new THREE.PlaneGeometry(0.72, 0.31), plaqueMat);
  plaque.position.set(-1.08, 1.62, 0.08);
  group.add(plaque);

  return { group, doorLeafPivot, plaqueMat };
}

/** Framed calming abstract clinic wall artwork */
export function buildFramedArtwork(maxAnisotropy: number, variant: 'teal' | 'sage'): THREE.Group {
  const g = new THREE.Group();
  const frame = new THREE.Mesh(
    new THREE.BoxGeometry(1.56, 1.16, 0.06),
    new THREE.MeshStandardMaterial({ color: 0xc2a37c, roughness: 0.55 })
  );
  g.add(frame);
  const art = new THREE.Mesh(
    new THREE.PlaneGeometry(1.42, 1.02),
    new THREE.MeshStandardMaterial({ map: createWallArtTexture(maxAnisotropy, variant), roughness: 0.72 })
  );
  art.position.z = 0.034;
  g.add(art);
  return g;
}

/** Subtle background clinician walking calmly in the corridor */
export function buildWalkingStaff(): WalkingStaffRig {
  const group = new THREE.Group();
  const coatMat = new THREE.MeshStandardMaterial({ color: 0xf4f7fa, roughness: 0.75 });
  const scrubMat = new THREE.MeshStandardMaterial({ color: 0x1d63b8, roughness: 0.78 });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xd4a37d, roughness: 0.65 });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0x1f1c19, roughness: 0.72 });

  const leftLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.055, 0.72, 10), scrubMat);
  leftLeg.position.set(-0.09, 0.36, 0);
  group.add(leftLeg);
  const rightLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.055, 0.72, 10), scrubMat);
  rightLeg.position.set(0.09, 0.36, 0);
  group.add(rightLeg);

  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.17, 0.66, 14), coatMat);
  torso.scale.set(1.18, 1, 0.78);
  torso.position.y = 1.04;
  torso.castShadow = true;
  group.add(torso);

  const leftArm = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.042, 0.56, 10), coatMat);
  leftArm.position.set(-0.24, 1.04, 0);
  group.add(leftArm);
  const rightArm = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.042, 0.56, 10), coatMat);
  rightArm.position.set(0.24, 1.04, 0);
  group.add(rightArm);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.135, 16, 14), skinMat);
  head.position.y = 1.54;
  head.castShadow = true;
  group.add(head);
  const hair = new THREE.Mesh(
    new THREE.SphereGeometry(0.14, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.55),
    hairMat
  );
  hair.position.set(0, 1.56, -0.01);
  group.add(hair);

  return { group, leftLeg, rightLeg, leftArm, rightArm };
}

/**
 * Multi-part seated consulting doctor wearing crisp white clinical coat,
 * collared shirt, glasses, ID badge, and curved stethoscope around neck.
 */
export function buildSeatedDoctor(): HumanRig {
  const group = new THREE.Group();
  group.name = 'consulting-doctor';

  const skinMat = new THREE.MeshStandardMaterial({ color: 0xcf9b76, roughness: 0.6, metalness: 0.02 });
  const coatMat = new THREE.MeshStandardMaterial({ color: 0xf7f9fc, roughness: 0.72, metalness: 0.03 });
  const scrubMat = new THREE.MeshStandardMaterial({ color: 0x0f2e4f, roughness: 0.78 });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0x1e1a18, roughness: 0.7 });
  const metalMat = new THREE.MeshStandardMaterial({ color: 0xd4dae2, roughness: 0.22, metalness: 0.88 });
  const tubeMat = new THREE.MeshStandardMaterial({ color: 0x1b2430, roughness: 0.45, metalness: 0.15 });
  const eyeMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.2 });

  // Seated legs & shoes
  const lap = new THREE.Mesh(new THREE.BoxGeometry(0.39, 0.15, 0.44), scrubMat);
  lap.position.set(0, 0.56, 0.08);
  group.add(lap);
  [-0.1, 0.1].forEach((lx) => {
    const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.048, 0.42, 10), scrubMat);
    shin.position.set(lx, 0.25, 0.26);
    group.add(shin);
    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.06, 0.2), tubeMat);
    shoe.position.set(lx, 0.03, 0.31);
    group.add(shoe);
  });

  const torsoPivot = new THREE.Group();
  torsoPivot.position.set(0, 0.66, -0.02);
  group.add(torsoPivot);

  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.17, 0.58, 16), coatMat);
  torso.scale.set(1.22, 1, 0.78);
  torso.position.y = 0.29;
  torso.castShadow = true;
  torsoPivot.add(torso);

  // Inner blue shirt V-neck & subtle collar lapels
  const shirt = new THREE.Mesh(
    new THREE.BoxGeometry(0.13, 0.3, 0.16),
    new THREE.MeshStandardMaterial({ color: 0x1d63b8, roughness: 0.76 })
  );
  shirt.position.set(0, 0.44, 0.085);
  torsoPivot.add(shirt);

  // Stethoscope tubing around neck (TubeGeometry) + metallic chestpiece
  const stethCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.08, 0.56, 0.04),
    new THREE.Vector3(-0.12, 0.42, 0.15),
    new THREE.Vector3(-0.05, 0.32, 0.175),
    new THREE.Vector3(0.0, 0.28, 0.17),
    new THREE.Vector3(0.11, 0.42, 0.15),
    new THREE.Vector3(0.08, 0.56, 0.04),
  ]);
  const stethTube = new THREE.Mesh(new THREE.TubeGeometry(stethCurve, 22, 0.011, 8, false), tubeMat);
  torsoPivot.add(stethTube);
  const chestPiece = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.014, 14), metalMat);
  chestPiece.rotation.x = Math.PI / 2;
  chestPiece.position.set(0, 0.27, 0.178);
  torsoPivot.add(chestPiece);

  // Pocket ID badge
  const badge = new THREE.Mesh(
    new THREE.BoxGeometry(0.08, 0.1, 0.012),
    new THREE.MeshStandardMaterial({ color: 0x0d7a75, roughness: 0.35 })
  );
  badge.position.set(0.11, 0.38, 0.15);
  torsoPivot.add(badge);

  // Arms (left resting calmly on desk edge, right animated during greeting/speaking)
  const leftArm = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.046, 0.46, 12), coatMat);
  leftArm.position.set(-0.25, 0.3, 0.13);
  leftArm.rotation.x = -0.9;
  leftArm.rotation.z = 0.14;
  torsoPivot.add(leftArm);
  const lHand = new THREE.Mesh(new THREE.SphereGeometry(0.046, 10, 10), skinMat);
  lHand.position.set(-0.21, 0.18, 0.31);
  torsoPivot.add(lHand);

  const rightArmPivot = new THREE.Group();
  rightArmPivot.position.set(0.25, 0.48, 0.02);
  torsoPivot.add(rightArmPivot);
  const rArm = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.046, 0.44, 12), coatMat);
  rArm.position.set(0.02, -0.17, 0.12);
  rArm.rotation.x = -0.88;
  rightArmPivot.add(rArm);
  const rHand = new THREE.Mesh(new THREE.SphereGeometry(0.046, 10, 10), skinMat);
  rHand.position.set(0.02, -0.27, 0.29);
  rightArmPivot.add(rHand);

  // Head + neat hair + lightweight glasses
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.59, 0.01);
  torsoPivot.add(headPivot);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.066, 0.12, 12), skinMat);
  neck.position.y = 0.04;
  headPivot.add(neck);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.146, 22, 20), skinMat);
  head.scale.set(0.95, 1.08, 0.98);
  head.position.y = 0.2;
  head.castShadow = true;
  headPivot.add(head);

  const hair = new THREE.Mesh(
    new THREE.SphereGeometry(0.153, 20, 16, 0, Math.PI * 2, 0, Math.PI * 0.58),
    hairMat
  );
  hair.position.set(0, 0.22, -0.012);
  hair.rotation.x = -0.2;
  headPivot.add(hair);

  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.044, 8), skinMat);
  nose.rotation.x = Math.PI / 2;
  nose.position.set(0, 0.19, 0.148);
  headPivot.add(nose);

  // Ears & eyebrows for lifelike silhouette
  [-0.136, 0.136].forEach((ex) => {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.026, 8, 8), skinMat);
    ear.scale.set(0.45, 1.0, 0.75);
    ear.position.set(ex, 0.195, -0.005);
    headPivot.add(ear);
  });
  [-0.048, 0.048].forEach((bx) => {
    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.009, 0.012), hairMat);
    brow.position.set(bx, 0.256, 0.134);
    headPivot.add(brow);
  });

  const scleraMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.18 });
  const leftEye = new THREE.Mesh(new THREE.SphereGeometry(0.017, 12, 10), scleraMat);
  leftEye.position.set(-0.048, 0.225, 0.123);
  const dLIris = new THREE.Mesh(new THREE.SphereGeometry(0.01, 10, 10), eyeMat);
  dLIris.position.set(0, 0, 0.01);
  leftEye.add(dLIris);
  headPivot.add(leftEye);
  const rightEye = new THREE.Mesh(new THREE.SphereGeometry(0.017, 12, 10), scleraMat);
  rightEye.position.set(0.048, 0.225, 0.123);
  const dRIris = new THREE.Mesh(new THREE.SphereGeometry(0.01, 10, 10), eyeMat);
  dRIris.position.set(0, 0, 0.01);
  rightEye.add(dRIris);
  headPivot.add(rightEye);

  // Subtle metallic spectacles frame
  [-0.048, 0.048].forEach((gx) => {
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.029, 0.004, 6, 16), metalMat);
    rim.position.set(gx, 0.225, 0.139);
    headPivot.add(rim);
  });
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.005, 0.005), metalMat);
  bridge.position.set(0, 0.226, 0.142);
  headPivot.add(bridge);

  const mouthMesh = new THREE.Mesh(
    new THREE.TorusGeometry(0.03, 0.006, 8, 16, Math.PI),
    new THREE.MeshStandardMaterial({ color: 0x9c4c48, roughness: 0.45 })
  );
  mouthMesh.rotation.z = Math.PI;
  mouthMesh.position.set(0, 0.156, 0.132);
  headPivot.add(mouthMesh);

  return { group, headPivot, torsoPivot, rightArmPivot, mouthMesh, leftEye, rightEye };
}

/** Standing pharmacy assistant wearing crisp clinical pharmacy coat & ID badge */
export function buildPharmacyStaff(): HumanRig {
  const group = new THREE.Group();
  group.name = 'pharmacy-staff';

  const skinMat = new THREE.MeshStandardMaterial({ color: 0xd9a882, roughness: 0.62 });
  const coatMat = new THREE.MeshStandardMaterial({ color: 0xf0fdfa, roughness: 0.72 });
  const scrubMat = new THREE.MeshStandardMaterial({ color: 0x0d7a75, roughness: 0.78 });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0x241d19, roughness: 0.7 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.6 });
  const eyeMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.2 });

  [-0.09, 0.09].forEach((lx) => {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.05, 0.78, 10), scrubMat);
    leg.position.set(lx, 0.41, 0);
    group.add(leg);
    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.06, 0.2), shoeMat);
    shoe.position.set(lx, 0.03, 0.04);
    group.add(shoe);
  });

  const torsoPivot = new THREE.Group();
  torsoPivot.position.set(0, 0.82, 0);
  group.add(torsoPivot);

  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.175, 0.165, 0.6, 16), coatMat);
  torso.scale.set(1.18, 1, 0.78);
  torso.position.y = 0.3;
  torso.castShadow = true;
  torsoPivot.add(torso);

  const apron = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.42, 0.03), scrubMat);
  apron.position.set(0, 0.26, 0.135);
  torsoPivot.add(apron);

  const badge = new THREE.Mesh(
    new THREE.BoxGeometry(0.075, 0.095, 0.012),
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.35 })
  );
  badge.position.set(0.09, 0.44, 0.145);
  torsoPivot.add(badge);

  const leftArm = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.044, 0.48, 10), coatMat);
  leftArm.position.set(-0.24, 0.28, 0.08);
  leftArm.rotation.x = -0.35;
  torsoPivot.add(leftArm);

  const rightArmPivot = new THREE.Group();
  rightArmPivot.position.set(0.24, 0.48, 0.02);
  torsoPivot.add(rightArmPivot);
  const rArm = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.044, 0.46, 10), coatMat);
  rArm.position.set(0.02, -0.18, 0.08);
  rArm.rotation.x = -0.5;
  rightArmPivot.add(rArm);
  const rHand = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 10), skinMat);
  rHand.position.set(0.02, -0.36, 0.18);
  rightArmPivot.add(rHand);

  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.61, 0);
  torsoPivot.add(headPivot);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.054, 0.062, 0.12, 12), skinMat);
  neck.position.y = 0.04;
  headPivot.add(neck);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.14, 20, 18), skinMat);
  head.scale.set(0.95, 1.08, 0.98);
  head.position.y = 0.19;
  head.castShadow = true;
  headPivot.add(head);

  const hair = new THREE.Mesh(
    new THREE.SphereGeometry(0.146, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.6),
    hairMat
  );
  hair.position.set(0, 0.21, -0.014);
  hair.rotation.x = -0.2;
  headPivot.add(hair);

  [-0.132, 0.132].forEach((ex) => {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.025, 8, 8), skinMat);
    ear.scale.set(0.45, 1.0, 0.75);
    ear.position.set(ex, 0.188, -0.005);
    headPivot.add(ear);
  });
  [-0.046, 0.046].forEach((bx) => {
    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.008, 0.012), hairMat);
    brow.position.set(bx, 0.246, 0.13);
    headPivot.add(brow);
  });
  const scleraMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.18 });
  const leftEye = new THREE.Mesh(new THREE.SphereGeometry(0.016, 12, 10), scleraMat);
  leftEye.position.set(-0.046, 0.215, 0.12);
  const pLIris = new THREE.Mesh(new THREE.SphereGeometry(0.01, 10, 10), eyeMat);
  pLIris.position.set(0, 0, 0.01);
  leftEye.add(pLIris);
  headPivot.add(leftEye);
  const rightEye = new THREE.Mesh(new THREE.SphereGeometry(0.016, 12, 10), scleraMat);
  rightEye.position.set(0.046, 0.215, 0.12);
  const pRIris = new THREE.Mesh(new THREE.SphereGeometry(0.01, 10, 10), eyeMat);
  pRIris.position.set(0, 0, 0.01);
  rightEye.add(pRIris);
  headPivot.add(rightEye);

  const mouthMesh = new THREE.Mesh(
    new THREE.TorusGeometry(0.029, 0.006, 8, 16, Math.PI),
    new THREE.MeshStandardMaterial({ color: 0x9c4c48, roughness: 0.45 })
  );
  mouthMesh.rotation.z = Math.PI;
  mouthMesh.position.set(0, 0.15, 0.128);
  headPivot.add(mouthMesh);

  return { group, headPivot, torsoPivot, rightArmPivot, mouthMesh, leftEye, rightEye };
}

/**
 * Full 3D Consultation Room Interior (4.8m x 5.2m) recessed off the corridor behind Room 101.
 * Includes doctor desk, glowing ECG/clinical display, seated doctor with stethoscope,
 * patient visitor chair opposite, examination bed, rolling diagnostic cart, wellness chart,
 * sanitizer bottle, window with daylight blinds, and soft recessed ceiling fixture.
 */
export function buildConsultationRoom(
  maxAnisotropy: number,
  oakTex: THREE.Texture,
  floorMat: THREE.Material,
  wallMat: THREE.Material,
  shadowTex: THREE.Texture
): ConsultationRoomRig {
  const group = new THREE.Group();
  group.name = 'consultation-room-interior';

  const metalMat = new THREE.MeshStandardMaterial({ color: 0xbac3ce, roughness: 0.25, metalness: 0.85 });
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.45 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e2c3f, roughness: 0.48, metalness: 0.25 });
  const tealMat = new THREE.MeshStandardMaterial({ color: 0x0d7a75, roughness: 0.55 });
  const oakMat = new THREE.MeshStandardMaterial({ map: oakTex, roughness: 0.58 });

  // Local room dimensions: x in [-4.8, 0], z in [-2.6, 2.6], floor y = 0, height = 3.8
  // Doorway opens into corridor at x = 0, z = 0.
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(5.0, 5.4), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(-2.5, 0.004, 0);
  floor.receiveShadow = true;
  group.add(floor);

  const ceiling = new THREE.Mesh(
    new THREE.PlaneGeometry(5.0, 5.4),
    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.92 })
  );
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.set(-2.5, 3.78, 0);
  group.add(ceiling);

  // Recessed ceiling light panel
  const lightPanel = new THREE.Mesh(
    new THREE.BoxGeometry(1.8, 0.05, 0.65),
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xf0f9ff,
      emissiveIntensity: 0.95,
      roughness: 0.2,
    })
  );
  lightPanel.position.set(-2.5, 3.75, 0);
  group.add(lightPanel);

  // Rear, North, and South enclosing walls
  const backWall = new THREE.Mesh(new THREE.BoxGeometry(0.22, 3.85, 5.4), wallMat);
  backWall.position.set(-4.95, 1.925, 0);
  backWall.receiveShadow = true;
  group.add(backWall);
  const northWall = new THREE.Mesh(new THREE.BoxGeometry(5.1, 3.85, 0.22), wallMat);
  northWall.position.set(-2.5, 1.925, -2.65);
  northWall.receiveShadow = true;
  group.add(northWall);
  const southWall = new THREE.Mesh(new THREE.BoxGeometry(5.1, 3.85, 0.22), wallMat);
  southWall.position.set(-2.5, 1.925, 2.65);
  southWall.receiveShadow = true;
  group.add(southWall);

  // Frosted daylight window with horizontal blinds on rear wall
  const winGlow = new THREE.Mesh(
    new THREE.PlaneGeometry(2.1, 1.5),
    new THREE.MeshStandardMaterial({
      color: 0xe6f4fb,
      emissive: 0xd8effa,
      emissiveIntensity: 0.65,
      roughness: 0.3,
    })
  );
  winGlow.rotation.y = Math.PI / 2;
  winGlow.position.set(-4.82, 2.05, -0.6);
  group.add(winGlow);
  for (let b = 0; b < 7; b++) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.04, 2.12), whiteMat);
    slat.position.set(-4.79, 1.48 + b * 0.19, -0.6);
    group.add(slat);
  }

  // Wellness guide framed chart on North wall
  const chartFrame = new THREE.Mesh(new THREE.BoxGeometry(0.84, 1.12, 0.05), darkMat);
  chartFrame.position.set(-2.4, 2.05, -2.51);
  group.add(chartFrame);
  const chartFace = new THREE.Mesh(
    new THREE.PlaneGeometry(0.76, 1.04),
    new THREE.MeshStandardMaterial({ map: createAnatomyChartTexture(maxAnisotropy), roughness: 0.68 })
  );
  chartFace.position.set(-2.4, 2.05, -2.48);
  group.add(chartFace);

  // Doctor consultation desk facing doorway (+X)
  const deskGroup = new THREE.Group();
  deskGroup.position.set(-3.1, 0, -0.4);
  addContactShadow(deskGroup, shadowTex, 1.9, 1.2, 0.008);
  const deskTop = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.06, 1.72), oakMat);
  deskTop.position.y = 0.76;
  deskTop.castShadow = true;
  deskTop.receiveShadow = true;
  deskGroup.add(deskTop);
  const deskPanel = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.74, 1.62), whiteMat);
  deskPanel.position.set(0.32, 0.37, 0);
  deskGroup.add(deskPanel);
  [[-0.36, -0.78], [-0.36, 0.78], [0.36, -0.78], [0.36, 0.78]].forEach(([lx, lz]) => {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.74, 0.05), metalMat);
    leg.position.set(lx, 0.37, lz);
    deskGroup.add(leg);
  });

  // Glowing medical computer monitor on doctor desk
  const monTex = createMedicalMonitorTexture(maxAnisotropy, 'Consulting Doctor', 'Room 101');
  const monitorMat = new THREE.MeshStandardMaterial({
    map: monTex,
    emissiveMap: monTex,
    emissive: 0xffffff,
    emissiveIntensity: 0.62,
    roughness: 0.2,
  });
  const mBase = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.02, 0.16), metalMat);
  mBase.position.set(0.04, 0.8, 0.48);
  deskGroup.add(mBase);
  const mNeck = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.2, 0.04), metalMat);
  mNeck.position.set(0.04, 0.9, 0.48);
  deskGroup.add(mNeck);
  const mFrame = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.36, 0.56), darkMat);
  mFrame.position.set(0.08, 1.06, 0.48);
  mFrame.rotation.y = -0.35;
  deskGroup.add(mFrame);
  const mScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.51, 0.31), monitorMat);
  mScreen.rotation.y = Math.PI / 2 - 0.35;
  mScreen.position.set(0.104, 1.06, 0.48);
  deskGroup.add(mScreen);

  // Hand sanitizer & notepad on doctor desk
  const sani = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.042, 0.15, 10), whiteMat);
  sani.position.set(0.24, 0.86, -0.62);
  deskGroup.add(sani);
  const pad = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.015, 0.28), whiteMat);
  pad.position.set(0.06, 0.8, -0.1);
  deskGroup.add(pad);
  group.add(deskGroup);

  // Doctor swivel chair & seated consulting doctor facing +X (toward patient chair)
  const docChair = new THREE.Group();
  docChair.position.set(-3.82, 0, -0.4);
  const dcBase = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.3, 0.06, 12), metalMat);
  dcBase.position.y = 0.04;
  docChair.add(dcBase);
  const dcPole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 0.42, 10), metalMat);
  dcPole.position.y = 0.26;
  docChair.add(dcPole);
  const dcSeat = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.08, 0.5), darkMat);
  dcSeat.position.y = 0.48;
  docChair.add(dcSeat);
  const dcBack = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.58, 0.48), darkMat);
  dcBack.position.set(-0.22, 0.82, 0);
  docChair.add(dcBack);
  group.add(docChair);

  const doctor = buildSeatedDoctor();
  doctor.group.position.set(-3.76, 0, -0.4);
  doctor.group.rotation.y = Math.PI / 2;
  group.add(doctor.group);

  // Opposite cushioned patient visitor chair
  const pChair = new THREE.Group();
  pChair.position.set(-1.95, 0, -0.4);
  addContactShadow(pChair, shadowTex, 0.8, 0.8, 0.008);
  const pcSeat = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.08, 0.5), tealMat);
  pcSeat.position.y = 0.46;
  pChair.add(pcSeat);
  const pcBack = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.46, 0.48), tealMat);
  pcBack.position.set(0.22, 0.72, 0);
  pChair.add(pcBack);
  [[-0.2, -0.2], [-0.2, 0.2], [0.2, -0.2], [0.2, 0.2]].forEach(([lx, lz]) => {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.44, 8), metalMat);
    leg.position.set(lx, 0.22, lz);
    pChair.add(leg);
  });
  group.add(pChair);

  // Medical examination bed with pillow & folded clinical sheet along south wall
  const bed = new THREE.Group();
  bed.position.set(-2.9, 0, 1.88);
  addContactShadow(bed, shadowTex, 2.25, 1.0, 0.008);
  const bFrame = new THREE.Mesh(new THREE.BoxGeometry(1.98, 0.08, 0.78), metalMat);
  bFrame.position.y = 0.56;
  bed.add(bFrame);
  const bMattress = new THREE.Mesh(
    new THREE.BoxGeometry(1.94, 0.14, 0.74),
    new THREE.MeshStandardMaterial({ color: 0xe6f2f1, roughness: 0.78 })
  );
  bMattress.position.y = 0.67;
  bMattress.castShadow = true;
  bed.add(bMattress);
  const bPillow = new THREE.Mesh(
    new THREE.BoxGeometry(0.38, 0.11, 0.56),
    whiteMat
  );
  bPillow.position.set(-0.72, 0.78, 0);
  bed.add(bPillow);
  const bSheet = new THREE.Mesh(
    new THREE.BoxGeometry(0.85, 0.04, 0.75),
    new THREE.MeshStandardMaterial({ color: 0x0d7a75, roughness: 0.85 })
  );
  bSheet.position.set(0.45, 0.75, 0);
  bed.add(bSheet);
  [[-0.9, -0.32], [-0.9, 0.32], [0.9, -0.32], [0.9, 0.32]].forEach(([lx, lz]) => {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.56, 8), metalMat);
    leg.position.set(lx, 0.28, lz);
    bed.add(leg);
  });
  group.add(bed);

  // Rolling medical equipment cart beside examination bed
  const cart = new THREE.Group();
  cart.position.set(-1.35, 0, 1.85);
  const cShelf1 = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.04, 0.44), whiteMat);
  cShelf1.position.y = 0.32;
  cart.add(cShelf1);
  const cShelf2 = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.04, 0.44), whiteMat);
  cShelf2.position.y = 0.86;
  cart.add(cShelf2);
  [[-0.25, -0.19], [-0.25, 0.19], [0.25, -0.19], [0.25, 0.19]].forEach(([lx, lz]) => {
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.86, 8), metalMat);
    rod.position.set(lx, 0.43, lz);
    cart.add(rod);
  });
  // BP monitor box on cart
  const bpBox = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.16, 0.18), darkMat);
  bpBox.position.set(0, 0.96, 0);
  cart.add(bpBox);
  group.add(cart);

  const setDoctorInfo = (aniso: number, name: string, room: string) => {
    const oldMap = monitorMat.map;
    const nextTex = createMedicalMonitorTexture(aniso, name, room);
    monitorMat.map = nextTex;
    monitorMat.emissiveMap = nextTex;
    monitorMat.needsUpdate = true;
    oldMap?.dispose();
  };

  return { group, doctor, monitorMat, setDoctorInfo };
}

/**
 * Full 3D Pharmacy Dispensary interior recessed behind the east lobby wall (x: 8.5..12.6).
 * Features organized floor-to-ceiling shelving across 4 categories (Tablets/Capsules,
 * Syrups/Liquids, Ointments/Drops, Medical Supplies), fictional packaging boxes/bottles,
 * dispensing counter, POS monitor, barcode scanner, labeled drawers, and pharmacy staff.
 */
export function buildPharmacyInterior(
  maxAnisotropy: number,
  floorMat: THREE.Material,
  wallMat: THREE.Material
): PharmacyInteriorRig {
  const group = new THREE.Group();
  group.name = 'pharmacy-interior';

  const metalMat = new THREE.MeshStandardMaterial({ color: 0xbac3ce, roughness: 0.28, metalness: 0.8 });
  const cabinetMat = new THREE.MeshStandardMaterial({ color: 0xf4f6f8, roughness: 0.45 });
  const shelfMat = new THREE.MeshStandardMaterial({ color: 0xe6ebf0, roughness: 0.52 });
  const tealMat = new THREE.MeshStandardMaterial({ color: 0x0d7a75, roughness: 0.5 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e2c3f, roughness: 0.4 });
  const amberGlass = new THREE.MeshPhysicalMaterial({ color: 0x92400e, roughness: 0.14, transparent: true, opacity: 0.84 });
  const clearBottle = new THREE.MeshPhysicalMaterial({ color: 0xdcf2f5, roughness: 0.14, transparent: true, opacity: 0.78 });

  // Floor & ceiling (local x: 0..4.2, z: -2.8..2.8)
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 5.8), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(2.1, 0.005, 0);
  floor.receiveShadow = true;
  group.add(floor);

  const ceiling = new THREE.Mesh(
    new THREE.PlaneGeometry(4.4, 5.8),
    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.92 })
  );
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.set(2.1, 3.78, 0);
  group.add(ceiling);

  // Enclosing rear/side walls
  const backWall = new THREE.Mesh(new THREE.BoxGeometry(0.24, 3.85, 5.8), wallMat);
  backWall.position.set(4.15, 1.925, 0);
  group.add(backWall);
  const northWall = new THREE.Mesh(new THREE.BoxGeometry(4.3, 3.85, 0.22), wallMat);
  northWall.position.set(2.1, 1.925, -2.8);
  group.add(northWall);
  const southWall = new THREE.Mesh(new THREE.BoxGeometry(4.3, 3.85, 0.22), wallMat);
  southWall.position.set(2.1, 1.925, 2.8);
  group.add(southWall);

  // Overhead illuminated PHARMACY banner facing lobby (-X)
  const bannerTex = createPharmacyBannerTexture(maxAnisotropy);
  const bannerFace = new THREE.Mesh(
    new THREE.PlaneGeometry(4.5, 0.76),
    new THREE.MeshStandardMaterial({
      map: bannerTex,
      emissiveMap: bannerTex,
      emissive: 0xffffff,
      emissiveIntensity: 0.32,
      roughness: 0.35,
    })
  );
  bannerFace.rotation.y = -Math.PI / 2;
  bannerFace.position.set(-0.08, 3.12, 0);
  group.add(bannerFace);

  // Ceiling bright soft panel inside pharmacy
  const phLight = new THREE.Mesh(
    new THREE.BoxGeometry(1.6, 0.05, 3.8),
    new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xf0fdfa, emissiveIntensity: 0.95 })
  );
  phLight.position.set(2.2, 3.74, 0);
  group.add(phLight);

  // Front dispensing counter along opening (x = 0.35)
  const counterBase = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.04, 4.4), cabinetMat);
  counterBase.position.set(0.35, 0.52, 0);
  counterBase.castShadow = true;
  counterBase.receiveShadow = true;
  group.add(counterBase);

  const counterTop = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.06, 4.5), tealMat);
  counterTop.position.set(0.32, 1.07, 0);
  group.add(counterTop);

  // Labeled prescription pickup drawers on inner side of counter
  for (let d = 0; d < 4; d++) {
    const drawer = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.18, 0.8), shelfMat);
    drawer.position.set(0.84, 0.28 + d * 0.21, -1.2);
    group.add(drawer);
    const pull = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.03, 0.24), metalMat);
    pull.position.set(0.88, 0.28 + d * 0.21, -1.2);
    group.add(pull);
  }

  // POS monitor & barcode scanner on dispensing counter
  const posStand = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.22, 0.16), metalMat);
  posStand.position.set(0.32, 1.2, 1.25);
  group.add(posStand);
  const posScreen = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.34, 0.5), darkMat);
  posScreen.position.set(0.32, 1.36, 1.25);
  posScreen.rotation.y = 0.28;
  group.add(posScreen);
  const scanner = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.025, 0.18, 8), darkMat);
  scanner.position.set(0.28, 1.18, 0.72);
  scanner.rotation.z = 0.45;
  group.add(scanner);

  // Clean fictional medicine box textures (zero real brands/claims)
  const boxTexA = createMedicineBoxTexture(maxAnisotropy, '#0d7a75', 'TAB-A');
  const boxTexB = createMedicineBoxTexture(maxAnisotropy, '#1d63b8', 'CAP-B');
  const boxTexC = createMedicineBoxTexture(maxAnisotropy, '#0f766e', 'SUP-C');
  const boxMatA = new THREE.MeshStandardMaterial({ map: boxTexA, roughness: 0.55 });
  const boxMatB = new THREE.MeshStandardMaterial({ map: boxTexB, roughness: 0.55 });
  const boxMatC = new THREE.MeshStandardMaterial({ map: boxTexC, roughness: 0.55 });
  const tubeMat = new THREE.MeshStandardMaterial({ color: 0xe2eef8, roughness: 0.38 });

  // 4 organized floor-to-ceiling shelving columns along rear wall (x = 3.55)
  const categories = [
    { z: -1.95, label: 'TABLETS & CAPSULES', accent: '#0d7a75', kind: 'boxes' as const },
    { z: -0.65, label: 'SYRUPS & LIQUIDS', accent: '#b45309', kind: 'bottles' as const },
    { z: 0.65, label: 'OINTMENTS & DROPS', accent: '#1d63b8', kind: 'tubes' as const },
    { z: 1.95, label: 'MEDICAL SUPPLIES', accent: '#047857', kind: 'supplies' as const },
  ];

  categories.forEach((cat) => {
    const rack = new THREE.Group();
    rack.position.set(3.62, 0, cat.z);

    // Side upright steel frames
    [-0.6, 0.6].forEach((sz) => {
      const upright = new THREE.Mesh(new THREE.BoxGeometry(0.46, 2.86, 0.045), metalMat);
      upright.position.set(0, 1.43, sz);
      rack.add(upright);
    });

    // Category header strip at top of rack
    const header = new THREE.Mesh(
      new THREE.PlaneGeometry(1.18, 0.2),
      new THREE.MeshStandardMaterial({
        map: createShelfHeaderTexture(maxAnisotropy, cat.label, cat.accent),
        roughness: 0.4,
      })
    );
    header.rotation.y = -Math.PI / 2;
    header.position.set(-0.24, 2.74, 0);
    rack.add(header);

    // 5 horizontal shelves populated neatly with categorized fictional items
    const shelfLevels = [0.46, 0.96, 1.46, 1.96, 2.46];
    shelfLevels.forEach((sy, sIdx) => {
      const board = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.035, 1.2), shelfMat);
      board.position.set(0, sy, 0);
      rack.add(board);

      if (cat.kind === 'boxes') {
        for (let i = 0; i < 6; i++) {
          const box = new THREE.Mesh(
            new THREE.BoxGeometry(0.14, 0.2, 0.14),
            (i + sIdx) % 2 === 0 ? boxMatA : boxMatB
          );
          box.position.set(-0.08, sy + 0.12, -0.45 + i * 0.18);
          rack.add(box);
        }
      } else if (cat.kind === 'bottles') {
        for (let i = 0; i < 6; i++) {
          const btl = new THREE.Mesh(
            new THREE.CylinderGeometry(0.05, 0.05, 0.24, 10),
            (i + sIdx) % 3 === 0 ? clearBottle : amberGlass
          );
          btl.position.set(-0.08, sy + 0.14, -0.45 + i * 0.18);
          rack.add(btl);
          const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.045, 8), cabinetMat);
          cap.position.set(-0.08, sy + 0.27, -0.45 + i * 0.18);
          rack.add(cap);
        }
      } else if (cat.kind === 'tubes') {
        for (let i = 0; i < 7; i++) {
          const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.022, 0.18, 8), tubeMat);
          tube.position.set(-0.08, sy + 0.11, -0.46 + i * 0.155);
          rack.add(tube);
          const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.03, 8), tealMat);
          cap.position.set(-0.08, sy + 0.21, -0.46 + i * 0.155);
          rack.add(cap);
        }
      } else {
        for (let i = 0; i < 4; i++) {
          const pack = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, 0.24), boxMatC);
          pack.position.set(-0.06, sy + 0.14, -0.42 + i * 0.28);
          rack.add(pack);
        }
      }
    });
    group.add(rack);
  });

  // Standing pharmacy assistant behind counter facing lobby (-X)
  const staff = buildPharmacyStaff();
  staff.group.position.set(1.65, 0, -0.2);
  staff.group.rotation.y = -Math.PI / 2;
  group.add(staff.group);

  return { group, staff };
}

/** Wall-mounted analog clinic clock */
export function buildAnalogClock(maxAnisotropy: number): THREE.Group {
  const g = new THREE.Group();
  const bezel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.32, 0.32, 0.06, 28),
    new THREE.MeshStandardMaterial({ color: 0x1e2c3f, roughness: 0.28, metalness: 0.82 })
  );
  bezel.rotation.x = Math.PI / 2;
  g.add(bezel);
  const face = new THREE.Mesh(
    new THREE.CircleGeometry(0.285, 28),
    new THREE.MeshStandardMaterial({ map: createClockFaceTexture(maxAnisotropy), roughness: 0.35 })
  );
  face.position.z = 0.032;
  g.add(face);
  const handMat = new THREE.MeshStandardMaterial({ color: 0x0f1f38, roughness: 0.4 });
  const hHand = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.14, 0.01), handMat);
  hHand.position.set(-0.04, 0.04, 0.04);
  hHand.rotation.z = 0.78;
  g.add(hHand);
  const mHand = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.2, 0.01), handMat);
  mHand.position.set(0.04, 0.07, 0.044);
  mHand.rotation.z = -0.52;
  g.add(mHand);
  const centerPin = new THREE.Mesh(
    new THREE.SphereGeometry(0.016, 10, 10),
    new THREE.MeshStandardMaterial({ color: 0x0d7a75, roughness: 0.3 })
  );
  centerPin.position.z = 0.048;
  g.add(centerPin);
  return g;
}

/** Wall-mounted public lobby information display (departments & hours, zero PII) */
export function buildLobbyInfoBoard(maxAnisotropy: number): THREE.Group {
  const g = new THREE.Group();
  const bezel = new THREE.Mesh(
    new THREE.BoxGeometry(1.76, 1.12, 0.05),
    new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.3, metalness: 0.65 })
  );
  g.add(bezel);
  const tex = createLobbyInfoScreenTexture(maxAnisotropy);
  const screen = new THREE.Mesh(
    new THREE.PlaneGeometry(1.66, 1.02),
    new THREE.MeshStandardMaterial({
      map: tex,
      emissiveMap: tex,
      emissive: 0xffffff,
      emissiveIntensity: 0.48,
      roughness: 0.18,
    })
  );
  screen.position.z = 0.028;
  g.add(screen);
  return g;
}

/** Waiting lounge oak coffee table with neatly stacked clinic brochures */
export function buildCoffeeTable(oakTex: THREE.Texture, shadowTex: THREE.Texture): THREE.Group {
  const g = new THREE.Group();
  addContactShadow(g, shadowTex, 1.5, 0.9, 0.008);
  const oakMat = new THREE.MeshStandardMaterial({ map: oakTex, roughness: 0.52 });
  const legMat = new THREE.MeshStandardMaterial({ color: 0x1e2c3f, roughness: 0.28, metalness: 0.78 });
  const top = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.045, 0.62), oakMat);
  top.position.y = 0.44;
  top.castShadow = true;
  top.receiveShadow = true;
  g.add(top);
  [[-0.54, -0.24], [-0.54, 0.24], [0.54, -0.24], [0.54, 0.24]].forEach(([lx, lz]) => {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.015, 0.43, 8), legMat);
    leg.position.set(lx, 0.215, lz);
    leg.castShadow = true;
    g.add(leg);
  });
  // Neatly fanned brochure magazines
  const mag1 = new THREE.Mesh(
    new THREE.BoxGeometry(0.22, 0.016, 0.28),
    new THREE.MeshStandardMaterial({ color: 0x0d7a75, roughness: 0.6 })
  );
  mag1.position.set(-0.22, 0.47, 0.04);
  mag1.rotation.y = 0.14;
  g.add(mag1);
  const mag2 = new THREE.Mesh(
    new THREE.BoxGeometry(0.22, 0.014, 0.28),
    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.65 })
  );
  mag2.position.set(-0.18, 0.485, 0.01);
  mag2.rotation.y = -0.18;
  g.add(mag2);
  // Small potted ceramic accent
  const miniPot = new THREE.Mesh(
    new THREE.CylinderGeometry(0.065, 0.052, 0.09, 12),
    new THREE.MeshStandardMaterial({ color: 0xf0ede7, roughness: 0.42 })
  );
  miniPot.position.set(0.32, 0.505, -0.05);
  g.add(miniPot);
  const miniPlant = new THREE.Mesh(
    new THREE.DodecahedronGeometry(0.065, 0),
    new THREE.MeshStandardMaterial({ color: 0x3f8463, roughness: 0.58 })
  );
  miniPlant.position.set(0.32, 0.585, -0.05);
  g.add(miniPlant);
  return g;
}

/** Clinic chilled water dispenser with translucent blue bottle */
export function buildWaterDispenser(shadowTex: THREE.Texture): THREE.Group {
  const g = new THREE.Group();
  addContactShadow(g, shadowTex, 0.65, 0.65, 0.008);
  const body = new THREE.Mesh(
    new THREE.BoxGeometry(0.36, 0.98, 0.36),
    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.32, metalness: 0.08 })
  );
  body.position.y = 0.49;
  body.castShadow = true;
  g.add(body);
  const recess = new THREE.Mesh(
    new THREE.BoxGeometry(0.24, 0.26, 0.04),
    new THREE.MeshStandardMaterial({ color: 0x1e2c3f, roughness: 0.35 })
  );
  recess.position.set(0, 0.72, 0.17);
  g.add(recess);
  const jug = new THREE.Mesh(
    new THREE.CylinderGeometry(0.135, 0.135, 0.38, 16),
    new THREE.MeshPhysicalMaterial({ color: 0x7ec8e3, transparent: true, opacity: 0.65, roughness: 0.12 })
  );
  jug.position.y = 1.18;
  g.add(jug);
  const cupDispenser = new THREE.Mesh(
    new THREE.CylinderGeometry(0.04, 0.04, 0.28, 10),
    new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.4 })
  );
  cupDispenser.position.set(0.21, 0.74, 0);
  g.add(cupDispenser);
  return g;
}

/** Stainless architectural waste bin */
export function buildTrashBin(shadowTex: THREE.Texture): THREE.Group {
  const g = new THREE.Group();
  addContactShadow(g, shadowTex, 0.48, 0.48, 0.008);
  const steelMat = new THREE.MeshStandardMaterial({ color: 0xc5ccd4, roughness: 0.26, metalness: 0.85 });
  const can = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.145, 0.56, 18), steelMat);
  can.position.y = 0.28;
  can.castShadow = true;
  g.add(can);
  const lid = new THREE.Mesh(
    new THREE.CylinderGeometry(0.165, 0.165, 0.035, 18),
    new THREE.MeshStandardMaterial({ color: 0x1e2c3f, roughness: 0.45 })
  );
  lid.position.y = 0.56;
  g.add(lid);
  return g;
}

/** Low architectural outdoor bollard pathway light */
export function buildBollardLight(): THREE.Group {
  const g = new THREE.Group();
  const postMat = new THREE.MeshStandardMaterial({ color: 0x1e2c3f, roughness: 0.35, metalness: 0.78 });
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.065, 0.68, 12), postMat);
  post.position.y = 0.34;
  post.castShadow = true;
  g.add(post);
  const lens = new THREE.Mesh(
    new THREE.CylinderGeometry(0.058, 0.058, 0.12, 12),
    new THREE.MeshStandardMaterial({ color: 0xfff8e1, emissive: 0xffe4a1, emissiveIntensity: 0.75, roughness: 0.2 })
  );
  lens.position.y = 0.72;
  g.add(lens);
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.066, 0.066, 0.04, 12), postMat);
  cap.position.y = 0.8;
  g.add(cap);
  return g;
}

/** Trimmed low courtyard boxwood hedge border */
export function buildLowHedge(length = 4.2): THREE.Group {
  const g = new THREE.Group();
  const soil = new THREE.Mesh(
    new THREE.BoxGeometry(length, 0.08, 0.75),
    new THREE.MeshStandardMaterial({ color: 0x4b3b2c, roughness: 0.95 })
  );
  soil.position.y = 0.04;
  g.add(soil);
  const curb = new THREE.Mesh(
    new THREE.BoxGeometry(length + 0.16, 0.12, 0.9),
    new THREE.MeshStandardMaterial({ color: 0xd0ccc4, roughness: 0.85 })
  );
  curb.position.y = 0.06;
  g.add(curb);
  const bushMat = new THREE.MeshStandardMaterial({ color: 0x386f4c, roughness: 0.78 });
  const count = Math.max(3, Math.round(length / 0.62));
  for (let i = 0; i < count; i++) {
    const x = -length / 2 + 0.34 + (i / Math.max(1, count - 1)) * (length - 0.68);
    const shrub = new THREE.Mesh(new THREE.IcosahedronGeometry(0.32 + (i % 2) * 0.04, 1), bushMat);
    shrub.scale.set(1.15, 0.85, 0.92);
    shrub.position.set(x, 0.34, 0);
    shrub.castShadow = true;
    g.add(shrub);
  }
  return g;
}
