import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        obsidian: "#09090B",
        surface: "#111114",
        surfaceElevated: "#18181D",
        emeraldAccent: "#10B981",
        cyanAccent: "#06B6D4",
        amberAccent: "#F59E0B",
        roseAccent: "#F43F5E",
      },
      fontFamily: {
        sans: ["var(--font-inter)", "system-ui", "sans-serif"],
        mono: ["var(--font-jetbrains-mono)", "ui-monospace", "monospace"],
      },
      boxShadow: {
        glowEmerald: "0 0 24px -4px rgba(16, 185, 129, 0.35)",
        glowCyan: "0 0 24px -4px rgba(6, 182, 212, 0.30)",
      },
      keyframes: {
        flowPulse: {
          "0%": { transform: "translateX(0%)", opacity: "0" },
          "15%": { opacity: "1" },
          "85%": { opacity: "1" },
          "100%": { transform: "translateX(100%)", opacity: "0" },
        },
        savingsFlash: {
          "0%, 100%": { backgroundColor: "rgba(16, 185, 129, 0)" },
          "30%": { backgroundColor: "rgba(16, 185, 129, 0.18)" },
        },
      },
      animation: {
        flowPulse: "flowPulse 1.4s cubic-bezier(0.22, 1, 0.36, 1) forwards",
        savingsFlash: "savingsFlash 1.2s ease-out",
      },
    },
  },
  plugins: [],
};

export default config;
