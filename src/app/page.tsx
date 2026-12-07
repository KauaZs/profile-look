'use client';

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { Download, Check, Loader2, ImageDown, ShieldCheck, Sparkles, Play } from 'lucide-react';
import type { SocialPlatform, ImageAdjustments, UserProfileData } from '../types';
import { PRESET_AVATARS, DEFAULT_PROFILE, PLATFORM_SPECS, DEFAULT_ADJUSTMENTS, resetFraming } from '../constants/presets';
import { Header } from '../components/Header';
import { Hero } from '../components/Hero';
import { NetworkSelector } from '../components/NetworkSelector';
import { PhotoEditor, type EditorTab } from '../components/PhotoEditor';
import { FramingChecks } from '../components/FramingChecks';
import { Toast, type ToastData } from '../components/Toast';
import { InstagramMockup } from '../components/mockups/InstagramMockup';
import { TwitterMockup } from '../components/mockups/TwitterMockup';
import { DiscordMockup } from '../components/mockups/DiscordMockup';
import { LinkedInMockup } from '../components/mockups/LinkedInMockup';
import { TikTokMockup } from '../components/mockups/TikTokMockup';
import { WhatsAppMockup } from '../components/mockups/WhatsAppMockup';
import { YouTubeMockup } from '../components/mockups/YouTubeMockup';
import { MatrixOverview } from '../components/mockups/MatrixOverview';
import { generateCroppedImage, downloadDataUrl } from '../utils/imageExport';
import { framingFor, detectionLabel } from '../utils/autoFrame';
import { autoRing } from '../utils/colorAnalysis';
import { computeChecks, type CheckFix } from '../utils/checks';
import { analyzeImage, useImageAnalysis } from '../hooks/useImageAnalysis';
import { StoriesPlayer } from '../components/StoriesPlayer';

const exportSizeFor = (platform: SocialPlatform) => {
  if (platform === 'all') return 1024;
  const n = parseInt(PLATFORM_SPECS[platform].recommendedSize, 10);
  // Never export something tiny: platforms downscale, they don't upscale well.
  return Math.max(Number.isFinite(n) ? n : 800, 512);
};

const readFile = (file: File) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });

export default function Home() {
  const [imageSrc, setImageSrc] = useState<string>(PRESET_AVATARS[0].url);
  const [selectedPlatform, setSelectedPlatform] = useState<SocialPlatform>('instagram');
  const [adjustments, setAdjustments] = useState<ImageAdjustments>(DEFAULT_ADJUSTMENTS);
  const [profile, setProfile] = useState<UserProfileData>(DEFAULT_PROFILE);
  const [exportState, setExportState] = useState<'idle' | 'busy' | 'done' | 'error'>('idle');
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const dragDepth = useRef(0);
  const [autoBusy, setAutoBusy] = useState(false);
  const [autoNote, setAutoNote] = useState<string | undefined>();
  const [storiesOpen, setStoriesOpen] = useState(false);
  const [undoAdjustments, setUndoAdjustments] = useState<ImageAdjustments | null>(null);

  const [toast, setToast] = useState<ToastData | null>(null);
  const [editorTab, setEditorTab] = useState<EditorTab>('enquadrar');
  const { analysis, isAnalyzing } = useImageAnalysis(imageSrc);

  // Latest values for async callbacks.
  const adjRef = useRef(adjustments);
  const srcRef = useRef(imageSrc);
  useLayoutEffect(() => {
    adjRef.current = adjustments;
    srcRef.current = imageSrc;
  });

  const [markerKey, setMarkerKey] = useState(0);
  const glideTimer = useRef<number | undefined>(undefined);

  /**
   * Applies adjustments made by an automatic action with a short glide (the
   * photo slides to its new framing) and optionally flashes the face marker.
   */
  const applyAnimated = useCallback((next: ImageAdjustments, markFace = false) => {
    const root = document.documentElement;
    root.setAttribute('data-framing-anim', '');
    window.clearTimeout(glideTimer.current);
    glideTimer.current = window.setTimeout(() => root.removeAttribute('data-framing-anim'), 750);
    setAdjustments(next);
    if (markFace) setMarkerKey((k) => k + 1);
  }, []);

  const closeToast = useCallback(() => setToast(null), []);
  const notify = useCallback((message: string, detail: string | undefined, undoTo?: ImageAdjustments) => {
    setToast({
      id: Date.now(),
      message,
      detail,
      actionLabel: undoTo ? 'Desfazer' : undefined,
      onAction: undoTo ? () => applyAnimated(undoTo) : undefined,
    });
  }, [applyAnimated]);

  /** Detects the face / subject and frames it. */
  const runAutoFrame = async () => {
    setAutoBusy(true);
    try {
      const a = await analyzeImage(imageSrc);
      const before = adjRef.current;
      applyAnimated(framingFor(a.detection, before, { straighten: true }), true);
      setUndoAdjustments(before);
      setAutoNote(detectionLabel(a.detection));
      return { before, label: detectionLabel(a.detection) };
    } catch (err) {
      console.error('Erro no enquadramento automático:', err);
      setAutoNote(undefined);
      return null;
    } finally {
      setAutoBusy(false);
    }
  };

  const handleAutoFrame = async () => {
    const r = await runAutoFrame();
    if (r) notify('Enquadrado automaticamente', r.label, r.before);
  };

  const runAutoMode = async () => {
    await runAutoFrame();
    setStoriesOpen(true);
  };

  const handleAutoStyle = () => {
    const colors = analysis?.colors;
    if (!colors) return;
    const before = adjustments;
    applyAnimated({
      ...adjustments,
      filters: colors.autoFilters,
      ring: autoRing(colors, adjustments.ring),
      backgroundColor: colors.background,
    });
    notify('Estilo automático aplicado', 'Cores corrigidas, anel e fundo com as cores da foto', before);
  };

  const handleFix = (fix: CheckFix) => {
    if (!analysis) return;
    const before = adjustments;
    applyAnimated(
      framingFor(
        analysis.detection,
        before,
        fix === 'straighten'
          ? { straighten: true, maxStraighten: 45 }
          : // Keep a rotation the user chose; otherwise level small tilts.
            before.rotation !== 0
            ? { keepRotation: true }
            : { straighten: true },
      ),
      true,
    );
    notify(fix === 'straighten' ? 'Foto endireitada' : 'Enquadramento corrigido', undefined, before);
  };

  /** New photo: reset the framing (style is kept) and frame it automatically. */
  const changeImage = useCallback(
    async (src: string) => {
      const base = resetFraming(adjRef.current);
      setImageSrc(src);
      setAdjustments(base);
      setUndoAdjustments(null);
      setAutoNote(undefined);
      setEditorTab('enquadrar');
      try {
        const a = await analyzeImage(src);
        // Skip if the user moved on or already started adjusting by hand.
        if (srcRef.current !== src || adjRef.current !== base) return;
        applyAnimated(framingFor(a.detection, base, { straighten: true }), true);
        setAutoNote(detectionLabel(a.detection));
        const isFace = a.detection.method === 'face' || a.detection.method === 'skin';
        notify(isFace ? 'Enquadrado automaticamente' : 'Centralizado automaticamente', detectionLabel(a.detection), base);
      } catch (err) {
        console.error('Erro ao analisar a foto:', err);
      }
    },
    [notify, applyAnimated],
  );

  const loadFile = useCallback(
    async (file: File) => {
      if (!file.type.startsWith('image/')) return;
      changeImage(await readFile(file));
    },
    [changeImage],
  );

  // Paste an image from anywhere on the page.
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const file = [...(e.clipboardData?.files ?? [])].find((f) => f.type.startsWith('image/'));
      if (file) {
        e.preventDefault();
        loadFile(file);
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [loadFile]);

  // Drop an image file anywhere on the page.
  useEffect(() => {
    const hasFiles = (e: DragEvent) => e.dataTransfer?.types.includes('Files');
    const onEnter = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      dragDepth.current += 1;
      setIsDraggingFile(true);
    };
    const onLeave = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      dragDepth.current = Math.max(0, dragDepth.current - 1);
      if (dragDepth.current === 0) setIsDraggingFile(false);
    };
    const onOver = (e: DragEvent) => {
      if (hasFiles(e)) e.preventDefault();
    };
    const onDrop = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      dragDepth.current = 0;
      setIsDraggingFile(false);
      const file = [...(e.dataTransfer?.files ?? [])].find((f) => f.type.startsWith('image/'));
      if (file) loadFile(file);
    };
    window.addEventListener('dragenter', onEnter);
    window.addEventListener('dragleave', onLeave);
    window.addEventListener('dragover', onOver);
    window.addEventListener('drop', onDrop);
    return () => {
      window.removeEventListener('dragenter', onEnter);
      window.removeEventListener('dragleave', onLeave);
      window.removeEventListener('dragover', onOver);
      window.removeEventListener('drop', onDrop);
    };
  }, [loadFile]);

  const exportSize = exportSizeFor(selectedPlatform);

  const handleDownload = async () => {
    try {
      setExportState('busy');
      const dataUrl = await generateCroppedImage(imageSrc, adjustments, exportSize, false);
      const suffix = selectedPlatform === 'all' ? 'perfil' : selectedPlatform;
      downloadDataUrl(dataUrl, `profilelook-${suffix}-${exportSize}px.png`);
      setExportState('done');
    } catch (err) {
      console.error('Erro ao baixar:', err);
      setExportState('error');
    } finally {
      setTimeout(() => setExportState('idle'), 1800);
    }
  };

  const currentSpec = selectedPlatform !== 'all' ? PLATFORM_SPECS[selectedPlatform] : null;
  const checks = useMemo(
    () =>
      computeChecks(
        analysis?.detection ?? null,
        adjustments,
        profile,
        selectedPlatform,
        currentSpec ? parseInt(currentSpec.recommendedSize, 10) || 400 : 400,
      ),
    [analysis, adjustments, profile, selectedPlatform, currentSpec],
  );
  const mockupProps = { imageSrc, adjustments, profile };

  return (
    <div className="min-h-screen bg-[#09090b] text-zinc-100 flex flex-col font-ui">
      {/* Aurora */}
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-[720px] overflow-hidden">
        <div className="aurora-a absolute -top-40 left-[10%] w-[520px] h-[520px] rounded-full bg-violet-600/20 blur-[120px]" />
        <div className="aurora-b absolute -top-24 right-[5%] w-[460px] h-[460px] rounded-full bg-fuchsia-500/[0.12] blur-[120px]" />
        <div className="absolute inset-0 bg-[radial-gradient(rgba(255,255,255,0.05)_1px,transparent_1px)] [background-size:22px_22px] [mask-image:linear-gradient(to_bottom,black,transparent_85%)]" />
      </div>

      <Header />

      <main className="relative flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 pb-12">
        <Hero imageSrc={imageSrc} adjustments={adjustments} profile={profile} />

        <div id="editor" className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start scroll-mt-20">
          {/* Editor */}
          <aside className="reveal lg:col-span-4 lg:sticky lg:top-20 flex flex-col gap-3" style={{ '--d': 4 } as CSSProperties}>
            {/* Auto mode CTA */}
            <button
              onClick={runAutoMode}
              disabled={autoBusy}
              className="border-spin group relative w-full rounded-2xl p-[1.5px] shadow-[0_10px_40px_-12px_rgba(168,85,247,0.6)] hover:shadow-[0_14px_50px_-10px_rgba(168,85,247,0.8)] transition-shadow press disabled:opacity-80"
            >
              <span className="flex items-center gap-3 rounded-[15px] bg-[#111113] group-hover:bg-[#15141a] px-4 py-3 text-left transition-colors">
                <span className="w-10 h-10 shrink-0 rounded-xl bg-gradient-to-br from-violet-500 to-fuchsia-500 flex items-center justify-center shadow-[0_0_20px_rgba(168,85,247,0.5)] group-hover:scale-105 transition-transform">
                  {autoBusy ? (
                    <Loader2 className="w-5 h-5 text-white animate-spin" />
                  ) : (
                    <Sparkles className="w-5 h-5 text-white" />
                  )}
                </span>
                <span className="flex-1 min-w-0">
                  <span className="block text-sm font-semibold text-white">
                    {autoBusy ? 'Analisando a foto…' : 'Modo automático'}
                  </span>
                  <span className="block text-xs text-zinc-400">Enquadra sozinho e mostra em todas as redes</span>
                </span>
                <Play className="w-4 h-4 text-zinc-400 group-hover:text-white group-hover:translate-x-0.5 transition-all" />
              </span>
            </button>

            <PhotoEditor
              imageSrc={imageSrc}
              onPickPreset={changeImage}
              onFileSelected={loadFile}
              onAutoFrame={handleAutoFrame}
              onAutoStyle={handleAutoStyle}
              analysis={analysis}
              isAnalyzing={isAnalyzing}
              activeTab={editorTab}
              onTabChange={setEditorTab}
              adjustments={adjustments}
              onAdjustmentsChange={setAdjustments}
              profile={profile}
              onProfileChange={setProfile}
              markerKey={markerKey}
            />

            <button
              onClick={handleDownload}
              disabled={exportState === 'busy'}
              className="group w-full flex items-center justify-center gap-2 h-11 rounded-xl bg-white hover:bg-zinc-200 text-zinc-900 font-semibold text-sm transition-colors active:scale-[0.99] disabled:opacity-70"
            >
              {exportState === 'busy' && <Loader2 className="w-4 h-4 animate-spin" />}
              {exportState === 'done' && <Check className="w-4 h-4" />}
              {exportState === 'idle' && <Download className="w-4 h-4" />}
              {exportState === 'error' && <ImageDown className="w-4 h-4" />}
              <span>
                {exportState === 'done'
                  ? 'Imagem baixada'
                  : exportState === 'error'
                    ? 'Não foi possível exportar'
                    : 'Baixar foto enquadrada'}
              </span>
              <span className="font-mono text-xs text-zinc-500 group-hover:text-zinc-600">
                {exportSize}×{exportSize}
              </span>
            </button>

            <p className="flex items-center justify-center gap-1.5 text-[11px] text-zinc-500">
              <ShieldCheck className="w-3.5 h-3.5" />
              Processado 100% localmente no seu navegador
            </p>
          </aside>

          {/* Preview */}
          <section className="reveal lg:col-span-8 flex flex-col gap-3 min-w-0" style={{ '--d': 5 } as CSSProperties}>
            <NetworkSelector selectedPlatform={selectedPlatform} onSelectPlatform={setSelectedPlatform} />

            <div className="panel stage-bg overflow-hidden">
              {currentSpec && (
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 px-4 sm:px-5 py-3 border-b border-white/[0.06] bg-[#111113]/80 text-xs">
                  <span className="font-medium text-zinc-100">{currentSpec.name}</span>
                  <span className="px-2 py-0.5 rounded-md bg-zinc-800/80 text-zinc-300">{currentSpec.shape}</span>
                  <span className="px-2 py-0.5 rounded-md bg-zinc-800/80 font-mono text-zinc-400">
                    {currentSpec.recommendedSize}
                  </span>
                  <span className="basis-full text-zinc-500 leading-relaxed">{currentSpec.description}</span>
                </div>
              )}

              <FramingChecks checks={checks} isAnalyzing={isAnalyzing} onFix={handleFix} />

              <div key={selectedPlatform} className="swap-in px-2 py-4 sm:p-8 flex items-center justify-center min-h-[560px]">
                {selectedPlatform === 'all' && (
                  <MatrixOverview {...mockupProps} onSelectPlatform={setSelectedPlatform} />
                )}
                {selectedPlatform === 'instagram' && <InstagramMockup {...mockupProps} />}
                {selectedPlatform === 'twitter' && <TwitterMockup {...mockupProps} />}
                {selectedPlatform === 'discord' && <DiscordMockup {...mockupProps} />}
                {selectedPlatform === 'linkedin' && <LinkedInMockup {...mockupProps} onProfileChange={setProfile} />}
                {selectedPlatform === 'tiktok' && <TikTokMockup {...mockupProps} />}
                {selectedPlatform === 'whatsapp' && <WhatsAppMockup {...mockupProps} />}
                {selectedPlatform === 'youtube' && <YouTubeMockup {...mockupProps} />}
              </div>
            </div>
          </section>
        </div>
      </main>

      <footer className="relative border-t border-white/[0.06] py-6 px-4 sm:px-6">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-zinc-500">
          <p>Profile Look — simulador de foto de perfil</p>
          <a
            href="https://github.com/KauaZs/profile-look"
            target="_blank"
            rel="noopener noreferrer"
            className="text-zinc-400 hover:text-white transition-colors"
          >
            Código aberto no GitHub
          </a>
        </div>
      </footer>

      {storiesOpen && (
        <StoriesPlayer
          imageSrc={imageSrc}
          adjustments={adjustments}
          profile={profile}
          note={autoNote}
          canUndo={!!undoAdjustments}
          onUndo={() => {
            if (undoAdjustments) applyAnimated(undoAdjustments);
            setUndoAdjustments(null);
            setAutoNote(undefined);
          }}
          onClose={() => setStoriesOpen(false)}
          onEdit={(platform) => {
            setSelectedPlatform(platform);
            setStoriesOpen(false);
          }}
        />
      )}

      <Toast toast={toast} onClose={closeToast} />

      {/* Drop overlay */}
      {isDraggingFile && (
        <div className="fixed inset-0 z-[100] bg-[#09090b]/80 backdrop-blur-sm flex items-center justify-center p-6 pointer-events-none">
          <div className="w-full max-w-lg aspect-[4/3] rounded-3xl border-2 border-dashed border-violet-400/70 bg-violet-500/10 flex flex-col items-center justify-center gap-3 text-center">
            <ImageDown className="w-10 h-10 text-violet-300" />
            <p className="text-lg font-semibold text-white">Solte a imagem aqui</p>
            <p className="text-sm text-zinc-400">PNG, JPG, WEBP ou GIF</p>
          </div>
        </div>
      )}
    </div>
  );
}
