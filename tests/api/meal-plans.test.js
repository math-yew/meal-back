const { test, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { app, resetDb, setCreatedAt, registerUser } = require('../helpers');

beforeEach(resetDb);

const createRecipe = async (agent, title, ingredients = []) =>
    (await agent.post('/recipes').send({ title, ingredients }).expect(201)).body.id;

const createPlan = async (agent, name, recipe_ids = []) =>
    (await agent.post('/meal-plans').send({ name, recipe_ids }).expect(201)).body.id;

const listPlans = async (agent) =>
    (await agent.get('/meal-plans').expect(200)).body
        .map(p => ({ name: p.name, recipes: p.Recipes.map(r => r.title).sort() }));

// Without the ids, which grocery-sections.test.js covers
const groceries = async (agent, planId) =>
    (await agent.get(`/meal-plans/${planId}/grocery-list`).expect(200)).body
        .map(({ ingredient_id, section_id, ...item }) => item);

test('every meal plan route requires login', async () => {
    const anon = request(app);
    await anon.get('/meal-plans').expect(401);
    await anon.post('/meal-plans').send({ name: 'x' }).expect(401);
    await anon.put('/meal-plans/1').send({ name: 'x' }).expect(401);
    await anon.delete('/meal-plans/1').expect(401);
    await anon.get('/meal-plans/1/grocery-list').expect(401);
});

test('meal plans can be created, edited and deleted', async () => {
    const agent = await registerUser();
    const soup = await createRecipe(agent, 'Soup');
    const stew = await createRecipe(agent, 'Stew');
    const cake = await createRecipe(agent, 'Cake');

    const id = await createPlan(agent, 'Week', [soup, stew]);
    assert.deepEqual(await listPlans(agent), [{ name: 'Week', recipes: ['Soup', 'Stew'] }]);

    await agent.put(`/meal-plans/${id}`).send({ name: 'Party', recipe_ids: [stew, cake] }).expect(200);
    assert.deepEqual(await listPlans(agent), [{ name: 'Party', recipes: ['Cake', 'Stew'] }]);

    await agent.delete(`/meal-plans/${id}`).expect(204);
    assert.deepEqual(await listPlans(agent), []);
    await agent.get(`/recipes/${soup}`).expect(200); // recipes outlive the plan
});

test('meal plans are listed newest first', async () => {
    const agent = await registerUser();
    await setCreatedAt('meal_plans', await createPlan(agent, 'Old'), '2026-01-01');
    await setCreatedAt('meal_plans', await createPlan(agent, 'New'), '2026-01-02');
    assert.deepEqual((await listPlans(agent)).map(p => p.name), ['New', 'Old']);
});

test("users cannot see or change each other's meal plans", async () => {
    const alice = await registerUser('alice');
    const bob = await registerUser('bob');
    const id = await createPlan(alice, 'Private');

    assert.deepEqual(await listPlans(bob), []);
    await bob.get(`/meal-plans/${id}/grocery-list`).expect(404);
    await bob.put(`/meal-plans/${id}`).send({ name: 'Stolen' }).expect(404);
    await bob.delete(`/meal-plans/${id}`).expect(404);
    assert.deepEqual((await listPlans(alice)).map(p => p.name), ['Private']);
});

test("another user's recipe cannot be added to a meal plan", async () => {
    const alice = await registerUser('alice');
    const bob = await registerUser('bob');
    const secret = await createRecipe(alice, 'Secret sauce', [{ name: 'love', amount: '1' }]);
    const soup = await createRecipe(bob, 'Soup');

    const id = await createPlan(bob, 'Week', [secret, soup]);
    assert.deepEqual(await listPlans(bob), [{ name: 'Week', recipes: ['Soup'] }]);

    await bob.put(`/meal-plans/${id}`).send({ name: 'Week', recipe_ids: [secret, soup] }).expect(200);
    assert.deepEqual(await listPlans(bob), [{ name: 'Week', recipes: ['Soup'] }]);
    assert.deepEqual((await bob.get(`/meal-plans/${id}/grocery-list`).expect(200)).body, []);
});

test('the grocery list totals matching units and keeps different units apart', async () => {
    const agent = await registerUser();
    const bread = await createRecipe(agent, 'Bread', [
        { name: 'flour', amount: '1.5', unit: 'cups' },
        { name: 'eggs', amount: '2' },
        { name: 'salt', amount: null }
    ]);
    const cake = await createRecipe(agent, 'Cake', [
        { name: 'flour', amount: '2', unit: 'cups' },
        { name: 'eggs', amount: '3' }
    ]);
    const roux = await createRecipe(agent, 'Roux', [{ name: 'flour', amount: '1', unit: 'tbsp' }]);
    await createRecipe(agent, 'Not in the plan', [{ name: 'caviar', amount: '1' }]);

    const id = await createPlan(agent, 'Week', [bread, cake, roux]);
    const body = await groceries(agent, id);

    const key = item => `${item.name} ${item.unit}`;
    assert.deepEqual(body.sort((a, b) => key(a).localeCompare(key(b))), [
        { name: 'eggs', amount: 5, unit: '' },
        { name: 'flour', amount: 3.5, unit: 'cups' },
        { name: 'flour', amount: 1, unit: 'tbsp' },
        { name: 'salt', amount: 0, unit: '' }
    ]);
});

test('grocery list thirds add up to a whole', async () => {
    const agent = await registerUser();
    const ids = [];
    for (const title of ['A', 'B', 'C']) {
        ids.push(await createRecipe(agent, title, [{ name: 'milk', amount: 0.33, unit: 'cups' }]));
    }
    const id = await createPlan(agent, 'Week', ids);
    const body = await groceries(agent, id);
    assert.deepEqual(body, [{ name: 'milk', amount: 1, unit: 'cups' }]);
});
