import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from 'tailwindcss';

const api = 'http://localhost:8080';

// lib/ and hooks/ hold state (routes, cache, contexts) that swapping a module in place would duplicate
const reloadForStatefulModules = {
    name: 'reload-for-stateful-modules',
    handleHotUpdate({ file, server }) {
        if (!/\/client\/src\/(lib|hooks)\//.test(file)) return;
        server.ws.send({ type: 'full-reload' });
        return [];
    }
};

export default defineConfig({
    root: 'client',
    plugins: [react(), reloadForStatefulModules],
    css: {
        postcss: {
            // Relative to the repo root. Keep forward slashes: backslashes break the matching on Windows.
            plugins: [tailwindcss({ content: ['./client/index.html', './client/src/**/*.{js,jsx}'] })]
        }
    },
    build: { outDir: '../dist', emptyOutDir: true },
    server: {
        port: 5173,
        strictPort: true,
        fs: { allow: ['.', '../shared', '../node_modules'] },
        proxy: { '/auth': api, '/recipes': api, '/meal-plans': api, '/grocery-sections': api }
    }
});
