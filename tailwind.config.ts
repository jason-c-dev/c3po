import type { Config } from "tailwindcss";

export default {
  content: ["./src/client/**/*.{ts,tsx}"],
  darkMode: "class",
  theme: {
    extend: {},
  },
  plugins: [],
} satisfies Config;
