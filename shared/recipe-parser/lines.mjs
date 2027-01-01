import { parseIngredientLine } from './ingredients.mjs';

// ------------------------------------------------------------------
// 5. RECOGNISING LINES
// ------------------------------------------------------------------
const HEADER_RULES = [
    ['other', /^(?:ingredient|recipe) (?:notes?|tips|substitutions?|swaps)(?: (?:and|&) .+)?$/, line => /^ingredient/.test(line)],
    ['ingredients', /^(?:the |recipe |main |key |all )?ingredients?(?: list| needed| for .{1,40})?$|^(?:what )?you(?:'ll| will)? need(?: for .{1,40})?$|^shopping list$/],
    ['ingredients', /^(?:[a-z'&-]+ ){1,4}ingredients$/],
    ['instructions', /^(?:the |recipe |cooking |baking |step[- ]by[- ]step )?(?:instructions?|directions?|method|preparation|procedure|steps?)$/],
    ['instructions', /^(?:[a-z'&-]+ ){1,3}(?:instructions|directions)$/],
    ['howto', /^(?:how to (?:make|cook|prepare|bake)|let's (?:make|cook|bake))\b.{0,50}$/],
    ['notes', /^(?:(?:recipe|cook's|chef's|baker's|my|helpful|top|expert|pro|cooking|baking|serving) )?(?:notes?|tips?)(?: (?:and|&) (?:notes?|tips?|tricks|variations|substitutions|storage))?$|^tips for success$/],
    ['storage', /^(?:storage|storing|how to store|to store|make[- ]ahead|variations?|substitutions?|freezing|reheating|storage .{0,30})$/],
    ['other', /^(?:nutrition(?:al)?(?: facts| info(?:rmation)?)?(?: \w+ serving)?|equipment|tools|special equipment|video|frequently asked questions|faqs?|did you make this(?: recipe)?|related(?: recipes)?|you (?:may|might) also like|more .{0,30}recipes?.{0,20}|why you'll love .{0,40}|about this recipe|share this.{0,20}|reader interactions|leave a (?:comment|reply|review)|join the conversation)$/],
    ['comments', /^(?:\d[\d,]* )?(?:comments?|reviews?|responses|ratings (?:and|&) reviews|reviews (?:and|&) ratings)$/]
];

export const headerType = (line) => {
    if (line.length > 70) return null;
    const text = line.toLowerCase()
        .replace(/\([^)]*\)/g, ' ')
        .replace(/(?:\s*\b\d+(?:\/\d+)?x\b)+\s*$/, '')
        .replace(/[^a-z\d'&,. -]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    for (const [type, regex, extra] of HEADER_RULES) {
        if (regex.test(text) && (!extra || extra(text))) return type;
    }
    return null;
};

// "Directions: Preheat the oven" holds a header and content
export const INLINE_HEADER_RE = /^(ingredients|instructions|directions|method|preparation)\s*:\s+(\S.*)$/i;
export const INLINE_NOTE_RE = /^(?:(?:recipe|cook's|chef's)\s+)?(?:notes?|tips?|pro tip)\s*:\s*(\S.*)$/i;

const CLUTTER_RES = [
    /^(?:save|saved|print|pin|share|email|rate)(?: (?:it|this|recipe|this recipe|the recipe))*!?$/i,
    /^(?:jump|skip) to\b.{0,40}$/i,
    /^(?:back to|return to) .{1,30}$/i,
    /^(?:search|search\.\.\.|open modal|image|video|buy now|buy ingredients|shop ingredients|copy ingredients(?: list)?|menu|home|recipes?|close|next|previous|log ?in|sign (?:in|up)|subscribe|advertisement|ad|sponsored|(?:us customary|us units?|metric)(?: ?[|/-]? ?(?:us customary|us units?|metric))?|i made it|scale|select all|deselect all)$/i,
    /^(?:add|write|leave) (?:a |your )?(?:photo|review|note|rating|comment)s?.{0,20}$/i,
    /^add (?:all )?(?:ingredients )?to (?:cart|shopping list|collection|favorites|basket).{0,20}$/i,
    /^(?:read|show|view|see|load) (?:more|less|all)\b.{0,30}$/i,
    /^(?:cook mode|keep (?:your |the )?screen|prevent your screen)\b.*$/i,
    /^(?:\d+(?:\.\d+|\/\d+)?x\s*)+$/i,
    /^(?:facebook|twitter|pinterest|instagram|whatsapp|tiktok|youtube|reddit|flipboard)$/i,
    /^(?:follow us|follow me|tag @|tag us|mention @)\b.*$/i,
    /^(?:photo|image|video)?\s*(?:credit|courtesy)\b.{0,60}$/i,
    /^(?:photo|image|photograph)s? (?:by|from)\b.{0,60}$/i,
    /^(?:photo|image)s?\s*:.{0,60}$/i,
    /^(?:©|copyright\b|all rights reserved)/i,
    /^(?:dotdash meredith|getty images)\b.{0,40}$/i,
    /^https?:\/\/\S+$/i,
    /\baffiliate links?\b|\bas an amazon associate\b/i,
    /^oops! something went wrong/i,
    /^[\s\d.,()/]*[★☆⭐].{0,60}$/,
    /^\d(?:\.\d+)?\s*(?:stars?|out of 5|\/\s*5|from [\d,]+ (?:votes?|reviews?|ratings?)).{0,40}$/i,
    /^\(?[\d,.]+k?\)?\s*(?:reviews?|ratings?|votes?|comments?|photos?|shares?|saves|pins)\)?$/i,
    /^[\d,.]+\s*(?:k?cal(?:ories)?)\b.{0,30}$/i,
    /^calories\s*:?\s*[\d,.]+.{0,20}$/i,
    /^serving size\b.{0,40}$/i,
    /^(?:course|cuisine|category|author|diet|keywords?|difficulty|skill level|cost)\s*:.{0,100}$/i,
    /fresh meat case|perdue® fresh/i
];
const NUTRIENTS = '(?:total |saturated |sat\\.? ?|trans |unsaturated |polyunsaturated |monounsaturated )?(?:fat|carbohydrates?|carbs?|proteins?|sodium|fib(?:er|re)|cholesterol|potassium|calcium|iron|vitamin [a-z]\\d*';
const nutritionRes = (names) => [
    new RegExp(`^${names})\\s*:?\\s*[\\d.,]+\\s*(?:g|mg|mcg|iu|%)?(?:\\s*\\d+\\s*%)?$`, 'i'),
    new RegExp(`^[\\d.,]+\\s*(?:g|mg|mcg|iu|%)\\s*${names})$`, 'i')
];
const NUTRITION_RES = nutritionRes(NUTRIENTS);
const NUTRITION_WITH_SUGAR_RES = nutritionRes(NUTRIENTS + '|sugars?');
const BYLINE_RE = /^(?:(?:recipe |written |submitted |posted |tested |reviewed |published )?by|author|updated|last updated|published|posted)\b.{0,60}$/i;
const DATE_RE = /^(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.? \d{1,2},? \d{4}$/i;

export const isClutter = (line, section) => {
    if (CLUTTER_RES.some(regex => regex.test(line))) return true;
    if (section === 'ingredients') return false; // "200 g sugar" is an ingredient there
    const nutrition = section ? NUTRITION_WITH_SUGAR_RES : NUTRITION_RES;
    if (nutrition.some(regex => regex.test(line))) return true;
    if (section) return false;
    return BYLINE_RE.test(line) || DATE_RE.test(line) || /\s[>»›]\s/.test(line) || /^\(?[\d.,]+\)?$/.test(line);
};

const VERB_RE = new RegExp('^(?:(?:gently|lightly|carefully|slowly|finely|thinly|generously|evenly|quickly|immediately|then|next|finally|now)[, ]+)*(?:' +
    '(?:add|allow|arrange|assemble|bake|beat|blend|boil|braise|break|bring|broil|brown|brush|chill|chop|coat|combine|continue|cook|cool|cover|cut|' +
    'deglaze|dice|discard|dissolve|divide|drain|drizzle|drop|dust|fill|flip|fold|form|freeze|fry|garnish|grate|grill|heat|increase|knead|ladle|lay|leave|let|' +
    'line|lower|make|marinate|mash|measure|melt|microwave|mince|mix|move|pat|peel|place|poach|pour|preheat|prepare|press|process|pulse|put|reduce|refrigerate|' +
    'remove|repeat|reserve|return|rinse|rub|saut[eé]|scatter|scoop|scrape|sear|separate|serve|set|shake|shape|shred|sift|simmer|slice|soak|spoon|spread|sprinkle|' +
    'squeeze|steam|stir|store|strain|taste|thread|top|toss|transfer|trim|turn|use|warm|wash|whip|whisk|wrap)\\b' +
    '|(?:cream|butter|toast|roast|roll|season|grease|salt|oil|flour|crumble|stuff|dredge)\\s+(?:the|a|an|together|both|each|your|with|until|in|on)\\b)', 'i');
const LEAD_IN_RE = /^(?:in|on|using|once|when|while|after|meanwhile|if|then|next|finally|to (?:make|prepare|assemble|serve))\b/i;
const STEP_DETAIL_RE = /\b(?:the|until|into|together|oven|minutes?|over|aside|well)\b|\.$/i;
export const STEP_NUMBER_RE = /^(?:step\s*)?\d{1,2}\s*[.):-]\s+(?=\S)/i;
export const STEP_LABEL_RE = /^(?:(step)\s*)?(\d{1,2})(?:\s*of\s*\d+)?\s*[.):]?$/i;

const wordCount = (text) => text.split(/\s+/).filter(Boolean).length;

// Clearly an instruction, whatever section it sits in
export const looksLikeStep = (line) => {
    if (/^step\s*\d+/i.test(line)) return true;
    const numbered = STEP_NUMBER_RE.test(line);
    const text = line.replace(STEP_NUMBER_RE, '');
    if (VERB_RE.test(text)) return numbered || STEP_DETAIL_RE.test(text);
    return LEAD_IN_RE.test(text) && wordCount(text) >= 6;
};

export const looksLikeProse = (line) => line.length > 160 || (/[.!?]$/.test(line) && wordCount(line) > 7);

// Starts with an amount and reads like an ingredient. Returns 0 (no), 1 (amount only), 2 (amount and unit)
export const ingredientScore = (line) => {
    if (STEP_NUMBER_RE.test(line) || looksLikeProse(line) || looksLikeStep(line) || line.endsWith(':')) return 0;
    const parsed = parseIngredientLine(line);
    if (!parsed || !parsed.quantity || parsed.name === 'Unknown Item') return 0;
    if (/^(?:an?|half|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\b/i.test(line) && !parsed.unit) return 0;
    return parsed.unit ? 2 : 1;
};

const COMPONENT_RE = /^(?:the )?(?:sauce|toppings?|garnish(?:es)?|dressing|filling|frosting|icing|glaze|dough|batter|marinade|crust|cake|base|salad|streusel|crumble|syrup|broth|rub|optional|to serve|for serving|to garnish)$/i;
// Rarely listed as an ingredient without an amount, so safe to read as headings ("Vanilla Buttercream")
const COMPONENT_ENDING_RE = /^(?:[a-z'&-]+ ){1,3}(?:buttercream|frosting|icing|glaze|marinade|filling|dough|batter|topping|streusel)$/i;
export const isIngredientSubheading = (line, next, title, isFirst) => {
    if (/^[\d]/.test(line)) return false;
    if (line.endsWith(':')) return true;
    if (/^for (?:the|a|an|your)\b/i.test(line) && wordCount(line) <= 7) return true;
    if (!next || !/^\d/.test(next)) return false;
    if (isFirst && title && title.toLowerCase().includes(line.toLowerCase())) return true;
    return COMPONENT_RE.test(line) || COMPONENT_ENDING_RE.test(line) || (/[A-Z]{3}/.test(line) && line === line.toUpperCase() && next !== next.toUpperCase());
};
