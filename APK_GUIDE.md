# Get the Neon Dash APK without Android Studio

GitHub builds the APK for you in the cloud (free). You only need a browser and a free
GitHub account. The project already contains the build recipe in
`.github/workflows/build-apk.yml`.

## Steps

1. **Create a GitHub account** at https://github.com (skip if you have one).
2. **Create a new repository**: click **+ → New repository**, name it `neon-dash`,
   keep it **Public** (public repos get unlimited free build minutes), click **Create repository**.
3. **Upload the project.** Unzip `neon-dash-source.zip` first, then pick ONE way:

   **Way A: Git (recommended, keeps the hidden `.github` folder)**
   Install Git from https://git-scm.com, open a terminal in the unzipped folder and run:
   ```bash
   git init
   git add .
   git commit -m "Neon Dash"
   git branch -M main
   git remote add origin https://github.com/YOUR-USERNAME/neon-dash.git
   git push -u origin main
   ```

   **Way B: Browser only**
   - On the repo page click **uploading an existing file** and drag in everything
     from the unzipped folder EXCEPT the `.github` folder (hidden folders are often skipped).
   - Then click **Add file → Create new file**, type the name
     `.github/workflows/build-apk.yml` (typing the slashes creates the folders),
     paste the contents of that file from the zip, and click **Commit changes**.

4. **Wait for the build.** Open the repo's **Actions** tab. A run called
   *Build Android APK* starts by itself and takes about 5 to 10 minutes.
   A green tick means success. (You can also click the run workflow button
   on that page to start it again.)
5. **Download the APK.** Click the finished run, scroll to **Artifacts**, and download
   **neon-dash-apk**. It is a zip. Unzip it to get `app-debug.apk`.
6. **Install on your phone.** Copy `app-debug.apk` to the phone, open it, and allow
   "install from unknown sources" when asked. Google Play Protect may show a warning
   for apps not from the Play Store. This is normal for a self-built APK.

## If the build fails
Open the failed run, click the red step, and copy the last 30 lines of the log.
Send them to me and I will fix it.

## Good to know
- This is a **debug APK**: fine for testing and sharing directly. Google Play needs a
  signed release bundle (AAB). Ask me when you reach that step and I will add signing to the workflow.
- The APK uses the default Capacitor app icon until you add your own (I can make one from the ship artwork).
- Ads and money: the CrazyGames SDK only earns on crazygames.com. The APK itself has no ads.
- After changing the game, push the new code to GitHub and a fresh APK is built automatically.
