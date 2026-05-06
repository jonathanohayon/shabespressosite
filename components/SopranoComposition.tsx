"use client";

import {
  AbsoluteFill,
  interpolate,
  useCurrentFrame,
  useVideoConfig,
  Easing,
} from "remotion";

// ─── Steam particle (small blobs) ─────────────────────────────────────────────
function Particle({
  x, startFrame, duration, size, color, drift,
}: {
  x: number; startFrame: number; duration: number;
  size: number; color: string; drift: number;
}) {
  const frame = useCurrentFrame();
  const elapsed = frame - startFrame;
  if (elapsed < 0 || elapsed > duration) return null;

  const progress = elapsed / duration;
  const y       = interpolate(progress, [0, 1], [0, -180], { extrapolateRight: "clamp" });
  const opacity = interpolate(progress, [0, 0.1, 0.8, 1], [0, 0.9, 0.6, 0]);
  const xDrift  = Math.sin(progress * Math.PI * 2 + drift) * 18;
  const scale   = interpolate(progress, [0, 0.3, 1], [0.4, 1, 0.2]);

  return (
    <div style={{
      position: "absolute",
      left: `${x}%`,
      bottom: "8%",
      width: size,
      height: size,
      borderRadius: "50%",
      background: color,
      opacity,
      transform: `translate(${xDrift}px, ${y}px) scale(${scale})`,
      filter: `blur(${size * 0.3}px)`,
    }} />
  );
}

// ─── Organic steam wisp ───────────────────────────────────────────────────────
function SteamWisp({ x, delay, amplitude = 14 }: { x: number; delay: number; amplitude?: number }) {
  const frame = useCurrentFrame();
  const DURATION = 110;
  const progress = ((frame + delay) % DURATION) / DURATION;

  const y       = interpolate(progress, [0, 1], [0, -280]);
  const opacity = interpolate(progress, [0, 0.12, 0.6, 1], [0, 0.75, 0.45, 0]);
  const skew    = Math.sin(progress * Math.PI * 2.8) * amplitude;
  const skew2   = Math.cos(progress * Math.PI * 1.9) * amplitude * 0.5;
  const scaleX  = interpolate(progress, [0, 0.35, 0.65, 1], [0.15, 1.3, 1.0, 0.2]);
  const width   = interpolate(progress, [0, 0.4, 1], [3, 7, 2]);

  return (
    <div style={{
      position: "absolute",
      left: `${x}%`,
      bottom: "30%",
      width,
      height: 130,
      borderRadius: "40% 40% 0 0 / 60% 60% 0 0",
      background: "linear-gradient(to top, rgba(107,53,32,0.65), rgba(196,82,26,0.35), rgba(224,160,100,0.15), transparent)",
      opacity,
      transform: `translateY(${y}px) skewX(${skew}deg) skewY(${skew2 * 0.25}deg) scaleX(${scaleX})`,
      filter: "blur(3.5px)",
      transformOrigin: "bottom center",
    }} />
  );
}

// ─── Coffee drop (falls with gravity) ────────────────────────────────────────
function CoffeeDrop({ x, startFrame, duration }: { x: number; startFrame: number; duration: number }) {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const loopedStart = startFrame % durationInFrames;
  const loopedFrame = ((frame - loopedStart) % durationInFrames + durationInFrames) % durationInFrames;
  if (loopedFrame > duration) return null;

  const progress = loopedFrame / duration;
  const y       = interpolate(progress, [0, 1], [0, 480], { easing: Easing.in(Easing.quad) });
  const opacity = interpolate(progress, [0, 0.04, 0.65, 0.88, 1], [0, 1, 0.9, 0.4, 0]);
  const scaleY  = interpolate(progress, [0, 0.25, 0.6, 1], [1, 1.6, 1.3, 0.9]);

  return (
    <div style={{
      position: "absolute",
      left: `${x}%`,
      top: "3%",
      width: 5,
      height: 8,
      borderRadius: "50% 50% 40% 40% / 55% 55% 45% 45%",
      background: "radial-gradient(ellipse at 35% 25%, #8b4513, #1c0808)",
      opacity,
      transform: `translateY(${y}px) scaleY(${scaleY})`,
      boxShadow: "0 2px 5px rgba(28,8,8,0.25)",
    }} />
  );
}

// ─── Crema ripple (espresso surface rings) ────────────────────────────────────
function CremaRipple({ delay, rx, ry }: { delay: number; rx: number; ry: number }) {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const CYCLE = Math.floor(durationInFrames * 0.55);
  const progress = ((frame + delay) % CYCLE) / CYCLE;

  const scale   = interpolate(progress, [0, 0.6, 1], [0.08, 1.25, 1.7]);
  const opacity = interpolate(progress, [0, 0.07, 0.45, 1], [0, 0.5, 0.2, 0]);

  return (
    <div style={{
      position: "absolute",
      bottom: "16%",
      left: "50%",
      width: rx * 2,
      height: ry * 2,
      marginLeft: -rx,
      marginTop: -ry,
      borderRadius: "50%",
      border: "1.5px solid rgba(107,53,32,0.55)",
      opacity,
      transform: `scale(${scale})`,
    }} />
  );
}

// ─── Gold ring ────────────────────────────────────────────────────────────────
function GoldRing({ delay, radius }: { delay: number; radius: number }) {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const progress = ((frame + delay) % durationInFrames) / durationInFrames;

  const scale   = interpolate(progress, [0, 0.6, 1], [0.3, 1.4, 1.6]);
  const opacity = interpolate(progress, [0, 0.1, 0.5, 1], [0, 0.5, 0.25, 0]);

  return (
    <div style={{
      position: "absolute",
      top: "50%", left: "50%",
      width: radius * 2, height: radius * 2,
      marginLeft: -radius, marginTop: -radius,
      borderRadius: "50%",
      border: "1.5px solid rgba(212,170,48,0.6)",
      opacity,
      transform: `scale(${scale})`,
    }} />
  );
}

// ─── Floating coffee bean ─────────────────────────────────────────────────────
function Bean({ startX, startY, delay, size }: {
  startX: number; startY: number; delay: number; size: number;
}) {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const t = ((frame + delay) % durationInFrames) / durationInFrames;

  const x      = startX + Math.sin(t * Math.PI * 2) * 12;
  const y      = startY + Math.cos(t * Math.PI * 2 * 0.7) * 8;
  const rotate = t * 360;
  const opacity = interpolate(t, [0, 0.1, 0.85, 1], [0, 0.5, 0.5, 0]);

  return (
    <div style={{
      position: "absolute",
      left: `${x}%`,
      top:  `${y}%`,
      width: size,
      height: size * 0.65,
      borderRadius: "50% 50% 50% 50% / 60% 60% 40% 40%",
      background: "radial-gradient(circle at 35% 35%, #8b4513, #3d1a08)",
      opacity,
      transform: `rotate(${rotate}deg)`,
      boxShadow: "inset 0 1px 2px rgba(255,255,255,0.15), 0 1px 3px rgba(0,0,0,0.15)",
    }} />
  );
}

// ─── Main composition ─────────────────────────────────────────────────────────
export default function SopranoComposition() {
  const frame = useCurrentFrame();
  const { durationInFrames, fps } = useVideoConfig();
  const t = frame / durationInFrames;

  const scale = interpolate(t, [0, 1], [1.05, 1.22], { easing: Easing.inOut(Easing.ease) });
  const panX  = interpolate(t, [0, 0.3, 0.7, 1], [0, 15, -10, 5]);
  const panY  = interpolate(t, [0, 0.4, 0.8, 1], [0, -8,  12, -4]);

  const introOpacity = interpolate(frame, [0, fps * 0.6], [0, 1], { extrapolateRight: "clamp" });
  const glowSize     = interpolate(Math.sin(t * Math.PI * 4), [-1, 1], [200, 340]);

  // Small steam blobs
  const particles = [
    { x: 42, startFrame:  0, duration: 90, size: 5, color: "rgba(196,82,26,0.8)",  drift: 0.0 },
    { x: 48, startFrame: 18, duration: 80, size: 3, color: "rgba(212,170,48,0.9)",  drift: 1.2 },
    { x: 52, startFrame: 35, duration: 95, size: 4, color: "rgba(224,104,48,0.7)",  drift: 2.1 },
    { x: 45, startFrame: 55, duration: 75, size: 3, color: "rgba(245,232,208,0.6)", drift: 0.7 },
    { x: 55, startFrame: 10, duration: 88, size: 6, color: "rgba(196,82,26,0.5)",   drift: 1.8 },
    { x: 38, startFrame: 70, duration: 82, size: 3, color: "rgba(212,170,48,0.8)",  drift: 3.0 },
    { x: 60, startFrame: 42, duration: 70, size: 4, color: "rgba(196,82,26,0.6)",   drift: 2.4 },
    { x: 50, startFrame: 25, duration: 100,size: 5, color: "rgba(245,200,100,0.5)", drift: 1.5 },
  ];
  const loopedParticles = particles.flatMap(p => [
    { ...p },
    { ...p, startFrame: (p.startFrame + durationInFrames / 2) % durationInFrames },
  ]);

  const beans = [
    { startX: 15, startY: 20, delay: 0,   size: 18 },
    { startX: 78, startY: 35, delay: 60,  size: 14 },
    { startX: 22, startY: 65, delay: 120, size: 16 },
    { startX: 82, startY: 70, delay: 40,  size: 12 },
    { startX: 10, startY: 45, delay: 90,  size: 10 },
    { startX: 88, startY: 18, delay: 150, size: 15 },
  ];

  return (
    <AbsoluteFill style={{ overflow: "hidden", background: "#fdf6ee" }}>

      {/* ── Machine image — Ken Burns ── */}
      <AbsoluteFill style={{ opacity: introOpacity }}>
        <div style={{
          position: "absolute", inset: "-12%",
          width: "124%", height: "124%",
          transform: `scale(${scale}) translate(${panX}px, ${panY}px)`,
        }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/soprano-box.jpg"
            alt="Soprano Shabespresso"
            style={{ width: "100%", height: "100%", objectFit: "cover", objectPosition: "center" }}
          />
        </div>
      </AbsoluteFill>

      {/* ── Light overlays ── */}
      <AbsoluteFill style={{
        background: "radial-gradient(ellipse 85% 85% at 50% 45%, transparent 45%, rgba(253,246,238,0.55) 100%)",
      }} />
      <AbsoluteFill style={{
        background: "linear-gradient(to top, rgba(253,246,238,1) 0%, rgba(253,246,238,0.5) 20%, transparent 45%)",
      }} />
      <AbsoluteFill style={{
        background: "linear-gradient(to bottom, rgba(253,246,238,0.3) 0%, transparent 18%)",
      }} />
      <AbsoluteFill style={{
        background: "linear-gradient(to right, rgba(253,246,238,0.35) 0%, transparent 18%, transparent 82%, rgba(253,246,238,0.35) 100%)",
      }} />
      <AbsoluteFill style={{
        background: `radial-gradient(ellipse ${glowSize}px ${glowSize * 0.5}px at 50% 52%, rgba(212,170,48,0.07), transparent)`,
      }} />

      {/* ── Crema ripples (espresso surface rings) ── */}
      <CremaRipple delay={0}   rx={90}  ry={28} />
      <CremaRipple delay={33}  rx={130} ry={40} />
      <CremaRipple delay={66}  rx={70}  ry={22} />
      <CremaRipple delay={15}  rx={160} ry={50} />

      {/* ── Gold rings ── */}
      <GoldRing delay={0}   radius={160} />
      <GoldRing delay={60}  radius={220} />
      <GoldRing delay={120} radius={140} />

      {/* ── Organic steam wisps ── */}
      <SteamWisp x={44} delay={0}   amplitude={12} />
      <SteamWisp x={47} delay={22}  amplitude={16} />
      <SteamWisp x={51} delay={44}  amplitude={10} />
      <SteamWisp x={54} delay={66}  amplitude={14} />
      <SteamWisp x={49} delay={88}  amplitude={18} />

      {/* ── Coffee drops ── */}
      <CoffeeDrop x={18}  startFrame={0}   duration={70} />
      <CoffeeDrop x={35}  startFrame={45}  duration={65} />
      <CoffeeDrop x={65}  startFrame={20}  duration={75} />
      <CoffeeDrop x={80}  startFrame={90}  duration={68} />
      <CoffeeDrop x={28}  startFrame={110} duration={72} />
      <CoffeeDrop x={72}  startFrame={140} duration={66} />

      {/* ── Small steam blobs ── */}
      {loopedParticles.map((p, i) => (
        <Particle key={i} {...p} />
      ))}

      {/* ── Floating beans ── */}
      <AbsoluteFill style={{ opacity: 0.35 }}>
        {beans.map((b, i) => <Bean key={i} {...b} />)}
      </AbsoluteFill>

      {/* ── Copper line ── */}
      <div style={{
        position: "absolute", bottom: 0, left: 0, right: 0, height: 1,
        background: "linear-gradient(90deg, transparent, rgba(196,82,26,0.25), transparent)",
      }} />
    </AbsoluteFill>
  );
}
