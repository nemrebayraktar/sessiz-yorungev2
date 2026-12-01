/** Geliştirici portalı (`?gelistirici`): ayrı kayıt anahtarları kullanır, gerçek oyunun kaydına dokunmaz. */
export const DEV_MODE = typeof location !== 'undefined' && /[?&](gelistirici|dev)(=|&|$)/.test(location.search)
