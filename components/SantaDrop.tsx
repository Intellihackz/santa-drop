"use client";

import { useCallback, useEffect, useRef, useState } from "react";

type GameStatus = "ready" | "playing" | "over";

type Chimney = {
  id: number;
  x: number;
  houseWidth: number;
  houseHeight: number;
  chimneyWidth: number;
  chimneyHeight: number;
  roofColor: string;
  wallColor: string;
  delivered: boolean;
};

type PineTree = {
  id: number;
  x: number;
  width: number;
  height: number;
};

type Gift = {
  x: number;
  y: number;
  vy: number;
  rot: number;
  vrot: number;
  color: string;
  ribbon: string;
};

const GIFT_PALETTES = [
  { color: "#d63d4b", ribbon: "#f5d36f" },
  { color: "#2d8a5e", ribbon: "#fde68a" },
  { color: "#3b6fd4", ribbon: "#f8fafc" },
  { color: "#c97a2b", ribbon: "#fef08a" },
];

type TextParticle = {
  x: number;
  y: number;
  life: number;
  maxLife: number;
  text: string;
  color: string;
};

type SparkParticle = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
  size: number;
};

type Snowflake = {
  x: number;
  y: number;
  r: number;
  vy: number;
  vx: number;
  alpha: number;
  swayPhase: number;
  swayAmp: number;
};

const BASE_SPEED = 215;
const MAX_SPEED = 430;
const GRAVITY = 2600;
const DROP_INITIAL_VY = 680;
const BEST_STORAGE_KEY = "santa-drop-best";

const ROOF_COLORS = ["#991b2b", "#7f1d28", "#b02334", "#244f3c"];
const WALL_COLORS = ["#aebcc9", "#c2b8b2", "#9eb0c2", "#bfa9a7"];

const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));

function createChimney(id: number, x: number): Chimney {
  const idx = id % ROOF_COLORS.length;
  return {
    id,
    x,
    houseWidth: 132 + ((id * 29) % 26),
    houseHeight: 92 + ((id * 37) % 36),
    chimneyWidth: 64,
    chimneyHeight: 42 + ((id * 19) % 18),
    roofColor: ROOF_COLORS[idx],
    wallColor: WALL_COLORS[idx],
    delivered: false,
  };
}

function getChimneyTopY(c: Chimney, groundY: number): number {
  const houseTop = groundY - c.houseHeight;
  return houseTop - 20 - c.chimneyHeight;
}

function drawHouseAndChimney(
  ctx: CanvasRenderingContext2D,
  c: Chimney,
  groundY: number,
  elapsed: number
) {
  const houseTop = groundY - c.houseHeight;
  const halfW = c.houseWidth / 2;
  const chimTop = getChimneyTopY(c, groundY);
  const cx = c.x;
  const cw = c.chimneyWidth;

  // Chimney shaft with red brick texture
  ctx.fillStyle = "#7c2329";
  ctx.fillRect(cx - cw / 2, chimTop, cw, c.chimneyHeight + 36);
  ctx.fillStyle = "#59161b";
  for (let row = 0; row < 4; row++) {
    const by = chimTop + 12 + row * 9;
    const offset = row % 2 === 0 ? 4 : 12;
    ctx.fillRect(cx - cw / 2 + offset, by, 12, 4);
    if (offset + 20 < cw - 4) {
      ctx.fillRect(cx - cw / 2 + offset + 18, by, 10, 4);
    }
  }

  // Chimney dark flue interior
  ctx.fillStyle = "#2b1e24";
  ctx.fillRect(cx - cw / 2 + 5, chimTop + 2, cw - 10, 12);

  // Chimney snow rim
  ctx.fillStyle = "#f4f7f1";
  ctx.beginPath();
  ctx.roundRect(cx - cw / 2 - 5, chimTop - 5, cw + 10, 10, 4);
  ctx.fill();

  // Target glow or delivered badge
  if (!c.delivered) {
    const pulse = 0.55 + 0.35 * Math.sin(elapsed * 5 + c.id);
    ctx.strokeStyle = `rgba(244, 201, 116, ${pulse})`;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(cx - cw / 2 - 4, chimTop - 7, cw + 8, 14, 5);
    ctx.stroke();
  } else {
    ctx.strokeStyle = "#4ade80";
    ctx.lineWidth = 2.5;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(cx - 6, chimTop - 14);
    ctx.lineTo(cx - 1, chimTop - 9);
    ctx.lineTo(cx + 7, chimTop - 19);
    ctx.stroke();
  }

  // House walls with subtle side shadow
  ctx.fillStyle = c.wallColor;
  ctx.fillRect(cx - halfW, houseTop, c.houseWidth, c.houseHeight);
  ctx.fillStyle = "rgba(15, 28, 46, 0.14)";
  ctx.fillRect(cx + halfW - 14, houseTop, 14, c.houseHeight);

  // Roof
  ctx.fillStyle = c.roofColor;
  ctx.beginPath();
  ctx.moveTo(cx - halfW - 15, houseTop + 3);
  ctx.lineTo(cx, houseTop - 44);
  ctx.lineTo(cx + halfW + 15, houseTop + 3);
  ctx.closePath();
  ctx.fill();

  // Roof snow cap with soft overhang
  ctx.fillStyle = "#cfdce3";
  ctx.beginPath();
  ctx.moveTo(cx - halfW - 18, houseTop + 1);
  ctx.lineTo(cx, houseTop - 45);
  ctx.lineTo(cx + halfW + 18, houseTop + 1);
  ctx.lineTo(cx + halfW + 8, houseTop + 7);
  ctx.lineTo(cx, houseTop - 32);
  ctx.lineTo(cx - halfW - 8, houseTop + 7);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = "#f8fafc";
  ctx.beginPath();
  ctx.moveTo(cx - halfW - 18, houseTop - 2);
  ctx.lineTo(cx, houseTop - 49);
  ctx.lineTo(cx + halfW + 18, houseTop - 2);
  ctx.lineTo(cx + halfW + 8, houseTop + 3);
  ctx.lineTo(cx, houseTop - 36);
  ctx.lineTo(cx - halfW - 8, houseTop + 3);
  ctx.closePath();
  ctx.fill();

  // Wooden front door + wreath
  const doorW = 20;
  const doorH = 34;
  ctx.fillStyle = "#5c342e";
  ctx.beginPath();
  ctx.roundRect(cx - doorW / 2, groundY - doorH, doorW, doorH, [4, 4, 0, 0]);
  ctx.fill();
  ctx.strokeStyle = "#2f7a4d";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(cx, groundY - doorH + 13, 5, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = "#e11d48";
  ctx.fillRect(cx - 1.5, groundY - doorH + 17, 3, 3);

  // Warm paned windows
  const winY = houseTop + 22;
  const drawWindow = (wx: number) => {
    ctx.fillStyle = "#473530";
    ctx.fillRect(wx - 2, winY - 2, 24, 28);
    ctx.fillStyle = c.delivered ? "#ffe8a3" : "#ffd06b";
    ctx.fillRect(wx, winY, 20, 24);
    ctx.fillStyle = "#473530";
    ctx.fillRect(wx + 9, winY, 2, 24);
    ctx.fillRect(wx, winY + 11, 20, 2);
    ctx.fillStyle = "#f1f5f9";
    ctx.fillRect(wx - 3, winY + 24, 26, 4);
  };
  drawWindow(cx - halfW + 15);
  drawWindow(cx + halfW - 35);
}

function drawSantaSleigh(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  elapsed: number
) {
  ctx.save();
  ctx.translate(x, y);

  // Gold rein to reindeer
  ctx.strokeStyle = "rgba(244, 201, 116, 0.7)";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(22, 2);
  ctx.quadraticCurveTo(42, 8, 56, -2);
  ctx.stroke();

  // Lead Reindeer (Rudolph)
  const gallop = Math.sin(elapsed * 12) * 3;
  ctx.save();
  ctx.translate(64, 2 + gallop * 0.4);
  // Legs
  ctx.strokeStyle = "#7c4a32";
  ctx.lineWidth = 3;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(-7, 6);
  ctx.lineTo(-12 - gallop, 15);
  ctx.moveTo(7, 6);
  ctx.lineTo(13 + gallop, 15);
  ctx.stroke();
  // Body & neck
  ctx.fillStyle = "#8f563a";
  ctx.beginPath();
  ctx.ellipse(0, 2, 13, 7, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(11, -5, 6, 4.5, -0.3, 0, Math.PI * 2);
  ctx.fill();
  // Antlers
  ctx.strokeStyle = "#d6b88d";
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(9, -9);
  ctx.lineTo(6, -17);
  ctx.moveTo(6, -13);
  ctx.lineTo(11, -15);
  ctx.stroke();
  // Glowing red nose
  ctx.fillStyle = "rgba(255, 77, 90, 0.35)";
  ctx.beginPath();
  ctx.arc(17, -5, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#ff4d5a";
  ctx.beginPath();
  ctx.arc(17, -5, 2.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Gift sack in back of sleigh
  ctx.fillStyle = "#854d27";
  ctx.beginPath();
  ctx.ellipse(-18, -2, 13, 11, -0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#2d8a5e";
  ctx.fillRect(-25, -13, 9, 9);
  ctx.fillStyle = "#f5d36f";
  ctx.fillRect(-22, -13, 3, 9);

  // Sleigh body
  ctx.fillStyle = "#9e2332";
  ctx.beginPath();
  ctx.moveTo(-36, 4);
  ctx.quadraticCurveTo(-34, 22, -10, 22);
  ctx.lineTo(24, 22);
  ctx.quadraticCurveTo(38, 18, 34, 4);
  ctx.quadraticCurveTo(22, 10, 6, 10);
  ctx.lineTo(-22, 6);
  ctx.closePath();
  ctx.fill();

  // Gold sleigh trim & runner
  ctx.strokeStyle = "#f4c974";
  ctx.lineWidth = 3;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(-38, 26);
  ctx.lineTo(26, 26);
  ctx.quadraticCurveTo(42, 25, 44, 15);
  ctx.stroke();
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-18, 22);
  ctx.lineTo(-18, 26);
  ctx.moveTo(16, 22);
  ctx.lineTo(16, 26);
  ctx.stroke();

  // Santa torso & arm
  ctx.fillStyle = "#d63242";
  ctx.beginPath();
  ctx.roundRect(-4, -8, 22, 18, 6);
  ctx.fill();
  ctx.fillStyle = "#f8fafc";
  ctx.fillRect(-4, 6, 22, 4);

  // Santa head & beard
  ctx.fillStyle = "#f5c7a3";
  ctx.beginPath();
  ctx.arc(8, -15, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.arc(9, -10, 8, 0, Math.PI);
  ctx.fill();

  // Santa hat
  ctx.fillStyle = "#d63242";
  ctx.beginPath();
  ctx.moveTo(-2, -18);
  ctx.quadraticCurveTo(6, -34, 18, -22);
  ctx.lineTo(17, -17);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.roundRect(-3, -20, 22, 5, 2.5);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(-3, -23, 3.5, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawChristmasTree(
  ctx: CanvasRenderingContext2D,
  tree: PineTree,
  groundY: number,
  elapsed: number
) {
  const { x, width, height } = tree;
  const baseY = groundY;

  // Trunk
  ctx.fillStyle = "#4a2a20";
  ctx.fillRect(x - 6, baseY - 18, 12, 18);

  // 3 stacked pine tiers (dark night evergreen)
  const tiers = [
    { topY: baseY - height * 0.45, botY: baseY - 14, halfW: width * 0.5 },
    { topY: baseY - height * 0.74, botY: baseY - height * 0.36, halfW: width * 0.4 },
    { topY: baseY - height, botY: baseY - height * 0.62, halfW: width * 0.28 },
  ];

  for (const t of tiers) {
    ctx.fillStyle = "#11382a";
    ctx.beginPath();
    ctx.moveTo(x, t.topY);
    ctx.lineTo(x + t.halfW, t.botY);
    ctx.lineTo(x - t.halfW, t.botY);
    ctx.closePath();
    ctx.fill();

    // Subtle snow dusting on left edge
    ctx.fillStyle = "rgba(226, 238, 248, 0.75)";
    ctx.beginPath();
    ctx.moveTo(x, t.topY);
    ctx.lineTo(x - t.halfW * 0.35, t.topY + (t.botY - t.topY) * 0.42);
    ctx.lineTo(x - t.halfW * 0.78, t.botY - 2);
    ctx.lineTo(x - t.halfW, t.botY);
    ctx.closePath();
    ctx.fill();
  }

  // Red & gold ornaments
  const ornaments = [
    { ox: -width * 0.22, oy: baseY - height * 0.24, color: "#ef4444" },
    { ox: width * 0.18, oy: baseY - height * 0.3, color: "#facc15" },
    { ox: -width * 0.12, oy: baseY - height * 0.5, color: "#ef4444" },
    { ox: width * 0.14, oy: baseY - height * 0.54, color: "#ef4444" },
    { ox: 0, oy: baseY - height * 0.72, color: "#facc15" },
  ];
  for (let i = 0; i < ornaments.length; i++) {
    const o = ornaments[i];
    const glow = 0.7 + 0.3 * Math.sin(elapsed * 4 + tree.id + i);
    ctx.fillStyle = o.color;
    ctx.globalAlpha = glow;
    ctx.beginPath();
    ctx.arc(x + o.ox, o.oy, 3.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Star on top
  ctx.fillStyle = "#fde047";
  ctx.beginPath();
  ctx.arc(x, baseY - height - 2, 4.5, 0, Math.PI * 2);
  ctx.fill();
}

function drawGiftBox(ctx: CanvasRenderingContext2D, gift: Gift) {
  ctx.save();
  ctx.translate(gift.x, gift.y);
  ctx.rotate(gift.rot);

  // Box body
  ctx.fillStyle = gift.color;
  ctx.beginPath();
  ctx.roundRect(-11, -10, 22, 20, 3);
  ctx.fill();

  // Lid highlight
  ctx.fillStyle = "rgba(255,255,255,0.16)";
  ctx.fillRect(-12, -10, 24, 5);

  // Ribbon
  ctx.fillStyle = gift.ribbon;
  ctx.fillRect(-2.5, -10, 5, 20);
  ctx.fillRect(-11, -2.5, 22, 5);

  // Bow
  ctx.strokeStyle = gift.ribbon;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(-4.5, -12.5, 5, 2.8, -0.45, 0, Math.PI * 2);
  ctx.ellipse(4.5, -12.5, 5, 2.8, 0.45, 0, Math.PI * 2);
  ctx.stroke();

  ctx.restore();
}

function HeartIcon({ filled }: { filled: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={`h-4 w-4 sm:h-[18px] sm:w-[18px] transition-transform duration-200 ${
        filled ? "scale-100 text-rose-500" : "scale-90 text-slate-600/50"
      }`}
      fill="currentColor"
      aria-hidden="true"
    >
      <path d="M11.645 20.91l-.007-.003-.022-.012a15.247 15.247 0 01-.383-.218 25.18 25.18 0 01-4.244-3.17C4.688 15.36 2.25 12.174 2.25 8.25 2.25 5.322 4.714 3 7.688 3A5.5 5.5 0 0112 5.052 5.5 5.5 0 0116.313 3c2.973 0 5.437 2.322 5.437 5.25 0 3.925-2.438 7.111-4.739 9.256a25.175 25.175 0 01-4.244 3.17 15.247 15.247 0 01-.383.219l-.022.012-.007.004-.003.001a.752.752 0 01-.704 0l-.003-.001z" />
    </svg>
  );
}

export default function SantaDrop() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const soundEnabledRef = useRef(true);

  const gameRef = useRef({
    status: "ready" as GameStatus,
    width: 900,
    height: 520,
    groundY: 470,
    santaBaseY: 112,
    santaX: 190,
    santaY: 112,
    scrollSpeed: BASE_SPEED,
    chimneys: [] as Chimney[],
    trees: [] as PineTree[],
    gifts: [] as Gift[],
    texts: [] as TextParticle[],
    sparks: [] as SparkParticle[],
    snowflakes: [] as Snowflake[],
    score: 0,
    lives: 5,
    combo: 0,
    elapsed: 0,
    dropCooldown: 0,
    nextId: 1,
  });

  const [status, setStatus] = useState<GameStatus>("ready");
  const [score, setScore] = useState(0);
  const [bestScore, setBestScore] = useState(0);
  const [isNewBest, setIsNewBest] = useState(false);
  const [lives, setLives] = useState(5);
  const [combo, setCombo] = useState(0);
  const [speedMult, setSpeedMult] = useState("1.0");
  const [soundOn, setSoundOn] = useState(true);

  useEffect(() => {
    try {
      const saved = Number(localStorage.getItem(BEST_STORAGE_KEY) || "0");
      if (Number.isFinite(saved) && saved > 0) setBestScore(saved);
    } catch {
      // ignore storage errors
    }
  }, []);

  const playTone = useCallback((type: "hit" | "miss" | "start", comboCount = 1) => {
    if (!soundEnabledRef.current) return;
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      if (!audioCtxRef.current) audioCtxRef.current = new AudioCtx();
      const ctx = audioCtxRef.current;
      if (ctx.state === "suspended") ctx.resume();

      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);

      if (type === "hit") {
        const baseFreq = 523.25 + Math.min(comboCount, 6) * 45;
        osc.type = "triangle";
        osc.frequency.setValueAtTime(baseFreq, now);
        osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.35, now + 0.12);
        gain.gain.setValueAtTime(0.08, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
        osc.start(now);
        osc.stop(now + 0.19);
      } else if (type === "miss") {
        osc.type = "sine";
        osc.frequency.setValueAtTime(190, now);
        osc.frequency.exponentialRampToValueAtTime(95, now + 0.22);
        gain.gain.setValueAtTime(0.09, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
        osc.start(now);
        osc.stop(now + 0.25);
      } else {
        osc.type = "triangle";
        osc.frequency.setValueAtTime(440, now);
        osc.frequency.exponentialRampToValueAtTime(660, now + 0.14);
        gain.gain.setValueAtTime(0.06, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
        osc.start(now);
        osc.stop(now + 0.17);
      }
    } catch {
      // ignore audio errors
    }
  }, []);

  const toggleSound = () => {
    const next = !soundOn;
    soundEnabledRef.current = next;
    setSoundOn(next);
  };

  const seedChimneys = useCallback((startX: number) => {
    const g = gameRef.current;
    g.chimneys = [];
    g.trees = [];
    let x = startX;
    while (x < g.width + 260) {
      g.chimneys.push(createChimney(g.nextId++, x));
      const gap = 210 + ((g.nextId * 43) % 100);
      g.trees.push({
        id: g.nextId++,
        x: x + gap * 0.5,
        width: 48 + ((g.nextId * 13) % 16),
        height: 105 + ((g.nextId * 23) % 42),
      });
      x += gap;
    }
  }, []);

  const resetGame = useCallback(() => {
    const g = gameRef.current;
    g.status = "playing";
    g.santaY = g.santaBaseY;
    g.scrollSpeed = BASE_SPEED;
    g.gifts = [];
    g.texts = [];
    g.sparks = [];
    g.score = 0;
    g.lives = 5;
    g.combo = 0;
    g.elapsed = 0;
    g.dropCooldown = 0;
    seedChimneys(Math.max(320, g.santaX + 200));
    setScore(0);
    setLives(5);
    setCombo(0);
    setSpeedMult("1.0");
    setIsNewBest(false);
    setStatus("playing");
    playTone("start");
  }, [playTone, seedChimneys]);

  const dropGift = useCallback(() => {
    const g = gameRef.current;
    if (g.status !== "playing" || g.dropCooldown > 0) return;
    const palette = GIFT_PALETTES[g.nextId % GIFT_PALETTES.length];
    g.gifts.push({
      x: g.santaX,
      y: g.santaY + 24,
      vy: DROP_INITIAL_VY,
      rot: 0,
      vrot: (Math.random() - 0.5) * 2.5,
      color: palette.color,
      ribbon: palette.ribbon,
    });
    g.nextId += 1;
    g.dropCooldown = 0.1;
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === "Space" || e.code === "ArrowDown") {
        e.preventDefault();
        if (gameRef.current.status === "playing") {
          dropGift();
        } else {
          resetGame();
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [dropGift, resetGame]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const g = gameRef.current;
    let raf = 0;
    let last = 0;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const logicalW = clamp(Math.round(rect.width * 1.25), 460, 1050);
      const scale = (rect.width * dpr) / logicalW;
      const logicalH = Math.round((rect.height * dpr) / scale);

      g.width = logicalW;
      g.height = logicalH;
      g.groundY = Math.round(logicalH * (logicalH > 680 ? 0.82 : 0.88));
      g.santaBaseY = clamp(Math.round(logicalH * 0.24), 108, 220);
      g.santaX = clamp(Math.round(logicalW * 0.23), 95, 200);

      canvas.width = Math.round(rect.width * dpr);
      canvas.height = Math.round(rect.height * dpr);
      ctx.setTransform(scale, 0, 0, scale, 0, 0);

      if (g.chimneys.length === 0) {
        seedChimneys(120);
      }

      const targetFlakes = clamp(Math.round((logicalW * logicalH) / 5500), 65, 130);
      if (g.snowflakes.length === 0) {
        for (let i = 0; i < targetFlakes; i++) {
          const depth = Math.random(); // 0 = far, 1 = near
          g.snowflakes.push({
            x: Math.random() * logicalW,
            y: Math.random() * logicalH,
            r: 1 + depth * 2.4,
            vy: 28 + depth * 70,
            vx: -(10 + depth * 22),
            alpha: 0.25 + depth * 0.55,
            swayPhase: Math.random() * Math.PI * 2,
            swayAmp: 8 + depth * 16,
          });
        }
      }
    };
    resize();
    window.addEventListener("resize", resize);

    const spawnSparks = (x: number, y: number, color: string, count: number) => {
      for (let i = 0; i < count; i++) {
        const angle = (Math.PI * 2 * i) / count + Math.random() * 0.4;
        const speed = 55 + Math.random() * 110;
        g.sparks.push({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 40,
          life: 0.55,
          maxLife: 0.55,
          color,
          size: 2 + Math.random() * 2.5,
        });
      }
    };

    const drawCloud = (x: number, y: number, s: number) => {
      ctx.fillStyle = "rgba(225,242,246,.24)";
      ctx.beginPath();
      ctx.arc(x, y, 18 * s, 0, Math.PI * 2);
      ctx.arc(x + 20 * s, y - 8 * s, 22 * s, 0, Math.PI * 2);
      ctx.arc(x + 42 * s, y, 16 * s, 0, Math.PI * 2);
      ctx.fill();
    };

    const render = (time: number) => {
      const dt = Math.min((time - (last || time)) / 1000, 0.04);
      last = time;

      const W = g.width;
      const H = g.height;
      const groundY = g.groundY;
      g.elapsed += dt;
      g.santaY = g.santaBaseY + Math.sin(g.elapsed * 3.2) * 5;

      const activeSpeed = g.status === "playing" ? g.scrollSpeed : g.status === "ready" ? 70 : 0;

      if (activeSpeed > 0) {
        for (const c of g.chimneys) {
          c.x -= activeSpeed * dt;
        }
        for (const t of g.trees) {
          t.x -= activeSpeed * dt;
        }
        g.chimneys = g.chimneys.filter((c) => c.x > -180);
        g.trees = g.trees.filter((t) => t.x > -120);

        while (g.chimneys.length === 0 || g.chimneys[g.chimneys.length - 1].x < W + 180) {
          const prevX = g.chimneys.length ? g.chimneys[g.chimneys.length - 1].x : W;
          const gap = 215 + Math.floor(Math.random() * 120);
          g.chimneys.push(createChimney(g.nextId++, prevX + gap));
          g.trees.push({
            id: g.nextId++,
            x: prevX + gap * (0.46 + Math.random() * 0.08),
            width: 48 + Math.floor(Math.random() * 18),
            height: 105 + Math.floor(Math.random() * 45),
          });
        }
      }

      if (g.status === "playing") {
        if (g.dropCooldown > 0) g.dropCooldown = Math.max(0, g.dropCooldown - dt);
        const nextSpeed = Math.min(MAX_SPEED, BASE_SPEED + g.score * 0.75);
        if (Math.abs(nextSpeed - g.scrollSpeed) > 1) {
          setSpeedMult((nextSpeed / BASE_SPEED).toFixed(1));
        }
        g.scrollSpeed = nextSpeed;

        const remainingGifts: Gift[] = [];
        for (const gift of g.gifts) {
          const prevY = gift.y;
          gift.vy += GRAVITY * dt;
          gift.y += gift.vy * dt;
          gift.rot += gift.vrot * dt;

          let hitChimney: Chimney | undefined;
          for (const c of g.chimneys) {
            if (c.delivered) continue;
            const topY = getChimneyTopY(c, groundY);
            if (
              Math.abs(gift.x - c.x) <= c.chimneyWidth * 0.68 &&
              prevY <= topY + 36 &&
              gift.y >= topY - 16
            ) {
              hitChimney = c;
              break;
            }
          }

          if (hitChimney) {
            hitChimney.delivered = true;
            g.combo += 1;
            const bonus = g.combo >= 3 ? Math.min(20, (g.combo - 2) * 5) : 0;
            const points = 10 + bonus;
            g.score += points;
            const topY = getChimneyTopY(hitChimney, groundY);
            g.texts.push({
              x: hitChimney.x,
              y: topY - 14,
              life: 0.9,
              maxLife: 0.9,
              text: g.combo >= 3 ? `+${points} x${g.combo}` : `+${points}`,
              color: "#fde047",
            });
            spawnSparks(hitChimney.x, topY, "#ffd875", 10);
            playTone("hit", g.combo);
            setScore(g.score);
            setCombo(g.combo);
            continue;
          }

          if (gift.y >= groundY - 8) {
            g.combo = 0;
            g.lives -= 1;
            g.texts.push({
              x: gift.x,
              y: groundY - 24,
              life: 0.9,
              maxLife: 0.9,
              text: "MISS",
              color: "#fb7185",
            });
            spawnSparks(gift.x, groundY - 8, "#e2f1f8", 8);
            playTone("miss");
            setCombo(0);
            setLives(Math.max(0, g.lives));
            if (g.lives <= 0) {
              g.lives = 0;
              g.status = "over";
              setStatus("over");
              setBestScore((prev) => {
                if (g.score > prev) {
                  setIsNewBest(true);
                  try {
                    localStorage.setItem(BEST_STORAGE_KEY, String(g.score));
                  } catch {
                    // ignore
                  }
                  return g.score;
                }
                return prev;
              });
            }
            continue;
          }

          remainingGifts.push(gift);
        }
        g.gifts = remainingGifts;
      }

      for (const p of g.texts) {
        p.life -= dt;
        p.y -= 28 * dt;
      }
      g.texts = g.texts.filter((p) => p.life > 0);

      for (const s of g.sparks) {
        s.life -= dt;
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        s.vy += 320 * dt;
      }
      g.sparks = g.sparks.filter((s) => s.life > 0);

      // Deep actual night sky
      const sky = ctx.createLinearGradient(0, 0, 0, H);
      sky.addColorStop(0, "#030712");
      sky.addColorStop(0.55, "#071022");
      sky.addColorStop(1, "#0e1d38");
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, W, H);

      // Subtle midnight aurora
      const auroraX = W * 0.6;
      const aurora = ctx.createRadialGradient(auroraX, 95, 20, auroraX, 95, Math.max(240, W * 0.4));
      aurora.addColorStop(0, "rgba(225, 29, 72, 0.07)");
      aurora.addColorStop(0.5, "rgba(56, 189, 248, 0.05)");
      aurora.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = aurora;
      ctx.fillRect(0, 0, W, 320);

      // Twinkling stars
      const starCount = Math.max(36, Math.round(W / 15));
      for (let i = 0; i < starCount; i++) {
        const x = (i * 157) % W;
        const y = (i * 73) % 290;
        const twinkle = 0.55 + 0.45 * Math.sin(g.elapsed * 2 + i);
        ctx.fillStyle = i % 4 === 0 ? `rgba(255,232,163,${twinkle})` : `rgba(255,255,255,${twinkle * 0.75})`;
        ctx.fillRect(x, y, i % 4 === 0 ? 3 : 2, i % 4 === 0 ? 3 : 2);
      }

      // Moon with soft halo
      const moonX = W - Math.min(130, W * 0.18);
      const moonGlow = ctx.createRadialGradient(moonX, 92, 18, moonX, 92, 72);
      moonGlow.addColorStop(0, "rgba(255, 232, 176, 0.2)");
      moonGlow.addColorStop(1, "rgba(255, 232, 176, 0)");
      ctx.fillStyle = moonGlow;
      ctx.beginPath();
      ctx.arc(moonX, 92, 72, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "#ffe8b0";
      ctx.beginPath();
      ctx.arc(moonX, 92, 30, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#060d1c";
      ctx.beginPath();
      ctx.arc(moonX + 13, 82, 27, 0, Math.PI * 2);
      ctx.fill();

      // Clouds
      const cloudSpan = W + 180;
      const cloudShift = (g.elapsed * 18) % cloudSpan;
      drawCloud(((W * 0.25 - cloudShift + cloudSpan) % cloudSpan) - 90, 195, 0.8);
      drawCloud(((W * 0.72 - cloudShift + cloudSpan) % cloudSpan) - 90, 155, 0.65);

      // Distant night hills
      ctx.fillStyle = "#091426";
      ctx.beginPath();
      ctx.moveTo(0, groundY - 65);
      ctx.quadraticCurveTo(W * 0.25, groundY - 150, W * 0.5, groundY - 70);
      ctx.quadraticCurveTo(W * 0.75, groundY - 145, W, groundY - 80);
      ctx.lineTo(W, H);
      ctx.lineTo(0, H);
      ctx.fill();

      // Scrolling Christmas trees on the ground (between houses)
      for (const tree of g.trees) {
        drawChristmasTree(ctx, tree, groundY, g.elapsed);
      }

      // Scrolling houses & chimneys
      for (const c of g.chimneys) {
        drawHouseAndChimney(ctx, c, groundY, g.elapsed);
      }

      // Moonlit snowy ground
      ctx.fillStyle = "#cfdceb";
      ctx.fillRect(0, groundY, W, H - groundY);
      ctx.fillStyle = "#9eb5cc";
      ctx.fillRect(0, groundY, W, 5);

      // Subtle vertical drop guide under Santa while playing
      if (g.status === "playing") {
        ctx.save();
        ctx.setLineDash([5, 7]);
        ctx.strokeStyle = "rgba(244, 201, 116, 0.24)";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(g.santaX, g.santaY + 34);
        ctx.lineTo(g.santaX, groundY - 12);
        ctx.stroke();
        ctx.restore();
      }

      // Santa sleigh & reindeer
      drawSantaSleigh(ctx, g.santaX, g.santaY, g.elapsed);

      // Falling gifts
      for (const gift of g.gifts) {
        drawGiftBox(ctx, gift);
      }

      // Sparks
      for (const s of g.sparks) {
        ctx.globalAlpha = clamp(s.life / s.maxLife, 0, 1);
        ctx.fillStyle = s.color;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
      }

      // Organic multi-depth snowfall
      const windFactor = activeSpeed > 0 ? activeSpeed * 0.08 : 8;
      for (const f of g.snowflakes) {
        f.y += f.vy * dt;
        f.x += (f.vx - windFactor + Math.sin(g.elapsed * 1.6 + f.swayPhase) * f.swayAmp) * dt;
        if (f.y > H + 6) {
          f.y = -6;
          f.x = Math.random() * W;
        }
        if (f.x < -8) f.x = W + 8;
        if (f.x > W + 8) f.x = -8;

        ctx.fillStyle = `rgba(232, 242, 255, ${f.alpha})`;
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        ctx.fill();
      }

      // Floating text feedback
      for (const p of g.texts) {
        ctx.globalAlpha = clamp(p.life / p.maxLife, 0, 1);
        ctx.fillStyle = p.color;
        ctx.font = "700 20px 'Fredoka', system-ui, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(p.text, p.x, p.y);
        ctx.globalAlpha = 1;
      }

      raf = requestAnimationFrame(render);
    };

    raf = requestAnimationFrame(render);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
    };
  }, [playTone, seedChimneys]);

  return (
    <div className="relative h-[100dvh] w-full overflow-hidden bg-[#030712] select-none">
      {/* Full-bleed Game Canvas */}
      <canvas
        ref={canvasRef}
        className="block h-full w-full touch-manipulation"
        onPointerDown={(e) => {
          e.preventDefault();
          if (status === "ready") {
            resetGame();
            return;
          }
          if (status === "playing") dropGift();
        }}
      />

      {/* Floating Top HUD */}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex items-center justify-between gap-2.5 p-4 sm:gap-3 sm:p-6">
        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
          {/* Score Chip */}
          <div className="flex h-11 items-center gap-2.5 rounded-2xl border border-white/10 bg-[#050b18]/75 px-3.5 shadow-[0_8px_24px_rgba(2,6,18,0.45)] backdrop-blur-md sm:h-12 sm:px-4">
            <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-sky-200/75">
              Score
            </span>
            <span className="font-display text-xl font-bold tabular-nums leading-none text-white sm:text-2xl">
              {score}
            </span>
          </div>

          {/* Lives Chip */}
          <div
            className="flex h-11 items-center gap-1 rounded-2xl border border-white/10 bg-[#050b18]/75 px-3 shadow-[0_8px_24px_rgba(2,6,18,0.45)] backdrop-blur-md sm:h-12 sm:gap-1.5 sm:px-3.5"
            aria-label={`${lives} of 5 lives remaining`}
          >
            {[0, 1, 2, 3, 4].map((idx) => (
              <HeartIcon key={idx} filled={idx < lives} />
            ))}
          </div>

          {/* Combo Chip */}
          {combo >= 2 && (
            <div className="flex h-11 items-center rounded-2xl border border-amber-300/35 bg-amber-400/15 px-3 text-xs font-extrabold tabular-nums text-amber-300 shadow-[0_8px_24px_rgba(2,6,18,0.45)] backdrop-blur-md sm:h-12 sm:px-3.5">
              <span>{combo}x</span>
            </div>
          )}
        </div>

        <div className="flex items-center gap-2 sm:gap-3">
          {/* Best Chip */}
          <div className="hidden h-12 items-center gap-2.5 rounded-2xl border border-white/10 bg-[#050b18]/75 px-4 shadow-[0_8px_24px_rgba(2,6,18,0.45)] backdrop-blur-md sm:flex">
            <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-sky-200/75">
              Best
            </span>
            <span className="font-display text-lg font-bold tabular-nums leading-none text-amber-300">{bestScore}</span>
          </div>

          {/* Speed Chip */}
          <div className="flex h-11 items-center gap-1.5 rounded-2xl border border-white/10 bg-[#050b18]/75 px-3 text-xs font-bold tabular-nums text-sky-200 shadow-[0_8px_24px_rgba(2,6,18,0.45)] backdrop-blur-md sm:h-12 sm:px-3.5">
            <span className="h-1.5 w-1.5 rounded-full bg-rose-400" />
            <span>{speedMult}x</span>
          </div>

          {/* Sound Toggle Button */}
          <button
            type="button"
            onClick={toggleSound}
            aria-label={soundOn ? "Mute sound effects" : "Unmute sound effects"}
            className="pointer-events-auto flex h-11 w-11 items-center justify-center rounded-2xl border border-white/10 bg-[#050b18]/75 text-sky-100 shadow-[0_8px_24px_rgba(2,6,18,0.45)] backdrop-blur-md transition-all duration-200 hover:border-white/25 hover:bg-[#0a1428]/90 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 sm:h-12 sm:w-12"
          >
            {soundOn ? (
              <svg viewBox="0 0 24 24" className="h-4 w-4 sm:h-5 sm:w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
                <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
                <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
              </svg>
            ) : (
              <svg viewBox="0 0 24 24" className="h-4 w-4 text-slate-500 sm:h-5 sm:w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
                <line x1="23" y1="9" x2="17" y2="15" />
                <line x1="17" y1="9" x2="23" y2="15" />
              </svg>
            )}
          </button>
        </div>
      </div>

      {/* Subtle Bottom Hint (Desktop) */}
      {status === "playing" && (
        <div className="pointer-events-none absolute inset-x-0 bottom-4 z-10 hidden justify-center sm:flex">
          <div className="flex items-center gap-2 rounded-full border border-white/10 bg-[#050b18]/70 px-4 py-1.5 text-xs font-medium text-sky-100/90 shadow-[0_8px_24px_rgba(2,6,18,0.45)] backdrop-blur-md">
            <span>Click anywhere or press</span>
            <kbd className="rounded-md border border-white/20 bg-white/10 px-1.5 py-0.5 font-mono text-[11px] font-bold text-amber-300">
              Space
            </kbd>
            <span>to drop</span>
          </div>
        </div>
      )}

      {/* Floating Start / Game Over Overlay */}
      {status !== "playing" && (
        <div className="absolute inset-0 z-20 flex items-center justify-center bg-[#030712]/70 p-6 backdrop-blur-sm">
          <div className="w-full max-w-sm text-center">
            <p className="text-[11px] font-bold uppercase tracking-[0.28em] text-rose-400">
              Midnight Delivery
            </p>
            <h1 className="font-display mt-2 text-5xl font-bold tracking-tight text-white sm:text-6xl">
              {status === "over" ? "Game Over" : (
                <>
                  Santa <span className="text-rose-500">Drop</span>
                </>
              )}
            </h1>

            <p className="mx-auto mt-3.5 max-w-xs text-sm leading-relaxed text-sky-100/85">
              {status === "over"
                ? `You scored ${score} points across the snowy rooftops.`
                : "Chimneys scroll beneath your sleigh. Tap anywhere or press Space to drop gifts straight down."}
            </p>

            <div className="mt-6 inline-flex items-center gap-3.5 rounded-2xl border border-white/10 bg-[#050b18]/80 px-5 py-2.5 text-xs shadow-[0_8px_24px_rgba(2,6,18,0.45)] backdrop-blur-md">
              <span className="text-sky-200/80">
                Best <strong className="ml-1.5 font-extrabold tabular-nums text-amber-300">{bestScore}</strong>
              </span>
              {status === "over" && (
                <>
                  <span className="h-3.5 w-px bg-white/15" />
                  <span className="text-sky-200/80">
                    Score <strong className="ml-1.5 font-extrabold tabular-nums text-white">{score}</strong>
                  </span>
                </>
              )}
              {isNewBest && status === "over" && (
                <span className="rounded-lg bg-amber-400/20 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-300 ring-1 ring-amber-300/30">
                  New Best
                </span>
              )}
            </div>

            <div className="mt-7">
              <button
                type="button"
                onClick={resetGame}
                className="font-display inline-flex w-full max-w-[260px] items-center justify-center rounded-2xl border-b-4 border-rose-800 bg-rose-600 px-6 py-4 text-lg font-bold tracking-wide text-white transition-all duration-150 hover:bg-rose-500 active:translate-y-0.5 active:border-b-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
              >
                {status === "over" ? "Play Again" : "Tap to Play"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
