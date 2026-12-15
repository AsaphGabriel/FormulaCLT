import React, { useEffect, useRef, useState } from 'react';

interface ColorWheelPickerProps {
  value: string;
  onChange: (hex: string) => void;
  size?: number;
}

function hsvToRgb(h: number, s: number, v: number): [number, number, number] {
  const c = v * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = v - c;
  let r = 0;
  let g = 0;
  let b = 0;

  if (h >= 0 && h < 60) [r, g, b] = [c, x, 0];
  else if (h < 120) [r, g, b] = [x, c, 0];
  else if (h < 180) [r, g, b] = [0, c, x];
  else if (h < 240) [r, g, b] = [0, x, c];
  else if (h < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];

  return [
    Math.round((r + m) * 255),
    Math.round((g + m) * 255),
    Math.round((b + m) * 255),
  ];
}

function rgbToHex(r: number, g: number, b: number): string {
  return (
    '#' +
    [r, g, b]
      .map((n) => Math.max(0, Math.min(255, n)).toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase()
  );
}

function hexToHsv(hex: string): { h: number; s: number; v: number } {
  const clean = hex.replace('#', '').trim();
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return { h: 0, s: 0.9, v: 0.95 };
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;

  let h = 0;
  if (d !== 0) {
    if (max === r) h = 60 * (((g - b) / d) % 6);
    else if (max === g) h = 60 * ((b - r) / d + 2);
    else h = 60 * ((r - g) / d + 4);
  }
  if (h < 0) h += 360;
  const s = max === 0 ? 0 : d / max;
  const v = max;
  return { h, s, v };
}

export const ColorWheelPicker: React.FC<ColorWheelPickerProps> = ({
  value,
  onChange,
  size = 156,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const draggingRef = useRef(false);
  const [hsv, setHsv] = useState(() => hexToHsv(value));
  const [hexInput, setHexInput] = useState(value.toUpperCase());

  useEffect(() => {
    setHsv(hexToHsv(value));
    setHexInput(value.toUpperCase());
  }, [value]);

  // Desenha a roda radial HSV no canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const radius = size / 2;
    const img = ctx.createImageData(size, size);
    const data = img.data;

    for (let y = 0; y < size; y += 1) {
      for (let x = 0; x < size; x += 1) {
        const dx = x - radius;
        const dy = y - radius;
        const dist = Math.sqrt(dx * dx + dy * dy);
        const idx = (y * size + x) * 4;

        if (dist <= radius) {
          let angle = (Math.atan2(dy, dx) * 180) / Math.PI;
          if (angle < 0) angle += 360;
          const sat = Math.min(1, dist / radius);
          const [r, g, b] = hsvToRgb(angle, sat, hsv.v);
          data[idx] = r;
          data[idx + 1] = g;
          data[idx + 2] = b;
          data[idx + 3] = 255;
        } else {
          data[idx + 3] = 0;
        }
      }
    }
    ctx.putImageData(img, 0, 0);
  }, [size, hsv.v]);

  const pickAtClientPoint = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const radius = rect.width / 2;
    const dx = clientX - rect.left - radius;
    const dy = clientY - rect.top - radius;
    const dist = Math.min(radius, Math.sqrt(dx * dx + dy * dy));
    let angle = (Math.atan2(dy, dx) * 180) / Math.PI;
    if (angle < 0) angle += 360;
    const sat = dist / radius;

    const next = { h: angle, s: sat, v: hsv.v };
    setHsv(next);
    const [r, g, b] = hsvToRgb(next.h, next.s, next.v);
    const hex = rgbToHex(r, g, b);
    setHexInput(hex);
    onChange(hex);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    draggingRef.current = true;
    e.currentTarget.setPointerCapture(e.pointerId);
    pickAtClientPoint(e.clientX, e.clientY);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!draggingRef.current) return;
    pickAtClientPoint(e.clientX, e.clientY);
  };

  const handlePointerUp = () => {
    draggingRef.current = false;
  };

  const handleBrightnessChange = (newV: number) => {
    const next = { ...hsv, v: newV };
    setHsv(next);
    const [r, g, b] = hsvToRgb(next.h, next.s, next.v);
    const hex = rgbToHex(r, g, b);
    setHexInput(hex);
    onChange(hex);
  };

  const handleHexTextChange = (raw: string) => {
    const upper = raw.toUpperCase();
    setHexInput(upper);
    if (/^#[0-9A-F]{6}$/.test(upper)) {
      setHsv(hexToHsv(upper));
      onChange(upper);
    }
  };

  // Posicao do indicador na roda
  const radius = size / 2;
  const rad = (hsv.h * Math.PI) / 180;
  const markerX = radius + Math.cos(rad) * hsv.s * (radius - 4);
  const markerY = radius + Math.sin(rad) * hsv.s * (radius - 4);

  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
      <div className="relative shrink-0 self-center" style={{ width: size, height: size }}>
        <canvas
          ref={canvasRef}
          width={size}
          height={size}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          className="cursor-crosshair touch-none rounded-full ring-2 ring-f1-border"
        />
        <span
          className="pointer-events-none absolute h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-md"
          style={{
            left: markerX,
            top: markerY,
            backgroundColor: value,
          }}
        />
      </div>

      <div className="flex-1 space-y-3">
        <div>
          <div className="mb-1 flex items-center justify-between text-[11px] uppercase tracking-wider text-f1-muted">
            <span>Brilho</span>
            <span className="font-mono">{Math.round(hsv.v * 100)}%</span>
          </div>
          <input
            type="range"
            min={0.15}
            max={1}
            step={0.01}
            value={hsv.v}
            onChange={(e) => handleBrightnessChange(parseFloat(e.target.value))}
            className="w-full accent-f1-red"
          />
        </div>

        <div className="flex items-center gap-2.5">
          <span
            className="inline-block h-7 w-2 -skew-x-12 rounded-sm shrink-0"
            style={{ backgroundColor: value }}
          />
          <input
            type="text"
            value={hexInput}
            onChange={(e) => handleHexTextChange(e.target.value)}
            maxLength={7}
            aria-label="Código HEX da cor"
            className="w-28 rounded-lg border border-f1-border bg-f1-bg px-2.5 py-1.5 font-mono text-xs text-white focus:border-f1-red focus:outline-none"
          />
          <span
            className="h-7 w-7 rounded-lg border border-f1-border shrink-0"
            style={{ backgroundColor: value }}
          />
        </div>
      </div>
    </div>
  );
};
