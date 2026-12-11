'use client';

import { useEffect } from 'react';

/** Adds one lightweight scroll system to every public page: reveal-on-scroll and subtle parallax. */
export default function ScrollEffects() {
  useEffect(() => {
    const root = document.documentElement;
    const revealSelector = 'section, .pg-section, .plan-grid, .link-grid, .card-grid, .op-footer, .legal';
    const revealTargets = Array.from(document.querySelectorAll<HTMLElement>(revealSelector));
    revealTargets.forEach(target => target.classList.add('scroll-reveal'));

    const revealVisible = () => {
      const viewportHeight = window.innerHeight;
      revealTargets.forEach(target => {
        const rect = target.getBoundingClientRect();
        if (rect.top < viewportHeight * .96 && rect.bottom > 0) target.classList.add('is-visible');
      });
    };

    const observer = typeof IntersectionObserver === 'undefined' ? null : new IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add('is-visible');
        observer?.unobserve(entry.target);
      });
    }, { threshold: 0.01, rootMargin: '0px 0px 4% 0px' });

    if (observer) revealTargets.forEach(target => observer.observe(target));
    else revealTargets.forEach(target => target.classList.add('is-visible'));

    let frame = 0;
    const updateScroll = () => {
      frame = 0;
      root.style.setProperty('--op-scroll-y', `${window.scrollY}px`);
      revealVisible();
    };
    const onScroll = () => {
      if (!frame) frame = window.requestAnimationFrame(updateScroll);
    };
    updateScroll();
    revealVisible();
    window.addEventListener('scroll', onScroll, { passive: true });

    return () => {
      observer?.disconnect();
      window.removeEventListener('scroll', onScroll);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, []);

  return null;
}
