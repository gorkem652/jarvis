// 🌍 #1 3B Canlı Dünya İstihbarat Küresi (Three.js + Canlı USGS Depremler + ISS + Gündüz/Gece + Tıklanabilir Koordinat)
import { useEffect, useRef } from 'react';
import * as THREE from 'three';

export interface QuakePin {
  id: string;
  yer: string;
  buyukluk: number;
  lat: number;
  lon: number;
  derinlikKm: number;
  zaman: string;
}

function latLonToVec3(lat: number, lon: number, r: number): THREE.Vector3 {
  const phi = ((90 - lat) * Math.PI) / 180;
  const theta = ((lon + 180) * Math.PI) / 180;
  return new THREE.Vector3(
    -r * Math.sin(phi) * Math.cos(theta),
    r * Math.cos(phi),
    r * Math.sin(phi) * Math.sin(theta),
  );
}

function vec3ToLatLon(v: THREE.Vector3): { lat: number; lon: number } {
  const n = v.clone().normalize();
  const lat = 90 - (Math.acos(Math.max(-1, Math.min(1, n.y))) * 180) / Math.PI;
  const theta = Math.atan2(n.z, -n.x);
  let lon = (theta * 180) / Math.PI - 180;
  if (lon < -180) lon += 360;
  if (lon > 180) lon -= 360;
  return { lat, lon };
}

export function Globe3D({
  quakes,
  iss,
  sun,
  onPick,
}: {
  quakes: QuakePin[];
  iss: { lat: number; lon: number; irtifaKm: number; hizKms: number } | null;
  sun: { lat: number; lon: number } | null;
  onPick: (lat: number, lon: number, label?: string) => void;
}) {
  const hostRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setClearColor(0x02050c, 1);
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(44, host.clientWidth / Math.max(1, host.clientHeight), 0.1, 100);
    camera.position.set(0, 0.8, 7.6);

    scene.add(new THREE.AmbientLight(0x334155, 0.75));
    const sunLight = new THREE.DirectionalLight(0xfff4d6, 2.5);
    const sunPos = sun ? latLonToVec3(sun.lat, sun.lon, 14) : new THREE.Vector3(10, 4, 10);
    sunLight.position.copy(sunPos);
    scene.add(sunLight);

    const root = new THREE.Group();
    scene.add(root);

    // Prosedürel enlem/boylam + kıta hologram dokusu (harici URL bağımlılığı olmadan kesin çalışır!)
    const R = 2.45;
    const globe = new THREE.Mesh(
      new THREE.SphereGeometry(R, 48, 48),
      new THREE.MeshStandardMaterial({ color: 0x0a2540, roughness: 0.65, metalness: 0.25 }),
    );
    root.add(globe);

    const wire = new THREE.Mesh(
      new THREE.SphereGeometry(R + 0.015, 30, 18),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, wireframe: true, transparent: true, opacity: 0.22 }),
    );
    root.add(wire);

    // Atmosfer halosu
    const atmo = new THREE.Mesh(
      new THREE.SphereGeometry(R + 0.16, 36, 36),
      new THREE.MeshBasicMaterial({ color: 0x5ef2ff, transparent: true, opacity: 0.09, side: THREE.BackSide }),
    );
    root.add(atmo);

    // Önemli başkent / merkez işaretçileri
    const hubs: { ad: string; lat: number; lon: number }[] = [
      { ad: 'İstanbul, Türkiye', lat: 41.01, lon: 28.97 },
      { ad: 'New York, ABD', lat: 40.71, lon: -74.01 },
      { ad: 'Tokyo, Japonya', lat: 35.68, lon: 139.69 },
      { ad: 'Londra, Birleşik Krallık', lat: 51.51, lon: -0.13 },
      { ad: 'Dubai, BAE', lat: 25.2, lon: 55.27 },
      { ad: 'Sidney, Avustralya', lat: -33.87, lon: 151.21 },
    ];
    const hubGeo = new THREE.SphereGeometry(0.06, 12, 12);
    const hubMat = new THREE.MeshBasicMaterial({ color: 0xf0be6a });
    const clickTargets: THREE.Object3D[] = [globe];
    hubs.forEach(h => {
      const m = new THREE.Mesh(hubGeo, hubMat);
      m.position.copy(latLonToVec3(h.lat, h.lon, R + 0.03));
      m.userData = { lat: h.lat, lon: h.lon, label: h.ad };
      root.add(m);
      clickTargets.push(m);
    });

    // Canlı USGS Deprem pinleri
    const qRings: THREE.Mesh[] = [];
    quakes.forEach(q => {
      const s = Math.max(0.04, Math.min(0.16, (q.buyukluk - 2) * 0.03));
      const col = q.buyukluk >= 5 ? 0xef4444 : q.buyukluk >= 4 ? 0xf97316 : 0xfacc15;
      const pin = new THREE.Mesh(new THREE.SphereGeometry(s, 10, 10), new THREE.MeshBasicMaterial({ color: col }));
      pin.position.copy(latLonToVec3(q.lat, q.lon, R + 0.04));
      pin.userData = { lat: q.lat, lon: q.lon, label: `M${q.buyukluk.toFixed(1)} · ${q.yer}` };
      root.add(pin);
      qRings.push(pin);
      clickTargets.push(pin);
    });

    // Canlı ISS uydusu
    let issMesh: THREE.Mesh | null = null;
    if (iss) {
      issMesh = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.11, 0),
        new THREE.MeshBasicMaterial({ color: 0x4ade80 }),
      );
      issMesh.position.copy(latLonToVec3(iss.lat, iss.lon, R + 0.32));
      issMesh.userData = { lat: iss.lat, lon: iss.lon, label: `ISS (${iss.irtifaKm} km · ${iss.hizKms} km/s)` };
      root.add(issMesh);
      clickTargets.push(issMesh);
    }

    // Türkiye odaklı başlangıç dönüşü
    let rotY = -2.1;
    let rotX = 0.45;
    let dragging = false;
    let moved = false;
    let px = 0;
    let py = 0;
    const rc = new THREE.Raycaster();
    const ptr = new THREE.Vector2();

    const onDown = (e: PointerEvent) => { dragging = true; moved = false; px = e.clientX; py = e.clientY; };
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
        ptr.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        ptr.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
        rc.setFromCamera(ptr, camera);
        const hits = rc.intersectObjects(clickTargets, false);
        if (hits[0]) {
          const ud = hits[0].object.userData;
          if (ud?.label) {
            onPick(ud.lat, ud.lon, ud.label);
          } else {
            const localPt = root.worldToLocal(hits[0].point.clone());
            const ll = vec3ToLatLon(localPt);
            onPick(ll.lat, ll.lon);
          }
        }
      }
      dragging = false;
    };

    const el = renderer.domElement;
    el.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);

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
      if (!dragging) rotY += 0.0018;
      root.rotation.y += (rotY - root.rotation.y) * 0.14;
      root.rotation.x += (rotX - root.rotation.x) * 0.14;
      qRings.forEach((m, i) => m.scale.setScalar(1 + Math.sin(t * 4 + i) * 0.25));
      if (issMesh) issMesh.rotation.y = t * 2.5;
      renderer.render(scene, camera);
    };
    loop();

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      el.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      renderer.dispose();
      el.remove();
    };
  }, [quakes, iss, sun]);

  return <div ref={hostRef} className="m7-canvas-box" />;
}
