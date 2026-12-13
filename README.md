# The Truth We Carry — One Night, Twelve Moments

A separate version of the story site. The text is unchanged. The background is now one continuous shot of one night, built from the twelve keyframes (01.png–12.png, 1672×941).

## How the stage works

- **Fixed 16:9 stage.** The picture always shows its full width.
  - On screens wider than 16:9, the extra space at the top and bottom of the paintings is cropped.
  - On narrower screens, the top and bottom edges fade into the night.
  - On a phone held upright, the whole picture sits at the top and the text is read on the dark below it.
- **No camera motion.** There is no zoom, pan or parallax.
- **Plates** (`assets/stage/plate-NN.webp`) are built offline from the keyframes:
  - Every plate uses the **ridges of 01**. The twelve paintings draw different mountains, so their own ridges cannot be aligned. Each frame's sky is set above 01's ridge line. Each frame's light, mist, exposure and colour are carried onto 01's land at low frequency.
  - For **09–12**, the sky is shifted so that the sun sits on 01's right-hand ridge.
  - The branch in **02–08** is registered to 01. The anchor is the main blossom: shifts of 5–40 px, with rotation under 0.6°.
  - The branch in **09–11** and the dandelion in **12** are kept as painted.
  - Petals, foreground fireflies and the seed were **removed from the paintings, and the plates repaired**. They come back as animated sprites lifted from the same paintings (`s07-f3.webp` and similar), so nothing appears twice.
  - Valley lights and the gold stream are kept in **glint layers** (`glint-NN.webp`). These are added as light and twinkle gently.
- **Transitions** (WebGL, `assets/js/story.js`, "The stage") are staggered by region using `mask.png`:
  - The sky changes first, then the valley.
  - In I–VIII the branch crossfades with the sky, because the branch is the same one.
  - From VIII onwards the branch is a different branch in each painting. It fades into the landscape (`bare-NN.webp`, the same plate with the branch area mirrored from the valley) before the next one grows in, so two branches are never visible at once.
  - Without WebGL, the plates simply crossfade.
- **Scroll mapping.** Each section's DOM position gives a chapter number `f` from 0 to 11.
  - Each change takes about 1.1–1.6 screens of scrolling, centred on the border between two sections.
  - Inside a section, the stage holds its keyframe exactly.
  - Scrolling back reverses everything, and a refresh restores the same state.
  - After keyframe 12, one more screen of scrolling carries the single seed away to the upper right.
- **Tracks.** Every petal, firefly and the seed has a track: a list of keys `[t, x, y, alpha, sprite]` in picture pixels. At each whole-number `t` it sits exactly where its keyframe shows it.
  - Petal counts: III 1, VI 2, IX 4, X 3.
- **Titles** are HTML, at the top left in ivory serif. I–XI have Roman numerals and the epilogue has none.
- **Loading.** Only the current and neighbouring plates are loaded. Phones and small screens get the 960 px versions.
- **prefers-reduced-motion:** nothing travels and nothing twinkles. Each sprite simply appears at its keyframe position.

## Structure changes

- XI "At the End of the Night" is now its own section, holding Yoon Mee-hyang's line and the closing lines in both languages.
- The epilogue "You have listened. What will you carry?" holds the pledge form, "About this research", the references and the credits.
- The form's own dandelion is hidden, because the dandelion on the stage takes its place.

## Known limits

- The paintings disagree on the mountains, so the land in every plate is 01's land, relit. At each chapter the land matches the keyframe's light and colour, not its exact hill shapes.
- The branch in 02–08 sits up to 40 px from where the keyframe painted it, because it is registered to 01.
- Repaired areas, where a large firefly or its light trail was removed, can show a faint soft haze. This is most visible in VII (upper right) and VIII (beside the main blossom).
- In the middle of the branch change from VIII to the epilogue, the left of the frame is briefly a mirrored copy of the valley.
- Isolated layers would remove all of these limits:
  - a transparent branch for 09, 10 and 11;
  - a clean, branch-free plate of 01;
  - a transparent dandelion.

Source keyframes and the build scripts are not part of the site.
