# Shortly — GitHub Pages + Firebase (no VPS)

## 1. Firebase
1. console.firebase.google.com > Add project.
2. Build > **Firestore Database** > Create (production mode).
3. Rules tab > paste `firestore.rules` > Publish.
4. Build > **Authentication** > Get started > enable **Email/Password**.
5. Authentication > Settings > Authorized domains > add your domain (e.g. x.xyz.ci).
6. Project settings > Add web app > copy `firebaseConfig` into `config.js`.

## 2. GitHub Pages
Upload all files to a repo > Settings > Pages > Deploy from `main` / root.
Custom domain: put your domain in `CNAME` and set DNS (see GitHub docs), then Enforce HTTPS.
Must run on the domain root (not github.io/repo-name).

## How it works
Short link `x.xyz.ci/name.m3u8` does not exist as a file, so GitHub serves `404.html`.
That page reads the path, fetches the link from Firestore and redirects.
`.m3u8/.ts/.m3u` are just part of the name.

## Vercel deploy (works with VLC / IPTV players)
1. Firebase: create project, Firestore, publish `firestore.rules`, enable Email/Password. Put web config in `config.js`.
2. Push this folder to a GitHub repo (repo root = this folder's contents).
3. vercel.com > Add New > Project > import the repo. Framework: Other.
4. Settings > Environment Variables: `FIREBASE_PROJECT_ID` = your Firebase projectId. Redeploy.
5. Settings > Domains: add `x.xyz.ci`, then add the CNAME record Vercel shows in your domain panel.
6. Firebase > Authentication > Settings > Authorized domains: add `x.xyz.ci`.
Test: open `https://x.xyz.ci/yourcode.m3u8` (browser redirects) and in VLC: Media > Open Network Stream.
Note: Vercel Hobby is for non-commercial use only.

Extensions: .m3u8, .ts, .m3u, .mp4 or any custom ending of 1-6 letters/numbers (e.g. .mkv). Login required for custom names/extensions.
Blocked endings (clash with site files): css, js, html, json, md, png, jpg, svg, xml ...
**After updating, re-publish firestore.rules in Firebase (Firestore > Rules > Publish).**

If login says "unauthorized domain": Firebase > Authentication > Settings > Authorized domains > add your site domain.
