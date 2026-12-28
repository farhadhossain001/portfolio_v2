
  /* ---------- clock (Asia/Dhaka) ---------- */
  const initClock = () => {
    const localEl = $('#localTime');
    const footEl = $('#footerClock');
    if (!localEl && !footEl) return;
    const fmt = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Dhaka',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
    const fmtSec = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Dhaka',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    });
    const paint = () => {
      const now = new Date();
      if (localEl) localEl.textContent = fmt.format(now);
      if (footEl) footEl.textContent = fmtSec.format(now);
    };
    paint();
    window.setInterval(paint, 1000);
  };

  /* ---------- year ---------- */
  const yearEl = $('#year');
  if (yearEl) yearEl.textContent = String(new Date().getFullYear());

  /* ---------- contact form (mailto handoff + validation) ---------- */
  const initContact = () => {
    const form = $('#contactForm');
    const sent = $('#contactSent');
    if (!form || !sent) return;
    const fields = {
      name: { el: $('#cfName'), err: $('#cfNameErr'), label: 'Please tell me your name.' },
      email: { el: $('#cfEmail'), err: $('#cfEmailErr'), label: 'Please enter a valid email address.' },
      message: { el: $('#cfMsg'), err: $('#cfMsgErr'), label: 'Add a sentence or two about the project.' },
    };
    const setError = (key, msg) => {
      const f = fields[key];
      if (!f) return;
      const wrap = f.el.closest('.field');
      if (wrap) wrap.classList.toggle('is-error', Boolean(msg));
      f.el.setAttribute('aria-invalid', msg ? 'true' : 'false');
      if (f.err) f.err.textContent = msg || '';
    };
    const validateField = (key) => {
      const f = fields[key];
      if (!f) return true;
      const v = f.el.value.trim();
      if (key === 'name') {
        if (v.length < 2) { setError(key, f.label); return false; }
      } else if (key === 'email') {
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)) { setError(key, f.label); return false; }
      } else if (key === 'message') {
        if (v.length < 10) { setError(key, f.label); return false; }
      }
      setError(key, '');
      return true;
    };

    Object.keys(fields).forEach((key) => {
      const el = fields[key].el;
      if (!el) return;
      el.addEventListener('blur', () => { if (el.value.trim()) validateField(key); });
      el.addEventListener('input', () => { if (el.closest('.field')?.classList.contains('is-error')) validateField(key); });
    });

    let lastMessage = '';
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      let ok = true;
      Object.keys(fields).forEach((key) => { if (!validateField(key)) ok = false; });
      if (!ok) {
        const firstBad = Object.keys(fields).map((k) => fields[k].el).find((el) => el.closest('.field')?.classList.contains('is-error'));
        if (firstBad) firstBad.focus();
        return;
      }
      const name = fields.name.el.value.trim();
      const email = fields.email.el.value.trim();
      const message = fields.message.el.value.trim();
      const topic = ($('#cfTopic')?.value) || 'General enquiry';
      const subject = encodeURIComponent(`Project enquiry: ${topic} — ${name}`);
      const body = encodeURIComponent(`Hi Farhad,\n\n${message}\n\n— ${name}\n${email}`);
      lastMessage = `To: hossainfarhad491@gmail.com\nSubject: Project enquiry: ${topic} — ${name}\n\nHi Farhad,\n\n${message}\n\n— ${name}\n${email}`;
      const mailto = `mailto:hossainfarhad491@gmail.com?subject=${subject}&body=${body}`;

      const preview = $('#contactPreview');
      const openLink = $('#contactMailto');
      if (preview) preview.textContent = lastMessage;
      if (openLink) openLink.setAttribute('href', mailto);

      form.hidden = true;
      sent.hidden = false;
      sent.setAttribute('tabindex', '-1');
      sent.focus({ preventScroll: true });
      sent.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'nearest' });

      // hand off to the visitor's mail client without navigating this tab
      const a = document.createElement('a');
      a.href = mailto;
      a.rel = 'noopener';
      document.body.appendChild(a);
      a.click();
      a.remove();
    });

    const editBtn = $('#contactEdit');
    if (editBtn) {
      editBtn.addEventListener('click', () => {
        sent.hidden = true;
        form.hidden = false;
        fields.name.el.focus({ preventScroll: true });
      });
    }
    const copyBtn = $('#contactCopy');
    if (copyBtn) {
      copyBtn.addEventListener('click', async () => {
        try {
          if (navigator.clipboard && window.isSecureContext) {
            await navigator.clipboard.writeText(lastMessage);
          } else {
            const ta = document.createElement('textarea');
            ta.value = lastMessage;
            ta.style.position = 'fixed';
            ta.style.opacity = '0';
            document.body.appendChild(ta);
            ta.select();
            document.execCommand('copy');
            ta.remove();
          }
          toast('Message copied to clipboard');
        } catch (err) {
          toast('Could not copy — select the text above instead');
        }
      });
    }
  };

  /* ---------- smooth anchor handling with fixed header ---------- */
  const initAnchors = () => {
    document.addEventListener('click', (e) => {
      const link = e.target instanceof Element ? e.target.closest('a[href^="#"]') : null;
      if (!link) return;
      const href = link.getAttribute('href');
      if (!href || href === '#') return;
      const target = document.querySelector(href);
      if (!target) return;
      e.preventDefault();
      if (root.classList.contains('menu-open')) setMenu(false);
      const go = () => scrollToEl(target);
      window.setTimeout(go, root.classList.contains('menu-open') ? 0 : 0);
      history.replaceState(null, '', href);
    });
  };

  /* ---------- reduced-motion live switch ---------- */
  if (mqReduce.addEventListener) {
    mqReduce.addEventListener('change', (e) => { reduced = e.matches; if (reduced) $$('.lines, .meter, [data-reveal], .step').forEach((el) => el.classList.add('is-in')); });
  }

  /* ---------- boot ---------- */
  const boot = () => {
    const run = () => {
      initCursor();
      initMagnets();
      initTilt();
      initHero();
      if (hero) hero.classList.add('is-ready');
      initReveal();
      initStats();
      initFilters();
      initClock();
      initContact();
      initAnchors();
    };
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', () => {
        startPreloader().then(run);
      });
    } else {
      startPreloader().then(run);
    }
  };
  boot();
})();
