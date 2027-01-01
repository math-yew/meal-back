# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

- `npm install`, then `npm run dev` and open port 5173 (Vite, which proxies the API to port 8080). The server restarts on changes and the frontend updates live.
- Production: `npm run build` writes the frontend to `dist/`, then `npm start` serves it and the API on `PORT`, default 8080. Rebuild after every frontend change.
- There is no linter.
- `npm test` runs everything; `npm run test:unit` (recipe parser), `npm run test:api` and `npm run test:e2e` run one part.
- One API test: `node --test --test-name-pattern="grocery" tests/api/meal-plans.test.js`. One browser test: `npx playwright test -g "grocery"`.
- The Dockerfile targets Back4app: it builds the frontend, then runs the server (Node 22, port 8080).

Requires a `.env` with `TIDB_HOST`, `TIDB_USER`, `TIDB_PASSWORD` and `TIDB_DB_NAME`. `SESSION_SECRET` is optional and falls back to a hardcoded value. There is no local database: running the app talks to the remote TiDB instance (MySQL dialect, port 4000, TLS) named in `.env`.

### Tests

- `NODE_ENV=test` makes `server/db.js` use in-memory SQLite instead of TiDB. `tests/helpers.js` sets it, so require the helpers before anything that loads `server/`. `resetDb()` drops all tables and refuses to run on any other database.
- Test tables are built from the Sequelize models, so most tests cannot tell whether TiDB has a matching column or accepts a value. `tests/api/schema.test.js` checks model columns against `db/schema.sql`, which is only as accurate as that file. SQLite also returns `DECIMAL` values as numbers, where TiDB returns strings.
- Columns that exist only in TiDB (`created_at`) are added by hand in `resetDb()`.
- Tests and the server need Node 22.13+. The `tar` override in `package.json` replaces the vulnerable version `sqlite3` asks for. Do not run `npm audit fix --force`: it downgrades Sequelize to 3.x.
- Browser tests use the installed Microsoft Edge. They run `npm run build` first, so they never test an old build.

## Architecture

A recipe and meal-list app ("FlavorFolder"), one `package.json`:

- `server/` (CommonJS): `index.js` listens; `app.js` builds the Express app and serves `dist/`; `config.js` is the only file that reads `process.env`; `db.js` is the Sequelize connection; `models/index.js` has every model and association; `passport.js` is the email/password login; `routes/` has `/auth`, `/recipes`, `/meal-plans` and `/grocery-sections`. A new API prefix also needs an entry in the proxy in `vite.config.mjs`.
- `client/`: the React 18 frontend, built by Vite with Tailwind 3. `src/` holds `pages/`, `components/`, `hooks/` and `lib/`. The packages are dev dependencies because the running server never loads them. See "Frontend" below.
- `shared/recipe-parser/` (ES modules, so the server can `require` them and Vite can `import` them): rule-based reader for pasted recipe text, used through `index.mjs`. `toFormValues()` adapts its output to `RecipeForm` and the column sizes in `db/schema.sql`; text that does not fit is returned in `unused`, which the form shows to the user, so never drop text silently.

### Database schema is managed outside the repo

Nothing calls `sequelize.sync()` and there are no migrations. `db/schema.sql` records the TiDB structure. Adding or changing a model field needs a SQL script in `db/` that the user runs on TiDB, plus the same change in `db/schema.sql`; otherwise queries fail at runtime. Models set `timestamps: false`, but the `recipes` and `meal_plans` tables must have a `created_at` column because the list routes order by it.

### Data model

- `Recipe` and `MealPlan` belong to a `User`. Every route uses `requireAuth` and scopes its lookup with `user_id: req.user.id`; new routes must do the same. Ids in request bodies need the same check (see `findOwnRecipes`).
- `Ingredient`, `Unit` and `Modifier` are name-lookup tables shared across all users, populated with `findOrCreate` when a recipe is saved.
- `RecipeIngredient` joins a recipe to an ingredient, with an amount and optional unit and modifier. It has its own `id`, so a recipe can list the same ingredient twice. Updating a recipe deletes and recreates all of its rows. Create and update both save them with `saveIngredients` in `server/routes/recipes.js`.
- The grocery list is computed on request, summing amounts by ingredient name and unit. Units are not converted, and modifiers are ignored.
- Grocery sections are per user: `GrocerySection` (`grocery_sections`) is a user's ordered list, and `IngredientSection` (`ingredient_sections`) is their choice for an ingredient, so it applies to every meal list and every unit. Never store a section on `ingredients`, which all users share. "Miscellaneous" is not a row: it means no saved choice (`section_id: null`), is shown last, and its name is reserved. New users get `STARTER_SECTIONS` (`server/grocerySections.js`) at registration only, since a user may delete them all.
- Amounts are `DECIMAL(10,2)`, so ⅓ is stored as `0.33`. Always go through `shared/recipe-parser`: `parseAmount` (typed text to stored number), `formatAmount` (stored number to `1½` or `1 1/2`) and `toExactAmount` (before summing, so three ⅓ make 1). Only values that match a common fraction to the hundredth are converted; `0.35` stays `0.35`.

### API shape

Writes and reads are asymmetric. Clients send flat ingredients (`{ name, amount, unit, modifier }`), but `GET /recipes/:id` returns Sequelize's nested form (`RecipeIngredients[].Ingredient.name`, `.Unit.name`, `.Modifier.name`). `RecipeForm` converts between them. `GET /recipes` returns recipes without ingredients.

### Frontend

- Tailwind only generates class names written out in full in `client/`, so never assemble one (`bg-${color}-50`).
- Module state set from another file goes through a setter (`setSessionEndedHandler`, `setMessageHandlers`). Editing anything in `lib/` or `hooks/` reloads the whole page in development (see `vite.config.mjs`), because swapping the module in place would duplicate that state.
- The page is the address after `#`, listed in `ROUTES` (`lib/navigation.js`) and rendered by `Page` (`App.jsx`). Link with `<Link to>`, move with `navigate()`, and use `leaveTo()` after a save, cancel or delete so the finished page is not left in the Back history. History entries hold `{ index, from }`; don't call `history.pushState` or set `location.hash` elsewhere.
- Make requests with `api()` (or `useLoad()` for a page's data), not `fetch`. It throws on every failure, clears the list cache after writes, and shows the login page on a 401. The current page stays mounted but hidden meanwhile, so unfinished forms survive.
- Use `confirmAction()`, `toastSuccess()` and `toastFailure()`, never `alert` or `confirm`; the browser tests fail if a browser pop-up appears.
- The grocery list prints in CSS columns. Never put `break-inside-avoid` on a section there, only on items: a long section (everything starts in Miscellaneous) would print as one column.
- Forms call `useUnsavedChanges(dirty)`, which makes every way of leaving ask first.
- The UI says "Meal Lists" and "Notes" for what the code and API call meal plans and modifiers. Grocery checkmarks are kept in `localStorage`, not the database.

### Sessions

Sessions use express-session's in-memory store, so restarting the server logs everyone out. `API_URL` in `client/src/lib/api.js` is empty (same origin); to serve the frontend separately, point it at the backend and use port 3000, the only origin CORS allows.
