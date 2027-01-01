import { useEffect, useState } from "react";
/** Whether an element is near what is on screen (our useAssetMedia.tsx, only this part of it). */
export function useInViewport<T extends Element>() {
  const [element, setElement] = useState<T | null>(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    if (!element) return;
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting), { rootMargin: "160px" });
    observer.observe(element);
    return () => observer.disconnect();
  }, [element]);
  return [setElement, visible] as const;
}
