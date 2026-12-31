const { test, expect } = require('@playwright/test');

const button = (page, name) => page.getByRole('button', { name, exact: true });
// The form labels are not linked to their inputs, so find the field next to the label.
const field = (page, label) => page.locator(`label:text-is("${label}") + *`);

let userCount = 0;

async function signUp(page) {
    const username = `cook${Date.now()}_${userCount++}`;
    const email = `${username}@example.com`;
    await page.goto('/');
    await button(page, 'Sign up here').click();
    await field(page, 'Username').fill(username);
    await field(page, 'Email').fill(email);
    await field(page, 'Password').fill('secret');
    await button(page, 'Sign Up').click();
    await expect(page.getByText(`Welcome back, ${username}`)).toBeVisible();
    return { username, email };
}

async function fillIngredient(page, index, { amount = '', unit = '', name = '', modifier = '' }) {
    await page.getByPlaceholder('Qty').nth(index).fill(amount);
    await page.getByPlaceholder('Unit', { exact: true }).nth(index).fill(unit);
    await page.getByPlaceholder('Ingredient Name').nth(index).fill(name);
    await page.getByPlaceholder('Modifier').nth(index).fill(modifier);
}

async function addRecipe(page, title, ingredients) {
    await button(page, '+ New Recipe').click();
    await field(page, 'Recipe Title').fill(title);
    for (const [i, ingredient] of ingredients.entries()) {
        if (i > 0) await button(page, '+ Add').click();
        await fillIngredient(page, i, ingredient);
    }
    await button(page, 'Publish Recipe').click();
    await expect(page.getByRole('heading', { name: title })).toBeVisible();
}

test('sign up, log out and log back in', async ({ page }) => {
    const { username, email } = await signUp(page);
    await button(page, 'Logout').click();

    await field(page, 'Email').fill(email);
    await field(page, 'Password').fill('wrong');
    await button(page, 'Login').click();
    await expect(page.getByText('Incorrect email or password.')).toBeVisible();

    await field(page, 'Password').fill('secret');
    await button(page, 'Login').click();
    await expect(page.getByText(`Welcome back, ${username}`)).toBeVisible();

    await page.reload();
    await expect(page.getByText(`Welcome back, ${username}`)).toBeVisible();
});

test('add, view, edit and delete a recipe', async ({ page }) => {
    await signUp(page);
    await addRecipe(page, 'Pancakes', [
        { amount: '2', unit: 'cups', name: 'flour', modifier: 'sifted' },
        { name: 'salt' }, // no quantity
        {} // blank row, should be dropped
    ]);

    await button(page, 'View Full Details').click();
    const items = page.getByRole('listitem');
    await expect(items).toHaveCount(2);
    await expect(items.filter({ hasText: 'flour' })).toHaveText(/2(\.00)? cups\s*flour\s*\(sifted\)/);
    await expect(items.filter({ hasText: 'salt' })).toHaveText(/^\s*salt$/);

    await button(page, 'Edit').click();
    await field(page, 'Recipe Title').fill('Waffles');
    await button(page, 'Save Changes').click();
    await expect(page.getByRole('heading', { name: 'Waffles' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Pancakes' })).toHaveCount(0);

    await button(page, 'View Full Details').click();
    await expect(items).toHaveCount(2);
    page.once('dialog', dialog => dialog.accept());
    await button(page, 'Delete').click();
    await expect(page.getByText('No recipes found.')).toBeVisible();
});

test('a recipe that fails to load shows an error and stays on the list', async ({ page }) => {
    await signUp(page);
    await addRecipe(page, 'Pancakes', [{ name: 'flour' }]);
    await page.route(/\/recipes\/\d+$/, route => route.fulfill({ status: 500, json: { error: 'Unknown column' } }));

    const alert = page.waitForEvent('dialog');
    const click = button(page, 'View Full Details').click();
    const dialog = await alert;
    expect(dialog.message()).toBe('Could not load recipe details.');
    await dialog.accept();
    await click;
    await expect(button(page, 'View Full Details')).toBeVisible();
});

test('an ingredient with a quantity but no name blocks saving', async ({ page }) => {
    await signUp(page);
    await button(page, '+ New Recipe').click();
    await field(page, 'Recipe Title').fill('Mystery');
    await fillIngredient(page, 0, { amount: '2' });
    await button(page, 'Publish Recipe').click();

    const name = page.getByPlaceholder('Ingredient Name');
    await expect(name).toBeFocused();
    expect(await name.evaluate(input => input.validity.valueMissing)).toBe(true);
    await expect(page.getByRole('heading', { name: 'Create New Recipe' })).toBeVisible();
});

test('a meal list produces a combined grocery list', async ({ page }) => {
    await signUp(page);
    await addRecipe(page, 'Bread', [{ amount: '1.5', unit: 'cups', name: 'flour' }, { name: 'salt' }]);
    await addRecipe(page, 'Cake', [{ amount: '2', unit: 'cups', name: 'flour' }]);

    await button(page, 'Meal Lists').click();
    await button(page, '+ Create List').click();
    await page.getByPlaceholder('List Name').fill('Camping');
    await page.getByLabel('Bread').check();
    await page.getByLabel('Cake').check();
    await button(page, 'Save List').click();

    await expect(page.getByText('2 recipes included')).toBeVisible();
    await page.getByRole('button', { name: 'Grocery List' }).click();
    await expect(page.getByRole('heading', { name: 'Grocery List: Camping' })).toBeVisible();

    const items = page.getByRole('listitem');
    await expect(items).toHaveCount(2);
    await expect(items.filter({ hasText: 'flour' })).toHaveText(/^3\.5 cups\s*flour$/);
    await expect(items.filter({ hasText: 'salt' })).toHaveText(/^\s*salt$/); // no "0"
});

const PASTED_RECIPE = `Creamy Garlic Pasta
Jump to Recipe
Prep Time: 10 mins
Cook Time: 20 mins
Serves 4 people
Ingredients
1 1/2 cups cream, warmed
2 cloves garlic
Salt
Instructions
Boil the pasta.
Toss with the garlic.`;

test('pasted recipe text fills in the form and lists unused text', async ({ page }) => {
    await signUp(page);
    await button(page, '+ New Recipe').click();
    await button(page, 'Paste Recipe Text').click();
    await expect(button(page, 'Fill In Form')).toBeDisabled();
    const box = page.getByLabel('Paste a recipe to fill in the form');
    await box.fill('hello there');
    await button(page, 'Fill In Form').click();
    await expect(page.getByRole('alert')).toContainText('No ingredients or instructions');

    await box.fill(PASTED_RECIPE);
    await button(page, 'Fill In Form').click();
    await expect(box).toHaveCount(0);
    await expect(field(page, 'Recipe Title')).toHaveValue('Creamy Garlic Pasta');
    await expect(field(page, 'Prep Time (mins)')).toHaveValue('10');
    await expect(field(page, 'Cook Time (mins)')).toHaveValue('20');
    await expect(field(page, 'Servings (Qty)')).toHaveValue('4');
    await expect(field(page, 'Instructions')).toHaveValue('Boil the pasta.\nToss with the garlic.');
    await expect(page.getByPlaceholder('Ingredient Name')).toHaveCount(3);
    await expect(page.getByPlaceholder('Qty').first()).toHaveValue('1.5');
    await expect(page.getByRole('region', { name: 'Unused text' }).getByRole('listitem')).toHaveText(['Jump to Recipe']);

    await button(page, 'Publish Recipe').click();
    await button(page, 'View Full Details').click();
    await expect(page.getByRole('listitem').filter({ hasText: 'cream' })).toHaveText(/1\.5\d* cups\s*cream\s*\(warmed\)/);
    await button(page, 'Edit').click();
    await expect(button(page, 'Save Changes')).toBeVisible();
    await expect(button(page, 'Paste Recipe Text')).toHaveCount(0);
});

test('pasted text asks before replacing what was typed', async ({ page }) => {
    await signUp(page);
    await button(page, '+ New Recipe').click();
    await field(page, 'Recipe Title').fill('My Own');
    await button(page, 'Paste Recipe Text').click();
    await page.getByLabel('Paste a recipe to fill in the form').fill(PASTED_RECIPE);

    page.once('dialog', dialog => dialog.dismiss());
    await button(page, 'Fill In Form').click();
    await expect(field(page, 'Recipe Title')).toHaveValue('My Own');

    page.once('dialog', dialog => dialog.accept());
    await button(page, 'Fill In Form').click();
    await expect(field(page, 'Recipe Title')).toHaveValue('Creamy Garlic Pasta');
});
