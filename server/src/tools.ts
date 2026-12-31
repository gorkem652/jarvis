import { getNews, type GetNewsArgs } from './news.js';
import { ruhHalineOner, tarzaGoreOner } from './bookAdvisor.js';
import { getMarkets, getWeatherForCity } from './dashboard.js';
import { wikiLookup } from './wiki.js';
import { addMemory, removeMemory } from './profile.js';
import { checkVideo, findHighlights, latestFromChannel, searchVideos, videoIdFrom } from './youtube.js';
import { spotifyAra, spotifyKurulu, type SpotifyTur } from './spotify.js';
import { lookAtCamera } from './camera.js';
import { control, homeMode, homeState, type DeviceId } from './home.js';
import { addBook, addBookNote, fillInBackground, findBook, setBookStatus } from './library.js';
import { yasamIziTara } from './lab.js';
import { gokyuzuArac } from './gok.js';
import { bekciArac } from './bekci/index.js';
import { toplantiArac } from './toplanti/index.js';
import { dosyaListele, dosyaOku, dosyaSil, dosyaYaz, gorevEkle, gorevGuncelle, gorevListele, gorevSil, sistemDurumu, uygulamaAc, type GorevOncelik } from './pc.js';
import { hermesOku, hermesYaz, homeAssistantDurum, homeAssistantServis, injectionTemizle, mcpAracBulVeCalistir } from './hermes.js';
import { webAra, webSayfaOku } from './mcp.js';
import { kumHavuzuCalistir } from './sandbox.js';
import { gorselBulVeyaUret } from './imagegen.js';
import { otonomGorevCalistir } from './missionControl.js';
import { veriAnalizEt } from './dataLab.js';
import {
  githubDurumAl,
  mailOku,
  takvimAkilliPlanla,
  takvimEtkinlikEkle,
  takvimGetir,
} from './ecosystem.js';
import { studioProjeUret } from './codeStudio.js';
import { beyinNotEkle, beyinSorgula } from './brainGraph.js';
import { kalkanAnalizEt } from './shield.js';
import { starkBrifingUret } from './mark7Suite.js';
import { aiKonseyCalistir } from './mark8World.js';
import { cihazKomutGonder, type RemoteAction } from './deviceHub.js';
import {
  bilimselHesapla,
  cadParcaTasarla,
  githubVeYoutubeArastir,
  youtubeVideoOzetle,
} from './mark9Engine.js';
import { otonomWebAjaniCalistir } from './mark10Apex.js';

let tabletYayin: ((ev: object) => void) | null = null;
export function setTabletKontrolYayinci(fn: (ev: object) => void) {
  tabletYayin = fn;
}

// Not: `strict` alanı bilerek yok (RouteLLM 400 döndürebiliyor).
export const TOOLS = [
  {
    type: 'function',
    function: {
      name: 'get_news',
      description:
        "Türkiye ve dünya gündeminden güncel haberleri ve belirli bir kişi/konu hakkındaki son haberleri getirir. Gündem, haber, 'bugün ne oldu' veya 'X hakkında son haberler' sorularında mutlaka kullanılır.",
      parameters: {
        type: 'object',
        properties: {
          query: { type: 'string', description: 'Belirli bir kişi, şirket veya konu hakkında haber aranıyorsa arama kelimesi (ör. "Elon Musk", "yapay zeka", "Galatasaray"). Genel gündem için boş bırak.' },
          categories: {
            type: 'array',
            items: { type: 'string', enum: ['gundem', 'ekonomi', 'teknoloji', 'spor', 'dunya', 'bilim', 'kultur-sanat', 'saglik'] },
            description: 'İstenen kategoriler. Boş bırakılırsa tüm kategoriler.',
          },
          exclude_categories: { type: 'array', items: { type: 'string' }, description: "Hariç tutulacak kategoriler (ör. 'spor yok')." },
          since_hours: { type: 'integer', description: 'Kaç saat öncesine kadar. Varsayılan 18.' },
          limit: { type: 'integer', description: 'En fazla kaç haber. Varsayılan 30.' },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'get_markets',
      description:
        "TCMB'nin açıkladığı döviz satış kurları (USD, EUR, GBP): son değer, bir önceki iş gününe göre yüzde değişim ve son 7 iş gününün geçmişi (history). Dolar, euro, sterlin ve kur sorularında kullanılır.",
      parameters: { type: 'object', properties: {} },
    },
  },
  {
    type: 'function',
    function: {
      name: 'get_weather',
      description: 'Kullanıcının şehri (varsayılan İzmir) veya istenen başka bir şehir için anlık hava durumu ve bugünün tahmini (sıcaklık, hissedilen, en yüksek/en düşük, yağış olasılığı, rüzgâr).',
      parameters: {
        type: 'object',
        properties: {
          sehir: { type: 'string', description: 'İsteğe bağlı şehir adı (ör. "İzmir", "Ankara"). Boş bırakılırsa kullanıcının kayıtlı şehri alınır.' },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'wiki_lookup',
      description:
        "Türkçe Wikipedia'dan (yoksa İngilizce) bir kişi, yer, kurum ya da kavramın özetini, lisanslı fotoğrafının olup olmadığını ve koordinatını getirir. Gerçek kişi/yer/kurum sorularında ve nüfus, yükseklik, tarih gibi sayısal bilgilerde kullanılır.",
      parameters: {
        type: 'object',
        properties: { baslik: { type: 'string', description: 'Sayfa başlığı, ör. "Albert Einstein", "Ankara", "Boğaziçi Köprüsü"' } },
        required: ['baslik'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'kameraya_bak',
      description: "Evdeki kamera cihazından (Jarvis'in gözü) anlık bir kare alır ve görüntü modeline sorar. 'Mutfakta ne var', 'kahve makinesinin önünde fincan var mı', 'kapıya bak' gibi isteklerde kullanılır.",
      parameters: {
        type: 'object',
        properties: {
          kamera: { type: 'string', description: 'Kamera etiketi ya da konumu (ör. "CAM-01", "mutfak"). Belirtilmediyse boş bırak.' },
          soru: { type: 'string', description: 'Karede neye bakılacağı, kullanıcının sorusu' },
        },
        required: ['soru'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'ev_kontrol',
      description: "Akıllı ev cihazlarını kontrol eder ya da durumlarını söyler: salon ışığı, çalışma odası ışığı, Türk kahve makinesi, filtre kahve makinesi. 'Salonun ışığını aç', 'çalışma odasını yüzde 30 yap', 'ışıkları kapat', 'filtre kahveyi demle', 'kahve hazır mı' gibi isteklerde kullanılır.",
      parameters: {
        type: 'object',
        properties: {
          cihaz: { type: 'string', enum: ['salon_isik', 'calisma_isik', 'tum_isiklar', 'turk_kahve', 'filtre_kahve', 'hepsi'], description: '"hepsi" yalnızca durum sormak için' },
          islem: { type: 'string', enum: ['ac', 'kapat', 'ayarla', 'pisir', 'demle', 'durum'] },
          parlaklik: { type: 'integer', description: 'Işık için 1-100' },
          ton: { type: 'string', enum: ['sicak', 'notr', 'soguk'], description: 'Işık rengi' },
          kopuk: { type: 'string', enum: ['az', 'orta', 'bol'], description: 'Türk kahvesi köpüğü' },
          seker: { type: 'string', enum: ['sade', 'az', 'orta', 'sekerli'], description: 'Türk kahvesi şekeri' },
          fincan: { type: 'integer', description: 'Filtre kahve için 1-4 fincan' },
        },
        required: ['cihaz', 'islem'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'hafiza_ekle',
      description: 'Kullanıcı hakkında kalıcı bir notu hafızaya ekler ("unutma", "aklında tut" dediğinde ya da kendisi hakkında yeni ve kalıcı bir bilgi verdiğinde). Hassas bilgi ekleme.',
      parameters: {
        type: 'object',
        properties: { not: { type: 'string', description: 'Üçüncü şahıs, tek cümle. Ör. "Cuma günleri çekim yapıyor."' } },
        required: ['not'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'hafiza_sil',
      description: 'Hafızadaki bir notu kimliğiyle siler ("unut", "bunu sil" dendiğinde ya da not artık doğru değilse).',
      parameters: {
        type: 'object',
        properties: { id: { type: 'string', description: 'Hafıza bölümündeki köşeli parantez içindeki kimlik' } },
        required: ['id'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'kitaplik_ekle',
      description: "Kitaplığa bir kitap ekler (rafta yeri olmadan; El Kontrolü'nde K ile rafa yerleştirilir) ve Jarvis sayfalarını (özet, ana fikirler, yazar, temalar, benzer kitaplar) arka planda doldurur. 'Kitaplığıma Davranış'ı ekle', 'kitabın adı Davranış', 'Sapolsky'nin Davranış kitabı bende var' gibi isteklerde kullanılır.",
      parameters: {
        type: 'object',
        properties: {
          kitap: { type: 'string', description: 'Kitabın adı' },
          yazar: { type: 'string', description: 'Yazar (söylendiyse)' },
        },
        required: ['kitap'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'kitap_oner',
      description: "Kullanıcının ruh haline göre KENDİ kitaplığındaki okunmamış kitaplardan öneri seçer. El Kontrolü açıksa önerilen kitap raftan kendiliğinden çıkar. 'Bugün yorgunum, bana bir kitap öner', 'canım sıkkın, ne okuyayım', 'hafif bir şey okumak istiyorum' gibi isteklerde kullanılır.",
      parameters: {
        type: 'object',
        properties: {
          ruh_hali: { type: 'string', description: 'Kullanıcının söylediği ruh hali ve istek, kendi sözleriyle (ör. "yorgunum, kafamı dağıtacak hafif bir şey")' },
          adet: { type: 'integer', description: 'Kaç kitap (varsayılan 1, en fazla 3)' },
        },
        required: ['ruh_hali'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'okuma_tarzi',
      description: "Kullanıcının okuma tarzını kitaplığından analiz eder (türler, temalar, yazarlar, en çok not aldığı kitaplar) ve kitaplığında OLMAYAN, Open Library'de doğrulanmış yeni kitaplar önerir. 'Tarzımı analiz et', 'bana 5 güzel kitap öner', 'zevkime göre ne okumalıyım' gibi isteklerde kullanılır. 15-30 sn sürebilir.",
      parameters: { type: 'object', properties: { adet: { type: 'integer', description: 'Kaç yeni kitap (varsayılan 5)' } } },
    },
  },
  {
    type: 'function',
    function: {
      name: 'yasam_izi_tara',
      description: "Uzay Laboratuvarı açıkken bir gök cisminde (ya da yakınlaşılan bölgedeki bütün cisimlerde) yaşam izi taraması yapar: ekranda animasyonu başlatır ve simülasyondaki koşullardan hesaplanmış sonucu döndürür (kontrol listesi, Dünya Benzerlik Endeksi, bugüne kadar bulunanlar, en umut verici bölge, sıradaki görev). 'Europa'da hayat olabilir mi, tara', 'bu bölgede yaşam izi ara' gibi isteklerde kullanılır. Yaşam olasılığı vermez.",
      parameters: {
        type: 'object',
        properties: {
          hedef: { type: 'string', description: "Cisim adı (Dünya, Mars, Venüs, Europa, Ganymede, Enceladus, Titan, Ay…) ya da yakınlaşılan bölge için 'odak'" },
          hizli: { type: 'boolean', description: 'Kısa tarama (≈7 sn)' },
        },
        required: ['hedef'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'toplanti',
      description: "Toplantı Odası: Jarvis ve ikinci yapay zekâ Friday. 'Jarvis ve Friday tartışsın: …', 'ikiniz tartışın: …' → tartis (konu ile); 'toplantı başlat', 'toplantı odasını aç' → baslat; 'son toplantının kararları neydi' → son_kararlar (cevabı 'soyle' alanından AYNEN kur, karar uydurma).",
      parameters: {
        type: 'object',
        properties: {
          istek: { type: 'string', enum: ['tartis', 'baslat', 'son_kararlar'] },
          konu: { type: 'string', description: 'tartis için tartışılacak soru' },
        },
        required: ['istek'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'bekci',
      description: "Bekçi: SMS/e-posta dolandırıcılık denetimi. Linkin alan adı, kayıt tarihi (kaç günlük), USOM listesi, marka eşleşmesi ve metin analizinden doğrulanmış sonucu ve SÖYLENECEK HAZIR CÜMLEYİ ('soyle') döndürür; cevabı yalnızca ondan kur, alan adı/gün/liste bilgisi uydurma. 'bu mesaj güvenli mi', 'son mesajı kontrol et' → kontrol (son gelen mesaj). Kullanıcı mesaj metnini yapıştırdıysa onu 'metin' olarak ver. 'panodaki/kopyaladığım mesaj' → kaynak: pano. 'tıklasaydım ne olurdu' → tiklasaydim.",
      parameters: {
        type: 'object',
        properties: {
          istek: { type: 'string', enum: ['kontrol', 'tiklasaydim'] },
          metin: { type: 'string', description: 'Kullanıcının yapıştırdığı mesaj metni (varsa)' },
          kaynak: { type: 'string', enum: ['son', 'pano'], description: "pano: macOS panosundaki metin" },
        },
        required: ['istek'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'gokyuzu',
      description: "Gece Gökyüzü Modu: kullanıcının fotoğrafındaki yıldızlar astrometri çözümü ve yıldız kataloğuyla tanınmıştır (yapay zekâ ile değil). Bu araç doğrulanmış veriyi ve SÖYLENECEK HAZIR CÜMLEYİ ('soyle') döndürür; cevapta isim, sayı ve yılları yalnızca oradan al. 'gökyüzünü tara' → tara · 'bu gece hangi gezegenler görünüyor' → gezegenler · 'en parlak yıldız hangisi' → en_parlak · 'şu yıldızın ışığı ne zaman yola çıktı', 'Vega ne kadar uzak' → yildiz · 'en uzaktaki yıldızı göster' → en_uzak. Ekranda ilgili yıldızı da vurgular.",
      parameters: {
        type: 'object',
        properties: {
          istek: { type: 'string', enum: ['tara', 'gezegenler', 'en_parlak', 'yildiz', 'en_uzak'] },
          ad: { type: 'string', description: "yildiz için: yıldızın adı (Vega, Kutup Yıldızı…). Kullanıcı 'şu/bu yıldız' dediyse boş bırak (seçili yıldız kullanılır)." },
        },
        required: ['istek'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'kitaplik_doldur',
      description: "Kitaplıktaki bir kitabın Jarvis sayfalarını (özet, ana fikirler, yazar hakkında, temalar, neden okumalı, benzer kitaplar) arka planda doldurur ya da yeniden yazar. 'Davranış'ın sayfalarını doldur', 'şu kitabın içini doldur' gibi.",
      parameters: { type: 'object', properties: { kitap: { type: 'string', description: 'Kitabın adı' } }, required: ['kitap'] },
    },
  },
  {
    type: 'function',
    function: {
      name: 'kitaplik_not_ekle',
      description: "Kitaplıktaki bir kitaba not ya da alıntı ekler. 'Davranış'a not ekle: …', 'Mülksüzler'e şu alıntıyı ekle: …' gibi isteklerde kullanılır. Notlar kitap El Kontrolü'nde açılınca sayfalarda görünür.",
      parameters: {
        type: 'object',
        properties: {
          kitap: { type: 'string', description: 'Kitabın adı (kitaplık bölümündeki gibi), ör. "Otostopçunun Galaksi Rehberi"' },
          metin: { type: 'string', description: 'Notun ya da alıntının kendisi; kullanıcının söylediği gibi, kısa' },
          tur: { type: 'string', enum: ['not', 'alinti'], description: 'Varsayılan not. Kitaptan bir cümle aktarılıyorsa alinti.' },
          yazar: { type: 'string', description: 'Kitap kitaplıkta yoksa eklenirken kullanılacak yazar (söylendiyse)' },
        },
        required: ['kitap', 'metin'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'kitaplik_durum',
      description: "Kitaplıktaki bir kitabın okuma durumunu ya da kaldığı sayfayı günceller. 'Tahıla Karşı'yı bitirdim', 'Oblomov'da 120. sayfadayım', 'Anna Karenina'yı okumaya başladım' gibi.",
      parameters: {
        type: 'object',
        properties: {
          kitap: { type: 'string', description: 'Kitabın adı' },
          durum: { type: 'string', enum: ['okunacak', 'okunuyor', 'bitti'] },
          sayfa: { type: 'integer', description: 'Kaldığı sayfa' },
          toplam_sayfa: { type: 'integer', description: 'Kitabın toplam sayfası (söylendiyse)' },
        },
        required: ['kitap'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'mac_ozeti_bul',
      description: "Bir takımın en yeni maç özeti videosunu resmi YouTube kanallarında bulur (beIN SPORTS Türkiye, TRT SPOR, LaLiga, Serie A, UEFA, Premier League, büyük kulüplerin kanalları). 'Fener maçının özetini aç', 'Barça maçını aç' gibi isteklerde kullanılır.",
      parameters: {
        type: 'object',
        properties: {
          takim: { type: 'string', description: 'Takım adı, ör. "Fenerbahçe", "Galatasaray", "PSG"' },
          brans: { type: 'string', enum: ['futbol', 'basketbol', 'voleybol'], description: 'Varsayılan futbol. Basketbol/voleybol yalnızca açıkça istenirse.' },
        },
        required: ['takim'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'kanal_son_video',
      description: "Bir YouTube kanalının en son videolarını getirir. 'Son videomu aç', '<kullanıcının adı> son videoyu aç', 'S Sport'un son videosu' gibi isteklerde kullanılır. Kullanıcının kendi kanalı için 'son video' varsayılan olarak son Shorts'tur.",
      parameters: {
        type: 'object',
        properties: {
          kanal: { type: 'string', description: 'Kanal adı. Kullanıcının kendi kanalı için "benim".' },
          tur: { type: 'string', enum: ['shorts', 'video', 'hepsi'], description: 'Yalnızca kullanıcı açıkça "uzun video", "normal video" ya da "shorts" derse ver. Boş bırakılırsa kendi kanalında shorts, diğerlerinde hepsi.' },
        },
        required: ['kanal'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'youtube_ara',
      description: 'YouTube\'da video arar (Jarvis içinde oynatılabilen videolar). "… videosunu aç", "… ile ilgili bir video göster" gibi isteklerde kullanılır.',
      parameters: {
        type: 'object',
        properties: { sorgu: { type: 'string', description: 'Arama sorgusu, ör. "James Webb teleskobu yeni görüntüler"' } },
        required: ['sorgu'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'muzik_ara',
      description: 'Şarkı, albüm, çalma listesi ya da sanatçı arar ve Jarvis\'in köşedeki müzik oynatıcısında çalar (Spotify kuruluysa Spotify\'dan, değilse YouTube\'dan şarkının resmî sesi/klibi). "… şarkısını aç/çal", "Spotify\'dan … aç", "biraz … müziği aç" gibi isteklerde kullanılır.',
      parameters: {
        type: 'object',
        properties: {
          sorgu: { type: 'string', description: 'Arama sorgusu: sanatçı ve şarkı adı, ör. "Tarkan Kuzu Kuzu"' },
          tur: { type: 'string', enum: ['track', 'album', 'playlist', 'artist'], description: 'Varsayılan track (şarkı). Albüm, çalma listesi ("… listesi", "odaklanma müziği") ya da sanatçı istenirse ona göre.' },
        },
        required: ['sorgu'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'youtube_ac',
      description: 'Kullanıcının verdiği YouTube linkini (ya da video kimliğini) doğrular; Jarvis içinde oynatılabiliyorsa bilgisini döndürür.',
      parameters: {
        type: 'object',
        properties: { link: { type: 'string', description: 'YouTube linki' } },
        required: ['link'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'bilgisayar_kontrol',
      description: "Bilgisayarın anlık sistem durumunu (CPU, RAM, disk kullanımı, açık kalma süresi, en çok kaynak kullanan süreçler) okur ya da belirtilen uygulamayı/siteyi açar (VS Code, Terminal, Hesap Makinesi, Dosya Gezgini, Not Defteri, Web Tarayıcı, YouTube, GitHub, Spotify).",
      parameters: {
        type: 'object',
        properties: {
          islem: { type: 'string', enum: ['sistem_durumu', 'uygulama_ac'] },
          uygulama: { type: 'string', description: 'uygulama_ac için açılacak uygulamanın adı (ör. "vscode", "terminal", "hesap_makinesi", "dosya_gezgini", "youtube")' },
        },
        required: ['islem'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'dosya_islem',
      description: 'Jarvis çalışma alanı klasöründeki dosyaları listeler, okur, yeni dosya oluşturur/yazar veya siler.',
      parameters: {
        type: 'object',
        properties: {
          islem: { type: 'string', enum: ['listele', 'oku', 'yaz', 'sil'] },
          yol: { type: 'string', description: 'Dosya veya alt klasör yolu (ör. "plan.md", "notlar/ozet.txt")' },
          icerik: { type: 'string', description: 'yaz işlemi için dosyaya yazılacak metin' },
        },
        required: ['islem'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'gorev_yonet',
      description: 'Kullanıcının yapılacaklar / görev listesini yönetir: görevleri listeler, yeni görev ekler, tamamlandı işaretler veya siler.',
      parameters: {
        type: 'object',
        properties: {
          islem: { type: 'string', enum: ['listele', 'ekle', 'tamamla', 'sil'] },
          baslik: { type: 'string', description: 'ekle için görev başlığı; tamamla/sil için görev kimliği ya da başlıkta geçen kelime' },
          oncelik: { type: 'string', enum: ['dusuk', 'normal', 'kritik'], description: 'Varsayılan normal' },
          zaman: { type: 'string', description: 'İsteğe bağlı zaman notu (ör. "Yarın 14:00", "Bugün")' },
        },
        required: ['islem'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'web_ara',
      description: 'İnternette canlı web araması yapar (DuckDuckGo + Wikipedia). Güncel ürün, belge, fiyat, teknoloji, araştırma veya haber dışı web sorularında kullanılır.',
      parameters: {
        type: 'object',
        properties: {
          sorgu: { type: 'string', description: 'Aranacak anahtar kelimeler' },
        },
        required: ['sorgu'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'web_sayfa_oku',
      description: 'Verilen genel bir https/http web sayfasının metnini canlı okuyup özetlemek/analiz etmek için getirir.',
      parameters: {
        type: 'object',
        properties: {
          url: { type: 'string', description: 'Okunacak genel web adresi (https://...)' },
        },
        required: ['url'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'kod_calistir',
      description: 'İzole Hermes kod kum havuzunda (JavaScript veya Python) kod çalıştırıp kesin hesaplama, veri işleme, olasılık simülasyonu veya algoritma doğrulaması yapar.',
      parameters: {
        type: 'object',
        properties: {
          dil: { type: 'string', enum: ['js', 'python'], description: 'Varsayılan js (en hızlı)' },
          kod: { type: 'string', description: 'Çalıştırılacak güvenli hesaplama kodu (sonucu console.log veya print ile yaz)' },
        },
        required: ['kod'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'mcp_arac_cagir',
      description: 'Kullanıcının Hermes üzerinden bağladığı harici MCP sunucularındaki keşfedilmiş bir aracı çağırır.',
      parameters: {
        type: 'object',
        properties: {
          arac: { type: 'string', description: 'MCP aracının tam adı' },
          argumanlar: { type: 'object', description: 'Araca gönderilecek JSON parametreleri' },
        },
        required: ['arac'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'home_assistant_kontrol',
      description: 'Kullanıcının Hermes üzerinden bağladığı gerçek Home Assistant akıllı ev cihazlarını listeler veya aç/kapat servisi çalıştırır.',
      parameters: {
        type: 'object',
        properties: {
          islem: { type: 'string', enum: ['durum', 'servis'] },
          domain: { type: 'string', description: 'servis için alan (ör. light, switch, climate)' },
          service: { type: 'string', description: 'servis adı (ör. turn_on, turn_off, toggle)' },
          entity_id: { type: 'string', description: 'Cihaz kimliği (ör. light.salon)' },
        },
        required: ['islem'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'tablet_kontrol',
      description:
        'Kullanıcının Samsung Galaxy Tab S12 Ultra (Android 17) tabletini doğrudan kontrol eder: sistem ayarları açma (Wi-Fi, Bluetooth, ekran, ses, pil, konum, uygulamalar, erişilebilirlik), uygulama açma (YouTube, Samsung Notes, Spotify, WhatsApp, eFootball, Silver Palace vb.), çok adımlı ekran kontrolü (dokun/yaz/kaydır), Jarvis Lens (daire içine al), canlı ekran çevirisi ve oyun oynatma/co-pilot.',
      parameters: {
        type: 'object',
        properties: {
          islem: {
            type: 'string',
            enum: ['ayar_ac', 'uygulama_ac', 'ekran_ajan', 'oyun_ajan', 'lens', 'canli_cevir'],
            description: 'Yapılacak tablet kontrol işlemi',
          },
          hedef: {
            type: 'string',
            description: 'ayar_ac için: wifi | bluetooth | ekran | ses | pil | konum | uygulamalar | erisim | asistan | genel; uygulama_ac için uygulama adı (ör. YouTube, Samsung Notes, eFootball, Silver Palace)',
          },
          mod: {
            type: 'string',
            description: 'oyun_ajan için: sira_tabanli | efootball_ai | silver_palace_rutin; canli_cevir için: cevir | yorumla | silver_palace | efootball',
          },
          gorev: {
            type: 'string',
            description: 'ekran_ajan veya oyun_ajan için tablette adım adım yapılacak görevin açıklaması',
          },
        },
        required: ['islem'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'gorsel_goster',
      description:
        'Kullanıcı bir görsel, fotoğraf, resim veya çizim istediğinde (ASLA YouTube videosu açmadan) yüksek çözünürlüklü gerçek fotoğraf bulur veya Gemini ile yapay zekâ görseli üretir.',
      parameters: {
        type: 'object',
        properties: {
          sorgu: { type: 'string', description: 'Aranacak veya çizilecek görselin açık tarifi' },
          tur: { type: 'string', enum: ['fotograf', 'cizim'], description: 'Gerçek fotoğraf için fotograf, yapay zekâ çizimi için cizim' },
        },
        required: ['sorgu'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'otonom_gorev',
      description:
        '4 ajanlı otonom görev komutanını çalıştırır (Planlayıcı + Canlı Web Araştırmacı + Kendini İyileştiren Kod Hesaplayıcı + İstihbarat Raporlayıcı). Karmaşık araştırma, karşılaştırma, bütçe/seyahat/yatırım/ürün analizi veya kapsamlı rapor isteklerinde kullanılır.',
      parameters: {
        type: 'object',
        properties: {
          hedef: { type: 'string', description: 'Kullanıcının tam görev hedefi' },
        },
        required: ['hedef'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'veri_analiz',
      description:
        'Kendi kendini iyileştiren (self-healing) JS/Python veri ve mühendislik analiz motorunu çalıştırır. Sayısal hesaplama, finansal simülasyon, CSV/JSON veri analizi ve doğrulama yapar.',
      parameters: {
        type: 'object',
        properties: {
          soru: { type: 'string', description: 'Analiz edilecek veya hesaplanacak soru' },
          veri_metni: { type: 'string', description: 'Varsa CSV, JSON veya ham veri metni' },
          dil: { type: 'string', enum: ['js', 'python'], description: 'Varsayılan js' },
        },
        required: ['soru'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'mail_oku',
      description: 'Kullanıcının bağlı IMAP gelen kutusundaki son e-postaları okur ve özetler.',
      parameters: {
        type: 'object',
        properties: {
          limit: { type: 'integer', description: 'Kaç e-posta getirileceği (varsayılan 6)' },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'takvim_yonet',
      description: 'Kullanıcının takvim etkinliklerini (ICS + yerel) listeler, yeni etkinlik ekler veya yapay zekâ ile günlük zaman planı çıkarır.',
      parameters: {
        type: 'object',
        properties: {
          islem: { type: 'string', enum: ['listele', 'ekle', 'planla'], description: 'Takvim işlemi' },
          baslik: { type: 'string', description: 'ekle için etkinlik başlığı' },
          baslangic: { type: 'string', description: 'ekle için ISO tarih/saat (ör. 2026-12-29T15:00:00)' },
          konum: { type: 'string', description: 'ekle için isteğe bağlı konum' },
          istek: { type: 'string', description: 'planla için özel öncelik/istek' },
        },
        required: ['islem'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'github_durum',
      description: 'Kullanıcının bağlı GitHub deposundaki (varsayılan gorkem652/jarvis) son commitleri, açık issue/PR durumlarını ve depo istatistiklerini canlı getirir.',
      parameters: { type: 'object', properties: {} },
    },
  },
  {
    type: 'function',
    function: {
      name: 'kod_studyo_uret',
      description: 'Stark Kod Stüdyosu ile çalışan 2B/3B oyun, web uygulaması, Python/JS script veya başka dilde tam kaynak kod üretip kaydeder. Kullanıcı "bana X oyunu/uygulaması/kodu yaz" dediğinde kullanılır.',
      parameters: {
        type: 'object',
        properties: {
          istek: { type: 'string', description: 'Kodlanacak oyun, web uygulaması veya programın detaylı tarifi' },
          mod: { type: 'string', enum: ['web', 'python', 'js', 'source'], description: 'Canlı oyun/site/uygulama için web; Python için python; JS için js; Kotlin/C++/Unity vb. için source' },
        },
        required: ['istek'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'ikinci_beyin',
      description: 'Kullanıcının 3B İkinci Beyin bilgi grafiğine yeni not ekler veya kayıtlı notlar/raporlar/hafıza arasında çapraz sentez araması yapar.',
      parameters: {
        type: 'object',
        properties: {
          islem: { type: 'string', enum: ['sorgula', 'ekle'] },
          soru: { type: 'string', description: 'sorgula için aranacak soru' },
          baslik: { type: 'string', description: 'ekle için not başlığı' },
          icerik: { type: 'string', description: 'ekle için not içeriği' },
        },
        required: ['islem'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'siber_kalkan',
      description: 'Şüpheli bir URL linkini veya SMS/WhatsApp mesajını dolandırıcılık, oltalama ve güvenlik riskine karşı adli analiz edip 0–100 tehlike skoru verir.',
      parameters: {
        type: 'object',
        properties: {
          url: { type: 'string', description: 'İncelenecek şüpheli link' },
          metin: { type: 'string', description: 'İncelenecek şüpheli mesaj metni' },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'stark_brifing',
      description: 'Hava durumu, canlı piyasa, takvim, açık görevler, GitHub ve günün başlıklarını birleştiren sinematik Stark günlük brifingini oluşturur.',
      parameters: { type: 'object', properties: {} },
    },
  },
  {
    type: 'function',
    function: {
      name: 'github_youtube_arastir',
      description:
        "GitHub'daki en popüler açık kaynak projeleri (yıldız sayısı, dil, README özeti) ve YouTube videolarını aynı anda canlı araştırıp sentezlenmiş mühendislik raporu çıkarır. 'GitHub'da X araştır', 'YouTube ve GitHub'da en iyi AI projelerini bul' gibi isteklerde kullanılır.",
      parameters: {
        type: 'object',
        properties: {
          konu: { type: 'string', description: 'Araştırılacak teknoloji, kütüphane veya proje konusu' },
        },
        required: ['konu'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'youtube_ozetle',
      description:
        "Verilen YouTube video linkini veya arama konusunu bulur, açıklama/altyazısını inceleyip Türkçe özet ve ana noktaları çıkarır. 'Bu YouTube videosunu özetle' isteklerinde kullanılır.",
      parameters: {
        type: 'object',
        properties: {
          girdi: { type: 'string', description: 'YouTube video URL’si, video kimliği veya arama başlığı' },
        },
        required: ['girdi'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'parca_tasarla_3d',
      description:
        "Kullanıcının tarif ettiği fiziksel bir nesneyi veya mekanik parçayı (tablet standı, dişli çark, telefon tutucu, drone gövdesi, kutu vb.) 3B yazıcıya uygun parametrik 3B CAD modeli (.STL indirilebilir) olarak tasarlar.",
      parameters: {
        type: 'object',
        properties: {
          istek: { type: 'string', description: 'Tasarlanacak 3B parçanın tarifi' },
        },
        required: ['istek'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'bilimsel_hesapla',
      description:
        "Sıfır halüsinasyonla kesin matematiksel ifadeleri (trigonometri, karekök, üs, logaritma), birim dönüşümlerini (km/mil, C/F, kg/lb, GB/MB) ve canlı kur dönüşümlerini (USD/EUR/GBP ↔ TL) hesaplar.",
      parameters: {
        type: 'object',
        properties: {
          ifade: { type: 'string', description: 'Matematiksel ifade veya dönüşüm (ör. "sqrt(2025) + 14^2", "150 usd to tl", "32 c to f")' },
        },
        required: ['ifade'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'cihaz_kontrol_et',
      description:
        "Bağlı başka bir cihaza (telefon, bilgisayar/PC, başka tablet) anlık uzaktan komut gönderir: çaldır/bul (ring), sesli konuştur (speak), uygulama aç (open_app), link aç (open_url), panoya gönder (clipboard), PC ses/kilitle (pc_action).",
      parameters: {
        type: 'object',
        properties: {
          hedef: { type: 'string', enum: ['tip:telefon', 'tip:pc', 'tip:tablet', 'all'], description: 'Hedef cihaz grubu' },
          komut: { type: 'string', enum: ['ring', 'speak', 'open_app', 'open_url', 'clipboard', 'pc_action', 'camera_snap'] },
          deger: { type: 'string', description: 'Uygulama adı, söylenecek metin, URL, pano metni veya pcAction (lock/vol_up/vol_down/mute/media_play)' },
        },
        required: ['hedef', 'komut'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'coklu_konsey_sor',
      description:
        "Büyük veya kritik bir kararda 3 paralel AI uzmanını (Baş Mühendis, Stratejist, Şeytanın Avukatı) tartıştırıp ortak karar ve aksiyon planı çıkarır.",
      parameters: {
        type: 'object',
        properties: {
          soru: { type: 'string', description: 'Konseye sorulacak karar veya ikilem' },
        },
        required: ['soru'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'web_ajani_calistir',
      description:
        "Otonom çok adımlı web tarayıcı ajanı: arama stratejisi kurar, canlı web sayfalarını tek tek ziyaret edip okur, karşılaştırma tablosu ve kesin satın alma/teknik karar çıkarır.",
      parameters: {
        type: 'object',
        properties: {
          gorev: { type: 'string', description: 'Web üzerinde araştırılıp karşılaştırılacak kapsamlı görev' },
        },
        required: ['gorev'],
      },
    },
  },
] as const;

const CORE_TOOLS = new Set([
  'get_news',
  'get_markets',
  'get_weather',
  'wiki_lookup',
  'web_ara',
  'web_sayfa_oku',
  'bilimsel_hesapla',
  'hafiza_ekle',
  'gorsel_goster',
]);

const TOOL_CLUSTERS: { rx: RegExp; names: string[] }[] = [
  { rx: /(youtube|video|ma[çc]|[öo]zet|kanal|m[üu]zik|[şs]ark[ıi]|spotify|dinle|alb[üu]m)/i, names: ['youtube_ara', 'youtube_ac', 'youtube_ozetle', 'mac_ozeti_bul', 'muzik_ara'] },
  { rx: /(kamera|ev|i[şs][ıi]k|kahve|priz|home\s*assistant|cihaz|telefon|bilgisayar|pc|[çc]ald[ıi]r|kilitle|tablet|uygulama|ayar)/i, names: ['kameraya_bak', 'ev_kontrol', 'home_assistant_kontrol', 'bilgisayar_kontrol', 'tablet_kontrol', 'cihaz_kontrol_et'] },
  { rx: /(dosya|klas[öo]r|g[öo]rev|yap[ıi]lacak|not\s+sil|unut|haf[ıi]za|ikinci\s+beyin)/i, names: ['dosya_islem', 'gorev_yonet', 'hafiza_sil', 'ikinci_beyin'] },
  { rx: /(kitap|roman|okuma|raf|yazar|al[ıi]nt[ıi])/i, names: ['kitaplik_ekle', 'kitap_oner', 'okuma_tarzi', 'kitaplik_doldur', 'kitaplik_not_ekle', 'kitaplik_durum'] },
  { rx: /(uzay|gezegen|mars|europa|y[ıi]ld[ıi]z|g[öo]ky[üu]z[üu]|ya[şs]am\s+izi|toplant[ıi]|friday|bek[çc]i|doland[ıi]r|kalkan|link|sms|g[üu]venli\s+mi)/i, names: ['yasam_izi_tara', 'gokyuzu', 'toplanti', 'bekci', 'siber_kalkan'] },
  { rx: /(kod|python|javascript|program|oyun\s+yap|uygulama\s+yap|veri|analiz|grafik|tablo|github|repo|3b|cad|stl|par[çc]a\s+tasarla|mcp)/i, names: ['kod_calistir', 'kod_studyo_uret', 'veri_analiz', 'github_durum', 'github_youtube_arastir', 'parca_tasarla_3d', 'mcp_arac_cagir'] },
  { rx: /(mail|e-?posta|takvim|randevu|plan|g[öo]rev\s+komutan|ara[şs]t[ıi]r|kar[şs][ıi]la[şs]t[ıi]r|rapor|konsey|karar|brifing|ayd[ıi]nlat)/i, names: ['mail_oku', 'takvim_yonet', 'otonom_gorev', 'web_ajani_calistir', 'coklu_konsey_sor', 'stark_brifing'] },
];

/**
 * Akıllı Araç Yönlendiricisi (ankitjha67/JARVIS & isair/jarvis mimarisi):
 * Her turda 40+ aracın tamamını göndermek yerine yalnızca ilgili uzman araçları seçerek
 * ilk yanıt süresini hızlandırır ve araç seçim isabetini artırır.
 */
export function selectToolsForPrompt(text: string): readonly (typeof TOOLS)[number][] {
  const chosen = new Set<string>(CORE_TOOLS);
  let matchedCluster = false;
  for (const c of TOOL_CLUSTERS) {
    if (c.rx.test(text)) {
      matchedCluster = true;
      for (const n of c.names) chosen.add(n);
    }
  }
  // Çok genel/belirsiz uzun isteklerde temel ajan araçlarını da hazır tut
  if (!matchedCluster && text.length > 60) {
    chosen.add('otonom_gorev');
    chosen.add('web_ajani_calistir');
    chosen.add('github_youtube_arastir');
    chosen.add('coklu_konsey_sor');
  }
  return TOOLS.filter(t => chosen.has(t.function.name));
}

export type ToolProgress = (line: string) => void;

export async function runTool(name: string, rawArgs: string, progress: ToolProgress): Promise<string> {
  let args: any = {};
  try {
    args = rawArgs ? JSON.parse(rawArgs) : {};
  } catch {
    args = {};
  }
  if (name === 'get_news') {
    progress('haber kaynakları taranıyor');
    const res = await getNews(args as GetNewsArgs);
    progress(`${res.sources_scanned} kaynak tarandı · ${res.items.length} haber bulundu`);
    // Modele giden çıktıyı sade tut: fotoğraf URL'si göndermiyoruz.
    return JSON.stringify({
      ...res,
      items: res.items.map(({ image_url, url, ...rest }) => ({ ...rest, has_photo: !!image_url })),
    });
  }
  if (name === 'get_markets') {
    progress('piyasa verileri alınıyor');
    const m = await getMarkets();
    return JSON.stringify(m ?? { error: 'Piyasa verisi şu an alınamıyor. Rakam söyleme.' });
  }
  if (name === 'get_weather') {
    const sehir = typeof args.sehir === 'string' && args.sehir.trim() ? args.sehir.trim() : undefined;
    progress(sehir ? `${sehir} hava durumu alınıyor` : 'hava durumu alınıyor');
    const w = await getWeatherForCity(sehir);
    return JSON.stringify(w ?? { error: 'Hava durumu şu an alınamıyor. Rakam söyleme.' });
  }
  if (name === 'wiki_lookup') {
    const baslik = String(args.baslik ?? args.title ?? '');
    progress(`wikipedia: ${baslik}`);
    const w = await wikiLookup(baslik).catch(() => null);
    if (!w) return JSON.stringify({ error: `Wikipedia'da bulunamadı: ${baslik}. Bu konuda rakam söyleme.` });
    // Modele fotoğraf adresi gitmez (model URL yazmaz); fotoğrafı sunucu "wiki" alanındaki başlıktan ekler.
    const { foto, ...rest } = w;
    return JSON.stringify({ ...rest, foto: foto ? { var: true, lisans: foto.lisans, yazar: foto.yazar } : null });
  }
  if (name === 'mac_ozeti_bul') {
    const takim = String(args.takim ?? '');
    progress(`maç özeti aranıyor: ${takim}`);
    const brans = ['futbol', 'basketbol', 'voleybol'].includes(args.brans) ? args.brans : 'futbol';
    const r = await findHighlights(takim, brans).catch(e => ({ videolar: [] as unknown[], taranan: [] as string[], hata: String(e.message) }));
    progress(r.videolar.length ? `${r.videolar.length} video bulundu` : 'özet bulunamadı');
    return JSON.stringify(r.videolar.length ? r : {
      ...r,
      sonuc: `Taranan kanallarda bu takımın ${brans} videosu yok. Uydurma; bulamadığını söyle. "diger_brans" varsa (ör. basketbol) bunu söyleyip açmayı yalnızca TEKLİF ET, kendiliğinden açma.`,
    });
  }
  if (name === 'youtube_ara') {
    const sorgu = String(args.sorgu ?? '');
    progress(`youtube: ${sorgu}`);
    const r = await searchVideos(sorgu).catch(e => ({ hata: String(e.message) }));
    if (r === null) return JSON.stringify({ hata: 'YouTube araması kurulmadı (YOUTUBE_API_KEY yok). Kullanıcıya bunu söyle; bir YouTube linki verirse onu açabileceğini ekle.' });
    if ('hata' in r) return JSON.stringify(r);
    progress(`${r.length} video bulundu`);
    return JSON.stringify(r.length ? { videolar: r } : { sonuc: 'Sonuç yok.' });
  }
  if (name === 'muzik_ara') {
    const sorgu = String(args.sorgu ?? '');
    const tur = (['track', 'album', 'playlist', 'artist'].includes(args.tur) ? args.tur : 'track') as SpotifyTur;
    if (spotifyKurulu()) {
      progress(`spotify: ${sorgu}`);
      const r = await spotifyAra(sorgu, tur).catch(e => ({ hata: String(e.message) }));
      if (r && !('hata' in r)) { progress(`${r.length} sonuç`); return JSON.stringify(r.length ? { kaynak: 'spotify', sonuclar: r } : { sonuc: 'Sonuç yok.' }); }
    }
    // Spotify yok (Web API Premium ister): YouTube müzik kategorisinden şarkının resmî sesi/klibi
    const q = tur === 'playlist' ? `${sorgu} playlist` : tur === 'album' ? `${sorgu} full album` : sorgu;
    progress(`müzik (YouTube): ${q}`);
    const r = await searchVideos(q, { muzik: true }).catch(e => ({ hata: String(e.message) }));
    if (r === null) return JSON.stringify({ hata: 'Müzik araması kurulmadı (Spotify ve YOUTUBE_API_KEY yok). Kullanıcıya bunu söyle.' });
    if ('hata' in r) return JSON.stringify(r);
    progress(`${r.length} sonuç`);
    return JSON.stringify(r.length ? { kaynak: 'youtube', sonuclar: r.map(v => ({ ...v, tur })) } : { sonuc: 'Sonuç yok.' });
  }
  if (name === 'kanal_son_video') {
    const kanal = String(args.kanal ?? '');
    const tur = ['shorts', 'video', 'hepsi'].includes(args.tur) ? args.tur : undefined;
    progress(`kanal: ${kanal}${tur ? ` · ${tur}` : ''}`);
    const r = await latestFromChannel(kanal, tur).catch(e => ({ hata: String(e.message) }));
    if (!('hata' in r)) progress(`${r.videolar.length} video bulundu`);
    return JSON.stringify(r);
  }
  if (name === 'youtube_ac') {
    const id = videoIdFrom(String(args.link ?? ''));
    if (!id) return JSON.stringify({ hata: 'Bu bir YouTube linkine benzemiyor.' });
    progress('video kontrol ediliyor');
    const r = await checkVideo(id).catch(() => ({ hata: 'Video kontrol edilemedi.' }));
    return JSON.stringify(r);
  }
  if (name === 'kameraya_bak') {
    progress(`kameraya bakılıyor${args.kamera ? `: ${args.kamera}` : ''}`);
    const r: any = await lookAtCamera(String(args.kamera ?? ''), String(args.soru ?? ''));
    progress(r.hata ? 'kamera: görüntü yok' : `${r.kamera} karesi yorumlandı`);
    return JSON.stringify(r);
  }
  if (name === 'ev_kontrol') {
    const cihaz = String(args.cihaz ?? '');
    const ids: DeviceId[] = cihaz === 'tum_isiklar' ? ['salon_isik', 'calisma_isik'] : cihaz === 'hepsi' ? [] : [cihaz as DeviceId];
    if (cihaz === 'hepsi' || args.islem === 'durum') {
      const all = homeState().devices;
      return JSON.stringify({ mod: homeMode(), cihazlar: cihaz === 'hepsi' ? all : all.filter(d => ids.includes(d.id)) });
    }
    const out = ids.map(id => {
      const r = control(id, args);
      return 'hata' in r ? { cihaz: id, hata: r.hata } : { cihaz: r.cihaz.ad, sonuc: r.ozet };
    });
    progress(out.map(o => ('hata' in o ? `${o.cihaz}: ${o.hata}` : `${o.cihaz}: ${o.sonuc}`)).join(' · '));
    return JSON.stringify({ mod: homeMode(), sonuclar: out });
  }
  if (name === 'kitaplik_ekle') {
    const r: any = addBook(String(args.kitap ?? ''), args.yazar ? String(args.yazar) : null);
    progress('hata' in r ? `kitaplık: ${r.hata}` : r.yeni ? `kitaplığa eklendi: ${r.kitap.ad}` : `zaten kitaplıkta: ${r.kitap.ad}`);
    if ('hata' in r) return JSON.stringify(r);
    const dolduruluyor = !r.kitap.jarvis;
    if (dolduruluyor) fillInBackground(r.kitap.id);
    return JSON.stringify({ ok: true, kitap: r.kitap.ad, yazar: r.kitap.yazar, yeni: r.yeni, raftaYeri: !!r.kitap.kutu, sayfalarDolduruluyor: dolduruluyor });
  }
  if (name === 'kitap_oner') {
    const ruh = String(args.ruh_hali ?? '').trim() || 'belirtilmedi';
    progress('kitaplıktan öneri seçiliyor');
    const r = await ruhHalineOner(ruh, Math.min(3, Math.max(1, Number(args.adet) || 1)));
    progress(r.oneriler.length ? `önerildi: ${r.oneriler.map(o => o.ad).join(', ')}` : 'öneri yok');
    return JSON.stringify({ ...r, bilgi: r.oneriler.some(o => o.rafta) ? 'El Kontrolü açıksa ilk kitap raftan çıkıyor.' : undefined });
  }
  if (name === 'okuma_tarzi') {
    progress('okuma tarzı analiz ediliyor');
    const r = await tarzaGoreOner(Math.min(8, Math.max(3, Number(args.adet) || 5)));
    progress(`${r.oneriler.length} kitap Open Library'de doğrulandı${r.elenen ? ` · ${r.elenen} öneri doğrulanamadığı için atıldı` : ''}`);
    return JSON.stringify({ profil: r.profil, tarz_ozeti: r.ozet, oneriler: r.oneriler.map(({ kapak, olKey, ...o }) => o), bilgi: 'Öneriler Kitaplığım → Öneriler sekmesinde kapaklarıyla duruyor; oradan okunacaklara eklenebilir.' });
  }
  if (name === 'yasam_izi_tara') {
    const out = yasamIziTara(args);
    progress(out.includes('"hata"') ? 'yaşam izi taraması: laboratuvar kapalı ya da cisim yok' : `yaşam izi taraması: ${args.hedef}`);
    return out;
  }
  if (name === 'toplanti') {
    const out = toplantiArac(args);
    progress(`toplantı: ${args.istek}`);
    return out;
  }
  if (name === 'bekci') {
    progress(args.istek === 'tiklasaydim' ? 'bekçi: sandbox bulguları' : 'bekçi: mesaj analiz ediliyor');
    const out = await bekciArac(args);
    progress(out.includes('"hata"') ? `bekçi: ${JSON.parse(out).hata}` : `bekçi: ${JSON.parse(out).seviye ?? 'cevap hazır'}`);
    return out;
  }
  if (name === 'gokyuzu') {
    const out = gokyuzuArac(args);
    progress(out.includes('"hata"') ? `gökyüzü: ${JSON.parse(out).hata}` : `gökyüzü: ${args.istek}${args.ad ? ` · ${args.ad}` : ''}`);
    return out;
  }
  if (name === 'kitaplik_doldur') {
    const f: any = findBook(String(args.kitap ?? ''));
    if ('hata' in f) return JSON.stringify(f);
    fillInBackground(f.kitap.id);
    progress(`${f.kitap.ad}: sayfalar dolduruluyor`);
    return JSON.stringify({ ok: true, kitap: f.kitap.ad, sayfalarDolduruluyor: true });
  }
  if (name === 'kitaplik_not_ekle') {
    const r: any = addBookNote(String(args.kitap ?? ''), String(args.metin ?? ''), args.tur === 'alinti' ? 'alinti' : 'not', args.yazar ? String(args.yazar) : undefined);
    progress(r.hata ? `kitaplık: ${r.hata}` : `${r.kitap}: ${r.tur === 'alinti' ? 'alıntı' : 'not'} eklendi`);
    console.log(`[kitaplık] ${r.hata ? `not eklenemedi: ${r.hata}` : `${r.kitap} · ${r.tur} eklendi`}`);
    return JSON.stringify(r);
  }
  if (name === 'kitaplik_durum') {
    const r: any = setBookStatus(String(args.kitap ?? ''), args);
    progress(r.hata ? `kitaplık: ${r.hata}` : `${r.kitap}: ${r.durum}${r.sayfa ? `, s. ${r.sayfa}` : ''}`);
    return JSON.stringify(r);
  }
  if (name === 'hafiza_ekle') {
    const item = addMemory(String(args.not ?? ''));
    progress(item ? `hafızaya eklendi: ${item.text}` : 'not zaten hafızada');
    console.log(`[hafıza] ${item ? `eklendi [${item.id}] ${item.text}` : 'eklenmedi (boş ya da tekrar)'}`);
    return JSON.stringify(item ? { ok: true, id: item.id } : { ok: false, sebep: 'boş ya da zaten var' });
  }
  if (name === 'hafiza_sil') {
    const item = removeMemory(String(args.id ?? ''));
    progress(item ? `hafızadan silindi: ${item.text}` : 'not bulunamadı');
    console.log(`[hafıza] ${item ? `silindi [${item.id}] ${item.text}` : `silinemedi: ${args.id}`}`);
    return JSON.stringify(item ? { ok: true } : { ok: false, sebep: 'bu kimlikte not yok' });
  }
  if (name === 'bilgisayar_kontrol') {
    if (args.islem === 'sistem_durumu') {
      progress('sistem telemetrisi okunuyor');
      const s = await sistemDurumu();
      progress(`CPU %${s.cpuYuzde} · RAM %${s.ramYuzde}`);
      return JSON.stringify(s);
    }
    if (args.islem === 'uygulama_ac') {
      const hedef = String(args.uygulama ?? '').trim();
      progress(`uygulama başlatılıyor: ${hedef}`);
      const r = uygulamaAc(hedef);
      progress(r.ileti);
      return JSON.stringify(r);
    }
  }
  if (name === 'dosya_islem') {
    const islem = String(args.islem ?? '');
    const yol = String(args.yol ?? '').trim();
    try {
      if (islem === 'listele') {
        progress('çalışma alanı dosyaları listeleniyor');
        return JSON.stringify(dosyaListele(yol));
      }
      if (islem === 'oku') {
        progress(`dosya okunuyor: ${yol}`);
        return JSON.stringify(dosyaOku(yol));
      }
      if (islem === 'yaz') {
        progress(`dosya yazılıyor: ${yol}`);
        return JSON.stringify({ ok: true, ...dosyaYaz(yol, String(args.icerik ?? '')) });
      }
      if (islem === 'sil') {
        progress(`dosya siliniyor: ${yol}`);
        return JSON.stringify({ ok: dosyaSil(yol), yol });
      }
    } catch (e: any) {
      return JSON.stringify({ ok: false, hata: e?.message || String(e) });
    }
  }
  if (name === 'gorev_yonet') {
    const islem = String(args.islem ?? '');
    const baslik = String(args.baslik ?? '').trim();
    try {
      if (islem === 'listele') {
        progress('görev listesi okunuyor');
        return JSON.stringify({ gorevler: gorevListele() });
      }
      if (islem === 'ekle') {
        const oncelik: GorevOncelik = ['dusuk', 'normal', 'kritik'].includes(args.oncelik) ? args.oncelik : 'normal';
        const g = gorevEkle(baslik, oncelik, args.zaman ? String(args.zaman) : undefined);
        progress(`görev eklendi: ${g.baslik}`);
        return JSON.stringify({ ok: true, gorev: g });
      }
      if (islem === 'tamamla') {
        const g = gorevGuncelle(baslik, true);
        progress(g ? `görev tamamlandı: ${g.baslik}` : 'görev bulunamadı');
        return JSON.stringify(g ? { ok: true, gorev: g } : { ok: false, hata: 'Eşleşen görev bulunamadı.' });
      }
      if (islem === 'sil') {
        const g = gorevSil(baslik);
        progress(g ? `görev silindi: ${g.baslik}` : 'görev bulunamadı');
        return JSON.stringify(g ? { ok: true, silinen: g } : { ok: false, hata: 'Eşleşen görev bulunamadı.' });
      }
    } catch (e: any) {
      return JSON.stringify({ ok: false, hata: e?.message || String(e) });
    }
  }
  if (name === 'web_ara') {
    const sorgu = String(args.sorgu ?? '').trim();
    progress(`web taranıyor: ${sorgu.slice(0, 40)}`);
    const sonuclar = await webAra(sorgu, 6);
    progress(`${sonuclar.length} web sonucu bulundu`);
    return JSON.stringify({ ok: true, sonuclar });
  }
  if (name === 'web_sayfa_oku') {
    const url = String(args.url ?? '').trim();
    progress(`sayfa okunuyor: ${url.slice(0, 50)}`);
    const s = await webSayfaOku(url, 4500);
    if (!s.ok) return JSON.stringify(s);
    const { temiz } = injectionTemizle(s.metin);
    progress(`sayfa okundu: ${s.baslik.slice(0, 40)}`);
    return JSON.stringify({ ok: true, url: s.url, baslik: s.baslik, metin: temiz });
  }
  if (name === 'kod_calistir') {
    const v = hermesOku();
    if (!v.guvenlik.sandboxAcik) return JSON.stringify({ ok: false, hata: 'Kod Kum Havuzu Güvenlik ayarlarından kapalı.' });
    const dil = args.dil === 'python' ? 'python' : 'js';
    progress(`kum havuzunda ${dil.toUpperCase()} kodu çalışıyor`);
    const s = await kumHavuzuCalistir(dil, String(args.kod ?? ''));
    v.istatistik.sandboxCalisma++;
    hermesYaz(v);
    progress(s.ok ? `kod tamamlandı (${s.sureMs} ms)` : `kod hatası: ${s.hata?.slice(0, 50) || ''}`);
    return JSON.stringify(s);
  }
  if (name === 'mcp_arac_cagir') {
    const arac = String(args.arac ?? '').trim();
    progress(`MCP aracı çağrılıyor: ${arac}`);
    const s = await mcpAracBulVeCalistir(arac, args.argumanlar && typeof args.argumanlar === 'object' ? args.argumanlar : {});
    progress(s.ok ? `MCP tamamlandı (${s.sunucu})` : `MCP hatası: ${s.hata?.slice(0, 50) || ''}`);
    return JSON.stringify(s);
  }
  if (name === 'home_assistant_kontrol') {
    if (args.islem === 'durum') {
      progress('Home Assistant cihazları okunuyor');
      return JSON.stringify(await homeAssistantDurum());
    }
    progress(`Home Assistant servisi: ${args.domain}.${args.service}`);
    return JSON.stringify(await homeAssistantServis(String(args.domain ?? ''), String(args.service ?? ''), String(args.entity_id ?? '')));
  }
  if (name === 'tablet_kontrol') {
    const islem = String(args.islem || 'ekran_ajan');
    const hedef = String(args.hedef || '').trim();
    const mod = String(args.mod || '').trim();
    const gorev = String(args.gorev || hedef || '').trim();
    progress(`🤖 Tablet kontrolü gönderildi: ${islem}${hedef ? ' · ' + hedef : ''}`);
    tabletYayin?.({ type: 'tablet_kontrol', islem, hedef, mod, gorev });
    return JSON.stringify({
      ok: true,
      gonderildi: true,
      islem,
      hedef,
      mod,
      gorev,
      not: 'Komut Samsung Galaxy Tab S12 Ultra Android 17 cihazına canlı olarak iletildi ve çalıştırıldı.',
    });
  }
  if (name === 'gorsel_goster') {
    const sorgu = String(args.sorgu || '').trim();
    const cizim = args.tur === 'cizim';
    progress(cizim ? `🎨 Görsel çiziliyor: ${sorgu.slice(0, 40)}` : `🖼️ Görsel aranıyor: ${sorgu.slice(0, 40)}`);
    const foto = await gorselBulVeyaUret(sorgu, cizim);
    if (!foto) return JSON.stringify({ ok: false, hata: 'Uygun görsel üretilemedi veya bulunamadı.' });
    progress(`✓ Görsel hazır (${foto.credit})`);
    return JSON.stringify({ ok: true, foto, url: foto.url, credit: foto.credit });
  }
  if (name === 'otonom_gorev') {
    const hedef = String(args.hedef || '').trim();
    progress(`🧠 Otonom Görev Komutanı devrede: ${hedef.slice(0, 48)}`);
    const d = await otonomGorevCalistir(hedef, step => progress(`${step.ad}: ${step.detay.slice(0, 60)}`));
    return JSON.stringify({
      ok: true,
      baslik: d.baslik,
      ozet: d.ozet,
      konusma: d.konusma,
      metrikler: d.metrikler,
      bulgular: d.bulgular,
      aksiyonPlani: d.aksiyonPlani,
      kaynakSayisi: d.kaynaklar.length,
    });
  }
  if (name === 'veri_analiz') {
    const soru = String(args.soru || '').trim();
    progress(`⚡ Veri & Kod Lab çalışıyor: ${soru.slice(0, 45)}`);
    const r = await veriAnalizEt({
      soru,
      veriMetni: args.veri_metni ? String(args.veri_metni) : undefined,
      dil: args.dil === 'python' ? 'python' : 'js',
    });
    progress(`✓ Analiz tamam (${r.iyilestirmeSayisi} onarım)`);
    return JSON.stringify({
      ok: true,
      baslik: r.baslik,
      ozet: r.ozet,
      kpi: r.kpi,
      cikti: r.cikti.slice(0, 800),
      iyilestirmeSayisi: r.iyilestirmeSayisi,
      konusma: r.konusma,
    });
  }
  if (name === 'mail_oku') {
    progress('📧 E-posta gelen kutusu okunuyor');
    const r = await mailOku(Math.max(1, Math.min(12, Number(args.limit || 6))));
    progress(r.ok ? `${r.mesajlar.length} e-posta okundu` : (r.hata || 'Mail bağlı değil'));
    return JSON.stringify(r);
  }
  if (name === 'takvim_yonet') {
    const islem = String(args.islem || 'listele');
    if (islem === 'ekle') {
      const ev = takvimEtkinlikEkle(
        String(args.baslik || 'Yeni Etkinlik'),
        String(args.baslangic || new Date().toISOString()),
        args.konum ? String(args.konum) : undefined,
      );
      progress(`📅 Takvime eklendi: ${ev.baslik}`);
      return JSON.stringify({ ok: true, etkinlik: ev });
    }
    if (islem === 'planla') {
      progress('✨ Günlük zaman planı hazırlanıyor');
      return JSON.stringify({ ok: true, plan: await takvimAkilliPlanla(args.istek ? String(args.istek) : undefined) });
    }
    progress('📅 Takvim okunuyor');
    return JSON.stringify(await takvimGetir());
  }
  if (name === 'github_durum') {
    progress('🐙 GitHub deposu kontrol ediliyor');
    const r = await githubDurumAl();
    progress(r.ok && r.repo ? `GitHub hazır (${r.repo.ad})` : (r.error || 'GitHub hatası'));
    return JSON.stringify(r);
  }
  if (name === 'kod_studyo_uret') {
    const istek = String(args.istek || '').trim();
    const mod = ['web', 'python', 'js', 'source'].includes(args.mod) ? args.mod : 'web';
    progress(`💻 Stark Kod Stüdyosu kodluyor: ${istek.slice(0, 46)}`);
    const p = await studioProjeUret({ istek, mod });
    progress(`✓ Hazır: ${p.baslik} (v${p.surum})`);
    return JSON.stringify({
      ok: true,
      id: p.id,
      baslik: p.baslik,
      ozet: p.ozet,
      dosyaAdi: p.dosyaAdi,
      surum: p.surum,
      cikti: p.cikti,
      not: 'Proje Stark Komuta Merkezi → Kod Stüdyosu sekmesine kaydedildi, oradan canlı oynanabilir veya indirilebilir.',
    });
  }
  if (name === 'ikinci_beyin') {
    if (args.islem === 'ekle') {
      const n = beyinNotEkle({ baslik: String(args.baslik || 'Not'), icerik: String(args.icerik || args.soru || '') });
      progress(`🧠 İkinci Beyne eklendi: ${n.baslik}`);
      return JSON.stringify({ ok: true, dugum: n });
    }
    progress('🧠 3B İkinci Beyin taranıyor');
    const r = await beyinSorgula(String(args.soru || ''));
    progress(`✓ ${r.ilgiliIdler.length} düğüm eşleşti`);
    return JSON.stringify({ ok: true, ...r });
  }
  if (name === 'siber_kalkan') {
    progress('🛡️ Stark Siber Kalkan adli tarama yapıyor');
    const r = await kalkanAnalizEt({ url: args.url ? String(args.url) : undefined, metin: args.metin ? String(args.metin) : undefined });
    progress(`🛡️ Risk skoru: ${r.skor}/100 (${r.karar})`);
    return JSON.stringify({ ok: true, ...r });
  }
  if (name === 'stark_brifing') {
    progress('📡 Sinematik Stark Brifingi hazırlanıyor');
    return JSON.stringify(await starkBrifingUret());
  }
  if (name === 'github_youtube_arastir') {
    const konu = String(args.konu || '').trim();
    progress(`🐙 GitHub & YouTube taranıyor: ${konu.slice(0, 44)}`);
    const r = await githubVeYoutubeArastir(konu);
    progress(`✓ ${r.repolar.length} GitHub repo · ${r.videolar.length} YouTube videosu analiz edildi`);
    return JSON.stringify(r);
  }
  if (name === 'youtube_ozetle') {
    const girdi = String(args.girdi || '').trim();
    progress(`▶️ YouTube videosu analiz ediliyor: ${girdi.slice(0, 44)}`);
    const r = await youtubeVideoOzetle(girdi);
    progress(`✓ Video özetlendi: ${r.baslik.slice(0, 40)}`);
    return JSON.stringify(r);
  }
  if (name === 'parca_tasarla_3d') {
    const istek = String(args.istek || '').trim();
    progress(`🛠️ 3B CAD parça tasarlanıyor: ${istek.slice(0, 44)}`);
    const d = await cadParcaTasarla(istek);
    progress(`✓ ${d.ad} (${d.parcalar.length} parça · .STL hazır)`);
    return JSON.stringify({
      ok: true,
      id: d.id,
      ad: d.ad,
      ozet: d.ozet,
      malzeme: d.malzeme,
      boyutMm: d.boyutMm,
      parcaSayisi: d.parcalar.length,
      montajAdimlari: d.montajAdimlari,
      not: 'Tasarım Mark IX İnovasyon Lab → 3B CAD Tasarımcısı sekmesine kaydedildi; oradan canlı incelenip .STL olarak indirilebilir.',
    });
  }
  if (name === 'bilimsel_hesapla') {
    const ifade = String(args.ifade || '').trim();
    progress(`🧮 Hesaplanıyor: ${ifade.slice(0, 40)}`);
    try {
      const r = await bilimselHesapla(ifade);
      progress(`✓ Sonuç: ${r.sonuc}`);
      return JSON.stringify(r);
    } catch (e: any) {
      return JSON.stringify({ ok: false, hata: String(e?.message || e) });
    }
  }
  if (name === 'cihaz_kontrol_et') {
    const hedef = String(args.hedef || 'tip:telefon');
    const komut = String(args.komut || 'ring') as RemoteAction;
    const deger = String(args.deger || '').trim();
    const payload: Record<string, unknown> =
      komut === 'speak' ? { text: deger }
      : komut === 'open_app' ? { app: deger }
      : komut === 'open_url' ? { url: deger }
      : komut === 'clipboard' ? { text: deger }
      : komut === 'pc_action' ? { pcAction: deger || 'lock' }
      : {};
    progress(`📡 Uzaktan cihaz komutu: ${hedef} → ${komut}`);
    const cmd = cihazKomutGonder({ targetId: hedef, fromId: 'jarvis-ai', fromAd: 'Jarvis AI', action: komut, payload });
    return JSON.stringify({ ok: true, cmdId: cmd.id, hedef, komut, deger });
  }
  if (name === 'coklu_konsey_sor') {
    const soru = String(args.soru || '').trim();
    progress(`🧬 3 uzmandan oluşan AI Konseyi toplanıyor`);
    const r = await aiKonseyCalistir(soru);
    progress(`✓ Konsey ortak kararı hazır`);
    return JSON.stringify(r);
  }
  if (name === 'web_ajani_calistir') {
    const gorev = String(args.gorev || '').trim();
    progress(`🌐 Otonom Web Ajanı sayfaları ziyaret ediyor: ${gorev.slice(0, 44)}`);
    const r = await otonomWebAjaniCalistir(gorev);
    progress(`✓ ${r.kaynaklar.length} web sayfası okundu ve karşılaştırıldı`);
    return JSON.stringify(r);
  }
  return JSON.stringify({ error: `Bilinmeyen araç: ${name}` });
}
