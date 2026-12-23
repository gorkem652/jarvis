// SSE olay kimlikleri ve kaçırılan olayların yeniden gönderimi. Bağlantı koparsa (ekran kapalıyken Wi‑Fi, uyku) istemci
// son gördüğü kimlikle yeniden bağlanır; önemli olaylar (uyanış, uyku, güç durumu, ayarlar) kaçırılmaz.

export const TEKRAR_TURLERI = new Set(['wake', 'sleep', 'attention_end', 'guc-durum', 'settings']);

export class OlayTamponu {
  private sayac = 0;
  private son: { id: number; t: number; tur: string; veri: string }[] = [];
  private tum: { id: number; t: number; hedef?: string; olay: object }[] = [];
  constructor(private sureMs = 60_000, private boyut = 100, private simdi: () => number = Date.now) {}

  /** Olayı kimlikle biçimler (SSE satırları) ve tampona alır */
  ekle(olay: { type?: string }): string {
    const id = ++this.sayac;
    const simdi = this.simdi();
    const veri = `id: ${id}\ndata: ${JSON.stringify(olay)}\n\n`;
    const tur = String(olay.type ?? '');
    if (TEKRAR_TURLERI.has(tur)) {
      this.son.push({ id, t: simdi, tur, veri });
      if (this.son.length > this.boyut) this.son.shift();
    }
    this.tum.push({ id, t: simdi, olay });
    if (this.tum.length > 300) this.tum.shift();
    return veri;
  }

  /** Tek istemciye özel olayı poll kuyruğuna da ekler */
  hedefeEkle(hedef: string, olay: object): number {
    const id = ++this.sayac;
    this.tum.push({ id, t: this.simdi(), hedef, olay });
    if (this.tum.length > 300) this.tum.shift();
    return id;
  }

  /** SSE desteklemeyen önizleme vekilleri için JSON yoklama (poll) */
  poll(sonId: number, clientId = ''): { sonId: number; olaylar: object[] } {
    if (!Number.isFinite(sonId) || sonId < 0) return { sonId: this.sayac, olaylar: [] };
    const t = this.simdi();
    const tazeMs = Math.max(this.sureMs, 120_000);
    const olaylar = this.tum
      .filter(o => o.id > sonId && t - o.t <= tazeMs && (!o.hedef || o.hedef === clientId))
      .map(o => o.olay);
    return { sonId: this.sayac, olaylar };
  }

  /** Verilen kimlikten sonraki ve süresi geçmemiş önemli olaylar (sırayla) */
  sonrakiler(sonId: number): string[] {
    if (!Number.isFinite(sonId) || sonId <= 0) return [];
    const t = this.simdi();
    return this.son.filter(o => o.id > sonId && t - o.t <= this.sureMs).map(o => o.veri);
  }
  get sonId() { return this.sayac; }
}
