# Shahriar · Portfolio

A one-page static portfolio. Plain HTML/CSS/JS, so there's no build step.

- **Arrival:** your avatar pops up in the middle with a burst of shapes, your name spells itself out
  underneath, and the faces of the people who vouch for you appear below (once testimonials are switched
  on). Then they fly to the top of the page. The headline rises inside a ring of floating stickers, the stickers get pulled into the little
  icon in the headline, and your work slides up from below. Any scroll, click or key press skips it.
- **Home:** your name sits top-left, your avatar top-right and the faces top-centre. Hover or click a face
  to read that person's quote. Your project deck pins while you scroll, and each card peels up and away to
  show the next. The arrows and the arrow keys jump between cards, and the middle button switches to a grid.
  Further down are a "How I got here" card, a testimonial carousel, and a row of links: About me, Email me,
  Résumé and LinkedIn.
- **About:** the avatar and the About buttons blur the page and spill orange out of where you clicked.
  Your portrait flies in, followed by "Hi, I'm …", your bio, core strengths and experience. Closing pours
  the orange back into the corner.

## Files

- `index.html` holds all the content. Search for `✏️ EDIT` to find everything you need to fill in.
- `styles.css` holds the design. Colours and fonts are tokens at the top (`--orange`, `--ink`, `--paper`, …).
- `script.js` runs the arrival, the scroll-driven deck, the faces and quote card, the About overlay and the
  carousel. The intro stickers are the `STICKERS` list near the bottom; swap the emoji for your own.
- `assets/` holds your photo (`avatar.jpg`), résumé (`resume.pdf`) and the favicon.
  Project screenshots go in `assets/projects/`.

## Filling it in

1. **Photo:** `assets/avatar.jpg` (a 400×400 square crop) is used in three places: the header avatar, the
   "How I got here" card and the About portrait. Replace that file to change all three.
2. **Name, headline and phrases:** edit the `.signature` text, the `.opening-line`, and the
   `.rotating-phrase` lines. Icons for the phrases: `icon-ring`, `icon-square`, `icon-triangle`, `icon-blob`.
3. **Projects:** the deck holds six projects: Marriage Care BD, Hishab, Deening, Tajweed error detection,
   Alfaz, and Speech-to-text with diarization. Each `<article class="card">` sets `data-title`,
   `data-company`, `data-meta` (the small pill at the bottom right), its gradient (`--a/--b/--c`), its
   accent (`--accent`) and its link (`href`). Add `card-dark` for a dark card. A card's link can be a live
   site, a GitHub repo or a Google Play listing (Hishab's is), and the label screen readers hear follows it:
   "Visit the live site", "View on GitHub" or "Get it on Google Play".
   Screenshots live in `assets/projects/`. A website goes in the `<div class="browser">` block. A phone
   screen is `<div class="screen screen-1"><img …></div>`, with `screen-2` for a second phone, or
   `screen-solo` for a single centred phone (as on the diarization card). For a project with no screenshots
   yet, a sketched placeholder screen (`<div class="ui">` with `ui-bar`, `ui-hero`, `ui-line` and
   `ui-tiles` inside) still works.
   Tajweed's repository is private, so its card uses `data-private` and a `<div class="card-front">` instead
   of a link, and shows a lock. Adding or removing cards adjusts the scroll length on its own.
4. **Testimonials (hidden for now):** the `<section class="peers">` has a `hidden` attribute, so the
   carousel is left out, and so are the faces and quote card at the top of the page. When you have real
   quotes, replace the five placeholders under "From the people I've worked with", then delete `hidden`.
   The first four quotes also become the faces at the top of the page. Their initials come from the name
   before the "·". For a headshot instead, add `data-photo="assets/their-photo.jpg"` to that `<figure>`.
5. **About:** the bio, core strengths, "Where I've worked" and "Leadership & learning" lists are written from
   your résumé. Edit them in the About `<dialog>` when things change.
6. **Links:** email, LinkedIn and résumé are set. The résumé is `assets/resume.pdf`; replace that file to
   update it. These links appear twice: at the bottom of the home page and at the top of the About overlay.

Still to fill in: real testimonials (step 4). They stay hidden until then.

## Preview locally

```powershell
python -m http.server 5173
```

Then open http://localhost:5173.

## Deploy

The site is live at **https://ami-nai.github.io**, served by GitHub Pages from the `main` branch of
github.com/ami-nai/ami-nai.github.io. To update it, commit and push:

```powershell
git add -A
git commit -m "Describe the change"
git push
```

The live site refreshes about a minute after the push. `.nojekyll` tells GitHub to serve the files as they
are. The link-preview tags at the top of `index.html` (`canonical`, `og:url`, `og:image`) hold the full
address, so update them if the site ever moves.
