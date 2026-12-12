import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { usePrefersReducedMotion } from './usePrefersReducedMotion';

interface HeroThreeSceneProps {
  scanBoost?: boolean;
}

interface InvoiceAssembly {
  group: THREE.Group;
  laserBar: THREE.Mesh;
  laserGlow: THREE.Mesh;
  dataShard: THREE.Mesh;
  basePos: THREE.Vector3;
  baseRot: THREE.Euler;
  phase: number;
  speed: number;
}

const _pointerTarget = new THREE.Vector2(0, 0);
const _pointerCurrent = new THREE.Vector2(0, 0);

function detectSoftwareGl(): boolean {
  try {
    const probeCanvas = document.createElement('canvas');
    const gl = probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function createInvoiceTexture(variant: 'gst' | 'usd' | 'multi', maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 680;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    // Obsidian technical document background
    const grad = ctx.createLinearGradient(0, 0, 0, 680);
    grad.addColorStop(0, '#0e1628');
    grad.addColorStop(1, '#090e1a');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 680);

    // Subtle grid lines
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
    ctx.lineWidth = 1;
    for (let x = 24; x < 512; x += 32) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, 680);
      ctx.stroke();
    }
    for (let y = 24; y < 680; y += 32) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(512, y);
      ctx.stroke();
    }

    // Header band
    ctx.fillStyle = variant === 'gst' ? '#a3e635' : variant === 'usd' ? '#fbbf24' : '#38bdf8';
    ctx.fillRect(32, 34, 96, 8);
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 20px monospace';
    ctx.fillText(
      variant === 'gst'
        ? 'TAX INVOICE · GST'
        : variant === 'usd'
          ? 'COMMERCIAL INVOICE'
          : 'MULTI-PAGE LEDGER',
      32,
      72
    );

    ctx.fillStyle = 'rgba(203, 213, 225, 0.7)';
    ctx.font = '14px monospace';
    ctx.fillText(
      variant === 'gst'
        ? 'GSTIN 29AABCB4129M1Z5'
        : variant === 'usd'
          ? 'INV #CPP-2026-309'
          : 'INV #NLC-8821-FR',
      32,
      100
    );

    // OCR highlight boxes around header fields
    ctx.strokeStyle = 'rgba(163, 230, 53, 0.72)';
    ctx.lineWidth = 2;
    ctx.strokeRect(28, 126, 210, 56);
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.7)';
    ctx.strokeRect(262, 126, 218, 56);

    ctx.fillStyle = 'rgba(226, 232, 240, 0.78)';
    ctx.font = '13px monospace';
    ctx.fillText('DATE: 2026-11-18', 40, 150);
    ctx.fillText('PO:   PO-88421', 40, 170);
    ctx.fillText(variant === 'gst' ? 'CUR: INR' : 'CUR: USD', 274, 150);
    ctx.fillText('CONF: 98.4%', 274, 170);

    // Line items skeleton bars + OCR bounds
    ctx.fillStyle = 'rgba(30, 41, 59, 0.75)';
    ctx.fillRect(32, 208, 448, 30);
    ctx.fillStyle = 'rgba(148, 163, 184, 0.85)';
    ctx.font = '12px monospace';
    ctx.fillText('ITEM DESCRIPTION             QTY    AMOUNT', 44, 227);

    const rows = [
      { label: '01 CNC Precision Bearing', amt: variant === 'gst' ? '26,400.00' : '540.00' },
      { label: '02 High-Temp Ceramic Seal', amt: variant === 'gst' ? '17,600.00' : '210.00' },
      { label: '03 Freight & Packaging', amt: variant === 'gst' ? '   850.00' : ' 40.00' },
    ];
    rows.forEach((row, idx) => {
      const y = 258 + idx * 54;
      ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
      ctx.fillRect(32, y, 448, 40);
      ctx.strokeStyle = 'rgba(163, 230, 53, 0.35)';
      ctx.lineWidth = 1;
      ctx.strokeRect(32, y, 448, 40);

      ctx.fillStyle = '#e2e8f0';
      ctx.font = '13px monospace';
      ctx.fillText(row.label, 44, y + 25);
      ctx.fillStyle = '#a3e635';
      ctx.fillText(row.amt, 385, y + 25);
    });

    // Tax / GST symmetry block
    ctx.fillStyle = 'rgba(20, 29, 48, 0.9)';
    ctx.fillRect(32, 442, 448, 86);
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.55)';
    ctx.strokeRect(32, 442, 448, 86);

    ctx.fillStyle = '#fbbf24';
    ctx.font = '13px monospace';
    ctx.fillText(
      variant === 'gst'
        ? 'CGST (9%): 3,960.00   |   SGST (9%): 3,960.00'
        : 'TAX RATE (8%): 60.00  |   DISCOUNT: -25.00',
      44,
      474
    );
    ctx.fillStyle = 'rgba(148, 163, 184, 0.85)';
    ctx.fillText('ARITHMETIC TOLERANCE: ±0.05 VERIFIED', 44, 504);

    // Grand total highlight block
    ctx.fillStyle = 'rgba(163, 230, 53, 0.14)';
    ctx.fillRect(32, 552, 448, 84);
    ctx.strokeStyle = '#a3e635';
    ctx.lineWidth = 2;
    ctx.strokeRect(32, 552, 448, 84);

    ctx.fillStyle = '#94a3b8';
    ctx.font = '12px monospace';
    ctx.fillText('RECONCILED GRAND TOTAL', 48, 580);
    ctx.fillStyle = '#a3e635';
    ctx.font = 'bold 26px monospace';
    ctx.fillText(variant === 'gst' ? 'INR 51,770.00' : 'USD 825.00', 48, 616);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = Math.max(1, maxAnisotropy);
  texture.needsUpdate = true;
  return texture;
}

function createChamferPlateGeometry(width: number, height: number, depth: number, chamfer: number): THREE.ExtrudeGeometry {
  const hw = width / 2;
  const hh = height / 2;
  const shape = new THREE.Shape();
  shape.moveTo(-hw + chamfer, -hh);
  shape.lineTo(hw - chamfer, -hh);
  shape.lineTo(hw, -hh + chamfer);
  shape.lineTo(hw, hh - chamfer);
  shape.lineTo(hw - chamfer, hh);
  shape.lineTo(-hw + chamfer, hh);
  shape.lineTo(-hw, hh - chamfer);
  shape.lineTo(-hw, -hh + chamfer);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.015,
    bevelSize: 0.015,
    bevelSegments: 2,
  });
  geo.center();
  return geo;
}

export function HeroThreeScene({ scanBoost = false }: HeroThreeSceneProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const scanBoostRef = useRef<boolean>(scanBoost);
  const reducedMotion = usePrefersReducedMotion();
  const [webglReady, setWebglReady] = useState(true);

  useEffect(() => {
    scanBoostRef.current = scanBoost;
  }, [scanBoost]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareGl();

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglReady(false);
      return;
    }

    const getSize = () => ({
      w: Math.max(container.clientWidth || window.innerWidth, 320),
      h: Math.max(container.clientHeight || window.innerHeight, 320),
    });

    const { w, h } = getSize();
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h);
    renderer.shadowMap.enabled = false;
    renderer.setClearColor(0x07090e, 0);

    container.innerHTML = '';
    container.appendChild(renderer.domElement);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x07090e, 0.048);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTarget = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(44, w / h, 0.1, 100);
    camera.position.set(0, 0.25, 11.2);

    // 3-Point + Warm/Cool Contrast Lighting
    const hemi = new THREE.HemisphereLight(0x88b4ff, 0x0b0f1c, 0.95);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xffcf87, 1.85);
    keyLight.position.set(5, 7, 6);
    scene.add(keyLight);

    const rimLight = new THREE.PointLight(0xa3e635, 3.4, 24, 1.5);
    rimLight.position.set(-5.2, 2.8, 4.5);
    scene.add(rimLight);

    const amberLight = new THREE.PointLight(0xf59e0b, 2.8, 26, 1.5);
    amberLight.position.set(5.4, -1.6, 4.2);
    scene.add(amberLight);

    const disposableGeos: THREE.BufferGeometry[] = [];
    const disposableMats: THREE.Material[] = [];
    const disposableTextures: THREE.Texture[] = [];

    const maxAniso = isSoftwareGl ? 1 : renderer.capabilities.getMaxAnisotropy();

    // Shared Materials & Geometries for Composite 3D Invoices
    const plateGeo = createChamferPlateGeometry(2.3, 3.05, 0.07, 0.14);
    const sheetGeo = new THREE.PlaneGeometry(2.06, 2.75);
    const frameGeo = new THREE.EdgesGeometry(plateGeo, 20);
    const cornerGeo = new THREE.BoxGeometry(0.28, 0.055, 0.08);
    const laserBarGeo = new THREE.BoxGeometry(2.26, 0.032, 0.04);
    const laserGlowGeo = new THREE.PlaneGeometry(2.14, 0.34);
    const shardGeo = createChamferPlateGeometry(0.92, 0.42, 0.05, 0.07);
    disposableGeos.push(plateGeo, sheetGeo, frameGeo, cornerGeo, laserBarGeo, laserGlowGeo, shardGeo);

    const obsidianMat = new THREE.MeshPhysicalMaterial({
      color: 0x0f1626,
      metalness: 0.72,
      roughness: 0.32,
      clearcoat: 0.65,
      clearcoatRoughness: 0.2,
    });
    const metalTrimMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      metalness: 0.9,
      roughness: 0.2,
    });
    const frameWireMat = new THREE.LineBasicMaterial({
      color: 0xa3e635,
      transparent: true,
      opacity: 0.35,
    });
    const shardMat = new THREE.MeshPhysicalMaterial({
      color: 0x162238,
      emissive: 0x365314,
      emissiveIntensity: 0.55,
      metalness: 0.45,
      roughness: 0.25,
      transparent: true,
      opacity: 0.88,
    });
    disposableMats.push(obsidianMat, metalTrimMat, frameWireMat, shardMat);

    const assemblies: InvoiceAssembly[] = [];
    const configs: Array<{
      variant: 'gst' | 'usd' | 'multi';
      pos: THREE.Vector3;
      rot: THREE.Euler;
      scale: number;
      phase: number;
      speed: number;
      accent: number;
    }> = [
      {
        variant: 'gst',
        pos: new THREE.Vector3(-5.45, 0.5, -0.85),
        rot: new THREE.Euler(-0.06, 0.42, 0.04),
        scale: 0.92,
        phase: 0.0,
        speed: 0.92,
        accent: 0xa3e635,
      },
      {
        variant: 'usd',
        pos: new THREE.Vector3(5.45, 0.25, -0.95),
        rot: new THREE.Euler(0.05, -0.44, -0.04),
        scale: 0.9,
        phase: 2.1,
        speed: 0.78,
        accent: 0xfbbf24,
      },
      {
        variant: 'multi',
        pos: new THREE.Vector3(5.6, 2.75, -4.6),
        rot: new THREE.Euler(0.14, -0.34, 0.06),
        scale: 0.7,
        phase: 4.2,
        speed: 0.65,
        accent: 0x38bdf8,
      },
    ];

    configs.forEach((cfg) => {
      const group = new THREE.Group();
      group.position.copy(cfg.pos);
      group.rotation.copy(cfg.rot);
      group.scale.setScalar(cfg.scale);

      // 1. Primary beveled obsidian plate
      const plate = new THREE.Mesh(plateGeo, obsidianMat);
      group.add(plate);

      // 2. Invoice procedural texture face (offset to avoid z-fighting)
      const tex = createInvoiceTexture(cfg.variant, maxAniso);
      disposableTextures.push(tex);
      const sheetMat = new THREE.MeshStandardMaterial({
        map: tex,
        color: 0xffffff,
        roughness: 0.55,
        metalness: 0.1,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      });
      disposableMats.push(sheetMat);
      const sheet = new THREE.Mesh(sheetGeo, sheetMat);
      sheet.position.z = 0.056;
      group.add(sheet);

      // 3. Metallic corner brackets (4 corners)
      const cornerOffsets: Array<[number, number, number]> = [
        [-1.02, 1.46, 0],
        [1.02, 1.46, 0],
        [-1.02, -1.46, 0],
        [1.02, -1.46, 0],
      ];
      cornerOffsets.forEach(([cx, cy, cz]) => {
        const bracket = new THREE.Mesh(cornerGeo, metalTrimMat);
        bracket.position.set(cx, cy, cz + 0.04);
        group.add(bracket);
      });

      // 4. Wireframe HUD border
      const wire = new THREE.LineSegments(frameGeo, frameWireMat);
      wire.scale.set(1.03, 1.03, 1.03);
      group.add(wire);

      // 5. Animated scanning laser bar + glow wash
      const laserMat = new THREE.MeshBasicMaterial({
        color: cfg.accent,
        transparent: true,
        opacity: 0.92,
      });
      const glowMat = new THREE.MeshBasicMaterial({
        color: cfg.accent,
        transparent: true,
        opacity: 0.16,
        depthWrite: false,
      });
      disposableMats.push(laserMat, glowMat);

      const laserBar = new THREE.Mesh(laserBarGeo, laserMat);
      laserBar.position.z = 0.095;
      group.add(laserBar);

      const laserGlow = new THREE.Mesh(laserGlowGeo, glowMat);
      laserGlow.position.z = 0.088;
      group.add(laserGlow);

      // 6. Floating extracted data shard hovering alongside
      const dataShard = new THREE.Mesh(shardGeo, shardMat);
      dataShard.position.set(cfg.pos.x < 0 ? 1.55 : -1.55, 0.65, 0.35);
      group.add(dataShard);

      scene.add(group);
      assemblies.push({
        group,
        laserBar,
        laserGlow,
        dataShard,
        basePos: cfg.pos.clone(),
        baseRot: cfg.rot.clone(),
        phase: cfg.phase,
        speed: cfg.speed,
      });
    });

    // Instanced Translucent Data Panels orbiting in background depth
    const panelCount = 22;
    const microPanelGeo = createChamferPlateGeometry(0.46, 0.28, 0.024, 0.04);
    const microPanelMat = new THREE.MeshPhysicalMaterial({
      color: 0x1e293b,
      emissive: 0x1e293b,
      emissiveIntensity: 0.35,
      metalness: 0.6,
      roughness: 0.25,
      transparent: true,
      opacity: 0.58,
    });
    disposableGeos.push(microPanelGeo);
    disposableMats.push(microPanelMat);

    const panelInstanced = new THREE.InstancedMesh(microPanelGeo, microPanelMat, panelCount);
    panelInstanced.frustumCulled = false;
    const panelSeeds: Array<{ pos: THREE.Vector3; rot: THREE.Vector3; phase: number; radius: number }> = [];
    const dummy = new THREE.Object3D();
    for (let i = 0; i < panelCount; i++) {
      const angle = (i / panelCount) * Math.PI * 2;
      const radius = 5.4 + (i % 4) * 1.15;
      const px = Math.cos(angle) * radius * 1.25;
      const py = Math.sin(angle * 2) * 2.4 + ((i % 3) - 1) * 0.9;
      const pz = -2.8 - (i % 5) * 1.1;
      panelSeeds.push({
        pos: new THREE.Vector3(px, py, pz),
        rot: new THREE.Vector3((i % 5) * 0.14, angle * 0.5, (i % 3) * 0.12),
        phase: i * 0.65,
        radius,
      });
      dummy.position.set(px, py, pz);
      dummy.rotation.set(panelSeeds[i].rot.x, panelSeeds[i].rot.y, panelSeeds[i].rot.z);
      dummy.updateMatrix();
      panelInstanced.setMatrixAt(i, dummy.matrix);
    }
    panelInstanced.instanceMatrix.needsUpdate = true;
    scene.add(panelInstanced);

    // Particle Constellation + Neural Connections
    const nodeCount = isSoftwareGl ? 68 : 110;
    const nodePos = new Float32Array(nodeCount * 3);
    const nodeBase = new Float32Array(nodeCount * 3);
    const nodeColors = new Float32Array(nodeCount * 3);
    for (let i = 0; i < nodeCount; i++) {
      const x = (Math.random() - 0.5) * 22;
      const y = (Math.random() - 0.5) * 12;
      const z = -1.5 - Math.random() * 7.5;
      nodePos[i * 3] = x;
      nodePos[i * 3 + 1] = y;
      nodePos[i * 3 + 2] = z;
      nodeBase[i * 3] = x;
      nodeBase[i * 3 + 1] = y;
      nodeBase[i * 3 + 2] = z;

      const isLime = i % 4 === 0;
      const isAmber = i % 6 === 0;
      nodeColors[i * 3] = isLime ? 0.64 : isAmber ? 0.98 : 0.65;
      nodeColors[i * 3 + 1] = isLime ? 0.9 : isAmber ? 0.75 : 0.72;
      nodeColors[i * 3 + 2] = isLime ? 0.21 : isAmber ? 0.14 : 0.85;
    }

    const pointsGeo = new THREE.BufferGeometry();
    pointsGeo.setAttribute('position', new THREE.BufferAttribute(nodePos, 3));
    pointsGeo.setAttribute('color', new THREE.BufferAttribute(nodeColors, 3));
    const pointsMat = new THREE.PointsMaterial({
      size: 0.085,
      vertexColors: true,
      transparent: true,
      opacity: 0.82,
      sizeAttenuation: true,
    });
    disposableGeos.push(pointsGeo);
    disposableMats.push(pointsMat);

    const pointsMesh = new THREE.Points(pointsGeo, pointsMat);
    scene.add(pointsMesh);

    // Build static topology of close neural network links
    const edgeIndices: number[] = [];
    for (let i = 0; i < nodeCount; i++) {
      let links = 0;
      for (let j = i + 1; j < nodeCount && links < 3; j++) {
        const dx = nodeBase[i * 3] - nodeBase[j * 3];
        const dy = nodeBase[i * 3 + 1] - nodeBase[j * 3 + 1];
        const dz = nodeBase[i * 3 + 2] - nodeBase[j * 3 + 2];
        if (dx * dx + dy * dy + dz * dz < 8.5) {
          edgeIndices.push(i, j);
          links++;
        }
      }
    }
    const linePositions = new Float32Array(edgeIndices.length * 3);
    const linesGeo = new THREE.BufferGeometry();
    linesGeo.setAttribute('position', new THREE.BufferAttribute(linePositions, 3));
    const linesMat = new THREE.LineBasicMaterial({
      color: 0xa3e635,
      transparent: true,
      opacity: 0.14,
      depthWrite: false,
    });
    disposableGeos.push(linesGeo);
    disposableMats.push(linesMat);

    const networkLines = new THREE.LineSegments(linesGeo, linesMat);
    scene.add(networkLines);

    // Track pointer & scroll cleanly
    const onPointerMove = (e: PointerEvent) => {
      _pointerTarget.x = (e.clientX / window.innerWidth) * 2 - 1;
      _pointerTarget.y = -(e.clientY / window.innerHeight) * 2 + 1;
    };

    const onResize = () => {
      const next = getSize();
      camera.aspect = next.w / next.h;
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(next.w, next.h);
    };

    const onContextLost = (e: Event) => {
      e.preventDefault();
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('resize', onResize);
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    const startTs = performance.now();
    let prevTs = startTs;
    let frameId = 0;
    let disposed = false;

    const updateScene = (dt: number, elapsed: number) => {
      const scrollRatio = Math.min(1.5, window.scrollY / Math.max(window.innerHeight, 600));

      _pointerCurrent.x = THREE.MathUtils.damp(_pointerCurrent.x, _pointerTarget.x, 4.5, dt);
      _pointerCurrent.y = THREE.MathUtils.damp(_pointerCurrent.y, _pointerTarget.y, 4.5, dt);

      camera.position.x = THREE.MathUtils.damp(camera.position.x, _pointerCurrent.x * 0.75, 4.0, dt);
      camera.position.y = THREE.MathUtils.damp(
        camera.position.y,
        0.25 + _pointerCurrent.y * 0.42 - scrollRatio * 1.4,
        4.0,
        dt
      );
      camera.lookAt(0, -scrollRatio * 0.7, -1.2);

      const boostMult = scanBoostRef.current ? 1.85 : 1.0;

      // Animate composite 3D invoices & scanning lasers
      for (const asm of assemblies) {
        const t = elapsed * asm.speed + asm.phase;
        asm.group.position.x = asm.basePos.x + Math.sin(t * 0.45) * 0.12;
        asm.group.position.y = asm.basePos.y + Math.sin(t * 0.7) * 0.2 + scrollRatio * 0.8;
        asm.group.rotation.y = asm.baseRot.y + Math.sin(t * 0.4) * 0.1 + _pointerCurrent.x * 0.14;
        asm.group.rotation.x = asm.baseRot.x + Math.cos(t * 0.5) * 0.05 - _pointerCurrent.y * 0.08;

        const scanY = Math.sin(elapsed * 1.65 * boostMult + asm.phase) * 1.24;
        asm.laserBar.position.y = scanY;
        asm.laserGlow.position.y = scanY;

        asm.dataShard.position.y = 0.65 + Math.cos(t * 1.1) * 0.18;
        asm.dataShard.rotation.y = Math.sin(t * 0.8) * 0.28;
      }

      // Animate translucent data panels
      for (let i = 0; i < panelCount; i++) {
        const seed = panelSeeds[i];
        const t = elapsed * 0.45 + seed.phase;
        dummy.position.set(
          seed.pos.x + Math.sin(t) * 0.22,
          seed.pos.y + Math.cos(t * 0.85) * 0.28,
          seed.pos.z
        );
        dummy.rotation.set(
          seed.rot.x + Math.sin(t * 0.5) * 0.08,
          seed.rot.y + t * 0.18,
          seed.rot.z
        );
        dummy.updateMatrix();
        panelInstanced.setMatrixAt(i, dummy.matrix);
      }
      panelInstanced.instanceMatrix.needsUpdate = true;

      // Animate neural particles + connecting edges
      const posAttr = pointsGeo.getAttribute('position') as THREE.BufferAttribute;
      const lineAttr = linesGeo.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < nodeCount; i++) {
        const ix = i * 3;
        const bx = nodeBase[ix];
        const by = nodeBase[ix + 1];
        const bz = nodeBase[ix + 2];
        posAttr.array[ix] = bx + Math.sin(elapsed * 0.42 + i) * 0.24 + _pointerCurrent.x * 0.25;
        posAttr.array[ix + 1] = by + Math.cos(elapsed * 0.36 + i * 0.7) * 0.2 + _pointerCurrent.y * 0.18;
        posAttr.array[ix + 2] = bz;
      }
      posAttr.needsUpdate = true;

      for (let e = 0; e < edgeIndices.length; e++) {
        const idx = edgeIndices[e] * 3;
        lineAttr.array[e * 3] = posAttr.array[idx];
        lineAttr.array[e * 3 + 1] = posAttr.array[idx + 1];
        lineAttr.array[e * 3 + 2] = posAttr.array[idx + 2];
      }
      lineAttr.needsUpdate = true;
    };

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = typeof gl.fenceSync === 'function' ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync && typeof gl.deleteSync === 'function') gl.deleteSync(sync);
          return;
        }
        const state = sync && typeof gl.getSyncParameter === 'function'
          ? gl.getSyncParameter(sync, gl.SYNC_STATUS)
          : gl.SIGNALED;
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 6);
        } else {
          if (sync && typeof gl.deleteSync === 'function') gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 6);
    };

    const tick = () => {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min((now - prevTs) / 1000, 0.05);
      prevTs = now;
      const elapsed = (now - startTs) / 1000;
      if (!document.hidden) {
        updateScene(dt, elapsed);
        renderer.render(scene, camera);
      }
      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = window.requestAnimationFrame(tick);
      }
    };

    // Draw initial crisp frame immediately
    updateScene(0.016, 0.2);
    renderer.render(scene, camera);

    if (!reducedMotion) {
      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = window.requestAnimationFrame(tick);
      }
    }

    return () => {
      disposed = true;
      window.cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('resize', onResize);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);

      disposableGeos.forEach((g) => g.dispose());
      disposableMats.forEach((m) => m.dispose());
      disposableTextures.forEach((t) => t.dispose());
      envTarget.dispose();
      renderer.dispose();
      if (renderer.domElement.parentElement === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [reducedMotion]);

  if (!webglReady) {
    return null;
  }

  return (
    <div
      ref={mountRef}
      data-testid="hero-three-scene"
      aria-hidden="true"
      className="fixed inset-0 z-[1] pointer-events-none"
    />
  );
}
