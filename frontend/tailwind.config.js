/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        cyber: {
          bg: "#070a13",
          card: "rgba(13, 20, 38, 0.45)",
          "card-hover": "rgba(20, 30, 58, 0.6)",
          sidebar: "rgba(8, 12, 24, 0.85)",
          border: "rgba(255, 255, 255, 0.06)",
          "border-active": "rgba(6, 182, 212, 0.35)",
          primary: "#06b6d4",    // Neon Cyan
          secondary: "#8b5cf6",  // Violet Glow
          success: "#10b981",    // Emerald Safe
          warning: "#f59e0b",    // Warning Amber
          danger: "#ef4444",     // Crimson Alert
        }
      },
      fontFamily: {
        heading: ["Outfit", "Inter", "sans-serif"],
        body: ["Inter", "sans-serif"],
      },
      boxShadow: {
        cyan: "0 0 15px rgba(6, 182, 212, 0.35)",
        red: "0 0 25px rgba(239, 68, 68, 0.55)",
        purple: "0 0 15px rgba(139, 92, 246, 0.3)",
      },
      animation: {
        pulse: "pulse 1.8s infinite",
        flash: "flash 1.2s infinite",
        "fade-in": "fadeIn 0.5s ease-out forwards",
      },
      keyframes: {
        pulse: {
          "0%, 100%": { opacity: 1, transform: "scale(1)" },
          "50%": { opacity: .4, transform: "scale(1.05)" }
        },
        flash: {
          "0%, 100%": { opacity: 1 },
          "50%": { opacity: 0.3 }
        },
        fadeIn: {
          "0%": { opacity: 0, transform: "translateY(10px)" },
          "100%": { opacity: 1, transform: "translateY(0)" }
        }
      }
    },
  },
  plugins: [],
}
