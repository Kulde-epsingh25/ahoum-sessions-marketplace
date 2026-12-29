/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        serif: ['"Cormorant Garamond"', "Georgia", "serif"],
        sans: ['"Manrope"', "ui-sans-serif", "system-ui", "sans-serif"],
      },
      colors: {
        // Brand Editorial Palette (Master Prompt tokens)
        ivory: "#F5F0E7",
        cream: "#FAF7F1",
        linen: "#E8DFD1",
        stone: {
          DEFAULT: "#D8CDBB",
          50: "#FAF7F1",
          100: "#F5F0E7",
          200: "#E8DFD1",
          300: "#D8CDBB",
          400: "#A19A8E",
          500: "#777267",
          600: "#5C584F",
          700: "#403A32",
          800: "#302F29",
          900: "#23221E",
        },
        olive: "#696B50",
        forest: "#414B3A",
        earth: "#403A32",
        ink: "#302F29",
        charcoal: "#302F29",
        terracotta: {
          50: "#FBF4F0",
          400: "#B88469",
          500: "#A66E53",
          600: "#8F5A41",
        },
        // Remapped sage scale aligned to Deep Forest / Muted Olive / Sage
        sage: {
          50: "#F3F3EC",
          100: "#E6E6DA",
          200: "#D1D2BE",
          300: "#B4B59A",
          400: "#9A9A78",
          500: "#7E8063",
          600: "#414B3A",
          700: "#353E2F",
          800: "#2B3326",
          900: "#20261C",
        },
        sand: {
          50: "#FAF7F1",
          100: "#F5F0E7",
          200: "#E8DFD1",
          300: "#D8CDBB",
        },
      },
      boxShadow: {
        soft: "0 2px 18px -4px rgba(48, 47, 41, 0.06), 0 1px 4px -1px rgba(48, 47, 41, 0.03)",
        lift: "0 14px 36px -10px rgba(48, 47, 41, 0.14), 0 4px 12px -3px rgba(48, 47, 41, 0.05)",
      },
      borderRadius: {
        xl: "0.875rem",
        "2xl": "1.25rem",
      },
    },
  },
  plugins: [],
};
