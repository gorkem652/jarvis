// 🧠 3B Nöral Hafıza Evreni (Three.js Etkileşimli Bilgi Grafiği)
import { useEffect, useRef } from 'react';
import * as THREE from 'three';

export interface BrainNodeItem {
  id: string;
  baslik: string;
  icerik: string;
  kategori: 'not' | 'hafiza' | 'rapor' | 'kod' | 'web';
  etiketler: string[];
  tarih: string;
  silinebilir?: boolean;
}

export interface BrainEdgeItem {
  kaynak: string;
  hedef: string;
  agirlik: number;
  ortak: string[];
}

const CAT_COLOR: Record<BrainNodeItem['kategori'], number> = {
  not: 0xf0be6a,
  hafiza: 0x5ef2ff,
  rapor: 0xa78bfa,
  kod: 0x4ade80,
  web: 0xfb7185,
};

export function Brain3DCanvas({
  nodes,
  edges,
  highlightedIds,
  selectedId,
  onSelect,
}: {
  nodes: BrainNodeItem[];
  edges: BrainEdgeItem[];
  highlightedIds: string[];
  selectedId: string | null;
  onSelect: (node: BrainNodeItem) => void;
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const hlRef = useRef<Set<string>>(new Set(highlightedIds));
  const selRef = useRef<string | null>(selectedId);
  hlRef.current = new Set(highlightedIds);
  selRef.current = selectedId;

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setClearColor(0x03060f, 1);
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(48, host.clientWidth / Math.max(1, host.clientHeight), 0.1, 200);
    camera.position.set(0, 0, 15.5);

    scene.add(new THREE.AmbientLight(0xdbeafe, 0.9));
    const pLight = new THREE.PointLight(0xf0be6a, 2.4, 40);
    pLight.position.set(6, 8, 10);
    scene.add(pLight);
    const pLight2 = new THREE.PointLight(0x5ef2ff, 1.8, 40);
    pLight2.position.set(-8, -6, 6);
    scene.add(pLight2);

    // Arka plan yıldız tozu
    const starGeo = new THREE.BufferGeometry();
    const starPos = new Float32Array(450 * 3);
    for (let i = 0; i < 450; i++) {
      starPos[i * 3] = (Math.random() - 0.5) * 60;
      starPos[i * 3 + 1] = (Math.random() - 0.5) * 40;
      starPos[i * 3 + 2] = (Math.random() - 0.5) * 40 - 10;
    }
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    scene.add(new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0x94a3b8, size: 0.12, transparent: true, opacity: 0.45 })));

    const root = new THREE.Group();
    scene.add(root);

    // Fibonacci küre yerleşimi
    const posMap = new Map<string, THREE.Vector3>();
    const meshes: THREE.Mesh[] = [];
    const nCount = Math.max(1, nodes.length);
    const golden = Math.PI * (3 - Math.sqrt(5));
    const sphereGeo = new THREE.SphereGeometry(0.36, 20, 20);
    const ringGeo = new THREE.RingGeometry(0.46, 0.58, 24);

    nodes.forEach((n, idx) => {
      const y = nCount === 1 ? 0 : 1 - (idx / (nCount - 1)) * 2;
      const r = Math.sqrt(Math.max(0, 1 - y * y));
      const theta = golden * idx;
      const rad = 3.2 + (idx % 3) * 1.35;
      const pos = new THREE.Vector3(Math.cos(theta) * r * rad, y * rad * 0.85, Math.sin(theta) * r * rad);
      posMap.set(n.id, pos);

      const baseCol = CAT_COLOR[n.kategori] || 0xf0be6a;
      const mat = new THREE.MeshStandardMaterial({
        color: baseCol,
        emissive: baseCol,
        emissiveIntensity: 0.45,
        roughness: 0.25,
        metalness: 0.4,
      });
      const mesh = new THREE.Mesh(sphereGeo, mat);
      mesh.position.copy(pos);
      mesh.userData = { node: n, baseCol };

      const halo = new THREE.Mesh(
        ringGeo,
        new THREE.MeshBasicMaterial({ color: baseCol, transparent: true, opacity: 0.35, side: THREE.DoubleSide }),
      );
      mesh.add(halo);
      mesh.userData.halo = halo;
      root.add(mesh);
      meshes.push(mesh);
    });

    // Sinaps bağlantıları
    const lineVerts: number[] = [];
    const lineCols: number[] = [];
    const cNormal = new THREE.Color(0x38bdf8);
    const cGold = new THREE.Color(0xf0be6a);
    for (const e of edges) {
      const a = posMap.get(e.kaynak);
      const b = posMap.get(e.hedef);
      if (!a || !b) continue;
      lineVerts.push(a.x, a.y, a.z, b.x, b.y, b.z);
      const col = e.agirlik >= 2 ? cGold : cNormal;
      lineCols.push(col.r, col.g, col.b, col.r, col.g, col.b);
    }
    if (lineVerts.length) {
      const lGeo = new THREE.BufferGeometry();
      lGeo.setAttribute('position', new THREE.Float32BufferAttribute(lineVerts, 3));
      lGeo.setAttribute('color', new THREE.Float32BufferAttribute(lineCols, 3));
      const lMat = new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.34 });
      root.add(new THREE.LineSegments(lGeo, lMat));
    }

    // Sürükleyerek döndürme + tıklama seçimi
    let dragging = false;
    let moved = false;
    let px = 0;
    let py = 0;
    let rotY = 0.2;
    let rotX = 0.15;
    let zoom = 15.5;
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();

    const onDown = (e: PointerEvent) => {
      dragging = true;
      moved = false;
      px = e.clientX;
      py = e.clientY;
    };
    const onMove = (e: PointerEvent) => {
      if (!dragging) return;
      const dx = e.clientX - px;
      const dy = e.clientY - py;
      if (Math.abs(dx) + Math.abs(dy) > 4) moved = true;
      rotY += dx * 0.007;
      rotX = Math.max(-1.2, Math.min(1.2, rotX + dy * 0.007));
      px = e.clientX;
      py = e.clientY;
    };
    const onUp = (e: PointerEvent) => {
      if (dragging && !moved) {
        const rect = renderer.domElement.getBoundingClientRect();
        pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
        raycaster.setFromCamera(pointer, camera);
        const hits = raycaster.intersectObjects(meshes, false);
        if (hits[0]?.object?.userData?.node) {
          onSelect(hits[0].object.userData.node as BrainNodeItem);
        }
      }
      dragging = false;
    };
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      zoom = Math.max(7, Math.min(26, zoom + e.deltaY * 0.01));
    };

    const el = renderer.domElement;
    el.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    el.addEventListener('wheel', onWheel, { passive: false });

    const resize = () => {
      const w = host.clientWidth || 600;
      const h = host.clientHeight || 360;
      renderer.setSize(w, h, false);
      camera.aspect = w / Math.max(1, h);
      camera.updateProjectionMatrix();
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(host);

    let raf = 0;
    const t0 = performance.now();
    const loop = () => {
      raf = requestAnimationFrame(loop);
      const t = (performance.now() - t0) * 0.001;
      if (!dragging) rotY += 0.0022;
      root.rotation.y += (rotY - root.rotation.y) * 0.12;
      root.rotation.x += (rotX - root.rotation.x) * 0.12;
      camera.position.z += (zoom - camera.position.z) * 0.12;

      for (let i = 0; i < meshes.length; i++) {
        const m = meshes[i];
        const node = m.userData.node as BrainNodeItem;
        const isHl = hlRef.current.has(node.id);
        const isSel = selRef.current === node.id;
        const s = isSel ? 1.55 : isHl ? 1.35 + Math.sin(t * 5 + i) * 0.18 : 1.0 + Math.sin(t * 1.6 + i) * 0.05;
        m.scale.setScalar(s);
        const mat = m.material as THREE.MeshStandardMaterial;
        mat.emissiveIntensity = isSel ? 1.4 : isHl ? 1.15 : 0.42;
        const halo = m.userData.halo as THREE.Mesh;
        halo.lookAt(camera.position);
      }
      renderer.render(scene, camera);
    };
    loop();

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      el.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      el.removeEventListener('wheel', onWheel);
      renderer.dispose();
      el.remove();
    };
  }, [nodes, edges]);

  return <div ref={hostRef} className="m7-canvas-box" />;
}
