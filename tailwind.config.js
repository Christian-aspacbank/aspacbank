/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./src/**/*.{js,jsx,ts,tsx}"],
  theme: {
    extend: {
      colors: {
        // UI green. The official brand hex #459243 is only 3.86:1 against
        // white, which fails WCAG AA (4.5:1) for normal-size text and for
        // white text on green buttons. #3a7a38 is the same hue ~16% darker
        // (5.1:1 on white) so text, buttons and badges stay readable.
        // Keep exact-brand uses (logo files, manifest/theme-color) on "brand".
        "aspac-green": "#3a7a38",
        "aspac-yellow": "#EBD839",
        brand: "#459243",

        // semantic names
        primary: "#3a7a38",
        accent: "#EBD839",
        // WCAG-safe darker green for small/normal-weight text on white or
        // accent-yellow backgrounds, where "primary" alone falls short of
        // the 4.5:1 contrast ratio required for non-large text.
        "primary-dark": "#1c3a1c",
      },
       keyframes: {
        wave: {
          '0%, 100%': { transform: 'rotate(0deg)' },
          '10%': { transform: 'rotate(14deg)' },
          '20%': { transform: 'rotate(-8deg)' },
          '30%': { transform: 'rotate(14deg)' },
          '40%': { transform: 'rotate(-4deg)' },
          '50%': { transform: 'rotate(10deg)' },
          '60%': { transform: 'rotate(0deg)' },
        },
        float: {
          '0%, 100%': { transform: 'translateY(0)' },
          '50%': { transform: 'translateY(-6px)' },
        },
      },
        animation: {
        'wave-hand': 'wave 2.5s infinite',
        'float': 'float 3s ease-in-out infinite',
      },
    },
  },
  plugins: [],
};
