/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        darkBg: "#0A0E1A",
        panelBg: "#111827",
        userBubble: "#4F46E5",
        botBubble: "#1E293B",
        glowViolet: "#7C3AED",
        glowCyan: "#06B6D4",
        neonLime: "#84CC16",
        textPrimary: "#F1F5F9",
        textSecondary: "#94A3B8"
      },
      fontFamily: {
        sans: ["Inter", "sans-serif"],
        mono: ["JetBrains Mono", "monospace"]
      }
    },
  },
  plugins: [],
}
