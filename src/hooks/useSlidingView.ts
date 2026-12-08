import { useState, useEffect, useCallback, useRef } from 'react';

export type SlideView = 'social' | 'commerce';

const STORAGE_KEY = 'facetoface_slide_view';

export function useSlidingView() {
  const [view, setView] = useState<SlideView>(() => {
    const stored = localStorage.getItem(STORAGE_KEY);
    return stored === 'commerce' ? 'commerce' : 'social';
  });
  const [translateX, setTranslateX] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const startXRef = useRef(0);
  const startTranslateRef = useRef(0);
  const containerWidthRef = useRef(0);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, view);
  }, [view]);

  const switchTo = useCallback((target: SlideView) => {
    setView(target);
    setTranslateX(0);
  }, []);

  const onPointerDown = useCallback((e: React.PointerEvent) => {
    startXRef.current = e.clientX;
    startTranslateRef.current = 0;
    setIsDragging(true);
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
  }, []);

  const onPointerMove = useCallback((e: React.PointerEvent) => {
    if (!isDragging) return;
    const delta = e.clientX - startXRef.current;
    const maxDrag = containerWidthRef.current * 0.4;
    const clamped = Math.max(-maxDrag, Math.min(maxDrag, delta));
    setTranslateX(clamped);
  }, [isDragging]);

  const onPointerUp = useCallback(() => {
    if (!isDragging) return;
    setIsDragging(false);
    const threshold = containerWidthRef.current * 0.15;
    if (view === 'social' && translateX < -threshold) {
      setView('commerce');
    } else if (view === 'commerce' && translateX > threshold) {
      setView('social');
    }
    setTranslateX(0);
  }, [isDragging, translateX, view]);

  const setContainerWidth = useCallback((width: number) => {
    containerWidthRef.current = width;
  }, []);

  return {
    view,
    switchTo,
    translateX,
    isDragging,
    onPointerDown,
    onPointerMove,
    onPointerUp,
    setContainerWidth,
  };
}
