document.addEventListener('DOMContentLoaded', () => {
  const searchInput = document.querySelector('.posts-hero .search');
  const clearButton = document.querySelector('.posts-hero .search-clear');
  const postCards = Array.from(document.querySelectorAll('.posts .post-card'));

  if (!searchInput || postCards.length === 0) return;

  const filterPosts = query => {
    const normalizedQuery = query.trim().toLowerCase();

    postCards.forEach(card => {
      const title = card.dataset.title || '';
      const matches = !normalizedQuery || title.includes(normalizedQuery);
      card.style.display = matches ? '' : 'none';
    });
  };

  const updateClearState = value => {
    if (!clearButton) return;
    clearButton.hidden = value.trim().length === 0;
  };

  searchInput.addEventListener('input', event => {
    const value = event.target.value;
    filterPosts(value);
    updateClearState(value);
  });

  searchInput.addEventListener('keydown', event => {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    searchInput.blur();
  });

  clearButton?.addEventListener('click', () => {
    searchInput.value = '';
    filterPosts('');
    updateClearState('');
    searchInput.focus();
  });

  updateClearState(searchInput.value);
});

// 3D gallery: switch the main render between image and video thumbnails.
document.addEventListener('DOMContentLoaded', () => {
  document.querySelectorAll('.render-card').forEach(card => {
    const coverLink = card.querySelector('.render-image-link');
    const coverImg = coverLink?.querySelector('img');
    const videoPlayer = card.querySelector('.render-video');
    const thumbs = card.querySelectorAll('.render-thumb');

    const showImage = btn => {
      if (!coverLink || !coverImg) {
        return;
      }
      const display = btn.dataset.display;
      const original = btn.dataset.original;
      if (!display || !original) {
        return;
      }
      if (videoPlayer) {
        videoPlayer.pause();
        videoPlayer.removeAttribute('src');
        const defaultPoster = videoPlayer.dataset.defaultPoster;
        if (defaultPoster) {
          videoPlayer.poster = defaultPoster;
        }
        videoPlayer.load();
        videoPlayer.classList.add('is-hidden');
      }
      coverImg.src = display;
      coverLink.href = original;
      coverLink.classList.remove('is-hidden');
    };

    const showVideo = btn => {
      if (!videoPlayer) {
        return;
      }
      const videoSrc = btn.dataset.original;
      if (!videoSrc) {
        return;
      }
      if (coverLink) {
        coverLink.classList.add('is-hidden');
      }
      const poster = btn.dataset.poster || videoPlayer.dataset.defaultPoster || btn.dataset.display;
      if (poster) {
        videoPlayer.poster = poster;
      }
      const currentSrc = videoPlayer.getAttribute('src');
      if (currentSrc !== videoSrc) {
        videoPlayer.setAttribute('src', videoSrc);
        videoPlayer.load();
      } else {
        videoPlayer.currentTime = 0;
      }
      videoPlayer.classList.remove('is-hidden');
      videoPlayer.play().catch(() => {});
    };

    thumbs.forEach(btn => {
      btn.addEventListener('click', () => {
        const type = btn.dataset.type || 'image';
        if (type === 'video') {
          showVideo(btn);
        } else {
          showImage(btn);
        }
        thumbs.forEach(other => {
          other.classList.remove('is-active');
          other.setAttribute('aria-pressed', 'false');
        });
        btn.classList.add('is-active');
        btn.setAttribute('aria-pressed', 'true');
      });
    });
  });
});

// AI usage: fill the terminal readout from the public usage API.
document.addEventListener('DOMContentLoaded', () => {
  const root = document.querySelector('[data-usage-url]');
  if (!root) return;

  const REFRESH_MS = 60000;
  const HOUR_MS = 60 * 60 * 1000;
  const WEEK_MS = 7 * 24 * HOUR_MS;
  const field = name => root.querySelector(`[data-f="${name}"]`);
  const status = field('status');
  const dateFormat = new Intl.DateTimeFormat('en-GB', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZoneName: 'short',
  });
  const clockFormat = new Intl.DateTimeFormat('en-GB', { weekday: 'short', hour: '2-digit', minute: '2-digit' });

  const count = value => (Number.isFinite(value) ? String(value) : '--');

  const parseDate = iso => {
    const date = iso ? new Date(iso) : null;
    return date && !Number.isNaN(date.getTime()) ? date : null;
  };

  const span = ms => {
    const minutes = Math.round(ms / 60000);
    const days = Math.floor(minutes / 1440);
    const hours = Math.floor((minutes % 1440) / 60);
    if (days) return `${days}d ${hours}h`;
    if (hours) return `${hours}h ${minutes % 60}m`;
    return `${minutes}m`;
  };

  // The API reports percent used; the readout shows what is left.
  const setLeft = (name, usedPercent) => {
    const known = Number.isFinite(usedPercent);
    const left = known ? Math.min(100, Math.max(0, 100 - usedPercent)) : 0;
    const meter = root.querySelector(`[data-meter="${name}"]`);
    field(`${name}-left`).textContent = known ? `${Math.round(left)}% left` : '--';
    meter.querySelector('.term-fill').style.width = `${left}%`;
    meter.classList.toggle('is-low', known && left <= 20);
    return known ? left : null;
  };

  // Burn rate: the share of the allowance left against the share of the week left.
  // Null when it cannot be judged (missing data, or a reset date that is not within the next week).
  const pace = (weekLeft, reset) => {
    const msLeft = reset ? reset - Date.now() : 0;
    if (weekLeft === null || msLeft <= 0 || msLeft > WEEK_MS) return null;

    const timeLeft = (msLeft / WEEK_MS) * 100;
    const elapsedMs = WEEK_MS - msLeft;
    const aheadDays = ((weekLeft - timeLeft) * 7) / 100;

    // A few hours of usage say little about the rest of the week.
    if (elapsedMs < 12 * HOUR_MS) return { timeLeft, word: '--', detail: 'too early in the week to tell' };
    if (aheadDays >= 0.5) return { timeLeft, tone: 'ok', word: 'ok', detail: `${aheadDays.toFixed(1)} days ahead` };
    if (aheadDays >= 0) return { timeLeft, tone: 'warn', word: 'tight', detail: `${aheadDays.toFixed(1)} days ahead` };
    if (weekLeft <= 0) return { timeLeft, tone: 'warn', word: 'over', detail: 'allowance used up' };

    // At the average rate so far, when does the rest run out?
    const msToEmpty = (weekLeft * elapsedMs) / (100 - weekLeft);
    const emptyAt = clockFormat.format(new Date(Date.now() + msToEmpty));
    return { timeLeft, tone: 'warn', word: 'over', detail: `runs out ${emptyAt}, ${span(msLeft - msToEmpty)} before reset` };
  };

  const render = usage => {
    const day = usage.last_24h?.requests;
    const week = usage.last_7d?.requests;
    field('sessions-24h').textContent = count(usage.last_24h?.sessions);
    field('sessions-7d').textContent = count(usage.last_7d?.sessions);
    field('requests-24h').textContent = count(day);
    field('requests-7d').textContent = count(week);
    // The weekly meter has 7 cells, so one cell is one day's share of the allowance.
    const weekLeft = setLeft('week', usage.week_percent);
    field('week-days').textContent = weekLeft === null ? '' : `(${((weekLeft * 7) / 100).toFixed(1)} of 7 days)`;
    setLeft('fable', usage.fable_percent);

    const reset = parseDate(usage.week_reset_at);
    const untilReset = reset ? reset - Date.now() : 0;
    field('reset').textContent = reset ? dateFormat.format(reset) : '--';
    field('reset-in').textContent = reset ? `(${untilReset > 0 ? `in ${span(untilReset)}` : 'due now'})` : '';

    const verdict = pace(weekLeft, reset);
    const tick = field('week-tick');
    const word = field('pace');
    tick.hidden = !verdict;
    if (verdict) tick.style.left = `${verdict.timeLeft}%`;
    word.textContent = verdict?.word ?? '--';
    word.classList.toggle('is-ok', verdict?.tone === 'ok');
    word.classList.toggle('is-warn', verdict?.tone === 'warn');
    field('pace-detail').textContent = verdict?.detail ?? '';
    // The weekly bar follows the pace verdict rather than the bare level.
    if (verdict?.tone) root.querySelector('[data-meter="week"]').classList.toggle('is-low', verdict.tone === 'warn');
    // The verdict is a weekly average, so flag how the last day compares with a typical one.
    field('pace-today').textContent =
      Number.isFinite(day) && week > 0 ? `(last 24h: ${((day * 7) / week).toFixed(1)}× avg requests)` : '';

    const fetched = parseDate(usage.fetched_at);
    status.textContent = fetched ? `# snapshot from ${dateFormat.format(fetched)}` : '# snapshot time unknown';
    status.classList.remove('is-error');
  };

  // "checked 12s ago": time since the last successful fetch, kept outside the live region.
  let checkedAt = 0;
  let failed = false;
  const showChecked = () => {
    if (!checkedAt) return;
    const ms = Date.now() - checkedAt;
    const ago = ms < 60000 ? `${Math.floor(ms / 1000)}s` : span(ms);
    field('checked').textContent = `· ${failed ? 'last ok' : 'checked'} ${ago} ago`;
  };

  const load = async () => {
    try {
      const response = await fetch(root.dataset.usageUrl);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const { claude } = await response.json();
      if (!claude) throw new Error('unexpected response');
      render(claude);
      checkedAt = Date.now();
      failed = false;
    } catch (error) {
      status.textContent = `usage: error: ${error.message}`;
      status.classList.add('is-error');
      failed = true;
    }
    showChecked();
  };

  load();
  setInterval(showChecked, 1000);
  setInterval(() => {
    if (!document.hidden) load();
  }, REFRESH_MS);
  // Background tabs skip refreshes, so catch up as soon as the tab is looked at again.
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && Date.now() - checkedAt > REFRESH_MS) load();
  });
});
