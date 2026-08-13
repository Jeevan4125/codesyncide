import React from "react";
import ReactDOM from "react-dom/client";
import { HashRouter } from "react-router-dom";
import App from "./src/renderer/App";
import "./src/renderer/index.css";
import "./src/renderer/monacoSetup";

console.log("main.tsx loaded!");
console.log("Root element:", document.getElementById("root"));

const rootElement = document.getElementById("root");

if (rootElement) {
  ReactDOM.createRoot(rootElement).render(
    <React.StrictMode>
      <HashRouter>
        <App />
      </HashRouter>
    </React.StrictMode>,
  );
  console.log("React rendered successfully!");
} else {
  console.error("Root element not found!");
}