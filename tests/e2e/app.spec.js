const { test, expect } = require('@playwright/test');

const button = (page, name) => page.getByRole('button', { name, exact: true });
const link = (page, name) => page.getByRole('link', { name, exact: true });
const heading = (page, name) => page.getByRole('heading', { name, exact: true });
const field = (page, label) => page.getByLabel(label, { exact: true });
const menu = (page, name) => page.getByRole('navigation').getByRole('link', { name });
const row = (page, label, index) => page.getByLabel(`${label} for ingredient ${index + 1}`, { exact: true });
const ALL_RECIPES = /\/recipes$/;
const ONE_RECIPE = /\/recipes\/\d+$/;

// Browser pop-ups were replaced by dialogs in the page, so any that appears is a bug
test.beforeEach(({ page }) => {
    page.on('dialog', dialog => {
        if (dialog.type() === 'beforeunload') return dialog.accept();
        throw new Error(`Unexpected browser pop-up: ${dialog.message()}`);
    });
});

let userCount = 0;

async function signUp(page) {
    const username = `cook${Date.now()}_${userCount++}`;
    const email = `${username}@example.com`;
    await page.goto('/');
    await button(page, 'Sign up here').click();
    await field(page, 'Username').fill(username);
    await field(page, 'Email').fill(email);
    await field(page, 'Password').fill('secret');
    await button(page, 'Sign up').click();
    await expect(page.getByText(`Welcome back, ${username}`)).toBeVisible();
    return { username, email };
}

async function logIn(page, email) {
    await field(page, 'Email').fill(email);
    await field(page, 'Password').fill('secret');
    await button(page, 'Log in').click();
}

async function fillIngredient(page, index, { amount = '', unit = '', name = '', modifier = '' }) {
    await row(page, 'Qty', index).fill(amount);
    await row(page, 'Unit', index).fill(unit);
    await row(page, 'Ingredient', index).fill(name);
    await row(page, 'Notes', index).fill(modifier);
}

// Ends on the new recipe's page
async function addRecipe(page, title, ingredients = []) {
    await link(page, '+ New Recipe').click();
    await field(page, 'Recipe title').fill(title);
    for (const [i, ingredient] of ingredients.entries()) {
        if (i > 0) await button(page, '+ Add ingredient').click();
        await fillIngredient(page, i, ingredient);
    }
    await button(page, 'Save Recipe').click();
    await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible();
    await expect(page.getByText('Recipe saved')).toBeVisible();
}

async function addMealList(page, name, recipes) {
    await menu(page, 'Meal Lists').click();
    await page.getByRole('link', { name: /Create your first meal list|\+ New Meal List/ }).click();
    await field(page, 'List name').fill(name);
    for (const recipe of recipes) await page.getByRole('checkbox', { name: recipe }).check();
    await button(page, 'Save List').click();
    await expect(heading(page, name)).toBeVisible();
}

test('sign up, log out and log back in', async ({ page }) => {
    const { username, email } = await signUp(page);
    await button(page, 'Log out').click();

    await field(page, 'Email').fill(email);
    await field(page, 'Password').fill('wrong');
    await button(page, 'Log in').click();
    await expect(page.getByRole('alert')).toHaveText('Incorrect email or password.');

    await field(page, 'Password').fill('secret');
    await button(page, 'Log in').click();
    await expect(page.getByText(`Welcome back, ${username}`)).toBeVisible();

    await page.reload();
    await expect(page.getByText(`Welcome back, ${username}`)).toBeVisible();
});

test('add, view, edit and delete a recipe', async ({ page }) => {
    await signUp(page);
    await addRecipe(page, 'Pancakes', [
        { amount: '1/2', unit: 'cups', name: 'flour', modifier: 'sifted' },
        { amount: '1 1/3', unit: 'cups', name: 'milk' },
        { amount: '1.00', name: 'egg' },
        { name: 'salt' }, // no quantity
        {} // blank row, should be dropped
    ]);

    const items = page.getByRole('main').getByRole('listitem');
    await expect(items).toHaveText([/^½ cups\s*flour\s*\(sifted\)$/, /^1⅓ cups\s*milk$/, /^1\s*egg$/, /^salt$/]);
    await expect(page.getByText('0 min')).toHaveCount(0);

    await link(page, 'Edit').click();
    await expect(row(page, 'Qty', 0)).toHaveValue('1/2');
    await expect(row(page, 'Qty', 1)).toHaveValue('1 1/3');
    await expect(row(page, 'Qty', 2)).toHaveValue('1');
    await field(page, 'Recipe title').fill('Waffles');
    await button(page, 'Save Changes').click();
    await expect(heading(page, 'Waffles')).toBeVisible();
    await expect(items).toHaveCount(4);

    await button(page, 'Delete').click();
    const dialog = page.getByRole('dialog', { name: 'Delete "Waffles"?' });
    await expect(button(dialog, 'Cancel')).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await expect(heading(page, 'Waffles')).toBeVisible();

    await button(page, 'Delete').click();
    await button(dialog, 'Delete recipe').click();
    await expect(page.getByText('Recipe deleted')).toBeVisible();
    await expect(link(page, 'Add your first recipe')).toBeVisible();
});

test('an unusable quantity or a missing name blocks saving', async ({ page }) => {
    await signUp(page);
    await link(page, '+ New Recipe').click();
    await field(page, 'Recipe title').fill('Mystery');
    await fillIngredient(page, 0, { amount: '2' });
    await button(page, 'Save Recipe').click();
    const name = row(page, 'Ingredient', 0);
    await expect(name).toBeFocused();
    expect(await name.evaluate(input => input.validity.valueMissing)).toBe(true);

    await fillIngredient(page, 0, { amount: 'some', name: 'flour' });
    await button(page, 'Save Recipe').click();
    await expect(row(page, 'Qty', 0)).toBeFocused();
    await expect(page.getByText('Use a number or fraction, like 1 1/2.')).toBeVisible();
    await row(page, 'Qty', 0).fill('2½');
    await expect(page.getByText('Use a number or fraction, like 1 1/2.')).toHaveCount(0);
    await button(page, 'Save Recipe').click();
    await expect(page.getByRole('main').getByRole('listitem')).toHaveText(/^2½\s*flour$/);
});

test('the menu, Back and refresh move between pages', async ({ page }) => {
    await signUp(page);
    await addRecipe(page, 'Bread');
    await page.reload();
    await expect(heading(page, 'Bread')).toBeVisible();

    await menu(page, 'Meal Lists').click();
    await expect(heading(page, 'Your Meal Lists')).toBeVisible();
    await expect(menu(page, 'Meal Lists')).toHaveAttribute('aria-current', 'page');
    await page.goBack();
    await expect(heading(page, 'Bread')).toBeVisible();
    await page.goForward();
    await menu(page, 'Recipes').click();
    await expect(heading(page, 'Your Recipes')).toBeVisible();
    await expect(menu(page, 'Recipes')).toHaveAttribute('aria-current', 'page');
    await expect(menu(page, 'Meal Lists')).not.toHaveAttribute('aria-current');

    await page.goto('/#/nowhere');
    await expect(page).toHaveURL(/#\/recipes$/);
    await page.goto('/#/recipes/999999');
    await expect(page.getByText("This recipe doesn't exist any more.")).toBeVisible();
});

test('saving or cancelling an edit does not leave the form in the Back history', async ({ page }) => {
    await signUp(page);
    await addRecipe(page, 'Bread');
    await link(page, '← Back to Recipes').click();
    await page.getByText('No instructions yet.').click({ force: true }); // the link covers the whole card
    await link(page, 'Edit').click();
    await button(page, 'Cancel').click();
    await expect(heading(page, 'Bread')).toBeVisible();
    await link(page, 'Edit').click();
    await field(page, 'Recipe title').fill('Rolls');
    await button(page, 'Save Changes').click();
    await expect(heading(page, 'Rolls')).toBeVisible();
    await page.goBack();
    await expect(heading(page, 'Your Recipes')).toBeVisible();
});

test('unsaved changes are kept unless the user discards them', async ({ page }) => {
    await signUp(page);
    await addRecipe(page, 'Bread');
    await link(page, 'Edit').click();
    await field(page, 'Recipe title').fill('Half finished');
    const dialog = page.getByRole('dialog', { name: 'Discard your changes?' });

    for (const leave of [
        () => button(page, 'Cancel').click(),
        () => menu(page, 'Meal Lists').click(),
        () => button(page, 'Log out').click(),
        () => page.goBack()
    ]) {
        await leave();
        await button(dialog, 'Keep editing').click();
        await expect(dialog).toHaveCount(0);
        await expect(page).toHaveURL(/\/edit$/);
        await expect(field(page, 'Recipe title')).toHaveValue('Half finished');
    }

    await page.goBack();
    await button(dialog, 'Discard changes').click();
    await expect(heading(page, 'Bread')).toBeVisible();

    // The new recipe form must not start with the edited recipe in it
    await link(page, 'Edit').click();
    await field(page, 'Recipe title').fill('Changed');
    await link(page, '+ New Recipe').click();
    await button(dialog, 'Discard changes').click();
    await expect(heading(page, 'New Recipe')).toBeVisible();
    await expect(field(page, 'Recipe title')).toHaveValue('');
    await menu(page, 'Recipes').click(); // nothing typed, so no question
    await expect(heading(page, 'Your Recipes')).toBeVisible();
});

test('failed requests are explained and nothing typed is lost', async ({ page }) => {
    await signUp(page);
    await addRecipe(page, 'Bread');
    const broken = route => route.fulfill({ status: 500, json: { error: 'Unknown column' } });
    const alert = page.getByRole('alert');

    await page.route(ONE_RECIPE, broken);
    await button(page, 'Delete').click();
    await button(page, 'Delete recipe').click();
    await expect(alert).toContainText("Couldn't delete the recipe.");
    await expect(heading(page, 'Bread')).toBeVisible();
    await button(page, 'Dismiss message').click();
    await expect(alert).toHaveCount(0);

    await page.reload();
    await expect(alert).toHaveText("Couldn't load this recipe.");
    await page.unroute(ONE_RECIPE);
    await button(page, 'Try again').click();
    await expect(heading(page, 'Bread')).toBeVisible();

    await page.route(ALL_RECIPES, broken);
    await menu(page, 'Recipes').click();
    await expect(alert).toHaveText("Couldn't load your recipes.");
    await link(page, '+ New Recipe').click();
    await field(page, 'Recipe title').fill('Cake');
    await button(page, 'Save Recipe').click();
    await expect(alert).toContainText("Couldn't save your recipe.");
    await expect(field(page, 'Recipe title')).toHaveValue('Cake');
    await page.unroute(ALL_RECIPES);
    await button(page, 'Save Recipe').click();
    await expect(heading(page, 'Cake')).toBeVisible();
});

test('a form survives the session ending', async ({ page }) => {
    const { email } = await signUp(page);
    await link(page, '+ New Recipe').click();
    await field(page, 'Recipe title').fill('Long recipe');
    await page.context().clearCookies();
    await button(page, 'Save Recipe').click();
    await expect(page.getByText('Your session ended. Please log in again.')).toBeVisible();

    await logIn(page, email);
    await expect(field(page, 'Recipe title')).toHaveValue('Long recipe');
    await button(page, 'Save Recipe').click();
    await expect(heading(page, 'Long recipe')).toBeVisible();
});

test('logging in opens the address that was asked for', async ({ page }) => {
    const { email } = await signUp(page);
    await addRecipe(page, 'Bread');
    const address = page.url();
    await page.context().clearCookies();
    await page.goto('about:blank');
    await page.goto(address);
    await logIn(page, email);
    await expect(heading(page, 'Bread')).toBeVisible();
});

test('recipes can be searched by title', async ({ page }) => {
    await signUp(page);
    await addRecipe(page, 'Banana Bread');
    await addRecipe(page, 'Soup');
    await menu(page, 'Recipes').click();
    await page.getByLabel('Search recipes').fill('bread');
    await expect(page.getByRole('article')).toHaveCount(1);
    await expect(heading(page, 'Banana Bread')).toBeVisible();
    await page.getByLabel('Search recipes').fill('pizza');
    await expect(page.getByText('No recipes match "pizza".')).toBeVisible();
    await button(page, 'Clear search').click();
    await expect(page.getByRole('article')).toHaveCount(2);
});

test('a meal list produces a combined grocery list', async ({ page }) => {
    await signUp(page);
    await addRecipe(page, 'Bread', [{ amount: '1.5', unit: 'cups', name: 'flour' }, { name: 'salt' }]);
    await addRecipe(page, 'Cake', [{ amount: '2', unit: 'cups', name: 'flour' }]);
    await addMealList(page, 'Camping', ['Bread', 'Cake']);
    await expect(page.getByText('2 recipes', { exact: true })).toBeVisible();

    await page.getByRole('link', { name: 'Grocery List' }).click();
    await expect(heading(page, 'Grocery List: Camping')).toBeVisible();
    const items = page.getByRole('main').getByRole('listitem');
    await expect(items).toHaveCount(2);
    await expect(items.filter({ hasText: 'flour' }).locator('label')).toHaveText(/^3½ cups\s*flour$/);
    await expect(items.filter({ hasText: 'salt' }).locator('label')).toHaveText(/^\s*salt$/); // no "0"

    await page.getByRole('checkbox', { name: 'salt' }).check();
    await page.reload();
    await expect(page.getByRole('checkbox', { name: 'salt' })).toBeChecked();
    await expect(page.getByRole('checkbox', { name: 'flour' })).not.toBeChecked();
    await button(page, 'Clear checkmarks').click();
    await expect(page.getByRole('checkbox', { name: 'salt' })).not.toBeChecked();

    await page.emulateMedia({ media: 'print' });
    await expect(page.getByRole('navigation')).toBeHidden();
    await expect(heading(page, 'Grocery List: Camping')).toBeVisible();
});

test('meal lists link to their recipes and can be edited and deleted', async ({ page }) => {
    await signUp(page);
    await addRecipe(page, 'Bread');
    await addRecipe(page, 'Cake');
    await addMealList(page, 'Party', ['Cake']);
    await expect(page.getByText('1 recipe', { exact: true })).toBeVisible();

    await link(page, 'Cake').click();
    await button(page, 'Delete').click();
    await expect(page.getByRole('dialog')).toContainText('removed from "Party"');
    await button(page, 'Cancel').click();
    await link(page, '← Back to Meal Lists').click();

    await link(page, 'Edit').click();
    await expect(page.getByText('1 selected')).toBeVisible();
    await page.getByLabel('Search recipes').fill('bre');
    await page.getByLabel('Search recipes').press('Enter'); // must not save
    await expect(page.getByRole('checkbox')).toHaveCount(1);
    await page.getByRole('checkbox', { name: 'Bread' }).check();
    await expect(page.getByText('2 selected')).toBeVisible();

    await page.route(/\/meal-plans\/\d+$/, route => route.fulfill({ status: 500, json: { error: 'x' } }));
    await button(page, 'Save Changes').click();
    await expect(page.getByRole('alert')).toContainText("Couldn't save your meal list.");
    await page.unroute(/\/meal-plans\/\d+$/);
    await button(page, 'Save Changes').click();
    await expect(page.getByText('2 recipes', { exact: true })).toBeVisible();

    await button(page, 'Delete').click();
    await button(page, 'Delete list').click();
    await expect(page.getByText('Meal list deleted')).toBeVisible();
    await expect(link(page, 'Create your first meal list')).toBeVisible();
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
    await link(page, '+ New Recipe').click();
    await button(page, 'Paste Recipe Text').click();
    await expect(button(page, 'Fill In Form')).toBeDisabled();
    const box = page.getByLabel('Paste a recipe to fill in the form');
    await box.fill('hello there');
    await button(page, 'Fill In Form').click();
    await expect(page.getByRole('alert')).toContainText('No ingredients or instructions');

    await box.fill(PASTED_RECIPE);
    await button(page, 'Fill In Form').click();
    await expect(box).toHaveCount(0);
    await expect(field(page, 'Recipe title')).toHaveValue('Creamy Garlic Pasta');
    await expect(field(page, 'Prep time (minutes)')).toHaveValue('10');
    await expect(field(page, 'Cook time (minutes)')).toHaveValue('20');
    await expect(field(page, 'Makes')).toHaveValue('4');
    await expect(field(page, 'Instructions')).toHaveValue('Boil the pasta.\nToss with the garlic.');
    await expect(page.getByLabel(/^Ingredient for ingredient/)).toHaveCount(3);
    await expect(row(page, 'Qty', 0)).toHaveValue('1 1/2');
    await expect(page.getByRole('region', { name: 'Unused text' }).getByRole('listitem')).toHaveText(['Jump to Recipe']);

    await button(page, 'Save Recipe').click();
    await expect(page.getByRole('listitem').filter({ hasText: 'cream' })).toHaveText(/^1½ cups\s*cream\s*\(warmed\)$/);
    await link(page, 'Edit').click();
    await expect(button(page, 'Save Changes')).toBeVisible();
    await expect(button(page, 'Paste Recipe Text')).toHaveCount(0);
});

test('pasted text asks before replacing what was typed', async ({ page }) => {
    await signUp(page);
    await link(page, '+ New Recipe').click();
    await field(page, 'Recipe title').fill('My Own');
    await button(page, 'Paste Recipe Text').click();
    await page.getByLabel('Paste a recipe to fill in the form').fill(PASTED_RECIPE);

    await button(page, 'Fill In Form').click();
    const dialog = page.getByRole('dialog', { name: 'Replace what you have entered?' });
    await button(dialog, 'Cancel').click();
    await expect(field(page, 'Recipe title')).toHaveValue('My Own');

    await button(page, 'Fill In Form').click();
    await button(dialog, 'Replace').click();
    await expect(field(page, 'Recipe title')).toHaveValue('Creamy Garlic Pasta');
});

const section = (page, name) => page.getByRole('region', { name, exact: true });
const itemIn = (page, sectionName, item) => section(page, sectionName).getByRole('listitem').filter({ hasText: item });
const moveMenu = (page, item) => page.getByRole('combobox', { name: `Move ${item} to section` });

async function openGroceries(page, ingredients) {
    await signUp(page);
    await addRecipe(page, 'Bread', ingredients);
    await addMealList(page, 'Camping', ['Bread']);
    await page.getByRole('link', { name: 'Grocery List' }).click();
    await expect(heading(page, 'Grocery List: Camping')).toBeVisible();
}

const saved = (page) => page.waitForResponse(res => res.url().includes('/grocery-sections/items/') && res.status() === 204);

test('a grocery item can be dragged to a section and stays there', async ({ page }) => {
    await openGroceries(page, [{ name: 'milk' }, { name: 'salt' }]);
    await expect(itemIn(page, 'Miscellaneous', 'milk')).toBeVisible();

    const response = saved(page);
    await itemIn(page, 'Miscellaneous', 'milk').locator('label span').first().dragTo(section(page, 'Dairy'));
    await expect(itemIn(page, 'Dairy', 'milk')).toBeVisible();
    await response;

    await page.reload();
    await expect(itemIn(page, 'Dairy', 'milk')).toBeVisible();
    await expect(itemIn(page, 'Miscellaneous', 'salt')).toBeVisible();
});

test('a grocery item can be moved with its menu, and the focus follows it', async ({ page }) => {
    await openGroceries(page, [{ amount: '1', unit: 'cups', name: 'flour' }, { amount: '2', unit: 'tbsp', name: 'flour' }]);

    const response = saved(page);
    await moveMenu(page, 'flour (tbsp)').selectOption({ label: 'Baking & Spices' });
    // The choice belongs to the ingredient, so both rows move
    await expect(section(page, 'Baking & Spices').getByRole('listitem')).toHaveCount(2);
    await expect(moveMenu(page, 'flour (tbsp)')).toBeFocused();
    await response;

    await page.reload();
    await expect(section(page, 'Baking & Spices').getByRole('listitem')).toHaveCount(2);
});

test('a move that cannot be saved is undone', async ({ page }) => {
    await openGroceries(page, [{ name: 'milk' }]);
    await page.route(/\/grocery-sections\/items\//, route => route.fulfill({ status: 500, json: { error: 'x' } }));
    await moveMenu(page, 'milk').selectOption({ label: 'Dairy' });
    await expect(page.getByRole('alert')).toContainText("Couldn't move milk.");
    await expect(itemIn(page, 'Miscellaneous', 'milk')).toBeVisible();
});

test('grocery sections can be added, renamed, reordered and deleted', async ({ page }) => {
    await openGroceries(page, [{ name: 'milk' }]);
    await moveMenu(page, 'milk').selectOption({ label: 'Dairy' });
    await expect(itemIn(page, 'Dairy', 'milk')).toBeVisible();
    await link(page, 'Edit sections').click();

    await field(page, 'Section name 2').fill('Fridge');
    await button(page, 'Move Fridge up').click();
    await button(page, '+ Add section').click();
    await expect(field(page, 'Section name 11')).toBeFocused();
    await field(page, 'Section name 11').fill('fridge');
    await button(page, 'Save Sections').click();
    await expect(page.getByRole('alert')).toContainText('same name');
    await field(page, 'Section name 11').fill('Snacks');

    await link(page, 'Recipes').click();
    await button(page.getByRole('dialog'), 'Keep editing').click();

    await button(page, 'Delete Produce').click();
    await button(page, 'Save Sections').click();
    await expect(page.getByRole('dialog')).toContainText('"Produce"');
    await button(page, 'Delete and save').click();

    await expect(page.getByText('Sections saved')).toBeVisible();
    await expect(itemIn(page, 'Fridge', 'milk')).toBeVisible();
    await expect(section(page, 'Produce')).toHaveCount(0);
    const names = await page.getByRole('main').getByRole('heading', { level: 2 }).allTextContents();
    expect(names[0]).toBe('Fridge');
    expect(names.slice(-2)).toEqual(['Snacks', 'Miscellaneous']);
});

test('the grocery list prints in columns', async ({ page }) => {
    await openGroceries(page, Array.from({ length: 30 }, (_, i) => ({ name: `item ${i + 1}` })));
    await page.setViewportSize({ width: 720, height: 960 }); // about the width of a printed page
    await page.emulateMedia({ media: 'print' });

    await expect(page.getByTestId('sections')).toHaveCSS('column-count', '3');
    await expect(section(page, 'Miscellaneous')).toBeVisible();
    await expect(section(page, 'Dairy')).toBeHidden(); // empty
    await expect(page.getByRole('combobox').first()).toBeHidden();
    const lefts = await section(page, 'Miscellaneous').getByRole('listitem')
        .evaluateAll(items => items.map(item => Math.round(item.getBoundingClientRect().left)));
    expect(new Set(lefts).size).toBeGreaterThan(1);
});
