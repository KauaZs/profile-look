'use client';

import React, { useEffect } from 'react';
import { Sparkles, X } from 'lucide-react';

export interface ToastData {
  id: number;
  message: string;
  detail?: string;
  actionLabel?: string;
  onAction?: () => void;
}

export const Toast: React.FC<{ toast: ToastData | null; onClose: () => void }> = ({ toast, onClose }) => {
  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(onClose, 6000);
    return () => window.clearTimeout(t);
  }, [toast, onClose]);

  if (!toast) return null;
  return (
    <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-[80] w-[calc(100%-2rem)] max-w-md" role="status">
      <div
        key={toast.id}
        className="animate-story-in flex items-center gap-3 rounded-2xl bg-zinc-900/95 backdrop-blur border border-white/10 shadow-2xl pl-4 pr-2 py-2.5"
      >
        <Sparkles className="w-4 h-4 text-violet-300 shrink-0" />
        <div className="flex-1 min-w-0">
          <div className="text-sm text-white font-medium truncate">{toast.message}</div>
          {toast.detail && <div className="text-xs text-zinc-400 truncate">{toast.detail}</div>}
        </div>
        {toast.onAction && (
          <button
            onClick={() => {
              toast.onAction?.();
              onClose();
            }}
            className="shrink-0 px-3 py-1.5 rounded-lg text-sm font-medium text-violet-200 hover:bg-white/10 transition-colors"
          >
            {toast.actionLabel ?? 'Desfazer'}
          </button>
        )}
        <button
          onClick={onClose}
          className="shrink-0 w-8 h-8 rounded-lg flex items-center justify-center text-zinc-500 hover:text-white hover:bg-white/10"
          aria-label="Fechar aviso"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
