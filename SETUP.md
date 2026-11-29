# Secret Santa 2026: setup guide

This takes about 15 minutes. You'll need a Google account and a GitHub account.

**What's in this folder**

| File | What it is |
|---|---|
| `index.html` | The whole web page. It also holds the draw, which is scrambled so nobody can read it at a glance. |
| `Code.gs` | The small Google Apps Script that saves everyone's letters in a Google Sheet. |
| `draw.mjs` | Makes a new random draw and writes it into `index.html`. It only ever prints `PASS` or `FAIL`. |
| `SETUP.md` | This guide. |

The draw is already in `index.html` and has been checked. **Don't open `index.html` to look for it**, and don't paste it anywhere that would decode it. It's scrambled, not encrypted, so it would only take effort to read it. Nobody, you included, knows who drew whom.

---

## 1. Create the Google Sheet

1. Go to <https://sheets.new>. This opens a new, blank spreadsheet.
2. Name it something like **Secret Santa 2026**.
3. You don't need to add anything. The script creates a tab called **Wishes** with the columns `name | wish1 | wish2 | updated | meal | movie | link1 | link2 | photo1 | photo2` the first time it runs. (`meal`, `movie`, `link1`, `link2`, `photo1` and `photo2` were added later and always come after `updated`. Never reorder columns A–D.)

## 2. Add the script

1. In the sheet, open **Extensions → Apps Script**.
2. Delete the starter code in `Code.gs` and paste in the whole contents of this folder's `Code.gs`.
3. Click the disk icon to save. Name the project whatever you like.

## 3. Deploy it as a web app

1. Click **Deploy → New deployment**.
2. Click the cog next to "Select type" and choose **Web app**.
3. Set these options:
   - **Description:** Secret Santa (anything works)
   - **Execute as:** **Me**
   - **Who has access:** **Anyone**. The page has no logins, so the script must accept requests from anyone with the link.
4. Click **Deploy**.
5. Google will ask you to authorise the script:
   1. Choose your account.
   2. You'll see a "Google hasn't verified this app" screen, because it's your own script. Click **Advanced → Go to … (unsafe)**.
   3. Click **Allow**.
6. Copy the **Web app URL**. It looks like `https://script.google.com/macros/s/AKfy…/exec`.

**Quick test:** open that URL in a browser. You should see `{"ok":true,"letters":[]}`.

> **If you change `Code.gs` later**, go to **Deploy → Manage deployments → ✏️ Edit**, set **Version: New version**, then click **Deploy**. This keeps the same URL. Choosing "New deployment" again gives you a *different* URL.

## 4. Connect the page to the sheet

1. Open `index.html` in a text editor (VS Code, TextEdit in plain-text mode, etc.).
2. Near the top of the `<script>` section, find:
   ```js
   const SHEET_URL = '';
   ```
3. Paste your URL between the quotes:
   ```js
   const SHEET_URL = 'https://script.google.com/macros/s/AKfy…/exec';
   ```
4. Save the file.

While `SHEET_URL` is empty, the page runs in **demo mode**. Letters are saved only in that one browser, and a small "Demo mode" badge shows at the bottom. Once the URL is filled in, the badge disappears.

> To test locally after adding the URL, run a tiny local server instead of double-clicking the file: `python3 -m http.server` in this folder, then open <http://localhost:8000>.

## 5. Put it on GitHub Pages

1. Create a new **public** repository on GitHub named **`secret-santa-2026`**. Don't add a README.
2. Push the files from a terminal in this folder:
   ```bash
   git init
   git add index.html
   git commit -m "Secret Santa 2026"
   git branch -M main
   git remote add origin https://github.com/Fonyx/secret-santa-2026.git
   git push -u origin main
   ```
   Uploading just `index.html` is all the page needs. You can add `Code.gs`, `draw.mjs` and `SETUP.md` too if you want them kept there. They don't contain the pairings.
3. On GitHub, go to the repo's **Settings → Pages**:
   - **Source:** Deploy from a branch
   - **Branch:** `main`, folder `/ (root)`, then **Save**
4. After a minute or two the page goes live at:
   **`https://fonyx.github.io/secret-santa-2026/`**

## 6. Share it

Send that one link to the family group. Everyone:

1. taps their name;
2. writes two wishes and seals the letter (they can edit it any time with **Edit my letter**);
3. watches the frosted globe count the letters ("X of 6"). It checks for new letters every 20 seconds;
4. once all 6 letters are in, or the deadline passes, shakes the globe to see who they're buying for.

The phone remembers who they are. **Not you?** at the bottom switches to someone else, which is handy if two people share a device.

---

## Changing things

All the settings are at the top of the `<script>` section in `index.html`:

```js
const SHEET_URL = '';                          // your Apps Script /exec URL
const BUDGET    = '$200 AUD';                  // shown on the reveal card
const DEADLINE  = '2026-12-07T23:59:59+11:00'; // letters close 7 Dec 2026, 23:59 Sydney time
```

- **Budget:** change the text, for example `'€120'`.
- **Deadline:** keep the format `YYYY-MM-DDTHH:MM:SS+11:00`. Sydney is UTC+11 in summer (AEDT), so keep `+11:00` for December dates. The date shown on the page ("Letters by 7 December 2026") updates automatically in every language.
- **Languages per person:** see the `PEOPLE` list just below. The first language is that person's "home" language, used for the buttons and labels. The story text slowly drifts through the others after a few seconds of no tapping.

After any edit, commit and push `index.html` again. GitHub Pages updates in a minute or two.

## Redoing the draw

Only do this if something has to change, for example if someone drops out. Everyone who has already shaken the globe would get a new person.

You need [Node.js](https://nodejs.org) 18 or newer.

```bash
node draw.mjs            # makes a new random draw and writes it into index.html  → PASS
node draw.mjs --check    # double-checks the draw in index.html                   → PASS
```

- The draw follows these rules: everyone gives one gift and gets one, nobody gets themselves, and nobody gets their partner (Nicholas ↔ Naghmeh, Jeni ↔ Ian, Neda ↔ Khasha).
- The script only prints **PASS** or **FAIL**. It never shows the pairings.
- If you change the people, update the names in **three** places: `PEOPLE` in `index.html`, `PEOPLE` in `Code.gs` (then redeploy, see the note in step 3), and `PEOPLE`/`PARTNERS` at the top of `draw.mjs`. Then run the draw again.
- If someone has already revealed and you redo the draw, they can tap **Shake again** to see their new person.

Then commit and push `index.html`.

## Translations

The German, French and Farsi text was machine-translated. **Please ask Naghmeh to review the Farsi** (and anyone handy for the German and French). All of the wording is in the `TEXT` block near the top of the script in `index.html`. Each line has `en`, `de`, `fa` and `fr` versions. Edit the text between the quotes, keeping the `{n}`, `{total}` and `{date}` placeholders as they are.

## Troubleshooting

- **"The North Pole post is a bit slow…" message:**
  - Check that `SHEET_URL` is the **/exec** URL, not the /dev URL.
  - Check that the deployment is set to **Anyone**.
  - Open the URL in a browser to make sure it answers.
- **A letter is wrong or stuck:** edit or delete the row in the **Wishes** tab of the sheet. The page picks up the change on the next check.
- **Starting fresh for testing:** delete the rows (not the header) in the Wishes tab. On a phone, use "Not you?", or clear the site's data in the browser.
