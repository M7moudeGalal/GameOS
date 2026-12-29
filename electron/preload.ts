import { contextBridge, ipcRenderer } from 'electron';
import type {
  ActivityDashboardData,
  ActivityRange,
  AutoSyncResult,
  AutoTrackSettings,
  CreateGameInput,
  DiscordEngineStatus,
  DiscoveredGame,
  Game,
  GamerProfileSettings,
  GameRunStateEvent,
  MediaCommand,
  NowPlayingInfo,
  PluginId,
  PluginState,
  ProgressionData,
  ProgressionUnlockEvent,
  ReplayData,
  ReplayPeriod,
  RunningGameState,
  SpotifyEngineStatus,
  UpdateGameInput,
} from './types';

const api = {
  games: {
    list: (): Promise<Game[]> => ipcRenderer.invoke('games:list'),
    get: (id: number): Promise<Game | null> => ipcRenderer.invoke('games:get', id),
    create: (input: CreateGameInput): Promise<Game> => ipcRenderer.invoke('games:create', input),
    update: (id: number, input: UpdateGameInput): Promise<Game> =>
      ipcRenderer.invoke('games:update', id, input),
    toggleFavorite: (id: number): Promise<Game> => ipcRenderer.invoke('games:toggleFavorite', id),
    fetchCover: (id: number, force?: boolean): Promise<Game | null> =>
      ipcRenderer.invoke('games:fetchCover', id, force),
    delete: (id: number): Promise<boolean> => ipcRenderer.invoke('games:delete', id),
  },
  launcher: {
    launch: (
      gameId: number
    ): Promise<{ success: boolean; startedAt?: number | null; error?: string }> =>
      ipcRenderer.invoke('launcher:launch', gameId),
    getRunning: (): Promise<RunningGameState[]> => ipcRenderer.invoke('launcher:running'),
    onStateChanged: (callback: (event: GameRunStateEvent) => void): (() => void) => {
      const handler = (_event: Electron.IpcRendererEvent, data: GameRunStateEvent) => callback(data);
      ipcRenderer.on('launcher:stateChanged', handler);
      return () => ipcRenderer.removeListener('launcher:stateChanged', handler);
    },
    onGameUpdated: (callback: (game: Game) => void): (() => void) => {
      const handler = (_event: Electron.IpcRendererEvent, data: Game) => callback(data);
      ipcRenderer.on('games:updated', handler);
      return () => ipcRenderer.removeListener('games:updated', handler);
    },
    onExternalGameDetected: (callback: (game: Game) => void): (() => void) => {
      const handler = (_event: Electron.IpcRendererEvent, data: Game) => callback(data);
      ipcRenderer.on('games:externalDetected', handler);
      return () => ipcRenderer.removeListener('games:externalDetected', handler);
    },
  },
  scanner: {
    scanAll: (extraFolders?: string[]): Promise<DiscoveredGame[]> =>
      ipcRenderer.invoke('scanner:scanAll', extraFolders),
    scanFolder: (folderPath: string): Promise<DiscoveredGame[]> =>
      ipcRenderer.invoke('scanner:scanFolder', folderPath),
    import: (items: DiscoveredGame[]): Promise<{ added: Game[]; skipped: number }> =>
      ipcRenderer.invoke('scanner:import', items),
    autoSync: (): Promise<AutoSyncResult> => ipcRenderer.invoke('scanner:autoSync'),
  },
  dialog: {
    selectExe: (): Promise<string | null> => ipcRenderer.invoke('dialog:selectExe'),
    selectImage: (): Promise<string | null> => ipcRenderer.invoke('dialog:selectImage'),
    selectFolder: (title?: string): Promise<string | null> =>
      ipcRenderer.invoke('dialog:selectFolder', title),
  },
  activity: {
    getDashboard: (range: ActivityRange = 'today'): Promise<ActivityDashboardData> =>
      ipcRenderer.invoke('activity:dashboard', range),
  },
  replay: {
    get: (period: ReplayPeriod = 'week'): Promise<ReplayData> =>
      ipcRenderer.invoke('replay:get', period),
    saveImage: (
      pngDataUrl: string,
      defaultFileName: string
    ): Promise<{ success: boolean; filePath?: string; canceled?: boolean; error?: string }> =>
      ipcRenderer.invoke('replay:saveImage', pngDataUrl, defaultFileName),
    copyImage: (pngDataUrl: string): Promise<{ success: boolean; error?: string }> =>
      ipcRenderer.invoke('replay:copyImage', pngDataUrl),
  },
  progression: {
    get: (): Promise<ProgressionData> => ipcRenderer.invoke('progression:get'),
    updateProfile: (patch: Partial<GamerProfileSettings>): Promise<ProgressionData> =>
      ipcRenderer.invoke('progression:updateProfile', patch),
    onUnlocked: (callback: (events: ProgressionUnlockEvent[]) => void): (() => void) => {
      const handler = (_event: Electron.IpcRendererEvent, data: ProgressionUnlockEvent[]) =>
        callback(data);
      ipcRenderer.on('progression:unlocked', handler);
      return () => ipcRenderer.removeListener('progression:unlocked', handler);
    },
  },
  settings: {
    getAutoTrack: (): Promise<AutoTrackSettings> => ipcRenderer.invoke('settings:getAutoTrack'),
    setAutoTrack: (patch: Partial<AutoTrackSettings>): Promise<AutoTrackSettings> =>
      ipcRenderer.invoke('settings:setAutoTrack', patch),
    getWatcherStatus: (): Promise<{ running: boolean; voiceActive: boolean }> =>
      ipcRenderer.invoke('settings:watcherStatus'),
    onAutoTrackChanged: (callback: (settings: AutoTrackSettings) => void): (() => void) => {
      const handler = (_event: Electron.IpcRendererEvent, data: AutoTrackSettings) =>
        callback(data);
      ipcRenderer.on('settings:autoTrackChanged', handler);
      return () => ipcRenderer.removeListener('settings:autoTrackChanged', handler);
    },
    onVoiceTriggered: (
      callback: (action: 'enter_game_mode' | 'exit_game_mode') => void
    ): (() => void) => {
      const handler = (
        _event: Electron.IpcRendererEvent,
        action: 'enter_game_mode' | 'exit_game_mode'
      ) => callback(action);
      ipcRenderer.on('voice:triggered', handler);
      return () => ipcRenderer.removeListener('voice:triggered', handler);
    },
  },
  plugins: {
    list: (): Promise<PluginState[]> => ipcRenderer.invoke('plugins:list'),
    setEnabled: (id: PluginId, enabled: boolean): Promise<PluginState> =>
      ipcRenderer.invoke('plugins:setEnabled', id, enabled),
    clearSession: (id: PluginId): Promise<{ success: boolean }> =>
      ipcRenderer.invoke('plugins:clearSession', id),
    getWidevineStatus: (): Promise<{ ready: boolean }> =>
      ipcRenderer.invoke('plugins:widevineStatus'),
  },
  media: {
    control: (command: MediaCommand): Promise<{ success: boolean; error?: string }> =>
      ipcRenderer.invoke('media:control', command),
    getNowPlaying: (): Promise<NowPlayingInfo> => ipcRenderer.invoke('media:nowPlaying'),
  },
  spotify: {
    getStatus: (): Promise<SpotifyEngineStatus> => ipcRenderer.invoke('spotify:status'),
    openDesktop: (): Promise<{ success: boolean; error?: string }> =>
      ipcRenderer.invoke('spotify:openDesktop'),
  },
  discord: {
    getStatus: (): Promise<DiscordEngineStatus> => ipcRenderer.invoke('discord:status'),
    openDesktop: (): Promise<{ success: boolean; error?: string }> =>
      ipcRenderer.invoke('discord:openDesktop'),
  },
  overlay: {
    isEnabled: (): Promise<boolean> => ipcRenderer.invoke('overlay:isEnabled'),
    toggleEnabled: (): Promise<boolean> => ipcRenderer.invoke('overlay:toggleEnabled'),
    setEnabled: (enabled: boolean): Promise<boolean> =>
      ipcRenderer.invoke('overlay:setEnabled', enabled),
    setExpanded: (expanded: boolean): void => ipcRenderer.send('overlay:setExpanded', expanded),
    startDrag: (): void => ipcRenderer.send('overlay:startDrag'),
    endDrag: (): void => ipcRenderer.send('overlay:endDrag'),
    triggerAction: (
      action:
        | 'resumeGame'
        | 'games'
        | 'discord'
        | 'spotify'
        | 'ytmusic'
        | 'playPause'
        | 'next'
        | 'previous'
    ): Promise<{ success: boolean; error?: string }> =>
      ipcRenderer.invoke('overlay:action', action),
    onEnabledChanged: (callback: (enabled: boolean) => void): (() => void) => {
      const handler = (_event: Electron.IpcRendererEvent, enabled: boolean) => callback(enabled);
      ipcRenderer.on('overlay:enabledChanged', handler);
      return () => ipcRenderer.removeListener('overlay:enabledChanged', handler);
    },
    onExpandedChanged: (callback: (expanded: boolean) => void): (() => void) => {
      const handler = (_event: Electron.IpcRendererEvent, expanded: boolean) => callback(expanded);
      ipcRenderer.on('overlay:expandedChanged', handler);
      return () => ipcRenderer.removeListener('overlay:expandedChanged', handler);
    },
  },
  window: {
    toggleFullscreen: (): Promise<boolean> => ipcRenderer.invoke('window:toggleFullscreen'),
    isFullscreen: (): Promise<boolean> => ipcRenderer.invoke('window:isFullscreen'),
    onFullscreenChanged: (callback: (isFullscreen: boolean) => void): (() => void) => {
      const handler = (_event: Electron.IpcRendererEvent, value: boolean) => callback(value);
      ipcRenderer.on('window:fullscreenChanged', handler);
      return () => ipcRenderer.removeListener('window:fullscreenChanged', handler);
    },
    onSwitchWorkspace: (
      callback: (target: 'games' | 'ytmusic') => void
    ): (() => void) => {
      const handler = (
        _event: Electron.IpcRendererEvent,
        target: 'games' | 'ytmusic'
      ) => callback(target);
      ipcRenderer.on('nav:switchWorkspace', handler);
      return () => ipcRenderer.removeListener('nav:switchWorkspace', handler);
    },
    onOpenGame: (callback: (gameId: number) => void): (() => void) => {
      const handler = (_event: Electron.IpcRendererEvent, gameId: number) => callback(gameId);
      ipcRenderer.on('nav:openGame', handler);
      return () => ipcRenderer.removeListener('nav:openGame', handler);
    },
  },
  shell: {
    openPath: (targetPath: string): Promise<{ success: boolean; error?: string }> =>
      ipcRenderer.invoke('shell:openPath', targetPath),
    openExternal: (url: string): Promise<{ success: boolean; error?: string }> =>
      ipcRenderer.invoke('shell:openExternal', url),
  },
  app: {
    getInfo: (): Promise<{
      userDataPath: string;
      dbPath: string;
      version: string;
    }> => ipcRenderer.invoke('app:info'),
  },
};

contextBridge.exposeInMainWorld('api', api);

export type ElectronApi = typeof api;
