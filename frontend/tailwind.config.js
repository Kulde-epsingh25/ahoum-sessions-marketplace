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
        // Semantic design-system tokens (single source of truth)
        brand: {
          forest: "#3E493A",
          olive: "#646B50",
          sage: "#92947A",
          clay: "#A87358",
          "clay-text": "#8E5E46",
        },
        surface: {
          page: "#FAF7F1",
          section: "#F6F2EA",
          card: "#FFFFFF",
        },
        content: {
          primary: "#38352F",
          secondary: "#545047",
          muted: "#6E695F",
        },
        status: {
          success: "#2F5E43",
          warning: "#8E5E46",
          danger: "#8E3F33",
        },
        ivory: "#F6F2EA",
        cream: "#FAF7F1",
        linen: "#E9E0D2",
        mist: "#B8C5B3",
        stone: {
          DEFAULT: "#C9BBA7",
          50: "#FAF7F1",
          100: "#F6F2EA",
          200: "#E9E0D2",
          300: "#C9BBA7",
          400: "#857E73",
          500: "#6E695F",
          600: "#545047",
          700: "#423E37",
          800: "#38352F",
          900: "#262420",
        },
        olive: "#646B50",
        forest: "#3E493A",
        earth: "#423E37",
        ink: "#38352F",
        terracotta: {
          50: "#FBF4F0",
          400: "#BC8A71",
          500: "#A87358",
          600: "#8E5E46",
        },
        sage: {
          50: "#F3F4EF",
          100: "#E6E9E0",
          200: "#B8C5B3",
          300: "#A8AE96",
          400: "#92947A",
          500: "#6E735A",
          700: "#323B2F",
          800: "#283026",
          900: "#1D231B",
        },
        sand: {
          50: "#FAF7F1",
          100: "#F6F2EA",
          200: "#E9E0D2",
          300: "#C9BBA7",
        },
      },
      boxShadow: {
        soft: "0 2px 18px -4px rgba(56, 53, 47, 0.06), 0 1px 4px -1px rgba(56, 53, 47, 0.03)",
        lift: "0 14px 36px -10px rgba(56, 53, 47, 0.14), 0 4px 12px -3px rgba(56, 53, 47, 0.05)",
      },
      borderRadius: {
        xl: "0.875rem",
        "2xl": "1.25rem",
      },
    },
  },
  plugins: [],
};
