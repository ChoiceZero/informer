// The language of this page: a published site says it in <html lang>, the app follows your choice or the browser.
import { pickLanguage, translator } from './i18n.js'

const inBrowser = typeof document !== 'undefined' // the server imports ui.js for its icons
const site = inBrowser && document.body.classList.contains('site')
export const language = !inBrowser ? 'en' : pickLanguage(site ? [document.documentElement.lang] : [localStorage.getItem('informer.language'), ...navigator.languages])

let texts = {}
if (language !== 'en') {
  try {
    texts = await (await fetch(new URL(`./languages/${language}.json`, import.meta.url))).json()
  } catch (error) {
    console.error(error) // English is readable, a blank page is not
  }
}
if (inBrowser) document.documentElement.lang = language
export const { t, plural } = translator(language, texts)
