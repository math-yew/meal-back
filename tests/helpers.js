// Must be set before the server loads: it selects the in-memory SQLite database.
process.env.NODE_ENV = 'test';

const request = require('supertest');
const app = require('../server/app');
const { sequelize } = require('../server/models');

// Drops and recreates every table, so it refuses to run on anything but in-memory SQLite.
async function resetDb() {
    if (sequelize.getDialect() !== 'sqlite' || sequelize.options.storage !== ':memory:') {
        throw new Error('Refusing to reset a database that is not in-memory SQLite');
    }
    await sequelize.sync({ force: true });
    // These columns exist in TiDB but not in the models; the list routes sort by them.
    for (const table of ['recipes', 'meal_plans']) {
        await sequelize.query(`ALTER TABLE ${table} ADD COLUMN created_at DATETIME`);
    }
}

const setCreatedAt = (table, id, createdAt) =>
    sequelize.query(`UPDATE ${table} SET created_at = ? WHERE id = ?`, { replacements: [createdAt, id] });

// Returns a supertest agent that keeps the new user's session cookie.
async function registerUser(username = 'alice') {
    const agent = request.agent(app);
    await agent
        .post('/auth/register')
        .send({ username, email: `${username}@example.com`, password: 'secret' })
        .expect(200);
    return agent;
}

module.exports = { app, sequelize, resetDb, setCreatedAt, registerUser };
