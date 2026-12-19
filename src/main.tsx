import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter,HashRouter } from 'react-router-dom'
import { App } from './app'
import { ShopProvider } from './store'
import './styles.css'
import './commerce.css'
import '@fontsource/inter/latin-400.css'
import '@fontsource/inter/latin-600.css'
import '@fontsource/inter/latin-700.css'
import '@fontsource/inter/latin-800.css'
import '@fontsource/barlow-condensed/latin-700.css'
import '@fontsource/barlow-condensed/latin-800.css'
import '@fontsource/barlow-condensed/latin-900.css'
import '@fontsource/noto-sans-tamil/tamil-400.css'
import '@fontsource/noto-sans-tamil/tamil-700.css'
import {hydrateCatalogue} from './api'
import {pagesPreview,siteAsset} from './data'

const Router=pagesPreview?HashRouter:BrowserRouter
hydrateCatalogue().finally(() => createRoot(document.getElementById('root')!).render(
  <StrictMode><Router><ShopProvider><App/></ShopProvider></Router></StrictMode>
))
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  const register=()=>navigator.serviceWorker.register(siteAsset('sw.js')).catch(console.error)
  if(document.readyState==='complete')void register()
  else window.addEventListener('load',register,{once:true})
}
