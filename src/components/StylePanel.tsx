'use client';

import React from 'react';
import { Sparkles, Wand2, ChevronDown } from 'lucide-react';
import type { AvatarRing, ImageAdjustments, ImageFilters, RingStyle } from '../types';
import { FILTER_PRESETS } from '../constants/presets';
import type { ColorAnalysis } from '../utils/colorAnalysis';
import { autoRing } from '../utils/colorAnalysis';
import { cssFilter } from '../utils/geometry';
import { AvatarRenderer } from './AvatarRenderer';

interface StylePanelProps {
  imageSrc: string;
  adjustments: ImageAdjustments;
  onAdjustmentsChange: (a: ImageAdjustments) => void;
  colors: ColorAnalysis | null;
  onAutoStyle: () => void;
}

const BASE_COLORS = ['#000000', '#ffffff', '#27272a', '#7c3aed', '#0ea5e9', '#f43f5e', '#f59e0b', '#10b981'];

const GRADIENTS: [string, string][] = [
  ['#f58529', '#dd2a7b'],
  ['#8b5cf6', '#f59e0b'],
  ['#06b6d4', '#3b82f6'],
  ['#22c55e', '#a3e635'],
  ['#f43f5e', '#fb923c'],
  ['#e5e7eb', '#71717a'],
];

const sameFilters = (a: ImageFilters, b: ImageFilters) =>
  Math.abs(a.brightness - b.brightness) < 0.005 &&
  Math.abs(a.contrast - b.contrast) < 0.005 &&
  Math.abs(a.saturation - b.saturation) < 0.005;

const Heading: React.FC<{ title: string; hint?: string; onAuto?: () => void; autoDisabled?: boolean }> = ({
  title,
  hint,
  onAuto,
  autoDisabled,
}) => (
  <div className="flex items-end justify-between gap-2 mb-2.5">
    <div>
      <div className="text-sm font-medium text-zinc-200">{title}</div>
      {hint && <div className="text-[11px] text-zinc-500">{hint}</div>}
    </div>
    {onAuto && (
      <button
        onClick={onAuto}
        disabled={autoDisabled}
        className="shrink-0 flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium text-violet-200 bg-violet-500/10 border border-violet-500/30 hover:bg-violet-500/20 disabled:opacity-40 transition-colors"
      >
        <Sparkles className="w-3 h-3" />
        Auto
      </button>
    )}
  </div>
);

const Swatch: React.FC<{ color: string; active: boolean; onClick: () => void; label: string }> = ({
  color,
  active,
  onClick,
  label,
}) => (
  <button
    onClick={onClick}
    aria-label={label}
    title={label}
    aria-pressed={active}
    className={`w-7 h-7 shrink-0 rounded-full border border-white/10 transition-transform ${
      active ? 'ring-2 ring-violet-400 ring-offset-2 ring-offset-[#111113] scale-105' : 'hover:scale-110'
    }`}
    style={{ backgroundColor: color }}
  />
);

const CustomColor: React.FC<{ value: string; onChange: (c: string) => void; label: string }> = ({ value, onChange, label }) => (
  <label
    className="relative w-7 h-7 shrink-0 rounded-full border border-white/10 cursor-pointer overflow-hidden hover:scale-110 transition-transform"
    style={{ background: 'conic-gradient(#f43f5e, #f59e0b, #22c55e, #0ea5e9, #8b5cf6, #f43f5e)' }}
    title={label}
  >
    <input
      type="color"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="absolute inset-0 opacity-0 cursor-pointer"
      aria-label={label}
    />
  </label>
);

const Slider: React.FC<{
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  format: (v: number) => string;
  onChange: (v: number) => void;
  neutral?: number;
}> = ({ label, value, min, max, step, format, onChange, neutral }) => (
  <div>
    <div className="flex justify-between text-xs mb-1.5">
      <span className="text-zinc-400">{label}</span>
      <span className="font-mono text-zinc-500">{format(value)}</span>
    </div>
    <input
      type="range"
      min={min}
      max={max}
      step={step}
      value={value}
      onChange={(e) => onChange(parseFloat(e.target.value))}
      onDoubleClick={() => neutral !== undefined && onChange(neutral)}
      className="range w-full"
      aria-label={label}
    />
  </div>
);

export const StylePanel: React.FC<StylePanelProps> = ({ imageSrc, adjustments, onAdjustmentsChange, colors, onAutoStyle }) => {
  const set = (patch: Partial<ImageAdjustments>) => onAdjustmentsChange({ ...adjustments, ...patch });
  const setFilters = (patch: Partial<ImageFilters>) => set({ filters: { ...adjustments.filters, ...patch } });
  const setRing = (patch: Partial<AvatarRing>) => set({ ring: { ...adjustments.ring, ...patch } });
  const ring = adjustments.ring;

  const filterChoices = [
    ...(colors ? [{ id: 'auto', name: 'Auto', filters: colors.autoFilters, auto: true }] : []),
    ...FILTER_PRESETS.map((p) => ({ ...p, auto: false })),
  ];
  const pct = (v: number) => `${Math.round(v * 100)}%`;
  const photoColors = colors ? [...new Set([...colors.accents, ...colors.palette])].slice(0, 6) : [];

  return (
    <div className="flex flex-col gap-6">
      {/* Live preview, so the result is visible without scrolling (mobile). */}
      <div className="flex items-center justify-center gap-5 py-2 rounded-xl stage-bg border border-white/[0.05]">
        <AvatarRenderer imageSrc={imageSrc} adjustments={adjustments} size={112} />
        <AvatarRenderer imageSrc={imageSrc} adjustments={adjustments} size={56} />
        <AvatarRenderer imageSrc={imageSrc} adjustments={adjustments} size={32} />
      </div>

      {/* One-click */}
      <button
        onClick={onAutoStyle}
        disabled={!colors}
        className="w-full flex items-center gap-3 px-3.5 py-3 rounded-xl border border-violet-500/30 bg-gradient-to-r from-violet-500/15 to-fuchsia-500/10 hover:from-violet-500/25 hover:to-fuchsia-500/15 text-left transition-colors disabled:opacity-50"
      >
        <span className="w-9 h-9 shrink-0 rounded-lg bg-violet-500/20 flex items-center justify-center">
          <Wand2 className="w-4 h-4 text-violet-200" />
        </span>
        <span className="min-w-0">
          <span className="block text-sm font-semibold text-white">Estilo automático</span>
          <span className="block text-xs text-zinc-400">
            {colors ? 'Corrige as cores e cria um anel e fundo com as cores da foto' : 'Analisando as cores da foto…'}
          </span>
        </span>
      </button>

      {/* Colour */}
      <section>
        <Heading title="Cor da foto" hint="Filtros aplicados também no download" />
        <div className="grid grid-cols-4 gap-2">
          {filterChoices.map((p) => {
            const active = sameFilters(adjustments.filters, p.filters);
            return (
              <button
                key={p.id}
                onClick={() => set({ filters: p.filters })}
                aria-pressed={active}
                className="group flex flex-col items-center gap-1.5"
              >
                <span
                  className={`relative w-full aspect-square rounded-full overflow-hidden transition-all ${
                    active ? 'ring-2 ring-violet-400 ring-offset-2 ring-offset-[#111113]' : 'opacity-80 group-hover:opacity-100'
                  }`}
                >
                  <img
                    src={imageSrc}
                    alt=""
                    className="w-full h-full object-cover"
                    style={{ filter: cssFilter(p.filters) }}
                  />
                  {p.auto && (
                    <span className="absolute bottom-0.5 right-0.5 w-4 h-4 rounded-full bg-violet-500 flex items-center justify-center">
                      <Sparkles className="w-2.5 h-2.5 text-white" />
                    </span>
                  )}
                </span>
                <span className={`text-[11px] ${active ? 'text-white font-medium' : 'text-zinc-400'}`}>{p.name}</span>
              </button>
            );
          })}
        </div>

        <details className="group mt-3">
          <summary className="flex items-center gap-1 text-xs text-zinc-400 hover:text-zinc-200 cursor-pointer list-none select-none">
            <ChevronDown className="w-3.5 h-3.5 transition-transform group-open:rotate-180" />
            Ajuste fino
          </summary>
          <div className="mt-3 flex flex-col gap-3">
            <Slider label="Brilho" value={adjustments.filters.brightness} min={0.5} max={1.5} step={0.01} format={pct} neutral={1} onChange={(v) => setFilters({ brightness: v })} />
            <Slider label="Contraste" value={adjustments.filters.contrast} min={0.5} max={1.6} step={0.01} format={pct} neutral={1} onChange={(v) => setFilters({ contrast: v })} />
            <Slider label="Saturação" value={adjustments.filters.saturation} min={0} max={2} step={0.01} format={pct} neutral={1} onChange={(v) => setFilters({ saturation: v })} />
          </div>
        </details>
      </section>

      {/* Ring */}
      <section>
        <Heading
          title="Anel"
          hint="Uma borda colorida em volta da foto"
          onAuto={colors ? () => set({ ring: autoRing(colors, ring) }) : undefined}
          autoDisabled={!colors}
        />
        <div className="grid grid-cols-3 gap-1 p-1 bg-zinc-900/80 rounded-lg border border-zinc-800/80 mb-3">
          {(
            [
              ['none', 'Nenhum'],
              ['solid', 'Sólido'],
              ['gradient', 'Degradê'],
            ] as [RingStyle, string][]
          ).map(([id, label]) => (
            <button
              key={id}
              onClick={() => setRing({ style: id })}
              aria-pressed={ring.style === id}
              className={`py-1.5 rounded-md text-xs font-medium transition-colors ${
                ring.style === id ? 'bg-zinc-800 text-white' : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {ring.style === 'solid' && (
          <div className="flex flex-col gap-2">
            {photoColors.length > 0 && (
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-[11px] text-zinc-500 w-full">Cores da sua foto</span>
                {photoColors.map((c) => (
                  <Swatch key={c} color={c} active={ring.color === c} onClick={() => setRing({ color: c })} label={`Anel ${c}`} />
                ))}
              </div>
            )}
            <div className="flex items-center gap-2 flex-wrap">
              {BASE_COLORS.map((c) => (
                <Swatch key={c} color={c} active={ring.color === c} onClick={() => setRing({ color: c })} label={`Anel ${c}`} />
              ))}
              <CustomColor value={ring.color} onChange={(c) => setRing({ color: c })} label="Cor do anel personalizada" />
            </div>
          </div>
        )}

        {ring.style === 'gradient' && (
          <div className="flex items-center gap-2 flex-wrap">
            {[...(colors ? [colors.accents] : []), ...GRADIENTS].map(([a, b], i) => {
              const active = ring.color === a && ring.color2 === b;
              return (
                <button
                  key={`${a}${b}${i}`}
                  onClick={() => setRing({ color: a, color2: b })}
                  aria-label={i === 0 && colors ? 'Degradê com as cores da foto' : `Degradê ${a} para ${b}`}
                  title={i === 0 && colors ? 'Cores da sua foto' : undefined}
                  aria-pressed={active}
                  className={`relative w-7 h-7 rounded-full border border-white/10 transition-transform ${
                    active ? 'ring-2 ring-violet-400 ring-offset-2 ring-offset-[#111113] scale-105' : 'hover:scale-110'
                  }`}
                  style={{ background: `linear-gradient(135deg, ${a}, ${b})` }}
                >
                  {i === 0 && colors && (
                    <Sparkles className="absolute -top-1 -right-1 w-3.5 h-3.5 text-violet-200 drop-shadow" />
                  )}
                </button>
              );
            })}
            <CustomColor value={ring.color} onChange={(c) => setRing({ color: c })} label="Primeira cor do degradê" />
            <CustomColor value={ring.color2} onChange={(c) => setRing({ color2: c })} label="Segunda cor do degradê" />
          </div>
        )}

        {ring.style !== 'none' && (
          <div className="mt-3">
            <Slider label="Espessura" value={ring.width} min={1.5} max={10} step={0.5} format={(v) => `${v}%`} onChange={(v) => setRing({ width: v })} />
          </div>
        )}
      </section>

      {/* Background */}
      <section>
        <Heading
          title="Fundo"
          hint="Aparece em PNG transparente, zoom para fora ou rotação"
          onAuto={colors ? () => set({ backgroundColor: colors.background }) : undefined}
          autoDisabled={!colors}
        />
        <div className="flex flex-col gap-2">
          {photoColors.length > 0 && (
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[11px] text-zinc-500 w-full">Cores da sua foto</span>
              {[...new Set([colors!.background, ...photoColors])].slice(0, 7).map((c) => (
                <Swatch key={c} color={c} active={adjustments.backgroundColor === c} onClick={() => set({ backgroundColor: c })} label={`Fundo ${c}`} />
              ))}
            </div>
          )}
          <div className="flex items-center gap-2 flex-wrap">
            {BASE_COLORS.map((c) => (
              <Swatch key={c} color={c} active={adjustments.backgroundColor === c} onClick={() => set({ backgroundColor: c })} label={`Fundo ${c}`} />
            ))}
            <CustomColor value={adjustments.backgroundColor} onChange={(c) => set({ backgroundColor: c })} label="Cor de fundo personalizada" />
          </div>
        </div>
      </section>
    </div>
  );
};
