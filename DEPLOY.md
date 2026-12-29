# Deploying Steelstorm

- **Live game:** https://steelstorm.web.app
- **Old address:** https://steelstorm-e23d5.web.app (forwards to the live game)
- **Code:** https://github.com/aidenwu-wyn/steel-storm (it was called `steel-sky` before)
- **Firebase project:** `steelstorm-e23d5`. It uses Hosting, Google sign-in (Authentication), a Firestore database for player profiles, and a Realtime Database for the list of open multiplayer games.

## How to deploy

Push to `main`. GitHub Actions puts the game online in about a minute. **Every push to `main` changes the public website**, so test first. The one exception: a push that only changes `.md` files does not deploy.

- Watch it: `gh run list -R aidenwu-wyn/steel-storm`
- Check it: reload https://steelstorm.web.app. The version in the corner should be the number of the newest run.
- Deploy again without a change: the repo's **Actions** tab > **Deploy to Firebase** > **Run workflow**
- Undo a bad deploy: Firebase console > **Hosting** > the `steelstorm` site > release history > **Roll back**. Then fix `main` too, or the next push brings the problem back.

There is no build step. The files in the repo are the files on the website, except for the version.

## Getting new work online

Only what is committed and on GitHub's `main` goes online. Edits in a folder or on another branch do not.

1. Commit the work on its own branch.
2. Get the newest `main` into it: `git fetch origin`, then `git merge origin/main`. Fix any conflicts. Keep GitHub's `firebase.json` and `.github/workflows/deploy.yml` unless you mean to change how deploys work.
3. Play the game to test it.
4. Push it: `git push origin HEAD:main`. Never force-push `main`.
5. Check that the version went up.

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

- Browsers can reuse 3D model scripts for 30 days. When changing files in `js/models/`, raise the `?v=` number in `loadModel` in `index.html` so players get fresh models immediately. Leave it unchanged for unrelated releases.
- **New files are public unless ignored.** Everything in the repo goes on the website except what the `ignore` list in `firebase.json` names. Add new files the game does not need, such as tools and notes, to that list.
- **The emulator does not use the `ignore` list.** `npx firebase-tools emulators:start --only hosting --project demo-steelstorm` is good for trying the game, but it also serves ignored files. Check those on the live site: they should give a 404.
- **Do not rename the `steelAndSky...` save names** in `js/main.js`. Players would lose their coins, upgrades, and paint.

## Profiles and signing in

- **The rules are not deployed by GitHub.** After each change to `firestore.rules`, paste the whole file in Firebase console > **Firestore Database** > **Rules** > **Publish**. Without them, nobody can save a profile.
- **Real sign-in only works at https://steelstorm.web.app.** Anywhere else, the game uses the emulator with pretend accounts, never the real profiles: `npx firebase-tools emulators:start --only auth,firestore --project demo-steelstorm` (needs Java).
- **Do not remove** `https://steelstorm.web.app/__/auth/handler` from the web client's redirect addresses (Google Cloud > **Credentials**), or `steelstorm.web.app` from **Authentication** > **Settings** > **Authorized domains**. Sign-in would stop working.

## Limits

- **Free plan:** 10 GB of downloads a month. A first visit is about 17 MB, so that is about 600 first visits. If it goes over, the site turns off until the next month.
- **A guest's saves belong to one address and one browser.** They do not move between computers, or from the old address to the new one.
- **"Play together" on the website needs three things in the Firebase console**, because GitHub does not deploy them: a Realtime Database, **Anonymous** turned on under Authentication > Sign-in method, and the rules from `database.rules.json` pasted under Realtime Database > Rules. Paste the rules again each time that file changes. The database's address is `databaseURL` in `js/account.js`.
- **Players on different versions can't join each other.** Raise `V` in `index.html` when files change, and `js/online.js` checks it.
