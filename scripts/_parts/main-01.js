/* ==========================================================================
   Farhad Hossain — Portfolio
   main.js · interactions & motion (no dependencies)
   ========================================================================== */
(() => {
  'use strict';

  /* ---------- helpers ---------- */
  const $ = (sel, ctx = document) => ctx.querySelector(sel);
  const $$ = (sel, ctx = document) => Array.from(ctx.querySelectorAll(sel));
  const root = document.documentElement;
  const clamp = (n, min, max) => Math.min(Math.max(n, min), max);
  const raf = window.requestAnimationFrame.bind(window);

  const mqReduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  const mqFine = window.matchMedia('(hover: hover) and (pointer: fine)');
  const mqMobile = window.matchMedia('(max-width: 860px)');
  let reduced = mqReduce.matches;

  const scrollToEl = (el) => {
    if (!el) return;
    el.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' });
  };

  /* ---------- toast ---------- */
  const toastEl = $('#toast');
  let toastTimer = 0;
  const toast = (msg, ms = 2600) => {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.classList.add('is-visible');
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => toastEl.classList.remove('is-visible'), ms);
  };

  /* ---------- preloader ---------- */
  const preloader = $('#preloader');
  const preCount = $('#preloaderCount');
  const preStatus = $('#preloaderStatus');
  const startPreloader = () => new Promise((resolve) => {
    if (!preloader || reduced) {
      if (preloader) preloader.remove();
      resolve();
      return;
    }
    const duration = 1050;
    let start = 0;
    const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
    const statusFor = (v) => (v < 0.3 ? 'Waking up pixels' : v < 0.62 ? 'Shaping the layout' : v < 1 ? 'Pouring the lime' : 'Welcome');
    let lastStatus = '';
    const tick = (now) => {
      if (!start) start = now;
      const p = clamp((now - start) / duration, 0, 1);
      const v = ease(p);
      preloader.style.setProperty('--load', v.toFixed(4));
      if (preCount) preCount.textContent = String(Math.round(v * 100)).padStart(3, '0');
      if (preStatus) {
        const s = statusFor(v);
        if (s !== lastStatus) { preStatus.textContent = s; lastStatus = s; }
      }
      if (p < 1) {
        raf(tick);
      } else {
        preloader.style.setProperty('--load', '1');
        if (preCount) preCount.textContent = '100';
        preloader.classList.add('is-full');
        window.setTimeout(() => {
          preloader.classList.add('is-done');
          window.setTimeout(() => {
            preloader.remove();
            resolve();
          }, 1520);
        }, 140);
      }
    };
    raf(tick);
  });
