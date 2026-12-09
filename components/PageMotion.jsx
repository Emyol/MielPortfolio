"use client";
import { useRef } from 'react';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useGSAP } from '@gsap/react';
import { motionTiming } from '@/lib/motion';
gsap.registerPlugin(ScrollTrigger, useGSAP);

export default function PageMotion() {
  const anchor = useRef(null);
  // Remembers which elements have already played their entrance. gsap.matchMedia re-runs the
  // setup below whenever a query flips (resize, reduced-motion toggle), and without this the
  // `from` tweens would hide already-revealed content again. A WeakSet lets removed nodes be collected.
  const entered = useRef(new WeakSet());
  const heroEntered = useRef(false);
  useGSAP(() => {
    // The component renders only a hidden span; it finds the page's <main> from there so all
    // queries below stay scoped to the page it is mounted in.
    const root = anchor.current?.closest('main');
    if (!root) return;
    const media = gsap.matchMedia();
    media.add({ reduced: '(prefers-reduced-motion: reduce)', mobile: '(max-width: 860px)', desktop: '(min-width: 861px)' }, ({ conditions }) => {
      const { reduced, mobile } = conditions;
      const metrics = [...root.querySelectorAll('[data-count]')];
      const finalize = () => metrics.forEach((node) => {
        const finalValue = `${String(node.dataset.count).padStart(Number(node.dataset.pad), '0')}${node.dataset.suffix}`;
        if (node.textContent !== finalValue) node.textContent = finalValue;
      });
      if (reduced) { finalize(); return; }
      // The hero entrance plays once per mount, not again each time a media query changes.
      if (!heroEntered.current) {
        heroEntered.current = true;
        gsap.timeline({ defaults: { ease: 'power4.out' } })
          .from(root.querySelectorAll('.field-title-word'), { yPercent: 105, duration: mobile ? 0.5 : motionTiming.entrance, stagger: 0.07 })
          .from(root.querySelectorAll('[data-hero-visual]'), { opacity: 0.35, duration: 0.75 }, 0.08)
          .from(root.querySelectorAll('[data-hero-item]'), { opacity: 0.25, y: mobile ? 8 : 16, duration: 0.6, stagger: 0.08 }, 0.2);
      }
      root.querySelectorAll('[data-pin-section]').forEach((section) => {
        if (mobile || entered.current.has(section)) return;
        const title = section.querySelectorAll('.field-pin-inner');
        // Typeset the chapter title; reading content stays in place.
        const timeline = gsap.timeline({
          defaults: { ease: 'power3.out', duration: motionTiming.entrance },
          scrollTrigger: { trigger: section, start: 'top 82%', once: true, onEnter: () => entered.current.add(section) },
        });
        timeline.from(title, { yPercent: 105, stagger: 0.06 }, 0);
      });
      root.querySelectorAll('[data-leadership-year]').forEach((group) => {
        if (entered.current.has(group)) return;
        gsap.from(group, {
          opacity: 0.35, y: mobile ? 8 : 12, duration: mobile ? 0.4 : 0.6, ease: 'power3.out',
          scrollTrigger: { trigger: group, start: 'top 88%', once: true, onEnter: () => entered.current.add(group) },
        });
      });
      metrics.forEach((node) => {
        if (entered.current.has(node)) return;
        const state = { value: 0 };
        gsap.to(state, {
          value: Number(node.dataset.count), duration: mobile ? 0.6 : 0.9, ease: 'power2.out',
          scrollTrigger: { trigger: node.closest('.field-measures'), start: 'top 88%', once: true, onEnter: () => entered.current.add(node) },
          onUpdate: () => {
            // Only write once this metric's trigger has fired, so the count never touches the text early.
            if (entered.current.has(node)) node.textContent = `${String(Math.round(state.value)).padStart(Number(node.dataset.pad), '0')}${node.dataset.suffix}`;
          },
        });
      });
      // Cleanup for this media context: if the conditions change mid-count, snap every metric to
      // its final value instead of leaving a partial number on screen.
      return finalize;
    }, root);
    return () => media.revert();
  }, { scope: anchor });
  return <span ref={anchor} hidden aria-hidden="true" />;
}
