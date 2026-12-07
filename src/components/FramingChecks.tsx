'use client';

import React, { useState } from 'react';
import { CheckCircle2, AlertTriangle, Info, Loader2, ChevronDown, Sparkles } from 'lucide-react';
import type { CheckFix, FramingCheck } from '../utils/checks';

interface FramingChecksProps {
  checks: FramingCheck[];
  isAnalyzing: boolean;
  onFix: (fix: CheckFix) => void;
}

const ICON = {
  ok: <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />,
  warn: <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />,
  info: <Info className="w-4 h-4 text-sky-400 shrink-0" />,
};

const FIX_LABEL: Record<CheckFix, string> = {
  autoframe: 'Corrigir',
  straighten: 'Endireitar',
};

/** Live, automatic review of the current framing. */
export const FramingChecks: React.FC<FramingChecksProps> = ({ checks, isAnalyzing, onFix }) => {
  const [open, setOpen] = useState(false);
  const warnings = checks.filter((c) => c.status !== 'ok');
  const hasWarn = checks.some((c) => c.status === 'warn');

  if (isAnalyzing) {
    return (
      <div className="flex items-center gap-2 px-4 sm:px-5 py-2.5 text-xs text-zinc-400 border-b border-white/[0.06]">
        <Loader2 className="w-3.5 h-3.5 animate-spin" />
        Analisando o enquadramento…
      </div>
    );
  }
  if (!checks.length) return null;

  // Warnings are always visible; "ok" items only when expanded.
  const visible = open ? checks : warnings;

  return (
    <div className="border-b border-white/[0.06]" aria-live="polite">
      <button
        onClick={() => setOpen((v) => !v)}
        className="w-full flex items-center gap-2 px-4 sm:px-5 py-2.5 text-xs text-left hover:bg-white/[0.02] transition-colors"
        aria-expanded={open}
      >
        {warnings.length === 0 ? ICON.ok : hasWarn ? ICON.warn : ICON.info}
        <span className="font-medium text-zinc-200">
          {warnings.length === 0
            ? 'Enquadramento aprovado'
            : `${warnings.length} ${warnings.length === 1 ? 'sugestão' : 'sugestões'} de ajuste`}
        </span>
        <span className="text-zinc-500 hidden sm:inline">· verificação automática</span>
        <ChevronDown className={`w-3.5 h-3.5 ml-auto text-zinc-500 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {visible.length > 0 && (
        <ul className="stagger px-4 sm:px-5 pb-3 flex flex-col gap-1.5">
          {visible.map((c) => (
            <li
              key={c.id}
              className={`flex items-start gap-2.5 rounded-lg px-3 py-2 text-xs ${
                c.status === 'warn'
                  ? 'bg-amber-500/[0.07] border border-amber-500/20'
                  : c.status === 'info'
                    ? 'bg-sky-500/[0.06] border border-sky-500/15'
                    : 'bg-white/[0.02] border border-white/[0.05]'
              }`}
            >
              <span className="mt-px">{ICON[c.status]}</span>
              <span className="flex-1 min-w-0">
                <span className="block font-medium text-zinc-200">{c.title}</span>
                {c.detail && <span className="block text-zinc-400 mt-0.5">{c.detail}</span>}
              </span>
              {c.fix && (
                <button
                  onClick={() => onFix(c.fix!)}
                  className="shrink-0 flex items-center gap-1 px-2 py-1 rounded-md bg-white/10 hover:bg-white/15 text-white font-medium transition-colors"
                >
                  <Sparkles className="w-3 h-3" />
                  {FIX_LABEL[c.fix]}
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};
