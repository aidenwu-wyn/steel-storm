# Deploying Steelstorm

- **Live game:** https://steelstorm.web.app
- **Old address:** https://steelstorm-e23d5.web.app (forwards to the live game)
- **Code:** https://github.com/aidenwu-wyn/steel-storm (it was called `steel-sky` before)
- **Firebase project:** `steelstorm-e23d5`. It only uses Hosting. There is no database.

## How to deploy

Push to `main`. GitHub Actions puts the game online in about a minute. **Every push to `main` changes the public website**, so test first. The one exception: a push that only changes `.md` files does not deploy.

- Watch it: `gh run list -R aidenwu-wyn/steel-storm`
- Deploy again without a change: the repo's **Actions** tab > **Deploy to Firebase** > **Run workflow**
- Undo a bad deploy: Firebase console > **Hosting** > the `steelstorm` site > release history > **Roll back**. Then fix `main` too, or the next push brings the problem back.

There is no build step. The files in the repo are the files on the website, except for the version.

## The version

The corner of the title screen shows the version and the day it was deployed (UTC), like "Version 5, 2026-12-28". The number is GitHub's run number, so it goes up by itself on each deploy and matches the number in the repo's **Actions** tab. Running an old deploy again keeps its number. A copy that was not deployed says "Test copy". Do not type a number in `index.html`: the deploy fills it in.

## The files

| File | What it does |
|---|---|
| `.github/workflows/deploy.yml` | Deploys on each push to `main`, unless only `.md` files changed |
| `firebase.json` | The two sites, and which files stay off the website |
| `moved/index.html` | A small page for the old address, which forwards everyone |

## The key

GitHub signs in to Firebase with the repo secret `FIREBASE_SERVICE_ACCOUNT`, a service account's JSON key. Never put the key in the repo, which is public, or in a chat.

To replace it: Firebase console > **Project settings** > **Service accounts** > **Generate new private key**. The repo's owner pastes the whole file into **Settings** > **Secrets and variables** > **Actions**. Then delete the downloaded file, and delete the old key in Google Cloud.

## Before you push

- **New files are public unless ignored.** Everything in the repo goes on the website except what the `ignore` list in `firebase.json` names. Add new files the game does not need, such as tools and notes, to that list.
- **The emulator does not use the `ignore` list.** `npx firebase-tools emulators:start --only hosting --project demo-steelstorm` is good for trying the game, but it also serves ignored files. Check those on the live site: they should give a 404.
- **Do not rename the `steelAndSky...` save names** in `js/main.js`. Players would lose their coins, upgrades, and paint.

## Limits

- **Free plan:** 10 GB of downloads a month. A first visit is about 17 MB, so that is about 600 first visits. If it goes over, the site turns off until the next month.
- **Saves belong to one address and one browser.** They do not move between computers, or from the old address to the new one.
- **"Play together" does not work on the website.** It needs `server.js` running on a computer on the same Wi-Fi, and Firebase Hosting cannot run it.
