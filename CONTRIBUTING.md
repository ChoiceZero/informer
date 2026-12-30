# Contributing

Thank you for helping. For anything larger than a fix, open an [issue](https://github.com/ChoiceZero/informer/issues) first, so nobody writes code that does not fit.

## Set up

You need Node 22.12 or newer and git 2.41 or newer.

```sh
npm install
npm run dev
```

Open http://127.0.0.1:4600. The server restarts when a file in `server/` changes; reload the page for changes in `public/`. Your test documents are in `data/`, which git ignores. Delete that folder to start over.

```sh
npm test
```

The tests start a real server on a free port with a temporary data folder.

## Code

- There is no build step, no framework and no type checker. The browser loads the files in `public/` as they are.
- Look for an existing helper first: `public/ui.js` makes elements, dialogs, menus and icons, and `public/tokens.css` has every color, size and duration.
- Add a package only if writing it yourself would be worse. Its license must fit AGPL-3.0, and it must work without compiled parts, since one archive serves every processor.
- Logic that can be wrong in a way nobody notices needs a test.
- Pages may not load anything from other sites. The content security policy blocks it.

The table in the [README](README.md#code) says what is where.

## Texts and translations

Write English text where it is used, with `t('Save')`, ``t`Deleted ${name}` `` or `plural(n, '{n} word', '{n} words')`. Server errors use `new HttpError(400, 'Text')`, with the `say` tag if they contain a value. Then add the translations to every file in `public/languages/`. `npm test` lists what is missing or no longer used.

To add a language:

1. Add it to `LANGUAGES` in `public/i18n.js`.
2. Copy a file in `public/languages/` and translate the right side.
3. Translate `help`, `tutorials` and `privacy` in `public/help/`. Bold words are names of buttons, so they must match step 2.
4. Add its line to `public/crash.js`.

The Spanish, French and German texts still need a look from native speakers. Corrections are welcome.

## Pull requests

- One change per pull request, from a branch of your fork.
- Start commit messages and the title with a verb, as in "Add a changelog page". Titles become the release notes, so write them for people who use Informer.
- Add a screenshot if something looks different.
- CI has to pass.

Your contribution is published under the [AGPL-3.0](LICENSE), like the rest.

## Releases

Maintainers start the Release or Prerelease workflow by hand in the Actions tab. The version comes from the git tags, so do not change it in `package.json`.

By taking part you agree to the [code of conduct](CODE_OF_CONDUCT.md). Report security problems [in private](SECURITY.md).
