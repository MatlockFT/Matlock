(() => {
  const version = '20261208-reading-position';
  const head = document.head;

  function loadStyle(href) {
    if (document.querySelector(`link[href^="${href}"]`)) return;
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = `${href}?v=${version}`;
    link.dataset.writerUxStyle = '';
    head.appendChild(link);
  }

  function loadScript(src) {
    return new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = `${src}?v=${version}`;
      script.async = false;
      script.onload = resolve;
      script.onerror = () => reject(new Error(`Could not load ${src}`));
      head.appendChild(script);
    });
  }

  loadStyle('/assets/writer-ux.css');
  loadStyle('/assets/writer-splitflow.css');
  loadScript('/assets/writer-wordtools-core.js')
    .then(() => loadScript('/assets/writer-ux.js'))
    .then(() => loadScript('/assets/writer-splitflow.js'))
    .catch(error => {
      console.error('[Writer]', error);
      const app = document.querySelector('[data-writer-app]');
      if (app) app.dataset.writerLayoutReady = 'true';
      window.dispatchEvent(new Event('matlock-writer:layout-ready'));
    });
})();
