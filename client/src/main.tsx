import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import App from "./App";
import "./config/i18n";
import { ThemeProvider } from "./context/ThemeContext";
import "./tailwind.css";
import "./styles.css";
import "./design-refresh.css";
import "./public-theme.css";
import "./a11y.css";
import "./rtl-workspace.css";

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <BrowserRouter>
      <ThemeProvider>
        <App />
      </ThemeProvider>
    </BrowserRouter>
  </React.StrictMode>
);
