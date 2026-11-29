'use client';

import { useEffect, useState, type CSSProperties } from 'react';

type Phase = 'still' | 'typing' | 'burning' | 'gap';
const typeMs = 110;
const holdMs = 2600;
const gapMs = 450;
const staggerMs = 65;
const smokeMs = 950;

export default function TypeWord({ word }: { word: string }) {
  const [phase, setPhase] = useState<Phase>('still');
  const [count, setCount] = useState(0);

  useEffect(() => {
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    let timer: ReturnType<typeof setTimeout>;
    let typed = 0;

    function start() {
      clearTimeout(timer);
      if (motion.matches || !word.length) {
        setPhase('still');
        return;
      }
      typed = 0;
      setCount(0);
      setPhase('typing');
      timer = setTimeout(type, typeMs);
    }

    function type() {
      typed += 1;
      setCount(typed);
      timer = typed < word.length ? setTimeout(type, typeMs) : setTimeout(burn, holdMs);
    }

    function burn() {
      setPhase('burning');
      timer = setTimeout(() => {
        setPhase('gap');
        timer = setTimeout(start, gapMs);
      }, (word.length - 1) * staggerMs + smokeMs);
    }

    start();
    motion.addEventListener('change', start);
    return () => {
      clearTimeout(timer);
      motion.removeEventListener('change', start);
    };
  }, [word]);

  return (
    <span className="type-word" data-phase={phase}>
      <span className="sr-only">{word}</span>
      <span className="type-sizer" aria-hidden="true">{word}</span>
      <span className="type-ink" aria-hidden="true">
        <span className="type-text">{phase === 'typing' ? word.slice(0, count) : word}</span>
        {phase === 'typing' && <span className="type-caret" />}
      </span>
      {phase === 'burning' && (
        <span className="type-burn" aria-hidden="true" style={{ '--smoke-time': `${smokeMs}ms` } as CSSProperties}>
          {Array.from(word, (letter, i) => (
            <span
              key={i}
              className="type-ash"
              style={{
                '--ink-mix': `${100 - (i * 100) / Math.max(1, word.length - 1)}%`,
                '--delay': `${i * staggerMs}ms`,
              } as CSSProperties}
            >
              {letter}
            </span>
          ))}
        </span>
      )}
    </span>
  );
}
