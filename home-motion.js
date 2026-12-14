const hero = document.querySelector('#hero');
const petals = document.querySelector('.pond-petals');
const ripples = hero.querySelector('.pond-ripples');
const video = document.querySelector('#hero-video');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const videoSources = [video.dataset.src, video.dataset.mediumSrc, video.dataset.lightSrc];

let heroInView = false;
let sourceIndex;
let loaderTimeout;
let startupTimeout;
let stallTimeout;
let previousStall;
let releaseTimeout;
let scrollFrame;
const activeReveals = new Set();

function schedulePondScroll() {
  if (scrollFrame || reducedMotion.matches) return;

  scrollFrame = requestAnimationFrame(() => {
    scrollFrame = undefined;
    if (reducedMotion.matches) return;

    const { top, height } = hero.getBoundingClientRect();
    const progress = Math.min(1, Math.max(0, -top / height));
    document.body.style.setProperty('--pond-scroll', progress);
  });
}

function hideLoader() {
  clearTimeout(loaderTimeout);
  clearTimeout(startupTimeout);
  hero.removeAttribute('data-loading');
}

function resetBuffering() {
  clearTimeout(stallTimeout);
  stallTimeout = undefined;
  previousStall = undefined;
}

function showPoster() {
  resetBuffering();
  video.removeAttribute('data-has-frame');
  hideLoader();
  if (!video.hasAttribute('src')) return;
  video.removeAttribute('src');
  video.load();
}

function preferredSourceIndex() {
  const { saveData, effectiveType, downlink } = navigator.connection ?? {};
  if (saveData || effectiveType === 'slow-2g' || effectiveType === '2g' || downlink < .9) {
    return videoSources.length;
  }
  if (effectiveType === '3g' || downlink < 1.7) return 2;
  return downlink >= 6 ? 0 : 1;
}

function trySmallerVideo() {
  if (!video.hasAttribute('src')) return;
  sourceIndex++;
  showPoster();
  playPondVideo();
}

function watchBuffering() {
  if (!video.hasAttribute('data-has-frame') || video.paused || !heroInView || document.hidden) return;
  // Ignore brief waits at the loop boundary. Back off on two stalls or one prolonged wait.
  if (stallTimeout) return;
  stallTimeout = setTimeout(() => {
    const now = performance.now();
    if (previousStall !== undefined && now - previousStall < 10000) {
      trySmallerVideo();
      return;
    }
    previousStall = now;
    stallTimeout = setTimeout(trySmallerVideo, 3000);
  }, 750);
}

function releasePartialVideo() {
  if (heroInView && !document.hidden) return;
  const buffered = video.buffered;
  if (buffered.length === 1 && buffered.start(0) < .1 && buffered.end(0) >= video.duration - .1) return;
  showPoster();
}

function playPondVideo() {
  if (reducedMotion.matches || !heroInView || document.hidden) return;
  sourceIndex ??= preferredSourceIndex();
  const source = videoSources[sourceIndex];
  if (!source) return;

  if (source !== video.getAttribute('src')) video.src = source;
  if (!video.paused) return;

  if (!video.hasAttribute('data-has-frame')) {
    loaderTimeout = setTimeout(() => hero.setAttribute('data-loading', ''), 650);
    startupTimeout = setTimeout(trySmallerVideo, 4500);
  }

  video.play().catch((error) => {
    if (error.name === 'AbortError' || source !== video.getAttribute('src')) return;
    if (error.name === 'NotAllowedError') {
      sourceIndex = videoSources.length;
      showPoster();
    } else {
      trySmallerVideo();
    }
  });
}

function updateMotion() {
  clearTimeout(releaseTimeout);
  petals.toggleAttribute('data-active', !reducedMotion.matches && !document.hidden);
  if (reducedMotion.matches) {
    ripples.replaceChildren();
    for (const reveal of activeReveals) reveal.cancel();
  } else {
    schedulePondScroll();
  }

  if (reducedMotion.matches || !heroInView || document.hidden) {
    hideLoader();
    resetBuffering();
    video.pause();
    if (video.hasAttribute('src')) releaseTimeout = setTimeout(releasePartialVideo, 4000);
    return;
  }
  playPondVideo();
}

reducedMotion.addEventListener('change', () => {
  if (reducedMotion.matches) {
    showPoster();
    document.body.style.removeProperty('--pond-scroll');
  }
  updateMotion();
});
document.addEventListener('visibilitychange', updateMotion);
window.addEventListener('scroll', schedulePondScroll, { passive: true });
window.addEventListener('resize', schedulePondScroll);
for (const type of ['pageswap', 'pagereveal']) {
  window.addEventListener(type, event => {
    if (reducedMotion.matches) event.viewTransition?.skipTransition();
  });
}

hero.addEventListener('click', (event) => {
  if (reducedMotion.matches || event.target.closest('.intro')) return;

  const { left, top } = hero.getBoundingClientRect();
  const ripple = document.createElement('span');
  ripple.className = 'pond-ripple';
  ripple.style.left = `${event.clientX - left}px`;
  ripple.style.top = `${event.clientY - top}px`;
  ripple.addEventListener('animationend', () => ripple.remove(), { once: true });
  ripples.append(ripple);
});

video.addEventListener('playing', () => {
  if (!video.hasAttribute('src') || video.paused) return;
  clearTimeout(stallTimeout);
  stallTimeout = undefined;
  hideLoader();
  video.setAttribute('data-has-frame', '');
});
video.addEventListener('waiting', watchBuffering);
video.addEventListener('error', () => {
  if (video.hasAttribute('src')) trySmallerVideo();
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
    if (reducedMotion.matches || target.matches(':focus-within')) continue;

    const reveal = target.animate([
      { opacity: .65, transform: 'translateY(14px)' },
      { opacity: 1, transform: 'translateY(0)' },
    ], { duration: 460, easing: 'cubic-bezier(.2,.7,.25,1)' });
    activeReveals.add(reveal);
    reveal.finished.catch(() => {}).finally(() => activeReveals.delete(reveal));
  }
}, { threshold: revealThreshold });
document.querySelectorAll('.skill-card, .project').forEach(item => revealObserver.observe(item));

const patchButton = document.querySelector('#try-patch');
const patchExample = document.querySelector('#patch-example');
const hours = document.querySelector('#hours');
const patchResult = document.querySelector('#patch-result');

function compareMinutes() {
  const value = hours.valueAsNumber;
  const duration = value + (value === 1 ? ' hour' : ' hours');
  hours.setAttribute('aria-valuetext', duration);
  patchResult.value = `${duration} · ${Math.trunc(value) * 60} min → ${Math.trunc(value * 60)} min`;
}

patchButton.hidden = false;
patchButton.addEventListener('click', () => {
  patchExample.hidden = !patchExample.hidden;
  patchButton.setAttribute('aria-expanded', String(!patchExample.hidden));
  patchButton.querySelector('span').textContent = patchExample.hidden ? '+' : '−';
  if (!patchExample.hidden) {
    patchExample.scrollIntoView({ block: 'nearest', behavior: reducedMotion.matches ? 'instant' : 'smooth' });
  }
});
hours.addEventListener('input', compareMinutes);
compareMinutes();

updateMotion();
