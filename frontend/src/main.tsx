import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import App from "./App";
import "./style.css";
import "./castle.css";
import "./christmas.css";
import "./glass.css";

const SilkCursorTrail = React.lazy<React.ComponentType>(() =>
  import("./SilkCursorTrail").catch(() => ({ default: () => null })),
);
const showTrail = matchMedia(
  "(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)",
).matches;

function StartupReady() {
  React.useEffect(() => {
    document.getElementById("root")?.setAttribute("data-app-ready", "true");
  }, []);
  return null;
}
// Give the glass controls the right palette before their first measurement.
document.documentElement.dataset.theme = matchMedia(
  "(prefers-color-scheme: dark)",
).matches
  ? "dark"
  : "light";
ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
    {showTrail && (
      <React.Suspense fallback={null}>
        <SilkCursorTrail />
      </React.Suspense>
    )}
    <StartupReady />
  </React.StrictMode>,
);
