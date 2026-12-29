import { AnimatePresence, motion } from 'framer-motion';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { GameModal } from './components/GameModal';
import { PluginWebviewHost, type PluginHostHandle } from './components/PluginWebviewHost';
import { ScanGamesModal } from './components/ScanGamesModal';
import { Sidebar } from './components/Sidebar';
import { SurpriseMeModal } from './components/SurpriseMeModal';
import { ToastContainer } from './components/ToastContainer';
import { TopNavBar } from './components/TopNavBar';
import { useGamepadNavigation } from './hooks/useGamepadNavigation';
import { ActivityPage } from './pages/ActivityPage';
import { GameDetailPage } from './pages/GameDetailPage';
import { LibraryPage } from './pages/LibraryPage';
import { PluginsPage } from './pages/PluginsPage';
import { RanksPage } from './pages/RanksPage';
import { ReplayPage } from './pages/ReplayPage';
import type {
  ActiveWorkspaceView,
  AppInfo,
  AutoTrackSettings,
  CreateGameInput,
  Game,
  GamerProfileSettings,
  MediaCommand,
  NavFilter,
  NowPlayingInfo,
  PluginId,
  PluginState,
  ProgressionData,
  ReplayData,
  ReplayPeriod,
  RunningGameState,
  ToastItem,
  ToastType,
  UpdateGameInput,
} from './types';
import { formatPlaytime } from './utils/format';

export function App() {
  const [games, setGames] = useState<Game[]>([]);
  const [plugins, setPlugins] = useState<PluginState[]>([]);
  const [mountedPluginIds, setMountedPluginIds] = useState<Set<PluginId>>(new Set());
  const [activeFilter, setActiveFilter] = useState<NavFilter>('all');
  const [workspaceView, setWorkspaceView] = useState<ActiveWorkspaceView>({ kind: 'library' });
  const [runningGames, setRunningGames] = useState<Map<number, RunningGameState>>(new Map());
  const [nowPlaying, setNowPlaying] = useState<NowPlayingInfo | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [overlayEnabled, setOverlayEnabled] = useState(true);
  const [autoTrackSettings, setAutoTrackSettings] = useState<AutoTrackSettings>({
    detectExternalGames: true,
    openLauncherOnDetect: true,
    minimizeToTrayOnClose: false,
    startWithWindows: true,
    voiceGameMode: true,
  });
  const [gameModalOpen, setGameModalOpen] = useState(false);
  const [scanModalOpen, setScanModalOpen] = useState(false);
  const [surpriseModalOpen, setSurpriseModalOpen] = useState(false);
  const [replayPeriod, setReplayPeriod] = useState<ReplayPeriod>('week');
  const [weeklyReplay, setWeeklyReplay] = useState<ReplayData | null>(null);
  const [autoScanning, setAutoScanning] = useState(false);
  const [editingGame, setEditingGame] = useState<Game | null>(null);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [appInfo, setAppInfo] = useState<AppInfo | null>(null);
  const [progression, setProgression] = useState<ProgressionData | null>(null);
  const [activityRefreshToken, setActivityRefreshToken] = useState(0);
  const didInitialAutoScan = useRef(false);
  const pluginHostRef = useRef<PluginHostHandle | null>(null);

  const pushToast = useCallback((type: ToastType, title: string, description?: string) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev, { id, type, title, description }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const loadProgression = useCallback(async () => {
    try {
      const [data, replay] = await Promise.all([
        window.api.progression.get(),
        window.api.replay.get('week'),
      ]);
      setProgression(data);
      setWeeklyReplay(replay);
    } catch {
      // Non-fatal
    }
  }, []);

  const loadGames = useCallback(async () => {
    const list = await window.api.games.list();
    setGames(list);
    void loadProgression();
    return list;
  }, [loadProgression]);

  const loadPlugins = useCallback(async () => {
    const list = await window.api.plugins.list();
    setPlugins(list);
    return list;
  }, []);

  const ensurePluginMounted = useCallback((id: PluginId) => {
    setMountedPluginIds((prev) => {
      if (prev.has(id)) return prev;
      const next = new Set(prev);
      next.add(id);
      return next;
    });
  }, []);

  const handleOpenPlugin = useCallback(
    (id: PluginId) => {
      ensurePluginMounted(id);
      setWorkspaceView({ kind: 'plugin', pluginId: id });
    },
    [ensurePluginMounted]
  );

  useEffect(() => {
    loadPlugins().catch(() => {});
    window.api.window.isFullscreen().then(setIsFullscreen).catch(() => {});
    window.api.overlay.isEnabled().then(setOverlayEnabled).catch(() => {});
    window.api.settings.getAutoTrack().then(setAutoTrackSettings).catch(() => {});

    loadGames().then(async (list) => {
      if (!didInitialAutoScan.current) {
        didInitialAutoScan.current = true;
        if (list.length === 0) setAutoScanning(true);
        try {
          const syncRes = await window.api.scanner.autoSync();
          if (syncRes.added.length > 0 || syncRes.updated.length > 0) {
            await loadGames();
          }
          if (syncRes.added.length > 0) {
            pushToast(
              'success',
              `Auto-Detected ${syncRes.added.length} New ${
                syncRes.added.length === 1 ? 'Game' : 'Games'
              }`,
              syncRes.added.map((g) => g.name).join(', ')
            );
          }
        } catch {
          // Non-fatal
        } finally {
          setAutoScanning(false);
        }
      }
    });

    window.api.app.getInfo().then(setAppInfo).catch(() => {});
    window.api.launcher.getRunning().then((running) => {
      const map = new Map<number, RunningGameState>();
      for (const r of running) map.set(r.gameId, r);
      setRunningGames(map);
    });

    const offState = window.api.launcher.onStateChanged((event) => {
      setRunningGames((prev) => {
        const next = new Map(prev);
        if (event.isRunning && event.phase !== 'stopped') {
          next.set(event.gameId, {
            gameId: event.gameId,
            phase: event.phase,
            startedAt: event.startedAt,
            pid: undefined,
          });
        } else {
          next.delete(event.gameId);
        }
        return next;
      });

      if (event.error) {
        pushToast('error', 'Game Launch Error', event.error);
      } else if (!event.isRunning && event.elapsedSeconds && event.elapsedSeconds > 0) {
        pushToast(
          'info',
          'Session Ended',
          `Recorded ${formatPlaytime(event.elapsedSeconds)} of playtime.`
        );
      }
    });

    const offUpdated = window.api.launcher.onGameUpdated((updatedGame) => {
      setGames((prev) => prev.map((g) => (g.id === updatedGame.id ? updatedGame : g)));
      setActivityRefreshToken((n) => n + 1);
      void loadProgression();
    });

    const offUnlocked = window.api.progression.onUnlocked((events) => {
      void loadProgression();
      for (const evt of events) {
        pushToast('success', evt.title, evt.subtitle);
      }
    });

    const offFullscreen = window.api.window.onFullscreenChanged((val) => {
      setIsFullscreen(val);
    });

    const offOverlay = window.api.overlay.onEnabledChanged((enabled) => {
      setOverlayEnabled(enabled);
    });

    const offSwitch = window.api.window.onSwitchWorkspace((target) => {
      if (target === 'games') {
        setWorkspaceView({ kind: 'library' });
      } else {
        handleOpenPlugin(target);
      }
    });

    const offOpenGame = window.api.window.onOpenGame((gameId) => {
      setWorkspaceView({ kind: 'game', gameId });
    });

    const offExternalDetected = window.api.launcher.onExternalGameDetected((game) => {
      pushToast(
        'success',
        `Auto-Tracking ${game.name}`,
        'Detected external game launch — playtime & session recording started.'
      );
    });

    const offAutoTrack = window.api.settings.onAutoTrackChanged((settings) => {
      setAutoTrackSettings(settings);
    });

    const offVoice = window.api.settings.onVoiceTriggered((action) => {
      pushToast(
        'info',
        action === 'enter_game_mode' ? 'Voice: Game Mode Activated' : 'Voice: Exited Game Mode',
        action === 'enter_game_mode'
          ? 'Heard "Game Mode" — switched to fullscreen with Quick Hub ready.'
          : 'Returned to standard window.'
      );
    });

    // Poll Windows Global Media Session for live Now Playing display in TopNavBar
    let cancelled = false;
    const pollNowPlaying = async () => {
      if (document.hidden || cancelled) return;
      try {
        const info = await window.api.media.getNowPlaying();
        if (!cancelled) setNowPlaying(info);
      } catch {
        // Ignore transient polling error
      }
    };
    void pollNowPlaying();
    const mediaTimer = window.setInterval(pollNowPlaying, 4000);

    return () => {
      cancelled = true;
      window.clearInterval(mediaTimer);
      offState();
      offUpdated();
      offUnlocked();
      offFullscreen();
      offOverlay();
      offSwitch();
      offOpenGame();
      offExternalDetected();
      offAutoTrack();
      offVoice();
    };
  }, [loadGames, loadPlugins, loadProgression, pushToast, handleOpenPlugin]);

  const runningGameIds = useMemo(() => new Set(runningGames.keys()), [runningGames]);

  const activeRunningPair = useMemo(() => {
    for (const [gameId, state] of runningGames.entries()) {
      const found = games.find((g) => g.id === gameId);
      if (found) return { game: found, state };
    }
    return null;
  }, [runningGames, games]);

  const selectedGame = useMemo(() => {
    if (workspaceView.kind !== 'game') return null;
    return games.find((g) => g.id === workspaceView.gameId) ?? null;
  }, [games, workspaceView]);

  const activePluginId: PluginId | null =
    workspaceView.kind === 'plugin' ? workspaceView.pluginId : null;

  const isGamesView =
    workspaceView.kind === 'library' ||
    workspaceView.kind === 'game' ||
    workspaceView.kind === 'activity' ||
    workspaceView.kind === 'replay' ||
    workspaceView.kind === 'ranks';

  const handleTogglePluginEnabled = async (id: PluginId, enabled: boolean) => {
    const updated = await window.api.plugins.setEnabled(id, enabled);
    await loadPlugins();
    if (!enabled) {
      setMountedPluginIds((prev) => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
      if (workspaceView.kind === 'plugin' && workspaceView.pluginId === id) {
        setWorkspaceView({ kind: 'plugins' });
      }
      pushToast('info', `${updated.name} Disabled`, 'Plugin session unloaded.');
    } else {
      pushToast('success', `${updated.name} Enabled`, 'Available in the top switcher bar.');
    }
  };

  const handleClearPluginSession = async (id: PluginId) => {
    await window.api.plugins.clearSession(id);
    setMountedPluginIds((prev) => {
      const next = new Set(prev);
      next.delete(id);
      return next;
    });
    if (workspaceView.kind === 'plugin' && workspaceView.pluginId === id) {
      setWorkspaceView({ kind: 'plugins' });
    }
    const plugin = plugins.find((p) => p.id === id);
    pushToast('info', `${plugin?.name ?? id} Session Cleared`, 'Sign in again next time you open it.');
  };

  const handleOpenSpotifyDesktop = async () => {
    const res = await window.api.spotify.openDesktop();
    if (!res.success) {
      pushToast('error', 'Spotify Desktop Not Found', res.error);
    }
  };

  const handleOpenDiscordDesktop = async () => {
    const res = await window.api.discord.openDesktop();
    if (!res.success) {
      pushToast('error', 'Discord Desktop Not Found', res.error);
    }
  };

  const handleToggleFullscreen = async () => {
    const next = await window.api.window.toggleFullscreen();
    setIsFullscreen(next);
  };

  const handleToggleOverlay = async () => {
    const next = await window.api.overlay.toggleEnabled();
    setOverlayEnabled(next);
    pushToast(
      'info',
      next ? 'Quick Hub Enabled for Game Mode' : 'Quick Hub Disabled',
      next
        ? 'Floats over games, Spotify & Discord while in Game Mode — closes automatically when you exit Game Mode.'
        : 'Quick Hub will stay hidden even in Game Mode.'
    );
  };

  const handleMediaCommand = async (cmd: MediaCommand) => {
    const res = await window.api.media.control(cmd);
    if (!res.success) {
      pushToast('error', 'Media Control Error', res.error);
      return;
    }
    window.setTimeout(() => {
      window.api.media.getNowPlaying().then(setNowPlaying).catch(() => {});
    }, 350);
  };

  const handleSaveGame = async (data: CreateGameInput | UpdateGameInput, editingId?: number) => {
    if (editingId !== undefined) {
      const updated = await window.api.games.update(editingId, data as UpdateGameInput);
      await loadGames();
      pushToast('success', 'Game Updated', `"${updated.name}" settings saved.`);
    } else {
      const created = await window.api.games.create(data as CreateGameInput);
      await loadGames();
      setWorkspaceView({ kind: 'game', gameId: created.id });
      pushToast('success', 'Game Added', `"${created.name}" is now in your library.`);
    }
  };

  const handleUpdateProfile = async (patch: Partial<GamerProfileSettings>) => {
    const updated = await window.api.progression.updateProfile(patch);
    setProgression(updated);
    pushToast('success', 'Profile Updated', 'Your competitive profile customization was saved.');
  };

  const handleToggleFavorite = async (gameId: number) => {
    try {
      const updated = await window.api.games.toggleFavorite(gameId);
      setGames((prev) => prev.map((g) => (g.id === updated.id ? updated : g)));
      void loadProgression();
    } catch (err) {
      pushToast('error', 'Error', err instanceof Error ? err.message : 'Failed to update favorite.');
    }
  };

  const handlePlayGame = async (gameId: number) => {
    const game = games.find((g) => g.id === gameId);
    const result = await window.api.launcher.launch(gameId);
    if (!result.success) {
      pushToast('error', 'Launch Failed', result.error || 'Could not start executable.');
    } else if (game) {
      const viaStore = game.launch_uri?.startsWith('com.epicgames.launcher://')
        ? 'via Epic Games Launcher'
        : game.launch_uri?.startsWith('steam://')
        ? 'via Steam'
        : 'directly';
      pushToast(
        'success',
        `Launching ${game.name}`,
        `Starting ${viaStore} — playtime tracking is active.`
      );
    }
  };

  const handleDeleteGame = async (game: Game) => {
    try {
      await window.api.games.delete(game.id);
      if (workspaceView.kind === 'game' && workspaceView.gameId === game.id) {
        setWorkspaceView({ kind: 'library' });
      }
      await loadGames();
      pushToast('info', 'Game Removed', `"${game.name}" was removed from your library.`);
    } catch (err) {
      pushToast('error', 'Delete Failed', err instanceof Error ? err.message : undefined);
    }
  };

  const handleOpenVault = async () => {
    if (!appInfo?.userDataPath) return;
    const res = await window.api.shell.openPath(appInfo.userDataPath);
    if (!res.success) {
      pushToast('error', 'Could Not Open Data Folder', res.error);
    }
  };

  const handlePluginOpenExternal = async () => {
    if (!activePluginId) return;
    const plugin = plugins.find((p) => p.id === activePluginId);
    const url = pluginHostRef.current?.getUrl(activePluginId) || plugin?.url;
    if (url) {
      await window.api.shell.openExternal(url);
    }
  };

  // Silent background PS4 / Gamepad navigation (zero permanent UI clutter)
  const sectionOrder = useMemo<ActiveWorkspaceView[]>(() => {
    const items: ActiveWorkspaceView[] = [
      { kind: 'library' },
      { kind: 'activity' },
      { kind: 'replay' },
      { kind: 'ranks' },
    ];
    for (const p of plugins) {
      if (p.enabled) items.push({ kind: 'plugin', pluginId: p.id });
    }
    items.push({ kind: 'plugins' });
    return items;
  }, [plugins]);

  const cycleWorkspaceSection = useCallback(
    (delta: 1 | -1) => {
      const idx = sectionOrder.findIndex((v) => {
        if (v.kind === 'plugin' && workspaceView.kind === 'plugin') {
          return v.pluginId === workspaceView.pluginId;
        }
        if (v.kind === 'library' && workspaceView.kind === 'game') return true;
        return v.kind === workspaceView.kind;
      });
      const currentIdx = idx === -1 ? 0 : idx;
      const next = sectionOrder[(currentIdx + delta + sectionOrder.length) % sectionOrder.length];
      if (next.kind === 'plugin') {
        handleOpenPlugin(next.pluginId);
      } else {
        setWorkspaceView(next);
      }
    },
    [sectionOrder, workspaceView, handleOpenPlugin]
  );

  useGamepadNavigation({
    onBack: () => {
      if (surpriseModalOpen) {
        setSurpriseModalOpen(false);
      } else if (gameModalOpen) {
        setGameModalOpen(false);
        setEditingGame(null);
      } else if (scanModalOpen) {
        setScanModalOpen(false);
      } else if (workspaceView.kind !== 'library') {
        setWorkspaceView({ kind: 'library' });
      }
    },
    onPrevSection: () => cycleWorkspaceSection(-1),
    onNextSection: () => cycleWorkspaceSection(1),
    onToggleGameMode: () => {
      void handleToggleFullscreen();
    },
    onToggleQuickHub: () => {
      void handleToggleOverlay();
    },
    onQuickPlayGame: (gameId) => {
      void handlePlayGame(gameId);
    },
    onToggleFavoriteGame: (gameId) => {
      void handleToggleFavorite(gameId);
    },
  });

  return (
    <div className="h-screen w-screen flex flex-col bg-[#070a10] text-slate-100 overflow-hidden">
      {/* Unified Top Switcher Bar */}
      <TopNavBar
        workspaceView={workspaceView}
        plugins={plugins}
        mountedPluginIds={mountedPluginIds}
        runningGame={activeRunningPair?.game ?? null}
        runningState={activeRunningPair?.state}
        nowPlaying={nowPlaying}
        progression={progression}
        isFullscreen={isFullscreen}
        overlayEnabled={overlayEnabled}
        onSelectGames={() => setWorkspaceView({ kind: 'library' })}
        onOpenRanks={() => setWorkspaceView({ kind: 'ranks' })}
        onSelectPlugin={handleOpenPlugin}
        onOpenDiscordDesktop={handleOpenDiscordDesktop}
        onOpenSpotifyDesktop={handleOpenSpotifyDesktop}
        onOpenPlugins={() => setWorkspaceView({ kind: 'plugins' })}
        onSelectRunningGame={(gameId) => setWorkspaceView({ kind: 'game', gameId })}
        onToggleFullscreen={handleToggleFullscreen}
        onToggleOverlay={handleToggleOverlay}
        onMediaCommand={handleMediaCommand}
        onPluginBack={() => activePluginId && pluginHostRef.current?.goBack(activePluginId)}
        onPluginForward={() => activePluginId && pluginHostRef.current?.goForward(activePluginId)}
        onPluginReload={() => activePluginId && pluginHostRef.current?.reload(activePluginId)}
        onPluginOpenExternal={handlePluginOpenExternal}
      />

      {/* Full-Viewport Workspace Canvas (100% Width for Games, Discord, Spotify, or Plugins) */}
      <div className="flex-1 min-h-0 relative overflow-hidden bg-[#070a10]">
        {/* Games & Plugins Layer */}
        <div
          className={`absolute inset-0 flex overflow-hidden transition-all duration-200 ease-out ${
            activePluginId
              ? 'opacity-0 scale-[0.985] pointer-events-none z-0'
              : 'opacity-100 scale-100 pointer-events-auto z-20'
          }`}
        >
          {isGamesView && (
            <Sidebar
              games={games}
              activeFilter={activeFilter}
              selectedGameId={selectedGame?.id ?? null}
              isActivityView={workspaceView.kind === 'activity'}
              isReplayView={workspaceView.kind === 'replay'}
              isRanksView={workspaceView.kind === 'ranks'}
              runningGameIds={runningGameIds}
              appInfo={appInfo}
              progression={progression}
              onSelectFilter={(filter) => {
                setActiveFilter(filter);
                setWorkspaceView({ kind: 'library' });
              }}
              onSelectGame={(id) => setWorkspaceView({ kind: 'game', gameId: id })}
              onOpenActivity={() => setWorkspaceView({ kind: 'activity' })}
              onOpenReplay={() => {
                setReplayPeriod('week');
                setWorkspaceView({ kind: 'replay' });
              }}
              onOpenRanks={() => setWorkspaceView({ kind: 'ranks' })}
              onScanGames={() => setScanModalOpen(true)}
              onAddGame={() => {
                setEditingGame(null);
                setGameModalOpen(true);
              }}
              onOpenVault={handleOpenVault}
            />
          )}

          <main className="flex-1 min-w-0 h-full overflow-hidden relative bg-[#070a10]">
            <AnimatePresence mode="wait">
              {workspaceView.kind === 'plugins' ? (
                <motion.div
                  key="plugins-page"
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                  className="h-full w-full"
                >
                  <PluginsPage
                    plugins={plugins}
                    mountedPluginIds={mountedPluginIds}
                    onTogglePlugin={handleTogglePluginEnabled}
                    onOpenPlugin={handleOpenPlugin}
                    onOpenDiscordDesktop={handleOpenDiscordDesktop}
                    onOpenSpotifyDesktop={handleOpenSpotifyDesktop}
                    onClearSession={handleClearPluginSession}
                  />
                </motion.div>
              ) : workspaceView.kind === 'ranks' ? (
                <motion.div
                  key="ranks-page"
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                  className="h-full w-full"
                >
                  <RanksPage
                    progression={progression}
                    onUpdateProfile={handleUpdateProfile}
                  />
                </motion.div>
              ) : workspaceView.kind === 'replay' ? (
                <motion.div
                  key="replay-page"
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                  className="h-full w-full"
                >
                  <ReplayPage
                    initialPeriod={replayPeriod}
                    progression={progression}
                    refreshToken={activityRefreshToken}
                    onBack={() => setWorkspaceView({ kind: 'library' })}
                    onSelectGame={(id) => setWorkspaceView({ kind: 'game', gameId: id })}
                    onOpenRanks={() => setWorkspaceView({ kind: 'ranks' })}
                    onNotify={pushToast}
                  />
                </motion.div>
              ) : workspaceView.kind === 'activity' ? (
                <motion.div
                  key="activity-page"
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                  className="h-full w-full"
                >
                  <ActivityPage
                    refreshToken={activityRefreshToken}
                    autoTrackEnabled={autoTrackSettings.detectExternalGames}
                    onSelectGame={(id) => setWorkspaceView({ kind: 'game', gameId: id })}
                    onOpenSettings={() => setWorkspaceView({ kind: 'plugins' })}
                  />
                </motion.div>
              ) : selectedGame ? (
                <motion.div
                  key={`detail-${selectedGame.id}`}
                  initial={{ opacity: 0, x: 24 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -16 }}
                  transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                  className="h-full w-full"
                >
                  <GameDetailPage
                    game={selectedGame}
                    runningState={runningGames.get(selectedGame.id)}
                    onBack={() => setWorkspaceView({ kind: 'library' })}
                    onPlay={handlePlayGame}
                    onEditGame={(g) => {
                      setEditingGame(g);
                      setGameModalOpen(true);
                    }}
                    onDeleteGame={handleDeleteGame}
                    onToggleFavorite={handleToggleFavorite}
                    onNotify={pushToast}
                  />
                </motion.div>
              ) : (
                <motion.div
                  key={`library-${activeFilter}`}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                  className="h-full w-full"
                >
                  <LibraryPage
                    games={games}
                    activeFilter={activeFilter}
                    runningGameIds={runningGameIds}
                    autoScanning={autoScanning}
                    weeklyReplay={weeklyReplay}
                    progression={progression}
                    onSelectGame={(id) => setWorkspaceView({ kind: 'game', gameId: id })}
                    onPlayGame={handlePlayGame}
                    onToggleFavorite={handleToggleFavorite}
                    onScanGames={() => setScanModalOpen(true)}
                    onAddGame={() => {
                      setEditingGame(null);
                      setGameModalOpen(true);
                    }}
                    onOpenSurpriseMe={() => setSurpriseModalOpen(true)}
                    onOpenReplay={(p = 'week') => {
                      setReplayPeriod(p);
                      setWorkspaceView({ kind: 'replay' });
                    }}
                  />
                </motion.div>
              )}
            </AnimatePresence>
          </main>
        </div>

        {/* Full-Screen Keep-Alive Discord & YT Music Layers */}
        <PluginWebviewHost
          ref={pluginHostRef}
          plugins={plugins}
          mountedPluginIds={mountedPluginIds}
          activePluginId={activePluginId}
        />
      </div>

      {/* Modals */}
      <GameModal
        open={gameModalOpen}
        editingGame={editingGame}
        onClose={() => {
          setGameModalOpen(false);
          setEditingGame(null);
        }}
        onSave={handleSaveGame}
      />

      <ScanGamesModal
        open={scanModalOpen}
        onClose={() => setScanModalOpen(false)}
        onImported={async (count) => {
          await loadGames();
          if (count > 0) {
            pushToast(
              'success',
              `Imported ${count} ${count === 1 ? 'Game' : 'Games'}`,
              'Added directly to your local library.'
            );
          }
        }}
      />

      <SurpriseMeModal
        open={surpriseModalOpen}
        games={games}
        onClose={() => setSurpriseModalOpen(false)}
        onPlayGame={handlePlayGame}
        onSelectGame={(id) => setWorkspaceView({ kind: 'game', gameId: id })}
      />

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}

export default App;
