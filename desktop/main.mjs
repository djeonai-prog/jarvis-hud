import { app, BrowserWindow, session, globalShortcut } from "electron";
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

/**
 * Electron overlay shell for the JARVIS HUD. Frameless (no address bar),
 * always-on-top (floats above every app, including fullscreen), and visible on
 * every macOS Space — so the HUD stays in front no matter what Tania opens.
 * It just loads the locally-served HUD (the server runs under launchd).
 */

// The macOS GPU (ANGLE/Metal) process crashes repeatedly here (exit_code=5),
// which makes Chromium fall back to --use-gl=disabled — killing the WebGL
// reactor and blanking the window white. Force ANGLE over SwiftShader (pure
// software GL): the reactor is lightweight, so this renders reliably without
// depending on the crashing Metal backend.
app.commandLine.appendSwitch("use-gl", "angle");
app.commandLine.appendSwitch("use-angle", "swiftshader");
app.commandLine.appendSwitch("enable-unsafe-swiftshader");
app.commandLine.appendSwitch("ignore-gpu-blocklist");

const URL = process.env.HUD_URL ?? "http://localhost:9120";
const USER = process.env.JARVIS_USER ?? "djeon";

// Read JARVIS_PASS from ~/.hermes/.env (same source the server uses).
function readPass() {
  if (process.env.JARVIS_PASS) return process.env.JARVIS_PASS;
  try {
    const env = readFileSync(join(homedir(), ".hermes", ".env"), "utf8");
    const m = env.match(/^JARVIS_PASS=(.*)$/m);
    return m ? m[1].trim() : "";
  } catch {
    return "";
  }
}
const PASS = readPass();

let win = null;

function createWindow() {
  win = new BrowserWindow({
    width: 1280,
    height: 800,
    frame: false, // no title bar / chrome / address bar
    backgroundColor: "#03060a",
    alwaysOnTop: true,
    fullscreenable: true,
    title: "TANIA",
    webPreferences: { backgroundThrottling: false },
  });

  // Float above everything, including other apps' fullscreen windows…
  win.setAlwaysOnTop(true, "screen-saver");
  // …and stay visible on every Space, even when another app is fullscreen.
  win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });

  win.loadURL(URL);
  win.webContents.on("did-fail-load", () => {
    // Server may still be booting — retry shortly.
    setTimeout(() => win && win.loadURL(URL), 1500);
  });
}

// Supply Basic-Auth credentials when the HUD challenges.
app.on("login", (event, _webContents, _details, authInfo, callback) => {
  if (authInfo.isProxy) return;
  event.preventDefault();
  callback(USER, PASS);
});

app.whenReady().then(() => {
  // Allow microphone / media for wake word + voice.
  session.defaultSession.setPermissionRequestHandler((_wc, _permission, cb) => cb(true));
  session.defaultSession.setPermissionCheckHandler(() => true);

  createWindow();

  // Quick toggles: ⌘⌥F fullscreen, ⌘⌥H hide/show, ⌘⌥Q quit.
  // Use SIMPLE fullscreen (not native macOS fullscreen) so the overlay keeps
  // floating on every Space instead of getting its own dedicated Space.
  globalShortcut.register("CommandOrControl+Alt+F", () => {
    if (!win) return;
    win.setSimpleFullScreen(!win.isSimpleFullScreen());
    win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
    win.setAlwaysOnTop(true, "screen-saver");
  });
  globalShortcut.register("CommandOrControl+Alt+H", () => {
    if (!win) return;
    win.isVisible() ? win.hide() : win.show();
  });
  globalShortcut.register("CommandOrControl+Alt+Q", () => app.quit());

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("will-quit", () => globalShortcut.unregisterAll());
// Quit fully when the HUD window is closed (the ✕ button / ⌘W), so relaunching
// from the Dock starts a fresh window instead of finding a windowless process.
app.on("window-all-closed", () => app.quit());
