import { useEffect, useRef, useState } from 'react';
import { cn } from '../../utils/cn';

// Fades and lifts its content in the first time it scrolls into view.
// `delay` (ms) lets a row of items appear one after another.
export default function Reveal({ as: Tag = 'div', delay = 0, className, children, ...rest }) {
  const ref = useRef(null);
  const [shown, setShown] = useState(
    typeof IntersectionObserver === 'undefined' ||
      (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches),
  );

  useEffect(() => {
    if (shown || !ref.current) return undefined;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setShown(true);
          observer.disconnect();
        }
      },
      { threshold: 0.15, rootMargin: '0px 0px -8% 0px' },
    );
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, [shown]);

  return (
    <Tag
      ref={ref}
      style={{ '--reveal-delay': `${delay}ms` }}
      data-shown={shown}
      className={cn('reveal', className)}
      {...rest}
    >
      {children}
    </Tag>
  );
}
