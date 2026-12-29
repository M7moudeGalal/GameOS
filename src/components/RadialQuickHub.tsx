/*
 * From Uiverse.io by gamerx151 - https://uiverse.io/gamerx151/afraid-squid-26
 * MIT License, Copyright (c) Tsiangana (Tsiangana Zau), gamerx151
 */

import { Gamepad2, LayoutGrid, Play, SkipBack, SkipForward } from 'lucide-react';
import { useState } from 'react';
import { DiscordIcon, SpotifyIcon, YouTubeMusicIcon } from './PluginIcons';
import './RadialQuickHub.css';

export type RadialHubAction =
  | 'resumeGame'
  | 'games'
  | 'discord'
  | 'spotify'
  | 'ytmusic'
  | 'playPause'
  | 'next'
  | 'previous';

interface RadialQuickHubProps {
  open: boolean;
  dragging: boolean;
  onAction: (action: RadialHubAction) => void;
  onCorePointerDown: (e: React.PointerEvent<HTMLDivElement>) => void;
  onCorePointerUp: (e: React.PointerEvent<HTMLDivElement>) => void;
}

const BUTTONS: Array<{
  action: RadialHubAction;
  label: string;
  slotClass: string;
  renderIcon: () => React.ReactNode;
}> = [
  {
    action: 'resumeGame',
    label: 'Return to Game',
    slotClass: 'radial-hub-item-top',
    renderIcon: () => <Gamepad2 className="w-[16px] h-[16px]" />,
  },
  {
    action: 'playPause',
    label: 'Play / Pause',
    slotClass: 'radial-hub-item-tr',
    renderIcon: () => <Play className="w-[14px] h-[14px] fill-current" />,
  },
  {
    action: 'spotify',
    label: 'Spotify',
    slotClass: 'radial-hub-item-right',
    renderIcon: () => <SpotifyIcon className="w-[16px] h-[16px]" />,
  },
  {
    action: 'next',
    label: 'Next Track',
    slotClass: 'radial-hub-item-br',
    renderIcon: () => <SkipForward className="w-[14px] h-[14px]" />,
  },
  {
    action: 'games',
    label: 'GameOS Library',
    slotClass: 'radial-hub-item-bottom',
    renderIcon: () => <LayoutGrid className="w-[15px] h-[15px]" />,
  },
  {
    action: 'previous',
    label: 'Previous Track',
    slotClass: 'radial-hub-item-bl',
    renderIcon: () => <SkipBack className="w-[14px] h-[14px]" />,
  },
  {
    action: 'discord',
    label: 'Discord',
    slotClass: 'radial-hub-item-left',
    renderIcon: () => <DiscordIcon className="w-[16px] h-[16px]" />,
  },
  {
    action: 'ytmusic',
    label: 'YT Music',
    slotClass: 'radial-hub-item-tl',
    renderIcon: () => <YouTubeMusicIcon className="w-[16px] h-[16px]" />,
  },
];

export function RadialQuickHub({
  open,
  dragging,
  onAction,
  onCorePointerDown,
  onCorePointerUp,
}: RadialQuickHubProps) {
  const [hoveredLabel, setHoveredLabel] = useState<string | null>(null);

  return (
    <div className="radial-hub-stage">
      <div
        className={`radial-hub-wrapper ${open ? 'radial-hub-open' : ''} ${
          dragging ? 'radial-hub-dragging' : ''
        }`}
      >
        {/* Soft circular backdrop halo */}
        <span className="radial-hub-hit-zone" aria-hidden="true" />

        {/* Center Core Orb (Hover to open • Hold & Drag to move anywhere) */}
        <div
          className="radial-hub-container"
          onPointerDown={onCorePointerDown}
          onPointerUp={onCorePointerUp}
          onPointerCancel={onCorePointerUp}
          onMouseEnter={() => setHoveredLabel(null)}
          title="Hold & drag to move anywhere • Hover to open (Ctrl+Q)"
        >
          <span className="radial-hub-core">
            <svg
              viewBox="0 0 16 16"
              height="16"
              width="16"
              xmlns="http://www.w3.org/2000/svg"
              aria-hidden="true"
            >
              <path d="M15.964.686a.5.5 0 0 0-.65-.65L.767 5.855H.766l-.452.18a.5.5 0 0 0-.082.887l.41.26.001.002 4.995 3.178 3.178 4.995.002.002.26.41a.5.5 0 0 0 .886-.083zm-1.833 1.89L6.637 10.07l-.215-.338a.5.5 0 0 0-.154-.154l-.338-.215 7.494-7.494 1.178-.471z" />
            </svg>
          </span>
        </div>

        {/* 8 Exact Symmetric Radial Action Buttons */}
        {BUTTONS.map((btn) => (
          <button
            key={btn.action}
            type="button"
            className={`radial-hub-item ${btn.slotClass}`}
            onMouseEnter={() => setHoveredLabel(btn.label)}
            onMouseLeave={() => setHoveredLabel(null)}
            onMouseDown={(e) => {
              // Trigger immediately on mouse down so actions feel instant and never miss
              if (e.button !== 0) return;
              e.stopPropagation();
              e.preventDefault();
              onAction(btn.action);
            }}
            aria-label={btn.label}
          >
            {btn.renderIcon()}
          </button>
        ))}
      </div>

      {/* Live Action Caption */}
      {open && !dragging && hoveredLabel && (
        <div className="radial-hub-caption">{hoveredLabel}</div>
      )}
    </div>
  );
}
