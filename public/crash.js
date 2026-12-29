// The last resort: says what happened when the app cannot draw anything, for example because a file did not load.
// It stands alone, without modules, and brings its own texts, since those may be what failed.
document.documentElement.classList.add('loading') // app.js takes it away once a page is shown

function crashed(event) {
  const app = document.getElementById('app')
  if (event.target instanceof Element && event.target.tagName !== 'SCRIPT') return // a missing image or style is not a crash
  if (app?.querySelector('.shell, .login, .empty')) return // app.js is running and shows its own errors
  const texts = {
    en: ['Informer did not start', 'Your documents on the server are safe. Reload the page. If that does not help, send the details to the person who runs this server.', 'Reload', 'Details'],
    es: ['Informer no se ha iniciado', 'Tus documentos están a salvo en el servidor. Recarga la página. Si no sirve, envía los detalles a quien administra este servidor.', 'Recargar', 'Detalles'],
    fr: ["Informer n'a pas démarré", "Vos documents sont en sécurité sur le serveur. Rechargez la page. Si cela ne suffit pas, envoyez les détails à la personne qui gère ce serveur.", 'Recharger', 'Détails'],
    de: ['Informer ist nicht gestartet', 'Deine Dokumente auf dem Server sind sicher. Lade die Seite neu. Wenn das nicht hilft, schicke die Details an die Person, die diesen Server betreibt.', 'Neu laden', 'Details'],
  }
  const code = String(localStorage.getItem('informer.language') ?? navigator.language).slice(0, 2)
  const [title, text, reload, details] = texts[code] ?? texts.en
  const error = event.reason ?? event.error
  const make = (tag, content, ...children) => Object.assign(document.createElement(tag), { textContent: content }, ...children)
  const box = make('div', '', { className: 'empty', role: 'alert' })
  const more = document.createElement('details')
  more.append(make('summary', details), make('pre', String(error?.stack ?? error ?? event.message ?? event.target.src)))
  box.append(make('h1', title), make('p', text), make('button', reload, { className: 'btn', onclick: () => location.reload() }), more)
  document.documentElement.classList.remove('loading')
  ;(app ?? document.body).replaceChildren(box)
}
addEventListener('error', crashed, true)
addEventListener('unhandledrejection', crashed)
