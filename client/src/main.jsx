import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import "@fontsource-variable/dm-sans";
import "./styles/index.css";
import "./styles/festival.css";
import "./styles/pages.css";
import "./styles/passentry.css";
import "./styles/landing.css";
import "./styles/campus.css";
import "./styles/events.css";
import "./components/ui/skeleton.css";

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
