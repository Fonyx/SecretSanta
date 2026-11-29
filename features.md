features:

- [done] wish text overflow: wish boxes now grow to show the whole wish (no hidden scrolling)
- [done] text direction: set by the first letter typed (Farsi → right-to-left, English → left-to-right), only re-decided once the box is emptied
- [done, needs Code.gs redeploy] optional Christmas Day card after the letter: a meal/treat + a movie, shown to the whole family
  on the waiting/reveal screens. Stored in sheet columns E (meal), F (movie).
- [done, needs Code.gs redeploy] attach a photo: one per wish, shrunk on the phone to a small JPEG stored in sheet columns I (photo1), J (photo2); buttons hidden until the sheet supports photos
- [done, needs Code.gs redeploy] optional link box under each wish (sheet columns G link1, H link2; boxes stay hidden until the sheet supports them)
- [done] attach a link: web addresses in wishes/picks become tappable links (shortened to the site name)
- [done, needs Code.gs redeploy] wishes up to 200 characters (page stays at 80 until the sheet script reports 200)
- [done] Nick removed, adults only: 6 people, draw redone (PASS)
- optimise design for mobile as everyone will be using it there


- note, mum has already put her data in, all changes are now data aware

review notes (data safety):

- char limit: 80 is enforced in Code.gs (MAX_LEN) AND index.html. Update + redeploy Code.gs FIRST
  (Manage deployments → Edit → New version, same URL), then push index.html. Otherwise the sheet
  silently cuts longer wishes to 80 while the page says "sent".
- link: easiest data-safe option is turning URLs typed in a wish into tappable links on the reveal card.
  No sheet change needed. Needs the char limit raised first, since links are long.
- photo: needs Drive storage (re-authorise script), resizing images on the phone, a new column after
  `updated` (never shift A–D), and the photo saved separately so a failed upload can't wipe wishes.
- before any Code.gs change: File → Version history → name current version in the sheet as a backup.
