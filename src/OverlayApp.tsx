import { useEffect, useRef, useState } from 'react';
import { RadialQuickHub, type RadialHubAction } from './components/RadialQuickHub';

export function OverlayApp() {
  const [open, setOpen] = useState(false);
  const [dragging, setDragging] = useState(false);

  const openRef = useRef(false);
  const draggingRef = useRef(false);
  const pointerDownOrigin = useRef<{ x: number; y: number } | null>(null);
  const closeTimerRef = useRef<number | null>(null);
  const justCollapsedAtRef = useRef<number>(0);

  const clearCloseTimer = () => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  };

  const requestExpand = (next: boolean) => {
    clearCloseTimer();
    if (!next) {
      justCollapsedAtRef.current = Date.now();
    }
    openRef.current = next;
    setOpen(next);
    window.api.overlay.setExpanded(next);
  };

  const stopDragging = () => {
    pointerDownOrigin.current = null;
    if (!draggingRef.current) return;
    draggingRef.current = false;
    setDragging(false);
    window.api.overlay.endDrag();
  };

  useEffect(() => {
    document.documentElement.style.background = 'transparent';
    document.body.style.background = 'transparent';
    const root = document.getElementById('root');
    if (root) root.style.background = 'transparent';

    const offExpanded = window.api.overlay.onExpandedChanged((expanded) => {
      openRef.current = expanded;
      setOpen(expanded);
    });

    const handleDocEnter = () => {
      clearCloseTimer();
      if (draggingRef.current) return;
      // Avoid instantly re-expanding for 280ms right after clicking an app switch button
      if (Date.now() - justCollapsedAtRef.current < 280) return;
      if (!openRef.current) {
        requestExpand(true);
      }
    };

    const handleDocLeave = () => {
      if (draggingRef.current) return;
      clearCloseTimer();
      closeTimerRef.current = window.setTimeout(() => {
        closeTimerRef.current = null;
        if (!draggingRef.current && openRef.current) {
          requestExpand(false);
        }
      }, 180);
    };

    const handlePointerMove = (e: PointerEvent) => {
      if (draggingRef.current) {
        if ((e.buttons & 1) === 0) {
          stopDragging();
        }
        return;
      }

      const origin = pointerDownOrigin.current;
      if (origin && (e.buttons & 1) === 1) {
        const dist = Math.hypot(e.screenX - origin.x, e.screenY - origin.y);
        if (dist > 4) {
          clearCloseTimer();
          draggingRef.current = true;
          setDragging(true);
          openRef.current = false;
          setOpen(false);
          window.api.overlay.startDrag();
        }
      }
    };

    const handlePointerUp = () => {
      stopDragging();
    };

    document.documentElement.addEventListener('mouseenter', handleDocEnter);
    document.documentElement.addEventListener('mouseleave', handleDocLeave);
    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('blur', handlePointerUp);

    return () => {
      offExpanded();
      clearCloseTimer();
      document.documentElement.removeEventListener('mouseenter', handleDocEnter);
      document.documentElement.removeEventListener('mouseleave', handleDocLeave);
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('blur', handlePointerUp);
    };
  }, []);

  const handleCorePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.preventDefault();
    clearCloseTimer();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore
    }
    pointerDownOrigin.current = { x: e.screenX, y: e.screenY };
  };

  const handleCorePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const wasDragging = draggingRef.current;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore
    }
    stopDragging();

    // Quick click on center orb toggles expanded/collapsed state
    if (!wasDragging) {
      requestExpand(!openRef.current);
    }
  };

  const handleAction = (action: RadialHubAction) => {
    if (action !== 'playPause' && action !== 'next' && action !== 'previous') {
      justCollapsedAtRef.current = Date.now();
    }
    void window.api.overlay.triggerAction(action);
  };

  return (
    <div className="w-screen h-screen bg-transparent overflow-hidden">
      <RadialQuickHub
        open={open}
        dragging={dragging}
        onAction={handleAction}
        onCorePointerDown={handleCorePointerDown}
        onCorePointerUp={handleCorePointerUp}
      />
    </div>
  );
}
