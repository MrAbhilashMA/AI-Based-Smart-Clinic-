import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import type { Doctor } from '../types/clinic';
import {
  createCeilingGridTexture,
  createClinicSignTexture,
  createContactShadowTexture,
  createDirectionalSignTexture,
  createExitSignTexture,
  createFloorTileTexture,
  createMonitorScreen,
  createOakWoodTexture,
  createPlasterWallTexture,
  createPlazaPaverTexture,
  createSkyDomeTexture,
} from './clinicTextures';
import {
  buildAnalogClock,
  buildBollardLight,
  buildCoffeeTable,
  buildConsultationDoor,
  buildConsultationRoom,
  buildCourtyardTree,
  buildFramedArtwork,
  buildIndoorPlant,
  buildLobbyInfoBoard,
  buildLowHedge,
  buildPharmacyInterior,
  buildReceptionDesk,
  buildReceptionist,
  buildSeatedPatient,
  buildSlidingGlassDoors,
  buildTrashBin,
  buildWaitingBench,
  buildWalkingStaff,
  buildWaterDispenser,
  ConsultationDoorRig,
  HumanRig,
} from './clinicModels';

export type ClinicCameraMode =
  | 'entrance'
  | 'entering'
  | 'explore'
  | 'receptionist'
  | 'computer'
  | 'waiting'
  | 'waiting_seated'
  | 'pharmacy'
  | 'corridor'
  | 'transit_to_doctor'
  | 'consultation'
  | 'leaving';

export type InteractTargetId =
  | 'entrance'
  | 'receptionist'
  | 'computer'
  | 'waiting'
  | 'pharmacy'
  | 'corridor'
  | null;

export type ClinicSpeakerRole = 'receptionist' | 'doctor' | 'pharmacy' | null;

export interface VirtualClinicCallbacks {
  onLoadProgress?: (pct: number, label: string) => void;
  onModeChange?: (mode: ClinicCameraMode) => void;
  onZoneChange?: (zone: string) => void;
  onNearTarget?: (target: InteractTargetId) => void;
  onInteract?: (target: Exclude<InteractTargetId, null>) => void;
  onDoorOpened?: () => void;
}

export interface VirtualClinicController {
  enterClinic: () => void;
  talkToReceptionist: () => void;
  focusComputer: () => void;
  returnToLobby: () => void;
  goToWaitingSeated: () => void;
  enterAssignedConsultation: (doctorId?: string, skipAnimation?: boolean) => void;
  goToPharmacy: () => void;
  goToExit: () => void;
  goToPreset: (preset: 'entrance' | 'reception' | 'waiting' | 'corridor' | 'pharmacy' | 'exit') => void;
  setMonitorState: (state: 'standby' | 'active' | 'confirmed', detail?: string) => void;
  setSpeakerAnimation: (role: ClinicSpeakerRole) => void;
  setActiveDoctorInfo: (name: string, room: string, department: string) => void;
  setMoveInput: (x: number, z: number) => void;
  setGraphicsQuality: (quality: 'standard' | 'high') => void;
  setDoctors: (doctors: Doctor[]) => void;
  triggerInteract: () => void;
  dispose: () => void;
}

interface BoxCollider {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  isDoor?: boolean;
}

const EYE_HEIGHT = 1.62;
const PLAYER_RADIUS = 0.42;

// Pre-allocated GC-free math helpers
const _forward = new THREE.Vector3();
const _right = new THREE.Vector3();
const _moveDir = new THREE.Vector3();
const _lookTarget = new THREE.Vector3();
const _tempVec = new THREE.Vector3();
const _euler = new THREE.Euler(0, 0, 0, 'YXZ');
const _ndc = new THREE.Vector2();

function detectSoftwareWebGL(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export function isWebGLAvailable(): boolean {
  try {
    const canvas = document.createElement('canvas');
    return Boolean(canvas.getContext('webgl2') || canvas.getContext('webgl'));
  } catch {
    return false;
  }
}

export function mountVirtualClinic(
  container: HTMLElement,
  initialDoctors: Doctor[],
  reducedMotion: boolean,
  callbacks: VirtualClinicCallbacks
): VirtualClinicController {
  callbacks.onLoadProgress?.(15, 'Initializing 3D renderer…');
  const isSoftwareGl = detectSoftwareWebGL();
  let quality: 'standard' | 'high' = isSoftwareGl ? 'standard' : 'high';

  const renderer = new THREE.WebGLRenderer({
    antialias: !isSoftwareGl,
    powerPreference: 'high-performance',
  });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = !isSoftwareGl;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
  renderer.domElement.style.display = 'block';
  renderer.domElement.style.width = '100%';
  renderer.domElement.style.height = '100%';
  renderer.domElement.style.touchAction = 'none';
  container.appendChild(renderer.domElement);

  const maxAniso = renderer.capabilities.getMaxAnisotropy();

  const scene = new THREE.Scene();
  const skyColor = new THREE.Color(0xd8ebf2);
  scene.background = skyColor;
  scene.fog = new THREE.Fog(0xd8ebf2, 20, 56);

  // Smooth procedural sunlit sky gradient dome
  const skyDomeTex = createSkyDomeTexture();
  const skyDome = new THREE.Mesh(
    new THREE.SphereGeometry(62, 24, 16),
    new THREE.MeshBasicMaterial({ map: skyDomeTex, side: THREE.BackSide, fog: false })
  );
  scene.add(skyDome);

  // Studio environment reflections (RoomEnvironment)
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTexture = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = envTexture;
  pmrem.dispose();

  const camera = new THREE.PerspectiveCamera(
    58,
    (container.clientWidth || window.innerWidth) / Math.max(1, container.clientHeight || window.innerHeight),
    0.1,
    80
  );

  // Starting state: Scene 1 outside the glass entrance doors
  let mode: ClinicCameraMode = 'entrance';
  let yaw = 0; // looking toward -Z (into building)
  let pitch = 0.02;
  let doorTargetOpen = 0;
  let doorOpen = 0;
  let greetingWave = 0;
  let transitionElapsed = 0;
  let nearTarget: InteractTargetId = 'entrance';
  let lastZone = 'Clinic Entrance';

  let activeSpeaker: ClinicSpeakerRole = null;
  let openDoctorId: string | null = null;
  let transitStep = 0;
  let currentDoctors = initialDoctors;

  camera.position.set(0, 1.72, 13.6);
  const camTargetPos = new THREE.Vector3(0, 1.72, 13.6);
  const camLookAt = new THREE.Vector3(0, 1.85, 4.0);
  const desiredLookAt = new THREE.Vector3(0, 1.85, 4.0);

  // =========================================================================
  // LIGHTING RIG (Warm daylight key + cool Hemisphere fill + calm lobby fixtures)
  // =========================================================================
  callbacks.onLoadProgress?.(32, 'Preparing natural daylight & materials…');
  const hemiLight = new THREE.HemisphereLight(0xdff0ff, 0xd8cfc2, 0.92);
  hemiLight.position.set(0, 12, 0);
  scene.add(hemiLight);

  const sunKey = new THREE.DirectionalLight(0xfff1d8, 1.72);
  sunKey.position.set(10, 15, 13);
  sunKey.castShadow = !isSoftwareGl;
  sunKey.shadow.mapSize.width = isSoftwareGl ? 512 : 2048;
  sunKey.shadow.mapSize.height = isSoftwareGl ? 512 : 2048;
  sunKey.shadow.camera.near = 2;
  sunKey.shadow.camera.far = 46;
  sunKey.shadow.camera.left = -16;
  sunKey.shadow.camera.right = 16;
  sunKey.shadow.camera.top = 16;
  sunKey.shadow.camera.bottom = -16;
  sunKey.shadow.bias = -0.0004;
  sunKey.shadow.normalBias = 0.025;
  sunKey.shadow.radius = 2.5;
  scene.add(sunKey);

  // Soft studio linear overhead area lights (skipped on software WebGL for smoothness)
  if (!isSoftwareGl) {
    RectAreaLightUniformsLib.init();
    const deskSoftbox = new THREE.RectAreaLight(0xfff9f0, 2.8, 4.4, 0.8);
    deskSoftbox.position.set(0, 3.35, 1.25);
    deskSoftbox.lookAt(0, 0.9, 1.25);
    scene.add(deskSoftbox);

    const loungeSoftbox = new THREE.RectAreaLight(0xeef8f9, 1.6, 5.2, 2.0);
    loungeSoftbox.position.set(-5.2, 3.62, 0.8);
    loungeSoftbox.lookAt(-5.2, 0.4, 0.8);
    scene.add(loungeSoftbox);
  }

  // Calm interior ceiling fill lights (no harsh neon)
  const lobbyLightA = new THREE.PointLight(0xfff8eb, 6.8, 18, 1.55);
  lobbyLightA.position.set(0, 3.45, 3.4);
  scene.add(lobbyLightA);

  const lobbyLightB = new THREE.PointLight(0xf1f9f8, 5.2, 16, 1.65);
  lobbyLightB.position.set(-4.6, 3.4, 1.2);
  scene.add(lobbyLightB);

  const lobbyLightC = new THREE.PointLight(0xf1f9f8, 5.2, 16, 1.65);
  lobbyLightC.position.set(4.6, 3.4, 1.2);
  scene.add(lobbyLightC);

  const corridorLight = new THREE.PointLight(0xebf7f6, 5.8, 19, 1.55);
  corridorLight.position.set(0, 3.25, -10.5);
  scene.add(corridorLight);

  // =========================================================================
  // PROCEDURAL TEXTURES & MATERIALS
  // =========================================================================
  const floorMaps = createFloorTileTexture(maxAniso);
  const ceilingTex = createCeilingGridTexture(maxAniso);
  const oakTex = createOakWoodTexture(maxAniso, 2, 1);
  const wallTex = createPlasterWallTexture(maxAniso);
  const plazaMaps = createPlazaPaverTexture(maxAniso);
  const shadowTex = createContactShadowTexture();
  const monitorCtrl = createMonitorScreen(maxAniso);

  const floorMat = new THREE.MeshStandardMaterial({
    map: floorMaps.map,
    roughnessMap: floorMaps.roughnessMap,
    bumpMap: floorMaps.bumpMap,
    bumpScale: 0.015,
    roughness: 0.72,
    metalness: 0.08,
  });
  const wallMat = new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.88, metalness: 0.02 });
  const baseboardMat = new THREE.MeshStandardMaterial({ color: 0x2a394b, roughness: 0.42, metalness: 0.18 });
  const ceilingMat = new THREE.MeshStandardMaterial({ map: ceilingTex, roughness: 0.9 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x1d2d42, roughness: 0.24, metalness: 0.82 });
  const oakWallMat = new THREE.MeshStandardMaterial({ map: oakTex, roughness: 0.56 });
  const glassFacadeMat = new THREE.MeshPhysicalMaterial({
    color: 0xdff5f3,
    transparent: true,
    opacity: 0.26,
    roughness: 0.05,
    metalness: 0.08,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
    reflectivity: 0.9,
    depthWrite: false,
  });

  // =========================================================================
  // OUTDOOR PLAZA & BUILDING EXTERIOR
  // =========================================================================
  callbacks.onLoadProgress?.(50, 'Constructing clinic entrance & lobby…');
  const exteriorGround = new THREE.Mesh(
    new THREE.PlaneGeometry(70, 50),
    new THREE.MeshStandardMaterial({ color: 0xc2d1bf, roughness: 0.95 })
  );
  exteriorGround.rotation.x = -Math.PI / 2;
  exteriorGround.position.set(0, -0.04, 18);
  exteriorGround.receiveShadow = true;
  scene.add(exteriorGround);

  // Stone paved plaza leading into entrance with realistic mortar bump map
  const plaza = new THREE.Mesh(
    new THREE.PlaneGeometry(24, 13),
    new THREE.MeshStandardMaterial({
      map: plazaMaps.map,
      bumpMap: plazaMaps.bumpMap,
      bumpScale: 0.025,
      roughness: 0.82,
    })
  );
  plaza.rotation.x = -Math.PI / 2;
  plaza.position.set(0, -0.015, 14);
  plaza.receiveShadow = true;
  scene.add(plaza);

  // Low manicured boxwood hedges & architectural walkway bollard lights
  [-4.9, 4.9].forEach((hx) => {
    const hedge = buildLowHedge(4.4);
    hedge.position.set(hx, -0.02, 10.6);
    scene.add(hedge);
  });
  [
    [-2.05, 11.4],
    [2.05, 11.4],
    [-2.05, 14.2],
    [2.05, 14.2],
  ].forEach(([bx, bz]) => {
    const bol = buildBollardLight();
    bol.position.set(bx, -0.015, bz);
    scene.add(bol);
  });

  // Courtyard flanking trees (natural outdoor perimeter fade into fog)
  [
    [-8.5, 12.2, 1.15],
    [8.5, 12.4, 1.05],
    [-11.2, 17.5, 1.3],
    [11.4, 17.2, 1.2],
    [-6.5, 22.0, 0.95],
    [7.2, 22.4, 1.1],
  ].forEach(([tx, tz, sc]) => {
    const t = buildCourtyardTree(sc);
    t.position.set(tx, -0.04, tz);
    scene.add(t);
  });

  // Entrance overhanging canopy & fascia
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(10.6, 0.36, 3.2), trimMat);
  canopy.position.set(0, 3.52, 8.9);
  canopy.castShadow = true;
  scene.add(canopy);
  const canopySoffit = new THREE.Mesh(
    new THREE.BoxGeometry(10.2, 0.08, 2.9),
    new THREE.MeshStandardMaterial({ color: 0xc2a37c, roughness: 0.6 })
  );
  canopySoffit.position.set(0, 3.34, 8.9);
  scene.add(canopySoffit);

  // Illuminated exterior clinic name board
  const signTex = createClinicSignTexture(
    maxAniso,
    'SMART CLINIC',
    'Outpatient Care · Queue & Diagnostics'
  );
  const exteriorBoard = new THREE.Mesh(
    new THREE.BoxGeometry(5.6, 1.18, 0.16),
    [
      trimMat,
      trimMat,
      trimMat,
      trimMat,
      new THREE.MeshStandardMaterial({
        map: signTex,
        emissiveMap: signTex,
        emissive: 0xffffff,
        emissiveIntensity: 0.35,
        roughness: 0.32,
      }),
      trimMat,
    ]
  );
  exteriorBoard.position.set(0, 4.35, 7.85);
  scene.add(exteriorBoard);

  // Upper facade parapet above windows
  const facadeTop = new THREE.Mesh(new THREE.BoxGeometry(18, 1.8, 0.36), wallMat);
  facadeTop.position.set(0, 4.7, 7.5);
  scene.add(facadeTop);

  // Flank masonry columns + expansive glass lobby storefront windows
  [-8.1, -5.0, -1.85, 1.85, 5.0, 8.1].forEach((px) => {
    const col = new THREE.Mesh(new THREE.BoxGeometry(0.45, 3.85, 0.42), wallMat);
    col.position.set(px, 1.925, 7.5);
    col.castShadow = true;
    col.receiveShadow = true;
    scene.add(col);
  });

  // Left and right storefront glass walls with horizontal aluminum transoms & vertical mullions
  [-6.55, -3.42, 3.42, 6.55].forEach((gx) => {
    const glass = new THREE.Mesh(new THREE.BoxGeometry(2.85, 3.35, 0.04), glassFacadeMat);
    glass.position.set(gx, 1.8, 7.5);
    glass.renderOrder = 2;
    scene.add(glass);
    const sill = new THREE.Mesh(new THREE.BoxGeometry(2.92, 0.35, 0.24), trimMat);
    sill.position.set(gx, 0.175, 7.5);
    scene.add(sill);
    const transom = new THREE.Mesh(new THREE.BoxGeometry(2.92, 0.07, 0.12), trimMat);
    transom.position.set(gx, 2.74, 7.5);
    scene.add(transom);
    const midMullion = new THREE.Mesh(new THREE.BoxGeometry(0.06, 3.35, 0.12), trimMat);
    midMullion.position.set(gx, 1.8, 7.5);
    scene.add(midMullion);
  });

  // Exterior vertical architectural timber facade fin louvers flanking canopy
  const finMat = new THREE.MeshStandardMaterial({ color: 0xb58e62, roughness: 0.56 });
  [-7.7, -7.25, -6.8, 6.8, 7.25, 7.7].forEach((fx) => {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.11, 3.4, 0.32), finMat);
    fin.position.set(fx, 1.95, 7.72);
    fin.castShadow = true;
    scene.add(fin);
  });

  // Warm recessed soffit downlight discs under exterior canopy
  const soffitLedMat = new THREE.MeshStandardMaterial({
    color: 0xfff8e6,
    emissive: 0xffe8b5,
    emissiveIntensity: 1.0,
    roughness: 0.2,
  });
  [-3.8, -1.3, 1.3, 3.8].forEach((sx) => {
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.025, 16), soffitLedMat);
    disc.position.set(sx, 3.29, 8.95);
    scene.add(disc);
  });

  // Entrance welcome mat
  const matMesh = new THREE.Mesh(
    new THREE.BoxGeometry(3.2, 0.02, 1.4),
    new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.96 })
  );
  matMesh.position.set(0, 0.01, 6.7);
  scene.add(matMesh);

  // Sliding automatic glass entrance doors
  const doors = buildSlidingGlassDoors(maxAniso);
  doors.group.position.set(0, 0, 7.5);
  scene.add(doors.group);

  // Illuminated interior EXIT sign above glass doors (facing inward -Z)
  const exitSignTex = createExitSignTexture(maxAniso);
  const exitSign = new THREE.Mesh(
    new THREE.PlaneGeometry(0.95, 0.34),
    new THREE.MeshStandardMaterial({
      map: exitSignTex,
      emissiveMap: exitSignTex,
      emissive: 0xffffff,
      emissiveIntensity: 0.55,
      roughness: 0.3,
    })
  );
  exitSign.rotation.y = Math.PI;
  exitSign.position.set(0, 3.16, 7.36);
  scene.add(exitSign);

  // Outdoor planters flanking entrance
  [-2.6, 2.6].forEach((px) => {
    const p = buildIndoorPlant(shadowTex, 1.15);
    p.position.set(px, 0, 8.45);
    scene.add(p);
  });

  // =========================================================================
  // MAIN LOBBY INTERIOR (x: -8.5..8.5, z: -6..7.5, height: 3.8)
  // =========================================================================
  const lobbyFloor = new THREE.Mesh(new THREE.PlaneGeometry(17.4, 24.5), floorMat);
  lobbyFloor.rotation.x = -Math.PI / 2;
  lobbyFloor.position.set(0, 0, -4.5);
  lobbyFloor.receiveShadow = true;
  scene.add(lobbyFloor);

  const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(17.4, 24.5), ceilingMat);
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.set(0, 3.8, -4.5);
  scene.add(ceiling);

  // Recessed modern LED ceiling panel strips
  const panelMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xf0f9ff,
    emissiveIntensity: 0.9,
    roughness: 0.25,
  });
  [-4.8, 0, 4.8].forEach((lx) => {
    [4.4, 0.6, -3.2].forEach((lz) => {
      const panel = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.04, 0.42), panelMat);
      panel.position.set(lx, 3.77, lz);
      scene.add(panel);
    });
  });

  // Side & rear lobby walls
  const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.28, 3.85, 13.8), wallMat);
  leftWall.position.set(-8.5, 1.925, 0.6);
  leftWall.receiveShadow = true;
  scene.add(leftWall);

  const rightWallNorth = new THREE.Mesh(new THREE.BoxGeometry(0.28, 3.85, 3.9), wallMat);
  rightWallNorth.position.set(8.5, 1.925, -4.35);
  rightWallNorth.receiveShadow = true;
  scene.add(rightWallNorth);

  const rightWallSouth = new THREE.Mesh(new THREE.BoxGeometry(0.28, 3.85, 4.7), wallMat);
  rightWallSouth.position.set(8.5, 1.925, 5.2);
  rightWallSouth.receiveShadow = true;
  scene.add(rightWallSouth);

  const rightWallHeader = new THREE.Mesh(new THREE.BoxGeometry(0.28, 1.15, 5.6), wallMat);
  rightWallHeader.position.set(8.5, 3.28, 0.4);
  scene.add(rightWallHeader);

  // Rear lobby walls flanking the central consultation corridor opening (x: -3.0..3.0)
  const rearLeft = new THREE.Mesh(new THREE.BoxGeometry(5.6, 3.85, 0.28), wallMat);
  rearLeft.position.set(-5.8, 1.925, -6.1);
  rearLeft.receiveShadow = true;
  scene.add(rearLeft);

  const rearRight = new THREE.Mesh(new THREE.BoxGeometry(5.6, 3.85, 0.28), wallMat);
  rearRight.position.set(5.8, 1.925, -6.1);
  rearRight.receiveShadow = true;
  scene.add(rearRight);

  // Warm oak feature slats behind the reception counter
  const featurePanel = new THREE.Mesh(new THREE.BoxGeometry(4.2, 2.9, 0.08), oakWallMat);
  featurePanel.position.set(-5.8, 1.65, -5.92);
  scene.add(featurePanel);

  const featurePanelRight = new THREE.Mesh(new THREE.BoxGeometry(3.8, 2.9, 0.08), oakWallMat);
  featurePanelRight.position.set(5.8, 1.65, -5.92);
  scene.add(featurePanelRight);

  // Wall baseboards / skirting boards for crisp architectural wall-to-floor grounding
  const baseLeft = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.13, 13.5), baseboardMat);
  baseLeft.position.set(-8.34, 0.065, 0.7);
  scene.add(baseLeft);
  const baseRearL = new THREE.Mesh(new THREE.BoxGeometry(5.5, 0.13, 0.06), baseboardMat);
  baseRearL.position.set(-5.75, 0.065, -5.94);
  scene.add(baseRearL);
  const baseRearR = new THREE.Mesh(new THREE.BoxGeometry(5.5, 0.13, 0.06), baseboardMat);
  baseRearR.position.set(5.75, 0.065, -5.94);
  scene.add(baseRearR);

  // Suspended architectural linear pendant luminaire over reception desk
  const pendantBar = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.075, 0.14), trimMat);
  pendantBar.position.set(0, 3.05, 1.3);
  scene.add(pendantBar);
  const pendantGlow = new THREE.Mesh(
    new THREE.BoxGeometry(3.68, 0.02, 0.09),
    new THREE.MeshStandardMaterial({
      color: 0xfffaf0,
      emissive: 0xfff2d6,
      emissiveIntensity: 1.0,
      roughness: 0.2,
    })
  );
  pendantGlow.position.set(0, 3.008, 1.3);
  scene.add(pendantGlow);
  [-1.6, 1.6].forEach((rx) => {
    const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.72, 6), trimMat);
    cable.position.set(rx, 3.44, 1.3);
    scene.add(cable);
  });

  // Overhead directional signage bar suspended above lobby center
  const dirTex = createDirectionalSignTexture(maxAniso);
  const dirSign = new THREE.Mesh(
    new THREE.BoxGeometry(5.6, 0.96, 0.1),
    [
      trimMat,
      trimMat,
      trimMat,
      trimMat,
      new THREE.MeshStandardMaterial({ map: dirTex, roughness: 0.35 }),
      new THREE.MeshStandardMaterial({ map: dirTex, roughness: 0.35 }),
    ]
  );
  dirSign.position.set(0, 3.12, -1.6);
  scene.add(dirSign);
  [-2.1, 2.1].forEach((sx) => {
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.5, 8), trimMat);
    rod.position.set(sx, 3.62, -1.6);
    scene.add(rod);
  });

  // Public analog wall clock & digital departments/hours screen (zero PII)
  const clock = buildAnalogClock(maxAniso);
  clock.position.set(-5.8, 2.65, -5.84);
  scene.add(clock);

  const infoBoard = buildLobbyInfoBoard(maxAniso);
  infoBoard.position.set(5.8, 2.02, -5.85);
  scene.add(infoBoard);

  // Wall art & subtle teal accent band on left waiting area wall
  const artLeft1 = buildFramedArtwork(maxAniso, 'teal');
  artLeft1.rotation.y = Math.PI / 2;
  artLeft1.position.set(-8.32, 2.05, 2.4);
  scene.add(artLeft1);
  const artLeft2 = buildFramedArtwork(maxAniso, 'sage');
  artLeft2.rotation.y = Math.PI / 2;
  artLeft2.position.set(-8.32, 2.05, -0.6);
  scene.add(artLeft2);

  // Reception feature area & seated receptionist
  callbacks.onLoadProgress?.(68, 'Placing reception desk, receptionist & waiting area…');
  const receptionDesk = buildReceptionDesk(oakTex, monitorCtrl, shadowTex);
  receptionDesk.position.set(0, 0, 1.3);
  scene.add(receptionDesk);

  const receptionist = buildReceptionist();
  receptionist.group.position.set(0, 0, 0.38);
  scene.add(receptionist.group);

  // Waiting area benches on left side + woven upholstery & coffee table
  const bench1 = buildWaitingBench(shadowTex, 0x156c68, maxAniso);
  bench1.rotation.y = Math.PI / 2;
  bench1.position.set(-6.4, 0, 2.2);
  scene.add(bench1);

  const bench2 = buildWaitingBench(shadowTex, 0x2a4d6d, maxAniso);
  bench2.rotation.y = Math.PI / 2;
  bench2.position.set(-6.4, 0, -0.6);
  scene.add(bench2);

  const bench3 = buildWaitingBench(shadowTex, 0x156c68, maxAniso);
  bench3.rotation.y = Math.PI / 2;
  bench3.position.set(-4.3, 0, 0.8);
  scene.add(bench3);

  const coffeeTable = buildCoffeeTable(oakTex, shadowTex);
  coffeeTable.rotation.y = Math.PI / 2;
  coffeeTable.position.set(-5.35, 0, 0.8);
  scene.add(coffeeTable);

  const dispenser = buildWaterDispenser(shadowTex);
  dispenser.position.set(-7.65, 0, -3.55);
  dispenser.rotation.y = Math.PI / 2;
  scene.add(dispenser);

  const binLeft = buildTrashBin(shadowTex);
  binLeft.position.set(-7.8, 0, 4.15);
  scene.add(binLeft);

  const binRight = buildTrashBin(shadowTex);
  binRight.position.set(7.75, 0, 4.15);
  scene.add(binRight);

  const pat1 = buildSeatedPatient(0x64748b, 0xc99672, 0x1c1816);
  pat1.rotation.y = Math.PI / 2;
  pat1.position.set(-6.35, 0, 1.62);
  scene.add(pat1);

  const pat2 = buildSeatedPatient(0x4b7f8c, 0xdfb18d, 0x2b211a);
  pat2.rotation.y = Math.PI / 2;
  pat2.position.set(-6.35, 0, -1.18);
  scene.add(pat2);

  // Indoor lobby plants
  [
    [-7.6, 5.8, 1.05],
    [7.6, 5.8, 1.0],
    [-7.6, -4.8, 0.95],
    [7.6, -4.8, 1.0],
    [-2.5, 1.25, 0.78],
  ].forEach(([px, pz, sc]) => {
    const p = buildIndoorPlant(shadowTex, sc);
    p.position.set(px, 0, pz);
    scene.add(p);
  });

  // Full 3D Pharmacy Dispensary interior recessed behind east wall opening (x: 8.5..12.6, z: -2.4..3.2)
  const pharmacyInterior = buildPharmacyInterior(maxAniso, floorMat, wallMat);
  pharmacyInterior.group.position.set(8.5, 0, 0.4);
  scene.add(pharmacyInterior.group);

  const pharmacyLight = new THREE.PointLight(0xf3faf9, 5.4, 12, 1.5);
  pharmacyLight.position.set(10.6, 3.25, 0.4);
  scene.add(pharmacyLight);

  // =========================================================================
  // CONSULTATION CORRIDOR (x: -3.0..3.0, z: -6..-16.2)
  // Left wall has a real doorway cutout at z: -9.4..-8.2 into the Consultation Room suite.
  // =========================================================================
  callbacks.onLoadProgress?.(82, 'Building consultation room, pharmacy & corridor…');
  const corLeftSouth = new THREE.Mesh(new THREE.BoxGeometry(0.24, 3.85, 2.2), wallMat);
  corLeftSouth.position.set(-3.0, 1.925, -7.1);
  scene.add(corLeftSouth);
  const corLeftHeader = new THREE.Mesh(new THREE.BoxGeometry(0.24, 1.48, 1.4), wallMat);
  corLeftHeader.position.set(-3.0, 3.11, -8.8);
  scene.add(corLeftHeader);
  const corLeftNorth = new THREE.Mesh(new THREE.BoxGeometry(0.24, 3.85, 7.1), wallMat);
  corLeftNorth.position.set(-3.0, 1.925, -12.95);
  scene.add(corLeftNorth);

  const corRight = new THREE.Mesh(new THREE.BoxGeometry(0.24, 3.85, 10.6), wallMat);
  corRight.position.set(3.0, 1.925, -11.3);
  scene.add(corRight);
  const corBack = new THREE.Mesh(new THREE.BoxGeometry(6.2, 3.85, 0.24), wallMat);
  corBack.position.set(0, 1.925, -16.4);
  scene.add(corBack);

  // Full 3D Consultation Room Interior connected seamlessly at Room 101 doorway (-3.0, 0, -8.8)
  const consultationRoom = buildConsultationRoom(maxAniso, oakTex, floorMat, wallMat, shadowTex);
  consultationRoom.group.position.set(-3.0, 0, -8.8);
  scene.add(consultationRoom.group);

  const consultLight = new THREE.PointLight(0xfffaf2, 6.2, 12, 1.4);
  consultLight.position.set(-5.4, 3.25, -8.8);
  scene.add(consultLight);

  // Corridor floor accent strip
  const guideStrip = new THREE.Mesh(
    new THREE.PlaneGeometry(0.24, 10.0),
    new THREE.MeshStandardMaterial({ color: 0x0d7a75, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -1 })
  );
  guideStrip.rotation.x = -Math.PI / 2;
  guideStrip.position.set(0, 0.01, -11.0);
  scene.add(guideStrip);

  // Corridor window/backdrop artwork
  const backArt = buildFramedArtwork(maxAniso, 'teal');
  backArt.position.set(0, 2.0, -16.22);
  scene.add(backArt);

  // Hinged consultation doors group mapped by doctorId
  const doorsGroup = new THREE.Group();
  scene.add(doorsGroup);
  const doorRigsByDoctor = new Map<string, ConsultationDoorRig>();
  const doorOpenAmountByDoctor = new Map<string, number>();

  const populateDoctorDoors = (docs: Doctor[]) => {
    currentDoctors = docs;
    while (doorsGroup.children.length > 0) {
      doorsGroup.remove(doorsGroup.children[0]);
    }
    doorRigsByDoctor.clear();
    const placements: Array<{ x: number; z: number; rotY: number }> = [
      { x: -2.96, z: -8.8, rotY: Math.PI / 2 },
      { x: 2.86, z: -8.8, rotY: -Math.PI / 2 },
      { x: -2.86, z: -13.0, rotY: Math.PI / 2 },
      { x: 2.86, z: -13.0, rotY: -Math.PI / 2 },
    ];
    docs.slice(0, 4).forEach((doc, idx) => {
      const p = placements[idx];
      const rig = buildConsultationDoor(
        maxAniso,
        doc.room.toUpperCase(),
        doc.department,
        `${doc.name} · ${doc.available ? 'Available' : 'Away'}`,
        doc.available
      );
      rig.group.position.set(p.x, 0, p.z);
      rig.group.rotation.y = p.rotY;
      doorsGroup.add(rig.group);
      doorRigsByDoctor.set(doc.id, rig);
      if (!doorOpenAmountByDoctor.has(doc.id)) {
        doorOpenAmountByDoctor.set(doc.id, 0);
      }
    });
  };
  populateDoctorDoors(initialDoctors);

  // Subtle walking staff in the rear corridor
  const walkingStaff = buildWalkingStaff();
  walkingStaff.group.position.set(0.6, 0, -12.5);
  scene.add(walkingStaff.group);

  // =========================================================================
  // COLLIDERS (prevent walking through walls, reception counter, benches, closed door)
  // =========================================================================
  const colliders: BoxCollider[] = [
    // Storefront entrance wall segments
    { minX: -9.0, maxX: -1.65, minZ: 7.2, maxZ: 7.85 },
    { minX: 1.65, maxX: 9.0, minZ: 7.2, maxZ: 7.85 },
    // Entrance glass sliding doors (active while closed)
    { minX: -1.65, maxX: 1.65, minZ: 7.2, maxZ: 7.85, isDoor: true },
    // Side walls
    { minX: -8.9, maxX: -8.1, minZ: -6.5, maxZ: 7.6 },
    { minX: 8.1, maxX: 8.9, minZ: -6.5, maxZ: 7.6 },
    // Rear lobby walls flanking corridor
    { minX: -8.9, maxX: -2.95, minZ: -6.4, maxZ: -5.75 },
    { minX: 2.95, maxX: 8.9, minZ: -6.4, maxZ: -5.75 },
    // Corridor walls
    { minX: -3.3, maxX: -2.7, minZ: -16.6, maxZ: -6.0 },
    { minX: 2.7, maxX: 3.3, minZ: -16.6, maxZ: -6.0 },
    { minX: -3.3, maxX: 3.3, minZ: -16.7, maxZ: -16.0 },
    // Reception desk + chair footprint
    { minX: -2.25, maxX: 2.25, minZ: 0.1, maxZ: 2.0 },
    // Waiting benches
    { minX: -7.0, maxX: -5.8, minZ: -1.8, maxZ: 3.4 },
    { minX: -4.9, maxX: -3.7, minZ: -0.35, maxZ: 1.95 },
    // Pharmacy counter
    { minX: 7.0, maxX: 8.5, minZ: -1.4, maxZ: 2.2 },
  ];

  const isBlocked = (nx: number, nz: number): boolean => {
    if (nx < -11.5 || nx > 11.5 || nz < -15.9 || nz > 15.8) return true;
    for (const c of colliders) {
      if (c.isDoor && doorOpen > 0.7) continue;
      if (
        nx + PLAYER_RADIUS > c.minX &&
        nx - PLAYER_RADIUS < c.maxX &&
        nz + PLAYER_RADIUS > c.minZ &&
        nz - PLAYER_RADIUS < c.maxZ
      ) {
        return true;
      }
    }
    return false;
  };

  // =========================================================================
  // INTERACTIVE RAYCASTING TARGETS (proxy hitboxes for crisp clicking)
  // =========================================================================
  const interactProxies: THREE.Object3D[] = [];
  const makeProxy = (
    name: Exclude<InteractTargetId, null>,
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number
  ) => {
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(w, h, d),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    mesh.position.set(x, y, z);
    mesh.userData.interactId = name;
    scene.add(mesh);
    interactProxies.push(mesh);
  };
  makeProxy('entrance', 3.4, 2.8, 0.7, 0, 1.4, 7.5);
  makeProxy('receptionist', 1.8, 1.9, 1.3, 0, 1.25, 0.9);
  makeProxy('computer', 0.9, 0.65, 0.65, 0.95, 1.42, 1.36);
  makeProxy('waiting', 3.4, 1.6, 4.4, -5.5, 0.9, 0.8);
  makeProxy('pharmacy', 1.6, 2.4, 3.6, 7.5, 1.2, 0.4);
  makeProxy('corridor', 3.8, 2.6, 2.4, 0, 1.3, -7.2);

  const raycaster = new THREE.Raycaster();

  // =========================================================================
  // STATE TRANSITIONS
  // =========================================================================
  const setMode = (next: ClinicCameraMode) => {
    mode = next;
    transitionElapsed = 0;
    callbacks.onModeChange?.(next);

    if (next === 'entering') {
      doorTargetOpen = 1;
      callbacks.onDoorOpened?.();
      camTargetPos.set(0, EYE_HEIGHT, 4.55);
      desiredLookAt.set(0, 1.45, 0.5);
    } else if (next === 'receptionist') {
      camTargetPos.set(0, 1.56, 2.88);
      desiredLookAt.set(0, 1.36, 0.38);
      greetingWave = 1.0;
    } else if (next === 'computer') {
      camTargetPos.set(0.88, 1.49, 2.18);
      desiredLookAt.set(0.95, 1.42, 1.36);
      monitorCtrl.draw('active');
    } else if (next === 'waiting') {
      camTargetPos.set(-2.5, EYE_HEIGHT, 2.8);
      desiredLookAt.set(-6.0, 0.95, 0.8);
    } else if (next === 'waiting_seated') {
      // Natural seated human eye-level view in waiting lounge overlooking reception & corridor
      camTargetPos.set(-4.35, 1.18, 0.8);
      desiredLookAt.set(0.3, 1.32, 0.4);
    } else if (next === 'pharmacy') {
      camTargetPos.set(6.2, 1.58, 0.4);
      desiredLookAt.set(11.4, 1.48, 0.35);
    } else if (next === 'corridor') {
      camTargetPos.set(0, EYE_HEIGHT, -4.6);
      desiredLookAt.set(0, 1.55, -13.0);
    } else if (next === 'transit_to_doctor') {
      transitStep = 0;
      camTargetPos.set(-0.2, EYE_HEIGHT, -4.2);
      desiredLookAt.set(0, 1.55, -9.2);
    } else if (next === 'consultation') {
      // Seated opposite the consulting doctor across the desk inside Room 101 suite
      camTargetPos.set(-4.85, 1.24, -9.2);
      desiredLookAt.set(-6.85, 1.28, -9.2);
    } else if (next === 'leaving') {
      doorTargetOpen = 1;
      camTargetPos.set(0, EYE_HEIGHT, 6.2);
      desiredLookAt.set(0, 1.5, 12.0);
    } else if (next === 'entrance') {
      doorTargetOpen = 0;
      camTargetPos.set(0, 1.72, 13.6);
      desiredLookAt.set(0, 1.85, 4.0);
    }
  };

  // =========================================================================
  // INPUT HANDLING (WASD, Arrows, E to interact, mouse drag look, click raycast)
  // =========================================================================
  const keys = new Set<string>();
  let moveInputX = 0;
  let moveInputZ = 0;
  let isDragging = false;
  let dragMoved = false;
  let lastPtrX = 0;
  let lastPtrY = 0;

  const onKeyDown = (e: KeyboardEvent) => {
    if (typeof e.key !== 'string') return;
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

    const k = e.key.toLowerCase();
    keys.add(k);

    if (k === 'e' || (k === 'enter' && mode === 'entrance')) {
      if (mode === 'entrance') {
        setMode('entering');
      } else if (nearTarget) {
        callbacks.onInteract?.(nearTarget);
      }
    }
  };

  const onKeyUp = (e: KeyboardEvent) => {
    if (typeof e.key !== 'string') return;
    keys.delete(e.key.toLowerCase());
  };

  const onPointerDown = (e: PointerEvent) => {
    isDragging = true;
    dragMoved = false;
    lastPtrX = e.clientX;
    lastPtrY = e.clientY;
  };

  const onPointerMove = (e: PointerEvent) => {
    if (!isDragging) return;
    const dx = e.clientX - lastPtrX;
    const dy = e.clientY - lastPtrY;
    if (Math.abs(dx) + Math.abs(dy) > 3) dragMoved = true;
    lastPtrX = e.clientX;
    lastPtrY = e.clientY;

    if (mode === 'explore') {
      yaw -= dx * 0.0042;
      pitch = THREE.MathUtils.clamp(pitch - dy * 0.0032, -0.45, 0.5);
    }
  };

  const onPointerUp = (e: PointerEvent) => {
    const wasClick = isDragging && !dragMoved;
    isDragging = false;
    if (!wasClick) return;

    const rect = renderer.domElement.getBoundingClientRect();
    _ndc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    _ndc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(_ndc, camera);
    const hits = raycaster.intersectObjects(interactProxies, false);
    if (hits.length > 0) {
      const id = hits[0].object.userData.interactId as Exclude<InteractTargetId, null>;
      if (mode === 'entrance' && id === 'entrance') {
        setMode('entering');
      } else if (mode === 'explore' || mode === 'waiting' || mode === 'pharmacy' || mode === 'corridor') {
        callbacks.onInteract?.(id);
      }
    }
  };

  const onResize = () => {
    const w = container.clientWidth || window.innerWidth;
    const h = Math.max(1, container.clientHeight || window.innerHeight);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
  };

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('resize', onResize);
  renderer.domElement.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointermove', onPointerMove);
  window.addEventListener('pointerup', onPointerUp);

  // Pre-warm shaders on GPU
  if (!isSoftwareGl) {
    renderer.compile(scene, camera);
  }
  callbacks.onLoadProgress?.(100, 'Clinic ready');

  // =========================================================================
  // RENDER LOOP (GC-free + software WebGL afterDraw pacing)
  // =========================================================================
  let frameId = 0;
  let disposed = false;
  let prevTime = performance.now();
  let animTime = 0;

  const afterDraw = (cb: () => void) => {
    const gl = renderer.getContext() as WebGL2RenderingContext;
    if (!gl || !gl.fenceSync) {
      frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        frameId = window.setTimeout(cb, 80);
      }
    };
    frameId = window.setTimeout(poll, 5);
  };

  const updateZoneAndProximity = () => {
    const cx = camera.position.x;
    const cz = camera.position.z;

    let zone = 'Clinic Lobby';
    if (mode === 'consultation') zone = 'Consultation Room';
    else if (mode === 'leaving') zone = 'Clinic Exit';
    else if (cz > 7.5) zone = 'Clinic Entrance';
    else if (cx < -3.1 && cz < -6.0) zone = 'Consultation Room';
    else if (cz < -6.0) zone = 'Consultation Corridor';
    else if (cx < -3.2) zone = 'Waiting Area';
    else if (cx > 4.6) zone = 'Pharmacy';
    else if (cz < 3.6 && Math.abs(cx) < 2.6) zone = 'Reception Desk';

    if (zone !== lastZone) {
      lastZone = zone;
      callbacks.onZoneChange?.(zone);
    }

    let target: InteractTargetId = null;
    if (mode === 'entrance') {
      target = 'entrance';
    } else if (mode === 'explore') {
      const distDesk = Math.hypot(cx - 0, cz - 1.5);
      const distWait = Math.hypot(cx - -4.5, cz - 0.8);
      const distPh = Math.hypot(cx - 6.9, cz - 0.4);
      const distCor = Math.hypot(cx - 0, cz - -6.8);

      if (distDesk < 2.8) target = 'receptionist';
      else if (distPh < 2.8) target = 'pharmacy';
      else if (distWait < 2.6) target = 'waiting';
      else if (distCor < 3.2) target = 'corridor';
    }

    if (target !== nearTarget) {
      nearTarget = target;
      callbacks.onNearTarget?.(target);
    }
  };

  const tick = () => {
    if (disposed) return;
    const now = performance.now();
    const dt = Math.min(0.05, Math.max(0.001, (now - prevTime) / 1000));
    prevTime = now;
    animTime += dt;

    // 1. Sliding glass entrance doors animation
    const doorSpeed = reducedMotion ? 10 : 3.2;
    doorOpen = THREE.MathUtils.damp(doorOpen, doorTargetOpen, doorSpeed, dt);
    doors.leftPanel.position.x = -0.78 - doorOpen * 1.42;
    doors.rightPanel.position.x = 0.78 + doorOpen * 1.42;

    // Automatic door open when exploring near entrance
    if (mode === 'explore' && Math.hypot(camera.position.x, camera.position.z - 7.5) < 3.2) {
      doorTargetOpen = 1;
    }

    // Subtle reusable helper for human breathing / blink / restrained speaking nod
    const animateHuman = (
      rig: HumanRig,
      isFocused: boolean,
      isSpeaking: boolean,
      phaseOffset: number
    ) => {
      rig.torsoPivot.scale.y = 1 + Math.sin(animTime * 2.0 + phaseOffset) * 0.011;
      const eyeCycle = (animTime + phaseOffset) % 4.6;
      const blinkScale = eyeCycle > 4.46 ? 0.12 : 1;
      rig.leftEye.scale.y = blinkScale;
      rig.rightEye.scale.y = blinkScale;

      if (isSpeaking) {
        rig.headPivot.rotation.x = Math.sin(animTime * 5.2 + phaseOffset) * 0.055;
        rig.headPivot.rotation.y = Math.sin(animTime * 2.4 + phaseOffset) * 0.04;
        rig.mouthMesh.scale.y = 1.0 + Math.abs(Math.sin(animTime * 9.5 + phaseOffset)) * 0.85;
        rig.rightArmPivot.rotation.x = -0.35 + Math.sin(animTime * 3.1 + phaseOffset) * 0.1;
      } else {
        rig.mouthMesh.scale.y = THREE.MathUtils.damp(rig.mouthMesh.scale.y, 1, 8, dt);
        const idleYaw = Math.sin(animTime * 0.65 + phaseOffset) * 0.06 * (isFocused ? 0.35 : 1);
        rig.headPivot.rotation.y = THREE.MathUtils.damp(rig.headPivot.rotation.y, idleYaw, 4.5, dt);
        rig.headPivot.rotation.x = THREE.MathUtils.damp(
          rig.headPivot.rotation.x,
          isFocused ? 0.01 : 0.04,
          4.5,
          dt
        );
      }
    };

    // 2. Receptionist, Consulting Doctor, and Pharmacy Staff natural animations
    const wantLook = mode === 'receptionist' || mode === 'computer' || nearTarget === 'receptionist';
    animateHuman(receptionist, wantLook, activeSpeaker === 'receptionist', 0);
    animateHuman(consultationRoom.doctor, mode === 'consultation', activeSpeaker === 'doctor', 1.7);
    animateHuman(pharmacyInterior.staff, mode === 'pharmacy', activeSpeaker === 'pharmacy', 3.1);

    // Gentle greeting wave on approach at reception
    if (greetingWave > 0.02) {
      greetingWave = Math.max(0, greetingWave - dt * 0.55);
      receptionist.rightArmPivot.rotation.z = -Math.sin(greetingWave * Math.PI * 2) * 0.25 - 0.35 * greetingWave;
      receptionist.rightArmPivot.rotation.x = -0.5 * greetingWave;
    } else if (activeSpeaker !== 'receptionist') {
      receptionist.rightArmPivot.rotation.z = THREE.MathUtils.damp(receptionist.rightArmPivot.rotation.z, 0, 5, dt);
      receptionist.rightArmPivot.rotation.x = THREE.MathUtils.damp(receptionist.rightArmPivot.rotation.x, 0, 5, dt);
    }

    // Hinged consultation doors open smoothly for the assigned/active doctor room
    doorRigsByDoctor.forEach((rig, docId) => {
      const isRoom101Doorway =
        (mode === 'transit_to_doctor' || mode === 'consultation') &&
        docId === currentDoctors[0]?.id;
      const target = openDoctorId === docId || isRoom101Doorway ? 1 : 0;
      const cur = THREE.MathUtils.damp(
        doorOpenAmountByDoctor.get(docId) ?? 0,
        target,
        reducedMotion ? 10 : 2.8,
        dt
      );
      doorOpenAmountByDoctor.set(docId, cur);
      rig.doorLeafPivot.rotation.y = -cur * 1.48;
    });

    // 3. Calm background clinician walking slowly along corridor
    if (!reducedMotion) {
      const patrol = Math.sin(animTime * 0.36);
      const facing = Math.cos(animTime * 0.36) >= 0 ? 0 : Math.PI;
      walkingStaff.group.position.z = -11.5 + patrol * 3.1;
      walkingStaff.group.rotation.y = facing;
      const swing = Math.sin(animTime * 3.8) * 0.26;
      walkingStaff.leftLeg.rotation.x = swing;
      walkingStaff.rightLeg.rotation.x = -swing;
      walkingStaff.leftArm.rotation.x = -swing * 0.6;
      walkingStaff.rightArm.rotation.x = swing * 0.6;
    }

    // 4. Camera kinematics
    if (mode === 'explore') {
      // Smooth keyboard/touch movement with AABB collision sliding
      let mx = moveInputX;
      let mz = moveInputZ;
      if (keys.has('w') || keys.has('arrowup')) mz += 1;
      if (keys.has('s') || keys.has('arrowdown')) mz -= 1;
      if (keys.has('d') || keys.has('arrowright')) mx += 1;
      if (keys.has('a') || keys.has('arrowleft')) mx -= 1;

      if (Math.abs(mx) > 0.01 || Math.abs(mz) > 0.01) {
        _forward.set(-Math.sin(yaw), 0, -Math.cos(yaw)).normalize();
        _right.set(Math.cos(yaw), 0, -Math.sin(yaw)).normalize();
        _moveDir.set(0, 0, 0).addScaledVector(_forward, mz).addScaledVector(_right, mx).normalize();
        const speed = 3.4 * dt;
        const nextX = camera.position.x + _moveDir.x * speed;
        const nextZ = camera.position.z + _moveDir.z * speed;
        if (!isBlocked(nextX, camera.position.z)) camera.position.x = nextX;
        if (!isBlocked(camera.position.x, nextZ)) camera.position.z = nextZ;
      }

      camera.position.y = THREE.MathUtils.damp(camera.position.y, EYE_HEIGHT, 6, dt);
      _euler.set(pitch, yaw, 0, 'YXZ');
      camera.quaternion.setFromEuler(_euler);
    } else {
      transitionElapsed += dt;
      const dampLambda = reducedMotion ? 16 : mode === 'entering' || mode === 'transit_to_doctor' ? 2.5 : 4.2;
      camera.position.x = THREE.MathUtils.damp(camera.position.x, camTargetPos.x, dampLambda, dt);
      camera.position.y = THREE.MathUtils.damp(camera.position.y, camTargetPos.y, dampLambda, dt);
      camera.position.z = THREE.MathUtils.damp(camera.position.z, camTargetPos.z, dampLambda, dt);

      camLookAt.x = THREE.MathUtils.damp(camLookAt.x, desiredLookAt.x, dampLambda, dt);
      camLookAt.y = THREE.MathUtils.damp(camLookAt.y, desiredLookAt.y, dampLambda, dt);
      camLookAt.z = THREE.MathUtils.damp(camLookAt.z, desiredLookAt.z, dampLambda, dt);
      camera.lookAt(camLookAt);

      if (mode === 'entering' && camera.position.distanceTo(camTargetPos) < 0.14) {
        _lookTarget.copy(camLookAt).sub(camera.position).normalize();
        yaw = Math.atan2(-_lookTarget.x, -_lookTarget.z);
        pitch = Math.asin(THREE.MathUtils.clamp(_lookTarget.y, -0.5, 0.5));
        setMode('explore');
      } else if (mode === 'transit_to_doctor' && camera.position.distanceTo(camTargetPos) < 0.22) {
        if (transitStep === 0) {
          transitStep = 1;
          camTargetPos.set(-0.6, EYE_HEIGHT, -8.8);
          desiredLookAt.set(-4.2, 1.4, -8.8);
        } else if (transitStep === 1) {
          transitStep = 2;
          camTargetPos.set(-3.45, 1.48, -8.8);
          desiredLookAt.set(-6.85, 1.28, -9.2);
        } else {
          setMode('consultation');
        }
      }
    }

    updateZoneAndProximity();
    renderer.render(scene, camera);

    if (isSoftwareGl) afterDraw(tick);
    else frameId = window.requestAnimationFrame(tick);
  };

  if (isSoftwareGl) {
    renderer.render(scene, camera);
    afterDraw(tick);
  } else {
    frameId = window.requestAnimationFrame(tick);
  }

  return {
    enterClinic: () => setMode('entering'),
    talkToReceptionist: () => setMode('receptionist'),
    focusComputer: () => setMode('computer'),
    returnToLobby: () => {
      openDoctorId = null;
      monitorCtrl.draw('standby');
      camera.position.set(0, EYE_HEIGHT, 4.4);
      _tempVec.set(0, 1.48, 0.4).sub(camera.position).normalize();
      yaw = Math.atan2(-_tempVec.x, -_tempVec.z);
      pitch = -0.02;
      camLookAt.set(0, 1.48, 0.4);
      setMode('explore');
    },
    goToWaitingSeated: () => {
      openDoctorId = null;
      setMode('waiting_seated');
    },
    enterAssignedConsultation: (doctorId, skipAnimation = false) => {
      const targetDoc =
        (doctorId ? currentDoctors.find((d) => d.id === doctorId) : undefined) ??
        currentDoctors[0];
      // Swing open Room 101 doorway into the modeled suite AND the assigned doctor's door if distinct
      openDoctorId = targetDoc?.id ?? (currentDoctors[0]?.id ?? null);
      if (targetDoc) {
        consultationRoom.setDoctorInfo(maxAniso, targetDoc.name, targetDoc.room);
      }
      if (skipAnimation || reducedMotion) {
        camera.position.set(-4.85, 1.24, -9.2);
        camLookAt.set(-6.85, 1.28, -9.2);
        setMode('consultation');
      } else {
        setMode('transit_to_doctor');
      }
    },
    goToPharmacy: () => {
      openDoctorId = null;
      setMode('pharmacy');
    },
    goToExit: () => {
      openDoctorId = null;
      setMode('leaving');
    },
    goToPreset: (preset) => {
      if (preset === 'entrance') setMode('entrance');
      else if (preset === 'reception') setMode('receptionist');
      else if (preset === 'waiting') setMode('waiting_seated');
      else if (preset === 'pharmacy') setMode('pharmacy');
      else if (preset === 'corridor') setMode('corridor');
      else if (preset === 'exit') setMode('leaving');
    },
    setMonitorState: (state, detail) => {
      monitorCtrl.draw(state, detail);
    },
    setSpeakerAnimation: (role) => {
      activeSpeaker = role;
    },
    setActiveDoctorInfo: (name, room, _department) => {
      consultationRoom.setDoctorInfo(maxAniso, name, room);
    },
    setMoveInput: (x, z) => {
      moveInputX = x;
      moveInputZ = z;
    },
    setGraphicsQuality: (nextQuality) => {
      if (quality === nextQuality || isSoftwareGl) return;
      quality = nextQuality;
      renderer.setPixelRatio(
        quality === 'high' ? Math.min(window.devicePixelRatio || 1, 2) : 1
      );
      renderer.shadowMap.enabled = quality === 'high';
      sunKey.castShadow = quality === 'high';
      renderer.shadowMap.needsUpdate = true;
    },
    setDoctors: (docs) => populateDoctorDoors(docs),
    triggerInteract: () => {
      if (mode === 'entrance') setMode('entering');
      else if (nearTarget) callbacks.onInteract?.(nearTarget);
    },
    dispose: () => {
      disposed = true;
      window.cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('resize', onResize);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);

      scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          mats.forEach((m) => m.dispose());
        }
      });
      envTexture.dispose();
      skyDomeTex.dispose();
      floorMaps.map.dispose();
      floorMaps.roughnessMap.dispose();
      floorMaps.bumpMap.dispose();
      ceilingTex.dispose();
      oakTex.dispose();
      wallTex.dispose();
      plazaMaps.map.dispose();
      plazaMaps.bumpMap.dispose();
      shadowTex.dispose();
      signTex.dispose();
      dirTex.dispose();
      exitSignTex.dispose();
      monitorCtrl.texture.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    },
  };
}
