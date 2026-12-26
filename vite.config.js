import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // Tauri expects this exact port, and watching its build output stalls Vite.
  server: { port: 5173, strictPort: true, watch: { ignored: ["**/src-tauri/**"] } },
});
