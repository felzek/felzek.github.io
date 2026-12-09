(() => {
  const motion = document.querySelector('#motion');
  const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
  function storedPreference() {
    try { return localStorage.getItem('fieldwork-motion'); }
    catch { return null; }
  }
  function setMotion(enabled) {
    document.documentElement.dataset.motion = enabled ? 'playing' : 'paused';
    if (motion) {
      motion.querySelector('span').textContent = enabled ? 'Pause motion' : 'Play motion';
      motion.hidden = !document.querySelector('.sculpture[data-ready]');
    }
    document.dispatchEvent(new CustomEvent('portfolio-motion', { detail: enabled }));
  }
  function updatePreference() {
    const saved = storedPreference();
    setMotion(saved ? saved === 'playing' : !preference.matches);
  }
  updatePreference();
  preference.addEventListener('change', updatePreference);
  motion?.addEventListener('click', () => {
    const enabled = document.documentElement.dataset.motion === 'paused';
    try { localStorage.setItem('fieldwork-motion', enabled ? 'playing' : 'paused'); }
    catch { /* Motion controls also work with storage disabled. */ }
    setMotion(enabled);
  });

  const filters = document.querySelector('.filters');
  if (!filters) return;
  filters.hidden = false;
  const cards = [...document.querySelectorAll('.project[data-person]')];
  const buttons = [...filters.querySelectorAll('button')];
  function show(filter) {
    const selected = buttons.some(button => button.dataset.filter === filter) ? filter : 'all';
    for (const card of cards) card.hidden = selected !== 'all' && card.dataset.person !== selected;
    for (const button of buttons) button.setAttribute('aria-pressed', String(button.dataset.filter === selected));
    document.getElementById('results-count').textContent = cards.filter(card => !card.hidden).length + ' projects shown';
  }
  const readFilter = () => show(new URL(location.href).searchParams.get('engineer'));
  readFilter();
  window.addEventListener('popstate', readFilter);
  for (const button of buttons) button.addEventListener('click', () => {
    const filter = button.dataset.filter;
    const url = new URL(location.href);
    if (filter === 'all') url.searchParams.delete('engineer');
    else url.searchParams.set('engineer', filter);
    url.hash = 'work';
    if (location.href !== url.href) history.pushState(null, '', url);
    show(filter);
  });
})();
