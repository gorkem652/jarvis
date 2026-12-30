// 🎮 #5 3B Holo-Masa Oyunları: Jarvis ile Sesli Yorumlu Satranç & Dünya Fethi Strateji Haritası
import { useState } from 'react';

type Piece = string; // 'P','R','N','B','Q','K' (beyaz) · 'p','r','n','b','q','k' (siyah)
const UNICODE: Record<string, string> = {
  K: '♔', Q: '♕', R: '♖', B: '♗', N: '♘', P: '♙',
  k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟',
};
const VAL: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };

function initBoard(): Piece[][] {
  return [
    ['r', 'n', 'b', 'q', 'k', 'b', 'n', 'r'],
    ['p', 'p', 'p', 'p', 'p', 'p', 'p', 'p'],
    ['', '', '', '', '', '', '', ''],
    ['', '', '', '', '', '', '', ''],
    ['', '', '', '', '', '', '', ''],
    ['', '', '', '', '', '', '', ''],
    ['P', 'P', 'P', 'P', 'P', 'P', 'P', 'P'],
    ['R', 'N', 'B', 'Q', 'K', 'B', 'N', 'R'],
  ];
}

const isWhite = (p: string) => p !== '' && p === p.toUpperCase();
const isBlack = (p: string) => p !== '' && p === p.toLowerCase();

function getMoves(b: Piece[][], r: number, c: number): [number, number][] {
  const p = b[r][c];
  if (!p) return [];
  const w = isWhite(p);
  const friend = (x: string) => (w ? isWhite(x) : isBlack(x));
  const enemy = (x: string) => (w ? isBlack(x) : isWhite(x));
  const out: [number, number][] = [];
  const inB = (y: number, x: number) => y >= 0 && y < 8 && x >= 0 && x < 8;
  const t = p.toLowerCase();

  if (t === 'p') {
    const dir = w ? -1 : 1;
    if (inB(r + dir, c) && !b[r + dir][c]) {
      out.push([r + dir, c]);
      const startRow = w ? 6 : 1;
      if (r === startRow && !b[r + dir * 2][c]) out.push([r + dir * 2, c]);
    }
    for (const dc of [-1, 1]) {
      if (inB(r + dir, c + dc) && enemy(b[r + dir][c + dc])) out.push([r + dir, c + dc]);
    }
  } else if (t === 'n') {
    for (const [dr, dc] of [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]]) {
      if (inB(r + dr, c + dc) && !friend(b[r + dr][c + dc])) out.push([r + dr, c + dc]);
    }
  } else if (t === 'k') {
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        if ((dr || dc) && inB(r + dr, c + dc) && !friend(b[r + dr][c + dc])) out.push([r + dr, c + dc]);
      }
    }
  } else {
    const dirs: [number, number][] = [];
    if (t === 'r' || t === 'q') dirs.push([-1, 0], [1, 0], [0, -1], [0, 1]);
    if (t === 'b' || t === 'q') dirs.push([-1, -1], [-1, 1], [1, -1], [1, 1]);
    for (const [dr, dc] of dirs) {
      let nr = r + dr;
      let nc = c + dc;
      while (inB(nr, nc)) {
        if (friend(b[nr][nc])) break;
        out.push([nr, nc]);
        if (enemy(b[nr][nc])) break;
        nr += dr;
        nc += dc;
      }
    }
  }
  return out;
}

interface Territory { id: string; ad: string; x: number; y: number; sahip: 'sen' | 'jarvis'; asker: number; komsular: string[] }
const INIT_MAP: Territory[] = [
  { id: 'na', ad: 'K. Amerika', x: 18, y: 28, sahip: 'sen', asker: 8, komsular: ['eu', 'sa'] },
  { id: 'sa', ad: 'G. Amerika', x: 27, y: 66, sahip: 'sen', asker: 5, komsular: ['na', 'af'] },
  { id: 'eu', ad: 'Avrupa', x: 50, y: 25, sahip: 'sen', asker: 7, komsular: ['na', 'af', 'as'] },
  { id: 'af', ad: 'Afrika', x: 52, y: 60, sahip: 'jarvis', asker: 6, komsular: ['sa', 'eu', 'as'] },
  { id: 'as', ad: 'Asya', x: 74, y: 32, sahip: 'jarvis', asker: 9, komsular: ['eu', 'af', 'au'] },
  { id: 'au', ad: 'Okyanusya', x: 82, y: 72, sahip: 'jarvis', asker: 5, komsular: ['as'] },
];

export function HoloGames({ onSpeak }: { onSpeak?: (text: string) => void }) {
  const [game, setGame] = useState<'chess' | 'risk'>('chess');

  // Satranç state
  const [board, setBoard] = useState<Piece[][]>(initBoard);
  const [sel, setSel] = useState<[number, number] | null>(null);
  const [status, setStatus] = useState('Beyaz sizsiniz. Taşınızı seçip hamle yapın.');
  const [tilt, setTilt] = useState(true);

  // Dünya Fethi state
  const [map, setMap] = useState<Territory[]>(INIT_MAP);
  const [fromId, setFromId] = useState<string | null>(null);
  const [riskMsg, setRiskMsg] = useState('Kendi kıtanızı seçip komşu Jarvis bölgesine saldırın!');

  const validMoves = sel ? getMoves(board, sel[0], sel[1]) : [];

  const handleCell = (r: number, c: number) => {
    const clicked = board[r][c];
    if (sel) {
      const ok = validMoves.some(([mr, mc]) => mr === r && mc === c);
      if (ok) {
        const next = board.map(row => [...row]);
        const piece = next[sel[0]][sel[1]];
        const cap = next[r][c];
        next[r][c] = piece === 'P' && r === 0 ? 'Q' : piece;
        next[sel[0]][sel[1]] = '';
        setSel(null);
        if (cap === 'k') {
          setBoard(next);
          setStatus('🏆 ŞAH MAT! Jarvis’i yendiniz efendim!');
          onSpeak?.('Tebrikler efendim, mükemmel bir mat ile kazandınız.');
          return;
        }
        // Jarvis AI (siyah) en iyi taş alma / merkez kontrol hamlesini seçer
        let best: { fr: number; fc: number; tr: number; tc: number; sc: number } | null = null;
        for (let br = 0; br < 8; br++) {
          for (let bc = 0; bc < 8; bc++) {
            if (!isBlack(next[br][bc])) continue;
            for (const [tr, tc] of getMoves(next, br, bc)) {
              const target = next[tr][tc];
              const sc = (target ? (VAL[target.toLowerCase()] || 1) * 12 : 0) + (3.5 - Math.abs(3.5 - tc)) + tr * 0.4 + Math.random() * 0.6;
              if (!best || sc > best.sc) best = { fr: br, fc: bc, tr, tc, sc };
            }
          }
        }
        if (best) {
          const jPiece = next[best.fr][best.fc];
          const jCap = next[best.tr][best.tc];
          next[best.tr][best.tc] = jPiece === 'p' && best.tr === 7 ? 'q' : jPiece;
          next[best.fr][best.fc] = '';
          const msg = jCap === 'K'
            ? '⚡ Jarvis şahınızı aldı! Yeniden başlatabilirsiniz.'
            : jCap
              ? `Jarvis taşınızı aldı (${UNICODE[jCap]}). Sıra sizde efendim.`
              : 'Jarvis taktik hamlesini oynadı. Sıra sizde efendim.';
          setStatus(msg);
          if (jCap) onSpeak?.(msg);
        }
        setBoard(next);
        return;
      }
    }
    if (isWhite(clicked)) setSel([r, c]);
    else setSel(null);
  };

  const handleTerritory = (t: Territory) => {
    if (!fromId) {
      if (t.sahip === 'sen' && t.asker > 1) {
        setFromId(t.id);
        setRiskMsg(`${t.ad} seçildi (${t.asker} birlik). Saldırmak istediğiniz komşu kıtaya dokunun.`);
      }
      return;
    }
    const src = map.find(x => x.id === fromId);
    setFromId(null);
    if (!src || src.id === t.id || !src.komsular.includes(t.id)) {
      setRiskMsg('Yalnızca komşu kıtalara saldırabilirsiniz.');
      return;
    }
    if (t.sahip === 'sen') {
      setRiskMsg('Kendi bölgenize saldıramazsınız.');
      return;
    }
    const next = map.map(x => ({ ...x }));
    const sNode = next.find(x => x.id === src.id)!;
    const dNode = next.find(x => x.id === t.id)!;
    const atkPower = sNode.asker + Math.floor(Math.random() * 4);
    const defPower = dNode.asker + Math.floor(Math.random() * 3);
    let msg = '';
    if (atkPower > defPower) {
      dNode.sahip = 'sen';
      dNode.asker = Math.max(2, Math.floor(sNode.asker / 2));
      sNode.asker = Math.max(1, sNode.asker - dNode.asker);
      msg = `⚔️ ${dNode.ad} fethedildi!`;
    } else {
      sNode.asker = Math.max(1, sNode.asker - 2);
      dNode.asker = Math.max(1, dNode.asker - 1);
      msg = `🛡️ ${dNode.ad} savunması direndi, tekrar saldırın!`;
    }
    // Takviye + Jarvis karşı hamlesi
    next.forEach(x => { if (x.sahip === 'sen') x.asker += 1; else x.asker += 1; });
    const senHepsi = next.every(x => x.sahip === 'sen');
    if (senHepsi) {
      msg = '🏆 TÜM DÜNYA SİZİN! Stratejik zafer efendim!';
      onSpeak?.('Tüm kıtalar kontrolünüzde efendim, stratejik zafer!');
    }
    setMap(next);
    setRiskMsg(msg);
  };

  return (
    <div>
      <div className="cmd-subtabs">
        <button className={`cmd-btn sm ${game === 'chess' ? '' : 'ghost'}`} onClick={() => setGame('chess')}>♟️ 3B Hologram Satranç</button>
        <button className={`cmd-btn sm ${game === 'risk' ? '' : 'ghost'}`} onClick={() => setGame('risk')}>🗺️ Dünya Fethi Strateji</button>
        {game === 'chess' && (
          <>
            <button className="cmd-btn ghost sm" onClick={() => setTilt(v => !v)}>{tilt ? '📐 3B Perspektif: AÇIK' : '⬜ Düz Görünüm'}</button>
            <button className="cmd-btn secondary sm" onClick={() => { setBoard(initBoard()); setSel(null); setStatus('Yeni parti başladı efendim.'); }}>↻ Yeni Parti</button>
          </>
        )}
        {game === 'risk' && (
          <button className="cmd-btn secondary sm" onClick={() => { setMap(INIT_MAP); setFromId(null); setRiskMsg('Harita sıfırlandı.'); }}>↻ Haritayı Sıfırla</button>
        )}
      </div>

      {game === 'chess' && (
        <div className="cmd-card gold">
          <div className="cmd-section-title"><span>♟️ Jarvis Holo-Satranç</span><span className="cmd-badge cyan">{status}</span></div>
          <div style={{ perspective: 900, display: 'flex', justifyContent: 'center', padding: '10px 0' }}>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(8, minmax(36px, 54px))',
                border: '2px solid rgba(240,190,106,0.55)',
                borderRadius: 10,
                overflow: 'hidden',
                boxShadow: '0 22px 48px rgba(0,0,0,0.65), 0 0 28px rgba(94,242,255,0.18)',
                transform: tilt ? 'rotateX(26deg)' : 'none',
                transition: 'transform 0.35s ease',
              }}
            >
              {board.map((row, r) =>
                row.map((cell, c) => {
                  const dark = (r + c) % 2 === 1;
                  const isSel = sel?.[0] === r && sel?.[1] === c;
                  const isHint = validMoves.some(([mr, mc]) => mr === r && mc === c);
                  return (
                    <button
                      key={`${r}-${c}`}
                      onClick={() => handleCell(r, c)}
                      style={{
                        aspectRatio: '1 / 1',
                        border: 0,
                        fontSize: 28,
                        cursor: 'pointer',
                        display: 'grid',
                        placeItems: 'center',
                        background: isSel
                          ? 'rgba(240,190,106,0.55)'
                          : isHint
                            ? 'rgba(94,242,255,0.34)'
                            : dark
                              ? '#0f1c33'
                              : '#1e3252',
                        color: isWhite(cell) ? '#fff6db' : '#5ef2ff',
                        textShadow: isWhite(cell) ? '0 0 10px rgba(240,190,106,0.75)' : '0 0 10px rgba(94,242,255,0.75)',
                      }}
                    >
                      {UNICODE[cell] || (isHint ? '·' : '')}
                    </button>
                  );
                }),
              )}
            </div>
          </div>
        </div>
      )}

      {game === 'risk' && (
        <div className="cmd-card cyan">
          <div className="cmd-section-title"><span>🗺️ Dünya Fethi Holo-Harita</span><span className="cmd-badge">{riskMsg}</span></div>
          <svg viewBox="0 0 100 90" style={{ width: '100%', maxHeight: 360, background: '#040915', borderRadius: 12, border: '1px solid rgba(94,242,255,0.28)' }}>
            {map.map(t =>
              t.komsular.map(k => {
                const target = map.find(x => x.id === k);
                if (!target || t.id > k) return null;
                return <line key={`${t.id}-${k}`} x1={t.x} y1={t.y} x2={target.x} y2={target.y} stroke="rgba(148,163,184,0.35)" strokeWidth="0.6" strokeDasharray="1.5 1.5" />;
              }),
            )}
            {map.map(t => {
              const selMe = fromId === t.id;
              const col = t.sahip === 'sen' ? '#f0be6a' : '#5ef2ff';
              return (
                <g key={t.id} style={{ cursor: 'pointer' }} onClick={() => handleTerritory(t)}>
                  <circle cx={t.x} cy={t.y} r={selMe ? 9.5 : 8} fill={`${col}28`} stroke={col} strokeWidth={selMe ? 1.5 : 0.9} />
                  <text x={t.x} y={t.y - 1.2} textAnchor="middle" fill="#fff" fontSize="3.2" fontWeight="700">{t.ad}</text>
                  <text x={t.x} y={t.y + 3.6} textAnchor="middle" fill={col} fontSize="3.5" fontWeight="800">⚔ {t.asker}</text>
                </g>
              );
            })}
          </svg>
        </div>
      )}
    </div>
  );
}
