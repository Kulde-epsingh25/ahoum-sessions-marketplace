/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        sage: {
          50: "#f4f7f5",
          100: "#e3ebe5",
          600: "#476a56",
          700: "#375343",
          800: "#2b4135",
        },
        sand: {
          50: "#faf8f5",
          100: "#f2ede4",
          200: "#e5dccd",
        },
      },
    },
  },
  plugins: [],
};
