import { Loader2 } from 'lucide-react';
import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import type { PluginId, PluginState } from '../types';
import type { ElectronWebviewElement } from '../types/webview';
import { PluginIcon } from './PluginIcons';

const CHROME_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/132.0.0.0 Safari/537.36';

export interface PluginHostHandle {
  goBack: (id: PluginId) => void;
  goForward: (id: PluginId) => void;
  reload: (id: PluginId) => void;
  getUrl: (id: PluginId) => string | null;
}

interface PluginWebviewHostProps {
  plugins: PluginState[];
  mountedPluginIds: Set<PluginId>;
  activePluginId: PluginId | null;
}

export const PluginWebviewHost = forwardRef<PluginHostHandle, PluginWebviewHostProps>(
  function PluginWebviewHost({ plugins, mountedPluginIds, activePluginId }, ref) {
    const webviewRefs = useRef<Partial<Record<PluginId, ElectronWebviewElement | null>>>({});
    const [loadingMap, setLoadingMap] = useState<Partial<Record<PluginId, boolean>>>({});

    useImperativeHandle(ref, () => ({
      goBack: (id) => webviewRefs.current[id]?.goBack(),
      goForward: (id) => webviewRefs.current[id]?.goForward(),
      reload: (id) => webviewRefs.current[id]?.reload(),
      getUrl: (id) => {
        try {
          return webviewRefs.current[id]?.getURL() ?? null;
        } catch {
          return null;
        }
      },
    }));

    const activePlugins = plugins.filter((p) => p.enabled && mountedPluginIds.has(p.id));

    return (
      <>
        {activePlugins.map((plugin) => (
          <PersistentPluginLayer
            key={plugin.id}
            plugin={plugin}
            visible={activePluginId === plugin.id}
            loading={Boolean(loadingMap[plugin.id])}
            onRegisterRef={(el) => {
              webviewRefs.current[plugin.id] = el;
            }}
            onLoadingChange={(isLoading) => {
              setLoadingMap((prev) => ({ ...prev, [plugin.id]: isLoading }));
            }}
          />
        ))}
      </>
    );
  }
);

interface PersistentPluginLayerProps {
  plugin: PluginState;
  visible: boolean;
  loading: boolean;
  onRegisterRef: (el: ElectronWebviewElement | null) => void;
  onLoadingChange: (loading: boolean) => void;
}

function PersistentPluginLayer({
  plugin,
  visible,
  loading,
  onRegisterRef,
  onLoadingChange,
}: PersistentPluginLayerProps) {
  const localRef = useRef<ElectronWebviewElement | null>(null);
  const [hasLoadedOnce, setHasLoadedOnce] = useState(false);

  useEffect(() => {
    const el = localRef.current;
    onRegisterRef(el);
    if (!el) return;

    const onStart = () => onLoadingChange(true);
    const onStop = () => {
      onLoadingChange(false);
      setHasLoadedOnce(true);
    };

    el.addEventListener('did-start-loading', onStart);
    el.addEventListener('did-stop-loading', onStop);

    return () => {
      el.removeEventListener('did-start-loading', onStart);
      el.removeEventListener('did-stop-loading', onStop);
      onRegisterRef(null);
    };
  }, [plugin.id]);

  return (
    <div
      className={`absolute inset-0 bg-[#0b0e14] transition-all duration-200 ease-out ${
        visible
          ? 'opacity-100 scale-100 pointer-events-auto z-30'
          : 'opacity-0 scale-[0.985] pointer-events-none z-0'
      }`}
      aria-hidden={!visible}
    >
      {!hasLoadedOnce && visible && (
        <div className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-[#070a10] gap-3">
          <div
            className="w-14 h-14 rounded-2xl flex items-center justify-center shadow-2xl"
            style={{
              backgroundColor: `${plugin.accent}22`,
              color: plugin.accent,
              border: `1px solid ${plugin.accent}50`,
            }}
          >
            <PluginIcon id={plugin.id} className="w-7 h-7" />
          </div>
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-200">
            <Loader2 className="w-4 h-4 animate-spin text-slate-400" />
            <span>Loading {plugin.name}...</span>
          </div>
        </div>
      )}

      {hasLoadedOnce && loading && visible && (
        <div
          className="absolute top-0 left-0 right-0 h-0.5 z-20 animate-pulse"
          style={{ backgroundColor: plugin.accent }}
        />
      )}

      <webview
        ref={localRef}
        src={plugin.url}
        partition={plugin.partition}
        useragent={CHROME_UA}
        allowpopups={true}
        className="w-full h-full border-0"
      />
    </div>
  );
}
