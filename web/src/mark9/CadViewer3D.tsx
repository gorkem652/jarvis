// 🛠️ STARK MARK IX — 3B PBR CAD GÖRÜNTÜLEYİCİ + GERÇEK .STL 3B YAZICI DIŞA AKTARICI
import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

export interface CadPartSpec {
  ad: string;
  tip: 'box' | 'cylinder' | 'cone' | 'sphere' | 'torus' | 'gear';
  pos: [number, number, number];
  rot: [number, number, number];
  size: [number, number, number];
  explode: [number, number, number];
  color: string;
  metalness?: number;
  roughness?: number;
  emissive?: string;
}

function makeGearGeometry(outerR: number, depth: number, teethRaw: number): THREE.BufferGeometry {
  const teeth = Math.max(8, Math.min(24, Math.round(teethRaw || 12)));
  const innerR = outerR * 0.78;
  const shape = new THREE.Shape();
  for (let i = 0; i < teeth; i++) {
    const a0 = (i / teeth) * Math.PI * 2;
    const a1 = ((i + 0.25) / teeth) * Math.PI * 2;
    const a2 = ((i + 0.5) / teeth) * Math.PI * 2;
    const a3 = ((i + 0.75) / teeth) * Math.PI * 2;
    const pts: [number, number][] = [
      [Math.cos(a0) * innerR, Math.sin(a0) * innerR],
      [Math.cos(a1) * outerR, Math.sin(a1) * outerR],
      [Math.cos(a2) * outerR, Math.sin(a2) * outerR],
      [Math.cos(a3) * innerR, Math.sin(a3) * innerR],
    ];
    if (i === 0) shape.moveTo(pts[0][0], pts[0][1]);
    else shape.lineTo(pts[0][0], pts[0][1]);
    shape.lineTo(pts[1][0], pts[1][1]);
    shape.lineTo(pts[2][0], pts[2][1]);
    shape.lineTo(pts[3][0], pts[3][1]);
  }
  shape.closePath();
  const hole = new THREE.Path();
  hole.absarc(0, 0, Math.max(0.06, outerR * 0.28), 0, Math.PI * 2, true);
  shape.holes.push(hole);
  const geo = new THREE.ExtrudeGeometry(shape, { depth: Math.max(0.06, depth), bevelEnabled: true, bevelThickness: 0.015, bevelSize: 0.015, bevelSegments: 2 });
  geo.center();
  return geo;
}

function buildPartGeometry(p: CadPartSpec): THREE.BufferGeometry {
  const [a, b, c] = p.size.map(v => Math.max(0.04, Math.min(4, Math.abs(v) || 0.4)));
  if (p.tip === 'cylinder') return new THREE.CylinderGeometry(a, c || a, b, 28);
  if (p.tip === 'cone') return new THREE.ConeGeometry(a, b, 28);
  if (p.tip === 'sphere') return new THREE.SphereGeometry(a, 24, 18);
  if (p.tip === 'torus') return new THREE.TorusGeometry(a, Math.max(0.03, Math.min(a * 0.45, b)), 16, 40);
  if (p.tip === 'gear') return makeGearGeometry(a, b, p.size[2] || 12);
  return new THREE.BoxGeometry(a, b, c);
}

/** Three.js sahnesindeki tüm mesh'leri gerçek 3B yazıcıya hazır Binary .STL dosyasına dönüştürür (mm ölçekli) */
export function exportCadPartsToStl(parts: CadPartSpec[], filename: string, scaleMm = 45) {
  const root = new THREE.Group();
  for (const p of parts) {
    const m = new THREE.Mesh(buildPartGeometry(p));
    m.position.set(...p.pos);
    m.rotation.set(...p.rot);
    root.add(m);
  }
  root.updateMatrixWorld(true);

  const triangles: { n: THREE.Vector3; v1: THREE.Vector3; v2: THREE.Vector3; v3: THREE.Vector3 }[] = [];
  const vA = new THREE.Vector3(), vB = new THREE.Vector3(), vC = new THREE.Vector3();
  const cb = new THREE.Vector3(), ab = new THREE.Vector3();

  root.traverse(obj => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || !mesh.geometry) return;
    const g = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry;
    const pos = g.getAttribute('position');
    if (!pos) return;
    const mat = mesh.matrixWorld;
    for (let i = 0; i + 2 < pos.count; i += 3) {
      vA.fromBufferAttribute(pos, i).applyMatrix4(mat).multiplyScalar(scaleMm);
      vB.fromBufferAttribute(pos, i + 1).applyMatrix4(mat).multiplyScalar(scaleMm);
      vC.fromBufferAttribute(pos, i + 2).applyMatrix4(mat).multiplyScalar(scaleMm);
      cb.subVectors(vC, vB);
      ab.subVectors(vA, vB);
      const n = cb.cross(ab).normalize().clone();
      triangles.push({ n, v1: vA.clone(), v2: vB.clone(), v3: vC.clone() });
    }
    if (g !== mesh.geometry) g.dispose();
  });

  const buf = new ArrayBuffer(84 + triangles.length * 50);
  const view = new DataView(buf);
  const header = 'Jarvis Mark IX Parametric 3D CAD Binary STL';
  for (let i = 0; i < header.length; i++) view.setUint8(i, header.charCodeAt(i));
  view.setUint32(80, triangles.length, true);

  let off = 84;
  for (const t of triangles) {
    view.setFloat32(off, t.n.x, true); off += 4;
    view.setFloat32(off, t.n.y, true); off += 4;
    view.setFloat32(off, t.n.z, true); off += 4;
    for (const v of [t.v1, t.v2, t.v3]) {
      view.setFloat32(off, v.x, true); off += 4;
      view.setFloat32(off, v.y, true); off += 4;
      view.setFloat32(off, v.z, true); off += 4;
    }
    view.setUint16(off, 0, true); off += 2;
  }

  root.traverse(obj => { const m = obj as THREE.Mesh; if (m.geometry) m.geometry.dispose(); });

  const blob = new Blob([buf], { type: 'application/octet-stream' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `${filename.replace(/[^a-zA-Z0-9ğüşıöçĞÜŞİÖÇ_-]+/g, '_')}.stl`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1500);
}

export function CadViewer3D({
  parts,
  explode,
  wireframe,
}: {
  parts: CadPartSpec[];
  explode: number;
  wireframe: boolean;
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const explodeRef = useRef(explode);
  explodeRef.current = explode;

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.setClearColor(0x040915, 1);
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;

    const camera = new THREE.PerspectiveCamera(40, host.clientWidth / Math.max(1, host.clientHeight), 0.1, 80);
    camera.position.set(0, 1.35, 5.2);
    camera.lookAt(0, 0, 0);

    scene.add(new THREE.AmbientLight(0xdbeafe, 0.5));
    const key = new THREE.DirectionalLight(0xfff5e0, 2.2);
    key.position.set(4, 6, 5);
    scene.add(key);
    const rim = new THREE.DirectionalLight(0x38bdf8, 1.4);
    rim.position.set(-4, 2, -4);
    scene.add(rim);

    // CAD Blueprint Zemin Izgarası
    const grid = new THREE.GridHelper(6.5, 22, 0x38bdf8, 0x132a46);
    grid.position.y = -1.25;
    scene.add(grid);

    const root = new THREE.Group();
    scene.add(root);

    const entries = parts.map(p => {
      const geo = buildPartGeometry(p);
      const col = new THREE.Color(p.color || '#64748b');
      const mat = wireframe
        ? new THREE.MeshBasicMaterial({ color: 0x5ef2ff, wireframe: true, transparent: true, opacity: 0.72 })
        : new THREE.MeshPhysicalMaterial({
            color: col,
            metalness: p.metalness ?? 0.82,
            roughness: p.roughness ?? 0.25,
            clearcoat: 0.65,
            emissive: p.emissive ? new THREE.Color(p.emissive) : new THREE.Color(0x000000),
            emissiveIntensity: p.emissive ? 1.2 : 0,
          });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(...p.pos);
      mesh.rotation.set(...p.rot);
      if (!wireframe) {
        const edge = new THREE.LineSegments(
          new THREE.EdgesGeometry(geo, 28),
          new THREE.LineBasicMaterial({ color: 0x7ee7ff, transparent: true, opacity: 0.22 }),
        );
        mesh.add(edge);
      }
      root.add(mesh);
      return {
        mesh,
        base: new THREE.Vector3(...p.pos),
        exp: new THREE.Vector3(...p.explode),
      };
    });

    let rotY = 0.55;
    let rotX = 0.18;
    let dragging = false;
    let lx = 0, ly = 0;

    const onDown = (e: PointerEvent) => { dragging = true; lx = e.clientX; ly = e.clientY; };
    const onMove = (e: PointerEvent) => {
      if (!dragging) return;
      rotY += (e.clientX - lx) * 0.01;
      rotX = Math.max(-1.0, Math.min(1.0, rotX + (e.clientY - ly) * 0.01));
      lx = e.clientX; ly = e.clientY;
    };
    const onUp = () => { dragging = false; };

    const dom = renderer.domElement;
    dom.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);

    const resize = () => {
      const w = Math.max(1, host.clientWidth);
      const h = Math.max(1, host.clientHeight);
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    const ro = new ResizeObserver(resize);
    ro.observe(host);
    resize();

    let raf = 0;
    let smoothExp = explodeRef.current;
    const loop = () => {
      raf = requestAnimationFrame(loop);
      if (!dragging) rotY += 0.0055;
      root.rotation.y = rotY;
      root.rotation.x = rotX;
      smoothExp += (explodeRef.current - smoothExp) * 0.14;
      for (const e of entries) {
        e.mesh.position.copy(e.base).addScaledVector(e.exp, smoothExp);
      }
      renderer.render(scene, camera);
    };
    raf = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      dom.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      envTex.dispose();
      pmrem.dispose();
      scene.traverse(o => {
        const m = o as THREE.Mesh;
        if (m.geometry) m.geometry.dispose();
        const mt = m.material as THREE.Material | THREE.Material[] | undefined;
        if (Array.isArray(mt)) mt.forEach(x => x.dispose());
        else if (mt) mt.dispose();
      });
      renderer.dispose();
      dom.remove();
    };
  }, [parts, wireframe]);

  return <div ref={hostRef} className="m7-canvas-box" style={{ height: 340 }} />;
}
