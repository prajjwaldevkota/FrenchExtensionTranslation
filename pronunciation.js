// French Pronunciation Breakdown Engine (Google-style phonetic syllables + sound tips)
// Runs 100% locally with zero network latency or rate limits.
(function (global) {
    'use strict';

    // ── Curated Dictionary for Common & Irregular French Words ───────────────
    // Format: lowercase word -> array of syllable strings (last syllable is stressed)
    const DICTIONARY = {
        // Greetings & polite phrases
        'bonjour': ['bohn', 'zhoor'],
        'bonsoir': ['bohn', 'swahr'],
        'salut': ['sah', 'loo'],
        'coucou': ['koo', 'koo'],
        'merci': ['mehr', 'see'],
        'beaucoup': ['boh', 'koo'],
        'pardon': ['pahr', 'dohn'],
        'revoir': ['ruh', 'vwahr'],
        'adieu': ['ah', 'dyuh'],
        'bienvenue': ['byahn', 'vuh', 'noo'],
        'enchanté': ['ahn', 'shahn', 'tay'],
        'enchantée': ['ahn', 'shahn', 'tay'],
        'excusez': ['eks', 'koo', 'zay'],
        'plaît': ['pleh'],
        'plait': ['pleh'],
        'oui': ['wee'],
        'non': ['nohn'],
        'santé': ['sahn', 'tay'],
        'félicitations': ['fay', 'lee', 'see', 'tah', 'syohn'],

        // People & titles
        'monsieur': ['muh', 'syuh'],
        'messieurs': ['meh', 'syuh'],
        'madame': ['mah', 'dahm'],
        'mesdames': ['may', 'dahm'],
        'mademoiselle': ['mad', 'mwah', 'zel'],
        'femme': ['fahm'],
        'femmes': ['fahm'],
        'homme': ['ohm'],
        'hommes': ['ohm'],
        'fils': ['fees'],
        'fille': ['feey'],
        'filles': ['feey'],
        'famille': ['fah', 'meey'],
        'enfant': ['ahn', 'fahn'],
        'enfants': ['ahn', 'fahn'],
        'ami': ['ah', 'mee'],
        'amie': ['ah', 'mee'],
        'amis': ['ah', 'mee'],
        'gens': ['zhahn'],
        'personne': ['pehr', 'sohn'],
        'soeur': ['suhr'],
        'sœur': ['suhr'],
        'frère': ['frehr'],
        'mère': ['mehr'],
        'père': ['pehr'],
        'garçon': ['gahr', 'sohn'],

        // Articles, pronouns, prepositions, conjunctions
        'le': ['luh'],
        'la': ['lah'],
        'les': ['lay'],
        'un': ['uhn'],
        'une': ['oon'],
        'des': ['day'],
        'du': ['doo'],
        'de': ['duh'],
        'au': ['oh'],
        'aux': ['oh'],
        'je': ['zhuh'],
        'tu': ['too'],
        'il': ['eel'],
        'elle': ['el'],
        'on': ['ohn'],
        'nous': ['noo'],
        'vous': ['voo'],
        'ils': ['eel'],
        'elles': ['el'],
        'moi': ['mwah'],
        'toi': ['twah'],
        'lui': ['lwee'],
        'leur': ['luhr'],
        'leurs': ['luhr'],
        'ce': ['suh'],
        'cet': ['set'],
        'cette': ['set'],
        'ces': ['say'],
        'ça': ['sah'],
        'mon': ['mohn'],
        'ma': ['mah'],
        'mes': ['may'],
        'ton': ['tohn'],
        'ta': ['tah'],
        'tes': ['tay'],
        'son': ['sohn'],
        'sa': ['sah'],
        'ses': ['say'],
        'notre': ['noh', 'truh'],
        'votre': ['voh', 'truh'],
        'et': ['ay'],
        'ou': ['oo'],
        'où': ['oo'],
        'mais': ['meh'],
        'donc': ['dohnk'],
        'car': ['kahr'],
        'ni': ['nee'],
        'que': ['kuh'],
        'qui': ['kee'],
        'quoi': ['kwah'],
        'dans': ['dahn'],
        'avec': ['ah', 'vek'],
        'sans': ['sahn'],
        'pour': ['poor'],
        'par': ['pahr'],
        'sur': ['soor'],
        'sous': ['soo'],
        'chez': ['shay'],
        'entre': ['ahn', 'truh'],
        'vers': ['vehr'],
        'depuis': ['duh', 'pwee'],
        'pendant': ['pahn', 'dahn'],
        'avant': ['ah', 'vahn'],
        'après': ['ah', 'preh'],

        // Core verbs & conjugations
        'être': ['eh', 'truh'],
        'suis': ['swee'],
        'es': ['eh'],
        'est': ['eh'],
        'sommes': ['sohm'],
        'êtes': ['et'],
        'sont': ['sohn'],
        'était': ['ay', 'teh'],
        'avoir': ['ah', 'vwahr'],
        'ai': ['ay'],
        'as': ['ah'],
        'avons': ['ah', 'vohn'],
        'avez': ['ah', 'vay'],
        'ont': ['ohn'],
        'faire': ['fehr'],
        'fais': ['feh'],
        'fait': ['feh'],
        'faisons': ['fuh', 'zohn'],
        'faites': ['fet'],
        'font': ['fohn'],
        'aller': ['ah', 'lay'],
        'vais': ['veh'],
        'vas': ['vah'],
        'va': ['vah'],
        'allons': ['ah', 'lohn'],
        'allez': ['ah', 'lay'],
        'vont': ['vohn'],
        'venir': ['vuh', 'neer'],
        'viens': ['vyahn'],
        'vient': ['vyahn'],
        'pouvoir': ['poo', 'vwahr'],
        'peux': ['puh'],
        'peut': ['puh'],
        'vouloir': ['voo', 'lwahr'],
        'veux': ['vuh'],
        'veut': ['vuh'],
        'voudrais': ['voo', 'dreh'],
        'savoir': ['sah', 'vwahr'],
        'sais': ['seh'],
        'sait': ['seh'],
        'devoir': ['duh', 'vwahr'],
        'dois': ['dwah'],
        'doit': ['dwah'],
        'prendre': ['prahn', 'druh'],
        'parler': ['pahr', 'lay'],
        'manger': ['mahn', 'zhay'],
        'boire': ['bwahr'],
        'aimer': ['eh', 'may'],
        'dire': ['deer'],
        'voir': ['vwahr'],
        'lire': ['leer'],
        'écrire': ['ay', 'kreer'],
        'comprendre': ['kohm', 'prahn', 'druh'],

        // Numbers
        'zéro': ['zay', 'roh'],
        'deux': ['duh'],
        'trois': ['trwah'],
        'quatre': ['kah', 'truh'],
        'cinq': ['sahnk'],
        'six': ['sees'],
        'sept': ['set'],
        'huit': ['weet'],
        'neuf': ['nuhf'],
        'dix': ['dees'],
        'onze': ['ohnz'],
        'douze': ['dooz'],
        'treize': ['trehz'],
        'quatorze': ['kah', 'tohrz'],
        'quinze': ['kahnz'],
        'seize': ['sehz'],
        'vingt': ['vahn'],
        'trente': ['trahnt'],
        'quarante': ['kah', 'rahnt'],
        'cinquante': ['sahn', 'kahnt'],
        'soixante': ['swah', 'sahnt'],
        'cent': ['sahn'],
        'mille': ['meel'],
        'million': ['mee', 'lyohn'],
        'premier': ['pruh', 'myay'],
        'première': ['pruh', 'myehr'],
        'second': ['suh', 'gohn'],
        'seconde': ['suh', 'gohnd'],
        'dernier': ['dehr', 'nyay'],

        // Time & days
        'temps': ['tahn'],
        'heure': ['uhr'],
        'heures': ['uhr'],
        'jour': ['zhoor'],
        'jours': ['zhoor'],
        'nuit': ['nwee'],
        'matin': ['mah', 'tahn'],
        'soir': ['swahr'],
        'semaine': ['suh', 'men'],
        'mois': ['mwah'],
        'année': ['ah', 'nay'],
        "aujourd'hui": ['oh', 'zhoor', 'dwee'],
        'demain': ['duh', 'mahn'],
        'hier': ['yehr'],
        'maintenant': ['mahn', 'tuh', 'nahn'],
        'toujours': ['too', 'zhoor'],
        'jamais': ['zhah', 'meh'],
        'souvent': ['soo', 'vahn'],
        'bientôt': ['byahn', 'toh'],
        'déjà': ['day', 'zhah'],
        'encore': ['ahn', 'kohr'],
        'lundi': ['luhn', 'dee'],
        'mardi': ['mahr', 'dee'],
        'mercredi': ['mehr', 'kruh', 'dee'],
        'jeudi': ['zhuh', 'dee'],
        'vendredi': ['vahn', 'druh', 'dee'],
        'samedi': ['sahm', 'dee'],
        'dimanche': ['dee', 'mahnsh'],
        'printemps': ['prahn', 'tahn'],
        'été': ['ay', 'tay'],
        'automne': ['oh', 'tohn'],
        'hiver': ['ee', 'vehr'],

        // Food & everyday nouns
        'croissant': ['krwah', 'sahn'],
        'croissants': ['krwah', 'sahn'],
        'baguette': ['bah', 'get'],
        'pain': ['pahn'],
        'vin': ['vahn'],
        'eau': ['oh'],
        'eaux': ['oh'],
        'café': ['kah', 'fay'],
        'thé': ['tay'],
        'fromage': ['froh', 'mahzh'],
        'champagne': ['shahm', 'pah', 'nyuh'],
        'chocolat': ['shoh', 'koh', 'lah'],
        'gâteau': ['gah', 'toh'],
        'gâteaux': ['gah', 'toh'],
        'château': ['shah', 'toh'],
        'châteaux': ['shah', 'toh'],
        'oignon': ['oh', 'nyohn'],
        'oignons': ['oh', 'nyohn'],
        'déjeuner': ['day', 'zhuh', 'nay'],
        'dîner': ['dee', 'nay'],
        'appétit': ['ah', 'pay', 'tee'],
        'restaurant': ['rehs', 'toh', 'rahn'],
        'boulangerie': ['boo', 'lahnzh', 'ree'],
        'pharmacie': ['fahr', 'mah', 'see'],
        'bibliothèque': ['bee', 'blee', 'oh', 'tek'],
        'université': ['oo', 'nee', 'vehr', 'see', 'tay'],
        'hôpital': ['oh', 'pee', 'tahl'],
        'hôtel': ['oh', 'tel'],
        'ville': ['veel'],
        'pays': ['peh', 'ee'],
        'maison': ['meh', 'zohn'],
        'appartement': ['ah', 'pahr', 'tuh', 'mahn'],
        'bureau': ['boo', 'roh'],
        'téléphone': ['tay', 'lay', 'fohn'],
        'ordinateur': ['ohr', 'dee', 'nah', 'tuhr'],
        'travail': ['trah', 'veye'],
        'accueil': ['ah', 'kuhy'],
        'soleil': ['soh', 'lay'],
        'oiseau': ['wah', 'zoh'],
        'oiseaux': ['wah', 'zoh'],
        'cheval': ['shuh', 'vahl'],
        'chevaux': ['shuh', 'voh'],
        'coeur': ['kuhr'],
        'cœur': ['kuhr'],
        'oeil': ['uhy'],
        'œil': ['uhy'],
        'yeux': ['yuh'],
        'corps': ['kohr'],
        'doigt': ['dwah'],
        'fleur': ['fluhr'],
        'montagne': ['mohn', 'tah', 'nyuh'],
        'campagne': ['kahm', 'pah', 'nyuh'],
        'parapluie': ['pah', 'rah', 'plwee'],
        'anniversaire': ['ah', 'nee', 'vehr', 'sehr'],
        'rendez': ['rahn', 'day'],
        'accord': ['ah', 'kohr'],

        // Common adverbs, adjectives, question words
        'très': ['treh'],
        'bien': ['byahn'],
        'mal': ['mahl'],
        'peu': ['puh'],
        'plus': ['ploo'],
        'moins': ['mwahn'],
        'trop': ['troh'],
        'aussi': ['oh', 'see'],
        'tout': ['too'],
        'tous': ['too'],
        'toute': ['toot'],
        'toutes': ['toot'],
        'autre': ['oh', 'truh'],
        'autres': ['oh', 'truh'],
        'même': ['mem'],
        'pas': ['pah'],
        'ne': ['nuh'],
        'rien': ['ryahn'],
        'alors': ['ah', 'lohr'],
        'comme': ['kohm'],
        'comment': ['koh', 'mahn'],
        'pourquoi': ['poor', 'kwah'],
        'parce': ['pahrs'],
        'quand': ['kahn'],
        'combien': ['kohm', 'byahn'],
        'quelque': ['kel', 'kuh'],
        'chaque': ['shahk'],
        'voici': ['vwah', 'see'],
        'voilà': ['vwah', 'lah'],
        'beau': ['boh'],
        'beaux': ['boh'],
        'belle': ['bel'],
        'nouveau': ['noo', 'voh'],
        'nouvelle': ['noo', 'vel'],
        'vieux': ['vyuh'],
        'mieux': ['myuh'],
        'bleu': ['bluh'],
        'jeune': ['zhuhn'],
        'grand': ['grahn'],
        'grande': ['grahnd'],
        'petit': ['puh', 'tee'],
        'petite': ['puh', 'teet'],
        'bon': ['bohn'],
        'bonne': ['bohn'],
        'heureux': ['uh', 'ruh'],
        'heureuse': ['uh', 'ruhz'],
        'joyeux': ['zhwah', 'yuh'],
        'tranquille': ['trahn', 'keel'],
        'français': ['frahn', 'seh'],
        'française': ['frahn', 'sez'],
        'anglais': ['ahn', 'gleh'],
        'anglaise': ['ahn', 'glez'],
        'espagnol': ['es', 'pah', 'nyohl'],
        'magnifique': ['mah', 'nyee', 'feek'],
        'difficile': ['dee', 'fee', 'seel'],
        'facile': ['fah', 'seel'],
        'possible': ['poh', 'seebl'],
        'important': ['ahm', 'pohr', 'tahn'],
        'intéressant': ['ahn', 'tay', 'reh', 'sahn']
    };

    const VOWEL_CHARS = 'aeiouyàâäæéèêëîïôöœùûüÿ';
    const FRONT_VOWELS = 'eiyéèêëîïÿ';

    function isVowelChar(ch) {
        return ch && VOWEL_CHARS.includes(ch);
    }

    function isFrontVowel(ch) {
        return ch && FRONT_VOWELS.includes(ch);
    }

    // ── Rule-Based French Grapheme-to-Phoneme + Syllabifier ─────────────────

    function tokenizeFrenchWord(rawWord) {
        let w = rawWord.toLowerCase();
        // Normalize curly apostrophes
        w = w.replace(/[’‘`]/g, "'");

        // Handle leading elisions (l', d', j', n', s', c', m', t', qu')
        let prefixConsonants = [];
        const elisionMatch = w.match(/^(qu|[ldjnscmt])'(.+)$/);
        if (elisionMatch) {
            const p = elisionMatch[1];
            const rest = elisionMatch[2];
            const map = {
                'qu': 'k', 'l': 'l', 'd': 'd', 'j': 'zh',
                'n': 'n', 's': 's', 'c': 's', 'm': 'm', 't': 't'
            };
            prefixConsonants.push(map[p] || p);
            w = rest;
        }

        // Check dictionary for the stem after elision
        if (DICTIONARY[w]) {
            const syls = DICTIONARY[w].slice();
            if (prefixConsonants.length > 0 && syls.length > 0) {
                syls[0] = prefixConsonants.join('') + syls[0];
            }
            return syls;
        }

        const tokens = [];
        for (const c of prefixConsonants) {
            tokens.push({ type: 'C', text: c });
        }

        const len = w.length;
        let i = 0;

        while (i < len) {
            const rem = w.slice(i);
            const ch = w[i];
            const next = w[i + 1] || '';
            const next2 = w[i + 2] || '';
            const prev = i > 0 ? w[i - 1] : '';

            // Skip non-letters
            if (!/[a-zàâäæçéèêëîïôöœùûüÿ]/.test(ch)) {
                i++;
                continue;
            }

            // ── High-priority suffixes at end of word ──
            if (rem === 'tions' || rem === 'tion') {
                const prevIsS = prev === 's' || prev === 'x';
                tokens.push({ type: 'C', text: prevIsS ? 't' : 's' });
                tokens.push({ type: 'V', text: 'yohn' });
                break;
            }
            if (rem === 'sions' || rem === 'sion') {
                const prevIsVowel = isVowelChar(prev);
                tokens.push({ type: 'C', text: prevIsVowel ? 'z' : 's' });
                tokens.push({ type: 'V', text: 'yohn' });
                break;
            }
            if (rem === 'ment' || rem === 'ments') {
                tokens.push({ type: 'C', text: 'm' });
                tokens.push({ type: 'V', text: 'ahn' });
                break;
            }
            if (rem === 'eaux' || rem === 'eau') {
                tokens.push({ type: 'V', text: 'oh' });
                break;
            }
            if (rem === 'aux') {
                tokens.push({ type: 'V', text: 'oh' });
                break;
            }
            if (rem === 'aille' || rem === 'ailles' || rem === 'ail') {
                tokens.push({ type: 'V', text: 'eye' });
                break;
            }
            if (rem === 'eille' || rem === 'eilles' || rem === 'eil') {
                tokens.push({ type: 'V', text: 'ay' });
                break;
            }
            if (rem === 'euille' || rem === 'euilles' || rem === 'euil' || rem === 'ueil') {
                tokens.push({ type: 'V', text: 'uhy' });
                break;
            }
            if (rem === 'ouille' || rem === 'ouilles' || rem === 'ouil') {
                tokens.push({ type: 'V', text: 'ooy' });
                break;
            }
            if ((rem === 'ille' || rem === 'illes') && i > 0) {
                tokens.push({ type: 'V', text: 'eey' });
                break;
            }
            if (rem === 'ier' || rem === 'iers') {
                tokens.push({ type: 'V', text: 'yay' });
                break;
            }
            if (rem === 'er' && tokens.some(t => t.type === 'V')) {
                // Polysyllabic -er infinitive/noun ending -> "ay"
                tokens.push({ type: 'V', text: 'ay' });
                break;
            }
            if (rem === 'ez') {
                tokens.push({ type: 'V', text: 'ay' });
                break;
            }
            if (rem === 'et' || rem === 'ets') {
                tokens.push({ type: 'V', text: 'eh' });
                break;
            }
            if (rem === 'ent' && tokens.some(t => t.type === 'V') && !/[m]/.test(prev)) {
                // Check if likely 3rd person plural verb vs adjective/noun (-ent)
                // Keep nasal "ahn" for common -ent endings (content, moment, prudent, différent)
                tokens.push({ type: 'V', text: 'ahn' });
                break;
            }
            if (rem === 'e' || rem === 'es') {
                if (!tokens.some(t => t.type === 'V')) {
                    // Monosyllable like "je", "le", "me", "te", "se", "de", "ne"
                    tokens.push({ type: 'V', text: rem === 'es' ? 'ay' : 'uh' });
                }
                // Otherwise silent final -e / -es
                break;
            }

            // ── Trigraphs & Vowel combinations ──
            if (rem.startsWith('eau')) {
                tokens.push({ type: 'V', text: 'oh' });
                i += 3;
                continue;
            }
            if (rem.startsWith('oin') && !isVowelChar(w[i + 3]) && w[i + 3] !== 'n') {
                tokens.push({ type: 'V', text: 'wahn' });
                i += 3;
                continue;
            }
            if (rem.startsWith('ien') && !isVowelChar(w[i + 3]) && w[i + 3] !== 'n') {
                tokens.push({ type: 'V', text: 'yahn' });
                i += 3;
                continue;
            }
            if ((rem.startsWith('ain') || rem.startsWith('aim') || rem.startsWith('ein') || rem.startsWith('eim')) &&
                !isVowelChar(w[i + 3]) && w[i + 3] !== w[i + 2]) {
                tokens.push({ type: 'V', text: 'ahn' });
                i += 3;
                continue;
            }
            if (rem.startsWith('oeu') || rem.startsWith('œu')) {
                tokens.push({ type: 'V', text: 'uh' });
                i += rem.startsWith('œu') ? 2 : 3;
                continue;
            }
            if (rem.startsWith('aill') && isVowelChar(w[i + 4])) {
                tokens.push({ type: 'V', text: 'ah' });
                tokens.push({ type: 'C', text: 'y' });
                i += 4;
                continue;
            }
            if (rem.startsWith('eill') && isVowelChar(w[i + 4])) {
                tokens.push({ type: 'V', text: 'eh' });
                tokens.push({ type: 'C', text: 'y' });
                i += 4;
                continue;
            }
            if (rem.startsWith('ouill') && isVowelChar(w[i + 5])) {
                tokens.push({ type: 'V', text: 'oo' });
                tokens.push({ type: 'C', text: 'y' });
                i += 5;
                continue;
            }
            if (rem.startsWith('ill') && isVowelChar(prev) && !(prev === 'u' && w[i - 2] === 'q')) {
                tokens.push({ type: 'C', text: 'y' });
                i += 3;
                continue;
            }
            if (rem.startsWith('sch')) {
                tokens.push({ type: 'C', text: 'sh' });
                i += 3;
                continue;
            }

            // ── Nasal vowels (2-letter) ──
            const two = w.slice(i, i + 2);
            const nasalBlocked = isVowelChar(next2) || next2 === next || (next2 === 'h' && isVowelChar(w[i + 3]));

            if (!nasalBlocked) {
                if (two === 'an' || two === 'am' || two === 'en' || two === 'em') {
                    tokens.push({ type: 'V', text: 'ahn' });
                    i += 2;
                    continue;
                }
                if (two === 'on' || two === 'om') {
                    tokens.push({ type: 'V', text: 'ohn' });
                    i += 2;
                    continue;
                }
                if (two === 'in' || two === 'im' || two === 'yn' || two === 'ym') {
                    tokens.push({ type: 'V', text: 'ahn' });
                    i += 2;
                    continue;
                }
                if (two === 'un' || two === 'um') {
                    tokens.push({ type: 'V', text: 'uhn' });
                    i += 2;
                    continue;
                }
            }

            // ── 2-letter Vowel Digraphs ──
            if (two === 'ou' || two === 'où' || two === 'oû') {
                tokens.push({ type: 'V', text: 'oo' });
                i += 2;
                continue;
            }
            if (two === 'au' || two === 'aû') {
                tokens.push({ type: 'V', text: 'oh' });
                i += 2;
                continue;
            }
            if (two === 'oi' || two === 'oî') {
                tokens.push({ type: 'V', text: 'wah' });
                i += 2;
                continue;
            }
            if (two === 'oy') {
                tokens.push({ type: 'V', text: 'wah' });
                tokens.push({ type: 'C', text: 'y' });
                i += 2;
                continue;
            }
            if (two === 'ai' || two === 'aî' || two === 'ei' || two === 'eî') {
                tokens.push({ type: 'V', text: 'eh' });
                i += 2;
                continue;
            }
            if (two === 'ay' || two === 'ey') {
                tokens.push({ type: 'V', text: 'eh' });
                if (isVowelChar(next2)) tokens.push({ type: 'C', text: 'y' });
                i += 2;
                continue;
            }
            if (two === 'eu' || two === 'eû') {
                tokens.push({ type: 'V', text: 'uh' });
                i += 2;
                continue;
            }
            if (two === 'ui' || two === 'uî') {
                tokens.push({ type: 'V', text: 'wee' });
                i += 2;
                continue;
            }
            if (two === 'ue' && i + 2 === len) {
                tokens.push({ type: 'V', text: 'oo' });
                i += 2;
                continue;
            }
            if (two === 'ie' && i + 2 === len) {
                tokens.push({ type: 'V', text: 'ee' });
                i += 2;
                continue;
            }

            // ── 2-letter Consonant Digraphs ──
            if (two === 'ch') {
                tokens.push({ type: 'C', text: 'sh' });
                i += 2;
                continue;
            }
            if (two === 'ph') {
                tokens.push({ type: 'C', text: 'f' });
                i += 2;
                continue;
            }
            if (two === 'gn') {
                tokens.push({ type: 'C', text: 'ny' });
                i += 2;
                continue;
            }
            if (two === 'qu') {
                tokens.push({ type: 'C', text: 'k' });
                i += 2;
                continue;
            }
            if (two === 'gu' && isFrontVowel(next2)) {
                tokens.push({ type: 'C', text: 'g' });
                i += 2;
                continue;
            }
            if (two === 'ge' && (next2 === 'a' || next2 === 'o' || next2 === 'u')) {
                tokens.push({ type: 'C', text: 'zh' });
                i += 2;
                continue;
            }
            if (two === 'th') {
                tokens.push({ type: 'C', text: 't' });
                i += 2;
                continue;
            }
            if (two === 'ss') {
                tokens.push({ type: 'C', text: 's' });
                i += 2;
                continue;
            }
            if (two === 'cc' && isFrontVowel(next2)) {
                tokens.push({ type: 'C', text: 'k' });
                tokens.push({ type: 'C', text: 's' });
                i += 2;
                continue;
            }
            if (two === 'sc' && isFrontVowel(next2)) {
                tokens.push({ type: 'C', text: 's' });
                i += 2;
                continue;
            }
            // Collapse double consonants (ll, tt, pp, mm, nn, rr, ff, bb, dd, cc)
            if (ch === next && !isVowelChar(ch)) {
                // Process single consonant on next pass by advancing 1
                i += 1;
                continue;
            }

            // ── Single Vowels ──
            if (ch === 'é') {
                tokens.push({ type: 'V', text: 'ay' });
                i++;
                continue;
            }
            if (ch === 'è' || ch === 'ê' || ch === 'ë') {
                tokens.push({ type: 'V', text: 'eh' });
                i++;
                continue;
            }
            if (ch === 'e') {
                // 'e' before two consonants or final pronounced consonant -> 'eh', else 'uh'
                const followedByCluster = next && !isVowelChar(next) && next2 && !isVowelChar(next2) && next2 !== 'r' && next2 !== 'l';
                const followedByFinalPronounced = next && !isVowelChar(next) && i + 2 === len && 'crfl'.includes(next);
                tokens.push({ type: 'V', text: (followedByCluster || followedByFinalPronounced) ? 'eh' : 'uh' });
                i++;
                continue;
            }
            if (ch === 'a' || ch === 'à' || ch === 'â' || ch === 'ä') {
                tokens.push({ type: 'V', text: 'ah' });
                i++;
                continue;
            }
            if (ch === 'i' || ch === 'î' || ch === 'ï' || ch === 'y') {
                // 'i' before another vowel often glides as 'y' (e.g. piano -> pyah-noh)
                if (isVowelChar(next) && next !== 'e') {
                    tokens.push({ type: 'C', text: 'y' });
                } else {
                    tokens.push({ type: 'V', text: 'ee' });
                }
                i++;
                continue;
            }
            if (ch === 'o' || ch === 'ô' || ch === 'ö') {
                tokens.push({ type: 'V', text: 'oh' });
                i++;
                continue;
            }
            if (ch === 'u' || ch === 'ù' || ch === 'û' || ch === 'ü') {
                tokens.push({ type: 'V', text: 'oo' });
                i++;
                continue;
            }
            if (ch === 'æ') {
                tokens.push({ type: 'V', text: 'ay' });
                i++;
                continue;
            }
            if (ch === 'œ') {
                tokens.push({ type: 'V', text: 'uh' });
                i++;
                continue;
            }

            // ── Single Consonants ──
            const isAtEnd = (i === len - 1);

            // Silent final consonants (CaReFuL letters c, r, f, l are usually pronounced; s, t, d, p, x, z, g are silent)
            if (isAtEnd && 'stdpxzg'.includes(ch) && tokens.some(t => t.type === 'V')) {
                i++;
                continue;
            }

            if (ch === 'h') {
                // Silent in French
                i++;
                continue;
            }
            if (ch === 'ç') {
                tokens.push({ type: 'C', text: 's' });
                i++;
                continue;
            }
            if (ch === 'c') {
                tokens.push({ type: 'C', text: isFrontVowel(next) ? 's' : 'k' });
                i++;
                continue;
            }
            if (ch === 'g') {
                tokens.push({ type: 'C', text: isFrontVowel(next) ? 'zh' : 'g' });
                i++;
                continue;
            }
            if (ch === 'j') {
                tokens.push({ type: 'C', text: 'zh' });
                i++;
                continue;
            }
            if (ch === 's') {
                // Single 's' between two vowels -> 'z'
                const betweenVowels = isVowelChar(prev) && isVowelChar(next);
                tokens.push({ type: 'C', text: betweenVowels ? 'z' : 's' });
                i++;
                continue;
            }
            if (ch === 'x') {
                if (i === 1 && prev === 'e' && isVowelChar(next)) {
                    tokens.push({ type: 'C', text: 'gz' });
                } else {
                    tokens.push({ type: 'C', text: 'ks' });
                }
                i++;
                continue;
            }
            if (ch === 'q') {
                tokens.push({ type: 'C', text: 'k' });
                i++;
                continue;
            }
            if (ch === 'w') {
                tokens.push({ type: 'C', text: 'v' });
                i++;
                continue;
            }

            // Default consonant (b, d, f, k, l, m, n, p, r, t, v, z)
            tokens.push({ type: 'C', text: ch });
            i++;
        }

        return syllabifyTokens(tokens);
    }

    // Group phoneme tokens into natural French syllables (open-syllable preference)
    function syllabifyTokens(tokens) {
        if (!tokens.length) return [];

        const vowelIndices = [];
        for (let idx = 0; idx < tokens.length; idx++) {
            if (tokens[idx].type === 'V') vowelIndices.push(idx);
        }

        // No vowels at all -> single chunk
        if (vowelIndices.length === 0) {
            return [tokens.map(t => t.text).join('')];
        }

        const syllables = [];
        let start = 0;

        for (let v = 0; v < vowelIndices.length; v++) {
            const vIdx = vowelIndices[v];
            if (v === vowelIndices.length - 1) {
                // Last vowel absorbs all remaining trailing consonants
                syllables.push(tokens.slice(start).map(t => t.text).join(''));
            } else {
                const nextVIdx = vowelIndices[v + 1];
                const consonantsBetween = nextVIdx - vIdx - 1;

                let splitAt;
                if (consonantsBetween === 0) {
                    splitAt = nextVIdx;
                } else if (consonantsBetween === 1) {
                    // V-CV (French prefers open syllables)
                    splitAt = vIdx + 1;
                } else {
                    // 2+ consonants: if last two form a liquid/glide cluster (p/b/t/d/k/g/f/v/s/z + r/l/y), keep them together in onset
                    const c1 = tokens[nextVIdx - 2].text;
                    const c2 = tokens[nextVIdx - 1].text;
                    const isLiquidCluster =
                        ((c2 === 'r' || c2 === 'l') && 'pbtdkgfv'.includes(c1)) ||
                        (c2 === 'y' && !'y'.includes(c1));
                    if (consonantsBetween === 2 && isLiquidCluster) {
                        splitAt = vIdx + 1;
                    } else {
                        splitAt = nextVIdx - (isLiquidCluster ? 2 : 1);
                    }
                }

                syllables.push(tokens.slice(start, splitAt).map(t => t.text).join(''));
                start = splitAt;
            }
        }

        return syllables.filter(Boolean);
    }

    // ── Sound Tips Detector ─────────────────────────────────────────────────
    function detectSoundTips(rawWord) {
        const w = rawWord.toLowerCase().replace(/[’‘`]/g, "'");
        const tips = [];

        if (/(an|am|en|em|on|om|in|im|un|um|ain|ein|oin)(?![aeiouyàâäæéèêëîïôöœùûüÿmn])/.test(w)) {
            tips.push({ label: 'Nasal', text: 'Nasal vowel (ahn/ohn) — let air resonate through your nose, don\'t hard-pronounce the "n"' });
        }
        if (/oi|oî/.test(w)) {
            tips.push({ label: 'oi', text: '"oi" sounds like "wah" (as in water)' });
        }
        if (/gn/.test(w)) {
            tips.push({ label: 'gn', text: '"gn" sounds like "ny" (as in canyon)' });
        }
        if (/ch/.test(w)) {
            tips.push({ label: 'ch', text: '"ch" sounds soft like "sh" (as in shoe)' });
        }
        if (/ç/.test(w)) {
            tips.push({ label: 'ç', text: '"ç" always sounds like "s"' });
        }
        if (/[j]|g(?=[eiyéèêëîï])/.test(w)) {
            tips.push({ label: 'zh', text: '"zh" sounds like the "s" in "measure" or "treasure"' });
        }
        if (/[^aoe]u|^[uûù]/.test(w) && !/ou|au|eu|qu|gu/.test(w)) {
            tips.push({ label: 'u', text: 'French "u" — say "ee" while rounding your lips like "oo"' });
        }
        if (/[a-zàâäæçéèêëîïôöœùûüÿ]{3,}[stdpxz]$/.test(w) && !DICTIONARY[w]?.slice(-1)[0]?.endsWith(w.slice(-1))) {
            const silentChar = w.slice(-1);
            tips.push({ label: `Silent "${silentChar}"`, text: `Final "${silentChar}" is silent in French` });
        }

        return tips;
    }

    // ── Public API ──────────────────────────────────────────────────────────

    function analyzeWord(rawWord) {
        const clean = rawWord.replace(/^[^a-zA-Zàâäæçéèêëîïôöœùûüÿ]+|[^a-zA-Zàâäæçéèêëîïôöœùûüÿ]+$/g, '');
        if (!clean) return null;

        const lower = clean.toLowerCase().replace(/[’‘`]/g, "'");

        // Handle hyphenated words (e.g. peut-être, rendez-vous)
        if (lower.includes('-') && !DICTIONARY[lower]) {
            const parts = lower.split('-').filter(Boolean);
            const allSyls = [];
            for (const part of parts) {
                const sub = DICTIONARY[part] ? DICTIONARY[part].slice() : tokenizeFrenchWord(part);
                allSyls.push(...sub);
            }
            return buildWordResult(clean, allSyls);
        }

        const syls = DICTIONARY[lower] ? DICTIONARY[lower].slice() : tokenizeFrenchWord(lower);
        return buildWordResult(clean, syls);
    }

    function buildWordResult(word, sylStrings) {
        if (!sylStrings || sylStrings.length === 0) return null;

        const syllables = sylStrings.map((s, idx) => ({
            text: s,
            stressed: idx === sylStrings.length - 1
        }));

        const formatted = syllables
            .map(s => (s.stressed ? s.text.toUpperCase() : s.text))
            .join(' · ');

        return {
            word,
            syllables,
            formatted,
            tips: detectSoundTips(word)
        };
    }

    function analyze(text) {
        if (!text || typeof text !== 'string') {
            return { original: '', words: [], display: '', tips: [] };
        }

        const trimmed = text.trim();
        if (!trimmed) {
            return { original: '', words: [], display: '', tips: [] };
        }

        // Split by whitespace, keeping contractions intact
        const rawTokens = trimmed.split(/\s+/);
        // Limit breakdown display to first 12 words so long paragraphs stay readable
        const limitedTokens = rawTokens.slice(0, 12);
        const words = [];
        const tipMap = new Map();

        for (const tok of limitedTokens) {
            const res = analyzeWord(tok);
            if (res) {
                words.push(res);
                for (const tip of res.tips) {
                    if (!tipMap.has(tip.label)) {
                        tipMap.set(tip.label, tip);
                    }
                }
            }
        }

        const display = words.map(w => w.formatted).join('   ') + (rawTokens.length > 12 ? ' …' : '');

        return {
            original: trimmed,
            words,
            display,
            truncated: rawTokens.length > 12,
            tips: Array.from(tipMap.values()).slice(0, 2)
        };
    }

    const api = { analyze, analyzeWord };

    // Export for browser (window / self) and Node (testing)
    if (typeof module !== 'undefined' && module.exports) {
        module.exports = api;
    } else {
        global.FrenchPronunciation = api;
    }
})(typeof window !== 'undefined' ? window : globalThis);
