(() => {
  const host = window.location.hostname;
  const isLocal =
    host === 'localhost' ||
    host === '127.0.0.1' ||
    window.location.protocol === 'file:';

  window.__APP_CONFIG__ = Object.freeze({
    apiBaseUrl: isLocal ? 'http://localhost:3001/api' : '/api'
  });
})();
