import { useEffect, useRef } from 'react';
import { readNormalizedGamepad, type NormalizedGamepadState } from '../utils/gamepadMapper';

export interface GamepadNavCallbacks {
  onBack: () => void;
  onPrevSection: () => void;
  onNextSection: () => void;
  onToggleGameMode: () => void;
  onToggleQuickHub: () => void;
  onQuickPlayGame: (gameId: number) => void;
  onToggleFavoriteGame: (gameId: number) => void;
}

type Direction = 'up' | 'down' | 'left' | 'right';

const FOCUSABLE_SELECTOR = [
  'button:not([disabled])',
  'select:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  '[role="switch"]:not([disabled])',
  '[data-game-card="true"]',
].join(',');

function isElementInteractable(el: HTMLElement): boolean {
  if (el.offsetParent === null && getComputedStyle(el).position !== 'fixed') return false;
  const style = getComputedStyle(el);
  if (style.visibility === 'hidden' || style.display === 'none' || style.pointerEvents === 'none') {
    return false;
  }
  const rect = el.getBoundingClientRect();
  if (rect.width < 6 || rect.height < 6) return false;

  // Skip elements inside hidden layers (e.g. pointer-events-none background views)
  let parent: HTMLElement | null = el.parentElement;
  while (parent) {
    const ps = getComputedStyle(parent);
    if (ps.pointerEvents === 'none' || ps.display === 'none' || ps.visibility === 'hidden') {
      return false;
    }
    if (Number(ps.opacity) === 0) return false;
    parent = parent.parentElement;
  }
  return true;
}

function getActiveFocusScope(): ParentNode {
  // If a modal overlay (z-50) is open, restrict controller focus cleanly inside it
  const overlays = Array.from(document.querySelectorAll<HTMLElement>('.fixed.inset-0.z-50'));
  if (overlays.length > 0) {
    return overlays[overlays.length - 1];
  }
  return document;
}

function getFocusableElements(): HTMLElement[] {
  const scope = getActiveFocusScope();
  const raw = Array.from(scope.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR));
  return raw.filter(isElementInteractable);
}

function findSpatialNeighbor(
  current: HTMLElement,
  candidates: HTMLElement[],
  dir: Direction
): HTMLElement | null {
  const curRect = current.getBoundingClientRect();
  const cx = curRect.left + curRect.width / 2;
  const cy = curRect.top + curRect.height / 2;

  let best: HTMLElement | null = null;
  let bestScore = Number.POSITIVE_INFINITY;

  for (const el of candidates) {
    if (el === current) continue;
    const r = el.getBoundingClientRect();
    const tx = r.left + r.width / 2;
    const ty = r.top + r.height / 2;
    const dx = tx - cx;
    const dy = ty - cy;

    let primary = 0;
    let secondary = 0;
    if (dir === 'right') {
      if (dx <= 6) continue;
      primary = dx;
      secondary = Math.abs(dy);
    } else if (dir === 'left') {
      if (dx >= -6) continue;
      primary = -dx;
      secondary = Math.abs(dy);
    } else if (dir === 'down') {
      if (dy <= 6) continue;
      primary = dy;
      secondary = Math.abs(dx);
    } else {
      if (dy >= -6) continue;
      primary = -dy;
      secondary = Math.abs(dx);
    }

    // Strongly prefer items aligned on the movement axis while still allowing natural jumps across panels
    const score = primary + secondary * 2.35;
    if (score < bestScore) {
      bestScore = score;
      best = el;
    }
  }

  return best;
}

function findScrollContainer(el: HTMLElement | null): HTMLElement | null {
  let node: HTMLElement | null = el;
  while (node) {
    const st = getComputedStyle(node);
    if (
      (st.overflowY === 'auto' || st.overflowY === 'scroll') &&
      node.scrollHeight > node.clientHeight + 20
    ) {
      return node;
    }
    node = node.parentElement;
  }
  const mainScrollable = document.querySelector<HTMLElement>('main .overflow-y-auto');
  return mainScrollable;
}

/**
 * Runs silently in the background to enable full PS4 DualShock 4 / standard controller
 * navigation across GameOS without adding any permanent UI clutter.
 * Automatically pauses when the window loses focus (e.g. while playing a game)
 * and hides the subtle focus outline immediately when the user moves the mouse.
 */
export function useGamepadNavigation(callbacks: GamepadNavCallbacks): void {
  const cbRef = useRef(callbacks);
  cbRef.current = callbacks;

  useEffect(() => {
    let rafId = 0;
    let focusedEl: HTMLElement | null = null;
    let prev: NormalizedGamepadState | null = null;
    let heldDir: Direction | null = null;
    let nextDirRepeatAt = 0;
    let lastFrameTs = performance.now();

    const clearFocusVisual = () => {
      if (focusedEl) {
        focusedEl.removeAttribute('data-gamepad-focus');
        focusedEl = null;
      }
      document.body.classList.remove('gamepad-nav-active');
    };

    const setFocusedElement = (el: HTMLElement | null) => {
      if (focusedEl && focusedEl !== el) {
        focusedEl.removeAttribute('data-gamepad-focus');
      }
      focusedEl = el;
      if (el) {
        document.body.classList.add('gamepad-nav-active');
        el.setAttribute('data-gamepad-focus', 'true');
        el.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'nearest' });
      }
    };

    const ensureValidFocus = (): HTMLElement | null => {
      const candidates = getFocusableElements();
      if (candidates.length === 0) {
        clearFocusVisual();
        return null;
      }
      if (focusedEl && candidates.includes(focusedEl)) {
        return focusedEl;
      }
      // Pick first game card if present, otherwise first interactive element in main content
      const preferred =
        candidates.find((c) => c.dataset.gameCard === 'true') ??
        candidates.find((c) => c.closest('main') !== null) ??
        candidates[0];
      setFocusedElement(preferred);
      return preferred;
    };

    const moveDirection = (dir: Direction) => {
      const candidates = getFocusableElements();
      if (candidates.length === 0) return;

      if (!focusedEl || !candidates.includes(focusedEl)) {
        ensureValidFocus();
        return;
      }

      const next = findSpatialNeighbor(focusedEl, candidates, dir);
      if (next) {
        setFocusedElement(next);
      }
    };

    const activateFocused = () => {
      const target = ensureValidFocus();
      if (!target) return;
      if (target instanceof HTMLSelectElement) {
        if (target.options.length > 0) {
          target.selectedIndex = (target.selectedIndex + 1) % target.options.length;
          target.dispatchEvent(new Event('change', { bubbles: true }));
        }
        return;
      }
      if (target instanceof HTMLInputElement && target.type === 'text') {
        target.focus();
        return;
      }
      target.click();
    };

    const handleMouseActivity = () => {
      if (document.body.classList.contains('gamepad-nav-active')) {
        clearFocusVisual();
      }
    };

    window.addEventListener('mousemove', handleMouseActivity, { passive: true });
    window.addEventListener('mousedown', handleMouseActivity, { passive: true });

    const tick = (now: number) => {
      const dt = Math.min(50, now - lastFrameTs);
      lastFrameTs = now;

      // Never intercept controller inputs while the user is inside a running game!
      if (document.hasFocus() && navigator.getGamepads) {
        const pads = navigator.getGamepads();
        let activePad: Gamepad | null = null;
        for (const p of pads) {
          if (p && p.connected) {
            activePad = p;
            break;
          }
        }

        if (activePad) {
          const state = readNormalizedGamepad(activePad);

          // 1. Directional navigation with smooth hold-to-repeat
          const curDir: Direction | null = state.up
            ? 'up'
            : state.down
            ? 'down'
            : state.left
            ? 'left'
            : state.right
            ? 'right'
            : null;

          if (curDir) {
            if (curDir !== heldDir) {
              heldDir = curDir;
              moveDirection(curDir);
              nextDirRepeatAt = now + 340;
            } else if (now >= nextDirRepeatAt) {
              moveDirection(curDir);
              nextDirRepeatAt = now + 135;
            }
          } else {
            heldDir = null;
          }

          // 2. Smooth right-stick vertical scrolling
          if (state.rightStickY !== 0) {
            const scroller = findScrollContainer(focusedEl);
            if (scroller) {
              scroller.scrollTop += state.rightStickY * dt * 0.72;
            }
          }

          // 3. Edge-triggered button actions
          const rising = (key: keyof NormalizedGamepadState) =>
            Boolean(state[key]) && !(prev && prev[key]);

          if (rising('cross')) {
            activateFocused();
          } else if (rising('circle')) {
            cbRef.current.onBack();
          } else if (rising('triangle')) {
            const cardId = focusedEl?.closest<HTMLElement>('[data-game-id]')?.dataset.gameId;
            if (cardId) {
              cbRef.current.onQuickPlayGame(Number(cardId));
            }
          } else if (rising('square')) {
            const cardId = focusedEl?.closest<HTMLElement>('[data-game-id]')?.dataset.gameId;
            if (cardId) {
              cbRef.current.onToggleFavoriteGame(Number(cardId));
            }
          } else if (rising('l1')) {
            cbRef.current.onPrevSection();
          } else if (rising('r1')) {
            cbRef.current.onNextSection();
          } else if (rising('options')) {
            cbRef.current.onToggleGameMode();
          } else if (rising('psOrShare')) {
            cbRef.current.onToggleQuickHub();
          }

          prev = state;
        } else {
          prev = null;
          heldDir = null;
        }
      } else {
        prev = null;
        heldDir = null;
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('mousemove', handleMouseActivity);
      window.removeEventListener('mousedown', handleMouseActivity);
      clearFocusVisual();
    };
  }, []);
}
