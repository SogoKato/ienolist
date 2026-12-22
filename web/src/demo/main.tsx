import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "../App";
import { DemoBar } from "./DemoBar";
import "../styles.css";
import "./demo.css";

// The demo's entry, in place of main.tsx (web/vite.demo.config.ts): the app as it is, with its API
// answered in the page (server.ts). No service worker: a visit leaves nothing behind, and nothing
// that could clear another site's caches.
createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
    <DemoBar />
  </StrictMode>,
);
