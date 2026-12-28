import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: ["class"],
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    container: {
      center: true,
      padding: "1.5rem",
      screens: {
        "2xl": "1440px",
      },
    },
    extend: {
      colors: {
        border: "hsl(var(--border))",
        input: "hsl(var(--input))",
        ring: "hsl(var(--ring))",
        background: "hsl(var(--background))",
        foreground: "hsl(var(--foreground))",
        primary: {
          DEFAULT: "#123B63",
          50: "#EEF4FA",
          100: "#D5E4F2",
          200: "#ABC8E5",
          500: "#1769AA",
          600: "#123B63",
          700: "#0E2E4E",
          800: "#0A223B",
          foreground: "#FFFFFF",
        },
        secondary: {
          DEFAULT: "#1769AA",
          foreground: "#FFFFFF",
        },
        accent: {
          DEFAULT: "#20B486",
          50: "#E8F8F2",
          100: "#C5EFE0",
          500: "#20B486",
          600: "#19966F",
          foreground: "#FFFFFF",
        },
        surface: "#F5F7FB",
        ink: "#172B4D",
        muted: {
          DEFAULT: "hsl(var(--muted))",
          foreground: "hsl(var(--muted-foreground))",
        },
        destructive: {
          DEFAULT: "hsl(var(--destructive))",
          foreground: "hsl(var(--destructive-foreground))",
        },
        popover: {
          DEFAULT: "hsl(var(--popover))",
          foreground: "hsl(var(--popover-foreground))",
        },
        card: {
          DEFAULT: "hsl(var(--card))",
          foreground: "hsl(var(--card-foreground))",
        },
      },
      borderRadius: {
        lg: "var(--radius)",
        md: "calc(var(--radius) - 2px)",
        sm: "calc(var(--radius) - 4px)",
      },
      fontFamily: {
        sans: ["var(--font-inter)", "system-ui", "-apple-system", "sans-serif"],
      },
      boxShadow: {
        card: "0 1px 3px 0 rgba(18, 59, 99, 0.06), 0 1px 2px -1px rgba(18, 59, 99, 0.04)",
        elevated: "0 10px 25px -5px rgba(18, 59, 99, 0.10), 0 8px 10px -6px rgba(18, 59, 99, 0.05)",
      },
    },
  },
  plugins: [require("tailwindcss-animate")],
};

export default config;
