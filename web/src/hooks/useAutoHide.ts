import { useCallback, useRef, useState } from "react";

/**
 * Auto-hide controller. Stays visible while "poked" (recent activity), while
 * hovered, or while pinned. Fades out after `timeout` ms of quiet otherwise.
 */
export function useAutoHide(timeout = 6000) {
  const [pinned, setPinned] = useState(false);
  const [visible, setVisible] = useState(true);
  const hovering = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const arm = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      if (!hovering.current) setVisible(false);
    }, timeout);
  }, [timeout]);

  /** Signal activity: show now and restart the hide countdown. */
  const poke = useCallback(() => {
    setVisible(true);
    arm();
  }, [arm]);

  const onEnter = useCallback(() => {
    hovering.current = true;
    setVisible(true);
    if (timer.current) clearTimeout(timer.current);
  }, []);

  const onLeave = useCallback(() => {
    hovering.current = false;
    arm();
  }, [arm]);

  const togglePin = useCallback(() => setPinned((p) => !p), []);

  return {
    visible: visible || pinned,
    pinned,
    togglePin,
    poke,
    show: () => setVisible(true),
    hoverProps: { onMouseEnter: onEnter, onMouseLeave: onLeave },
  };
}
