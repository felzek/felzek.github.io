(() => {
  const root = document.documentElement;
  const motionButton = document.querySelector('#motion');
  const preference = matchMedia('(prefers-reduced-motion: reduce)');
  let savedMotion;
  try { savedMotion = localStorage.getItem('fieldwork-motion'); } catch {}

  function updateMotion() {
    const enabled = savedMotion ? savedMotion === 'playing' : !preference.matches;
    root.dataset.motion = enabled ? 'playing' : 'paused';
    if (motionButton) {
      motionButton.querySelector('span').textContent = enabled ? 'Pause motion' : 'Play motion';
      motionButton.hidden = false;
    }
    document.dispatchEvent(new CustomEvent('portfolio-motion', { detail: enabled }));
  }
  updateMotion();
  preference.addEventListener('change', updateMotion);
  motionButton?.addEventListener('click', () => {
    savedMotion = root.dataset.motion === 'playing' ? 'paused' : 'playing';
    try { localStorage.setItem('fieldwork-motion', savedMotion); } catch {}
    updateMotion();
  });

  // Each cover moves from its archive card into the corresponding case study.
  // On return visits, the browser can run the same transition in reverse.
  for (const type of ['pageswap', 'pagereveal']) {
    window.addEventListener(type, event => {
      if (root.dataset.motion === 'paused') event.viewTransition?.skipTransition();
    });
  }
  window.addEventListener('pageshow', event => {
    if (!event.persisted) return;
    try { savedMotion = localStorage.getItem('fieldwork-motion'); } catch {}
    updateMotion();
  });

  if (!('IntersectionObserver' in window) || !Element.prototype.animate) return;
  const active = new Set();
  const observer = new IntersectionObserver(entries => {
    let order = 0;
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      observer.unobserve(entry.target);
      if (root.dataset.motion !== 'playing' || entry.target.matches(':focus-within')) continue;
      const animation = entry.target.animate([
        { opacity: 0.4, transform: 'translateY(24px)' },
        { opacity: 1, transform: 'translateY(0)' }
      ], {
        duration: 650, delay: Math.min(order++, 2) * 80,
        easing: 'cubic-bezier(.16,1,.3,1)', fill: 'backwards'
      });
      active.add(animation);
      animation.finished.catch(() => {}).finally(() => active.delete(animation));
    }
  }, { threshold: .09 });
  document.querySelectorAll('.project, .about-grid, .case-story h2').forEach(item => observer.observe(item));
  document.addEventListener('portfolio-motion', event => {
    if (!event.detail) for (const animation of active) animation.cancel();
  });
})();
