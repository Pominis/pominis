# A new version for those who have the app
The updater is OpenFilm's, as it is: the app looks in the background, fetches a newer version, says so in a card beside the projects and under Settings, General, About, and is the new one after a restart. Ours are the address, the notes and, later, the signature.

**Once**
1. A folder on a server that gives out files over https and lets them be read without a password (a bucket with a CDN is enough; nothing runs there, nothing is counted). Its address goes into `BRAND.app.updates` (`../brand.mjs`). It is built into the app: whoever has a version without it, or with another one, is not reached. So: decide on the address before the first version is given away, and keep it for good.
2. For Macs an **Apple Developer ID** (Apple's developer programme, 99 US dollars a year). macOS installs an update only when both versions are signed by the same one; unsigned, the app finds and fetches a newer version and cannot put it in. Windows does without (it warns at the first installation until the installer is signed), so does the Linux AppImage. A Linux `.deb` is not changed by the app: it says that there is a newer one and leads to it.

**For every version**
1. `version` in `../brand.mjs`, higher than the last, as three numbers; the notes in `../news.mjs`, a few lines in five languages (a test stops a version without them).
2. `pominis/dev/app.sh mac`, `win`, `linux`; on a Mac with `POMINIS_SIGN="Name (TEAMID)"`, which signs and has Apple look at it. What the server gets lies in `.dev/app/out/updates`, laid out as it has to be there:

       mac/arm64/   Pominis-Studio-<version>-arm64-mac.zip (+ .blockmap)   Pominis-Studio-arm64.dmg   latest-mac.yml
       win/x64/     Pominis-Studio-Setup-x64.exe (+ .blockmap)   latest.yml
       linux/x64/   Pominis-Studio-x64.AppImage   Pominis-Studio-x64.deb   latest-linux.yml

3. Put these folders over those on the server, **the `.yml` last**: it names the others with their checksums, and an app that reads it takes them at once. It must not be kept by a cache (`Cache-Control: no-cache`).
4. To try it on a few first: the same files with `beta-mac.yml`, `beta.yml`, `beta-linux.yml` in place of `latest…`; who has chosen Beta Updates in the app's menu gets it.

A version that turns out bad is not taken back (an app never goes to an older one): put the `.yml` of the last good one there again for those who have not got it, and bring out a higher number.

Tried without a server of ours: `pominis/dev/test.sh rules` (`test/updates.test.mjs`) lets OpenFilm's updater of an older app find, fetch and check a newer one on this computer, and `pominis/dev/walk.sh en updates` shows what the window says. Not tried: the last step, the installation itself; it needs a signed app.
