"use client";

import { useCallback, useMemo, useRef, useState, type ReactNode } from "react";

interface VirtualListProps<T> {
  items: readonly T[];
  itemHeight: number;
  maxHeight?: number;
  overscan?: number;
  getKey: (item: T, index: number) => string;
  renderItem: (item: T, index: number) => ReactNode;
  className?: string;
  emptyState?: ReactNode;
}

/**
 * Lightweight, zero-dependency virtualized scroll container for large lists
 * (6,400+ transfer market players, 198+ clubs, full season fixtures) on web.
 * Renders only visible rows + overscan so scrolling stays 60fps with minimal DOM nodes.
 */
export function VirtualList<T>({
  items,
  itemHeight,
  maxHeight = 560,
  overscan = 5,
  getKey,
  renderItem,
  className = "",
  emptyState,
}: VirtualListProps<T>) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [scrollTop, setScrollTop] = useState(0);

  const onScroll = useCallback(() => {
    if (containerRef.current) {
      setScrollTop(containerRef.current.scrollTop);
    }
  }, []);

  const totalHeight = items.length * itemHeight;
  const viewportHeight = Math.min(maxHeight, Math.max(itemHeight * 3, totalHeight));

  const { startIndex, endIndex } = useMemo(() => {
    const start = Math.max(0, Math.floor(scrollTop / itemHeight) - overscan);
    const visibleCount = Math.ceil(viewportHeight / itemHeight) + overscan * 2;
    const end = Math.min(items.length, start + visibleCount);
    return { startIndex: start, endIndex: end };
  }, [scrollTop, itemHeight, overscan, viewportHeight, items.length]);

  if (items.length === 0) {
    return <>{emptyState ?? null}</>;
  }

  const visibleSlice = items.slice(startIndex, endIndex);
  const offsetTop = startIndex * itemHeight;

  return (
    <div
      ref={containerRef}
      onScroll={onScroll}
      style={{ maxHeight: `${maxHeight}px`, overflowY: "auto" }}
      className={className}
    >
      <div style={{ height: `${totalHeight}px`, position: "relative" }}>
        <div
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            right: 0,
            transform: `translateY(${offsetTop}px)`,
          }}
        >
          {visibleSlice.map((item, idx) => {
            const realIndex = startIndex + idx;
            return (
              <div key={getKey(item, realIndex)} style={{ minHeight: `${itemHeight}px` }}>
                {renderItem(item, realIndex)}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
