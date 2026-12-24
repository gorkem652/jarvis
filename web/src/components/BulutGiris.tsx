// Google Cloud modunda kişisel Jarvis erişimi için Google ile Giriş ekranı
import { useState } from 'react';
import { googleIleGiris } from '../lib/firebase';

export function BulutGiris({ hataMesaji }: { hataMesaji?: string | null }) {
  const [yukleniyor, setYukleniyor] = useState(false);
  const [hata, setHata] = useState<string | null>(hataMesaji ?? null);
  const [popupEngel, setPopupEngel] = useState(false);

  const gomuluMu = (() => {
    try { return window.self !== window.top; } catch { return true; }
  })();

  const giris = async () => {
    setYukleniyor(true);
    setHata(null);
    setPopupEngel(false);
    try {
      await googleIleGiris();
    } catch (e: any) {
      const code = String(e?.code || '');
      if (['auth/popup-blocked', 'auth/popup-closed-by-user', 'auth/cancelled-popup-request', 'auth/unauthorized-domain'].includes(code)) {
        setPopupEngel(true);
      }
      setHata(e?.message || 'Google ile giriş yapılamadı.');
    } finally {
      setYukleniyor(false);
    }
  };

  return (
    <div style={{
      position: 'fixed', inset: 0, zIndex: 999,
      background: 'radial-gradient(circle at 50% 35%, #091d30 0%, #03080f 65%, #000 100%)',
      color: '#e5f6ff', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20,
      fontFamily: "'Rubik', system-ui, sans-serif",
    }}>
      <div style={{
        width: 'min(420px, 94vw)', padding: '32px 28px', borderRadius: 14,
        background: 'rgba(6, 18, 30, 0.92)', border: '1px solid rgba(56, 232, 255, 0.42)',
        boxShadow: '0 0 50px rgba(56, 232, 255, 0.16)', textAlign: 'center',
        display: 'flex', flexDirection: 'column', gap: 16, alignItems: 'center',
      }}>
        <div style={{
          width: 68, height: 68, borderRadius: '50%',
          border: '2px solid #38e8ff', boxShadow: '0 0 28px rgba(56, 232, 255, 0.5)',
          display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 28,
        }}>⚡</div>
        <div>
          <h1 style={{ margin: 0, fontSize: 22, letterSpacing: '0.18em', color: '#38e8ff' }}>JARVIS · MARK II</h1>
          <p style={{ margin: '6px 0 0', fontSize: 13, opacity: 0.78 }}>Görkem Yorulmaz · Kişisel Bulut Karargâhı</p>
        </div>
        <p style={{ margin: 0, fontSize: 13, lineHeight: 1.5, opacity: 0.85 }}>
          Kişisel hafızan, hatırlatıcıların, Ultron kuralların ve Gemini anahtarın yalnızca senin Google hesabınla korunur.
        </p>
        <button
          onClick={giris}
          disabled={yukleniyor}
          style={{
            width: '100%', padding: '13px 18px', borderRadius: 8, cursor: 'pointer',
            background: 'linear-gradient(135deg, rgba(56, 232, 255, 0.3), rgba(14, 165, 233, 0.45))',
            border: '1px solid #38e8ff', color: '#fff', fontWeight: 700, fontSize: 15, letterSpacing: '0.06em',
          }}
        >
          {yukleniyor ? 'Bağlanıyor…' : 'Google ile Giriş Yap'}
        </button>
        {(gomuluMu || popupEngel) && (
          <a
            href={window.location.href}
            target="_blank"
            rel="noopener noreferrer"
            style={{ color: '#7ceeff', fontSize: 13, textDecoration: 'underline' }}
          >
            Open in Browser to Sign In ↗
          </a>
        )}
        {(hata || hataMesaji) && (
          <div role="alert" style={{
            width: '100%', padding: '10px 12px', borderRadius: 7, fontSize: 12,
            background: 'rgba(255, 70, 70, 0.14)', border: '1px solid rgba(255, 90, 90, 0.45)', color: '#ffb4b4',
          }}>
            {hata || hataMesaji}
          </div>
        )}
      </div>
    </div>
  );
}
