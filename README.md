# Hariprasad & Harshitha

The invitation runs as a static website. Guests only need the GitHub Pages link.

## Updating the invitation

In `data.json`, keep the event dates, wedding time and Plus Code at the top level. Use YYYY-MM-DD for dates and a time like `11:00 AM` in India Standard Time.

Edit the names, addresses and venue in both `en` (English) and `kn` (Kannada). Keep the town and state as the last two comma-separated parts of each venue. Update the shared Plus Code if the venue changes. The WhatsApp preview uses the English details.

Replace `song.mp3` to change the music. The invitation tries to start the song on load and retries on the first interaction if the browser blocks autoplay.

## Publishing on GitHub Pages

1. In the repository settings, open **Pages → Build and deployment → Source** and choose **GitHub Actions**.
2. Push the project to `main`. The workflow in `.github/workflows/pages.yml` renders the WhatsApp preview and updates its metadata from `data.json`, then publishes the generated `_site` folder. You can also run it from the Actions tab.
3. Open [the invitation](https://hariprasadpoojary.github.io/hariprasad-weds-harshitha/) and paste the link into a WhatsApp draft to check the preview. Previously shared links may show a cached image.

The root folder also works with branch-based Pages hosting. That mode uses the checked-in preview and HTML metadata, which can become stale when the details change. The workflow generates updated files only in the published artifact and never commits them back to the repository.

## Local preview

Serve the repository over HTTP, for example with `python -m http.server 8000 --bind 127.0.0.1` and open [localhost](http://127.0.0.1:8000/). Opening the file directly may prompt for the JSON file.

For a local copy of the generated site, use Node.js 22 and run the following from the repository root.

```sh
npm install --no-save --package-lock=false --ignore-scripts playwright@1.56.1
npx playwright install chromium
node tools/build.cjs
```

Check `_site/wedding-preview.jpg` and `_site/index.html`. The preview uses Google Fonts during rendering. The browser tooling is only needed to generate the preview.

## Project files

- `index.html` contains the invitation layout and inline SVG illustrations.
- `assets/` contains the responsive coastal backgrounds, palm leaves and devotional portrait. The bell cutouts depend on the two original background images and their dimensions.
- `invitation.css` controls typography, colors, responsive layouts and animations.
- `js/invitation.js` handles the data, countdown, calendars and sharing.
- `js/motion.js` controls the one-time visual hints, motion settings, scroll effects and visibility.
- `js/petals.js` draws the flowers and interactive ring.
- `js/scenery.js` handles the opening, waves, bells, diyas, palms and river.
- `js/audio.js` handles song playback and the fallback melody.
- `tools/` contains the Pages build and share-card styles.
