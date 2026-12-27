// Canlı Tablet Kamerası (Jarvis'in Gözü): harici güvenlik telefonu bağlı değilse doğrudan
// tabletin kendi ön/arka kamerasını açar; tek dokunuşla fotoğraf çekip Jarvis'e analiz ettirir.
import { useEffect, useRef, useState } from 'react';

export function CanliTabletKamerasi({
  onKapat,
  onGonder,
}: {
  onKapat: () => void;
  onGonder: (soru: string, dataUrl: string) => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [facing, setFacing] = useState<'environment' | 'user'>('environment');
  const [hata, setHata] = useState<string | null>(null);
  const [hazir, setHazir] = useState(false);
  const [soru, setSoru] = useState('');

  useEffect(() => {
    let aktif = true;
    let stream: MediaStream | null = null;
    setHata(null);
    setHazir(false);

    const baslat = async () => {
      if (!navigator.mediaDevices?.getUserMedia) {
        setHata('Bu tarayıcıda canlı kamera desteklenmiyor.');
        return;
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: facing }, width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: false,
        });
      } catch {
        try {
          stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
        } catch (e: any) {
          if (aktif) setHata('Kamera açılamadı: ' + (e?.message || 'izin verilmedi'));
          return;
        }
      }
      if (!aktif) {
        stream.getTracks().forEach(t => t.stop());
        return;
      }
      const v = videoRef.current;
      if (v) {
        v.srcObject = stream;
        await v.play().catch(() => {});
        setHazir(true);
      }
    };

    void baslat();
    return () => {
      aktif = false;
      stream?.getTracks().forEach(t => t.stop());
    };
  }, [facing]);

  const yakalaVeGonder = (varsayilanSoru: string) => {
    const v = videoRef.current;
    if (!v || !v.videoWidth || !v.videoHeight) return;
    const maxW = 1280;
    const scale = Math.min(1, maxW / v.videoWidth);
    const c = document.createElement('canvas');
    c.width = Math.round(v.videoWidth * scale);
    c.height = Math.round(v.videoHeight * scale);
    const ctx = c.getContext('2d');
    if (!ctx) return;
    if (facing === 'user') {
      ctx.translate(c.width, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(v, 0, 0, c.width, c.height);
    const dataUrl = c.toDataURL('image/jpeg', 0.86);
    onGonder(soru.trim() || varsayilanSoru, dataUrl);
    onKapat();
  };

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 80,
        background: 'rgba(2, 6, 14, 0.72)',
        backdropFilter: 'blur(8px)',
        display: 'grid',
        placeItems: 'center',
        padding: 16,
      }}
      onClick={onKapat}
    >
      <div
        onClick={e => e.stopPropagation()}
        style={{
          width: 'min(760px, 96vw)',
          borderRadius: 18,
          border: '1px solid rgba(120, 220, 255, 0.28)',
          background: 'linear-gradient(165deg, rgba(14, 24, 40, 0.96), rgba(6, 12, 22, 0.98))',
          boxShadow: '0 24px 64px rgba(0,0,0,0.72)',
          overflow: 'hidden',
          color: '#e8f6ff',
          fontFamily: "'Rajdhani', sans-serif",
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '12px 16px',
            borderBottom: '1px solid rgba(120, 220, 255, 0.14)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ width: 8, height: 8, borderRadius: '50%', background: hazir ? '#5dffb0' : '#ffb547', boxShadow: '0 0 8px currentColor' }} />
            <b style={{ letterSpacing: '0.18em', fontSize: 15, color: '#7ee7ff' }}>CANLI KAMERA · JARVIS GÖZÜ</b>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              onClick={() => setFacing(f => (f === 'environment' ? 'user' : 'environment'))}
              style={{
                padding: '5px 12px',
                borderRadius: 9,
                border: '1px solid rgba(120,220,255,0.28)',
                background: 'rgba(20,42,70,0.7)',
                color: '#dff6ff',
                cursor: 'pointer',
                fontWeight: 600,
              }}
            >
              🔄 {facing === 'environment' ? 'Arka Kamera' : 'Ön Kamera'}
            </button>
            <button
              onClick={onKapat}
              aria-label="Kapat"
              style={{
                width: 32,
                height: 32,
                borderRadius: 9,
                border: '1px solid rgba(120,220,255,0.28)',
                background: 'rgba(20,42,70,0.7)',
                color: '#dff6ff',
                cursor: 'pointer',
                fontSize: 15,
              }}
            >
              ✕
            </button>
          </div>
        </div>

        <div style={{ position: 'relative', aspectRatio: '16 / 10', background: '#02060c', display: 'grid', placeItems: 'center' }}>
          <video
            ref={videoRef}
            playsInline
            muted
            style={{
              width: '100%',
              height: '100%',
              objectFit: 'cover',
              transform: facing === 'user' ? 'scaleX(-1)' : 'none',
            }}
          />
          {hata && (
            <div style={{ position: 'absolute', padding: '12px 18px', borderRadius: 12, background: 'rgba(40,10,16,0.9)', border: '1px solid #ff5d5d', color: '#ffd4d4' }}>
              {hata}
            </div>
          )}
          {!hazir && !hata && (
            <div style={{ position: 'absolute', color: '#8ae6ff', letterSpacing: '0.14em', fontSize: 14 }}>
              KAMERA AÇILIYOR…
            </div>
          )}
        </div>

        <div style={{ padding: '12px 16px', display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
          <input
            value={soru}
            onChange={e => setSoru(e.target.value)}
            placeholder="İsteğe bağlı soru yaz (ör. Bu nedir? / Bu soruyu çöz)"
            onKeyDown={e => { if (e.key === 'Enter' && hazir) yakalaVeGonder('Bu fotoğrafta ne görüyorsun? Detaylı açıkla.'); }}
            style={{
              flex: '1 1 220px',
              padding: '9px 12px',
              borderRadius: 10,
              border: '1px solid rgba(120,220,255,0.24)',
              background: 'rgba(6,13,24,0.85)',
              color: '#eefaff',
              fontSize: 15,
              outline: 'none',
            }}
          />
          <button
            disabled={!hazir}
            onClick={() => yakalaVeGonder('Bu fotoğrafta ne görüyorsun? Detaylı açıkla.')}
            style={{
              padding: '9px 16px',
              borderRadius: 10,
              border: '1px solid #58dcff',
              background: 'linear-gradient(135deg, rgba(40,160,235,0.38), rgba(20,90,165,0.55))',
              color: '#fff',
              fontWeight: 700,
              letterSpacing: '0.08em',
              cursor: hazir ? 'pointer' : 'not-allowed',
              opacity: hazir ? 1 : 0.45,
            }}
          >
            📸 ÇEK VE SOR
          </button>
          <button
            disabled={!hazir}
            onClick={() => yakalaVeGonder('Bu görüntüdeki soruyu veya metni adım adım detaylıca çöz ve açıkla.')}
            style={{
              padding: '9px 16px',
              borderRadius: 10,
              border: '1px solid #5dffb0',
              background: 'linear-gradient(135deg, rgba(35,175,115,0.34), rgba(16,95,68,0.5))',
              color: '#fff',
              fontWeight: 700,
              letterSpacing: '0.08em',
              cursor: hazir ? 'pointer' : 'not-allowed',
              opacity: hazir ? 1 : 0.45,
            }}
          >
            🧮 SORUYU ÇÖZ
          </button>
        </div>
      </div>
    </div>
  );
}
