import { AnimatePresence, motion } from 'framer-motion';
import { FolderOpen, Image as ImageIcon, Link2, Terminal, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { CreateGameInput, Game, UpdateGameInput } from '../types';
import { getBaseName, toLocalMediaUrl } from '../utils/format';

interface GameModalProps {
  open: boolean;
  editingGame: Game | null;
  onClose: () => void;
  onSave: (data: CreateGameInput | UpdateGameInput, editingId?: number) => Promise<void>;
}

export function GameModal({ open, editingGame, onClose, onSave }: GameModalProps) {
  const [name, setName] = useState('');
  const [exePath, setExePath] = useState('');
  const [launchArgs, setLaunchArgs] = useState('');
  const [launchUri, setLaunchUri] = useState('');
  const [coverPath, setCoverPath] = useState('');
  const [isFavorite, setIsFavorite] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    if (editingGame) {
      setName(editingGame.name);
      setExePath(editingGame.exe_path);
      setLaunchArgs(editingGame.launch_args);
      setLaunchUri(editingGame.launch_uri ?? '');
      setCoverPath(editingGame.cover_path);
      setIsFavorite(editingGame.is_favorite);
    } else {
      setName('');
      setExePath('');
      setLaunchArgs('');
      setLaunchUri('');
      setCoverPath('');
      setIsFavorite(false);
    }
    setError(null);
    setSaving(false);
  }, [open, editingGame]);

  const handleBrowseExe = async () => {
    const selected = await window.api.dialog.selectExe();
    if (selected) {
      setExePath(selected);
      if (!name.trim()) {
        setName(getBaseName(selected));
      }
    }
  };

  const handleBrowseCover = async () => {
    const selected = await window.api.dialog.selectImage();
    if (selected) setCoverPath(selected);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Please enter a game name.');
      return;
    }
    if (!exePath.trim()) {
      setError('Please select the game executable (.exe).');
      return;
    }

    setSaving(true);
    setError(null);
    try {
      await onSave(
        {
          name: name.trim(),
          exe_path: exePath.trim(),
          launch_args: launchArgs.trim(),
          launch_uri: launchUri.trim(),
          cover_path: coverPath.trim(),
          is_favorite: isFavorite,
        },
        editingGame?.id
      );
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save game.');
    } finally {
      setSaving(false);
    }
  };

  const previewUrl = toLocalMediaUrl(coverPath);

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
            className="w-full max-w-xl rounded-2xl border border-slate-800 bg-[#121722] shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
          >
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800/80">
          <div>
            <h2 className="text-lg font-bold text-white">
              {editingGame ? 'Edit Game Settings' : 'Add Game to Library'}
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Configure the executable path, launch options, and cover artwork.
            </p>
          </div>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-white p-1.5 rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4 overflow-y-auto">
          {error && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-sm text-rose-300">
              {error}
            </div>
          )}

          {/* Executable Path */}
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
              Executable Path (.exe) *
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={exePath}
                onChange={(e) => setExePath(e.target.value)}
                placeholder="C:\Games\MyGame\game.exe"
                className="flex-1 rounded-xl bg-[#0b0e14] border border-slate-800 px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-indigo-500"
              />
              <button
                type="button"
                onClick={handleBrowseExe}
                className="px-3.5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-sm font-medium flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
              >
                <FolderOpen className="w-4 h-4" />
                <span>Browse</span>
              </button>
            </div>
          </div>

          {/* Game Name */}
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
              Game Name *
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Cyberpunk 2077"
              className="w-full rounded-xl bg-[#0b0e14] border border-slate-800 px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-indigo-500"
            />
          </div>

          {/* Launch Arguments */}
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
              Launch Arguments (Optional)
            </label>
            <div className="relative">
              <Terminal className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={launchArgs}
                onChange={(e) => setLaunchArgs(e.target.value)}
                placeholder="-windowed -skipintro"
                className="w-full rounded-xl bg-[#0b0e14] border border-slate-800 pl-10 pr-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-indigo-500 font-mono"
              />
            </div>
          </div>

          {/* Store Launch URI */}
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
              Store Launch URI (Epic / Steam — Optional)
            </label>
            <div className="relative">
              <Link2 className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={launchUri}
                onChange={(e) => setLaunchUri(e.target.value)}
                placeholder="com.epicgames.launcher://apps/... or steam://rungameid/..."
                className="w-full rounded-xl bg-[#0b0e14] border border-slate-800 pl-10 pr-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-indigo-500 font-mono"
              />
            </div>
            <p className="text-[11px] text-slate-500 mt-1">
              Auto-filled for Epic &amp; Steam games so anti-cheat and store login work seamlessly. Clear to launch the .exe directly.
            </p>
          </div>

          {/* Cover Image */}
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
              Cover Image (Optional)
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={coverPath}
                onChange={(e) => setCoverPath(e.target.value)}
                placeholder="Select a local .png / .jpg / .webp cover image"
                className="flex-1 rounded-xl bg-[#0b0e14] border border-slate-800 px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-indigo-500"
              />
              <button
                type="button"
                onClick={handleBrowseCover}
                className="px-3.5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-sm font-medium flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
              >
                <ImageIcon className="w-4 h-4" />
                <span>Browse</span>
              </button>
            </div>
            {previewUrl && (
              <div className="mt-2.5 relative h-28 w-full rounded-xl overflow-hidden border border-slate-800 bg-slate-950">
                <img src={previewUrl} alt="Cover preview" className="w-full h-full object-cover" />
              </div>
            )}
          </div>

          {/* Favorite Checkbox */}
          <label className="flex items-center gap-2.5 pt-1 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={isFavorite}
              onChange={(e) => setIsFavorite(e.target.checked)}
              className="w-4 h-4 rounded border-slate-700 bg-slate-900 text-indigo-600 focus:ring-indigo-500"
            />
            <span className="text-sm text-slate-300">Pin this game to Favorites</span>
          </label>

          {/* Footer Actions */}
          <div className="flex items-center justify-end gap-2.5 pt-4 border-t border-slate-800/80">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-sm font-medium text-slate-300 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 rounded-xl text-sm font-semibold bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white shadow-lg shadow-indigo-600/20 transition-all cursor-pointer"
            >
              {saving ? 'Saving...' : editingGame ? 'Save Changes' : 'Add Game'}
            </button>
          </div>
        </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
