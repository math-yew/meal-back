const { defineConfig } = require('@playwright/test');

const port = 8099;

module.exports = defineConfig({
    testDir: './tests/e2e',
    workers: 1,
    use: {
        baseURL: `http://localhost:${port}`,
        channel: 'msedge' // uses the installed Edge, so there is no browser to download
    },
    webServer: {
        command: 'npm run build && node tests/e2e/server.js',
        env: { PORT: String(port) },
        url: `http://localhost:${port}`,
        reuseExistingServer: false // never run against a server connected to TiDB
    }
});
