/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        serif: ['"DM Serif Display"', "Georgia", "serif"],
        sans: ['"DM Sans"', "ui-sans-serif", "system-ui", "sans-serif"],
      },
      colors: {
        ivory: "#FAF8F5",
        charcoal: "#292D29",
        terracotta: {
          50: "#FBF4F1",
          500: "#B86F52",
          600: "#9E5B40",
        },
        sage: {
          50: "#F4F7F5",
          100: "#E4ECE6",
          200: "#C8D9CE",
          500: "#5C836B",
          600: "#476A56",
          700: "#395645",
          800: "#2C4236",
          900: "#1F2F26",
        },
        sand: {
          50: "#FAF8F5",
          100: "#F2EDE4",
          200: "#E5DCCD",
          300: "#D5C8B4",
        },
      },
      boxShadow: {
        soft: "0 2px 16px -4px rgba(41, 45, 41, 0.06), 0 1px 4px -1px rgba(41, 45, 41, 0.04)",
        lift: "0 12px 32px -8px rgba(41, 45, 41, 0.12), 0 4px 10px -2px rgba(41, 45, 41, 0.05)",
      },
      borderRadius: {
        xl: "0.875rem",
        "2xl": "1.25rem",
      },
    },
  },
  plugins: [],
};
