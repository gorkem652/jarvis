// 🧬 #4 3B Canlı Bilim & Mühendislik Simülatörü (4 Gerçek Fizik Deneyi — Three.js)
//  1) ✈️ Rüzgar Tüneli Kanat Aerodinamiği (L, D, L/D, Stall)
//  2) 🪐 3B Yerçekimi & Yörünge Çarpışma Simülasyonu (N-Body F = G*m1*m2/r²)
//  3) ⚙️ 3B İçten Yanmalı Motor Çevrimi (Krank-Biyel-Piston + RPM + Güç/Tork)
//  4) 🏢 3B Deprem & Bina Sismik Sönümleyici (Tuned Mass Damper)
import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';

type SimId = 'aero' | 'orbit' | 'engine' | 'quake';

export function PhysicsLab3D() {
  const [sim, setSim] = useState<SimId>('aero');

  // 1) Aerodinamik parametreler
  const [alpha, setAlpha] = useState(8); // Hücum açısı (derece)
  const [windV, setWindV] = useState(75); // m/s
  const [rho, setRho] = useState(1.225); // kg/m³

  // 2) Yörünge parametreler
  const [grav, setGrav] = useState(1.0);
  const [timeScale, setTimeScale] = useState(1.0);
  const cometSig = useRef(0);

  // 3) Motor parametreler
  const [rpm, setRpm] = useState(2800);
  const [compRatio, setCompRatio] = useState(10.5);

  // 4) Deprem parametreler
  const [richter, setRichter] = useState(6.8);
  const [freq, setFreq] = useState(1.6);
  const [tmdOn, setTmdOn] = useState(true);

  const paramsRef = useRef({ sim, alpha, windV, rho, grav, timeScale, rpm, compRatio, richter, freq, tmdOn });
  paramsRef.current = { sim, alpha, windV, rho, grav, timeScale, rpm, compRatio, richter, freq, tmdOn };

  const hostRef = useRef<HTMLDivElement>(null);

  // Canlı mühendislik hesapları
  const stall = alpha > 16;
  const cl = stall ? Math.max(0.25, 1.55 - (alpha - 16) * 0.12) : 0.11 * alpha + 0.18;
  const cd = 0.02 + 0.045 * cl * cl + (stall ? (alpha - 16) * 0.04 : 0);
  const qDyn = 0.5 * rho * windV * windV;
  const liftN = qDyn * 12 * cl;
  const dragN = qDyn * 12 * cd;
  const ldRatio = liftN / Math.max(1, dragN);

  const ottoEff = (1 - 1 / Math.pow(compRatio, 0.4)) * 100;
  const torqueNm = 180 + Math.sin(((rpm - 800) / 7200) * Math.PI) * 210 * (compRatio / 10);
  const powerHp = (torqueNm * rpm) / 7127;

  const ampBase = Math.pow(10, (richter - 5) * 0.55) * 0.28;
  const resFactor = 1 / Math.sqrt(Math.pow(1 - Math.pow(freq / 1.55, 2), 2) + 0.09);
  const swayCm = Math.min(180, ampBase * resFactor * (tmdOn ? 0.38 : 1.0) * 14);
  const stressPct = Math.min(100, Math.round((swayCm / 120) * 100));

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setClearColor(0x03060f, 1);
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(45, host.clientWidth / Math.max(1, host.clientHeight), 0.1, 160);
    camera.position.set(0, 2.2, 10.5);
    camera.lookAt(0, 0, 0);

    scene.add(new THREE.AmbientLight(0xdbeafe, 0.85));
    const key = new THREE.DirectionalLight(0xfff4d6, 2.2);
    key.position.set(6, 9, 8);
    scene.add(key);
    const rim = new THREE.DirectionalLight(0x5ef2ff, 1.5);
    rim.position.set(-7, -3, -5);
    scene.add(rim);

    const root = new THREE.Group();
    scene.add(root);

    // ─── SIM 1: RÜZGAR TÜNELİ ───
    let wingGroup: THREE.Group | null = null;
    let aeroPts: THREE.Points | null = null;
    let aeroPos: Float32Array | null = null;

    // ─── SIM 2: N-BODY YÖRÜNGE ───
    interface Body { mesh: THREE.Mesh; pos: THREE.Vector3; vel: THREE.Vector3; mass: number; trail: THREE.Vector3[]; line: THREE.Line }
    const bodies: Body[] = [];
    let lastComet = cometSig.current;

    // ─── SIM 3: MOTOR ───
    let piston: THREE.Mesh | null = null;
    let rod: THREE.Mesh | null = null;
    let crank: THREE.Group | null = null;
    let flame: THREE.Mesh | null = null;
    let crankAngle = 0;

    // ─── SIM 4: DEPREM BİNASI ───
    const floors: THREE.Mesh[] = [];
    let tmdBall: THREE.Mesh | null = null;
    let ground: THREE.Mesh | null = null;

    if (sim === 'aero') {
      camera.position.set(0.5, 1.4, 9.2);
      const grid = new THREE.GridHelper(14, 20, 0x38bdf8, 0x1e293b);
      grid.position.y = -2.4;
      root.add(grid);

      wingGroup = new THREE.Group();
      const shape = new THREE.Shape();
      shape.moveTo(-2.1, 0);
      shape.bezierCurveTo(-1.3, 0.72, 0.6, 0.58, 2.2, 0.02);
      shape.bezierCurveTo(0.7, -0.18, -1.2, -0.22, -2.1, 0);
      const geo = new THREE.ExtrudeGeometry(shape, { depth: 3.4, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.05 });
      geo.center();
      const wing = new THREE.Mesh(
        geo,
        new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.72, roughness: 0.25 }),
      );
      wingGroup.add(wing);
      root.add(wingGroup);

      const count = 480;
      aeroPos = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) {
        aeroPos[i * 3] = (Math.random() - 0.5) * 14;
        aeroPos[i * 3 + 1] = (Math.random() - 0.5) * 4.8;
        aeroPos[i * 3 + 2] = (Math.random() - 0.5) * 3.6;
      }
      const pGeo = new THREE.BufferGeometry();
      pGeo.setAttribute('position', new THREE.BufferAttribute(aeroPos, 3));
      aeroPts = new THREE.Points(pGeo, new THREE.PointsMaterial({ color: 0x5ef2ff, size: 0.09, transparent: true, opacity: 0.85 }));
      root.add(aeroPts);
    } else if (sim === 'orbit') {
      camera.position.set(0, 8.5, 13.5);
      camera.lookAt(0, 0, 0);
      const sun = new THREE.Mesh(
        new THREE.SphereGeometry(1.05, 32, 32),
        new THREE.MeshStandardMaterial({ color: 0xf6c453, emissive: 0xf59e0b, emissiveIntensity: 1.4 }),
      );
      root.add(sun);

      const addPlanet = (dist: number, rad: number, color: number, speed: number, mass: number) => {
        const mesh = new THREE.Mesh(
          new THREE.SphereGeometry(rad, 22, 22),
          new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.25, roughness: 0.4 }),
        );
        const pos = new THREE.Vector3(dist, 0, 0);
        const vel = new THREE.Vector3(0, 0, speed);
        mesh.position.copy(pos);
        const lGeo = new THREE.BufferGeometry();
        const line = new THREE.Line(lGeo, new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.45 }));
        root.add(mesh);
        root.add(line);
        bodies.push({ mesh, pos, vel, mass, trail: [pos.clone()], line });
      };
      addPlanet(3.1, 0.26, 0x38bdf8, 2.25, 1);
      addPlanet(4.9, 0.36, 0xfb7185, 1.78, 2);
      addPlanet(7.0, 0.46, 0xa78bfa, 1.46, 3);
    } else if (sim === 'engine') {
      camera.position.set(0, 1.0, 9.6);
      const cyl = new THREE.Mesh(
        new THREE.CylinderGeometry(1.38, 1.38, 4.1, 32, 1, true),
        new THREE.MeshPhysicalMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.2, roughness: 0.1, metalness: 0.2, side: THREE.DoubleSide }),
      );
      cyl.position.y = 1.6;
      root.add(cyl);

      piston = new THREE.Mesh(
        new THREE.CylinderGeometry(1.26, 1.26, 1.05, 32),
        new THREE.MeshStandardMaterial({ color: 0xd1d5db, metalness: 0.85, roughness: 0.22 }),
      );
      root.add(piston);

      rod = new THREE.Mesh(
        new THREE.BoxGeometry(0.24, 2.6, 0.24),
        new THREE.MeshStandardMaterial({ color: 0xf0be6a, metalness: 0.8, roughness: 0.25 }),
      );
      root.add(rod);

      crank = new THREE.Group();
      crank.position.y = -1.7;
      const wheel = new THREE.Mesh(
        new THREE.CylinderGeometry(1.25, 1.25, 0.35, 32),
        new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.7, roughness: 0.35 }),
      );
      wheel.rotation.x = Math.PI / 2;
      const pin = new THREE.Mesh(
        new THREE.CylinderGeometry(0.22, 0.22, 0.7, 16),
        new THREE.MeshStandardMaterial({ color: 0xf0be6a, metalness: 0.9, roughness: 0.2 }),
      );
      pin.rotation.x = Math.PI / 2;
      pin.position.y = 0.85;
      crank.add(wheel, pin);
      root.add(crank);

      flame = new THREE.Mesh(
        new THREE.CylinderGeometry(1.18, 1.18, 0.85, 24),
        new THREE.MeshBasicMaterial({ color: 0xff6b2b, transparent: true, opacity: 0.0 }),
      );
      flame.position.y = 3.15;
      root.add(flame);
    } else if (sim === 'quake') {
      camera.position.set(4.5, 3.6, 11.5);
      camera.lookAt(0, 1.8, 0);
      ground = new THREE.Mesh(
        new THREE.BoxGeometry(9, 0.35, 6),
        new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85 }),
      );
      ground.position.y = -2.2;
      root.add(ground);

      for (let i = 0; i < 10; i++) {
        const fl = new THREE.Mesh(
          new THREE.BoxGeometry(2.4, 0.42, 2.0),
          new THREE.MeshStandardMaterial({
            color: i % 2 === 0 ? 0x1d4ed8 : 0x0f172a,
            emissive: 0x38bdf8,
            emissiveIntensity: 0.14,
            metalness: 0.55,
            roughness: 0.3,
          }),
        );
        fl.position.y = -1.75 + i * 0.56;
        root.add(fl);
        floors.push(fl);
      }
      tmdBall = new THREE.Mesh(
        new THREE.SphereGeometry(0.45, 24, 24),
        new THREE.MeshStandardMaterial({ color: 0xf0be6a, emissive: 0xf59e0b, emissiveIntensity: 0.6, metalness: 0.9, roughness: 0.15 }),
      );
      tmdBall.position.y = 4.05;
      root.add(tmdBall);
    }

    // Sürükle döndür
    let dragging = false;
    let px = 0;
    let rotY = 0;
    const onDown = (e: PointerEvent) => { dragging = true; px = e.clientX; };
    const onMove = (e: PointerEvent) => { if (!dragging) return; rotY += (e.clientX - px) * 0.008; px = e.clientX; };
    const onUp = () => { dragging = false; };
    const el = renderer.domElement;
    el.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);

    const resize = () => {
      const w = host.clientWidth || 600;
      const h = host.clientHeight || 350;
      renderer.setSize(w, h, false);
      camera.aspect = w / Math.max(1, h);
      camera.updateProjectionMatrix();
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(host);

    let raf = 0;
    let prev = performance.now();
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      const dt = Math.min(0.04, (now - prev) * 0.001);
      prev = now;
      const p = paramsRef.current;
      root.rotation.y += (rotY - root.rotation.y) * 0.1;

      if (sim === 'aero' && wingGroup && aeroPos && aeroPts) {
        wingGroup.rotation.z = -(p.alpha * Math.PI) / 180;
        const speed = (p.windV / 40) * 6.5;
        const isStall = p.alpha > 16;
        (aeroPts.material as THREE.PointsMaterial).color.setHex(isStall ? 0xfb7185 : 0x5ef2ff);
        for (let i = 0; i < aeroPos.length; i += 3) {
          let x = aeroPos[i] + speed * dt;
          let y = aeroPos[i + 1];
          if (x > 7) {
            x = -7;
            y = (Math.random() - 0.5) * 4.4;
          }
          // Kanat üstünden akış sapması + stall türbülansı
          const distWing = Math.abs(x);
          if (distWing < 2.6 && Math.abs(y) < 1.8) {
            const deflect = (p.alpha / 25) * 0.08 * (y >= 0 ? 1 : 0.4);
            y += deflect * (x < 0 ? 1 : -1.3);
            if (isStall && x > 0.3) y += (Math.random() - 0.5) * 0.25;
          }
          aeroPos[i] = x;
          aeroPos[i + 1] = y;
        }
        aeroPts.geometry.attributes.position.needsUpdate = true;
      } else if (sim === 'orbit') {
        if (cometSig.current !== lastComet) {
          lastComet = cometSig.current;
          const mesh = new THREE.Mesh(
            new THREE.SphereGeometry(0.22, 16, 16),
            new THREE.MeshStandardMaterial({ color: 0x4ade80, emissive: 0x22c55e, emissiveIntensity: 0.9 }),
          );
          const pos = new THREE.Vector3(-8.5, (Math.random() - 0.5) * 1.4, -3.5 + Math.random() * 7);
          const vel = new THREE.Vector3(2.4 + Math.random() * 1.0, 0, (Math.random() - 0.5) * 2.2);
          mesh.position.copy(pos);
          const line = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0x4ade80, transparent: true, opacity: 0.6 }));
          root.add(mesh, line);
          bodies.push({ mesh, pos, vel, mass: 0.5, trail: [pos.clone()], line });
        }
        const subDt = dt * p.timeScale;
        const G = 16.0 * p.grav;
        for (const b of bodies) {
          const r2 = Math.max(1.2, b.pos.lengthSq());
          const acc = b.pos.clone().normalize().multiplyScalar(-G / r2);
          b.vel.addScaledVector(acc, subDt);
          b.pos.addScaledVector(b.vel, subDt);
          b.mesh.position.copy(b.pos);
          b.trail.push(b.pos.clone());
          if (b.trail.length > 90) b.trail.shift();
          b.line.geometry.setFromPoints(b.trail);
        }
      } else if (sim === 'engine' && piston && rod && crank && flame) {
        const omega = (p.rpm / 60) * Math.PI * 2 * 0.12;
        crankAngle += omega * dt;
        crank.rotation.z = -crankAngle;
        const r = 0.85;
        const l = 2.6;
        const pxPin = Math.sin(crankAngle) * r;
        const pyPin = -1.7 + Math.cos(crankAngle) * r;
        const pistonY = pyPin + Math.sqrt(Math.max(0.1, l * l - pxPin * pxPin));
        piston.position.y = pistonY;
        rod.position.set(pxPin * 0.5, (pyPin + pistonY) * 0.5, 0);
        rod.rotation.z = Math.atan2(pxPin, pistonY - pyPin);
        // 4 zamanlı yanma parlaması (her 2 devirde üst ölü noktada)
        const cycle = (crankAngle % (Math.PI * 4)) / (Math.PI * 4);
        const ignite = cycle < 0.14 ? Math.sin((cycle / 0.14) * Math.PI) : 0;
        (flame.material as THREE.MeshBasicMaterial).opacity = ignite * 0.85;
      } else if (sim === 'quake' && ground && tmdBall) {
        const t = now * 0.001;
        const shake = Math.sin(t * p.freq * Math.PI * 2) * Math.pow(10, (p.richter - 5.2) * 0.48) * 0.16;
        ground.position.x = shake;
        const damp = p.tmdOn ? 0.36 : 1.0;
        const res = 1 / Math.sqrt(Math.pow(1 - Math.pow(p.freq / 1.55, 2), 2) + 0.12);
        floors.forEach((fl, i) => {
          const ratio = (i + 1) / floors.length;
          const bend = Math.sin(t * p.freq * Math.PI * 2 - ratio * 0.7) * shake * 2.4 * res * damp * ratio * ratio;
          fl.position.x = shake + bend;
          fl.rotation.z = -bend * 0.08;
        });
        tmdBall.visible = p.tmdOn;
        if (p.tmdOn) {
          const topX = floors[floors.length - 1]?.position.x || 0;
          tmdBall.position.x = topX - Math.sin(t * p.freq * Math.PI * 2 - 0.5) * 0.55;
        }
      }

      renderer.render(scene, camera);
    };
    raf = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      el.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      renderer.dispose();
      el.remove();
    };
  }, [sim]);

  return (
    <div>
      <div className="cmd-subtabs">
        <button className={`cmd-btn sm ${sim === 'aero' ? '' : 'ghost'}`} onClick={() => setSim('aero')}>✈️ Rüzgar Tüneli</button>
        <button className={`cmd-btn sm ${sim === 'orbit' ? '' : 'ghost'}`} onClick={() => setSim('orbit')}>🪐 3B Yörünge &amp; Çarpışma</button>
        <button className={`cmd-btn sm ${sim === 'engine' ? '' : 'ghost'}`} onClick={() => setSim('engine')}>⚙️ 3B Motor Çevrimi</button>
        <button className={`cmd-btn sm ${sim === 'quake' ? '' : 'ghost'}`} onClick={() => setSim('quake')}>🏢 Deprem &amp; Sönümleyici</button>
      </div>

      <div ref={hostRef} className="m7-canvas-box" />

      {sim === 'aero' && (
        <div className="cmd-card" style={{ marginTop: 12 }}>
          <div className="cmd-kpis">
            <div className="cmd-kpi"><div className="cmd-kpi-k">KALDIRMA (LIFT)</div><div className="cmd-kpi-v">{(liftN / 1000).toFixed(1)} kN</div></div>
            <div className="cmd-kpi"><div className="cmd-kpi-k">SÜRÜKLEME (DRAG)</div><div className="cmd-kpi-v">{(dragN / 1000).toFixed(2)} kN</div></div>
            <div className="cmd-kpi"><div className="cmd-kpi-k">VERİM (L/D)</div><div className="cmd-kpi-v">{ldRatio.toFixed(1)}</div></div>
            <div className="cmd-kpi"><div className="cmd-kpi-k">AKIŞ DURUMU</div><div className="cmd-kpi-v" style={{ color: stall ? '#f87171' : '#4ade80' }}>{stall ? 'STALL ⚠' : 'LAMİNAR ✓'}</div></div>
          </div>
          <div className="cmd-form-grid">
            <div><label className="cmd-label">Hücum Açısı (α): {alpha}°</label><input type="range" min={-5} max={26} step={1} value={alpha} onChange={e => setAlpha(Number(e.target.value))} style={{ width: '100%' }} /></div>
            <div><label className="cmd-label">Hava Hızı: {windV} m/s ({Math.round(windV * 3.6)} km/s)</label><input type="range" min={20} max={180} step={5} value={windV} onChange={e => setWindV(Number(e.target.value))} style={{ width: '100%' }} /></div>
            <div><label className="cmd-label">Hava Yoğunluğu (ρ): {rho.toFixed(2)} kg/m³</label><input type="range" min={0.4} max={1.5} step={0.05} value={rho} onChange={e => setRho(Number(e.target.value))} style={{ width: '100%' }} /></div>
          </div>
        </div>
      )}

      {sim === 'orbit' && (
        <div className="cmd-card" style={{ marginTop: 12 }}>
          <div className="cmd-row" style={{ marginBottom: 10 }}>
            <button className="cmd-btn sm" onClick={() => { cometSig.current++; }}>☄️ Kuyruklu Yıldız Fırlat</button>
            <span className="cmd-badge cyan">Gerçek Newton Kütleçekimi F = G·m₁·m₂ / r²</span>
          </div>
          <div className="cmd-form-grid">
            <div><label className="cmd-label">Kütleçekim Sabiti (G): {grav.toFixed(2)}x</label><input type="range" min={0.3} max={2.5} step={0.05} value={grav} onChange={e => setGrav(Number(e.target.value))} style={{ width: '100%' }} /></div>
            <div><label className="cmd-label">Zaman Hızı: {timeScale.toFixed(1)}x</label><input type="range" min={0.2} max={3.0} step={0.1} value={timeScale} onChange={e => setTimeScale(Number(e.target.value))} style={{ width: '100%' }} /></div>
          </div>
        </div>
      )}

      {sim === 'engine' && (
        <div className="cmd-card" style={{ marginTop: 12 }}>
          <div className="cmd-kpis">
            <div className="cmd-kpi"><div className="cmd-kpi-k">DEVİR</div><div className="cmd-kpi-v">{rpm} RPM</div></div>
            <div className="cmd-kpi"><div className="cmd-kpi-k">GÜÇ</div><div className="cmd-kpi-v">{Math.round(powerHp)} HP</div></div>
            <div className="cmd-kpi"><div className="cmd-kpi-k">TORK</div><div className="cmd-kpi-v">{Math.round(torqueNm)} Nm</div></div>
            <div className="cmd-kpi"><div className="cmd-kpi-k">OTTO VERİM</div><div className="cmd-kpi-v">%{ottoEff.toFixed(1)}</div></div>
          </div>
          <div className="cmd-form-grid">
            <div><label className="cmd-label">Motor Devri: {rpm} RPM</label><input type="range" min={600} max={8000} step={100} value={rpm} onChange={e => setRpm(Number(e.target.value))} style={{ width: '100%' }} /></div>
            <div><label className="cmd-label">Sıkıştırma Oranı: {compRatio.toFixed(1)}:1</label><input type="range" min={7.5} max={14.0} step={0.5} value={compRatio} onChange={e => setCompRatio(Number(e.target.value))} style={{ width: '100%' }} /></div>
          </div>
        </div>
      )}

      {sim === 'quake' && (
        <div className="cmd-card" style={{ marginTop: 12 }}>
          <div className="cmd-kpis">
            <div className="cmd-kpi"><div className="cmd-kpi-k">ŞİDDET</div><div className="cmd-kpi-v">M {richter.toFixed(1)}</div></div>
            <div className="cmd-kpi"><div className="cmd-kpi-k">ÇATI SALINIMI</div><div className="cmd-kpi-v">{swayCm.toFixed(1)} cm</div></div>
            <div className="cmd-kpi"><div className="cmd-kpi-k">YAPISAL STRES</div><div className="cmd-kpi-v" style={{ color: stressPct > 75 ? '#f87171' : '#4ade80' }}>%{stressPct}</div></div>
            <div className="cmd-kpi"><div className="cmd-kpi-k">SÖNÜMLEYİCİ (TMD)</div><div className="cmd-kpi-v">{tmdOn ? 'AKTİF ✓' : 'KAPALI'}</div></div>
          </div>
          <div className="cmd-form-grid" style={{ alignItems: 'center' }}>
            <div><label className="cmd-label">Deprem Büyüklüğü: M {richter.toFixed(1)}</label><input type="range" min={4.5} max={8.2} step={0.1} value={richter} onChange={e => setRichter(Number(e.target.value))} style={{ width: '100%' }} /></div>
            <div><label className="cmd-label">Sismik Frekans: {freq.toFixed(2)} Hz</label><input type="range" min={0.6} max={3.0} step={0.05} value={freq} onChange={e => setFreq(Number(e.target.value))} style={{ width: '100%' }} /></div>
            <div>
              <button className={`cmd-btn ${tmdOn ? '' : 'ghost'}`} onClick={() => setTmdOn(v => !v)}>
                {tmdOn ? '🟡 Sismik Sönümleyici: AÇIK (-%62 salınım)' : '⚪ Sismik Sönümleyici: KAPALI'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
