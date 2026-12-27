/** @type {import('tailwindcss').Config} */
const defaultTheme = require("tailwindcss/defaultTheme")
module.exports = {
  content: ["./src/**/*.{astro,html,js,jsx,md,mdx,svelte,ts,tsx,vue,mjs}"],
  darkMode: "class", // allows toggling dark mode manually
  theme: {
    extend: {
      borderRadius: {
        md: "var(--radius-small)", lg: "var(--radius-small)",
        xl: "var(--radius-large)", "2xl": "var(--radius-large)",
      },
      fontFamily: {
        sans: ["var(--font-site)", ...defaultTheme.fontFamily.sans],
      },
    },
  },
  plugins: [require("@tailwindcss/typography")],
}
