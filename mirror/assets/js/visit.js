(() => {
  if (['', 'localhost', '127.0.0.1'].includes(location.hostname)) return;
  window.va = window.va || function () { (window.vaq = window.vaq || []).push(arguments); };
  window.va('beforeSend', (event) => ({ ...event, url: event.url.split('#')[0] }));
  const tag = document.createElement('script');
  tag.src = '/_vercel/insights/script.js';
  tag.defer = true;
  document.head.append(tag);
  window.ICOMO_VISIT = (name, data) => window.va('event', { name, data });
})();
