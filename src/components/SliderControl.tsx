import { useId } from 'react';

interface SliderControlProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  defaultValue?: number;
  unit?: string;
  decimals?: number;
  trackVariant?: 'default' | 'kelvin' | 'tint' | 'hue';
  onChange: (value: number) => void;
  onDragStart?: () => void;
}

export function SliderControl({
  label,
  value,
  min,
  max,
  step = 1,
  defaultValue = 0,
  unit = '',
  decimals = 0,
  trackVariant = 'default',
  onChange,
  onDragStart,
}: SliderControlProps) {
  const id = useId();
  const isChanged = Math.abs(value - defaultValue) > 0.001;
  const formatted =
    decimals > 0
      ? `${value > 0 && defaultValue === 0 ? '+' : ''}${value.toFixed(decimals)}${unit}`
      : `${value > 0 && defaultValue === 0 && min < 0 ? '+' : ''}${Math.round(value)}${unit}`;

  const trackClass =
    trackVariant === 'kelvin'
      ? 'slider-track-kelvin'
      : trackVariant === 'tint'
        ? 'slider-track-tint'
        : trackVariant === 'hue'
          ? 'slider-track-hue'
          : '';

  return (
    <div className="slider-row">
      <div className="slider-meta">
        <label htmlFor={id} className="slider-label">
          {label}
        </label>
        <button
          type="button"
          className={`slider-value ${isChanged ? 'changed' : ''}`}
          onClick={() => {
            if (isChanged) {
              onDragStart?.();
              onChange(defaultValue);
            }
          }}
          title="Tap to reset"
          aria-label={`Reset ${label} to ${defaultValue}${unit}`}
        >
          {formatted}
        </button>
      </div>
      <input
        id={id}
        type="range"
        className={`slider-input ${trackClass}`}
        min={min}
        max={max}
        step={step}
        value={value}
        onPointerDown={onDragStart}
        onKeyDown={onDragStart}
        onDoubleClick={() => {
          onDragStart?.();
          onChange(defaultValue);
        }}
        onChange={(e) => onChange(Number(e.target.value))}
      />
    </div>
  );
}
