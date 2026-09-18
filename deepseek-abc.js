(() => {
  const toggle = document.querySelector('.motion-toggle');
  const label = toggle.querySelector('.motion-label');
  const preference = matchMedia('(prefers-reduced-motion: reduce)');
  const videos = [...document.querySelectorAll('video[data-motion]')];
  const embeds = [...document.querySelectorAll('[data-youtube]')];
  const visible = new Set();
  const players = new Map();
  const pending = new Set();
  let paused = preference.matches;
  let apiPromise;

  const shouldPlay = element => !paused && !document.hidden && visible.has(element);
  function youtubeAPI() {
    if (window.YT?.Player) return Promise.resolve(window.YT);
    if (!apiPromise) apiPromise = new Promise((resolve, reject) => {
      window.onYouTubeIframeAPIReady = () => resolve(window.YT);
      const script = document.createElement('script');
      script.src = 'https://www.youtube.com/iframe_api';
      script.onerror = () => reject(new Error('YouTube unavailable'));
      document.head.append(script);
    });
    return apiPromise;
  }

  async function prepareEmbed(element) {
    if (players.has(element) || pending.has(element) || element.classList.contains('has-error')) return;
    pending.add(element);
    try {
      const YT = await youtubeAPI();
      // A visitor may scroll away or pause while the remote API is loading.
      if (!shouldPlay(element)) { pending.delete(element); return; }
      new YT.Player(element.querySelector('.youtube-player'), {
        host: 'https://www.youtube-nocookie.com',
        videoId: element.dataset.youtube,
        width: '100%', height: '100%',
        playerVars: { autoplay: 1, mute: 1, controls: 0, playsinline: 1, rel: 0, loop: 1, playlist: element.dataset.youtube, origin: location.origin },
        events: {
          onReady: ({target}) => {
            pending.delete(element);
            players.set(element, target);
            target.getIframe().title = element.dataset.title;
            target.getIframe().setAttribute('tabindex', '-1');
            target.getIframe().setAttribute('allow', 'autoplay; encrypted-media; picture-in-picture');
            target.mute();
            if (shouldPlay(element)) target.playVideo();
            else target.pauseVideo();
            syncEmbed(element);
          },
          onStateChange: ({data, target}) => {
            const playing = data === YT.PlayerState.PLAYING;
            element.classList.toggle('is-playing', playing);
            if (playing) {
              element.classList.add('has-played');
              if (!shouldPlay(element)) target.pauseVideo();
            }
            element.dataset.playback = playing ? 'playing' : 'paused';
          },
          onError: () => {
            pending.delete(element);
            element.classList.add('has-error');
            element.dataset.playback = 'unavailable';
          }
        }
      });
    } catch {
      pending.delete(element);
      element.classList.add('has-error');
      element.dataset.playback = 'unavailable';
    }
  }

  function syncEmbed(element) {
    const player = players.get(element);
    if (player) shouldPlay(element) ? player.playVideo() : player.pauseVideo();
    else if (shouldPlay(element)) prepareEmbed(element);
  }

  function sync() {
    document.body.classList.toggle('is-paused', paused);
    toggle.setAttribute('aria-pressed', String(paused));
    label.textContent = paused ? 'Play motion' : 'Pause motion';
    toggle.firstElementChild.textContent = paused ? '▶' : 'Ⅱ';
    videos.forEach(video => {
      if (shouldPlay(video)) video.play().catch(() => {});
      else video.pause();
    });
    embeds.forEach(syncEmbed);
  }

  const observer = new IntersectionObserver(entries => {
    entries.forEach(({target, isIntersecting, intersectionRatio}) => {
      if (isIntersecting && intersectionRatio >= .15) visible.add(target);
      else visible.delete(target);
    });
    sync();
  }, {threshold: [0, .15]});
  [...videos, ...embeds].forEach(element => observer.observe(element));
  toggle.addEventListener('click', () => { paused = !paused; sync(); });
  preference.addEventListener('change', event => { paused = event.matches; sync(); });
  document.addEventListener('visibilitychange', sync);
  sync();
})();
