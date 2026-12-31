export function badgeUrl(src, size) {
  return src?.startsWith('https://lh3.googleusercontent.com/') ? src + '=s' + size : src;
}

// 一次保留六排。每次向上移動一排，只替換最上方的六張圖。
export class ScrollCover extends HTMLElement {
  start(banner, labels) {
    const columns = banner.columns;
    const ordered = [...banner.missions].sort((a, b) => a.displayOrder - b.displayOrder);
    const track = document.createElement('span');
    track.className = 'scroll-track';
    track.style.setProperty('--columns', columns);
    const button = this.querySelector('button');
    let next = banner.scroll.startRow * columns;
    const appendRow = () => {
      for (let col = 0; col < columns; col++) {
        const mission = ordered[next++ % ordered.length];
        const img = new Image();
        img.alt = '';
        img.dataset.id = mission.id;
        img.src = badgeUrl(mission.picture, button ? 256 : 128);
        track.append(img);
      }
    };
    for (let row = 0; row < 6; row++) appendRow();
    track.addEventListener('animationiteration', () => {
      for (let i = 0; i < columns; i++) track.firstElementChild.remove();
      appendRow();
    });

    let paused = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let visible = false;
    const update = () => {
      track.style.animationPlayState = !paused && visible ? 'running' : 'paused';
      if (button) button.ariaLabel = paused ? labels.play : labels.pause;
    };
    if (button) button.onclick = () => { paused = !paused; update(); };
    update();
    (button || this).append(track);
    this.observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      update();
    });
    this.observer.observe(this);
  }

  disconnectedCallback() {
    this.observer?.disconnect();
  }
}

customElements.define('scroll-cover', ScrollCover);
