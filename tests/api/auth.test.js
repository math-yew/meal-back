const { test, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { app, resetDb, registerUser } = require('../helpers');

beforeEach(resetDb);

test('registering logs the user in without exposing the password', async () => {
    const agent = await registerUser('alice');
    const { body } = await agent.get('/auth/me').expect(200);
    assert.deepEqual(body, { id: body.id, username: 'alice', email: 'alice@example.com' });
});

test('registering an email twice is rejected', async () => {
    await registerUser('alice');
    const { body } = await request(app)
        .post('/auth/register')
        .send({ username: 'other', email: 'alice@example.com', password: 'x' })
        .expect(400);
    assert.ok(body.error);
});

test('login works with the right password', async () => {
    await registerUser('alice');
    const agent = request.agent(app);
    const { body } = await agent
        .post('/auth/login')
        .send({ email: 'alice@example.com', password: 'secret' })
        .expect(200);
    assert.deepEqual(body, { id: body.id, username: 'alice' });
    await agent.get('/auth/me').expect(200);
});

test('wrong password and unknown email return the same JSON error', async () => {
    await registerUser('alice');
    for (const email of ['alice@example.com', 'nobody@example.com']) {
        const { body } = await request(app)
            .post('/auth/login')
            .send({ email, password: 'wrong' })
            .expect(401);
        assert.deepEqual(body, { error: 'Incorrect email or password.' });
    }
});

test('logout ends the session', async () => {
    const agent = await registerUser();
    await agent.post('/auth/logout').expect(200);
    await agent.get('/auth/me').expect(401);
    await agent.get('/recipes').expect(401);
});
