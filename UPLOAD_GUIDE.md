# Neon Dash: Run, Build and Upload to CrazyGames

## 1. Run locally
```bash
npm install
npm run dev        # http://localhost:5173
```
Move with mouse, touch or arrow keys / A D. Rewarded and midgame ads are simulated locally
(rewarded always "succeeds") so you can test the whole flow.

## 2. Build
```bash
npm run build
```
Zip the **contents** of `dist/` so `index.html` is at the zip root (not inside a folder).
Current build: 3 files, about 248 KB. CrazyGames limits are far higher than this
(initial download under 50 MB, fewer than 1,500 files, per their docs as reported
by third-party guides; re-check the Technical requirements page before submitting).

## 3. Upload to CrazyGames
1. Create a developer account at https://developer.crazygames.com
2. Set up your payout method (it is asked for first). Payments are monthly via Tipalti once you reach the minimum balance.
3. Click **Submit a game** and choose HTML5.
4. Upload the build zip.
5. Fill in metadata: title, description, controls/instructions, categories and tags.
6. Upload cover art and thumbnails (CrazyGames lists exact sizes in the form) and a short trailer video if requested.
7. Use the **Preview** tool in the portal to test your game as it appears on CrazyGames, and check the SDK feedback.
8. Submit. QA usually replies within a few days with feedback. Fix and resubmit if asked.
9. **Basic Launch:** a limited audience tests your game. If metrics beat their benchmarks you are invited to **Full Launch**, where the full SDK integration is required and monetization (ad revenue share) is enabled.

## 4. Things to tune before submitting
- Make sure `gameplayStart()` / `gameplayStop()` fire at the right moments (already wired in `App.jsx`).
- Only SDK-served ads are allowed. Do not add other ad networks or links to other portals.
- Content must be family friendly (around PEGI 12).
- Mute audio during ads (already done).
- Test on mobile browsers too.

## 5. Where MERN fits
- **React**: used for menus, HUD and the SDK glue (src/App.jsx). Done.
- **Node/Express + MongoDB**: not needed for this game. CrazyGames saves progress for you via `SDK.data`, and the build must be self-contained static files. If you want a global leaderboard later, host a separate API and check CrazyGames' current rules on external requests first.
