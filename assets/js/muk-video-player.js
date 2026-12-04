/**
 * Muk Post — Multi-Resolution Cinema Stream Upgrade (720p Fast Preset / 1080p Studio HD / 4K UHD)
 * Automatically upgrades all Muk Post modal <video> players sitewide with Cloudflare-cached
 * HTTP-Range byte streams and a live quality switcher that preserves playback timestamp.
 */
(function () {
  'use strict';

  if (window.__MUK_PLAYER_BOOTED) return;
  window.__MUK_PLAYER_BOOTED = true;

  var STREAM_BASE = 'https://mukpost-intake.jackson-1eb.workers.dev/stream/';

  // Available stream tiers per portfolio slug (preset defaults to 720p for fast start)
  var STREAM_CATALOG = {
    'cerberus': ['720p', '1080p'],
    'spike': ['720p', '1080p'],
    'holy-vexation': ['720p', '1080p'],
    'draft-night': ['720p', '1080p', '4K'],
    'donatjackson-sweartogod': ['720p', '1080p'],
    'donatjackson-needmoretime': ['720p', '1080p', '4K'],
    'ladymarge-beer-league': ['720p', '1080p', '4K'],
    'insyt-360': ['720p', '1080p', '4K'],
    'insyt-toll': ['720p', '1080p', '4K'],
    'insyt-heal': ['720p', '1080p'],
    'insyt-puppet-strings': ['720p', '1080p', '4K'],
    'kai-banks-maze': ['720p', '1080p'],
    'between-friends-jam': ['720p', '1080p', '4K'],
    'last-night': ['720p', '1080p', '4K'],
    'hoop-dreams-doc': ['720p', '1080p'],
    'akua-rtr': ['720p', '1080p', '4K'],
    'dario-smallhd-unboxing': ['720p', '1080p', '4K'],
    'colour-reel': ['720p', '1080p'],
    'editing-reel': ['720p', '1080p'],
    'sound-reel': ['720p', '1080p'],
    'title-cards-reel': ['720p', '1080p']
  };

  var TIER_META = {
    '720p': { suffix: '-720p.mp4', label: '720p', sub: 'Fast' },
    '1080p': { suffix: '-1080p-hq.mp4', label: '1080p HD', sub: 'Full HD' },
    '4K': { suffix: '-2160p-uhd.mp4', label: '4K UHD', sub: 'Master' }
  };

  // Preset to 720p by default for instant playback
  var preferredTier = '720p';
  try {
    var saved = sessionStorage.getItem('muk_video_quality');
    if (saved && TIER_META[saved]) preferredTier = saved;
  } catch (e) {}

  var activeState = {
    slug: null,
    fallbackSrc: null,
    currentTier: '720p',
    videoEl: null,
    switching: false
  };

  function extractSlug(src) {
    if (!src || typeof src !== 'string') return null;
    if (src.indexOf(STREAM_BASE) === 0) return null;
    var clean = src.split('?')[0].split('#')[0];
    var file = clean.split('/').pop() || '';
    if (!/\.mp4$/i.test(file)) return null;
    var base = file.replace(/\.mp4$/i, '').replace(/-1080p$/i, '');
    return STREAM_CATALOG[base] ? base : null;
  }

  function buildStreamUrl(slug, tier) {
    var meta = TIER_META[tier] || TIER_META['720p'];
    return STREAM_BASE + slug + meta.suffix;
  }

  function chooseInitialTier(slug) {
    var tiers = STREAM_CATALOG[slug] || ['720p'];
    if (tiers.indexOf(preferredTier) !== -1) return preferredTier;
    if (preferredTier === '4K' && tiers.indexOf('1080p') !== -1) return '1080p';
    return tiers[0] || '720p';
  }

  function ensureQualityWidget(videoEl) {
    var existing = document.getElementById('mukQualityWrap');
    if (existing) return existing;

    var wrap = document.createElement('div');
    wrap.id = 'mukQualityWrap';
    wrap.className = 'muk-quality-wrap';
    wrap.style.display = 'none';
    wrap.innerHTML =
      '<button type="button" class="muk-quality-btn" id="mukQualityBtn" aria-haspopup="true" aria-expanded="false" title="Adjust playback resolution">' +
      '<span class="muk-quality-dot" aria-hidden="true"></span>' +
      '<span id="mukQualityLabel">720p</span>' +
      '<svg width="9" height="9" viewBox="0 0 12 12" fill="none" aria-hidden="true"><path d="M2.5 4.5L6 8l3.5-3.5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>' +
      '</button>' +
      '<div class="muk-quality-menu" id="mukQualityMenu" role="menu"></div>';

    // Place inside custom cinema bar (#videoModalControls) if present, else inside .video-modal-actions
    var customBar = document.getElementById('videoModalControls');
    var muteBtn = document.getElementById('videoCtrlMute');
    if (customBar && muteBtn && muteBtn.parentNode === customBar) {
      customBar.insertBefore(wrap, muteBtn);
    } else {
      var modalRoot = videoEl.closest('.video-modal, .video-modal-backdrop') || document;
      var actions = modalRoot.querySelector('.video-modal-actions');
      var headerBar = modalRoot.querySelector('.video-modal-header .video-modal-actions');
      if (headerBar) {
        wrap.classList.add('drop-down');
        headerBar.insertBefore(wrap, headerBar.firstChild);
      } else if (actions) {
        actions.insertBefore(wrap, actions.firstChild);
      }
    }

    var btn = wrap.querySelector('#mukQualityBtn');
    btn.addEventListener('click', function (ev) {
      ev.stopPropagation();
      var open = wrap.classList.toggle('open');
      btn.setAttribute('aria-expanded', open ? 'true' : 'false');
    });

    document.addEventListener('click', function (ev) {
      if (!wrap.contains(ev.target)) {
        wrap.classList.remove('open');
        btn.setAttribute('aria-expanded', 'false');
      }
    });

    return wrap;
  }

  function renderQualityMenu() {
    var wrap = document.getElementById('mukQualityWrap');
    if (!wrap) return;
    if (!activeState.slug || !STREAM_CATALOG[activeState.slug]) {
      wrap.style.display = 'none';
      return;
    }

    var tiers = STREAM_CATALOG[activeState.slug].slice().reverse(); // Highest at top: 4K, 1080p, 720p
    var labelEl = document.getElementById('mukQualityLabel');
    var menuEl = document.getElementById('mukQualityMenu');
    var curMeta = TIER_META[activeState.currentTier] || TIER_META['720p'];
    if (labelEl) labelEl.textContent = curMeta.label;

    if (menuEl) {
      menuEl.innerHTML = '';
      tiers.forEach(function (tier) {
        var m = TIER_META[tier];
        var opt = document.createElement('button');
        opt.type = 'button';
        opt.className = 'muk-quality-opt' + (tier === activeState.currentTier ? ' active' : '');
        opt.setAttribute('role', 'menuitemradio');
        opt.setAttribute('aria-checked', tier === activeState.currentTier ? 'true' : 'false');
        opt.innerHTML = '<span>' + m.label + '</span><span class="muk-quality-sub">' + m.sub + '</span>';
        opt.addEventListener('click', function (ev) {
          ev.stopPropagation();
          wrap.classList.remove('open');
          switchTier(tier);
        });
        menuEl.appendChild(opt);
      });
    }

    wrap.style.display = 'inline-flex';
  }

  function switchTier(nextTier) {
    if (!activeState.videoEl || !activeState.slug) return;
    if (nextTier === activeState.currentTier) return;

    preferredTier = nextTier;
    try { sessionStorage.setItem('muk_video_quality', nextTier); } catch (e) {}

    var v = activeState.videoEl;
    var resumeTime = v.currentTime || 0;
    var wasPaused = v.paused;
    var wasMuted = v.muted;
    var playbackRate = v.playbackRate || 1;

    activeState.currentTier = nextTier;
    activeState.switching = true;
    renderQualityMenu();

    var loadingEl = document.getElementById('videoModalLoading');
    if (loadingEl) loadingEl.style.display = 'grid';

    var nextUrl = buildStreamUrl(activeState.slug, nextTier);
    var restored = false;

    var onMeta = function () {
      if (restored) return;
      restored = true;
      v.removeEventListener('loadedmetadata', onMeta);
      try {
        if (resumeTime > 0 && (!v.duration || resumeTime < v.duration)) {
          v.currentTime = resumeTime;
        }
      } catch (e) {}
      v.muted = wasMuted;
      v.playbackRate = playbackRate;
      activeState.switching = false;
      if (!wasPaused) {
        v.play().catch(function () {});
      }
    };

    v.addEventListener('loadedmetadata', onMeta);
    v.src = nextUrl;
    v.load();
  }

  function attachVideoFallback(videoEl) {
    if (videoEl.__mukPlayerBound) return;
    videoEl.__mukPlayerBound = true;

    videoEl.addEventListener('error', function () {
      if (activeState.fallbackSrc && videoEl.src && videoEl.src.indexOf(STREAM_BASE) === 0) {
        var fb = activeState.fallbackSrc;
        activeState.slug = null;
        renderQualityMenu();
        videoEl.src = fb;
        videoEl.play().catch(function () {});
      }
    });
  }

  function upgradeModalOpen() {
    var videoEl = document.getElementById('videoModalVideo') || document.getElementById('videoModalNative');
    if (!videoEl) return;

    attachVideoFallback(videoEl);
    ensureQualityWidget(videoEl);

    // Wrap global openVideoModal (index, sound, colour, design, landing pages)
    if (typeof window.openVideoModal === 'function' && !window.openVideoModal.__mukWrapped) {
      var origOpen = window.openVideoModal;
      var wrapped = function (source, title, role, externalUrl, igUrl) {
        var slug = (window.location.protocol !== 'file:') ? extractSlug(source) : null;
        if (slug) {
          var tier = chooseInitialTier(slug);
          activeState.slug = slug;
          activeState.fallbackSrc = source;
          activeState.currentTier = tier;
          activeState.videoEl = videoEl;
          origOpen.call(this, buildStreamUrl(slug, tier), title, role, externalUrl, igUrl);
          renderQualityMenu();
        } else {
          activeState.slug = null;
          activeState.fallbackSrc = null;
          origOpen.apply(this, arguments);
          renderQualityMenu();
        }
      };
      wrapped.__mukWrapped = true;
      window.openVideoModal = wrapped;
    }

    // Wrap openCreatorModal (creators.html)
    if (typeof window.openCreatorModal === 'function' && !window.openCreatorModal.__mukWrapped) {
      var origCreator = window.openCreatorModal;
      var wrappedCreator = function (opts) {
        var src = opts && opts.videoSrc;
        var slug = (src && window.location.protocol !== 'file:') ? extractSlug(src) : null;
        if (slug) {
          var tier = chooseInitialTier(slug);
          activeState.slug = slug;
          activeState.fallbackSrc = src;
          activeState.currentTier = tier;
          activeState.videoEl = videoEl;
          var nextOpts = Object.assign({}, opts, { videoSrc: buildStreamUrl(slug, tier) });
          origCreator.call(this, nextOpts);
          renderQualityMenu();
        } else {
          activeState.slug = null;
          activeState.fallbackSrc = null;
          origCreator.apply(this, arguments);
          renderQualityMenu();
        }
      };
      wrappedCreator.__mukWrapped = true;
      window.openCreatorModal = wrappedCreator;
    }

    // Hide quality widget on modal close
    if (typeof window.closeVideoModal === 'function' && !window.closeVideoModal.__mukWrapped) {
      var origClose = window.closeVideoModal;
      var wrappedClose = function () {
        origClose.apply(this, arguments);
        var wrap = document.getElementById('mukQualityWrap');
        if (wrap) wrap.classList.remove('open');
      };
      wrappedClose.__mukWrapped = true;
      window.closeVideoModal = wrappedClose;
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () { setTimeout(upgradeModalOpen, 0); });
  } else {
    setTimeout(upgradeModalOpen, 0);
  }
})();
