# The Scrivener's Desk

A blog where every post is a sealed letter lying on a wooden desk. Click a letter and it lifts off the desk, the wax seal cracks, and the paper unfolds. The newest letters stay on the desk; older ones are kept in the chest.

Readers can also drag letters around the desk, and drop them into the chest to put them away. In the chest, "Set on desk" takes any letter back out, even an old one. "Tidy the desk" puts everything back in its original spot. Each reader's arrangement is saved in their own browser, so it never changes what other visitors see. On phones, press and hold a letter to pick it up. With a keyboard, use the arrow keys to move a letter and Delete to put it in the chest.

There is no build step. It's plain HTML, CSS and JavaScript, and the site reads your Markdown files directly.

## Writing a new letter

1. Copy `letters/_template.md` to a new file, e.g. `letters/2027-01-05-a-new-year.md`.
2. Fill in the top section and write your letter below it:

   ```markdown
   ---
   title: A New Year
   date: 2027-01-05
   seal: red
   tags: [seasons]
   ---
   Write your letter here. Leave a blank line between paragraphs.
   ```

3. Add the filename to `letters/index.json`. The order there doesn't matter; letters are sorted by date.

That's it. The newest letters go on the desk, and the rest slide into the chest.

### Options at the top of a letter

| Field         | What it does                                                   |
|---------------|----------------------------------------------------------------|
| `title`       | The letter's title (required)                                  |
| `date`        | `YYYY-MM-DD` (required, used for sorting)                      |
| `seal`        | Seal color: `red`, `gold`, `green`, `blue`, `black`, `purple`, or any you add |
| `sealInitial` | The letter pressed into this seal (default from config)        |
| `tags`        | `[travels, musings]`. Kept in the page but hidden from readers; also used by `tagSeals`         |
| `greeting`    | Overrides "My dear Reader,"                                    |
| `closing`     | Overrides "Thy faithful correspondent,"                        |
| `signature`   | Overrides the signature                                        |
| `draft`       | `true` hides the letter                                        |

### Markdown you can use

Paragraphs, `# Heading`, `*italic*`, `**bold**`, `[link](https://…)`, `![image](images/photo.jpg)`, `> quotes`, `- lists`, `1. lists`, and `---` for a divider. Dividers, bullet dots and the line beside quotes are drawn as hand-inked pen marks, slightly different in every letter.

## Site settings

Everything is in `js/config.js`: the site title, subtitle, greeting, sign-off, signature, the initial on the seal, how many letters stay on the desk (`deskCount`), and the seal colors.

**Your own seals:** add a color under `seals` (a light, base and dark shade), then use it with `seal: yourname`. To color seals by tag, fill in `tagSeals`, e.g. `{ travels: "green" }`.

## Previewing on your computer

Browsers won't let the page read the letter files when you open `index.html` directly, so run a tiny local server from this folder:

```bash
ruby -run -e httpd . -p 8642
```

Then visit http://localhost:8642. (Any static server works, e.g. `python3 -m http.server` or `npx serve`.)

## Putting it online

Upload the whole folder to any static host. Two free options:

- **GitHub Pages:** push the folder to a repository, then turn on Pages under Settings → Pages.
- **Netlify:** drag the folder onto https://app.netlify.com/drop.

## Files

```
index.html          the page
css/style.css       all the styling (desk, parchment, seal, chest)
js/config.js        your settings
js/markdown.js      reads the letter files
js/app.js           the desk, the chest, and the seal-break/unfold animation
letters/            your letters (*.md) and index.json
fonts/              Aquiline Two (the handwritten letters)
images/desk.webp    the desk surface
```

Readers' "plain text" choice and which letters they've opened (cracked seals) are remembered in their browser.
