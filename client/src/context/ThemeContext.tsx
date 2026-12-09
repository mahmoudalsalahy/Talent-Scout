import React, { createContext, useContext, useEffect, useState } from "react";

type Theme = "dark" | "light";

interface ThemeContextValue {
  theme: Theme;
  toggleTheme: () => void;
}

const ThemeContext = createContext<ThemeContextValue>({
  theme: "dark",
  toggleTheme: () => {},
});

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setTheme] = useState<Theme>(() => {
    const stored = localStorage.getItem("ts_theme");
    if (stored === "light" || stored === "dark") return stored;
    if (window.matchMedia?.("(prefers-color-scheme: light)").matches) return "light";
    return "dark";
  });

  useEffect(() => {
    localStorage.setItem("ts_theme", theme);
    // Set both attributes so all stylesheets pick up the light-mode tokens:
    //  - public-theme.css gates --mts-* tokens on [data-public-theme="light"]
    //  - design-refresh.css gates --ts-*  tokens on [data-theme="light"]
    // Without data-theme, --ts-text-strong stays at its dark default and any
    // role-app element using it (form labels, fieldset legends, etc.) would
    // render near-white on a white background.
    if (theme === "light") {
      document.documentElement.setAttribute("data-public-theme", "light");
      document.documentElement.setAttribute("data-theme", "light");
    } else {
      document.documentElement.removeAttribute("data-public-theme");
      document.documentElement.setAttribute("data-theme", "dark");
    }
  }, [theme]);

  const toggleTheme = () => setTheme((t) => (t === "dark" ? "light" : "dark"));

  return (
    <ThemeContext.Provider value={{ theme, toggleTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  return useContext(ThemeContext);
}
