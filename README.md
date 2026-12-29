<div align="center">
  <img src="public/assets/brand/logo-full.png" alt="GameOS — Play • Track • Achieve" width="240" />

  # GameOS

  **All-in-One Windows Gaming Cockpit — Auto-Discover Games, Track Playtime, Climb Competitive Ranks & Share Your Replay.**

  [![Latest Release](https://img.shields.io/github/v/release/M7moudeGalal/GameOS?style=for-the-badge&color=6366f1&label=Download%20GameOS)](https://github.com/M7moudeGalal/GameOS/releases/latest)
  [![Platform](https://img.shields.io/badge/Platform-Windows%2010%20%2F%2011-22d3ee?style=for-the-badge)](https://github.com/M7moudeGalal/GameOS/releases/latest)
  [![Anti-Cheat Safe](https://img.shields.io/badge/Anti--Cheat-100%25%20Safe-10b981?style=for-the-badge)](#-anti-cheat-safety)

</div>

---

## Download & Install (Windows)

Head to the [**Releases Page**](https://github.com/M7moudeGalal/GameOS/releases/latest) and download:

- **`GameOS-Setup-1.0.0.exe`** *(Recommended)* — Full Windows installer with Desktop & Start Menu shortcuts, uninstaller, and automatic background game tracking.
- **`GameOS-Portable-1.0.0.exe`** — Zero-install standalone executable.

> Everything runs **100% locally** on your PC in SQLite (`%APPDATA%/game-mod-launcher/launcher.db`). No account sign-up, no telemetry, and zero cloud lock-in — your games, playtime, ranks, and sessions stay completely private on your machine.

---

## Key Features

### Automatic Game Discovery & HD Artwork
- Automatically scans **Steam**, **Epic Games** (including Fortnite & per-user installs), **GOG**, common drive game folders, and custom directories on startup.
- Automatically downloads and caches high-resolution cover art locally.

### Automatic Playtime Tracking & External Launch Detection
- Tracks exact playtime and individual session history whether you launch games from GameOS **or directly from Desktop, Steam, or Epic**.
- Includes a lightweight, zero-window **Background Watcher** that automatically wakes up GameOS and starts counting your session the moment any library game launches.
- Full **Playtime & Session Log** dashboard with Today / Last 7 Days / All-Time filters and daily charts.

### Competitive Ranks, Achievements & Locker
- **12 Playtime Ranks** (`Rookie` 0–49h → `Transcendent` 5,000+h) and **10 Collector Ranks** (`Starter` 1–4 games → `Infinite Collector` 200+ games).
- **16 Achievements** across First-Time, Playtime, Collection, and Challenges with live XP & Gamer Level progression.
- **7 Gaming Personalities** computed automatically from your real sessions (`Night Owl`, `Early Bird`, `Weekend Warrior`, `Marathon Gamer`, `Variety Gamer`, `Main Game Player`, `Casual Gamer`).
- **8 Unlockable Avatar Frames** (including animated esports rank frames), **4 Crowns**, and **4 Profile Banners**.

### Surprise Me (Game Roulette) & GameOS Replay
- **Surprise Me**: CS-style animated horizontal Game Roulette with smart weighting that highlights unplayed and dusty titles in your backlog.
- **GameOS Replay**: Weekly, Monthly, and Yearly gaming recaps with a **1200×675 HD Shareable Poster** — copy directly to clipboard for Discord (`Ctrl+V`) or save as PNG.

### Full-Screen Gaming Cockpit, Quick Hub, PS4 Controller & Offline Voice
- **Built-in App Switcher**: Instant switching between **Games (`Ctrl+1`)**, native **Discord Desktop (`Ctrl+2`)**, embedded **YouTube Music (`Ctrl+3`)**, and native **Spotify Desktop (`Ctrl+4`)**, plus live Windows media controls in the top bar.
- **Game Mode (`F11`) & Floating Radial Quick Hub (`Ctrl+Q`)**: Draggable quick switcher pinned cleanly over games while in Game Mode — zero DLL injection.
- **PS4 DualShock 4 Controller Support**: Works silently in the background over Bluetooth or USB (including raw Windows HID without DS4Windows) with zero UI clutter and automatic pause while playing a game.
- **Offline Voice Command**: Say **`"Game Mode"`** (or `"Open Game Mode"`) anytime to launch GameOS straight into Fullscreen Game Mode using Windows' built-in offline Speech Recognizer (100% local, zero internet).

---

## Anti-Cheat Safety

GameOS is **100% safe** with **Easy Anti-Cheat (Fortnite)**, **BattlEye**, **Vanguard**, and **VAC**:
- **Zero DLL injection**, **zero DirectX/Vulkan hooking**, and **zero game memory reading**.
- Process monitoring relies exclusively on standard Windows `tasklist` process names.
- Epic & Steam titles launch via their official store URIs (`com.epicgames.launcher://` and `steam://`).

---

## Controls & Shortcuts

| Shortcut / Input | Action |
|---|---|
| `Ctrl + 1` | Switch to Games Library |
| `Ctrl + 2` | Open / Focus Native Discord Desktop |
| `Ctrl + 3` | Switch to Built-in YouTube Music |
| `Ctrl + 4` | Open / Focus Native Spotify Desktop |
| `F11` / PS4 `Options` / Voice `"Game Mode"` | Toggle Fullscreen Game Mode |
| `Ctrl + Q` / PS4 `PS` or `Share` | Toggle Floating Quick Hub |
| PS4 `D-Pad` / `Left Stick` + `✕` / `○` | Navigate & Select / Back |
| PS4 `△` / `□` | Quick Play / Toggle Favorite |
| PS4 `L1` / `R1` | Switch Sections |

---

## Development

```bash
# Install dependencies
npm install

# Run in development mode (Vite + Electron)
npm run dev

# Typecheck & run automated test suite
npm run typecheck
npm test

# Build Windows Setup Installer & Portable Executable
npm run dist
```

---

## License

MIT License © 2026 [Mahmoud Mohammed Galal](https://github.com/M7moudeGalal)
