import { useRef, useState } from 'react';
import { CURVE_PRESETS, DEFAULT_CURVE } from '../data/presets';
import { buildToneCurveLUT, clamp } from '../engine/colorMath';
import type { CurveChannel, CurvePoint, CurvesSettings } from '../types/studio';

interface ToneCurveEditorProps {
  curves: CurvesSettings;
  onChange: (channel: CurveChannel, points: CurvePoint[], recordHistory?: boolean) => void;
  onCommitStart: () => void;
}

const CHANNEL_META: Array<{ key: CurveChannel; label: string; color: string }> = [
  { key: 'rgb', label: 'RGB', color: '#f3f4f6' },
  { key: 'r', label: 'Red', color: '#ef4444' },
  { key: 'g', label: 'Green', color: '#22c55e' },
  { key: 'b', label: 'Blue', color: '#3b82f6' },
];

export function ToneCurveEditor({ curves, onChange, onCommitStart }: ToneCurveEditorProps) {
  const [channel, setChannel] = useState<CurveChannel>('rgb');
  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);

  const points = curves[channel];
  const lut = buildToneCurveLUT(points);
  const activeColor = CHANNEL_META.find((c) => c.key === channel)?.color ?? '#f3f4f6';

  const toCoords = (e: React.PointerEvent<SVGSVGElement>) => {
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect) return { x: 0, y: 0 };
    const x = clamp(((e.clientX - rect.left) / rect.width) * 255, 0, 255);
    const y = clamp(255 - ((e.clientY - rect.top) / rect.height) * 255, 0, 255);
    return { x, y };
  };

  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    onCommitStart();
    const pt = toCoords(e);

    // Hit-test existing control points
    const hit = points.findIndex((p) => Math.hypot(p.x - pt.x, p.y - pt.y) < 18);
    if (hit !== -1) {
      setDragIdx(hit);
      return;
    }

    // Add a new control point up to 7 points
    if (points.length < 7) {
      const next = [...points, pt].sort((a, b) => a.x - b.x);
      const inserted = next.findIndex((p) => p === pt);
      setDragIdx(inserted);
      onChange(channel, next, false);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (dragIdx === null) return;
    const pt = toCoords(e);
    const next = points.map((p, i) => {
      if (i !== dragIdx) return p;
      const isFirst = i === 0;
      const isLast = i === points.length - 1;
      return {
        x: isFirst ? 0 : isLast ? 255 : clamp(pt.x, points[i - 1].x + 8, points[i + 1].x - 8),
        y: pt.y,
      };
    });
    onChange(channel, next, false);
  };

  const handlePointerUp = () => {
    setDragIdx(null);
  };

  const removePoint = (idx: number) => {
    if (idx === 0 || idx === points.length - 1) return;
    onCommitStart();
    onChange(
      channel,
      points.filter((_, i) => i !== idx),
      false,
    );
  };

  // Build SVG path from LUT
  let pathD = '';
  for (let i = 0; i < 256; i += 2) {
    const cmd = i === 0 ? 'M' : 'L';
    pathD += `${cmd}${i},${255 - lut[i]} `;
  }
  pathD += `L255,${255 - lut[255]}`;

  return (
    <div className="panel-stack">
      <div className="subtabs" role="tablist" aria-label="Tone curve channels">
        {CHANNEL_META.map((c) => (
          <button
            key={c.key}
            type="button"
            role="tab"
            aria-selected={channel === c.key}
            className={`subtab-btn ${channel === c.key ? 'active' : ''}`}
            onClick={() => setChannel(c.key)}
          >
            {c.label}
          </button>
        ))}
      </div>

      <div className="curve-box">
        <svg
          ref={svgRef}
          viewBox="0 0 255 255"
          className="curve-svg"
          role="img"
          aria-label={`${channel.toUpperCase()} tone curve editor. Tap to add points, drag to adjust, double tap interior point to remove.`}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
        >
          {/* Quarter grid */}
          {[64, 128, 192].map((g) => (
            <g key={g} stroke="rgba(255,255,255,0.09)" strokeWidth="1">
              <line x1={g} y1={0} x2={g} y2={255} />
              <line x1={0} y1={g} x2={255} y2={g} />
            </g>
          ))}
          {/* Diagonal baseline */}
          <line x1={0} y1={255} x2={255} y2={0} stroke="rgba(255,255,255,0.16)" strokeDasharray="4 4" />
          {/* Active spline */}
          <path d={pathD} fill="none" stroke={activeColor} strokeWidth="2.5" strokeLinejoin="round" />
          {/* Handles */}
          {points.map((p, idx) => (
            <circle
              key={`${idx}-${p.x}`}
              cx={p.x}
              cy={255 - p.y}
              r={dragIdx === idx ? 7 : 5.5}
              fill={dragIdx === idx ? '#e5a93c' : '#0b0c0e'}
              stroke={activeColor}
              strokeWidth="2"
              onDoubleClick={(e) => {
                e.stopPropagation();
                removePoint(idx);
              }}
            />
          ))}
        </svg>
      </div>

      <div className="row-split">
        <span className="panel-desc">Tap line to add point. Double-tap point to remove.</span>
        <button
          type="button"
          className="chip"
          onClick={() => {
            onCommitStart();
            onChange(channel, DEFAULT_CURVE.map((p) => ({ ...p })), false);
          }}
        >
          Reset
        </button>
      </div>

      <div>
        <div className="section-label">Curve Presets</div>
        <div className="chip-row">
          {CURVE_PRESETS.map((preset) => (
            <button
              key={preset.label}
              type="button"
              className="chip"
              onClick={() => {
                onCommitStart();
                onChange('rgb', preset.points.map((p) => ({ ...p })), false);
              }}
            >
              {preset.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
