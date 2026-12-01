"use client";

import { useRef } from 'react';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useGSAP } from '@gsap/react';

gsap.registerPlugin(ScrollTrigger, useGSAP);

export default function ScrollProgress() {
  const barRef = useRef(null);

  useGSAP(() => {
    if (!barRef.current) return;
    // matchMedia re-evaluates when the OS setting changes, so switching on
    // reduced motion mid-visit reverts the tween live (the CSS hides the bar then too).
    const media = gsap.matchMedia();
    media.add('(prefers-reduced-motion: no-preference)', () => {
      // Animate scaleX rather than width so the bar stays on the compositor;
      // the CSS sets transform-origin to the left edge so it grows left to right.
      gsap.fromTo(barRef.current, { scaleX: 0 }, {
      scaleX: 1,
      ease: 'none',
      // No trigger element, so this tracks the whole page: 0 at the top, 1 at the
      // maximum scroll. A small scrub lag smooths jumpy wheel input.
      scrollTrigger: { start: 'top top', end: 'max', scrub: 0.2 },
      });
    });
    // Kill the tween and its ScrollTrigger on unmount so no scroll listener lingers.
    return () => media.revert();
  }, { scope: barRef });

  return <div className="scroll-progress" aria-hidden="true"><div ref={barRef} className="scroll-progress-bar" /></div>;
}
