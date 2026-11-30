import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

/** Endereço da API em desenvolvimento (ver apps/api/.env.example). */
export const API_DEV = "http://127.0.0.1:3001";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    host: "127.0.0.1",
    port: 5173,
    strictPort: true,
    // O painel chama /api na própria origem e o Vite encaminha para a API:
    // assim o cookie de sessão pode ser SameSite=Strict (ARCHITECTURE §6.1).
    proxy: {
      "/api": { target: API_DEV, changeOrigin: false },
    },
  },
});
