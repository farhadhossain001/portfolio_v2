
  /* ---------- scroll state: nav, progress, spy, back-to-top ---------- */
  const nav = $('#nav');
  const progressBar = $('#progressBar');
  const toTop = $('#toTop');
  const navLinks = $$('.nav__link');
  const spySections = navLinks
    .map((a) => $(a.getAttribute('href')))
    .filter(Boolean);

  let lastScrollY = window.scrollY || 0;
  let scrollTicking = false;
  let spyTicking = false;

  const updateSpy = () => {
    const probe = window.scrollY + (parseInt(getComputedStyle(root).getPropertyValue('--nav-h'), 10) || 78) + 130;
    let current = '';
    spySections.forEach((sec) => {
      if (sec.offsetTop <= probe) current = '#' + sec.id;
    });
    if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 6) {
      current = '#' + spySections[spySections.length - 1].id;
    }
    navLinks.forEach((a) => a.classList.toggle('is-active', a.getAttribute('href') === current));
  };

  const onScrollFrame = () => {
    scrollTicking = false;
    const y = Math.max(0, window.scrollY || 0);
    const docH = document.documentElement.scrollHeight - window.innerHeight;

    if (progressBar) progressBar.style.transform = `scaleX(${docH > 0 ? clamp(y / docH, 0, 1) : 0})`;
    if (nav) {
      nav.classList.toggle('is-scrolled', y > 24);
      const menuOpen = root.classList.contains('menu-open');
      if (!menuOpen && y > 260 && y > lastScrollY + 5) nav.classList.add('is-hidden');
      else if (y < lastScrollY - 5 || y < 120 || menuOpen) nav.classList.remove('is-hidden');
    }
    if (toTop) toTop.classList.toggle('is-visible', y > 640);
    lastScrollY = y;
  };

  const onScroll = () => {
    if (!scrollTicking) {
      scrollTicking = true;
      raf(onScrollFrame);
    }
    if (!spyTicking) {
      spyTicking = true;
      raf(() => {
        spyTicking = false;
        updateSpy();
      });
    }
  };
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onScroll, { passive: true });
  onScrollFrame();
  updateSpy();

  if (toTop) {
    toTop.addEventListener('click', () => {
      window.scrollTo({ top: 0, behavior: reduced ? 'auto' : 'smooth' });
      const brand = $('.brand');
      if (brand) brand.focus({ preventScroll: true });
    });
  }

  /* ---------- mobile menu ---------- */
  const burger = $('#burger');
  const menu = $('#menu');
  let menuOpen = false;

  const setMenu = (open) => {
    if (!burger || !menu) return;
    menuOpen = open;
    burger.setAttribute('aria-expanded', String(open));
    burger.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
    menu.classList.toggle('is-open', open);
    menu.setAttribute('aria-hidden', String(!open));
    root.classList.toggle('menu-open', open);
    if (open) menu.removeAttribute('inert');
    else menu.setAttribute('inert', '');
  };

  if (burger && menu) {
    setMenu(false);
    burger.addEventListener('click', () => setMenu(!menuOpen));
    $$('.menu__link, .menu__foot a', menu).forEach((a) => {
      a.addEventListener('click', () => {
        setMenu(false);
        // anchor default handles scrolling; if the target id exists, scroll smoothly
        const href = a.getAttribute('href') || '';
        if (href.startsWith('#') && href.length > 1 && document.querySelector(href)) {
          // let the browser update the hash, then nudge smooth scroll after unlock
          window.setTimeout(() => {
            const target = document.querySelector(href);
            if (target) scrollToEl(target);
          }, 30);
        }
      });
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && menuOpen) {
        setMenu(false);
        burger.focus({ preventScroll: true });
      }
    });
    // close the menu if the viewport grows into desktop layout
    const onMq = () => { if (!mqMobile.matches && menuOpen) setMenu(false); };
    if (mqMobile.addEventListener) mqMobile.addEventListener('change', onMq);
  }
