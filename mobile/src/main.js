import { createApp } from 'vue'
import App from './App.vue'
import './styles.css'

createApp(App).mount('#app')

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  let refreshingForUpdate = false
  const reloadOnce = () => {
    if (refreshingForUpdate) return
    refreshingForUpdate = true
    window.location.reload()
  }
  navigator.serviceWorker.addEventListener('controllerchange', reloadOnce)
  navigator.serviceWorker.addEventListener('message', (event) => {
    if (event?.data?.type === 'sw-updated') reloadOnce()
  })

  window.addEventListener('load', () => {
    const base = import.meta.env.BASE_URL
    navigator.serviceWorker
      .register(`${base}sw.js`, { scope: base, updateViaCache: 'none' })
      .then((registration) => {
        const checkForUpdate = () => registration.update().catch(() => {})
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'visible') checkForUpdate()
        })
        window.addEventListener('focus', checkForUpdate)
        setInterval(checkForUpdate, 5 * 60 * 1000)
      })
      .catch((err) => console.warn('[pwa] service worker registration failed:', err))
  })
}
