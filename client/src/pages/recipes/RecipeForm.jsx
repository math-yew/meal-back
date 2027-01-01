import { useRef, useState } from 'react';
import * as RecipeParser from '../../../../shared/recipe-parser/index.mjs';
import { api } from '../../lib/api.js';
import { BUTTON, SOLID, SOFT, GRAY, INPUT, SMALL_INPUT, CARD } from '../../lib/classNames.js';
import { confirmAction, toastFailure, toastSuccess } from '../../lib/messages.js';
import { HOME, confirmDiscard, leaveTo, useUnsavedChanges } from '../../lib/navigation.js';
import Field from '../../components/Field.jsx';
import { useMounted } from '../../hooks/useMounted.js';
import { usePageTitle } from '../../hooks/usePageTitle.js';

let nextRowKey = Date.now(); // not 0: a live update reruns this file while the form keeps its rows
const ingredientRow = ({ name = '', amount = '', unit = '', modifier = '' } = {}) => ({
    key: nextRowKey++, name, unit, modifier, amount: RecipeParser.formatAmount(amount)
});
// What the user typed, for spotting changes; row keys don't count
const formSnapshot = (formData, ingredients) => JSON.stringify([formData, ingredients.map(({ key, ...values }) => values)]);

const RecipeForm = ({ recipe }) => {
    const [formData, setFormData] = useState({
        title: recipe?.title || '',
        instructions: recipe?.instructions || '',
        prep_time_minutes: recipe?.prep_time_minutes ?? '',
        cooking_time_minutes: recipe?.cooking_time_minutes ?? '',
        servings: recipe?.servings ?? '',
        servings_unit: recipe?.servings_unit || ''
    });
    const [ingredients, setIngredients] = useState(() =>
        recipe?.RecipeIngredients?.map(ri => ingredientRow({
            name: ri.Ingredient?.name,
            amount: ri.amount,
            unit: ri.Unit?.name,
            modifier: ri.Modifier?.name
        })) || [ingredientRow()]
    );
    const [original] = useState(() => formSnapshot(formData, ingredients));
    const [addedKey, setAddedKey] = useState(null);
    const [checkAmounts, setCheckAmounts] = useState(false); // true once saving was tried with a bad quantity
    const [saving, setSaving] = useState(false);
    const amountInputs = useRef({});
    const mounted = useMounted();

    const [pasteOpen, setPasteOpen] = useState(false);
    const [pastedText, setPastedText] = useState('');
    const [pasteError, setPasteError] = useState('');
    const [unusedText, setUnusedText] = useState(null); // null until text has been processed

    useUnsavedChanges(formSnapshot(formData, ingredients) !== original);
    usePageTitle(recipe ? `Edit ${recipe.title}` : 'New recipe');

    const processPastedText = async () => {
        const result = RecipeParser.toFormValues(pastedText);
        if (!result.found) {
            setPasteError('No ingredients or instructions were found in that text. The form was not changed.');
            return;
        }
        const hasContent = [formData, ...ingredients.map(({ key, ...values }) => values)]
            .some(values => Object.values(values).some(value => String(value).trim()));
        if (hasContent && !(await confirmAction({
            title: 'Replace what you have entered?',
            message: 'The pasted recipe will replace everything already in the form.',
            confirmLabel: 'Replace'
        }))) return;

        setFormData(result.formData);
        setIngredients(result.ingredients.length ? result.ingredients.map(ingredientRow) : [ingredientRow()]);
        setUnusedText(result.unused);
        setPasteError('');
        setPasteOpen(false);
    };

    const updateIngredient = (key, field, value) =>
        setIngredients(ingredients.map(ing => ing.key === key ? { ...ing, [field]: value } : ing));
    const addIngredient = () => {
        const row = ingredientRow();
        setIngredients([...ingredients, row]);
        setAddedKey(row.key);
    };
    const removeIngredient = (key) => setIngredients(ingredients.filter(ing => ing.key !== key));
    const badAmount = (ing) => Number.isNaN(RecipeParser.parseAmount(ing.amount));

    const handleSubmit = async (e) => {
        e.preventDefault();
        const bad = ingredients.find(badAmount);
        if (bad) {
            setCheckAmounts(true);
            amountInputs.current[bad.key].focus();
            return;
        }
        // Numeric columns reject '', so send null for anything left blank
        const orNull = (value) => value === '' ? null : value;
        const body = {
            ...formData,
            title: formData.title.trim(),
            prep_time_minutes: orNull(formData.prep_time_minutes),
            cooking_time_minutes: orNull(formData.cooking_time_minutes),
            servings: orNull(formData.servings),
            ingredients: ingredients.filter(ing => ing.name.trim()).map(ing => ({
                name: ing.name.trim(),
                amount: RecipeParser.parseAmount(ing.amount),
                unit: ing.unit.trim(),
                modifier: ing.modifier.trim()
            }))
        };
        setSaving(true);
        try {
            const saved = await api(recipe ? `/recipes/${recipe.id}` : '/recipes', { method: recipe ? 'PUT' : 'POST', body });
            toastSuccess('Recipe saved');
            if (mounted.current) leaveTo(`/recipes/${recipe ? recipe.id : saved.id}`);
        } catch (err) {
            toastFailure(err, "Couldn't save your recipe. Nothing you typed was lost.");
        } finally {
            if (mounted.current) setSaving(false);
        }
    };

    const handleCancel = async () => {
        if (await confirmDiscard()) leaveTo(recipe ? `/recipes/${recipe.id}` : history.state?.from || HOME);
    };

    const bind = (name) => ({ value: formData[name], onChange: e => setFormData({ ...formData, [name]: e.target.value }) });
    const minutes = { type: 'number', min: 0, max: 100000 };

    return (
        <form onSubmit={handleSubmit} className={`${CARD} space-y-6`}>
            <div className="flex flex-wrap justify-between items-center gap-3">
                <h1 className="text-2xl font-bold">{recipe ? 'Edit Recipe' : 'New Recipe'}</h1>
                {!recipe && (
                    <button type="button" aria-expanded={pasteOpen} onClick={() => setPasteOpen(!pasteOpen)} className={`${BUTTON} ${SOFT}`}>
                        {pasteOpen ? 'Close Text Box' : 'Paste Recipe Text'}
                    </button>
                )}
            </div>

            {pasteOpen && (
                <div className="bg-orange-50 p-4 md:p-6 rounded-2xl space-y-3">
                    <label htmlFor="pasted-recipe" className="block text-sm font-bold text-gray-700">Paste a recipe to fill in the form</label>
                    <textarea id="pasted-recipe" rows="12" autoFocus className={`${INPUT} text-sm`}
                        placeholder="Paste the whole recipe here: title, times, ingredients and instructions"
                        value={pastedText} onChange={e => { setPastedText(e.target.value); setPasteError(''); }} />
                    {pasteError && <p role="alert" className="text-sm text-red-700">{pasteError}</p>}
                    <button type="button" disabled={!pastedText.trim()} onClick={processPastedText} className={`${BUTTON} ${SOLID}`}>
                        Fill In Form
                    </button>
                </div>
            )}

            {unusedText && (
                <section aria-label="Unused text" className="bg-yellow-50 border border-yellow-300 p-4 md:p-6 rounded-2xl">
                    <h2 className="font-bold">Unused Text ({unusedText.length})</h2>
                    {unusedText.length === 0 ? (
                        <p className="text-sm text-gray-600 mt-1">Nothing was left out. Check the form before saving.</p>
                    ) : (
                        <>
                            <p className="text-sm text-gray-600 mt-1 mb-3">These lines were left out of the form. Copy over anything that belongs in the recipe; the rest is not saved.</p>
                            <ul className="max-h-48 overflow-y-auto bg-white border border-yellow-200 rounded-lg p-3 text-sm text-gray-700 space-y-1 break-words">
                                {unusedText.map((line, i) => <li key={i}>{line}</li>)}
                            </ul>
                        </>
                    )}
                </section>
            )}

            <div className="grid md:grid-cols-2 gap-6">
                <div className="space-y-4 min-w-0">
                    <Field label="Recipe title" required maxLength={100} {...bind('title')} />
                    <div className="grid grid-cols-2 gap-4 items-end">
                        <Field label="Prep time (minutes)" {...minutes} {...bind('prep_time_minutes')} />
                        <Field label="Cook time (minutes)" {...minutes} {...bind('cooking_time_minutes')} />
                    </div>
                    <div className="grid grid-cols-2 gap-4 items-end">
                        <Field label="Makes" type="number" min={0} max={100000} placeholder="e.g. 4" {...bind('servings')} />
                        <Field label="Makes what?" maxLength={45} placeholder="e.g. servings, cookies" {...bind('servings_unit')} />
                    </div>
                    <Field label="Instructions" as="textarea" rows="10" {...bind('instructions')} />
                </div>

                <section aria-label="Ingredients" className="bg-gray-50 p-4 md:p-6 rounded-2xl min-w-0">
                    <h2 className="font-bold">Ingredients</h2>
                    <p className="text-sm text-gray-600 mb-4">Quantities can be fractions, like 1/2 or 1 1/2.</p>
                    <ul className="space-y-3">
                        {ingredients.map((ing, i) => {
                            const error = checkAmounts && badAmount(ing);
                            const input = (field, label, max) => ({
                                'aria-label': `${label} for ingredient ${i + 1}`,
                                placeholder: label,
                                maxLength: max,
                                value: ing[field],
                                onChange: e => updateIngredient(ing.key, field, e.target.value)
                            });
                            return (
                                <li key={ing.key} className="p-3 bg-white rounded-lg border border-gray-200 space-y-2">
                                    <div className="flex gap-2">
                                        <div className="w-20 shrink-0">
                                            <input {...input('amount', 'Qty', 20)} autoFocus={ing.key === addedKey}
                                                ref={el => { amountInputs.current[ing.key] = el; }}
                                                aria-invalid={error} aria-describedby={error ? `amount-error-${ing.key}` : undefined}
                                                className={`${SMALL_INPUT} ${error ? 'border-red-600' : ''}`} />
                                        </div>
                                        <div className="flex-1 min-w-0">
                                            <input {...input('unit', 'Unit', 50)} className={SMALL_INPUT} />
                                        </div>
                                        <button type="button" aria-label={`Remove ingredient ${i + 1}`} onClick={() => removeIngredient(ing.key)}
                                            className="text-red-700 font-bold text-lg px-3 rounded-lg hover:bg-red-50">×</button>
                                    </div>
                                    {error && <p id={`amount-error-${ing.key}`} className="text-sm text-red-700">Use a number or fraction, like 1 1/2.</p>}
                                    <input {...input('name', 'Ingredient', 100)} required={Boolean(ing.amount || ing.unit || ing.modifier)} className={SMALL_INPUT} />
                                    <input {...input('modifier', 'Notes', 50)} placeholder="Notes (e.g. softened, packed)" className={SMALL_INPUT} />
                                </li>
                            );
                        })}
                    </ul>
                    <button type="button" onClick={addIngredient} className={`${BUTTON} ${SOFT} w-full mt-3`}>+ Add ingredient</button>
                </section>
            </div>

            <div className="flex gap-4 pt-4">
                <button type="submit" disabled={saving} className={`${BUTTON} ${SOLID} flex-1 py-3`}>
                    {saving ? 'Saving…' : recipe ? 'Save Changes' : 'Save Recipe'}
                </button>
                <button type="button" disabled={saving} onClick={handleCancel} className={`${BUTTON} ${GRAY} py-3`}>Cancel</button>
            </div>
        </form>
    );
};

export default RecipeForm;
