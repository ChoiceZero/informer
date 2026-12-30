// Interface text is written in English where it is used. A file in languages/ maps that text to its
// translation, so a missing entry shows English. Shared by the app, the published site and the server.
export const LANGUAGES = { en: 'English', es: 'Español', fr: 'Français', de: 'Deutsch' }

export const pickLanguage = (wanted) => wanted.map((code) => String(code).toLowerCase().split('-')[0]).find((code) => Object.hasOwn(LANGUAGES, code)) ?? 'en'

const fill = (text, values) => text.replace(/\{(\w+)\}/g, (all, key) => values[key] ?? all)

// say`Deleted ${name}` keeps the text "Deleted {0}" and the values apart, so either side can translate it.
export const say = (text, ...values) => {
  const parts = { text: Array.isArray(text) ? text.reduce((all, part, i) => `${all}{${i - 1}}${part}`) : text, values }
  return { ...parts, toString: () => fill(parts.text, values) }
}

export function translator(language, texts = {}) {
  const rules = new Intl.PluralRules(language)
  const number = new Intl.NumberFormat(language)
  return {
    // t('Text') or t`Text with ${value}`
    t(text, ...values) {
      const said = say(text, ...values)
      return fill(texts[said.text] ?? said.text, values)
    },
    // Languages list both forms under the English plural: "{n} words": ["{n} mot", "{n} mots"]
    plural(n, one, other) {
      const forms = texts[other] ?? [one, other]
      return fill(forms[rules.select(n) === 'one' ? 0 : 1], { n: number.format(n) })
    },
  }
}
