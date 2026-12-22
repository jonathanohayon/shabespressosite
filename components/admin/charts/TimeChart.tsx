"use client";

import { useEffect, useRef, useState } from "react";
import { axisTicks, formatValue, type Unit } from "../format";

export type TimePoint = { key: string; label: string; value: number };

type Props = { points: TimePoint[]; kind: "area" | "bars"; unit: Unit; ariaLabel: string };

const HEIGHT = 240;
const PAD = { top: 10, right: 10, bottom: 26 };

/** One value per day, as an area or as columns. Plain SVG, no chart library. */
export default function TimeChart({ points, kind, unit, ariaLabel }: Props) {
  const frame = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(640);
  const [active, setActive] = useState<number | null>(null);

  useEffect(() => {
    const el = frame.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  if (points.length === 0) return null;

  const ticks = axisTicks(Math.max(...points.map((p) => p.value)));
  const top = ticks[ticks.length - 1];
  const left = Math.max(...ticks.map((t) => formatValue(t, unit).length)) * 7 + 10;
  const plotW = Math.max(1, width - left - PAD.right);
  const plotH = HEIGHT - PAD.top - PAD.bottom;
  const band = plotW / points.length;
  const x = (i: number) => left + band * (i + 0.5);
  const y = (v: number) => PAD.top + plotH * (1 - v / top);
  const base = y(0);

  const line = points.map((p, i) => `${i ? "L" : "M"}${x(i)},${y(p.value)}`).join("");
  const barW = Math.min(24, Math.max(1, band - 2));
  const every = Math.max(1, Math.ceil(points.length / Math.max(2, Math.floor(plotW / 72))));

  const bar = (i: number, v: number) => {
    const h = base - y(v);
    const r = Math.min(4, h, barW / 2);
    const l = x(i) - barW / 2;
    return `M${l},${base}V${base - h + r}q0,${-r} ${r},${-r}h${barW - 2 * r}q${r},0 ${r},${r}V${base}Z`;
  };

  const point = active === null ? null : points[active];
  const move = (clientX: number) => {
    const box = frame.current?.getBoundingClientRect();
    if (!box) return;
    const i = Math.floor((clientX - box.left - left) / band);
    setActive(Math.min(points.length - 1, Math.max(0, i)));
  };
  const onKeyDown = (e: React.KeyboardEvent) => {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (e.key === "Escape") setActive(null);
    if (!step) return;
    e.preventDefault();
    setActive((i) => (i === null ? points.length - 1 : Math.min(points.length - 1, Math.max(0, i + step))));
  };

  return (
    <div
      ref={frame}
      className="relative touch-pan-y"
      tabIndex={0}
      role="group"
      aria-label={`${ariaLabel}. Flèches gauche et droite pour lire chaque jour.`}
      onKeyDown={onKeyDown}
      onBlur={() => setActive(null)}
      onPointerMove={(e) => move(e.clientX)}
      onPointerDown={(e) => move(e.clientX)}
      onPointerLeave={() => setActive(null)}
    >
      <svg width="100%" height={HEIGHT} viewBox={`0 0 ${width} ${HEIGHT}`} aria-hidden="true" className="block text-xs">
        {ticks.map((t) => (
          <g key={t}>
            <line x1={left} x2={width - PAD.right} y1={y(t)} y2={y(t)} stroke={t === 0 ? "#b9a898" : "var(--line)"} />
            <text x={left - 8} y={y(t)} dy="0.32em" textAnchor="end" className="fill-muted tabular-nums">
              {formatValue(t, unit)}
            </text>
          </g>
        ))}
        {points.map((p, i) =>
          (points.length - 1 - i) % every === 0 ? (
            <text
              key={p.key}
              x={Math.min(x(i), width - 2)}
              y={HEIGHT - 6}
              textAnchor={i === points.length - 1 && points.length > 1 ? "end" : "middle"}
              className="fill-muted"
            >
              {p.label}
            </text>
          ) : null,
        )}
        {kind === "bars" ? (
          points.map((p, i) =>
            p.value > 0 ? (
              <path key={p.key} d={bar(i, p.value)} fill={i === active ? "var(--copper-dark)" : "var(--copper)"} />
            ) : null,
          )
        ) : (
          <>
            <path d={`${line}L${x(points.length - 1)},${base}L${x(0)},${base}Z`} fill="var(--copper)" fillOpacity={0.1} />
            <path d={line} fill="none" stroke="var(--copper)" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
            {active !== null && <line x1={x(active)} x2={x(active)} y1={PAD.top} y2={base} stroke="#b9a898" />}
            {(active !== null || points.length === 1) && (
              <circle cx={x(active ?? 0)} cy={y(points[active ?? 0].value)} r={5} fill="var(--copper)" stroke="var(--surface)" strokeWidth={2} />
            )}
          </>
        )}
      </svg>
      <p
        role="status"
        className={`pointer-events-none absolute top-0 rounded-lg bg-ink px-3 py-2 text-sm whitespace-nowrap text-paper ${point ? "" : "invisible"}`}
        style={active === null ? undefined : x(active) > width / 2 ? { right: width - x(active) + 12 } : { left: x(active) + 12 }}
      >
        {point && (
          <>
            <strong className="block font-semibold">{formatValue(point.value, unit)}</strong>
            <span className="text-line">{point.label}</span>
          </>
        )}
      </p>
    </div>
  );
}
