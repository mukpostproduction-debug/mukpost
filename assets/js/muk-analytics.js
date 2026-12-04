/**
 * Muk Post — Studio Analytics, Team Exclusion & Two-Stage Funnel Bridge (G-J0VH574JS1)
 * 1. Team Exclusion: ?team=1 / ?notrack=1 sets localStorage.muk_team_exclude='1' + 10-year cookie,
 *    disables GA4 measurement, cleans URL parameters, and displays confirmation toast.
 * 2. First-Touch Attribution: Persists initial utm_* + external referrer in sessionStorage (muk_first_touch_v1)
 *    and injects attribution fields into all Muk Post Studio Intake AJAX submissions.
 * 3. Conversion Telemetry: Fires deduplicated GA4 events (generate_lead, phone_click, email_click,
 *    cta_click, lead_magnet_download) and binds all Stage-1 .js-muk-inline-quote forms site-wide.
 */
(function () {
  'use strict';

  if (window.__MUK_ANALYTICS_BOOTED) return;
  window.__MUK_ANALYTICS_BOOTED = true;

  var GA4_ID = 'G-J0VH574JS1';
  var TEAM_KEY = 'muk_team_exclude';
  var FIRST_TOUCH_KEY = 'muk_first_touch_v1';
  var TEAM_COOKIE = 'muk_team_exclude=1; Path=/; Max-Age=315360000; SameSite=Lax';
  var MUK_INTAKE_ENDPOINT = 'https://mukpost-intake.jackson-1eb.workers.dev/api/submit-inquiry';
  window.MUK_INTAKE_ENDPOINT = MUK_INTAKE_ENDPOINT;

  function hasTeamUrlParam() {
    try {
      var p = new URLSearchParams(window.location.search || '');
      var t = (p.get('team') || '').toLowerCase();
      var nt = (p.get('notrack') || '').toLowerCase();
      return t === '1' || t === 'true' || t === 'exclude' || nt === '1' || nt === 'true';
    } catch (e) {
      var s = window.location.search || '';
      return s.indexOf('team=1') !== -1 || s.indexOf('notrack=1') !== -1;
    }
  }

  function isTeamExcluded() {
    if (window.__MUK_IS_TEAM === true) return true;
    if (hasTeamUrlParam()) return true;
    try {
      if ((document.cookie || '').indexOf('muk_team_exclude=1') !== -1) return true;
    } catch (e) {}
    try {
      if (localStorage.getItem(TEAM_KEY) === '1') return true;
    } catch (e) {}
    return false;
  }

  function lockTeamExclusion() {
    window.__MUK_IS_TEAM = true;
    window['ga-disable-' + GA4_ID] = true;
    try { localStorage.setItem(TEAM_KEY, '1'); } catch (e) {}
    try { document.cookie = TEAM_COOKIE; } catch (e) {}
  }

  function cleanTeamUrl() {
    try {
      if (!window.history || typeof window.history.replaceState !== 'function') return;
      var url = new URL(window.location.href);
      var changed = false;
      ['team', 'notrack'].forEach(function (k) {
        if (url.searchParams.has(k)) {
          url.searchParams.delete(k);
          changed = true;
        }
      });
      if (changed) {
        var qs = url.searchParams.toString();
        window.history.replaceState({}, document.title, url.pathname + (qs ? '?' + qs : '') + url.hash);
      }
    } catch (e) {}
  }

  function showTeamBanner() {
    var render = function () {
      if (document.getElementById('mukTeamExcludeBanner')) return;
      var el = document.createElement('div');
      el.id = 'mukTeamExcludeBanner';
      el.setAttribute('role', 'status');
      el.style.cssText = 'position:fixed;bottom:20px;left:50%;transform:translateX(-50%);z-index:99999;background:#111111;color:#ffffff;border:1px solid #10B981;border-radius:4px;padding:14px 18px;font-family:Inter,-apple-system,sans-serif;font-size:14px;line-height:1.45;max-width:520px;width:calc(100% - 32px);display:flex;align-items:center;gap:12px;';
      el.innerHTML =
        '<span style="width:8px;height:8px;border-radius:50%;background:#10B981;flex-shrink:0;"></span>' +
        '<div style="flex:1;"><strong style="display:block;color:#ffffff;font-size:13px;letter-spacing:0.04em;text-transform:uppercase;">Studio Device Excluded</strong>' +
        '<span style="color:#aaaaaa;font-size:13px;">Visits and test clicks from this browser are excluded from Muk Post Google Analytics.</span></div>' +
        '<button type="button" aria-label="Dismiss" style="background:none;border:none;color:#888888;cursor:pointer;font-size:18px;padding:4px;" onclick="this.parentNode.remove()">&times;</button>';
      document.body.appendChild(el);
      setTimeout(function () { if (el && el.parentNode) el.parentNode.removeChild(el); }, 8000);
    };
    if (document.body) render();
    else document.addEventListener('DOMContentLoaded', render);
  }

  var urlTriggered = hasTeamUrlParam();
  if (urlTriggered || isTeamExcluded()) {
    lockTeamExclusion();
    if (urlTriggered) {
      cleanTeamUrl();
      showTeamBanner();
    }
  } else {
    // Ensure dataLayer & gtag are initialized on pages even before async script resolves
    window.dataLayer = window.dataLayer || [];
    if (typeof window.gtag !== 'function') {
      window.gtag = function () { window.dataLayer.push(arguments); };
      window.gtag('js', new Date());
      window.gtag('config', GA4_ID);
      if (!document.querySelector('script[src*="googletagmanager.com/gtag/js"]')) {
        var s = document.createElement('script');
        s.async = true;
        s.src = 'https://www.googletagmanager.com/gtag/js?id=' + GA4_ID;
        document.head.appendChild(s);
      }
    }
  }

  function getParam(name) {
    try { return new URLSearchParams(window.location.search || '').get(name) || ''; }
    catch (e) { return ''; }
  }

  function isExternalRef(ref) {
    if (!ref) return false;
    try {
      var h = new URL(ref).hostname.toLowerCase().replace(/^www\./, '');
      var cur = (window.location.hostname || '').toLowerCase().replace(/^www\./, '');
      if (!h || h === cur || h.endsWith('mukpost.com') || h === 'localhost' || h === '127.0.0.1') return false;
      return true;
    } catch (e) { return false; }
  }

  function captureAttribution() {
    var ref = document.referrer || '';
    var extRef = isExternalRef(ref) ? ref : '';
    var utmSource = getParam('utm_source');
    var utmMedium = getParam('utm_medium');
    var utmCampaign = getParam('utm_campaign');
    var utmTerm = getParam('utm_term');
    var utmContent = getParam('utm_content');
    var gclid = getParam('gclid');
    var hasParams = Boolean(utmSource || utmMedium || utmCampaign || utmTerm || utmContent || gclid);

    var stored = null;
    try {
      var raw = sessionStorage.getItem(FIRST_TOUCH_KEY);
      if (raw) stored = JSON.parse(raw);
    } catch (e) {}

    if (hasParams || (!stored && extRef) || !stored) {
      var next = {
        landing_page: (stored && stored.landing_page) || (window.location.pathname || '/'),
        referrer: (stored && stored.referrer) || extRef || 'direct',
        utm_source: utmSource || (stored && stored.utm_source) || '',
        utm_medium: utmMedium || (stored && stored.utm_medium) || '',
        utm_campaign: utmCampaign || (stored && stored.utm_campaign) || '',
        utm_term: utmTerm || (stored && stored.utm_term) || '',
        utm_content: utmContent || (stored && stored.utm_content) || '',
        gclid: gclid || (stored && stored.gclid) || ''
      };
      try { sessionStorage.setItem(FIRST_TOUCH_KEY, JSON.stringify(next)); } catch (e) {}
      return next;
    }
    return stored;
  }

  var initialAttr = captureAttribution();

  window.mukGetAttribution = function () {
    var a = captureAttribution() || initialAttr || {};
    return {
      source_page: window.location.pathname || '/',
      landing_page: a.landing_page || window.location.pathname || '/',
      first_touch_referrer: a.referrer || 'direct',
      utm_source: a.utm_source || 'direct',
      utm_medium: a.utm_medium || 'none',
      utm_campaign: a.utm_campaign || 'none',
      utm_term: a.utm_term || '',
      utm_content: a.utm_content || '',
      gclid: a.gclid || ''
    };
  };

  var recentEvents = {};
  window.mukTrackEvent = function (eventName, params) {
    if (isTeamExcluded()) return;
    var label = (params && (params.event_label || params.form_id || params.cta_destination)) || '';
    var dedupeKey = eventName + '::' + label;
    var now = Date.now();
    if (recentEvents[dedupeKey] && now - recentEvents[dedupeKey] < 900) return;
    recentEvents[dedupeKey] = now;

    var attr = window.mukGetAttribution();
    var merged = Object.assign({
      page_path: window.location.pathname || '/',
      utm_source: attr.utm_source,
      utm_medium: attr.utm_medium,
      utm_campaign: attr.utm_campaign
    }, params || {});

    window.dataLayer = window.dataLayer || [];
    window.dataLayer.push(Object.assign({ event: eventName }, merged));
    if (typeof window.gtag === 'function') {
      window.gtag('event', eventName, merged);
    }
  };

  // Delegate click tracking for tel:, mailto:, primary CTAs, and lead magnet downloads
  document.addEventListener('click', function (e) {
    if (isTeamExcluded()) return;
    var el = e.target && e.target.closest ? e.target.closest('a, button') : null;
    if (!el) return;

    var href = (el.getAttribute && el.getAttribute('href')) || '';
    if (href.indexOf('tel:') === 0) {
      window.mukTrackEvent('phone_click', {
        event_label: href.replace(/^tel:/i, '').trim(),
        contact_method: 'phone'
      });
      return;
    }
    if (href.indexOf('mailto:') === 0) {
      window.mukTrackEvent('email_click', {
        event_label: href.replace(/^mailto:/i, '').split('?')[0].trim(),
        contact_method: 'email'
      });
      return;
    }
    if ((el.hasAttribute('download') || /\.zip(\?|$)/i.test(href)) && !el.hasAttribute('data-muk-skip-dl-track')) {
      var fn = href.split('/').pop() || 'archive.zip';
      window.mukTrackEvent('lead_magnet_download', {
        event_label: fn,
        file_name: fn
      });
      return;
    }
    if (
      el.hasAttribute('data-inquiry') ||
      el.classList.contains('nav-contact-btn') ||
      el.classList.contains('mobile-contact-btn') ||
      el.classList.contains('hero-cta-primary') ||
      href === '#contact' ||
      href === '#intake'
    ) {
      if (el.type === 'submit') return;
      var txt = (el.innerText || el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 80);
      window.mukTrackEvent('cta_click', {
        event_label: txt || href || 'cta',
        cta_destination: href || 'inquiry_modal'
      });
    }
  }, true);

  // Bind Stage-1 Inline 4-Field Quote Forms (.js-muk-inline-quote) & Global Nav Dropdowns + Keyboard Cards
  function bindInteractiveComponents() {
    // 1. Stage-1 Inline Quote Forms
    document.querySelectorAll('form.js-muk-inline-quote').forEach(function (form) {
      if (form.__mukBound) return;
      form.__mukBound = true;

      form.addEventListener('submit', async function (ev) {
        ev.preventDefault();
        var gotcha = form.querySelector('input[name="_gotcha"]');
        if (gotcha && gotcha.value) return;

        var nameInput = form.querySelector('input[name="name"]');
        var emailInput = form.querySelector('input[name="email"]');
        var serviceSelect = form.querySelector('select[name="service_needed"]');
        var notesInput = form.querySelector('textarea[name="project_details"]');
        var submitBtn = form.querySelector('button[type="submit"]');
        var errorEl = form.querySelector('.inline-quote-error');
        var wrapCard = form.closest('.inline-quote-card');
        var successEl = wrapCard ? wrapCard.querySelector('.inline-quote-success') : null;

        var nameVal = nameInput ? nameInput.value.trim() : '';
        var emailVal = emailInput ? emailInput.value.trim() : '';
        var serviceVal = serviceSelect ? serviceSelect.value : 'Post-Production Quote';
        var notesVal = notesInput ? notesInput.value.trim() : '';

        if (!nameVal) {
          if (errorEl) { errorEl.textContent = 'Please enter your name.'; errorEl.style.display = 'block'; }
          if (nameInput) nameInput.focus();
          return;
        }
        if (!emailVal || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailVal)) {
          if (errorEl) { errorEl.textContent = 'Please enter a valid email address.'; errorEl.style.display = 'block'; }
          if (emailInput) emailInput.focus();
          return;
        }
        if (errorEl) errorEl.style.display = 'none';

        var origBtnHtml = submitBtn ? submitBtn.innerHTML : 'Request Quote';
        if (submitBtn) {
          submitBtn.disabled = true;
          submitBtn.textContent = 'Sending Request...';
        }

        var attr = window.mukGetAttribution();
        var payload = {
          type: 'quick_quote',
          formId: form.id || 'inline_stage1_quote',
          _replyto: emailVal,
          _subject: '[Muk Post Quote Request] ' + serviceVal + ' — ' + nameVal,
          'Client Name': nameVal,
          'Contact Email': emailVal,
          'Service Needed': serviceVal,
          'Brief / Timeline / Links (Optional)': notesVal || 'Will share details on discovery call / follow-up',
          'Source Page': attr.source_page,
          'Landing Page': attr.landing_page,
          'First-Touch Referrer': attr.first_touch_referrer,
          'UTM Source': attr.utm_source,
          'UTM Medium': attr.utm_medium,
          'UTM Campaign': attr.utm_campaign,
          'GCLID': attr.gclid || ''
        };

        try {
          var res = await fetch(form.getAttribute('action') || MUK_INTAKE_ENDPOINT, {
            method: 'POST',
            headers: { 'Accept': 'application/json', 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
          });

          if (res.ok) {
            window.mukTrackEvent('generate_lead', {
              form_id: form.id || 'inline_stage1_quote',
              service_needed: serviceVal,
              event_label: serviceVal
            });
            form.style.display = 'none';
            if (successEl) {
              var nameSpan = successEl.querySelector('.js-confirm-name');
              var emailSpan = successEl.querySelector('.js-confirm-email');
              if (nameSpan) nameSpan.textContent = nameVal;
              if (emailSpan) emailSpan.textContent = emailVal;
              successEl.style.display = 'block';
            }
            form.reset();
          } else {
            if (errorEl) {
              errorEl.innerHTML = 'Unable to submit right now. Email <a href="mailto:contact@mukpost.com" style="color:#ffffff;text-decoration:underline;">contact@mukpost.com</a> or call <a href="tel:+16479476292" style="color:#ffffff;text-decoration:underline;">+1 (647) 947-6292</a>.';
              errorEl.style.display = 'block';
            }
          }
        } catch (err) {
          if (errorEl) {
            errorEl.innerHTML = 'Network error. Email <a href="mailto:contact@mukpost.com" style="color:#ffffff;text-decoration:underline;">contact@mukpost.com</a> or call <a href="tel:+16479476292" style="color:#ffffff;text-decoration:underline;">+1 (647) 947-6292</a>.';
            errorEl.style.display = 'block';
          }
        } finally {
          if (submitBtn) {
            submitBtn.disabled = false;
            submitBtn.innerHTML = origBtnHtml;
          }
        }
      });
    });

    // 2. Global Services Dropdown Toggle (Click + Escape + Outside Click)
    document.querySelectorAll('.nav-dropdown').forEach(function (dd) {
      if (dd.__mukBound) return;
      dd.__mukBound = true;
      var btn = dd.querySelector('.nav-dropdown-btn');
      if (!btn) return;
      btn.addEventListener('click', function (ev) {
        ev.stopPropagation();
        var willOpen = !dd.classList.contains('open');
        document.querySelectorAll('.nav-dropdown.open').forEach(function (other) {
          other.classList.remove('open');
          var ob = other.querySelector('.nav-dropdown-btn');
          if (ob) ob.setAttribute('aria-expanded', 'false');
        });
        dd.classList.toggle('open', willOpen);
        btn.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
      });
    });

    document.addEventListener('click', function (ev) {
      document.querySelectorAll('.nav-dropdown.open').forEach(function (dd) {
        if (!dd.contains(ev.target)) {
          dd.classList.remove('open');
          var b = dd.querySelector('.nav-dropdown-btn');
          if (b) b.setAttribute('aria-expanded', 'false');
        }
      });
    });

    document.addEventListener('keydown', function (ev) {
      if (ev.key === 'Escape') {
        document.querySelectorAll('.nav-dropdown.open').forEach(function (dd) {
          dd.classList.remove('open');
          var b = dd.querySelector('.nav-dropdown-btn');
          if (b) b.setAttribute('aria-expanded', 'false');
        });
        var drawer = document.getElementById('mobileDrawer');
        var mBtn = document.getElementById('mobileMenuBtn');
        if (drawer && drawer.classList.contains('open')) {
          drawer.classList.remove('open');
          if (mBtn) mBtn.innerHTML = '<i class="fa-solid fa-bars" aria-hidden="true"></i>';
        }
      }
    });

    // 3. Keyboard Enter / Space support for interactive video cards (.film, .work-video-card, .creator-work-card)
    document.querySelectorAll('.film[role="button"], .work-video-card[role="button"], .creator-work-card[role="button"]').forEach(function (card) {
      if (card.__mukKeyBound) return;
      card.__mukKeyBound = true;
      card.addEventListener('keydown', function (ev) {
        if (ev.key === 'Enter' || ev.key === ' ') {
          ev.preventDefault();
          card.click();
        }
      });
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bindInteractiveComponents);
  } else {
    bindInteractiveComponents();
  }

  // Load multi-resolution cinema player upgrade (720p preset / 1080p HD / 4K UHD)
  if (!window.__MUK_PLAYER_BOOTED && !document.querySelector('script[src*="muk-video-player.js"]')) {
    var vp = document.createElement('script');
    vp.src = 'assets/js/muk-video-player.js';
    vp.defer = true;
    (document.head || document.documentElement).appendChild(vp);
  }
})();
