import { installDirectAccount } from './game/directAccount';
import { installVisualPreferences, loadSettings } from './utils/settings';
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import App from "./App";
import { installPackTheme } from "./utils/packTheme";

installDirectAccount(window);

const rootEl = document.getElementById("root");

// 2.18: sloty i przyciski w stylu paczki tekstur (grafiki jako zmienne CSS).
installPackTheme();
installVisualPreferences(loadSettings());

/** Last-resort screen so a crash never leaves the player with a black page. */
function showFatal(message: string) {
  if (!rootEl) return;
  const wrap = document.createElement("div");
  wrap.style.cssText =
    "position:fixed;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:16px;padding:24px;text-align:center;font-family:monospace;color:#e0e0e0;background:#000";
  const title = document.createElement("div");
  title.style.cssText = "font-size:26px;text-shadow:2px 2px 0 #3f3f3f";
  title.textContent = "Ups, coś poszło nie tak";
  const body = document.createElement("div");
  body.style.cssText = "max-width:560px;font-size:15px;line-height:1.5;opacity:.9";
  body.textContent = message;
  const btn = document.createElement("button");
  btn.type = "button";
  btn.style.cssText =
    "padding:10px 18px;background:linear-gradient(#8b8b8b,#6d6d6d);border:2px solid #000;color:#e0e0e0;font-family:inherit;font-size:16px;cursor:pointer";
  btn.textContent = "Odśwież stronę";
  btn.addEventListener("click", () => location.reload());
  wrap.append(title, body, btn);
  rootEl.replaceChildren(wrap);
}

window.addEventListener("error", (e) => {
  console.error(e.error ?? e.message);
});

// The menu has a lightweight fallback. Only entering a world requires WebGL;
// GameView reports that failure with a return-to-menu action.
if (rootEl) {
  try {
    createRoot(rootEl).render(
      <StrictMode>
        <App />
      </StrictMode>
    );
  } catch (e) {
    console.error(e);
    showFatal(String((e as Error)?.message ?? e));
  }
}
