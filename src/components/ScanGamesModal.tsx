import { AnimatePresence, motion } from 'framer-motion';
import {
  Check,
  CheckSquare,
  FolderSearch,
  Loader2,
  Radar,
  RefreshCw,
  Square,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import type { DiscoveredGame, GameSource } from '../types';

interface ScanGamesModalProps {
  open: boolean;
  onClose: () => void;
  onImported: (count: number) => Promise<void>;
}

const SOURCE_BADGES: Record<GameSource, { label: string; cls: string }> = {
  steam: { label: 'Steam', cls: 'bg-sky-500/15 text-sky-300 border-sky-500/30' },
  epic: { label: 'Epic', cls: 'bg-amber-500/15 text-amber-300 border-amber-500/30' },
  gog: { label: 'GOG', cls: 'bg-purple-500/15 text-purple-300 border-purple-500/30' },
  folder: { label: 'PC Drive', cls: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30' },
  custom: { label: 'Custom Folder', cls: 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30' },
};

export function ScanGamesModal({ open, onClose, onImported }: ScanGamesModalProps) {
  const [scanning, setScanning] = useState(false);
  const [importing, setImporting] = useState(false);
  const [discovered, setDiscovered] = useState<DiscoveredGame[]>([]);
  const [selectedKeys, setSelectedKeys] = useState<Set<string>>(new Set());
  const [customFolders, setCustomFolders] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);

  const runScan = async (folders: string[] = customFolders) => {
    setScanning(true);
    setError(null);
    try {
      const results = await window.api.scanner.scanAll(folders);
      setDiscovered(results);
      // Pre-select all newly discovered games
      const nextSelected = new Set<string>();
      for (const g of results) {
        if (!g.alreadyAdded) {
          nextSelected.add(g.exe_path.toLowerCase());
        }
      }
      setSelectedKeys(nextSelected);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to scan for games.');
    } finally {
      setScanning(false);
    }
  };

  useEffect(() => {
    if (!open) return;
    runScan(customFolders);
  }, [open]);

  const newGames = discovered.filter((g) => !g.alreadyAdded);
  const selectedNewCount = newGames.filter((g) => selectedKeys.has(g.exe_path.toLowerCase())).length;

  const toggleItem = (exePath: string) => {
    const key = exePath.toLowerCase();
    setSelectedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const toggleAllNew = () => {
    if (selectedNewCount === newGames.length) {
      setSelectedKeys(new Set());
    } else {
      setSelectedKeys(new Set(newGames.map((g) => g.exe_path.toLowerCase())));
    }
  };

  const handleAddCustomFolder = async () => {
    const folder = await window.api.dialog.selectFolder('Select Folder Containing Your Games');
    if (!folder) return;
    const nextFolders = customFolders.includes(folder)
      ? customFolders
      : [...customFolders, folder];
    setCustomFolders(nextFolders);
    await runScan(nextFolders);
  };

  const handleImportSelected = async () => {
    const toImport = newGames.filter((g) => selectedKeys.has(g.exe_path.toLowerCase()));
    if (toImport.length === 0) return;

    setImporting(true);
    setError(null);
    try {
      const result = await window.api.scanner.import(toImport);
      await onImported(result.added.length);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to import selected games.');
    } finally {
      setImporting(false);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-md p-4"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.93, y: 16 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 10 }}
            transition={{ type: 'spring', stiffness: 400, damping: 30 }}
            className="w-full max-w-2xl rounded-2xl border border-slate-800 bg-[#121722] shadow-2xl overflow-hidden flex flex-col max-h-[88vh]"
          >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800/80">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-cyan-500/15 text-cyan-400">
              <Radar className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-white">Auto-Detect PC Games</h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Scans Steam, Epic Games, GOG, common drive game folders, and custom directories.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-white p-1.5 rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Action Toolbar */}
        <div className="px-6 py-3 bg-[#0e131d] border-b border-slate-800/70 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleAddCustomFolder}
              disabled={scanning || importing}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-500/15 hover:bg-indigo-500/25 border border-indigo-500/30 text-indigo-300 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
            >
              <FolderSearch className="w-3.5 h-3.5" />
              <span>Scan Custom Folder</span>
            </button>

            <button
              type="button"
              onClick={() => runScan(customFolders)}
              disabled={scanning || importing}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium transition-colors cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${scanning ? 'animate-spin' : ''}`} />
              <span>Re-scan</span>
            </button>
          </div>

          {newGames.length > 0 && !scanning && (
            <button
              type="button"
              onClick={toggleAllNew}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-300 hover:text-white cursor-pointer"
            >
              {selectedNewCount === newGames.length ? (
                <CheckSquare className="w-4 h-4 text-cyan-400" />
              ) : (
                <Square className="w-4 h-4 text-slate-500" />
              )}
              <span>
                {selectedNewCount === newGames.length ? 'Deselect All' : 'Select All New'} (
                {selectedNewCount}/{newGames.length})
              </span>
            </button>
          )}
        </div>

        {/* Custom Folders Chips */}
        {customFolders.length > 0 && (
          <div className="px-6 py-2 bg-[#0b0e14] border-b border-slate-800/60 flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] text-slate-500 mr-1">Extra folders:</span>
            {customFolders.map((folder) => (
              <span
                key={folder}
                className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-slate-800/90 text-[11px] font-mono text-slate-300"
              >
                <span className="max-w-[220px] truncate">{folder}</span>
                <button
                  type="button"
                  onClick={() => {
                    const next = customFolders.filter((f) => f !== folder);
                    setCustomFolders(next);
                    runScan(next);
                  }}
                  className="text-slate-400 hover:text-rose-400 cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            ))}
          </div>
        )}

        {/* Body / Discovered List */}
        <div className="flex-1 overflow-y-auto p-6">
          {error && (
            <div className="mb-4 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-sm text-rose-300">
              {error}
            </div>
          )}

          {scanning ? (
            <div className="py-14 flex flex-col items-center justify-center text-center">
              <Loader2 className="w-8 h-8 text-cyan-400 animate-spin mb-3" />
              <p className="text-sm font-semibold text-slate-200">Scanning your PC for games...</p>
              <p className="text-xs text-slate-500 mt-1">
                Checking Steam, Epic Games, GOG, and local drive game folders
              </p>
            </div>
          ) : discovered.length === 0 ? (
            <div className="py-12 text-center max-w-sm mx-auto">
              <p className="text-sm font-semibold text-slate-200">No games found automatically</p>
              <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">
                If your games are stored in a custom directory (e.g. D:\MyGames), click{' '}
                <strong className="text-indigo-300">Scan Custom Folder</strong> above to detect all
                of them at once.
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              {discovered.map((game) => {
                const key = game.exe_path.toLowerCase();
                const checked = selectedKeys.has(key);
                const badge = SOURCE_BADGES[game.source];

                return (
                  <div
                    key={key}
                    onClick={() => !game.alreadyAdded && toggleItem(game.exe_path)}
                    className={`flex items-center gap-3.5 rounded-xl border px-3.5 py-3 transition-all ${
                      game.alreadyAdded
                        ? 'border-slate-800/50 bg-slate-900/30 opacity-60 cursor-default'
                        : checked
                        ? 'border-cyan-500/45 bg-cyan-950/20 cursor-pointer'
                        : 'border-slate-800/80 bg-[#0b0e14] hover:border-slate-700 cursor-pointer'
                    }`}
                  >
                    <div className="shrink-0">
                      {game.alreadyAdded ? (
                        <div className="w-5 h-5 rounded-md bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center text-emerald-400">
                          <Check className="w-3.5 h-3.5" />
                        </div>
                      ) : checked ? (
                        <CheckSquare className="w-5 h-5 text-cyan-400" />
                      ) : (
                        <Square className="w-5 h-5 text-slate-600" />
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-semibold text-slate-100 truncate">
                          {game.name}
                        </span>
                        <span
                          className={`text-[10px] font-semibold px-1.5 py-0.5 rounded border ${badge.cls}`}
                        >
                          {badge.label}
                        </span>
                        {game.alreadyAdded && (
                          <span className="text-[10px] font-medium text-emerald-400">
                            Already in Library
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] font-mono text-slate-500 truncate mt-0.5">
                        {game.exe_path}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between px-6 py-4 bg-[#0e121b] border-t border-slate-800/80">
          <p className="text-xs text-slate-400">
            Found <strong className="text-slate-200">{discovered.length}</strong> games (
            <strong className="text-cyan-300">{newGames.length}</strong> new)
          </p>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-sm font-medium text-slate-300 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
            >
              Close
            </button>
            <button
              type="button"
              onClick={handleImportSelected}
              disabled={scanning || importing || selectedNewCount === 0}
              className="px-5 py-2 rounded-xl text-sm font-semibold bg-gradient-to-r from-indigo-600 to-cyan-600 hover:from-indigo-500 hover:to-cyan-500 disabled:opacity-40 text-white shadow-lg shadow-indigo-600/20 transition-all cursor-pointer"
            >
              {importing
                ? 'Importing...'
                : selectedNewCount > 0
                ? `Import ${selectedNewCount} ${selectedNewCount === 1 ? 'Game' : 'Games'}`
                : 'Nothing to Import'}
            </button>
          </div>
        </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
