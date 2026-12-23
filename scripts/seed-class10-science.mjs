/**
 * Complete Class 10 Science Syllabus — NCERT (CBSE) & KSEEB/KSEAB (Karnataka SSLC)
 * All 13 common chapters with structured notes, formulas/equations, activities,
 * "Do You Know?", exam questions, model answers, and quizzes.
 */

export const CLASS10_SCIENCE_CHAPTERS = [
  {
    number: 1,
    name: "Chemical Reactions and Equations",
    topics: [
      {
        number: "1.1",
        slug: "sci-ch1-chemical-reactions",
        title: "Chemical Equations, Types of Reactions & Corrosion",
        pct: 100,
        keywords: ["Balanced Equation", "Combination", "Decomposition", "Displacement", "Double Displacement", "Redox", "Oxidation", "Reduction", "Corrosion", "Rancidity"],
        learningObjective: "Write balanced chemical equations, classify all 5 reaction types with NCERT Activity observations, and explain oxidation, corrosion, and rancidity.",
        teacherExplanation: "A chemical reaction rearranges atoms to form new substances. By the Law of Conservation of Mass, total atoms on both sides of a chemical equation must be equal.",
        notesHtml: `
<h2>1. Balancing Chemical Equations</h2>
<p>Always balance by hit-and-trial so mass is conserved: <code>3Fe + 4H₂O → Fe₃O₄ + 4H₂</code>. State symbols: <code>(s)</code> solid, <code>(l)</code> liquid, <code>(g)</code> gas, <code>(aq)</code> aqueous.</p>
<h2>2. Five Types of Chemical Reactions (NCERT Activities 1.4–1.11)</h2>
<table>
  <thead><tr><th>Type</th><th>General Pattern</th><th>Key NCERT / KSEEB Example</th></tr></thead>
  <tbody>
    <tr><td><strong>Combination</strong></td><td>A + B → AB</td><td><code>CaO(s) + H₂O(l) → Ca(OH)₂(aq) + Heat</code> (exothermic; slaking of lime)</td></tr>
    <tr><td><strong>Decomposition</strong></td><td>AB → A + B</td><td>Thermal: <code>2FeSO₄ → Fe₂O₃ + SO₂ + SO₃</code>; <code>CaCO₃ → CaO + CO₂</code><br/>Electrolysis: <code>2H₂O → 2H₂ + O₂</code> (2:1 volume ratio)<br/>Photolytic: <code>2AgCl → 2Ag + Cl₂</code> (black &amp; white photography)</td></tr>
    <tr><td><strong>Displacement</strong></td><td>A + BC → AC + B</td><td><code>Fe(s) + CuSO₄(aq) → FeSO₄(aq) + Cu(s)</code> (blue → pale green)</td></tr>
    <tr><td><strong>Double Displacement</strong></td><td>AB + CD → AD + CB</td><td><code>Na₂SO₄ + BaCl₂ → BaSO₄↓(white ppt) + 2NaCl</code> (precipitation)</td></tr>
    <tr><td><strong>Redox</strong></td><td>Oxidation + Reduction</td><td><code>CuO + H₂ → Cu + H₂O</code> (H₂ oxidised, CuO reduced)</td></tr>
  </tbody>
</table>
<h2>3. Activity &amp; Do You Know?</h2>
<ul>
  <li><strong>Activity 1.1 (Burning Magnesium):</strong> Clean ribbon with sandpaper to remove MgO layer. Burns with dazzling white flame forming white powder <code>MgO</code>: <code>2Mg + O₂ → 2MgO</code>.</li>
  <li><strong>Do You Know?</strong> Whitewashing uses slaked lime <code>Ca(OH)₂</code>, which slowly reacts with atmospheric <code>CO₂</code> to form shiny <code>CaCO₃</code> after 2–3 days.</li>
  <li><strong>Respiration is exothermic:</strong> <code>C₆H₁₂O₆ + 6O₂ → 6CO₂ + 6H₂O + Energy</code>.</li>
</ul>
<h2>4. Corrosion &amp; Rancidity</h2>
<ul>
  <li><strong>Corrosion:</strong> Slow damage of metals by air/moisture (Rusting of iron: reddish-brown; Silver: black <code>Ag₂S</code>; Copper: green coating).</li>
  <li><strong>Rancidity:</strong> Oxidation of fats/oils causing bad smell/taste. Prevented by antioxidants, airtight containers, refrigeration, and flushing chips packets with <strong>nitrogen gas</strong>.</li>
</ul>`.trim(),
        practiceHtml: `<ol><li><strong>(1M)</strong> Why should magnesium ribbon be cleaned before burning in air?</li><li><strong>(2M)</strong> Why is the gas collected in one test tube double the other during electrolysis of water?</li><li><strong>(3M)</strong> Differentiate between displacement and double displacement reactions with equations.</li><li><strong>(3M)</strong> Identify the substance oxidised, reduced, oxidising agent, and reducing agent in: <code>MnO₂ + 4HCl → MnCl₂ + 2H₂O + Cl₂</code>.</li></ol>`,
        revisionHtml: `<ul><li><strong>2:1 gas ratio:</strong> Water has formula H₂O → H₂ (cathode) is twice the volume of O₂ (anode).</li><li><strong>Chips packets:</strong> Flushed with unreactive <strong>nitrogen</strong> to prevent rancidity.</li><li><strong>MnO₂ + 4HCl:</strong> HCl is oxidised to Cl₂ (reducing agent); MnO₂ is reduced to MnCl₂ (oxidising agent).</li></ul>`,
        quizTitle: "Ch 1: Chemical Reactions — Quiz",
        questions: [
          { id: "q1", prompt: "Fe + CuSO₄ → FeSO₄ + Cu is an example of:", options: ["Combination", "Decomposition", "Displacement", "Neutralisation"], correctIndex: 2 },
          { id: "q2", prompt: "Chips manufacturers flush bags with which gas to prevent rancidity?", options: ["Oxygen", "Nitrogen", "Chlorine", "Hydrogen"], correctIndex: 1 },
          { id: "q3", prompt: "Which reaction is used in black and white photography?", options: ["2Mg + O₂ → 2MgO", "2AgCl → 2Ag + Cl₂", "CaO + H₂O → Ca(OH)₂", "Zn + H₂SO₄ → ZnSO₄ + H₂"], correctIndex: 1 },
        ],
      },
    ],
  },
  {
    number: 2,
    name: "Acids, Bases and Salts",
    topics: [
      {
        number: "2.1",
        slug: "sci-ch2-acids-bases-salts",
        title: "Indicators, pH Scale & Important Salts (Baking/Washing Soda, POP)",
        pct: 80,
        keywords: ["pH Scale", "Neutralisation", "Chlor-Alkali", "Bleaching Powder", "Baking Soda", "Washing Soda", "Plaster of Paris", "Water of Crystallisation"],
        learningObjective: "Explain acid-base reactions, the pH scale in everyday life, and preparation/uses of NaOH, Bleaching Powder, Baking Soda, Washing Soda, and Plaster of Paris.",
        teacherExplanation: "Acids produce H⁺(aq) ions and bases produce OH⁻(aq) ions in water. Strength is measured on the 0–14 pH scale (pH 7 neutral, <7 acidic, >7 basic).",
        notesHtml: `
<h2>1. Core Chemical Properties</h2>
<ul>
  <li><strong>Acid + Metal → Salt + H₂↑</strong> (Test: burning splint produces a <em>pop sound</em>).</li>
  <li><strong>Acid + Metal Carbonate / Bicarbonate → Salt + CO₂↑ + H₂O</strong> (CO₂ turns lime water milky).</li>
  <li><strong>Neutralisation:</strong> <code>Acid + Base → Salt + Water</code> (<code>NaOH + HCl → NaCl + H₂O</code>).</li>
</ul>
<h2>2. pH in Everyday Life (High-Weightage CBSE/KSEEB!)</h2>
<ul>
  <li><strong>Human body:</strong> Works in pH range <strong>7.0 – 7.8</strong>. Acid rain has pH <strong>&lt; 5.6</strong>.</li>
  <li><strong>Tooth decay:</strong> Starts when mouth pH falls <strong>below 5.5</strong> (enamel = calcium hydroxyapatite).</li>
  <li><strong>Stomach:</strong> HCl aids digestion; antacids (e.g., <code>Mg(OH)₂</code> Milk of Magnesia) neutralize excess acid.</li>
  <li><strong>Bee sting / Nettle leaf:</strong> Injects methanoic acid; relieved by mild base (baking soda).</li>
</ul>
<h2>3. Five Important Salts &amp; Formulas</h2>
<table>
  <thead><tr><th>Salt</th><th>Formula</th><th>Preparation</th><th>Key Use</th></tr></thead>
  <tbody>
    <tr><td>Caustic Soda (Chlor-alkali)</td><td><code>NaOH</code></td><td>Electrolysis of brine (<code>NaCl + H₂O</code>)</td><td>Soaps, paper, detergents</td></tr>
    <tr><td>Bleaching Powder</td><td><code>CaOCl₂</code></td><td><code>Ca(OH)₂ + Cl₂ → CaOCl₂ + H₂O</code></td><td>Disinfecting water, bleaching</td></tr>
    <tr><td>Baking Soda</td><td><code>NaHCO₃</code></td><td><code>NaCl + H₂O + CO₂ + NH₃</code></td><td>Bakery, antacid, fire extinguishers</td></tr>
    <tr><td>Washing Soda</td><td><code>Na₂CO₃·10H₂O</code></td><td>Recrystallisation of <code>Na₂CO₃</code></td><td>Removing permanent water hardness</td></tr>
    <tr><td>Plaster of Paris</td><td><code>CaSO₄·½H₂O</code></td><td>Heating gypsum at <strong>373 K</strong></td><td>Fractured bone casts, statues</td></tr>
  </tbody>
</table>
<h2>4. Do You Know?</h2>
<p>Always add <strong>acid slowly to water</strong> with constant stirring—never water to acid—because dilution is highly exothermic and can splash acid.</p>`.trim(),
        practiceHtml: `<ol><li><strong>(1M)</strong> What is the pH of a neutral solution and acid rain?</li><li><strong>(2M)</strong> Why should curd and sour substances not be kept in brass or copper vessels?</li><li><strong>(3M)</strong> Write chemical formula, preparation, and two uses of Plaster of Paris and Baking Soda.</li><li><strong>(2M)</strong> Why does dry HCl gas not change the colour of dry litmus paper?</li></ol>`,
        revisionHtml: `<ul><li><strong>Dry HCl:</strong> Does not dissociate into H⁺ ions without water.</li><li><strong>POP + Water → Gypsum:</strong> <code>CaSO₄·½H₂O + 1½H₂O → CaSO₄·2H₂O</code> (hard solid mass).</li><li><strong>Plaster storage:</strong> Keep in moisture-proof container so it doesn't turn into gypsum.</li></ul>`,
        quizTitle: "Ch 2: Acids, Bases & Salts — Quiz",
        questions: [
          { id: "q1", prompt: "Tooth decay begins when mouth pH falls below:", options: ["7.0", "6.5", "5.5", "8.2"], correctIndex: 2 },
          { id: "q2", prompt: "Formula of Plaster of Paris is:", options: ["CaSO₄·2H₂O", "CaSO₄·½H₂O", "CaOCl₂", "Na₂CO₃·10H₂O"], correctIndex: 1 },
          { id: "q3", prompt: "Which salt removes permanent hardness of water?", options: ["Baking soda", "Washing soda", "Common salt", "POP"], correctIndex: 1 },
        ],
      },
    ],
  },
  {
    number: 3,
    name: "Metals and Non-metals",
    topics: [
      {
        number: "3.1",
        slug: "sci-ch3-metals-nonmetals",
        title: "Reactivity Series, Ionic Compounds & Metallurgy",
        pct: 50,
        keywords: ["Amphoteric", "Reactivity Series", "Ionic Bond", "Roasting", "Calcination", "Thermit Reaction", "Electrolytic Refining", "Alloy"],
        learningObjective: "Compare properties of metals/non-metals, draw ionic bonds, distinguish roasting vs calcination, and explain corrosion prevention.",
        teacherExplanation: "Metals lose electrons to form cations; non-metals gain electrons to form anions. Reactivity decreases along K > Na > Ca > Mg > Al > Zn > Fe > Pb > H > Cu > Hg > Ag > Au.",
        notesHtml: `
<h2>1. Exceptions &amp; Amphoteric Oxides</h2>
<ul>
  <li><strong>Liquid metal:</strong> Mercury (Hg). <strong>Liquid non-metal:</strong> Bromine (Br).</li>
  <li><strong>Soft metals (cut with knife):</strong> Li, Na, K (stored in kerosene oil to prevent fire).</li>
  <li><strong>Lustrous non-metal:</strong> Iodine. <strong>Conductive non-metal:</strong> Graphite (allotrope of carbon).</li>
  <li><strong>Amphoteric oxides</strong> (react with BOTH acids &amp; bases): <strong><code>Al₂O₃</code></strong> and <strong><code>ZnO</code></strong>.</li>
</ul>
<h2>2. Ionic Compounds (Electrovalent)</h2>
<p>Formed by transfer of electrons (e.g., <code>NaCl</code>, <code>MgCl₂</code>). Properties: hard crystalline solids, high melting/boiling points, soluble in water, conduct electricity in <strong>molten or aqueous</strong> state (free ions), not in solid state.</p>
<h2>3. Extraction of Metals (Metallurgy)</h2>
<ul>
  <li><strong>Low reactivity (Hg, Cu):</strong> Simply heated in air (<code>2HgS + 3O₂ → 2HgO + 2SO₂</code>).</li>
  <li><strong>Medium reactivity (Zn, Fe, Pb):</strong>
    <ul>
      <li><strong>Roasting:</strong> Sulphide ores heated strongly in <em>excess air</em> (<code>2ZnS + 3O₂ → 2ZnO + 2SO₂</code>).</li>
      <li><strong>Calcination:</strong> Carbonate ores heated strongly in <em>limited air</em> (<code>ZnCO₃ → ZnO + CO₂</code>).</li>
      <li><strong>Thermit reaction:</strong> <code>Fe₂O₃ + 2Al → 2Fe(molten) + Al₂O₃ + Heat</code> (used to weld railway tracks!).</li>
    </ul>
  </li>
  <li><strong>High reactivity (Na, Mg, Al):</strong> Electrolytic reduction of molten chlorides/oxides.</li>
  <li><strong>Alloys:</strong> Brass (Cu+Zn), Bronze (Cu+Sn), Solder (Pb+Sn, low melting point), Amalgam (contains Hg).</li>
</ul>`.trim(),
        practiceHtml: `<ol><li><strong>(1M)</strong> Define amphoteric oxides and give two examples.</li><li><strong>(2M)</strong> Why do ionic compounds have high melting points?</li><li><strong>(3M)</strong> Differentiate between roasting and calcination with balanced equations.</li><li><strong>(2M)</strong> Why is sodium kept immersed in kerosene oil?</li></ol>`,
        revisionHtml: `<ul><li><strong>Amphoteric:</strong> <code>Al₂O₃</code> and <code>ZnO</code>.</li><li><strong>Galvanisation:</strong> Coating steel/iron with a thin layer of <strong>zinc</strong> to prevent rusting.</li><li><strong>Thermit:</strong> Displaces molten iron to join railway tracks &amp; cracked machine parts.</li></ul>`,
        quizTitle: "Ch 3: Metals & Non-metals — Quiz",
        questions: [
          { id: "q1", prompt: "Which metal is stored in kerosene oil?", options: ["Iron", "Sodium", "Copper", "Gold"], correctIndex: 1 },
          { id: "q2", prompt: "Bronze is an alloy of:", options: ["Cu + Zn", "Cu + Sn", "Pb + Sn", "Fe + C"], correctIndex: 1 },
          { id: "q3", prompt: "Roasting is used for:", options: ["Carbonate ores", "Sulphide ores", "Oxide ores", "Nitrate ores"], correctIndex: 1 },
        ],
      },
    ],
  },
  {
    number: 4,
    name: "Carbon and its Compounds",
    topics: [
      {
        number: "4.1",
        slug: "sci-ch4-carbon-compounds",
        title: "Covalent Bonding, Homologous Series, Ethanol & Soaps",
        pct: 30,
        keywords: ["Catenation", "Tetravalency", "Covalent Bond", "Homologous Series", "Functional Group", "Esterification", "Saponification", "Micelle"],
        learningObjective: "Explain carbon's versatility (catenation & tetravalency), name homologous series & functional groups, write ethanol/ethanoic acid reactions, and explain cleansing action of soaps.",
        teacherExplanation: "Carbon forms covalent bonds by sharing electrons because it can neither easily lose nor gain 4 electrons. Catenation and tetravalency let carbon form millions of organic compounds.",
        notesHtml: `
<h2>1. Homologous Series &amp; Functional Groups</h2>
<p>Successive members differ by <strong><code>−CH₂−</code></strong> (molecular mass difference <strong>14 u</strong>).</p>
<ul>
  <li><strong>Alkanes</strong> (single bond): <code>CₙH₂ₙ₊₂</code> &nbsp;|&nbsp; <strong>Alkenes</strong> (double): <code>CₙH₂ₙ</code> &nbsp;|&nbsp; <strong>Alkynes</strong> (triple): <code>CₙH₂ₙ₋₂</code>.</li>
  <li>Functional groups: Alcohol (<code>−OH</code>, <em>-ol</em>), Aldehyde (<code>−CHO</code>, <em>-al</em>), Ketone (<code>&gt;C=O</code>, <em>-one</em>), Carboxylic acid (<code>−COOH</code>, <em>-oic acid</em>).</li>
</ul>
<h2>2. Key Reactions (CBSE &amp; KSEEB Guaranteed!)</h2>
<ul>
  <li><strong>Hydrogenation:</strong> Vegetable oil (unsaturated) + H₂ —(Ni/Pd catalyst)→ Vegetable ghee (saturated).</li>
  <li><strong>Esterification:</strong> <code>CH₃COOH + C₂H₅OH —(conc. H₂SO₄)→ CH₃COOC₂H₅ (sweet ester) + H₂O</code>.</li>
  <li><strong>Saponification:</strong> Ester + NaOH → Ethanol + Sodium salt of carboxylic acid (Soap).</li>
</ul>
<h2>3. Soaps vs. Detergents &amp; Micelles</h2>
<p>Soap molecules have a <strong>hydrophilic (water-loving) ionic head</strong> and a <strong>hydrophobic (water-repelling) hydrocarbon tail</strong>. Tails attach to oily dirt, forming spherical clusters called <strong>micelles</strong> that rinse away with water. In <em>hard water</em>, Ca²⁺/Mg²⁺ ions form insoluble <em>scum</em> with soap; detergents work cleanly in hard water too!</p>`.trim(),
        practiceHtml: `<ol><li><strong>(2M)</strong> Why does carbon show catenation and form covalent bonds only?</li><li><strong>(2M)</strong> Write the difference between successive members of a homologous series.</li><li><strong>(3M)</strong> Explain esterification and saponification with chemical equations.</li><li><strong>(3M)</strong> Explain the cleansing action of soaps using micelle formation.</li></ol>`,
        revisionHtml: `<ul><li><strong>Homologous difference:</strong> <code>−CH₂−</code> unit / <strong>14 u</strong> mass.</li><li><strong>Dehydration of ethanol:</strong> Heated with conc. H₂SO₄ at 443 K → Ethene (<code>CH₂=CH₂</code>) + H₂O.</li><li><strong>Scum:</strong> Insoluble precipitate of soap with Ca²⁺/Mg²⁺ ions in hard water.</li></ul>`,
        quizTitle: "Ch 4: Carbon Compounds — Quiz",
        questions: [
          { id: "q1", prompt: "Successive members of a homologous series differ by:", options: ["−CH₃− (15 u)", "−CH₂− (14 u)", "−CH− (13 u)", "−C₂H₂− (26 u)"], correctIndex: 1 },
          { id: "q2", prompt: "General formula of alkenes is:", options: ["CₙH₂ₙ₊₂", "CₙH₂ₙ", "CₙH₂ₙ₋₂", "CₙH₂ₙ₋₁"], correctIndex: 1 },
          { id: "q3", prompt: "The catalyst used in hydrogenation of vegetable oils is:", options: ["Iron", "Nickel / Palladium", "Copper", "Zinc"], correctIndex: 1 },
        ],
      },
    ],
  },
  {
    number: 5,
    name: "Life Processes (Nutrition, Photosynthesis & Respiration)",
    topics: [
      {
        number: "6.1",
        slug: "6-1-nutrition",
        title: "Autotrophic & Heterotrophic Nutrition",
        pct: 100,
        keywords: ["Autotrophic", "Heterotrophic", "Amoeba", "Villi", "Bile", "Pepsin", "Trypsin", "Lipase", "HCl"],
        learningObjective: "Distinguish modes of nutrition, describe nutrition in Amoeba, and explain human digestion enzymes and villi.",
        teacherExplanation: "Nutrition provides energy, growth, and repair. The small intestine is the site of complete digestion and absorption via finger-like villi.",
        notesHtml: `
<h2>1. Modes of Nutrition &amp; Human Enzymes</h2>
<ul>
  <li><strong>Autotrophic:</strong> Green plants synthesize glucose from CO₂ + H₂O using sunlight &amp; chlorophyll.</li>
  <li><strong>Heterotrophic:</strong> Holozoic (humans, Amoeba), Saprophytic (fungi), Parasitic (Cuscuta, tapeworm).</li>
  <li><strong>Mouth:</strong> Salivary amylase digests starch → sugars. <strong>Stomach:</strong> HCl (acidic medium + kills germs), Pepsin (proteins), Mucus (protects wall).</li>
  <li><strong>Liver:</strong> Bile juice (no enzymes; emulsifies fats + makes food alkaline). <strong>Pancreas:</strong> Trypsin (proteins), Lipase (fats).</li>
  <li><strong>Small Intestine:</strong> Villi maximize surface area for nutrient absorption.</li>
</ul>
<h2>2. Activity 6.3 (Saliva on Starch) &amp; Do You Know?</h2>
<p>Iodine turns starch <em>blue-black</em>; tube containing saliva shows no blue-black colour because amylase digested starch to sugar. Herbivores have a <strong>longer small intestine</strong> than carnivores to digest cellulose.</p>`.trim(),
        practiceHtml: `<ol><li><strong>(1M)</strong> Name the enzyme present in saliva.</li><li><strong>(2M)</strong> Why do herbivores have a longer small intestine than carnivores?</li><li><strong>(3M)</strong> Explain the roles of HCl, bile juice, and villi.</li></ol>`,
        revisionHtml: `<ul><li><strong>Bile:</strong> Emulsifies large fat globules &amp; creates alkaline medium.</li><li><strong>Small intestine:</strong> Complete digestion of carbs, proteins, fats.</li></ul>`,
        quizTitle: "Ch 5.1: Nutrition — Quiz",
        questions: [
          { id: "q1", prompt: "Which enzyme in human saliva breaks down starch?", options: ["Pepsin", "Salivary amylase", "Trypsin", "Lipase"], correctIndex: 1 },
          { id: "q2", prompt: "Bile juice helps fat digestion by:", options: ["Emulsifying fats", "Acidifying food", "Digesting starch", "Breaking DNA"], correctIndex: 0 },
        ],
      },
      {
        number: "6.2",
        slug: "6-2-photosynthesis",
        title: "Photosynthesis & Light Reactions",
        pct: 65,
        keywords: ["Photosynthesis", "Chlorophyll", "Thylakoid", "Stroma", "Stomata", "Guard cells", "ATP", "NADPH", "Starch"],
        learningObjective: "Write the balanced equation of photosynthesis, explain the 3 events, stomatal regulation, and NCERT Activities 6.1 & 6.2.",
        teacherExplanation: "6CO₂ + 12H₂O → C₆H₁₂O₆ + 6O₂ + 6H₂O. Light reactions run in thylakoids (ATP/NADPH + O₂ from water); Calvin cycle runs in stroma.",
        notesHtml: `
<h2>1. Equation &amp; Three Essential Events</h2>
<p><strong>6CO₂ + 12H₂O —(Chlorophyll / Sunlight)→ C₆H₁₂O₆ + 6O₂ + 6H₂O</strong></p>
<ol><li>Absorption of light energy by chlorophyll.</li><li>Conversion of light → chemical energy &amp; photolysis of H₂O (releases O₂).</li><li>Reduction of CO₂ to glucose.</li></ol>
<h2>2. Activities 6.1 (Chlorophyll) &amp; 6.2 (CO₂ via KOH)</h2>
<ul><li>Variegated leaf iodine test proves starch forms only in green chlorophyll zones.</li><li>KOH absorbs CO₂ inside bell jar A → leaf shows no starch.</li></ul>
<h2>3. Stomata &amp; Desert Plants</h2>
<p>Water entering bean-shaped guard cells makes them swell → pore <strong>opens</strong>; water leaving makes them shrink → pore <strong>closes</strong>. Desert plants take CO₂ at night and finish reactions in sunlight.</p>`.trim(),
        practiceHtml: `<ol><li><strong>(1M)</strong> Why is KOH used in Activity 6.2?</li><li><strong>(2M)</strong> How do guard cells open and close stomata?</li><li><strong>(3M)</strong> State the three events of photosynthesis and balanced equation.</li></ol>`,
        revisionHtml: `<ul><li><strong>Storage:</strong> Plants store glucose as <strong>starch</strong>; animals as <strong>glycogen</strong>.</li><li><strong>O₂ source:</strong> Splitting of <strong>H₂O</strong>, not CO₂.</li></ul>`,
        quizTitle: "Ch 5.2: Photosynthesis — Quiz",
        questions: [
          { id: "q1", prompt: "Light-dependent reactions take place in:", options: ["Stroma", "Thylakoid membranes", "Nucleus", "Ribosome"], correctIndex: 1 },
          { id: "q2", prompt: "Oxygen released in photosynthesis comes from:", options: ["CO₂", "H₂O", "Glucose", "Starch"], correctIndex: 1 },
        ],
      },
      {
        number: "6.3",
        slug: "6-3-respiration",
        title: "Cellular Respiration in Plants & Animals",
        pct: 0,
        keywords: ["Glycolysis", "Pyruvate", "Mitochondria", "ATP", "Lactic acid", "Alveoli", "Haemoglobin"],
        learningObjective: "Compare aerobic vs anaerobic pathways, explain human alveoli, and write ATP yield.",
        teacherExplanation: "Glucose (6-C) → Pyruvate (3-C) in cytoplasm. Mitochondria convert pyruvate to CO₂ + H₂O + 38 ATP aerobically; yeast makes ethanol + CO₂; muscles make lactic acid.",
        notesHtml: `
<h2>1. Three Glucose Breakdown Pathways</h2>
<table><thead><tr><th>Pathway</th><th>Site</th><th>Products</th><th>ATP</th></tr></thead>
<tbody>
<tr><td>Yeast (No O₂)</td><td>Cytoplasm</td><td>Ethanol + CO₂ + Energy</td><td>2 ATP</td></tr>
<tr><td>Muscle (Lack of O₂)</td><td>Cytoplasm</td><td>Lactic acid (cramps) + Energy</td><td>2 ATP</td></tr>
<tr><td>Aerobic (With O₂)</td><td>Mitochondria</td><td>CO₂ + H₂O + Energy</td><td>38 ATP</td></tr>
</tbody></table>
<h2>2. Human Respiratory System &amp; Alveoli</h2>
<ul><li><strong>Cartilage rings</strong> keep trachea from collapsing.</li><li><strong>Alveoli</strong> provide ~80 m² thin-walled moist surface rich in capillaries for rapid gas exchange.</li><li><strong>Haemoglobin</strong> carries O₂ in RBCs; CO₂ travels dissolved in plasma.</li></ul>`.trim(),
        practiceHtml: `<ol><li><strong>(1M)</strong> Why are cartilage rings present in the trachea?</li><li><strong>(2M)</strong> Why do aquatic organisms breathe faster than terrestrial ones?</li><li><strong>(3M)</strong> Compare the 3 pathways of glucose breakdown.</li></ol>`,
        revisionHtml: `<ul><li><strong>1 ATP hydrolysis:</strong> Releases ~<strong>30.5 kJ/mol</strong>.</li><li><strong>Cramps:</strong> Caused by <strong>lactic acid</strong> in muscles.</li></ul>`,
        quizTitle: "Ch 5.3: Respiration — Quiz",
        questions: [
          { id: "q1", prompt: "Which causes muscle cramps after sprinting?", options: ["Ethanol", "Lactic acid", "Starch", "Urea"], correctIndex: 1 },
          { id: "q2", prompt: "Cartilage rings in trachea prevent:", options: ["Infection", "Collapsing of air passage", "Sneezing", "Sweating"], correctIndex: 1 },
        ],
      },
    ],
  },
  {
    number: 6,
    name: "Control and Coordination",
    topics: [
      {
        number: "6.1",
        slug: "sci-ch6-control-coordination",
        title: "Neuron, Reflex Arc, Human Brain & Plant Hormones",
        pct: 0,
        keywords: ["Neuron", "Synapse", "Reflex Arc", "Cerebrum", "Cerebellum", "Medulla", "Auxin", "Gibberellin", "Cytokinin", "Abscisic Acid", "Adrenaline", "Insulin"],
        learningObjective: "Trace a reflex arc across a synapse, identify functions of brain regions, and explain plant & endocrine hormones.",
        teacherExplanation: "Animals coordinate via the nervous system (fast electrical/chemical impulses) and endocrine hormones (slower chemical messengers). Plants use tropic movements and phytohormones.",
        notesHtml: `
<h2>1. Neuron &amp; Reflex Arc</h2>
<p>Receptor → Sensory neuron → Spinal cord (relay neuron) → Motor neuron → Effector (muscle/gland). At the <strong>synapse</strong> (gap), electrical impulse converts to chemical neurotransmitters.</p>
<h2>2. Human Brain Regions</h2>
<ul><li><strong>Forebrain (Cerebrum):</strong> Thinking, memory, voluntary actions, hunger, senses.</li><li><strong>Midbrain &amp; Hindbrain:</strong> <strong>Cerebellum</strong> (balance &amp; posture), <strong>Medulla</strong> (involuntary: BP, salivation, vomiting), <strong>Pons</strong> (respiration regulation).</li></ul>
<h2>3. Plant &amp; Endocrine Hormones</h2>
<ul><li><strong>Plant hormones:</strong> <strong>Auxin</strong> (phototropism/cell elongation), <strong>Gibberellin</strong> (stem growth), <strong>Cytokinin</strong> (cell division), <strong>Abscisic acid</strong> (growth inhibitor/wilting).</li><li><strong>Human hormones:</strong> <strong>Insulin</strong> (pancreas — lowers blood sugar; deficiency → diabetes), <strong>Thyroxine</strong> (thyroid — iodine needed, deficiency → goitre), <strong>Adrenaline</strong> (fight-or-flight).</li></ul>`.trim(),
        practiceHtml: `<ol><li><strong>(2M)</strong> What is a synapse? What happens there?</li><li><strong>(2M)</strong> Name the hormone whose deficiency causes diabetes and goitre.</li><li><strong>(3M)</strong> State functions of cerebrum, cerebellum, and medulla.</li></ol>`,
        revisionHtml: `<ul><li><strong>Balance &amp; posture:</strong> Cerebellum.</li><li><strong>Iodine deficiency:</strong> Goitre (thyroid / thyroxine).</li><li><strong>Growth inhibitor in plants:</strong> Abscisic acid (ABA).</li></ul>`,
        quizTitle: "Ch 6: Control & Coordination — Quiz",
        questions: [
          { id: "q1", prompt: "Which brain part controls posture and balance?", options: ["Cerebrum", "Cerebellum", "Medulla", "Hypothalamus"], correctIndex: 1 },
          { id: "q2", prompt: "Which plant hormone inhibits growth and causes wilting?", options: ["Auxin", "Cytokinin", "Gibberellin", "Abscisic acid"], correctIndex: 3 },
        ],
      },
    ],
  },
  {
    number: 7,
    name: "How do Organisms Reproduce?",
    topics: [
      {
        number: "7.1",
        slug: "sci-ch7-reproduction",
        title: "Asexual Modes, Flower Structure & Human Reproduction",
        pct: 0,
        keywords: ["Binary Fission", "Budding", "Fragmentation", "Regeneration", "Spore Formation", "Pollination", "Double Fertilisation", "Placenta"],
        learningObjective: "Distinguish asexual reproduction methods, explain pollination/fertilisation in flowers, and outline human reproductive health & placenta.",
        teacherExplanation: "Reproduction ensures continuity of species. DNA copying creates variations that help species survive changing environments.",
        notesHtml: `
<h2>1. Modes of Asexual Reproduction</h2>
<ul><li><strong>Binary fission:</strong> <em>Amoeba, Leishmania</em> (multiple fission: <em>Plasmodium</em>).</li><li><strong>Budding:</strong> <em>Hydra, Yeast</em>. <strong>Fragmentation:</strong> <em>Spirogyra</em>. <strong>Regeneration:</strong> <em>Planaria</em>.</li><li><strong>Spore formation:</strong> <em>Rhizopus</em> (bread mould). <strong>Vegetative propagation:</strong> Rose, sugarcane, Bryophyllum leaves.</li></ul>
<h2>2. Sexual Reproduction in Flowering Plants</h2>
<p><strong>Stamen</strong> (anther + filament) produces pollen; <strong>Pistil/Carpel</strong> (stigma, style, ovary) holds ovules. <strong>Pollination</strong> (self or cross) → Pollen tube grows → Fertilisation → Ovule becomes <strong>seed</strong>, Ovary becomes <strong>fruit</strong>.</p>
<h2>3. Human Reproduction &amp; Placenta</h2>
<p>Fertilisation occurs in the <strong>oviduct (fallopian tube)</strong>; embryo implants in the <strong>uterus</strong> and receives O₂/nutrients via the disc-like <strong>placenta</strong>. If unfertilised, uterine lining sheds (menstruation).</p>`.trim(),
        practiceHtml: `<ol><li><strong>(2M)</strong> Why is DNA copying important in reproduction?</li><li><strong>(2M)</strong> Distinguish between self-pollination and cross-pollination.</li><li><strong>(3M)</strong> Explain the role of placenta in human pregnancy.</li></ol>`,
        revisionHtml: `<ul><li><strong>Seed ← Ovule</strong>; <strong>Fruit ← Ovary</strong>.</li><li><strong>Site of fertilisation in humans:</strong> Oviduct (fallopian tube).</li></ul>`,
        quizTitle: "Ch 7: Reproduction — Quiz",
        questions: [
          { id: "q1", prompt: "After fertilisation in flowers, the ovary develops into a:", options: ["Seed", "Fruit", "Pollen", "Sepal"], correctIndex: 1 },
          { id: "q2", prompt: "Budding is seen in:", options: ["Amoeba", "Hydra", "Planaria", "Plasmodium"], correctIndex: 1 },
        ],
      },
    ],
  },
  {
    number: 8,
    name: "Heredity",
    topics: [
      {
        number: "8.1",
        slug: "sci-ch8-heredity",
        title: "Mendel's Laws, Monohybrid/Dihybrid Ratios & Sex Determination",
        pct: 0,
        keywords: ["Dominant", "Recessive", "Genotype", "Phenotype", "Monohybrid 3:1", "Dihybrid 9:3:3:1", "XX / XY"],
        learningObjective: "Explain Mendel's pea experiments (3:1 and 9:3:3:1 ratios) and sex determination in humans.",
        teacherExplanation: "Gregor Mendel used garden pea (Pisum sativum) plants to discover dominant/recessive inheritance. Human sex is determined by the father's sperm (X or Y).",
        notesHtml: `
<h2>1. Mendel's Pea Crosses (NCERT &amp; KSEEB)</h2>
<ul><li><strong>Monohybrid Cross (TT × tt):</strong> F₁ all tall (Tt). F₂ phenotypic ratio = <strong>3 : 1</strong> (Tall : Dwarf); genotypic ratio = <strong>1 : 2 : 1</strong> (TT : Tt : tt).</li><li><strong>Dihybrid Cross (RRYY × rryy):</strong> F₂ phenotypic ratio = <strong>9 : 3 : 3 : 1</strong> (independent assortment of traits).</li></ul>
<h2>2. Sex Determination in Humans</h2>
<p>Humans have <strong>23 pairs</strong> of chromosomes (22 pairs autosomes + 1 pair sex chromosomes). Mother has <strong>XX</strong>; father has <strong>XY</strong>. Egg (X) + Sperm (X) → <strong>Girl (XX)</strong>; Egg (X) + Sperm (Y) → <strong>Boy (XY)</strong> (50% chance each).</p>`.trim(),
        practiceHtml: `<ol><li><strong>(2M)</strong> Why did Mendel choose garden pea plants?</li><li><strong>(3M)</strong> State the F₂ phenotypic and genotypic ratios of a monohybrid cross with a Punnett square.</li><li><strong>(2M)</strong> Explain how sex is determined in human beings.</li></ol>`,
        revisionHtml: `<ul><li><strong>Monohybrid F₂:</strong> Phenotype <strong>3:1</strong>, Genotype <strong>1:2:1</strong>.</li><li><strong>Dihybrid F₂:</strong> <strong>9:3:3:1</strong>.</li></ul>`,
        quizTitle: "Ch 8: Heredity — Quiz",
        questions: [
          { id: "q1", prompt: "What is the F₂ phenotypic ratio of Mendel's dihybrid cross?", options: ["3:1", "1:2:1", "9:3:3:1", "2:1"], correctIndex: 2 },
          { id: "q2", prompt: "A zygote inheriting X from mother and Y from father develops into a:", options: ["Girl", "Boy", "Identical twin", "Carrier"], correctIndex: 1 },
        ],
      },
    ],
  },
  {
    number: 9,
    name: "Light – Reflection and Refraction",
    topics: [
      {
        number: "9.1",
        slug: "sci-ch9-light-reflection-refraction",
        title: "Mirror & Lens Formulas, Magnification & Refractive Index",
        pct: 0,
        keywords: ["Concave Mirror", "Convex Mirror", "Snell's Law", "Refractive Index", "Mirror Formula", "Lens Formula", "Power of Lens", "Dioptre"],
        learningObjective: "Apply mirror/lens formulas, sign convention, Snell's law, and lens power (Dioptre) to solve CBSE/KSEEB numericals.",
        teacherExplanation: "Laws of reflection apply to all mirrors; Snell's law (sin i / sin r = constant n) governs refraction. Convex lens converges rays (positive f); concave lens diverges rays (negative f).",
        notesHtml: `
<h2>1. Core Formulas (Guaranteed Numericals!)</h2>
<ul>
  <li><strong>Focal length &amp; Radius:</strong> <code>f = R / 2</code></li>
  <li><strong>Mirror Formula:</strong> <code>1/v + 1/u = 1/f</code> &nbsp;|&nbsp; Magnification <code>m = −v/u = h'/h</code></li>
  <li><strong>Lens Formula:</strong> <code>1/v − 1/u = 1/f</code> &nbsp;|&nbsp; Magnification <code>m = v/u = h'/h</code></li>
  <li><strong>Refractive Index:</strong> <code>n = c / v</code> (speed of light in vacuum <code>3×10⁸ m/s</code>).</li>
  <li><strong>Power of Lens:</strong> <code>P = 1 / f (in metres)</code>; SI unit = <strong>Dioptre (D)</strong>.</li>
</ul>
<h2>2. Key Mirror &amp; Lens Uses</h2>
<ul><li><strong>Concave mirror:</strong> Dentist mirror, shaving mirror, torch/headlight reflectors, solar furnaces.</li><li><strong>Convex mirror:</strong> Vehicle <strong>rear-view mirror</strong> (always gives erect, diminished image with wider field of view).</li></ul>`.trim(),
        practiceHtml: `<ol><li><strong>(2M)</strong> Why is a convex mirror used as a rear-view mirror in vehicles?</li><li><strong>(2M)</strong> Define 1 Dioptre of power of a lens.</li><li><strong>(3M)</strong> An object is placed 20 cm in front of a concave mirror of focal length 15 cm. Find image distance and nature.</li></ol>`,
        revisionHtml: `<ul><li><strong>Mirror:</strong> <code>1/v + 1/u = 1/f</code> (<code>+</code> sign).</li><li><strong>Lens:</strong> <code>1/v − 1/u = 1/f</code> (<code>−</code> sign).</li><li><strong>f = −15, u = −20:</strong> <code>1/v = −1/15 + 1/20 = −1/60</code> → <strong>v = −60 cm</strong> (real, inverted, enlarged).</li></ul>`,
        quizTitle: "Ch 9: Light — Quiz",
        questions: [
          { id: "q1", prompt: "SI unit of power of a lens is:", options: ["Watt", "Dioptre", "Metre", "Ohm"], correctIndex: 1 },
          { id: "q2", prompt: "Which mirror is used as a rear-view mirror in vehicles?", options: ["Plane", "Concave", "Convex", "Cylindrical"], correctIndex: 2 },
        ],
      },
    ],
  },
  {
    number: 10,
    name: "The Human Eye and the Colourful World",
    topics: [
      {
        number: "10.1",
        slug: "sci-ch10-human-eye",
        title: "Eye Defects (Myopia/Hypermetropia), Prism Dispersion & Scattering",
        pct: 0,
        keywords: ["Myopia", "Hypermetropia", "Presbyopia", "Concave Lens", "Convex Lens", "Dispersion", "VIBGYOR", "Tyndall Effect"],
        learningObjective: "Diagnose myopia, hypermetropia, and presbyopia with corrective lenses; explain prism dispersion, twinkling of stars, and blue sky.",
        teacherExplanation: "Eye defects happen when images form in front of or behind the retina. Atmospheric refraction explains twinkling stars; scattering explains blue skies and reddish sunrises.",
        notesHtml: `
<h2>1. Defects of Vision &amp; Corrections (Guaranteed 3-Mark!)</h2>
<table><thead><tr><th>Defect</th><th>Problem</th><th>Image Forms</th><th>Corrective Lens</th></tr></thead>
<tbody>
<tr><td><strong>Myopia</strong> (Near-sightedness)</td><td>Cannot see distant objects</td><td>In front of retina</td><td><strong>Concave lens</strong></td></tr>
<tr><td><strong>Hypermetropia</strong> (Far-sightedness)</td><td>Cannot see nearby objects</td><td>Behind retina</td><td><strong>Convex lens</strong></td></tr>
<tr><td><strong>Presbyopia</strong> (Old age)</td><td>Loss of accommodation</td><td>Weak ciliary muscles</td><td><strong>Bifocal lens</strong></td></tr>
</tbody></table>
<h2>2. Optical Phenomena</h2>
<ul><li><strong>Dispersion (Prism):</strong> White light splits into <strong>VIBGYOR</strong>; violet bends <em>most</em>, red bends <em>least</em>.</li><li><strong>Twinkling of stars:</strong> Caused by <em>atmospheric refraction</em> of starlight (planets don't twinkle — extended source!).</li><li><strong>Blue sky:</strong> Shorter blue wavelength scatters much more than red by fine air molecules (Tyndall/Rayleigh scattering).</li></ul>`.trim(),
        practiceHtml: `<ol><li><strong>(2M)</strong> Why do stars twinkle while planets do not?</li><li><strong>(2M)</strong> Why does the sky appear dark to astronauts in space?</li><li><strong>(3M)</strong> Explain myopia and hypermetropia with their corrective lenses.</li></ol>`,
        revisionHtml: `<ul><li><strong>Myopia → Concave</strong>; <strong>Hypermetropia → Convex</strong>.</li><li><strong>Astronauts:</strong> No atmosphere in space → no scattering of light → sky looks black.</li></ul>`,
        quizTitle: "Ch 10: Human Eye — Quiz",
        questions: [
          { id: "q1", prompt: "Myopia is corrected using which lens?", options: ["Convex", "Concave", "Plane", "Cylindrical"], correctIndex: 1 },
          { id: "q2", prompt: "Which colour bends MOST when passing through a glass prism?", options: ["Red", "Yellow", "Green", "Violet"], correctIndex: 3 },
        ],
      },
    ],
  },
  {
    number: 11,
    name: "Electricity",
    topics: [
      {
        number: "11.1",
        slug: "sci-ch11-electricity",
        title: "Ohm's Law, Series/Parallel Resistors, Power & Joule's Heating",
        pct: 0,
        keywords: ["Ohm's Law", "V = IR", "Resistivity", "Series", "Parallel", "Joule's Law", "Electric Power", "kWh"],
        learningObjective: "Apply Ohm's law, calculate equivalent resistance in series and parallel, and solve Joule's heating & electrical energy (kWh) problems.",
        teacherExplanation: "Current I = Q/t (Ampere), Potential V = W/Q (Volt), and Ohm's law states V = IR at constant temperature.",
        notesHtml: `
<h2>1. Master Formula Sheet (CBSE &amp; KSEEB!)</h2>
<ul>
  <li><strong>Current:</strong> <code>I = Q / t</code> (A) &nbsp;|&nbsp; <strong>Voltage:</strong> <code>V = W / Q</code> (V)</li>
  <li><strong>Ohm's Law:</strong> <code>V = I × R</code> &nbsp;|&nbsp; <strong>Resistance:</strong> <code>R = ρ (L / A)</code> (ρ = resistivity, Ω·m)</li>
  <li><strong>Series:</strong> <code>Rₛ = R₁ + R₂ + R₃</code> (same current I)</li>
  <li><strong>Parallel:</strong> <code>1/Rₚ = 1/R₁ + 1/R₂ + 1/R₃</code> (same voltage V; used in domestic wiring!)</li>
  <li><strong>Joule's Law of Heating:</strong> <code>H = I² R t</code></li>
  <li><strong>Power:</strong> <code>P = V I = I² R = V² / R</code> &nbsp;|&nbsp; <strong>1 kWh (1 Unit) = 3.6 × 10⁶ J</strong></li>
</ul>
<h2>2. Do You Know?</h2>
<p><strong>Tungsten</strong> is used for bulb filaments (melting point ~3380°C) filled with nitrogen/argon. <strong>Nichrome</strong> alloy is used in electric irons/heaters (high resistivity, does not oxidise easily).</p>`.trim(),
        practiceHtml: `<ol><li><strong>(1M)</strong> Define 1 kWh in Joules.</li><li><strong>(2M)</strong> Why are household appliances connected in parallel?</li><li><strong>(3M)</strong> Two resistors of 6 Ω and 3 Ω are connected in parallel to a 12 V battery. Find equivalent resistance and total current.</li></ol>`,
        revisionHtml: `<ul><li><strong>6 Ω ∥ 3 Ω:</strong> <code>Rₚ = (6×3)/(6+3) = 2 Ω</code> → <code>I = V/R = 12/2 = 6 A</code>.</li><li><strong>1 kWh = 3.6 × 10⁶ J</strong>.</li></ul>`,
        quizTitle: "Ch 11: Electricity — Quiz",
        questions: [
          { id: "q1", prompt: "1 kWh is equal to:", options: ["3.6 × 10⁵ J", "3.6 × 10⁶ J", "3600 J", "1000 J"], correctIndex: 1 },
          { id: "q2", prompt: "Equivalent resistance of two 4 Ω resistors in parallel is:", options: ["8 Ω", "4 Ω", "2 Ω", "1 Ω"], correctIndex: 2 },
        ],
      },
    ],
  },
  {
    number: 12,
    name: "Magnetic Effects of Electric Current",
    topics: [
      {
        number: "12.1",
        slug: "sci-ch12-magnetic-effects",
        title: "Magnetic Field Lines, Solenoid, Fleming's Left-Hand Rule & Domestic Circuits",
        pct: 0,
        keywords: ["Right-Hand Thumb Rule", "Solenoid", "Electromagnet", "Fleming's Left-Hand Rule", "Fuse", "Earth Wire", "Short Circuit"],
        learningObjective: "Sketch magnetic field lines, state Right-Hand Thumb & Fleming's Left-Hand rules, and explain domestic fuse/earthing safety.",
        teacherExplanation: "A current-carrying wire generates a circular magnetic field. Placed inside another magnetic field, it experiences a force given by Fleming's Left-Hand Rule.",
        notesHtml: `
<h2>1. Magnetic Field Lines &amp; Rules</h2>
<ul><li>Field lines go <strong>North → South outside</strong> the magnet (South → North inside), form closed loops, and <strong>never intersect</strong>.</li><li><strong>Right-Hand Thumb Rule:</strong> Thumb = current direction; curled fingers = magnetic field direction.</li><li><strong>Solenoid:</strong> Coil of many circular turns; acts like a bar magnet with uniform field inside (soft iron core → <em>electromagnet</em>).</li><li><strong>Fleming's Left-Hand Rule:</strong> <em>Thumb</em> = Force (Motion), <em>Forefinger</em> = Magnetic Field, <em>Middle finger</em> = Current.</li></ul>
<h2>2. Domestic Electric Circuits Safety</h2>
<ul><li><strong>Live wire:</strong> Red/Brown (220 V). <strong>Neutral:</strong> Black/Blue. <strong>Earth wire:</strong> Green (prevents electric shock!).</li><li><strong>Fuse:</strong> Connected in <em>series</em> with live wire; low melting point melts during overload or short circuit.</li></ul>`.trim(),
        practiceHtml: `<ol><li><strong>(2M)</strong> Why do two magnetic field lines never intersect each other?</li><li><strong>(2M)</strong> State Fleming's Left-Hand Rule.</li><li><strong>(3M)</strong> Explain the role of the earth wire and fuse in domestic circuits.</li></ol>`,
        revisionHtml: `<ul><li><strong>Never intersect:</strong> At a point of intersection, a compass would have to point in two directions simultaneously — impossible!</li><li><strong>India AC supply:</strong> 220 V, 50 Hz.</li></ul>`,
        quizTitle: "Ch 12: Magnetic Effects — Quiz",
        questions: [
          { id: "q1", prompt: "In Fleming's Left-Hand Rule, the thumb represents:", options: ["Current", "Magnetic field", "Force / Motion", "Resistance"], correctIndex: 2 },
          { id: "q2", prompt: "Which wire protects users from electric shock in metallic appliances?", options: ["Live", "Neutral", "Earth", "Fuse"], correctIndex: 2 },
        ],
      },
    ],
  },
  {
    number: 13,
    name: "Our Environment",
    topics: [
      {
        number: "13.1",
        slug: "sci-ch13-our-environment",
        title: "Ecosystems, 10% Law, Biological Magnification & Ozone Layer",
        pct: 0,
        keywords: ["Food Chain", "Trophic Level", "10% Law", "Biological Magnification", "Ozone", "CFCs", "Biodegradable"],
        learningObjective: "Calculate energy transfer using the 10% law, explain biological magnification, and describe ozone depletion by CFCs.",
        teacherExplanation: "Energy flows unidirectionally through trophic levels, with only 10% transferred to each higher level. Non-biodegradable pesticides accumulate up the food chain.",
        notesHtml: `
<h2>1. Food Chains &amp; 10% Law (Lindeman)</h2>
<p>Producers (Plants) → Primary Consumers (Herbivores) → Secondary → Tertiary. Only <strong>10% of energy</strong> passes to the next trophic level (e.g., 10,000 J → 1,000 J → 100 J → 10 J), so food chains rarely exceed 3–4 levels.</p>
<h2>2. Biological Magnification &amp; Ozone Layer</h2>
<ul><li><strong>Biological magnification:</strong> Concentration of harmful non-biodegradable chemicals (like DDT) increases at each higher trophic level (maximum in humans!).</li><li><strong>Ozone (<code>O₃</code>):</strong> Protects Earth from harmful <strong>UV radiation</strong> (skin cancer, cataracts). Depleted by <strong>CFCs</strong> (refrigerants/aerosols) → Montreal Protocol (1987).</li></ul>`.trim(),
        practiceHtml: `<ol><li><strong>(2M)</strong> If producers have 20,000 J of energy, how much reaches the tertiary consumer?</li><li><strong>(2M)</strong> What is biological magnification?</li><li><strong>(2M)</strong> How is ozone formed and why is its depletion dangerous?</li></ol>`,
        revisionHtml: `<ul><li><strong>20,000 J → 2,000 J → 200 J → 20 J</strong> (divide by 10 each step).</li><li><strong>Ozone equation:</strong> <code>O₂ —(UV)→ O + O</code>; <code>O + O₂ → O₃</code>.</li></ul>`,
        quizTitle: "Ch 13: Our Environment — Quiz",
        questions: [
          { id: "q1", prompt: "Only what percent of energy passes to the next trophic level?", options: ["1%", "10%", "50%", "90%"], correctIndex: 1 },
          { id: "q2", prompt: "Ozone depletion is mainly caused by:", options: ["CO₂", "CFCs", "O₂", "N₂"], correctIndex: 1 },
        ],
      },
    ],
  },
];
