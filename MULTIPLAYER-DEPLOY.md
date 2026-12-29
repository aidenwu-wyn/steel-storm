# Putting the 2-player server online

Notes from an earlier setup that was never used or tested. The live website uses `firebase.json` and `.github/workflows/deploy.yml` from GitHub's `main`. **Keep those, and add the server steps to them.** `DEPLOY.md` on `main` explains the live setup.

## The plan

- Google Cloud Run runs `server.js`. Firebase Hosting keeps serving the game.
- The deploy puts the server's address into `js/main.js`, in place of `__GAME_SERVER__`.
- The server only accepts players from the websites in `GAME_ORIGINS`, separated by `|`.
- It uses one server at most (`--max-instances 1`), because the battle lives in that server's memory. A connection lasts up to an hour (`--timeout 3600`).

## What must change from the old steps

- **Address:** the game is now at `https://steelstorm.web.app`, so `GAME_ORIGINS` must include it. The old steps only allow the project's own addresses.
- **Project:** `steelstorm-e23d5`. The old steps read it from a GitHub variable, `FIREBASE_PROJECT_ID`, which `main` does not use.
- **Folder:** the live site is served from the repo itself, not from `public`. Change `js/main.js`, not `public/js/main.js`, before the Hosting step.
- **Branch:** deploy from `main`, not `tank-machine-guns`.
- **Name:** the old steps call the server `steel-sky`.

## Before it can work

- The Firebase project needs the paid Blaze plan. Set a budget alert.
- Turn on the Cloud Run, Cloud Build, and Artifact Registry APIs.
- The service account in `FIREBASE_SERVICE_ACCOUNT` needs permission to deploy to Cloud Run. It may only have Firebase permissions now.
- `--allow-unauthenticated` means anyone on the internet can reach the server.

## The old deploy.yml

```yaml
name: Deploy Steel Sky
on:
  push:
    branches: [tank-machine-guns]
  workflow_dispatch:
permissions:
  contents: read
concurrency: production
jobs:
  deploy:
    runs-on: ubuntu-latest
    env:
      PROJECT: ${{ vars.FIREBASE_PROJECT_ID }}
      REGION: northamerica-northeast1
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 22
      - name: Prepare game files
        run: |
          mkdir public backend
          cp -R index.html js lib public/
          cp -R server.js js backend/
          echo '{"scripts":{"start":"node server.js"},"engines":{"node":"22.x"}}' > backend/package.json
          npm install --global firebase-tools@15
      - uses: google-github-actions/auth@v3
        with:
          credentials_json: ${{ secrets.FIREBASE_SERVICE_ACCOUNT }}
      - uses: google-github-actions/setup-gcloud@v3
      - name: Deploy multiplayer server
        run: |
          gcloud run deploy steel-sky --source backend --project "$PROJECT" --region "$REGION" \
            --allow-unauthenticated --max-instances 1 --timeout 3600 \
            --set-env-vars "GAME_ORIGINS=https://$PROJECT.web.app|https://$PROJECT.firebaseapp.com" --quiet
          url=$(gcloud run services describe steel-sky --project "$PROJECT" --region "$REGION" --format='value(status.url)')
          [[ "$url" == https://*.run.app ]]
          sed -i "s|__GAME_SERVER__|$url|g" public/js/main.js
      - name: Publish game
        run: firebase deploy --only hosting --project "$PROJECT" --non-interactive
```

## The old firebase.json

```json
{
  "hosting": {
    "public": "public",
    "headers": [
      { "source": "**", "headers": [{ "key": "Cache-Control", "value": "no-cache" }] }
    ]
  }
}
```
