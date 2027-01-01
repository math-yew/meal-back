require('dotenv').config();

module.exports = {
    port: process.env.PORT || 8080,
    sessionSecret: process.env.SESSION_SECRET || 'fallback-secret-key',
    isTest: process.env.NODE_ENV === 'test',
    database: {
        name: process.env.TIDB_DB_NAME || 'test',
        user: process.env.TIDB_USER,
        password: process.env.TIDB_PASSWORD,
        host: process.env.TIDB_HOST
    }
};
