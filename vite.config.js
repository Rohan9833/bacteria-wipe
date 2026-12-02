import react from "@vitejs/plugin-react";
import basicSsl from "@vitejs/plugin-basic-ssl";
import { defineConfig } from "vite";

export default defineConfig(({ mode }) => ({
  base: mode === "ios" ? "./" : "/voltaprazeradicate/",

  plugins: [
    react(),
    basicSsl(),
  ],

  server: {
    host: "0.0.0.0",
    port: 5173,
  },
}));