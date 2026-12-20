import type { Config } from "tailwindcss";
const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        brand: {
          50: "#fff7ed", 100: "#ffedd5", 200: "#fed7aa", 300: "#fdba74", 400: "#fb923c",
          500: "#f97316", 600: "#ea580c", 700: "#c2410c", 800: "#9a3412", 900: "#7c2d12",
        },
        ink: { DEFAULT: "#1c1917", soft: "#57534e", mute: "#a8a29e" },
        surface: { DEFAULT: "#ffffff", muted: "#faf8f5", line: "#ebe7e0" },
      },
      fontFamily: { sans: ["Inter Variable", "Noto Sans Gujarati Variable", "system-ui", "sans-serif"] },
      boxShadow: { card: "0 1px 2px rgba(28,25,23,.04), 0 4px 16px rgba(28,25,23,.05)" },
      borderRadius: { xl2: "1rem" },
    },
  },
  plugins: [],
};
export default config;
