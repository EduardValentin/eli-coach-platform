import { useLayoutEffect, useRef, useState } from "react";

type ScrollAxis = "horizontal" | "vertical";

function overflows(area: HTMLElement, axis: ScrollAxis) {
  return axis === "horizontal"
    ? area.scrollWidth > area.clientWidth
    : area.scrollHeight > area.clientHeight;
}

export function useOverflowingContent<Content extends HTMLElement>(
  axis: ScrollAxis,
) {
  const scrollArea = useRef<HTMLDivElement>(null);
  const content = useRef<Content>(null);
  const [isOverflowing, setIsOverflowing] = useState(false);

  useLayoutEffect(() => {
    const area = scrollArea.current;
    if (!area || !content.current) return;
    const measure = () => setIsOverflowing(overflows(area, axis));
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(area);
    observer.observe(content.current);

    return () => observer.disconnect();
  }, [axis]);

  return { scrollArea, content, isOverflowing };
}
