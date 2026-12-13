// Basic consent mode: do not contact Google before an explicit opt-in.
(() => {
  const { ga4Id: id, ga4Origin: origin } = document.currentScript?.dataset || {};
  if (!/^G-[A-Z0-9]+$/.test(id || '') || location.origin !== origin) return;

  const panel = document.querySelector('[data-cookie-consent]');
  const settings = document.querySelector('[data-cookie-settings]');
  const key = 'vendoplus:analytics-consent:v1';
  const lifetime = 180 * 24 * 60 * 60;
  const disabled = 'ga-disable-' + id;
  let loaded = false;
  let choice = null;

  function readChoice() {
    try {
      const { value, until } = JSON.parse(localStorage.getItem(key) || '{}');
      if (until > Date.now() && (value === 'allow' || value === 'deny')) return value;
    } catch { /* Missing/unavailable storage is opt-out by default. */ }
    return null;
  }

  function start() {
    if (loaded) return;
    loaded = true;
    window[disabled] = false;
    window.dataLayer = window.dataLayer || [];
    const gtag = window.gtag = function () { window.dataLayer.push(arguments); };
    const adsOff = { ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied' };
    gtag('consent', 'default', { ...adsOff, analytics_storage: 'denied' });
    gtag('consent', 'update', { ...adsOff, analytics_storage: 'granted' });
    gtag('js', new Date());
    const locationWithoutQuery = location.origin + location.pathname;
    let referrer = '';
    try { referrer = new URL(document.referrer).origin; } catch { /* Direct visit. */ }
    gtag('config', id, {
      allow_google_signals: false,
      allow_ad_personalization_signals: false,
      cookie_expires: lifetime,
      cookie_update: false,
      page_location: locationWithoutQuery,
      page_referrer: referrer,
    });
    const script = document.createElement('script');
    script.src = 'https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(id);
    script.async = true;
    document.head.append(script);
  }

  function stop() {
    window[disabled] = true;
    // Remove this site's GA cookies on both host-only and domain scopes.
    for (const raw of document.cookie.split(';')) {
      const name = raw.trim().split('=')[0];
      if (!/^_ga(?:_[A-Za-z0-9]+)?$/.test(name)) continue;
      const expired = name + '=; Max-Age=0; Path=/; Secure; SameSite=Lax';
      document.cookie = expired;
      document.cookie = expired + '; Domain=' + location.hostname;
    }
  }

  choice = readChoice();
  if (choice === 'allow') start();
  else stop();
  panel.hidden = choice !== null;
  settings.hidden = false;
  settings.addEventListener('click', () => {
    panel.hidden = false;
    panel.querySelector('button').focus();
  });
  for (const button of panel.querySelectorAll('[data-cookie-choice]')) {
    button.addEventListener('click', () => {
      const restoreFocus = document.activeElement === button;
      choice = button.dataset.cookieChoice;
      try { localStorage.setItem(key, JSON.stringify({ value: choice, until: Date.now() + lifetime * 1000 })); }
      catch { /* Keep choice for this page only. */ }
      panel.hidden = true;
      if (choice === 'allow') start();
      else {
        stop();
        if (loaded) { location.reload(); return; }
      }
      if (restoreFocus && settings.getBoundingClientRect().bottom <= innerHeight) settings.focus();
    });
  }
  window.addEventListener('storage', (event) => {
    if (event.key !== key && event.key !== null) return;
    const updated = readChoice();
    if (updated === choice) return;
    if (updated !== 'allow') stop();
    location.reload();
  });
  document.addEventListener('vendoplus:enquiry-sent', () => {
    if (choice === 'allow' && !window[disabled]) window.gtag('event', 'generate_lead', { send_to: id });
  });
})();
