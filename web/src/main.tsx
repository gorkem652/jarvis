import { StrictMode, Suspense, lazy, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import './styles.css'
import App from './App.tsx'
import { getRole } from './lib/camera'
import { setAuthToken, token } from './lib/api'
import { TokenGate } from './components/TokenGate'
import { BulutGiris } from './components/BulutGiris'
import { auth, cikisYap, onIdTokenChanged, profilKaydet } from './lib/firebase'
import { registerSW } from 'virtual:pwa-register'

// ---- Yeni sürüm: dakikada bir kontrol. Yeni service worker sayfayı devraldığında, Jarvis boştayken (konuşmuyor,
// düşünmüyor, dinlemiyor, video/kamera yayını yok, yazı yazılmıyor) ya da sekme arka plandayken kendiliğinden yenile.
const busy = () =>
  document.visibilityState === 'visible' &&
  !!document.querySelector('.state-speaking, .state-thinking, .state-listening, .video-panel, .camdev-live, .campanel, input:focus, textarea:focus')
let pending = false
const hadController = !!navigator.serviceWorker?.controller
navigator.serviceWorker?.addEventListener('controllerchange', () => { if (hadController) pending = true })
registerSW({ immediate: true, onRegisteredSW(_url, reg) { if (reg) setInterval(() => reg.update().catch(() => {}), 60_000) } })
setInterval(() => { if (pending && !busy()) { pending = false; location.reload() } }, 3000)

// Kamera rolündeki cihaz (eski iPhone) Jarvis arayüzünü değil kamera ekranını açar; ayrı parça olarak yüklenir.
const CameraDevice = lazy(() => import('./camera/CameraDevice'))

/** Bulut modunda Google ile Giriş; yerel modda isteğe bağlı ACCESS_TOKEN kapısı */
function Root() {
  const [durum, setDurum] = useState<'?' | 'ok' | 'token' | 'bulut'>('?')
  const [bulutHata, setBulutHata] = useState<string | null>(null)

  useEffect(() => {
    let iptal = false
    let unsub: (() => void) | null = null

    fetch('/api/bulut/durum', { cache: 'no-store' })
      .then(r => (r.ok ? r.json() : { bulut: false }))
      .catch(() => ({ bulut: false }))
      .then(async (d: { bulut?: boolean }) => {
        if (iptal) return
        if (d.bulut) {
          // Android yerel uygulaması: eşleştirme anahtarı veya kalıcı HttpOnly oturum çerezi varsa doğrudan HUD'a geç
          const android = (window as unknown as { JarvisAndroid?: { anahtarAl?: () => string } }).JarvisAndroid
          const appKey = android?.anahtarAl?.()?.trim() || ''
          if (appKey) {
            try {
              const r = await fetch('/api/bulut/uygulama-oturum', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'X-Jarvis-Key': appKey },
                body: JSON.stringify({ key: appKey }),
              })
              if (!iptal && r.ok) {
                setBulutHata(null)
                setDurum('ok')
                return
              }
            } catch { /* normal akışa devam */ }
          }
          try {
            const k = await fetch('/api/bulut/uygulama-kontrol', { cache: 'no-store' }).then(r => (r.ok ? r.json() : null))
            if (!iptal && k?.aktif) {
              setBulutHata(null)
              setDurum('ok')
              return
            }
          } catch { /* normal akışa devam */ }

          unsub = onIdTokenChanged(auth, async user => {
            if (iptal) return
            if (!user) {
              setAuthToken('')
              setDurum('bulut')
              return
            }
            try {
              const idToken = await user.getIdToken()
              if (iptal) return
              setAuthToken(idToken)
              const r = await fetch('/api/bulut/oturum', {
                method: 'POST',
                headers: { Authorization: `Bearer ${idToken}` },
              })
              if (iptal) return
              if (r.status === 403) {
                const j = await r.json().catch(() => ({}))
                setAuthToken('')
                await cikisYap().catch(() => {})
                setBulutHata(j.error || 'Bu kişisel Jarvis bulut örneğine yalnızca sahip Google hesabı erişebilir.')
                setDurum('bulut')
                return
              }
              if (!r.ok) {
                setAuthToken('')
                setBulutHata('Oturum doğrulanamadı; lütfen tekrar giriş yapın.')
                setDurum('bulut')
                return
              }
              setBulutHata(null)
              profilKaydet(user).catch(() => {})
              setDurum('ok')
            } catch {
              if (!iptal) {
                setAuthToken('')
                setBulutHata('Google oturumu doğrulanırken ağ hatası oluştu.')
                setDurum('bulut')
              }
            }
          })
          return
        }
        fetch('/api/time', { headers: token ? { 'x-jarvis-token': token } : {} })
          .then(r => !iptal && setDurum(r.status === 401 ? 'token' : 'ok'))
          .catch(() => !iptal && setDurum('ok'))
      })

    return () => {
      iptal = true
      unsub?.()
    }
  }, [])

  if (durum === '?') return null
  if (durum === 'bulut') return <BulutGiris hataMesaji={bulutHata} />
  if (durum === 'token') return <TokenGate wrong={!!token} />
  return getRole() === 'kamera' ? <Suspense fallback={null}><CameraDevice /></Suspense> : <App />
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Root />
  </StrictMode>,
)
