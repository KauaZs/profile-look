'use client';

import React, { useRef, useState } from 'react';
import {
  ZoomIn,
  ZoomOut,
  RotateCw,
  FlipHorizontal,
  Upload,
  RotateCcw,
  Crop,
  Palette,
  UserRound,
  BadgeCheck,
  Sparkles,
  Loader2,
  Briefcase,
  ScanFace,
} from 'lucide-react';
import type { ImageAdjustments, UserProfileData, DiscordStatus } from '../types';
import { PRESET_AVATARS, resetFraming } from '../constants/presets';
import type { ImageAnalysis } from '../hooks/useImageAnalysis';
import { detectionLabel } from '../utils/autoFrame';
import { faceMarkerFor } from '../utils/checks';
import { CropStage, MIN_ZOOM, MAX_ZOOM } from './CropStage';
import { StylePanel } from './StylePanel';

export type EditorTab = 'enquadrar' | 'estilo' | 'perfil';

interface PhotoEditorProps {
  imageSrc: string;
  onPickPreset: (url: string) => void;
  onFileSelected: (file: File) => void;
  onAutoFrame: () => void;
  onAutoStyle: () => void;
  analysis: ImageAnalysis | null;
  isAnalyzing: boolean;
  adjustments: ImageAdjustments;
  onAdjustmentsChange: (newAdjustments: ImageAdjustments) => void;
  profile: UserProfileData;
  onProfileChange: (newProfile: UserProfileData) => void;
  activeTab: EditorTab;
  onTabChange: (tab: EditorTab) => void;
  /** Increments when automatic framing runs, to flash the face marker. */
  markerKey: number;
}

const DISCORD_STATUSES: { id: DiscordStatus; label: string; color: string }[] = [
  { id: 'online', label: 'Online', color: 'bg-emerald-500' },
  { id: 'idle', label: 'Ausente', color: 'bg-amber-400' },
  { id: 'dnd', label: 'Ocupado', color: 'bg-rose-500' },
  { id: 'offline', label: 'Invisível', color: 'bg-zinc-500' },
];

const SectionLabel: React.FC<{ children: React.ReactNode; right?: React.ReactNode }> = ({ children, right }) => (
  <div className="flex items-center justify-between mb-2">
    <span className="text-xs font-medium text-zinc-400">{children}</span>
    {right}
  </div>
);

const inputClass =
  'w-full bg-zinc-900 border border-zinc-800 rounded-lg px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-600 focus:outline-none focus:border-violet-500/70 focus:ring-2 focus:ring-violet-500/20 transition';

export const PhotoEditor: React.FC<PhotoEditorProps> = ({
  imageSrc,
  onPickPreset,
  onFileSelected,
  onAutoFrame,
  onAutoStyle,
  analysis,
  isAnalyzing,
  adjustments,
  onAdjustmentsChange,
  profile,
  onProfileChange,
  activeTab,
  onTabChange,
  markerKey,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [showPresets, setShowPresets] = useState(false);

  const set = (patch: Partial<ImageAdjustments>) => onAdjustmentsChange({ ...adjustments, ...patch });
  const setZoom = (z: number) => set({ zoom: Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Math.round(z * 100) / 100)) });
  const isDirty =
    adjustments.zoom !== 1 || adjustments.x !== 0 || adjustments.y !== 0 || adjustments.rotation !== 0 || adjustments.flipHorizontal;
  const isPreset = PRESET_AVATARS.some((p) => p.url === imageSrc);

  const tabs = [
    { id: 'enquadrar' as const, label: 'Enquadrar', icon: Crop },
    { id: 'estilo' as const, label: 'Estilo', icon: Palette },
    { id: 'perfil' as const, label: 'Perfil', icon: UserRound },
  ];

  return (
    <div className="w-full panel flex flex-col">
      {/* Step 1: the photo */}
      <div className="p-4 sm:p-5 border-b border-white/[0.06]">
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) onFileSelected(file);
            e.target.value = '';
          }}
        />
        <div className="flex items-center gap-3">
          <div className="relative w-12 h-12 shrink-0 rounded-full overflow-hidden ring-1 ring-white/10 bg-zinc-900">
            <img src={imageSrc} alt="Foto atual" className="w-full h-full object-cover" />
          </div>
          <div className="flex-1 min-w-0">
            <div className="text-sm font-medium text-white truncate">
              {isPreset ? 'Foto de exemplo' : 'Sua foto'}
            </div>
            <div className="text-xs text-zinc-500 truncate">
              {isPreset ? 'Envie a sua para ver como fica' : 'Arraste outra ou cole com Ctrl+V'}
            </div>
          </div>
          <button
            onClick={() => fileInputRef.current?.click()}
            className={`shrink-0 flex items-center gap-1.5 h-9 px-3.5 rounded-lg text-sm font-semibold transition-colors ${
              isPreset
                ? 'bg-violet-500 hover:bg-violet-400 text-white shadow-[0_6px_20px_-6px_rgba(139,92,246,0.7)]'
                : 'bg-zinc-800 hover:bg-zinc-700 text-zinc-100'
            }`}
          >
            <Upload className="w-4 h-4" />
            {isPreset ? 'Enviar foto' : 'Trocar'}
          </button>
        </div>

        <button
          onClick={() => setShowPresets((v) => !v)}
          className="mt-2.5 text-[11px] text-zinc-500 hover:text-zinc-300 transition-colors"
          aria-expanded={showPresets}
        >
          {showPresets ? 'Esconder exemplos' : 'Ou teste com uma foto de exemplo'}
        </button>
        {showPresets && (
          <div className="mt-2 grid grid-cols-5 gap-2">
            {PRESET_AVATARS.map((preset) => {
              const active = imageSrc === preset.url;
              return (
                <button
                  key={preset.id}
                  onClick={() => onPickPreset(preset.url)}
                  title={preset.name}
                  aria-label={`Usar exemplo: ${preset.name}`}
                  className={`relative rounded-lg overflow-hidden aspect-square transition-all ${
                    active ? 'ring-2 ring-violet-400 ring-offset-2 ring-offset-[#111113]' : 'opacity-60 hover:opacity-100'
                  }`}
                >
                  <img src={preset.url} alt="" className="w-full h-full object-cover" />
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Step 2: tabs */}
      <div className="p-4 sm:p-5 flex flex-col gap-5">
        <div role="tablist" className="relative grid grid-cols-3 gap-1 p-1 bg-zinc-900/80 rounded-xl border border-zinc-800/80">
          <span
            aria-hidden
            className="seg-indicator absolute top-1 bottom-1 left-1 rounded-lg bg-zinc-800 shadow-sm ring-1 ring-white/[0.06]"
            style={{
              width: 'calc((100% - 1rem) / 3)',
              transform: `translateX(calc(${tabs.findIndex((t) => t.id === activeTab)} * (100% + 0.25rem)))`,
            }}
          />
          {tabs.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              role="tab"
              aria-selected={activeTab === id}
              onClick={() => onTabChange(id)}
              className={`relative flex items-center justify-center gap-1.5 py-2 rounded-lg text-sm font-medium transition-colors ${
                activeTab === id ? 'text-white' : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <Icon className="w-4 h-4" />
              {label}
            </button>
          ))}
        </div>

        <div key={activeTab} className="swap-in flex flex-col gap-5">
        {activeTab === 'enquadrar' && (
          <>
            {/* Auto-frame */}
            <div className="flex items-center gap-3 p-2 pl-3 rounded-xl bg-violet-500/[0.07] border border-violet-500/20">
              <ScanFace className="w-5 h-5 text-violet-300 shrink-0" />
              <div className="flex-1 min-w-0">
                <div className="text-xs font-medium text-zinc-200 truncate">
                  {isAnalyzing ? 'Procurando o rosto…' : analysis ? detectionLabel(analysis.detection) : 'Análise indisponível'}
                </div>
                <div className="text-[11px] text-zinc-500 truncate">
                  {isAnalyzing ? 'Tudo processado no seu navegador' : 'Enquadra e endireita sozinho'}
                </div>
              </div>
              <button
                onClick={onAutoFrame}
                disabled={!analysis}
                className="shrink-0 flex items-center gap-1.5 h-8 px-3 rounded-lg bg-violet-500 hover:bg-violet-400 text-white text-xs font-semibold transition-colors disabled:opacity-50"
              >
                {isAnalyzing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                Auto
              </button>
            </div>

            <CropStage
              imageSrc={imageSrc}
              adjustments={adjustments}
              onAdjustmentsChange={onAdjustmentsChange}
              isScanning={isAnalyzing}
              marker={faceMarkerFor(analysis?.detection ?? null, adjustments)}
              markerKey={markerKey}
            />

            {/* Zoom */}
            <div>
              <SectionLabel right={<span className="font-mono text-xs text-zinc-500">{Math.round(adjustments.zoom * 100)}%</span>}>
                Zoom
              </SectionLabel>
              <div className="flex items-center gap-3">
                <button onClick={() => setZoom(adjustments.zoom - 0.1)} className="icon-btn" aria-label="Diminuir zoom">
                  <ZoomOut className="w-4 h-4" />
                </button>
                <input
                  type="range"
                  min={MIN_ZOOM}
                  max={MAX_ZOOM}
                  step="0.01"
                  value={adjustments.zoom}
                  onChange={(e) => setZoom(parseFloat(e.target.value))}
                  className="range flex-1"
                  aria-label="Zoom"
                />
                <button onClick={() => setZoom(adjustments.zoom + 0.1)} className="icon-btn" aria-label="Aumentar zoom">
                  <ZoomIn className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Rotation */}
            <div>
              <SectionLabel right={<span className="font-mono text-xs text-zinc-500">{adjustments.rotation}°</span>}>
                Rotação
              </SectionLabel>
              <input
                type="range"
                min="-180"
                max="180"
                step="1"
                value={adjustments.rotation}
                onChange={(e) => set({ rotation: parseInt(e.target.value) })}
                onDoubleClick={() => set({ rotation: 0 })}
                className="range w-full"
                aria-label="Rotação"
              />
            </div>

            {/* Quick actions */}
            <div className="grid grid-cols-3 gap-2">
              <button
                onClick={() => set({ flipHorizontal: !adjustments.flipHorizontal })}
                aria-pressed={adjustments.flipHorizontal}
                className={`action-btn ${adjustments.flipHorizontal ? 'action-btn-active' : ''}`}
              >
                <FlipHorizontal className="w-4 h-4" />
                Espelhar
              </button>
              <button
                onClick={() => set({ rotation: ((adjustments.rotation + 90 + 180) % 360) - 180 })}
                className="action-btn"
              >
                <RotateCw className="w-4 h-4" />
                Girar 90°
              </button>
              <button
                onClick={() => onAdjustmentsChange(resetFraming(adjustments))}
                disabled={!isDirty}
                className="action-btn disabled:opacity-40 disabled:pointer-events-none"
              >
                <RotateCcw className="w-4 h-4" />
                Resetar
              </button>
            </div>
          </>
        )}

        {activeTab === 'estilo' && (
          <StylePanel
            imageSrc={imageSrc}
            adjustments={adjustments}
            onAdjustmentsChange={onAdjustmentsChange}
            colors={analysis?.colors ?? null}
            onAutoStyle={onAutoStyle}
          />
        )}

        {activeTab === 'perfil' && (
          <div className="flex flex-col gap-4">
            <p className="text-xs text-zinc-500 -mt-1">
              Esses dados só aparecem nas simulações — deixam o preview mais parecido com o seu perfil real.
            </p>

            <div className="grid grid-cols-2 gap-3">
              <label className="block">
                <span className="block text-xs font-medium text-zinc-400 mb-1.5">Nome</span>
                <input
                  type="text"
                  value={profile.displayName}
                  onChange={(e) => onProfileChange({ ...profile, displayName: e.target.value })}
                  className={inputClass}
                />
              </label>
              <label className="block">
                <span className="block text-xs font-medium text-zinc-400 mb-1.5">Usuário</span>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-zinc-500">@</span>
                  <input
                    type="text"
                    value={profile.username}
                    onChange={(e) => onProfileChange({ ...profile, username: e.target.value.replace(/^@/, '') })}
                    className={`${inputClass} pl-7`}
                  />
                </div>
              </label>
            </div>

            <label className="block">
              <span className="block text-xs font-medium text-zinc-400 mb-1.5">Bio</span>
              <textarea
                rows={3}
                value={profile.bio}
                onChange={(e) => onProfileChange({ ...profile, bio: e.target.value })}
                className={`${inputClass} resize-none`}
              />
            </label>

            <label className="block">
              <span className="block text-xs font-medium text-zinc-400 mb-1.5">Cargo (LinkedIn)</span>
              <input
                type="text"
                value={profile.jobTitle}
                onChange={(e) => onProfileChange({ ...profile, jobTitle: e.target.value })}
                className={inputClass}
              />
            </label>

            <div className="h-px bg-zinc-800/80" />

            <Toggle
              icon={<BadgeCheck className="w-4 h-4 text-sky-400" />}
              label="Selo de verificado"
              checked={profile.isVerified}
              onChange={(v) => onProfileChange({ ...profile, isVerified: v })}
            />

            <Toggle
              icon={<Briefcase className="w-4 h-4 text-emerald-400" />}
              label="Moldura #OpenToWork (LinkedIn)"
              checked={profile.openToWork}
              onChange={(v) => onProfileChange({ ...profile, openToWork: v })}
            />

            <div>
              <SectionLabel>Status no Discord</SectionLabel>
              <div className="grid grid-cols-4 gap-1.5">
                {DISCORD_STATUSES.map((st) => (
                  <button
                    key={st.id}
                    onClick={() => onProfileChange({ ...profile, discordStatus: st.id })}
                    aria-pressed={profile.discordStatus === st.id}
                    className={`flex items-center justify-center gap-1.5 py-2 rounded-lg border text-xs transition-colors ${
                      profile.discordStatus === st.id
                        ? 'border-zinc-600 bg-zinc-800 text-white'
                        : 'border-zinc-800 text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    <span className={`w-2 h-2 rounded-full ${st.color}`} />
                    {st.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
        </div>
      </div>
    </div>
  );
};

const Toggle: React.FC<{ icon: React.ReactNode; label: string; checked: boolean; onChange: (v: boolean) => void }> = ({
  icon,
  label,
  checked,
  onChange,
}) => (
  <button
    role="switch"
    aria-checked={checked}
    onClick={() => onChange(!checked)}
    className="flex items-center justify-between w-full text-sm text-zinc-200"
  >
    <span className="flex items-center gap-2">
      {icon}
      {label}
    </span>
    <span className={`relative w-9 h-5 rounded-full transition-colors ${checked ? 'bg-violet-500' : 'bg-zinc-700'}`}>
      <span
        className={`absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white shadow transition-transform ${
          checked ? 'translate-x-4' : ''
        }`}
      />
    </span>
  </button>
);
