# Knock Twice as a phone app

The game is the web project one folder up. This Expo project carries all of it inside the app as one file and shows it in a web view, the same way as Bricktime Symphony. It plays without a connection, on iPhone, iPad and Android.

It uses Expo SDK 58. The app is `io.github.dgcohen.knocktwice`.

## 1. Before you start

| You need | For |
| --- | --- |
| [Node.js](https://nodejs.org) 22.13 or newer | Everything |
| A free [Expo](https://expo.dev) account | Cloud builds. No Mac or Xcode needed |
| [Apple Developer Program](https://developer.apple.com/programs/) membership (paid) | Any build on an iPhone, and TestFlight |
| [Google Play Console](https://play.google.com/console) account (paid) | Only for Google Play |

**Check three lines in [app.json](app.json).** They are filled in to match Bricktime:

- `owner`: `flierevents`. Your Expo login must belong to that organization. If not, put your own Expo name here.
- `ios.bundleIdentifier` and `android.package`: `io.github.dgcohen.knocktwice`. Change them now if you want another name. After the first upload to a store they are fixed.

## 2. Install and connect to Expo

Put the project on GitHub first, as in the [main README](../README.md#put-it-on-github-pages). EAS uses the Git repository to decide what to upload.

From the top folder:

```sh
npm install
npm --prefix app install
npm install -g eas-cli
eas login
cd app
eas init
```

`eas init` creates the project on expo.dev and writes its id into `app.json`. Commit that change.

The remaining commands on this page run in the `app` folder.

## 3. Try it on your own phone

**Expo Go.** Run `npx expo start` and scan the code with the phone. Expo Go has to support SDK 58, and the store version can be behind. If it says the project is incompatible:

- Android: install the matching version from [expo.dev/go](https://expo.dev/go).
- iPhone: `eas go` builds a matching Expo Go and puts it in your TestFlight. It needs the Apple membership.

**Or an installable test build**, which does not need Expo Go:

```sh
eas build --platform android --profile preview
```

Open the link it prints on the phone and install the APK. For iPhone, register the phone once, then build:

```sh
eas device:create
eas build --platform ios --profile preview
```

## 4. Send it to TestFlight

```sh
eas build --platform ios --profile production --auto-submit
```

1. Sign in with your Apple ID when asked, and let EAS create the certificate and profile. It keeps them for next time.
2. The first time, it also creates the app in App Store Connect. App names are unique in the store: if "Knock Twice" is taken, choose another name there. The name under the icon can stay.
3. After the upload, Apple usually takes 10 to 15 minutes to process the build.
4. In [App Store Connect](https://appstoreconnect.apple.com), open the app, then **TestFlight**. Make an internal group and add yourself. Install Apple's TestFlight app on the phone and accept the invitation.
5. For testers outside your team, make an external group. Apple reviews the first build before they can have it.

**So that later uploads ask nothing,** copy the app's Apple ID (a number, under **App Information**) into [eas.json](eas.json):

```json
"submit": { "production": { "ios": { "ascAppId": "1234567890" } } }
```

`eas credentials --platform ios` can also store an App Store Connect API key, so you don't sign in each time.

Build numbers go up by themselves. For a new public version, change `version` in `app.json`.

## 5. When the game changes

Change the web project and run the same build command. The build machine packs the current game itself (`eas-build-post-install` in [package.json](package.json)), so the app can't carry an old one.

To see the change with `npx expo start`, first run `npm run app:html` in the top folder.

GitHub Pages updates on every push. The phone app changes only when you send a new build.

## 6. The stores

**App Store.** TestFlight does not publish anything. For the store, fill in the category, age rating, privacy answers and screenshots in App Store Connect, then submit for review. A privacy page is included: `https://YOU.github.io/REPO/privacy.html`.

Apple's guideline 4.2 turns down apps that are only a repackaged website. This one plays offline, vibrates on hits and is a game, which helps, but approval is not certain.

**Google Play.** `eas build --platform android --profile production` makes the file. Create the app in the Play Console and upload the first one there by hand.

## What the app adds to the web game

- Sound plays with the silent switch on.
- Tilting can steer: **Settings > Tilt to steer**. Meanwhile the screen stays on and the picture doesn't turn (**Lock rotation while tilting**). iOS has no ready-made switch for that in Expo, so [modules/rotation-lock](modules/rotation-lock) adds one. On iPadOS 26 and later it works only while the app fills the screen, not in a smaller window.
- Hits can be felt. **Settings > Vibration** turns it off.
- Settings and best times are saved by the app.
- It pauses when you leave it. Android's back button closes a panel, pauses, then leaves.

## If something goes wrong

| What you see | What to do |
| --- | --- |
| "Not authorized" or an owner error in `eas init` | Your login is not in `flierevents`. Change `owner` in `app.json` |
| The bundle identifier is not available | Someone else has it. Choose another in `app.json` |
| Expo Go says the project is incompatible | See step 3, or use a preview build |
| An old version of the game in `expo start` | `npm run app:html` in the top folder, then `npx expo start --clear` |
| A package version warning | `npm run fix`, then `npm run doctor` |

## What has been checked

| | |
| --- | --- |
| `npx expo export` | Bundles for iOS and Android, with the game inside |
| `npx expo prebuild` | Makes both native projects. All orientations, icon without transparency |
| `npx expo-doctor` | 18 of 20 passed. The other two need Expo's servers, which could not be reached. Run it once yourself |
| The packed game | Played from a file in Chrome at phone size with the network off: touch, saving, vibration messages and the back button |

**Not checked:** the app on a real phone, Safari's engine, an EAS build, and TestFlight. The first preview build is the real test.
