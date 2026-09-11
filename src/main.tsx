import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import App from "./App.tsx";
import { LiveControl } from "./live/LiveControl.tsx";
import { TvDisplay } from "./live/TvDisplay.tsx";

// Roteamento simples por pathname (sem lib): / dashboard, /live controle, /tv TV.
const path = window.location.pathname.replace(/\/+$/, "");
const view =
  path === "/tv" ? <TvDisplay /> : path === "/live" ? <LiveControl /> : <App />;

createRoot(document.getElementById("root")!).render(<StrictMode>{view}</StrictMode>);
