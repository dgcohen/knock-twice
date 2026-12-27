// Knock Twice, in a window of its own on a phone.
//
// The game itself is untouched web code: `npm run app:html` builds all of it into
// one index.html, which travels inside the app and is handed to a WebView.
// Nothing is fetched at run time, so it plays offline.
//
// What the web page cannot do for itself on a phone is done here:
//   - sound keeps playing when the ring/silent switch is on
//   - settings and best times are saved by the app, because a page loaded from a
//     file has nowhere reliable of its own to put them
//   - hits can be felt, through the phone's haptic motor
//   - tilting can steer, and meanwhile the screen stays on and the picture
//     doesn't turn
//   - the game pauses when the app goes to the background
//   - Android's back button goes one step back in the game

import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, BackHandler, StatusBar, StyleSheet, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Asset } from 'expo-asset';
import { setAudioModeAsync } from 'expo-audio';
import * as Haptics from 'expo-haptics';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { DeviceMotion } from 'expo-sensors';
import { WebView } from 'react-native-webview';

import { lockRotation } from './modules/rotation-lock';

const PAGE = require('./assets/web/index.html');
const SAVED = 'knock-twice.webstorage';
const BACKDROP = '#ececea'; // the page's own color, so there is never a white flash

// Stands in for localStorage inside the page: it starts with what the phone has
// saved, and sends every change back out. It runs before the game's own scripts,
// so when the game reads its settings they are already there.
const storageShim = (saved) => `
  (function () {
    var data = ${JSON.stringify(saved)};
    var send = function () {
      try { window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'save', data: data })); } catch (e) {}
    };
    var has = function (k) { return Object.prototype.hasOwnProperty.call(data, k); };
    var store = {
      getItem: function (k) { return has(k) ? data[k] : null; },
      setItem: function (k, v) { data[k] = String(v); send(); },
      removeItem: function (k) { delete data[k]; send(); },
      clear: function () { data = {}; send(); },
      key: function (i) { var keys = Object.keys(data); return i < keys.length ? keys[i] : null; },
    };
    Object.defineProperty(store, 'length', { get: function () { return Object.keys(data).length; } });
    try {
      Object.defineProperty(window, 'localStorage', { value: store, configurable: true });
    } catch (e) { /* the real one works here after all; leave it be */ }
  })();
  true;
`;

const TAPS = {
  light: () => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light),
  medium: () => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium),
  heavy: () => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy),
  success: () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success),
  error: () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error),
};

export default function App() {
  const [page, setPage] = useState(null);
  const [round, setRound] = useState(0); // goes up when the page has to start over
  const saved = useRef({});
  const web = useRef(null);
  const motion = useRef(null);

  useEffect(() => {
    (async () => {
      // Sound over the silent switch: a game is not a notification.
      await setAudioModeAsync({ playsInSilentMode: true }).catch(() => {});
      try {
        saved.current = JSON.parse((await AsyncStorage.getItem(SAVED)) ?? '{}');
      } catch { /* first run, or nothing worth keeping */ }
      const [asset] = await Asset.loadAsync(PAGE);
      setPage(asset);
    })();
  }, []);

  useEffect(() => {
    const run = (code) => web.current?.injectJavaScript(`${code}; true;`);
    const state = AppState.addEventListener('change', (now) => {
      if (now !== 'active') run("window.dispatchEvent(new Event('blur'))"); // the game pauses on blur
    });
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      run('window.knockTwice && window.knockTwice.back()');
      return true; // handled: the page answers 'exit' if there is nothing to go back to
    });
    return () => {
      state.remove();
      back.remove();
    };
  }, []);

  if (!page) {
    return (
      <View style={styles.waiting}>
        <StatusBar hidden />
        <ActivityIndicator />
      </View>
    );
  }

  // The game asks for this when play begins and ends, if tilting is switched on.
  const setTilt = (on, lock) => {
    lockRotation(on && lock);
    motion.current?.remove();
    motion.current = null;
    if (!on) return deactivateKeepAwake().catch(() => {});
    activateKeepAwakeAsync().catch(() => {}); // nobody touches the screen, so it would go dark
    DeviceMotion.setUpdateInterval(16);
    motion.current = DeviceMotion.addListener(({ acceleration: moved, accelerationIncludingGravity: all }) => {
      if (!moved || !all) return; // Android's sensors start one by one
      // Taking the hand's own movement away leaves pure gravity, so a shake is no tilt.
      const down = [all.x - moved.x, all.y - moved.y, all.z - moved.z];
      web.current?.injectJavaScript(`window.knockTwice?.gravity(${down}); true;`);
    });
  };

  const hear = ({ nativeEvent }) => {
    let message;
    try {
      message = JSON.parse(nativeEvent.data);
    } catch {
      return; // not ours
    }
    if (message.type === 'save') {
      saved.current = message.data;
      AsyncStorage.setItem(SAVED, JSON.stringify(message.data)).catch(() => {});
    } else if (message.type === 'haptic') TAPS[message.kind]?.().catch(() => {});
    else if (message.type === 'tilt') setTilt(message.on, message.lock);
    else if (message.type === 'exit') BackHandler.exitApp();
  };

  const folder = page.localUri.slice(0, page.localUri.lastIndexOf('/'));
  return (
    <View style={styles.full}>
      <StatusBar hidden />
      <WebView
        key={round}
        ref={web}
        source={{ uri: page.localUri }}
        originWhitelist={['*']}
        // The page is a local file and may only read its own folder.
        allowFileAccess
        allowFileAccessFromFileURLs
        allowingReadAccessToURL={folder}
        injectedJavaScriptBeforeContentLoaded={storageShim(saved.current)}
        onMessage={hear}
        // Phones short of memory may stop a page in the background. Start it again
        // rather than show a blank screen.
        onContentProcessDidTerminate={() => setRound((n) => n + 1)}
        onRenderProcessGone={() => setRound((n) => n + 1)}
        // A game, not a document: no bouncing, no zooming, and sound may start
        // without a separate tap.
        scrollEnabled={false}
        bounces={false}
        overScrollMode="never"
        setBuiltInZoomControls={false}
        // The page itself reaches the screen edges and keeps clear of the notch in
        // CSS, instead of iOS pushing the whole view inward.
        contentInsetAdjustmentBehavior="never"
        automaticallyAdjustContentInsets={false}
        showsVerticalScrollIndicator={false}
        showsHorizontalScrollIndicator={false}
        mediaPlaybackRequiresUserAction={false}
        allowsInlineMediaPlayback
        javaScriptEnabled
        domStorageEnabled
        style={styles.full}
        containerStyle={styles.full}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  full: { flex: 1, backgroundColor: BACKDROP },
  waiting: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: BACKDROP },
});
