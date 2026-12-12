const hero = document.querySelector('#hero');
const ripples = hero.querySelector('.pond-ripples');
const firstProject = document.querySelector('#work .projects li');
const video = document.querySelector('#hero-video');
const motionControl = document.querySelector('#motion');
const videoStatus = document.querySelector('#video-status');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const wideScreen = matchMedia('(min-width: 800px)');

let motionEnabled = !reducedMotion.matches;
let heroInView = true;
let loaderTimeout;
let scrollFrame;
const activeReveals = new Set();

function effectsEnabled() {
  return motionEnabled && !reducedMotion.matches;
}

function schedulePondScroll() {
  if (scrollFrame || !effectsEnabled()) return;

  scrollFrame = requestAnimationFrame(() => {
    scrollFrame = undefined;
    if (!effectsEnabled()) return;

    const { top, height } = hero.getBoundingClientRect();
    const progress = Math.min(1, Math.max(0, -top / height));
    hero.style.setProperty('--pond-scroll', progress);
  });
}

function hideLoader() {
  clearTimeout(loaderTimeout);
  hero.removeAttribute('data-loading');
}

function showLoader() {
  if (video.hasAttribute('data-has-frame') || hero.hasAttribute('data-loading')) return;
  hero.setAttribute('data-loading', '');
  loaderTimeout = setTimeout(hideLoader, 6500);
}

function showPlaybackError(error) {
  motionEnabled = false;
  updateMotion();
  videoStatus.textContent = error?.name === 'NotAllowedError'
    ? 'Press Play motion to start the clip.'
    : 'The video couldn’t load. Press Play motion to retry.';
  videoStatus.hidden = false;
}

function updateMotion() {
  hero.toggleAttribute('data-petals-active', effectsEnabled() && heroInView && !document.hidden);
  if (effectsEnabled()) {
    schedulePondScroll();
  } else {
    ripples.replaceChildren();
    for (const reveal of activeReveals) reveal.cancel();
  }

  motionControl.textContent = motionEnabled ? 'Pause motion' : 'Play motion';
  if (!motionEnabled || !heroInView || document.hidden) {
    hideLoader();
    video.pause();
    return;
  }

  if (!video.hasAttribute('src')) {
    const useUhd = wideScreen.matches && !navigator.connection?.saveData;
    video.src = useUhd && video.dataset.uhdSrc ? video.dataset.uhdSrc : video.dataset.src;
  } else if (video.error) {
    video.load();
  }
  if (!video.paused) return;
  showLoader();

  const source = video.getAttribute('src');
  video.play().catch((error) => {
    if (error.name === 'AbortError' || source !== video.getAttribute('src')) return;
    if (error.name === 'NotSupportedError' && useOriginalVideo()) return;
    showPlaybackError(error);
  });
}

function useOriginalVideo() {
  if (video.getAttribute('src') !== video.dataset.uhdSrc) return false;
  video.src = video.dataset.src;
  updateMotion();
  return true;
}

motionControl.addEventListener('click', () => {
  motionEnabled = !motionEnabled;
  updateMotion();
});
reducedMotion.addEventListener('change', () => {
  motionEnabled = !reducedMotion.matches;
  if (reducedMotion.matches) {
    video.removeAttribute('data-has-frame');
    hero.style.removeProperty('--pond-scroll');
  }
  updateMotion();
});
document.addEventListener('visibilitychange', updateMotion);
window.addEventListener('scroll', schedulePondScroll, { passive: true });
window.addEventListener('resize', schedulePondScroll);
for (const type of ['pageswap', 'pagereveal']) {
  window.addEventListener(type, event => {
    if (!effectsEnabled()) event.viewTransition?.skipTransition();
  });
}

hero.addEventListener('click', (event) => {
  if (!effectsEnabled() || hero.hasAttribute('data-loading') || event.target.closest('.intro, .hero-controls')) return;

  const { left, top } = hero.getBoundingClientRect();
  const ripple = document.createElement('span');
  ripple.className = 'pond-ripple';
  ripple.style.left = `${event.clientX - left}px`;
  ripple.style.top = `${event.clientY - top}px`;
  ripple.addEventListener('animationend', () => ripple.remove(), { once: true });
  ripples.append(ripple);
});

video.addEventListener('playing', () => {
  hideLoader();
  video.setAttribute('data-has-frame', '');
  videoStatus.hidden = true;
});
video.addEventListener('error', () => {
  video.removeAttribute('data-has-frame');
  if (!useOriginalVideo()) showPlaybackError();
});

new IntersectionObserver(([entry]) => {
  heroInView = entry.isIntersecting;
  updateMotion();
}).observe(hero);

const revealThreshold = .45;
const revealObserver = new IntersectionObserver((entries, observer) => {
  for (const { target, intersectionRatio } of entries) {
    if (intersectionRatio < revealThreshold) continue;
    observer.unobserve(target);
    if (!effectsEnabled() || target.matches(':focus-within')) continue;

    const reveal = target.animate([
      { opacity: .65, transform: 'translateY(14px)' },
      { opacity: 1, transform: 'translateY(0)' },
    ], { duration: 460, easing: 'cubic-bezier(.2,.7,.25,1)' });
    activeReveals.add(reveal);
    reveal.finished.catch(() => {}).finally(() => activeReveals.delete(reveal));
  }
}, { threshold: revealThreshold });
revealObserver.observe(firstProject);
document.querySelectorAll('.skill-card').forEach(card => revealObserver.observe(card));

updateMotion();
motionControl.hidden = false;
