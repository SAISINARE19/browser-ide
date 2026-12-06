import { useEffect, useRef } from "react";
import { useReducedMotion } from "motion/react";

type Mode = "track" | "cover" | "peek";

interface Buddy {
  id: string;
  head: [number, number];
  eyes: [number, number][];
  hands: [number, number][];
}

// Geometry (viewBox units) the animation loop needs; shapes are drawn below.
const BUDDIES: Buddy[] = [
  { id: "byte", head: [150, 205], eyes: [[132, 207], [168, 207]], hands: [[98, 318], [202, 318]] },
  { id: "nova", head: [275, 200], eyes: [[255, 202], [295, 202]], hands: [[214, 312], [336, 312]] },
  { id: "pixel", head: [395, 238], eyes: [[380, 240], [410, 240]], hands: [[360, 332], [430, 332]] },
];

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

function passwordMode(): { mode: Mode; target: DOMRect | null } {
  const pw = document.querySelector<HTMLInputElement>('input[name="password"]');
  if (!pw) return { mode: "track", target: null };
  const active = document.activeElement;
  const engaged = active === pw || (!!pw.parentElement && pw.parentElement.contains(active));
  if (!engaged) return { mode: "track", target: null };
  return { mode: pw.type === "password" ? "cover" : "peek", target: pw.getBoundingClientRect() };
}

/** Three study buddies whose eyes follow the cursor; they cover their eyes while a password is typed. */
export default function LoginBuddies() {
  const svgRef = useRef<SVGSVGElement>(null);
  const reduced = useReducedMotion();

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const mouse = { x: -1, y: -1 };
    const onMove = (e: PointerEvent) => {
      mouse.x = e.clientX;
      mouse.y = e.clientY;
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    const state = BUDDIES.map(() => ({ px: 0, py: 0, rot: 0, hx: 0, hy: 0, hand: 0 }));
    const nodes = BUDDIES.map((b) => ({
      head: svg.querySelector<SVGGElement>(`[data-head="${b.id}"]`),
      pupils: svg.querySelector<SVGGElement>(`[data-pupils="${b.id}"]`),
      hands: [0, 1].map((i) => svg.querySelector<SVGGElement>(`[data-hand="${b.id}-${i}"]`)),
    }));
    let frame = 0;
    const tick = () => {
      const rect = svg.getBoundingClientRect();
      const scale = rect.width / 520 || 1;
      const { mode, target } = passwordMode();
      BUDDIES.forEach((b, i) => {
        const s = state[i];
        const cx = rect.left + b.head[0] * scale;
        const cy = rect.top + b.head[1] * scale;
        let tx = 0, ty = 0;
        if (mode === "peek" && target) {
          tx = target.left + target.width / 2 - cx;
          ty = target.top + target.height / 2 - cy;
        } else if (mode === "track" && mouse.x >= 0 && !reduced) {
          tx = mouse.x - cx;
          ty = mouse.y - cy;
        }
        const dist = Math.hypot(tx, ty) || 1;
        const reach = Math.min(1, dist / 160);
        let px = (tx / dist) * 5 * reach;
        let py = (ty / dist) * 4 * reach;
        let rot = clamp(tx / 45, -9, 9);
        let hx = clamp(tx / 90, -6, 6);
        let hy = clamp(ty / 110, -4, 4);
        if (mode === "cover") {
          px = -4; py = 2; rot = -10; hx = -3; hy = 3;
        }
        const k = reduced ? 1 : 0.16;
        s.px = lerp(s.px, px, k); s.py = lerp(s.py, py, k);
        s.rot = lerp(s.rot, rot, k); s.hx = lerp(s.hx, hx, k); s.hy = lerp(s.hy, hy, k);
        s.hand = lerp(s.hand, mode === "cover" ? 1 : 0, reduced ? 1 : 0.2);
        const n = nodes[i];
        n.head?.setAttribute("transform", `translate(${s.hx.toFixed(2)} ${s.hy.toFixed(2)}) rotate(${s.rot.toFixed(2)} ${b.head[0]} ${b.head[1] + 40})`);
        n.pupils?.setAttribute("transform", `translate(${s.px.toFixed(2)} ${s.py.toFixed(2)})`);
        n.hands.forEach((hand, h) => {
          const [rx, ry] = b.hands[h];
          const [ex, ey] = b.eyes[h];
          const dx = (ex + s.hx - rx) * s.hand;
          const dy = (ey + s.hy + 2 - ry) * s.hand;
          hand?.setAttribute("transform", `translate(${dx.toFixed(2)} ${dy.toFixed(2)})`);
        });
      });
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("pointermove", onMove);
    };
  }, [reduced]);

  return (
    <svg ref={svgRef} viewBox="0 0 520 400" className="h-auto w-full max-w-[520px] overflow-visible" role="img" aria-label="Three friendly study buddies in front of an AI screen" data-testid="login-buddies">
      <defs>
        <linearGradient id="lb-screen" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#FFFFFF" stopOpacity="0.95" />
          <stop offset="1" stopColor="#FFF7ED" stopOpacity="0.7" />
        </linearGradient>
      </defs>

      {/* AI screen backdrop */}
      <g>
        <rect x="62" y="26" width="396" height="236" rx="24" fill="url(#lb-screen)" stroke="#FDBA74" strokeWidth="2" />
        <circle cx="88" cy="48" r="4" fill="#FCA5A5" />
        <circle cx="102" cy="48" r="4" fill="#FCD34D" />
        <circle cx="116" cy="48" r="4" fill="#86EFAC" />
        {[[92, 78, 110, "#F59E0B"], [92, 96, 160, "#FED7AA"], [108, 114, 90, "#FDBA74"], [108, 132, 130, "#FED7AA"], [92, 150, 70, "#F59E0B"]].map(([x, y, w, c], i) => (
          <rect key={i} x={x as number} y={y as number} width={w as number} height="8" rx="4" fill={c as string} opacity="0.85" />
        ))}
        <g stroke="#FB923C" strokeWidth="2" opacity="0.8">
          <line x1="330" y1="70" x2="380" y2="96" /><line x1="330" y1="70" x2="350" y2="128" />
          <line x1="380" y1="96" x2="350" y2="128" /><line x1="380" y1="96" x2="420" y2="74" />
          <line x1="350" y1="128" x2="406" y2="140" /><line x1="380" y1="96" x2="406" y2="140" />
        </g>
        {[[330, 70], [380, 96], [350, 128], [420, 74], [406, 140]].map(([x, y], i) => (
          <circle key={i} cx={x} cy={y} r={i === 1 ? 9 : 6} fill={i === 1 ? "#F97316" : "#FFFFFF"} stroke="#F97316" strokeWidth="2.5" className="lt-node-pulse" style={{ animationDelay: `${i * 0.4}s` }} />
        ))}
        <text x="373" y="100" fontSize="7" fontWeight="700" fill="#FFF" fontFamily="Sora Variable, sans-serif">AI</text>
      </g>
      <text x="22" y="140" fontSize="22" fill="#FDBA74" fontFamily="monospace" className="lt-float-soft">{"</>"}</text>
      <text x="468" y="214" fontSize="22" fill="#FDBA74" fontFamily="serif" className="lt-float-soft" style={{ animationDelay: "1.2s" }}>Σ</text>
      {[[40, 60, 1], [486, 50, 0.8], [470, 300, 0.7], [30, 300, 0.6]].map(([x, y, s], i) => (
        <path key={i} d="M0 -8 L2 -2 L8 0 L2 2 L0 8 L-2 2 L-8 0 L-2 -2 Z" fill="#F59E0B" transform={`translate(${x} ${y}) scale(${s})`} className="lt-twinkle" style={{ animationDelay: `${i * 0.7}s` }} />
      ))}

      {/* desk + shadows */}
      <path d="M40 372 Q260 360 480 372" stroke="#FED7AA" strokeWidth="3" fill="none" strokeLinecap="round" />
      {[[150, 372, 58], [275, 374, 70], [395, 372, 46]].map(([x, y, r], i) => (
        <ellipse key={i} cx={x} cy={y} rx={r} ry="7" fill="#EA580C" opacity="0.1" />
      ))}

      {/* Byte — orange robot */}
      <g className="lt-bob" style={{ animationDelay: "0s" }}>
        <rect x="108" y="252" width="84" height="110" rx="28" fill="#F59E0B" />
        <rect x="128" y="278" width="44" height="30" rx="10" fill="#FFF7ED" opacity="0.9" />
        <circle cx="140" cy="293" r="4" fill="#F97316" /><circle cx="160" cy="293" r="4" fill="#FDBA74" />
        <g data-head="byte">
          <line x1="150" y1="160" x2="150" y2="140" stroke="#EA580C" strokeWidth="4" strokeLinecap="round" />
          <circle cx="150" cy="136" r="7" fill="#EA580C" className="lt-twinkle" />
          <rect x="98" y="158" width="104" height="94" rx="32" fill="#FB923C" />
          <rect x="112" y="178" width="76" height="58" rx="20" fill="#FFF7ED" />
          <g className="lt-blink" style={{ animationDelay: "0.4s" }}>
            <circle cx="132" cy="207" r="10" fill="#FFFFFF" stroke="#0F172A" strokeWidth="2" />
            <circle cx="168" cy="207" r="10" fill="#FFFFFF" stroke="#0F172A" strokeWidth="2" />
            <g data-pupils="byte"><circle cx="132" cy="207" r="5" fill="#0F172A" /><circle cx="168" cy="207" r="5" fill="#0F172A" /></g>
          </g>
          <ellipse cx="120" cy="226" rx="6" ry="3" fill="#FDA4AF" opacity="0.7" /><ellipse cx="180" cy="226" rx="6" ry="3" fill="#FDA4AF" opacity="0.7" />
          <path d="M142 226 Q150 232 158 226" stroke="#0F172A" strokeWidth="2.5" fill="none" strokeLinecap="round" />
        </g>
        <g data-hand="byte-0"><ellipse cx="98" cy="318" rx="15" ry="12" fill="#EA580C" /></g>
        <g data-hand="byte-1"><ellipse cx="202" cy="318" rx="15" ry="12" fill="#EA580C" /></g>
      </g>

      {/* Nova — peach scholar with glasses */}
      <g className="lt-bob" style={{ animationDelay: "0.8s" }}>
        <ellipse cx="275" cy="304" rx="62" ry="66" fill="#FDBA74" />
        <path d="M245 300 Q275 318 305 300" stroke="#FFF7ED" strokeWidth="3" fill="none" strokeLinecap="round" opacity="0.8" />
        <g data-head="nova">
          <path d="M275 142 q10 -18 24 -12 q-6 16 -24 12z" fill="#F97316" />
          <circle cx="275" cy="200" r="58" fill="#FED7AA" />
          <g className="lt-blink" style={{ animationDelay: "1.6s" }}>
            <circle cx="255" cy="202" r="11" fill="#FFFFFF" />
            <circle cx="295" cy="202" r="11" fill="#FFFFFF" />
            <g data-pupils="nova"><circle cx="255" cy="202" r="5.5" fill="#0F172A" /><circle cx="295" cy="202" r="5.5" fill="#0F172A" /></g>
          </g>
          <circle cx="255" cy="202" r="15" fill="none" stroke="#0F172A" strokeWidth="3" />
          <circle cx="295" cy="202" r="15" fill="none" stroke="#0F172A" strokeWidth="3" />
          <line x1="270" y1="202" x2="280" y2="202" stroke="#0F172A" strokeWidth="3" />
          <ellipse cx="240" cy="226" rx="7" ry="3.5" fill="#FDA4AF" opacity="0.7" /><ellipse cx="310" cy="226" rx="7" ry="3.5" fill="#FDA4AF" opacity="0.7" />
          <path d="M266 228 Q275 236 284 228" stroke="#0F172A" strokeWidth="2.5" fill="none" strokeLinecap="round" />
        </g>
        <g data-hand="nova-0"><ellipse cx="214" cy="312" rx="16" ry="13" fill="#FB923C" /></g>
        <g data-hand="nova-1"><ellipse cx="336" cy="312" rx="16" ry="13" fill="#FB923C" /></g>
      </g>

      {/* Pixel — navy graduate */}
      <g className="lt-bob" style={{ animationDelay: "1.5s" }}>
        <rect x="362" y="278" width="66" height="86" rx="24" fill="#1E293B" />
        <path d="M384 290 L395 300 L406 290" stroke="#F59E0B" strokeWidth="3" fill="none" strokeLinecap="round" />
        <g data-head="pixel">
          <circle cx="395" cy="238" r="44" fill="#334155" />
          <path d="M355 200 L395 184 L435 200 L395 216 Z" fill="#0F172A" />
          <rect x="378" y="204" width="34" height="10" rx="3" fill="#0F172A" />
          <path d="M430 202 L432 222" stroke="#F59E0B" strokeWidth="2.5" />
          <circle cx="432" cy="225" r="4" fill="#F59E0B" />
          <g className="lt-blink" style={{ animationDelay: "2.6s" }}>
            <circle cx="380" cy="240" r="9.5" fill="#FFFFFF" />
            <circle cx="410" cy="240" r="9.5" fill="#FFFFFF" />
            <g data-pupils="pixel"><circle cx="380" cy="240" r="4.5" fill="#0F172A" /><circle cx="410" cy="240" r="4.5" fill="#0F172A" /></g>
          </g>
          <path d="M388 260 Q395 265 402 260" stroke="#FED7AA" strokeWidth="2.5" fill="none" strokeLinecap="round" />
        </g>
        <g data-hand="pixel-0"><ellipse cx="360" cy="332" rx="13" ry="11" fill="#475569" /></g>
        <g data-hand="pixel-1"><ellipse cx="430" cy="332" rx="13" ry="11" fill="#475569" /></g>
      </g>
    </svg>
  );
}
