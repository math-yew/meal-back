// Serves the real app on an empty in-memory database for the browser tests.
const { app, resetDb } = require('../helpers');

resetDb().then(() => app.listen(process.env.PORT));
