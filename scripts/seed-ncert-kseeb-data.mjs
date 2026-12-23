/**
 * Authentic Class 10 NCERT (CBSE) + KSEEB/KSEAB (Karnataka SSLC)
 * structured curriculum notes, textbook activities, "Do You Know?" facts,
 * exam-oriented Q&A (1/2/3/4-mark), practice worksheets, revision points, and quizzes.
 *
 * Used by local demo seeding so Learn, Topic Notes, Practice, Quizzes, and AI Doubt Solver
 * all have rich real curriculum material across Science, Maths, English, Social Studies & Kannada.
 */

export const NCERT_KSEEB_SUBJECTS = [
  {
    name: "Science",
    sortOrder: 1,
    chapterNumber: 6,
    chapterName: "Life Processes (NCERT / KSEEB Ch 6)",
    topics: [
      {
        number: "6.1",
        slug: "6-1-nutrition",
        title: "Autotrophic & Heterotrophic Nutrition",
        pct: 100,
        keywords: ["Autotrophic", "Heterotrophic", "Saprophytic", "Parasitic", "Holozoic", "Peristalsis", "Villi", "Bile", "Pepsin", "Trypsin", "Lipase", "HCl"],
        learningObjective:
          "Distinguish autotrophic and heterotrophic nutrition, describe nutrition in Amoeba, and explain human digestion with digestive glands, enzymes, and absorption in the small intestine (NCERT Class 10 Ch 6 & KSEEB SSLC).",
        teacherExplanation:
          "Life processes are the basic maintenance functions performed by living organisms—nutrition, respiration, transportation, and excretion. Nutrition is the process of taking in food and utilizing it for energy, growth, and repair. Organisms follow either autotrophic nutrition (green plants and some bacteria make organic food from CO2 and H2O) or heterotrophic nutrition (holozoic, saprophytic, or parasitic).",
        notesHtml: `
<h2>1. Modes of Nutrition (NCERT &amp; KSEEB)</h2>
<ul>
  <li><strong>Autotrophic Nutrition:</strong> Organisms synthesize their own organic food (glucose) from simple inorganic raw materials like carbon dioxide (CO<sub>2</sub>) and water (H<sub>2</sub>O) in the presence of sunlight and chlorophyll. <em>Examples:</em> Green plants, cyanobacteria (blue-green algae).</li>
  <li><strong>Heterotrophic Nutrition:</strong> Organisms depend directly or indirectly on autotrophs for food:
    <ul>
      <li><strong>Holozoic:</strong> Ingest solid/liquid food and digest internally (Humans, <em>Amoeba</em>, cow).</li>
      <li><strong>Saprophytic:</strong> Break down food outside the body and absorb it (Fungi: bread mould, yeast, mushroom).</li>
      <li><strong>Parasitic:</strong> Derive nutrition from a living host without killing it (<em>Cuscuta</em>/amarbel, ticks, lice, leeches, tapeworms).</li>
    </ul>
  </li>
</ul>

<h2>2. Nutrition in <em>Amoeba</em> (5-Step Holozoic Sequence)</h2>
<ol>
  <li><strong>Ingestion:</strong> Temporary finger-like extensions called <em>pseudopodia</em> fuse around the food particle to form a food vacuole.</li>
  <li><strong>Digestion:</strong> Complex food breaks into simpler soluble molecules inside the food vacuole using digestive enzymes.</li>
  <li><strong>Absorption:</strong> Digested food diffuses into the cytoplasm.</li>
  <li><strong>Assimilation:</strong> Absorbed nutrients are used for energy, growth, and cell repair.</li>
  <li><strong>Egestion:</strong> Undigested waste moves to the cell surface and is expelled out.</li>
</ol>
<p><em>Note (KSEEB/NCERT):</em> In <em>Paramoecium</em>, the cell has a definite shape and food is moved to a specific spot by the beating of hair-like <strong>cilia</strong> covering the entire body.</p>

<h2>3. Human Alimentary Canal &amp; Digestive Enzymes</h2>
<table>
  <thead>
    <tr><th>Organ / Gland</th><th>Secretion</th><th>Active Enzyme / Substance</th><th>Function</th></tr>
  </thead>
  <tbody>
    <tr><td>Mouth (Salivary gland)</td><td>Saliva</td><td>Salivary amylase (Ptyalin)</td><td>Breaks complex starch into simple sugars (maltose).</td></tr>
    <tr><td>Stomach (Gastric glands)</td><td>Gastric juice</td><td>HCl, Pepsin, Mucus</td><td>HCl creates acidic medium &amp; kills germs; Pepsin digests proteins; Mucus protects stomach lining.</td></tr>
    <tr><td>Liver (via Gall bladder)</td><td>Bile juice</td><td>Bile salts (no enzymes)</td><td>Makes food alkaline for pancreatic enzymes; <strong>emulsifies large fat globules</strong> into smaller ones.</td></tr>
    <tr><td>Pancreas</td><td>Pancreatic juice</td><td>Trypsin, Lipase</td><td>Trypsin digests proteins; Lipase breaks down emulsified fats.</td></tr>
    <tr><td>Small Intestine</td><td>Intestinal juice</td><td>Intestinal enzymes</td><td>Converts proteins → amino acids, carbohydrates → glucose, fats → fatty acids &amp; glycerol.</td></tr>
  </tbody>
</table>

<h3>Absorption via Villi &amp; Peristalsis</h3>
<ul>
  <li><strong>Peristaltic movement:</strong> Rhythmic contraction and relaxation of muscles lining the oesophagus and digestive tract that pushes food forward.</li>
  <li><strong>Villi:</strong> Millions of finger-like projections on the inner wall of the small intestine that <em>greatly increase surface area</em> for absorption and are richly supplied with blood vessels.</li>
  <li><strong>Large intestine:</strong> Absorbs excess water from unabsorbed food; solid waste exits via the anus regulated by the anal sphincter.</li>
</ul>

<h2>4. NCERT Activity 6.3 — Action of Saliva on Starch</h2>
<p><strong>Aim:</strong> To show that saliva breaks down starch into sugar.<br/>
<strong>Procedure:</strong> Take two test tubes A and B with 1 mL of 1% starch solution each. Add 1 mL saliva to tube A only. Wait 20–30 minutes, then add a few drops of dilute iodine solution to both.<br/>
<strong>Observation:</strong> Tube A shows <em>no blue-black colour</em> (starch digested), while Tube B turns <em>blue-black</em> (starch present).<br/>
<strong>Conclusion:</strong> Salivary amylase present in saliva digests starch into simple sugars.</p>

<h2>5. Do You Know? (NCERT / KSEEB)</h2>
<ul>
  <li><strong>Dental Caries (Tooth Decay):</strong> Bacteria act on sugars to produce acids that soften/demineralize enamel. If plaque covers teeth, saliva cannot reach the tooth surface to neutralize acid.</li>
  <li><strong>Small Intestine Length:</strong> Herbivores (like cows) have a <em>longer</em> small intestine to digest cellulose; carnivores (like tigers) have a <em>shorter</em> small intestine because meat is easier to digest.</li>
  <li><strong>Sphincter Muscles:</strong> Exit of food from the stomach into the small intestine is controlled in small amounts by the <em>pyloric sphincter</em>.</li>
</ul>

<h2>6. Points to Remember</h2>
<ul>
  <li>Bile juice contains <strong>no enzymes</strong>, yet is essential for fat digestion via emulsification.</li>
  <li>The small intestine is the <strong>site of complete digestion</strong> of carbohydrates, proteins, and fats.</li>
  <li>Pepsin works only in an <strong>acidic medium</strong> (pH ~1.5–2) provided by HCl; trypsin works in an <strong>alkaline medium</strong> provided by bile.</li>
</ul>
        `.trim(),
        practiceHtml: `
<h3>Exam Point of View — CBSE &amp; KSEEB/SSLC Practice Questions</h3>
<ol>
  <li><strong>(1 Mark · KSEEB SSLC)</strong> Name the enzyme present in saliva and state the substrate it acts on.</li>
  <li><strong>(1 Mark · NCERT)</strong> Which part of the alimentary canal receives bile juice from the liver?</li>
  <li><strong>(2 Marks · CBSE)</strong> Why do herbivores have a longer small intestine than carnivores?</li>
  <li><strong>(2 Marks · KSEEB)</strong> What is the role of hydrochloric acid (HCl) and mucus in our stomach?</li>
  <li><strong>(3 Marks · CBSE/SSLC)</strong> Explain the role of (a) Bile juice, (b) Pancreatic trypsin, and (c) Villi in human digestion.</li>
  <li><strong>(3 Marks · KSEEB)</strong> Describe the process of nutrition in <em>Amoeba</em> with neat labeled stages.</li>
</ol>
        `.trim(),
        revisionHtml: `
<h3>Rapid Revision — Key Model Answers (CBSE/SSLC)</h3>
<ul>
  <li><strong>HCl in stomach:</strong> (1) Creates an acidic medium so the inactive pepsinogen becomes active <em>pepsin</em> for protein digestion. (2) Kills harmful bacteria entering with food.</li>
  <li><strong>Role of Villi:</strong> Increases inner surface area for absorption; rich network of blood capillaries transports absorbed nutrients directly to every body cell for energy, tissue building, and repair.</li>
  <li><strong>Emulsification of fats:</strong> Breakdown of large fat globules into tiny droplets by bile salts so lipase can digest them efficiently.</li>
  <li><strong>Why starch turns blue-black with iodine:</strong> Unbroken starch reacts with iodine to form a blue-black complex; once salivary amylase converts starch to sugar, the colour disappears.</li>
</ul>
        `.trim(),
        quizTitle: "Nutrition — NCERT & KSEEB Checkpoint",
        questions: [
          { id: "q1", prompt: "Which enzyme in human saliva breaks down starch into simple sugars?", options: ["Pepsin", "Salivary amylase", "Trypsin", "Lipase"], correctIndex: 1 },
          { id: "q2", prompt: "Bile juice helps in fat digestion primarily by:", options: ["Digesting fat into amino acids", "Producing acidic medium in duodenum", "Emulsifying large fat globules into smaller ones", "Converting starch into maltose"], correctIndex: 2 },
          { id: "q3", prompt: "Which organ is the site of complete digestion of carbohydrates, proteins, and fats?", options: ["Stomach", "Small intestine", "Large intestine", "Oesophagus"], correctIndex: 1 },
          { id: "q4", prompt: "Why is the small intestine longer in herbivores than in carnivores?", options: ["To store extra water", "To allow complete digestion of cellulose", "To absorb fats faster", "To neutralize stomach HCl"], correctIndex: 1 },
        ],
      },
      {
        number: "6.2",
        slug: "6-2-photosynthesis",
        title: "Photosynthesis & Light Reactions",
        pct: 65,
        keywords: ["Photosynthesis", "Chlorophyll", "Chloroplast", "Thylakoid", "Stroma", "Stomata", "Guard cells", "ATP", "NADPH", "Starch", "Glycogen"],
        learningObjective:
          "State the balanced chemical equation of photosynthesis, explain the three events, describe stomatal opening/closing, and verify starch/CO2/light requirements via NCERT Activities 6.1 and 6.2.",
        teacherExplanation:
          "Photosynthesis converts solar energy into chemical energy stored as carbohydrates (glucose) in green plants. Excess glucose is stored as starch (just as animals store excess glucose as glycogen). Light-dependent reactions occur in thylakoids (grana) producing ATP & NADPH, while light-independent carbon fixation (Calvin cycle) takes place in the stroma.",
        notesHtml: `
<h2>1. Balanced Chemical Equation (NCERT &amp; KSEEB)</h2>
<p style="font-size:1.05em;"><strong>6CO<sub>2</sub> + 12H<sub>2</sub>O &mdash;(Chlorophyll / Sunlight)&rarr; C<sub>6</sub>H<sub>12</sub>O<sub>6</sub> + 6O<sub>2</sub> + 6H<sub>2</sub>O</strong></p>
<p><em>(Short form often written in SSLC exams: 6CO<sub>2</sub> + 6H<sub>2</sub>O &rarr; C<sub>6</sub>H<sub>12</sub>O<sub>6</sub> + 6O<sub>2</sub>)</em></p>

<h2>2. Three Essential Events of Photosynthesis</h2>
<ol>
  <li><strong>Absorption of light energy</strong> by the green pigment <em>chlorophyll</em> inside chloroplasts.</li>
  <li><strong>Conversion of light energy to chemical energy</strong> and splitting of water molecules (<em>photolysis</em>) into hydrogen and oxygen (O<sub>2</sub> is released as a byproduct).</li>
  <li><strong>Reduction of carbon dioxide (CO<sub>2</sub>)</strong> to carbohydrates (glucose, C<sub>6</sub>H<sub>12</sub>O<sub>6</sub>) using ATP and NADPH.</li>
</ol>
<p><strong>Exam Tip (NCERT):</strong> These steps need <em>not</em> occur immediately one after the other! For example, <strong>desert plants</strong> take up CO<sub>2</sub> at night, prepare an intermediate, and act upon it using solar energy absorbed during the day.</p>

<h2>3. Structure of Chloroplast &amp; Leaf Cross-Section</h2>
<ul>
  <li><strong>Thylakoids / Grana:</strong> Site of <em>light-dependent reactions</em> (photolysis of water, O<sub>2</sub> release, synthesis of ATP &amp; NADPH).</li>
  <li><strong>Stroma:</strong> Fluid matrix where the <em>Calvin cycle (light-independent reaction)</em> reduces CO<sub>2</sub> to glucose.</li>
  <li><strong>Stomata:</strong> Tiny pores on the leaf surface surrounded by bean-shaped <strong>guard cells</strong>:
    <ul>
      <li>When water flows <em>into</em> guard cells, they swell and curve &rarr; stomatal pore <strong>opens</strong> (CO<sub>2</sub> enters, O<sub>2</sub> &amp; water vapour exit).</li>
      <li>When guard cells <em>shrink</em> (lose water) &rarr; stomatal pore <strong>closes</strong> to prevent excess water loss (transpiration).</li>
    </ul>
  </li>
</ul>

<h2>4. Key NCERT / KSEEB Textbook Activities</h2>
<h3>Activity 6.1 — Chlorophyll is Necessary for Photosynthesis</h3>
<p><strong>Setup:</strong> Take a potted plant with variegated leaves (<em>money plant / croton</em>). Destarch it in a dark room for 3 days, then keep it in sunlight for 6 hours. Boil a leaf in water, then heat in alcohol in a water bath to decolourize it, and dip in dilute iodine.<br/>
<strong>Observation:</strong> Only the green portions turn <strong>blue-black</strong>; white/pale patches remain brown.<br/>
<strong>Conclusion:</strong> Starch is formed only in regions containing chlorophyll.</p>

<h3>Activity 6.2 — Carbon Dioxide (CO<sub>2</sub>) is Necessary</h3>
<p><strong>Setup:</strong> Place two destarched potted plants under separate bell jars A and B. Keep a watch-glass containing <strong>potassium hydroxide (KOH)</strong> inside Jar A to absorb CO<sub>2</sub>. Seal both jars with Vaseline and keep in sunlight for 2 hours. Test leaves from both for starch.<br/>
<strong>Observation:</strong> Leaf from Jar A (with KOH) shows <em>no starch</em>; leaf from Jar B turns <em>blue-black</em>.<br/>
<strong>Conclusion:</strong> Without CO<sub>2</sub>, photosynthesis cannot occur.</p>

<h2>5. Do You Know?</h2>
<ul>
  <li>Plants require other raw materials from soil besides water: <strong>nitrogen</strong> (for proteins), <strong>phosphorus</strong>, <strong>iron</strong>, and <strong>magnesium</strong> (core element of chlorophyll).</li>
  <li>In humans and animals, excess glucose is stored as <strong>glycogen</strong>; in plants, it is stored as <strong>starch</strong>.</li>
  <li>Chlorophyll absorbs mainly <strong>red and blue</strong> wavelengths of sunlight and reflects <strong>green</strong> light, making leaves look green.</li>
</ul>

<h2>6. Points to Remember</h2>
<ul>
  <li>Oxygen released during photosynthesis comes from the splitting of <strong>water (H<sub>2</sub>O)</strong>, not CO<sub>2</sub>.</li>
  <li>Guard cells close stomata when CO<sub>2</sub> is not needed for photosynthesis to conserve water.</li>
  <li>In board exams, always draw and label: <em>upper epidermis, waxy cuticle, mesophyll/chloroplasts, lower epidermis, guard cells, stomatal pore</em>.</li>
</ul>
        `.trim(),
        practiceHtml: `
<h3>Exam Point of View — CBSE &amp; KSEEB/SSLC Practice Questions</h3>
<ol>
  <li><strong>(1 Mark · KSEEB)</strong> Where do light-dependent reactions take place inside the chloroplast?</li>
  <li><strong>(1 Mark · CBSE)</strong> Why is potassium hydroxide (KOH) used in Activity 6.2?</li>
  <li><strong>(2 Marks · NCERT)</strong> How do desert plants perform photosynthesis without losing excess water during the day?</li>
  <li><strong>(2 Marks · KSEEB)</strong> How do guard cells regulate the opening and closing of stomatal pores?</li>
  <li><strong>(3 Marks · CBSE/SSLC)</strong> List the three events that occur during photosynthesis and write the balanced chemical equation.</li>
  <li><strong>(4 Marks · KSEEB SSLC)</strong> Draw a neat labeled diagram of open and closed stomata and explain their dual role in gas exchange and transpiration.</li>
</ol>
        `.trim(),
        revisionHtml: `
<h3>Rapid Revision — Model Answers</h3>
<ul>
  <li><strong>Why alcohol is heated in a water bath (Activity 6.1):</strong> Alcohol is highly flammable; direct flame can ignite it safely avoiding fire hazards.</li>
  <li><strong>Storage forms of glucose:</strong> Plants &rarr; <strong>Starch</strong>; Animals &rarr; <strong>Glycogen</strong>.</li>
  <li><strong>Three events:</strong> (1) Light absorption by chlorophyll, (2) Light &rarr; chemical energy + photolysis of H<sub>2</sub>O, (3) Reduction of CO<sub>2</sub> to carbohydrates.</li>
  <li><strong>Nitrogen uptake:</strong> Absorbed from soil as inorganic <em>nitrates or nitrites</em> (or organic compounds prepared by nitrogen-fixing bacteria like <em>Rhizobium</em>).</li>
</ul>
        `.trim(),
        quizTitle: "Photosynthesis — NCERT & KSEEB Checkpoint",
        questions: [
          { id: "q1", prompt: "Where do the light-dependent reactions occur inside the chloroplast?", options: ["Stroma", "Thylakoid membranes", "Cell wall", "Cytoplasm"], correctIndex: 1 },
          { id: "q2", prompt: "In NCERT Activity 6.2, potassium hydroxide (KOH) is placed inside the bell jar to:", options: ["Supply extra oxygen", "Absorb carbon dioxide", "Provide chlorophyll", "Prevent evaporation"], correctIndex: 1 },
          { id: "q3", prompt: "Excess carbohydrates in green plants are stored in the form of:", options: ["Glycogen", "Starch", "Cellulose", "Protein"], correctIndex: 1 },
          { id: "q4", prompt: "The oxygen released during photosynthesis comes directly from:", options: ["Carbon dioxide", "Glucose", "Splitting of water (H2O)", "Chlorophyll breakdown"], correctIndex: 2 },
        ],
      },
      {
        number: "6.3",
        slug: "6-3-respiration",
        title: "Cellular Respiration in Plants & Animals",
        pct: 0,
        keywords: ["Respiration", "Glycolysis", "Pyruvate", "Mitochondria", "ATP", "Lactic acid", "Ethanol", "Alveoli", "Haemoglobin", "Diaphragm"],
        learningObjective:
          "Compare aerobic and anaerobic respiration pathways (including yeast and muscle cramps), explain human respiratory anatomy and alveoli, and analyze lime-water CO2 experiments (NCERT/KSEEB).",
        teacherExplanation:
          "All pathways begin in the cytoplasm where 6-carbon glucose breaks down into 3-carbon pyruvate (glycolysis). Further breakdown depends on oxygen availability: yeast converts pyruvate to ethanol + CO2, oxygen-starved muscle cells convert it to lactic acid (causing cramps), and mitochondria break it completely into CO2 + H2O + high ATP in the presence of oxygen.",
        notesHtml: `
<h2>1. Three Pathways of Glucose Breakdown (Most Asked in CBSE &amp; KSEEB!)</h2>
<p>First step (common to all, occurs in <strong>cytoplasm</strong>): Glucose (6-C) &rarr; <strong>Pyruvate (3-C) + Energy</strong></p>
<table>
  <thead>
    <tr><th>Pathway</th><th>Condition</th><th>Site</th><th>End Products</th><th>Energy Yield</th></tr>
  </thead>
  <tbody>
    <tr><td><strong>Yeast Fermentation</strong></td><td>Absence of O<sub>2</sub> (Anaerobic)</td><td>Cytoplasm</td><td>Ethanol (2-C) + CO<sub>2</sub> + Energy</td><td>Low (2 ATP)</td></tr>
    <tr><td><strong>Human Muscle Cells</strong></td><td>Lack of O<sub>2</sub></td><td>Cytoplasm</td><td>Lactic acid (3-C) + Energy (causes cramps)</td><td>Low (2 ATP)</td></tr>
    <tr><td><strong>Aerobic Respiration</strong></td><td>Presence of O<sub>2</sub></td><td>Mitochondria</td><td>CO<sub>2</sub> + H<sub>2</sub>O + Energy</td><td>High (38 ATP)</td></tr>
  </tbody>
</table>

<h2>2. ATP — Energy Currency of the Cell</h2>
<p><strong>ATP (Adenosine Triphosphate)</strong> is synthesized from ADP and inorganic phosphate (P<sub>i</sub>) using energy released during respiration:<br/>
<strong>ADP + P<sub>i</sub> &rarr; ATP</strong><br/>
When broken down into ADP + P<sub>i</sub> with water, each terminal phosphate linkage releases roughly <strong>30.5 kJ/mol</strong> of energy to power muscle contraction, protein synthesis, and nerve impulses.</p>

<h2>3. Human Respiratory System &amp; Alveoli</h2>
<ul>
  <li><strong>Nostrils &rarr; Nasal passage:</strong> Lined with fine hairs and mucus to filter dust and warm incoming air.</li>
  <li><strong>Trachea (Windpipe):</strong> Supported by <strong>C-shaped rings of cartilage</strong> so the air passage <em>does not collapse</em> when there is less air.</li>
  <li><strong>Lungs &amp; Alveoli:</strong> Bronchi divide into bronchioles ending in balloon-like <strong>alveoli</strong> with ultra-thin walls and dense blood capillaries for rapid exchange of O<sub>2</sub> and CO<sub>2</sub>.</li>
  <li><strong>Residual volume:</strong> Lungs always keep a residual volume of air so there is sufficient time for O<sub>2</sub> absorption and CO<sub>2</sub> release between breaths.</li>
  <li><strong>Haemoglobin:</strong> Respiratory pigment in RBCs with high affinity for oxygen; transports O<sub>2</sub> to all body tissues while CO<sub>2</sub> travels mostly dissolved in plasma.</li>
</ul>

<h2>4. NCERT Activity 6.4 — Exhaled Air Contains More CO<sub>2</sub></h2>
<p>Blow exhaled air into freshly prepared <strong>lime water [Ca(OH)<sub>2</sub>]</strong> in a test tube and pump atmospheric air into another. Lime water turns <strong>milky rapidly</strong> with exhaled air due to formation of insoluble calcium carbonate (CaCO<sub>3</sub>), proving exhaled air contains much higher CO<sub>2</sub>.</p>

<h2>5. Do You Know?</h2>
<ul>
  <li><strong>Aquatic organisms</strong> breathe much <em>faster</em> than terrestrial ones because the amount of dissolved oxygen in water is fairly low compared to atmospheric air.</li>
  <li>During vigorous sprinting, muscle cells switch to anaerobic breakdown producing <strong>lactic acid</strong>, which causes sudden muscle cramps.</li>
  <li>If the alveolar surface were spread flat, it would cover roughly <strong>80 m<sup>2</sup></strong> inside a pair of human lungs!</li>
</ul>
        `.trim(),
        practiceHtml: `
<h3>Exam Point of View — CBSE &amp; KSEEB/SSLC Practice Questions</h3>
<ol>
  <li><strong>(1 Mark · KSEEB)</strong> Why is the trachea supported by rings of cartilage?</li>
  <li><strong>(2 Marks · CBSE)</strong> Why is the rate of breathing in aquatic organisms much faster than in terrestrial organisms?</li>
  <li><strong>(2 Marks · KSEEB)</strong> Differentiate between aerobic and anaerobic respiration (any two points).</li>
  <li><strong>(3 Marks · NCERT/SSLC)</strong> Explain the three different pathways of breakdown of glucose in various organisms.</li>
  <li><strong>(3 Marks · CBSE)</strong> How are the alveoli designed in human lungs to maximize the exchange of gases?</li>
</ol>
        `.trim(),
        revisionHtml: `
<h3>Rapid Revision — Model Answers</h3>
<ul>
  <li><strong>Cartilage rings:</strong> Prevent the trachea from collapsing when air pressure drops during inhalation.</li>
  <li><strong>Alveoli design:</strong> (1) Balloon-like shape increases total surface area (~80 m²), (2) Thin single-cell walls enable quick diffusion, (3) Rich capillary network maintains a steep concentration gradient.</li>
  <li><strong>Cramps cause:</strong> Build-up of <strong>lactic acid (3-carbon molecule)</strong> in muscle cells during sudden vigorous exercise under oxygen deficit.</li>
</ul>
        `.trim(),
        quizTitle: "Respiration — NCERT & KSEEB Checkpoint",
        questions: [
          { id: "q1", prompt: "In all living organisms, glucose (6-C) is first broken down into pyruvate (3-C) in the:", options: ["Mitochondria", "Cytoplasm", "Chloroplast", "Nucleus"], correctIndex: 1 },
          { id: "q2", prompt: "Which molecule accumulates in human muscle cells during sudden lack of oxygen causing cramps?", options: ["Ethanol", "Acetic acid", "Lactic acid", "Citric acid"], correctIndex: 2 },
          { id: "q3", prompt: "Rings of cartilage in the trachea ensure that:", options: ["Food does not enter lungs", "The air-passage does not collapse", "CO2 is converted to O2", "Blood is oxygenated faster"], correctIndex: 1 },
          { id: "q4", prompt: "Hydrolysis of one terminal phosphate linkage in ATP releases approximately:", options: ["3.5 kJ/mol", "30.5 kJ/mol", "305 kJ/mol", "10.2 kJ/mol"], correctIndex: 1 },
        ],
      },
    ],
  },
  {
    name: "Mathematics",
    sortOrder: 2,
    chapterNumber: 4,
    chapterName: "Quadratic Equations (NCERT Ch 4 / KSEEB Ch 10)",
    topics: [
      {
        number: "4.1",
        slug: "4-1-factorisation",
        title: "Solving by Factorisation",
        pct: 100,
        keywords: ["Quadratic Equation", "Standard Form", "Degree 2", "Roots", "Zeroes", "Factorisation", "Splitting the middle term"],
        learningObjective:
          "Identify quadratic equations in standard form ax² + bx + c = 0 (a ≠ 0), formulate quadratic equations from real-life word problems, and solve them by splitting the middle term.",
        teacherExplanation:
          "Any equation that can be written as ax² + bx + c = 0 where a, b, c are real numbers and a ≠ 0 is a quadratic equation. Factorisation converts the quadratic into two linear factors (px + q)(rx + s) = 0, then applies the zero-product property.",
        notesHtml: `
<h2>1. Standard Form of a Quadratic Equation</h2>
<p style="font-size:1.05em;"><strong>ax<sup>2</sup> + bx + c = 0</strong> &nbsp; (where <em>a, b, c</em> &isin; &Ropf; and <strong>a &ne; 0</strong>)</p>
<ul>
  <li>Degree of the equation is always <strong>2</strong>.</li>
  <li>A quadratic equation can have <strong>at most two real roots</strong> (solutions).</li>
  <li><em>Common Exam Trap:</em> Always expand and simplify both sides before deciding whether an equation is quadratic! For example, <code>x² + 2x = x² - 5</code> cancels <code>x²</code>, so it is <strong>linear</strong>, not quadratic.</li>
</ul>

<h2>2. Method: Splitting the Middle Term (Factorisation)</h2>
<ol>
  <li>Rewrite the equation in standard form <code>ax² + bx + c = 0</code>.</li>
  <li>Find two numbers <code>p</code> and <code>q</code> such that:
    <ul><li><strong>Sum:</strong> <code>p + q = b</code></li><li><strong>Product:</strong> <code>p × q = a × c</code></li></ul>
  </li>
  <li>Split <code>bx</code> as <code>px + qx</code> and factor by grouping.</li>
  <li>Equate each linear factor to zero to find both roots.</li>
</ol>

<h3>Worked Example 1 (NCERT &amp; KSEEB SSLC)</h3>
<p>Solve: <code>2x² − 5x + 3 = 0</code><br/>
Product <code>a × c = 2 × 3 = 6</code>; Sum <code>b = −5</code> &rarr; numbers are <code>−2</code> and <code>−3</code>.<br/>
<code>2x² − 2x − 3x + 3 = 0</code><br/>
<code>2x(x − 1) − 3(x − 1) = 0</code><br/>
<code>(2x − 3)(x − 1) = 0</code><br/>
Therefore, <strong>x = 3/2</strong> or <strong>x = 1</strong>.</p>

<h3>Worked Example 2 (SSLC Word Problem Pattern)</h3>
<p>Find two consecutive positive integers whose product is <code>306</code>.<br/>
Let the integers be <code>x</code> and <code>x + 1</code> &rarr; <code>x(x + 1) = 306</code> &rarr; <code>x² + x − 306 = 0</code>.<br/>
Splitting: <code>18 × (−17) = −306</code> and <code>18 − 17 = 1</code>.<br/>
<code>(x + 18)(x − 17) = 0</code> &rarr; Since integers are positive, <strong>x = 17</strong>. Integers are <strong>17 and 18</strong>.</p>

<h2>3. Do You Know? (NCERT Historical Note)</h2>
<p>Ancient Indian mathematician <strong>Brahmagupta</strong> (CE 628) gave an explicit rule to solve quadratic equations, and <strong>Sridharacharya</strong> (CE 1025) derived the celebrated quadratic formula using completing the square.</p>

<h2>4. Points to Remember</h2>
<ul>
  <li>In word problems (age, speed, length, integers), <strong>reject negative roots</strong> when the quantity cannot be negative.</li>
  <li>Always verify roots by substituting back into the original equation.</li>
</ul>
        `.trim(),
        practiceHtml: `
<h3>Exam Point of View — CBSE &amp; KSEEB/SSLC Practice Questions</h3>
<ol>
  <li><strong>(1 Mark · KSEEB)</strong> Write the standard form of a quadratic equation and state the condition on <em>a</em>.</li>
  <li><strong>(2 Marks · CBSE)</strong> Solve by factorisation: <code>x² − 3x − 10 = 0</code>.</li>
  <li><strong>(2 Marks · KSEEB)</strong> Solve by factorisation: <code>√2 x² + 7x + 5√2 = 0</code>.</li>
  <li><strong>(3 Marks · CBSE/SSLC)</strong> Find two numbers whose sum is 27 and product is 182.</li>
  <li><strong>(3 Marks · NCERT)</strong> The altitude of a right triangle is 7 cm less than its base. If the hypotenuse is 13 cm, find the other two sides.</li>
</ol>
        `.trim(),
        revisionHtml: `
<h3>Rapid Revision — Model Answers</h3>
<ul>
  <li><code>x² − 3x − 10 = 0</code> &rarr; <code>(x − 5)(x + 2) = 0</code> &rarr; <strong>x = 5, −2</strong>.</li>
  <li><code>√2x² + 7x + 5√2 = 0</code> &rarr; Product <code>√2 × 5√2 = 10</code>, split 7 as <code>2 + 5</code> &rarr; <code>(x + √2)(√2x + 5) = 0</code> &rarr; <strong>x = −√2, −5/√2</strong>.</li>
  <li><strong>Right triangle:</strong> Base <code>x</code>, altitude <code>x − 7</code>. By Pythagoras: <code>x² + (x − 7)² = 13²</code> &rarr; <code>x² − 7x − 60 = 0</code> &rarr; <code>x = 12</code>. Sides: <strong>12 cm and 5 cm</strong>.</li>
</ul>
        `.trim(),
        quizTitle: "Factorisation — NCERT & KSEEB Checkpoint",
        questions: [
          { id: "q1", prompt: "What are the roots of x² − 5x + 6 = 0?", options: ["2 and 3", "1 and 6", "−2 and −3", "2 and −3"], correctIndex: 0 },
          { id: "q2", prompt: "For ax² + bx + c = 0 to be a quadratic equation, which condition must hold?", options: ["b ≠ 0", "c ≠ 0", "a ≠ 0", "a = 0"], correctIndex: 2 },
          { id: "q3", prompt: "How many roots can a quadratic equation have at most?", options: ["1", "2", "3", "Infinite"], correctIndex: 1 },
          { id: "q4", prompt: "Which of the following reduces to a linear (NOT quadratic) equation?", options: ["x(x+1) = 8", "(x−2)² + 1 = 2x", "x² + 3x + 1 = (x−2)²", "2x² = 18"], correctIndex: 2 },
        ],
      },
      {
        number: "4.2",
        slug: "4-2-quadratic-formula",
        title: "The Quadratic Formula & Discriminant",
        pct: 40,
        keywords: ["Quadratic Formula", "Discriminant", "Nature of Roots", "Distinct real roots", "Equal roots", "No real roots", "Sridharacharya"],
        learningObjective:
          "Apply the quadratic formula to solve any quadratic equation and use the discriminant D = b² − 4ac to determine the nature of roots and solve unknown-parameter (k) problems.",
        teacherExplanation:
          "The quadratic formula x = (−b ± √(b² − 4ac)) / 2a works even when splitting the middle term is difficult or gives irrational roots. The expression inside the square root, D = b² − 4ac, is called the discriminant and completely predicts the nature of roots.",
        notesHtml: `
<h2>1. The Quadratic Formula (Sridharacharya Rule)</h2>
<p style="font-size:1.1em;"><strong>x = (&minus;b &plusmn; &radic;(b<sup>2</sup> &minus; 4ac)) / (2a)</strong> &nbsp; provided <code>b² − 4ac ≥ 0</code></p>

<h2>2. Discriminant &amp; Nature of Roots (Guaranteed 2/3-Mark Question!)</h2>
<p>The discriminant is <strong>D = b<sup>2</sup> &minus; 4ac</strong>:</p>
<table>
  <thead>
    <tr><th>Condition on D</th><th>Nature of Roots</th><th>Graph Behaviour (Parabola)</th></tr>
  </thead>
  <tbody>
    <tr><td><strong>D &gt; 0</strong> (<code>b² − 4ac &gt; 0</code>)</td><td>Two <strong>distinct real roots</strong></td><td>Crosses the x-axis at 2 points.</td></tr>
    <tr><td><strong>D = 0</strong> (<code>b² − 4ac = 0</code>)</td><td>Two <strong>equal (coincident) real roots</strong> (<code>x = −b / 2a</code>)</td><td>Touches the x-axis at exactly 1 point.</td></tr>
    <tr><td><strong>D &lt; 0</strong> (<code>b² − 4ac &lt; 0</code>)</td><td><strong>No real roots</strong> (imaginary)</td><td>Never touches the x-axis.</td></tr>
  </tbody>
</table>

<h3>Worked Example — Finding <em>k</em> for Equal Roots (Classic KSEEB &amp; CBSE Question)</h3>
<p>Find the value of <code>k</code> so that <code>kx(x − 2) + 6 = 0</code> has two equal real roots.<br/>
Expand: <code>kx² − 2kx + 6 = 0</code> &rArr; <code>a = k, b = −2k, c = 6</code>.<br/>
For equal roots, <code>D = 0</code> &rArr; <code>(−2k)² − 4(k)(6) = 0</code><br/>
<code>4k² − 24k = 0</code> &rArr; <code>4k(k − 6) = 0</code><br/>
Reject <code>k = 0</code> (since <code>a ≠ 0</code>). Therefore, <strong>k = 6</strong>.</p>

<h2>3. Do You Know?</h2>
<p>The word <em>quadratic</em> comes from the Latin word <em>quadratus</em> meaning <strong>"square"</strong> — because the highest power is <code>x²</code> (the area of a square).</p>

<h2>4. Points to Remember</h2>
<ul>
  <li>If <code>D = 0</code>, the repeated root is immediately <strong><code>−b / 2a</code></strong>.</li>
  <li>If a question asks for <em>"real roots"</em> (not strictly distinct), use <strong><code>D ≥ 0</code></strong>.</li>
  <li>Always check sign of <code>b</code> when substituting into <code>−b</code> (e.g., if <code>b = −7</code>, then <code>−b = +7</code>).</li>
</ul>
        `.trim(),
        practiceHtml: `
<h3>Exam Point of View — CBSE &amp; KSEEB/SSLC Practice Questions</h3>
<ol>
  <li><strong>(1 Mark · KSEEB)</strong> Write the formula for the discriminant of a quadratic equation.</li>
  <li><strong>(2 Marks · CBSE)</strong> Find the discriminant and state the nature of roots of <code>2x² − 4x + 3 = 0</code>.</li>
  <li><strong>(2 Marks · KSEEB)</strong> Find the value of <em>k</em> if <code>2x² + kx + 3 = 0</code> has two equal roots.</li>
  <li><strong>(3 Marks · CBSE/SSLC)</strong> Solve using the quadratic formula: <code>x² + 4x − 5 = 0</code> and <code>3x² − 5x + 2 = 0</code>.</li>
  <li><strong>(4 Marks · NCERT)</strong> A motor boat whose speed in still water is 18 km/h takes 1 hour more to go 24 km upstream than downstream. Find the speed of the stream.</li>
</ol>
        `.trim(),
        revisionHtml: `
<h3>Rapid Revision — Model Answers</h3>
<ul>
  <li><code>2x² − 4x + 3 = 0</code> &rarr; <code>D = (−4)² − 4(2)(3) = 16 − 24 = −8 &lt; 0</code> &rarr; <strong>No real roots</strong>.</li>
  <li><code>2x² + kx + 3 = 0</code> equal roots &rarr; <code>k² − 24 = 0</code> &rarr; <strong>k = ±2√6</strong>.</li>
  <li><strong>Motor boat upstream/downstream:</strong> <code>24/(18 − x) − 24/(18 + x) = 1</code> &rarr; <code>x² + 48x − 324 = 0</code> &rarr; <code>(x + 54)(x − 6) = 0</code> &rarr; Stream speed = <strong>6 km/h</strong>.</li>
</ul>
        `.trim(),
        quizTitle: "Quadratic Formula & Discriminant Quiz",
        questions: [
          { id: "q1", prompt: "If the discriminant D = b² − 4ac is equal to 0, the quadratic equation has:", options: ["Two distinct real roots", "Two equal real roots", "No real roots", "Three roots"], correctIndex: 1 },
          { id: "q2", prompt: "What is the discriminant of 2x² − 4x + 3 = 0?", options: ["8", "0", "−8", "40"], correctIndex: 2 },
          { id: "q3", prompt: "For kx² − 6x + 1 = 0 to have equal real roots, k must equal:", options: ["3", "6", "9", "−9"], correctIndex: 2 },
          { id: "q4", prompt: "When D > 0, the graph of y = ax² + bx + c touches/cuts the x-axis at:", options: ["0 points", "1 point", "2 distinct points", "3 points"], correctIndex: 2 },
        ],
      },
      {
        number: "6.1",
        slug: "6-1-triangles-types",
        title: "Triangles: Classification by Sides & Angles",
        pct: 0,
        keywords: ["Equilateral", "Isosceles", "Scalene", "Acute triangle", "Right triangle", "Obtuse triangle", "Hypotenuse", "Angle Sum 180°", "Exterior Angle"],
        learningObjective:
          "Classify triangles completely based on sides (6.1.1 Equilateral, 6.1.2 Isosceles, 6.1.3 Scalene) and angles (6.1.4 Acute, 6.1.5 Right, 6.1.6 Obtuse), verify Angle Sum Property (180°), and solve textbook exercises.",
        teacherExplanation:
          "A triangle is a closed plane figure bounded by three line segments, having 3 sides, 3 vertices, and 3 interior angles. Every triangle can be classified in TWO ways: (A) By lengths of sides — Equilateral, Isosceles, Scalene; (B) By measures of angles — Acute-angled, Right-angled, Obtuse-angled.",
        notesHtml: `
<h2>6.1 Classification of Triangles (NCERT &amp; KSEEB)</h2>
<p>A triangle (<strong>&triangle;ABC</strong>) has 3 sides (<em>AB, BC, CA</em>), 3 vertices (<em>A, B, C</em>), and 3 interior angles whose sum is always <strong>180°</strong>.</p>

<h3>6.1.1 — By Sides: Complete Comparison Table</h3>
<table>
  <thead>
    <tr><th>Type</th><th>Side Condition</th><th>Angle Property</th><th>Example</th></tr>
  </thead>
  <tbody>
    <tr><td><strong>6.1.1 Equilateral Triangle</strong></td><td>All 3 sides equal (<code>a = b = c</code>)</td><td>All 3 angles equal = <strong>60° each</strong></td><td>Sides 5 cm, 5 cm, 5 cm</td></tr>
    <tr><td><strong>6.1.2 Isosceles Triangle</strong></td><td>Any 2 sides equal (<code>a = b ≠ c</code>)</td><td>Angles opposite equal sides are <strong>equal</strong></td><td>Sides 7 cm, 7 cm, 4 cm</td></tr>
    <tr><td><strong>6.1.3 Scalene Triangle</strong></td><td>All 3 sides unequal (<code>a ≠ b ≠ c</code>)</td><td>All 3 angles are <strong>different</strong></td><td>Sides 3 cm, 4 cm, 6 cm</td></tr>
  </tbody>
</table>

<h3>6.1.2 — By Angles: Complete Comparison Table</h3>
<table>
  <thead>
    <tr><th>Type</th><th>Angle Condition</th><th>Key Property / Formula</th><th>Example Angles</th></tr>
  </thead>
  <tbody>
    <tr><td><strong>6.1.4 Acute-Angled Triangle</strong></td><td>All 3 angles <strong>&lt; 90°</strong></td><td>All corners are sharp</td><td>50°, 60°, 70°</td></tr>
    <tr><td><strong>6.1.5 Right-Angled Triangle</strong></td><td>Exactly 1 angle <strong>= 90°</strong></td><td>Pythagoras: <code>a² + b² = c²</code> (c = hypotenuse)</td><td>90°, 60°, 30°</td></tr>
    <tr><td><strong>6.1.6 Obtuse-Angled Triangle</strong></td><td>Exactly 1 angle <strong>&gt; 90°</strong></td><td>Other two angles must be acute</td><td>120°, 35°, 25°</td></tr>
  </tbody>
</table>

<h2>6.1.3 Essential Textbook Properties</h2>
<ul>
  <li><strong>Angle Sum Property:</strong> In any triangle, <code>∠A + ∠B + ∠C = 180°</code>.</li>
  <li><strong>Exterior Angle Property:</strong> An exterior angle equals the sum of its two interior opposite angles.</li>
  <li><strong>Triangle Inequality Theorem:</strong> The sum of the lengths of any two sides of a triangle is always <em>greater than</em> the third side (<code>a + b &gt; c</code>).</li>
</ul>

<h2>Textbook Activity — Proving Angle Sum = 180°</h2>
<p><strong>Aim:</strong> Verify experimentally that the sum of interior angles of a triangle is 180°.<br/>
<strong>Procedure:</strong> Cut out any paper triangle (acute, right, or obtuse). Colour all three corners, tear them off carefully, and place their vertices side-by-side along a straight ruler line.<br/>
<strong>Observation:</strong> All three angles fit together to form a perfect <strong>straight angle (180°)</strong>!<br/>
<strong>Conclusion:</strong> For every triangle, <code>∠A + ∠B + ∠C = 180°</code>.</p>

<h2>Do You Know?</h2>
<ul>
  <li>Can a triangle have <strong>two right angles</strong>? No! Because <code>90° + 90° = 180°</code> leaves <code>0°</code> for the third angle.</li>
  <li>An <strong>Isosceles Right Triangle</strong> has angles <strong>90° – 45° – 45°</strong> (like the geometry box set-square!).</li>
  <li>All equilateral triangles are always <strong>similar</strong> to each other regardless of size.</li>
</ul>
        `.trim(),
        practiceHtml: `
<h3>NCERT &amp; KSEEB Textbook Exercise Questions</h3>
<ol>
  <li><strong>(1 Mark · KSEEB)</strong> Classify a triangle with sides 6 cm, 6 cm, and 10 cm.</li>
  <li><strong>(1 Mark · CBSE)</strong> If one angle of a triangle is 90° and the other two are equal, find each equal angle and name the triangle.</li>
  <li><strong>(2 Marks · NCERT)</strong> Can a triangle be formed with sides 3 cm, 4 cm, and 8 cm? Give reason.</li>
  <li><strong>(2 Marks · KSEEB)</strong> In &triangle;ABC, ∠A = 40° and ∠B = 75°. Find ∠C and classify the triangle by angles.</li>
  <li><strong>(3 Marks · CBSE/SSLC)</strong> The angles of a triangle are in the ratio 2 : 3 : 4. Find all three angles and classify the triangle by angles.</li>
</ol>
        `.trim(),
        revisionHtml: `
<h3>Worked Exercise Solutions (Rapid Revision)</h3>
<ul>
  <li><strong>6, 6, 10 cm:</strong> Two equal sides &rarr; <strong>Isosceles triangle</strong>.</li>
  <li><strong>90° + 2x = 180°:</strong> <code>x = 45°</code> &rarr; <strong>Isosceles Right-Angled Triangle</strong>.</li>
  <li><strong>3, 4, 8 cm:</strong> Since <code>3 + 4 = 7 &lt; 8</code>, <strong>NO</strong> (fails Triangle Inequality).</li>
  <li><strong>∠A = 40°, ∠B = 75°:</strong> <code>∠C = 180° − 115° = 65°</code>. All angles &lt; 90° &rarr; <strong>Acute-angled scalene triangle</strong>.</li>
  <li><strong>Ratio 2:3:4:</strong> <code>2x + 3x + 4x = 180°</code> &rarr; <code>x = 20°</code> &rarr; Angles are <strong>40°, 60°, 80°</strong> (Acute triangle).</li>
</ul>
        `.trim(),
        quizTitle: "Triangles Classification — NCERT & KSEEB Quiz",
        questions: [
          { id: "q1", prompt: "A triangle with all three sides of different lengths is called:", options: ["Equilateral", "Isosceles", "Scalene", "Right-angled"], correctIndex: 2 },
          { id: "q2", prompt: "What is the measure of each angle in an equilateral triangle?", options: ["45°", "60°", "90°", "120°"], correctIndex: 1 },
          { id: "q3", prompt: "Which set of side lengths CANNOT form a triangle?", options: ["5, 6, 7", "3, 4, 5", "2, 3, 6", "6, 6, 10"], correctIndex: 2 },
          { id: "q4", prompt: "A triangle with angles 110°, 40°, and 30° is:", options: ["Acute", "Right", "Obtuse", "Equilateral"], correctIndex: 2 },
        ],
      },
      {
        number: "6.2",
        slug: "6-2-bpt-thales",
        title: "Similar Triangles & BPT (Thales' Theorem)",
        pct: 0,
        keywords: ["Similar Figures", "Congruent", "BPT", "Thales Theorem", "AA Similarity", "SSS Similarity", "SAS Similarity", "Scale Factor"],
        learningObjective:
          "Distinguish similar vs congruent figures, state and apply the Basic Proportionality Theorem (Theorem 6.1), its converse (Theorem 6.2), and AA/SSS/SAS similarity criteria (NCERT Ch 6 / KSEEB Ch 2).",
        teacherExplanation:
          "Two figures having the same shape (not necessarily the same size) are similar. For triangles, similarity requires corresponding angles equal AND corresponding sides in the same ratio. Thales' Theorem (BPT) is one of the highest-weightage proof questions in both CBSE Class 10 and Karnataka SSLC exams.",
        notesHtml: `
<h2>6.2.1 Similar vs. Congruent Figures</h2>
<ul>
  <li><strong>Congruent (&cong;):</strong> Same shape <em>and</em> same size.</li>
  <li><strong>Similar (~):</strong> Same shape, <em>need not</em> be same size. Every congruent pair is similar, but every similar pair need <strong>not</strong> be congruent!</li>
  <li><em>Always similar:</em> All circles, all squares, all equilateral triangles.</li>
</ul>

<h2>6.2.2 Theorem 6.1 — Basic Proportionality Theorem (Thales' Theorem)</h2>
<p><strong>Statement:</strong> If a line is drawn parallel to one side of a triangle to intersect the other two sides in distinct points, then the other two sides are divided in the <strong>same ratio</strong>.</p>
<p style="font-size:1.05em;">In &triangle;ABC, if <strong>DE &parallel; BC</strong>, then &nbsp; <strong>AD / DB = AE / EC</strong>.</p>
<p><strong>Proof Idea (4/5 Marks in CBSE &amp; KSEEB):</strong></p>
<ol>
  <li>Join <em>BE</em> and <em>CD</em>. Draw perpendiculars <em>DM &perp; AC</em> and <em>EN &perp; AB</em>.</li>
  <li><code>ar(&triangle;ADE) / ar(&triangle;BDE) = (½·AD·EN) / (½·DB·EN) = AD / DB</code>.</li>
  <li><code>ar(&triangle;ADE) / ar(&triangle;DEC) = (½·AE·DM) / (½·EC·DM) = AE / EC</code>.</li>
  <li>Since &triangle;BDE and &triangle;DEC lie on the <strong>same base DE</strong> and between the <strong>same parallels DE &parallel; BC</strong>, <code>ar(&triangle;BDE) = ar(&triangle;DEC)</code>.</li>
  <li>Therefore, <strong>AD / DB = AE / EC</strong>. Hence proved!</li>
</ol>

<h2>6.2.3 Similarity Criteria</h2>
<ul>
  <li><strong>AAA / AA Similarity (Theorem 6.3):</strong> Two angles equal &rArr; triangles are similar.</li>
  <li><strong>SSS Similarity (Theorem 6.4):</strong> All 3 corresponding side pairs proportional &rArr; similar.</li>
  <li><strong>SAS Similarity (Theorem 6.5):</strong> One included angle equal &amp; adjacent sides proportional &rArr; similar.</li>
</ul>

<h2>Do You Know?</h2>
<p>Greek mathematician <strong>Thales of Miletus</strong> (~600 BCE) used similar triangles and shadow lengths to measure the height of the Great Pyramid of Egypt without climbing it!</p>
        `.trim(),
        practiceHtml: `
<h3>NCERT Exercise 6.2 &amp; KSEEB Board Questions</h3>
<ol>
  <li><strong>(1 Mark · KSEEB)</strong> In &triangle;ABC, DE &parallel; BC. If AD = 1.5 cm, DB = 3 cm, and AE = 1 cm, find EC.</li>
  <li><strong>(2 Marks · CBSE)</strong> Are all rectangles similar? Justify with an example.</li>
  <li><strong>(3 Marks · NCERT)</strong> A vertical pole of length 6 m casts a shadow 4 m long; at the same time a tower casts a shadow 28 m long. Find the height of the tower.</li>
  <li><strong>(4/5 Marks · CBSE &amp; KSEEB Guaranteed!)</strong> State and prove the Basic Proportionality Theorem (Thales' Theorem).</li>
</ol>
        `.trim(),
        revisionHtml: `
<h3>Worked Exercise Solutions</h3>
<ul>
  <li><strong>Find EC:</strong> <code>1.5 / 3 = 1 / EC</code> &rArr; <code>EC = 2 cm</code>.</li>
  <li><strong>Rectangles:</strong> Not necessarily! All angles are 90°, but side ratios may differ (e.g., 2×4 vs 2×6).</li>
  <li><strong>Tower height:</strong> By AA similarity, <code>6 / 4 = h / 28</code> &rArr; <code>h = 42 m</code>.</li>
</ul>
        `.trim(),
        quizTitle: "Similar Triangles & BPT — Quiz",
        questions: [
          { id: "q1", prompt: "In △ABC, DE ∥ BC with AD = 2 cm, DB = 4 cm, AE = 3 cm. What is EC?", options: ["3 cm", "4 cm", "6 cm", "8 cm"], correctIndex: 2 },
          { id: "q2", prompt: "Which of the following pairs are ALWAYS similar?", options: ["Any two rectangles", "Any two triangles", "Any two equilateral triangles", "Any two rhombuses"], correctIndex: 2 },
          { id: "q3", prompt: "BPT is also famously known as:", options: ["Pythagoras Theorem", "Thales' Theorem", "Euclid's Lemma", "Hero's Formula"], correctIndex: 1 },
        ],
      },
    ],
  },
  {
    name: "English",
    sortOrder: 3,
    chapterNumber: 2,
    chapterName: "First Flight & SSLC Prose / Writing",
    topics: [
      {
        number: "2.1",
        slug: "2-1-long-walk",
        title: "Long Walk to Freedom — Key Themes",
        pct: 100,
        keywords: ["Apartheid", "Nelson Mandela", "Twin Obligations", "Courage", "Rainbow Gathering", "Freedom", "Oppressor", "Oppressed"],
        learningObjective:
          "Explain the historical significance of 10 May 1994, analyze Mandela's concepts of courage, twin obligations, and freedom, and answer extract-based CBSE/SSLC questions.",
        teacherExplanation:
          "Nelson Mandela's autobiography excerpt celebrates South Africa's first democratic, non-racial government after decades of apartheid. He teaches that courage is not the absence of fear, but the triumph over it, and that both the oppressor and the oppressed must be liberated.",
        notesHtml: `
<h2>1. Historical Context (10 May 1994)</h2>
<ul>
  <li>Inauguration took place in the lovely sandstone amphitheatre formed by the <strong>Union Buildings in Pretoria</strong>.</li>
  <li>For decades, this had been the seat of white supremacy; on 10 May, it became the site of a <strong>"rainbow gathering"</strong> of different colours and nations for South Africa's first democratic, non-racial government.</li>
  <li>Mandela was accompanied by his daughter <strong>Zenani</strong>. Mr de Klerk was sworn in as second deputy president, Thabo Mbeki as first deputy president, and Nelson Mandela as President.</li>
</ul>

<h2>2. Core Themes &amp; Quotable Ideas (CBSE &amp; KSEEB)</h2>
<ul>
  <li><strong>True Courage:</strong> <em>"Courage was not the absence of fear, but the triumph over it."</em> The brave man is not he who does not feel afraid, but he who conquers that fear.</li>
  <li><strong>Love vs. Hate:</strong> No one is born hating another person because of skin colour, background, or religion. People must <em>learn</em> to hate—and if they can learn to hate, they can be taught to love.</li>
  <li><strong>Twin Obligations:</strong> Every man has two obligations:
    <ol><li>Obligation to his <strong>family</strong> (parents, wife, children).</li><li>Obligation to his <strong>people, community, and country</strong>.</li></ol>
    Under apartheid in South Africa, it was impossible for a Black citizen to fulfil both.
  </li>
  <li><strong>Oppressor &amp; Oppressed:</strong> A man who takes away another man's freedom is a <em>prisoner of hatred</em>; he is locked behind the bars of prejudice and narrow-mindedness. Both must be liberated!</li>
</ul>

<h2>3. Do You Know?</h2>
<p><strong>Apartheid</strong> was a political system separating people according to their race. Mandela spent <strong>27 years in prison</strong> (18 of them on Robben Island) before becoming President at age 75 and winning the Nobel Peace Prize (1993).</p>

<h2>4. Points to Remember</h2>
<ul>
  <li>Two national anthems were sung symbolically: <em>Nkosi Sikelel - iAfrika</em> (by Blacks) and <em>Die Stem</em> (by Whites), showing unity and reconciliation.</li>
  <li>Mandela defines his country's greatest wealth as its <strong>people</strong>—"finer and truer than the purest diamonds".</li>
</ul>
        `.trim(),
        practiceHtml: `
<h3>Exam Point of View — CBSE &amp; KSEEB/SSLC Practice Questions</h3>
<ol>
  <li><strong>(2 Marks · CBSE)</strong> Where did the ceremonies take place? Why is 10 May considered an "autumn day" in South Africa?</li>
  <li><strong>(2 Marks · NCERT)</strong> What "twin obligations" does Mandela mention?</li>
  <li><strong>(3 Marks · CBSE/SSLC)</strong> How did Mandela's understanding of freedom change with age and experience?</li>
  <li><strong>(4 Marks · Extract/Long Answer)</strong> "Both the oppressor and the oppressed alike are robbed of their humanity." Explain with reference to the lesson.</li>
</ol>
        `.trim(),
        revisionHtml: `
<h3>Rapid Revision — Model Answer Pointers</h3>
<ul>
  <li><strong>Changing hunger for freedom:</strong> As a boy &rarr; freedom to run in fields/roast mealies; as a student &rarr; transitory freedoms (stay out at night, read); as a young man &rarr; freedom to earn/marry; finally &rarr; indivisible freedom of all his people.</li>
  <li><strong>Why autumn day:</strong> South Africa lies in the Southern Hemisphere, so May falls in autumn; symbolically it marked the end of oppression and harvest of freedom.</li>
</ul>
        `.trim(),
        quizTitle: "Long Walk to Freedom — Quiz",
        questions: [
          { id: "q1", prompt: "Where did South Africa's historic inauguration take place on 10 May 1994?", options: ["Cape Town Parliament", "Union Buildings, Pretoria", "Robben Island", "Johannesburg Stadium"], correctIndex: 1 },
          { id: "q2", prompt: "According to Mandela, what is true courage?", options: ["Never feeling fear", "Triumph over fear", "Fighting wars", "Refusing to negotiate"], correctIndex: 1 },
          { id: "q3", prompt: "Mandela describes South Africa's greatest wealth as its:", options: ["Gold mines", "Diamonds", "People", "Coastline"], correctIndex: 2 },
        ],
      },
      {
        number: "2.2",
        slug: "2-2-letter-writing",
        title: "Formal Letter Writing Practice",
        pct: 20,
        keywords: ["Formal Letter", "Sender's Address", "Salutation", "Subject Line", "Subscription", "Letter to Editor", "Complaint Letter"],
        learningObjective:
          "Master the official CBSE & KSEEB block format for formal letters (Editor, Complaint, Inquiry, Principal) with clear structure, polite tone, and marking scheme accuracy.",
        teacherExplanation:
          "Formal letters follow a strict left-aligned block format with zero indentation. Marks in both CBSE and Karnataka SSLC are split across Format, Content (3 crisp paragraphs: Purpose → Problem/Details → Action Requested), and Expression (grammar, spelling, tone).",
        notesHtml: `
<h2>1. Official Block Format (CBSE &amp; KSEEB SSLC — All Left-Aligned)</h2>
<ol>
  <li><strong>Sender's Address</strong> (2–3 lines, no comma at line ends)</li>
  <li><strong>Date</strong> (e.g., <em>15 July 2026</em> — write month in full)</li>
  <li><strong>Receiver's Address</strong> (Designation + Organization + City)</li>
  <li><strong>Subject:</strong> Short, underlined, max 6–10 words stating purpose</li>
  <li><strong>Salutation:</strong> <em>Sir / Madam,</em></li>
  <li><strong>Body (3 short paragraphs):</strong>
    <ul>
      <li><em>Para 1:</em> Introduce purpose clearly.</li>
      <li><em>Para 2:</em> Specific details, impact, or evidence.</li>
      <li><em>Para 3:</em> Polite request for action / publication.</li>
    </ul>
  </li>
  <li><strong>Complimentary Close:</strong> <em>Yours sincerely / Yours faithfully,</em> (never write <code>Your's</code>!)</li>
  <li><strong>Signature &amp; Full Name</strong> (Designation if applicable)</li>
</ol>

<h2>2. Worked Model Letter (Letter to the Editor — Exam Pattern)</h2>
<pre style="white-space:pre-wrap;font-family:inherit;background:#f8fafc;padding:12px;border-radius:10px;border:1px solid #e2e8f0;">
42, Indiranagar 2nd Stage
Bengaluru – 560038

15 July 2026

The Editor
Deccan Herald
MG Road, Bengaluru – 560001

<strong>Subject: Urgent need to improve street lighting near government school</strong>

Sir / Madam,

Through the columns of your esteemed newspaper, I wish to draw the attention of the concerned civic authorities to the non-functional street lights along 12th Main Road near our school campus.

For the past three weeks, over ten street lights have remained out of order. As evening coaching classes end around 6:30 PM, students, elderly residents, and commuters are forced to walk in near darkness, increasing the risk of accidents and safety concerns.

I request the BBMP electrical wing to inspect and repair the lights at the earliest. Publishing this concern will help bring prompt action.

Yours sincerely,
Aarav Sharma
</pre>

<h2>3. Marking Scheme &amp; Points to Remember</h2>
<ul>
  <li><strong>Format:</strong> 1 mark &nbsp;|&nbsp; <strong>Content:</strong> 2–3 marks &nbsp;|&nbsp; <strong>Expression/Grammar:</strong> 1–2 marks.</li>
  <li>Avoid contractions like <em>can't, don't, won't</em>; use full forms (<em>cannot, do not</em>).</li>
  <li>Never use <strong>"Your's"</strong> with an apostrophe — the correct spelling is <strong>Yours</strong>.</li>
</ul>
        `.trim(),
        practiceHtml: `
<h3>Exam Point of View — Writing Practice Tasks</h3>
<ol>
  <li><strong>(5 Marks · CBSE)</strong> Write a letter to the Editor highlighting the rising plastic waste problem near your local park and suggesting practical community steps.</li>
  <li><strong>(5 Marks · KSEEB SSLC)</strong> Write an official letter to the Municipal Commissioner requesting regular garbage collection in your locality.</li>
  <li><strong>(5 Marks · CBSE)</strong> Write a letter to the Principal requesting permission to organize a Science Exhibition club meet on Saturday.</li>
</ol>
        `.trim(),
        revisionHtml: `
<h3>Rapid Revision — Quick Format Checklist</h3>
<ul>
  <li>Left-aligned throughout; leave one blank line between sections.</li>
  <li>Always write the date as <strong>DD Month YYYY</strong> (not <code>15/07/26</code>).</li>
  <li>Keep the subject line concise (under 10 words) and bold/underlined.</li>
</ul>
        `.trim(),
        quizTitle: "Formal Letter Writing — Quiz",
        questions: [
          { id: "q1", prompt: "Which is the CORRECT complimentary close in a formal letter?", options: ["Your's faithfully,", "Yours faithfully,", "Your loving friend,", "Faithfully your's,"], correctIndex: 1 },
          { id: "q2", prompt: "How should the date be written in a CBSE/KSEEB formal letter?", options: ["15/07/26", "07-15-2026", "15 July 2026", "15th of Jul"], correctIndex: 2 },
          { id: "q3", prompt: "Formal letters follow which alignment?", options: ["Center aligned", "Right aligned", "Left-aligned block format", "Indented paragraph format"], correctIndex: 2 },
        ],
      },
    ],
  },
  {
    name: "Social Studies",
    sortOrder: 4,
    chapterNumber: 1,
    chapterName: "The Rise of Nationalism in Europe (NCERT / KSEEB)",
    topics: [
      {
        number: "1.1",
        slug: "1-1-french-revolution",
        title: "The French Revolution & Nation Idea",
        pct: 100,
        keywords: ["Frédéric Sorrieu", "la patrie", "le citoyen", "Napoleonic Code 1804", "Conservatism", "Treaty of Vienna 1815", "Metternich", "Zollverein"],
        learningObjective:
          "Explain how the French Revolution (1789) forged collective identity, summarize the Napoleonic Code of 1804, and evaluate the Treaty of Vienna (1815).",
        teacherExplanation:
          "The French Revolution of 1789 transferred sovereignty from the absolute monarch to a body of French citizens. Measures such as la patrie (the fatherland), le citoyen (the citizen), the tricolour flag, and uniform laws spread across Europe—first through revolutionary armies and later through Napoleon's Civil Code of 1804.",
        notesHtml: `
<h2>1. Measures Creating Collective Identity (1789 — 3/5-Mark Favourite!)</h2>
<ul>
  <li>Ideas of <strong><em>la patrie</em></strong> (the fatherland) and <strong><em>le citoyen</em></strong> (the citizen) emphasized united community enjoying equal rights.</li>
  <li>New French <strong>tricolour flag</strong> replaced the former royal standard.</li>
  <li>Estates General was renamed the <strong>National Assembly</strong> (elected by active citizens).</li>
  <li>New hymns composed, oaths taken, and martyrs commemorated.</li>
  <li>Centralized administrative system with <strong>uniform laws</strong>, abolition of internal customs duties, and uniform weights &amp; measures.</li>
  <li>Regional dialects discouraged; <strong>French</strong> spoken in Paris became the common national language.</li>
</ul>

<h2>2. The Napoleonic Code / Civil Code of 1804</h2>
<ul>
  <li>Abolished all <strong>privileges based on birth</strong>.</li>
  <li>Established <strong>equality before the law</strong> and secured the <strong>right to property</strong>.</li>
  <li>Simplified administrative divisions, abolished the feudal system, and freed peasants from serfdom and manorial dues.</li>
  <li>Removed guild restrictions in towns; improved transport and communication systems.</li>
  <li><em>Limitation:</em> Increased taxation, censorship, and forced conscription into French armies outweighed administrative freedoms in conquered territories.</li>
</ul>

<h2>3. Treaty of Vienna (1815)</h2>
<p>After Napoleon's defeat at Waterloo (1815), Britain, Russia, Prussia, and Austria met at Vienna hosted by Austrian Chancellor <strong>Duke Metternich</strong>:</p>
<ul>
  <li>The <strong>Bourbon dynasty</strong> was restored to power in France.</li>
  <li>A series of buffer states were created on French boundaries to prevent future expansion.</li>
  <li>Main objective: Undo changes brought by Napoleonic wars and restore monarchies (<em>conservatism</em>).</li>
</ul>

<h2>4. Do You Know?</h2>
<p>In 1848, French artist <strong>Frédéric Sorrieu</strong> created a famous series of four prints visualizing a utopian world of "democratic and social Republics" where shattered symbols of absolutism lie on the ground.</p>
        `.trim(),
        practiceHtml: `
<h3>Exam Point of View — CBSE &amp; KSEEB/SSLC Practice Questions</h3>
<ol>
  <li><strong>(1 Mark · KSEEB)</strong> Who hosted the Congress of Vienna in 1815?</li>
  <li><strong>(2 Marks · CBSE)</strong> Explain the meaning of <em>la patrie</em> and <em>le citoyen</em>.</li>
  <li><strong>(3 Marks · CBSE/SSLC)</strong> State the main provisions of the Napoleonic Code (Civil Code of 1804).</li>
  <li><strong>(5 Marks · NCERT)</strong> Analyze the measures and practices introduced by French revolutionaries to create a sense of collective identity.</li>
</ol>
        `.trim(),
        revisionHtml: `
<h3>Rapid Revision — Key Dates</h3>
<ul>
  <li><strong>1789:</strong> French Revolution begins.</li>
  <li><strong>1804:</strong> Napoleonic Civil Code introduced.</li>
  <li><strong>1815:</strong> Battle of Waterloo &amp; Treaty of Vienna (Metternich).</li>
  <li><strong>1834:</strong> <em>Zollverein</em> (customs union) formed at Prussia's initiative, abolishing tariff barriers.</li>
</ul>
        `.trim(),
        quizTitle: "French Revolution & Nation Idea — Quiz",
        questions: [
          { id: "q1", prompt: "Who hosted the Congress of Vienna in 1815?", options: ["Napoleon Bonaparte", "Duke Metternich", "Otto von Bismarck", "Giuseppe Mazzini"], correctIndex: 1 },
          { id: "q2", prompt: "Which Civil Code abolished privileges based on birth in 1804?", options: ["Vienna Code", "Napoleonic Code", "Frankfurt Charter", "Zollverein Act"], correctIndex: 1 },
          { id: "q3", prompt: "What does the French term 'la patrie' mean?", options: ["The king", "The fatherland", "The citizen", "The constitution"], correctIndex: 1 },
        ],
      },
      {
        number: "1.2",
        slug: "1-2-unification",
        title: "Unification of Germany and Italy",
        pct: 0,
        keywords: ["Otto von Bismarck", "Blood and Iron", "Kaiser William I", "Giuseppe Mazzini", "Count Cavour", "Garibaldi", "Victor Emmanuel II", "Young Italy"],
        learningObjective:
          "Trace the stages of German unification under Otto von Bismarck and Italian unification under Mazzini, Cavour, and Garibaldi (NCERT & KSEEB SSLC).",
        teacherExplanation:
          "Both Germany and Italy were fragmented into multiple states in the early 19th century. German unification (1871) was driven by Prussia's military diplomacy under Bismarck; Italian unification (1861) combined Mazzini's revolutionary idealism, Cavour's diplomacy, and Garibaldi's Red Shirts campaign.",
        notesHtml: `
<h2>1. Unification of Germany (1866–1871)</h2>
<ul>
  <li>After liberal middle-class attempts failed at the Frankfurt Parliament (1848), <strong>Prussia</strong> took leadership of unification.</li>
  <li>Chief Minister <strong>Otto von Bismarck</strong> was the architect of the process, using the Prussian army and bureaucracy (<em>"Blood and Iron"</em> policy).</li>
  <li>Three wars over <strong>seven years</strong> with <strong>Austria, Denmark, and France</strong> ended in Prussian victory.</li>
  <li>On <strong>18 January 1871</strong>, Prussian King <strong>William I</strong> was proclaimed German Emperor in the Hall of Mirrors at <strong>Versailles</strong>.</li>
  <li>The new state emphasized modernizing <em>currency, banking, legal, and judicial systems</em>.</li>
</ul>

<h2>2. Unification of Italy (1859–1870)</h2>
<p>In the mid-19th century, Italy was divided into <strong>7 states</strong>; only <em>Sardinia-Piedmont</em> was ruled by an Italian princely house.</p>
<table>
  <thead>
    <tr><th>Leader</th><th>Role in Unification</th></tr>
  </thead>
  <tbody>
    <tr><td><strong>Giuseppe Mazzini</strong></td><td>Formed secret society <em>Young Italy</em> (1830s); spread republican ideals (the "Soul").</td></tr>
    <tr><td><strong>Count Camillo di Cavour</strong></td><td>Chief Minister of Sardinia-Piedmont; engineered diplomatic alliance with France to defeat Austria in 1859 (the "Brain").</td></tr>
    <tr><td><strong>Giuseppe Garibaldi</strong></td><td>Led armed volunteers (<em>Red Shirts</em>) in 1860 to win support of peasants and drive out Spanish rulers from Sicily &amp; Naples (the "Sword").</td></tr>
    <tr><td><strong>Victor Emmanuel II</strong></td><td>Proclaimed King of united Italy in <strong>1861</strong>.</td></tr>
  </tbody>
</table>

<h2>3. Do You Know?</h2>
<p>Much of the Italian peasant population remained illiterate and unaware of liberal-nationalist ideology—many supporters who shouted <em>"La Talia!"</em> actually thought it was the name of Victor Emmanuel's wife!</p>
        `.trim(),
        practiceHtml: `
<h3>Exam Point of View — CBSE &amp; KSEEB/SSLC Practice Questions</h3>
<ol>
  <li><strong>(1 Mark · KSEEB)</strong> Who was proclaimed the German Emperor in 1871?</li>
  <li><strong>(2 Marks · CBSE)</strong> Name the secret society founded by Giuseppe Mazzini. What was its aim?</li>
  <li><strong>(3 Marks · CBSE/SSLC)</strong> Explain the role of Otto von Bismarck in the unification of Germany.</li>
  <li><strong>(4/5 Marks · NCERT)</strong> Briefly trace the process of Italian unification highlighting the contributions of Mazzini, Cavour, and Garibaldi.</li>
</ol>
        `.trim(),
        revisionHtml: `
<h3>Rapid Revision — Quick Comparison</h3>
<ul>
  <li><strong>Germany (1871):</strong> Prussia + Bismarck + 3 wars (Denmark, Austria, France) + Versailles &rarr; <strong>Kaiser William I</strong>.</li>
  <li><strong>Italy (1861):</strong> Sardinia-Piedmont + Mazzini + Cavour + Garibaldi (Red Shirts) &rarr; <strong>Victor Emmanuel II</strong>.</li>
</ul>
        `.trim(),
        quizTitle: "Unification of Germany & Italy — Quiz",
        questions: [
          { id: "q1", prompt: "Who was the architect of German unification?", options: ["Giuseppe Garibaldi", "Otto von Bismarck", "Count Cavour", "Duke Metternich"], correctIndex: 1 },
          { id: "q2", prompt: "Which secret society was founded by Giuseppe Mazzini?", options: ["Carbonari", "Young Italy", "Red Shirts", "Frankfurt Union"], correctIndex: 1 },
          { id: "q3", prompt: "Who was proclaimed King of united Italy in 1861?", options: ["Kaiser William I", "Victor Emmanuel II", "Louis Philippe", "Napoleon III"], correctIndex: 1 },
        ],
      },
    ],
  },
  {
    name: "Kannada",
    sortOrder: 5,
    chapterNumber: 1,
    chapterName: "ಕನ್ನಡ ವ್ಯಾಕರಣ ಮತ್ತು ಬರವಣಿಗೆ (KSEEB SSLC)",
    topics: [
      {
        number: "1.1",
        slug: "1-1-kannada-sandhi-samasa",
        title: "ಕನ್ನಡ ಸಂಧಿಗಳು ಮತ್ತು ಸಮಾಸಗಳು (Sandhi & Samasa)",
        pct: 80,
        keywords: ["ಲೋಪ ಸಂಧಿ", "ಆಗಮ ಸಂಧಿ", "ಆದೇಶ ಸಂಧಿ", "ಸವರ್ಣದೀರ್ಘ", "ಗುಣ ಸಂಧಿ", "ತತ್ಪುರುಷ ಸಮಾಸ", "ಕರ್ಮಧಾರೆಯ", "ದ್ವಿಗು", "ದ್ವಂದ್ವ"],
        learningObjective:
          "Master KSEEB/KSEAB SSLC Kannada grammar essentials: Kannada & Sanskrit Sandhis (ಲೋಪ, ಆಗಮ, ಆದೇಶ, ಸವರ್ಣದೀರ್ಘ, ಗುಣ, ವೃದ್ಧಿ, ಯಣ್) and key Samasas with accurate splitting (ವಿಗ್ರಹವಾಕ್ಯ).",
        teacherExplanation:
          "ಸಂಧಿ ಮತ್ತು ಸಮಾಸಗಳು ಕರ್ನಾಟಕ SSLC ಪರೀಕ್ಷೆಯಲ್ಲಿ ಪ್ರತಿ ವರ್ಷ ಖಚಿತವಾಗಿ ಕೇಳಲ್ಪಡುವ ವ್ಯಾಕರಣ ಭಾಗಗಳು. ಎರಡು ವರ್ಣಗಳು ಕಾಲ ವಿಳಂಬವಿಲ್ಲದೆ ಸೇರುವುದಕ್ಕೆ 'ಸಂಧಿ' ಎಂದೂ, ಎರಡು ಅಥವಾ ಹೆಚ್ಚು ಪದಗಳು ಸೇರಿ ಒಂದೇ ಪದವಾಗುವುದಕ್ಕೆ 'ಸಮಾಸ' ಎಂದೂ ಕರೆಯುವರು.",
        notesHtml: `
<h2>1. ಕನ್ನಡ ಸಂಧಿಗಳು (KSEEB SSLC Exam Guide)</h2>
<table>
  <thead>
    <tr><th>ಸಂಧಿಯ ಹೆಸರು</th><th>ನಿಯಮ (Rule)</th><th>ಉದಾಹರಣೆಗಳು (Examples)</th></tr>
  </thead>
  <tbody>
    <tr><td><strong>ಲೋಪ ಸಂಧಿ</strong></td><td>ಸ್ವರದ ಮುಂದೆ ಸ್ವರ ಬಂದಾಗ ಪೂರ್ವಪದದ ಕೊನೆಯ ಸ್ವರ ಲೋಪವಾಗುತ್ತದೆ.</td><td>ಮಾತು + ಇಲ್ಲ = ಮಾತಿಲ್ಲ; ಹಳಗನ್ನಡ: ಊರು + ಊರು = ಊರೂರು</td></tr>
    <tr><td><strong>ಆಗಮ ಸಂಧಿ</strong></td><td>ಸ್ವರದ ಮುಂದೆ ಸ್ವರ ಬಂದಾಗ 'ಯ್' (ಯಕಾರಾಗಮ) ಅಥವಾ 'ವ್' (ವಕಾರಾಗಮ) ಬರುತ್ತದೆ.</td><td>ಮನೆ + ಅನ್ನು = ಮನೆಯನ್ನು (ಯ್); ಗುರು + ಅನ್ನು = ಗುರುವನ್ನು (ವ್)</td></tr>
    <tr><td><strong>ಆದೇಶ ಸಂಧಿ</strong></td><td>ಕ, ತ, ಪ ಗಳ ಸ್ಥಾನದಲ್ಲಿ ಗ, ದ, ಬ ಗಳು ಆದೇಶವಾಗಿ ಬರುತ್ತವೆ.</td><td>ಮಳೆ + ಕಾಲ = ಮಳೆಗಾಲ; ಬೆಟ್ಟ + ತಾವರೆ = ಬೆಟ್ಟದಾವರೆ; ಕಣ್ಣು + ಪನಿ = ಕಂಬನಿ</td></tr>
  </tbody>
</table>

<h2>2. ಸಂಸ್ಕೃತ ಸ್ವರ ಸಂಧಿಗಳು</h2>
<ul>
  <li><strong>ಸವರ್ಣದೀರ್ಘ ಸಂಧಿ:</strong> ಸವರ್ಣ ಸ್ವರಗಳು ಸೇರಿ ದೀರ್ಘಸ್ವರವಾಗುತ್ತದೆ. <em>ಉದಾ:</em> ದೇವ + ಆಲಯ = ದೇವಾಲಯ; ವಿದ್ಯ + ಅರ್ಥಿ = ವಿದ್ಯಾರ್ಥಿ.</li>
  <li><strong>ಗುಣ ಸಂಧಿ:</strong> ಅ/ಆ ಮುಂದೆ ಇ/ಈ = ಏ, ಉ/ಊ = ಓ, ಋ = ಅರ್. <em>ಉದಾ:</em> ಸೂರ್ಯ + ಉದಯ = ಸೂರ್ಯೋದಯ; ದೇವ + ಇಂದ್ರ = ದೇವೇಂದ್ರ; ಮಹ + ಋಷಿ = ಮಹರ್ಷಿ.</li>
  <li><strong>ವೃದ್ಧಿ ಸಂಧಿ:</strong> ಅ/ಆ ಮುಂದೆ ಏ/ಐ = ಐ, ಓ/ಔ = ಔ. <em>ಉದಾ:</em> ಏಕ + ಏಕ = ಏಕೈಕ; ವನ + ಔಷಧ = ವನೌಷಧ.</li>
  <li><strong>ಯಣ್ ಸಂಧಿ:</strong> ಇ/ಈ → ಯ್, ಉ/ಊ → ವ್, ಋ → ರ್. <em>ಉದಾ:</em> ಅತಿ + ಅಂತ = ಅತ್ಯಂತ; ಗುರು + ಆಜ್ಞೆ = ಗುರ್ವಾಜ್ಞೆ.</li>
</ul>

<h2>3. ಪ್ರಮುಖ ಸಮಾಸಗಳು (ವಿಗ್ರಹವಾಕ್ಯ ಸಹಿತ)</h2>
<table>
  <thead>
    <tr><th>ಸಮಾಸ</th><th>ಲಕ್ಷಣ (Key Rule)</th><th>ಉದಾಹರಣೆ (Example)</th></tr>
  </thead>
  <tbody>
    <tr><td><strong>ತತ್ಪುರುಷ</strong></td><td>ಉತ್ತರ ಪದದ ಅರ್ಥ ಪ್ರಧಾನ (ವಿಭಕ್ತಿ ಪ್ರತ್ಯಯ ಲೋಪ).</td><td>ಮರದ + ಕಾಲು = ಮರಗಾಲು (ಷಷ್ಠೀ); ಬೆಟ್ಟದ + ತಾವರೆ = ಬೆಟ್ಟದಾವರೆ</td></tr>
    <tr><td><strong>ಕರ್ಮಧಾರೆಯ</strong></td><td>ವಿಶೇಷಣ-ವಿಶೇಷ್ಯ ಸಂಬಂಧ; ಉತ್ತರ ಪದ ಪ್ರಧಾನ.</td><td>ಹೊಸದಾದ + ಕನ್ನಡ = ಹೊಸಗನ್ನಡ; ಹಿರಿದಾದ + ಮರ = ಹೆಮ್ಮರ</td></tr>
    <tr><td><strong>ದ್ವಿಗು</strong></td><td>ಪೂರ್ವ ಪದ ಸಂಖ್ಯಾವಾಚಕವಾಗಿರುತ್ತದೆ.</td><td>ಮೂರು + ಗಾವುದ = ಮುಗ್ಗಾವುದ; ಪಂಚ + ವಟಿ = ಪಂಚವಟಿ</td></tr>
    <tr><td><strong>ದ್ವಂದ್ವ</strong></td><td>ಎಲ್ಲಾ ಪದಗಳ ಅರ್ಥವೂ ಪ್ರಧಾನ.</td><td>ರಾಮನೂ + ಲಕ್ಷ್ಮಣನೂ = ರಾಮಲಕ್ಷ್ಮಣರು; ಕೆರೆ + ಕಟ್ಟೆ + ಬಾವಿ = ಕೆರೆಕಟ್ಟೆಬಾವಿ</td></tr>
    <tr><td><strong>ಬಹುವ್ರೀಹಿ</strong></td><td>ಅನ್ಯಪದದ ಅರ್ಥ ಪ್ರಧಾನ.</td><td>ಮೂರು ಕಣ್ಣು ಉಳ್ಳವನು = ಮುಕ್ಕಣ್ಣ (ಶಿವ)</td></tr>
    <tr><td><strong>ಕ್ರಿಯಾ ಸಮಾಸ</strong></td><td>ಉತ್ತರ ಪದ ಕ್ರಿಯಾಪದವಾಗಿರುತ್ತದೆ.</td><td>ಕೈಯನ್ನು + ಮುಗಿ = ಕೈಮುಗಿ; ತಲೆಯನ್ನು + ತೂಗು = ತಲೆದೂಗು</td></tr>
  </tbody>
</table>

<h2>4. ನಿಮಗೆ ತಿಳಿದಿರಲಿ (Do You Know?)</h2>
<p>ಕನ್ನಡ ವ್ಯಾಕರಣದಲ್ಲಿ ಪದಗಳ ನಡುವೆ ವಿಭಕ್ತಿ ಪ್ರತ್ಯಯಗಳಿಲ್ಲದೆ ಅರ್ಥ ಸ್ಪಷ್ಟವಾಗಿರಲು <strong>ದೋಷವಿಲ್ಲದ ವಿಗ್ರಹವಾಕ್ಯ</strong> ಬರೆಯುವುದು SSLC ಪರೀಕ್ಷೆಯಲ್ಲಿ ಪೂರ್ಣ ಅಂಕ ಪಡೆಯಲು ಬಹಳ ಮುಖ್ಯ.</p>
        `.trim(),
        practiceHtml: `
<h3>SSLC ಪರೀಕ್ಷಾ ಅಭ್ಯಾಸ ಪ್ರಶ್ನೆಗಳು (KSEEB / KSEAB)</h3>
<ol>
  <li><strong>(1 Mark)</strong> ಸಂಧಿ ಬಿಡಿಸಿ ಹೆಸರಿಸಿ: <em>ಸೂರ್ಯೋದಯ, ಮನೆಯನ್ನು, ಮಳೆಗಾಲ, ಅತ್ಯಂತ</em>.</li>
  <li><strong>(2 Marks)</strong> ವಿಗ್ರಹವಾಕ್ಯ ಬರೆದು ಸಮಾಸದ ಹೆಸರು ತಿಳಿಸಿ: <em>ಹೊಸಗನ್ನಡ, ರಾಮಲಕ್ಷ್ಮಣರು, ಮುಕ್ಕಣ್ಣ, ಕೈಮುಗಿ</em>.</li>
  <li><strong>(2 Marks)</strong> ಲೋಪ ಸಂಧಿ ಮತ್ತು ಆಗಮ ಸಂಧಿಗಿರುವ ವ್ಯತ್ಯಾಸವನ್ನು ಒಂದೊಂದು ಉದಾಹರಣೆಯೊಂದಿಗೆ ಬರೆಯಿರಿ.</li>
</ol>
        `.trim(),
        revisionHtml: `
<h3>ತ್ವರಿತ ಪುನರಾವರ್ತನೆ (Quick Answers)</h3>
<ul>
  <li><strong>ಸೂರ್ಯೋದಯ:</strong> ಸೂರ್ಯ + ಉದಯ (ಗುಣ ಸಂಧಿ)</li>
  <li><strong>ಮನೆಯನ್ನು:</strong> ಮನೆ + ಅನ್ನು (ಯಕಾರಾಗಮ ಸಂಧಿ)</li>
  <li><strong>ಮಳೆಗಾಲ:</strong> ಮಳೆ + ಕಾಲ (ಆದೇಶ ಸಂಧಿ)</li>
  <li><strong>ಅತ್ಯಂತ:</strong> ಅತಿ + ಅಂತ (ಯಣ್ ಸಂಧಿ)</li>
</ul>
        `.trim(),
        quizTitle: "ಕನ್ನಡ ಸಂಧಿ ಮತ್ತು ಸಮಾಸ — SSLC Quiz",
        questions: [
          { id: "q1", prompt: "'ಸೂರ್ಯ + ಉದಯ = ಸೂರ್ಯೋದಯ' — ಇದು ಯಾವ ಸಂಧಿ?", options: ["ಸವರ್ಣದೀರ್ಘ ಸಂಧಿ", "ಗುಣ ಸಂಧಿ", "ವೃದ್ಧಿ ಸಂಧಿ", "ಯಣ್ ಸಂಧಿ"], correctIndex: 1 },
          { id: "q2", prompt: "'ಮಳೆ + ಕಾಲ = ಮಳೆಗಾಲ' — ಇದು ಯಾವ ಕನ್ನಡ ಸಂಧಿ?", options: ["ಲೋಪ ಸಂಧಿ", "ಆಗಮ ಸಂಧಿ", "ಆದೇಶ ಸಂಧಿ", "ಗುಣ ಸಂಧಿ"], correctIndex: 2 },
          { id: "q3", prompt: "'ಪಂಚವಟಿ' ಪದವು ಯಾವ ಸಮಾಸಕ್ಕೆ ಉದಾಹರಣೆ?", options: ["ದ್ವಿಗು ಸಮಾಸ", "ದ್ವಂದ್ವ ಸಮಾಸ", "ಕ್ರಿಯಾ ಸಮಾಸ", "ಅಂಶಿ ಸಮಾಸ"], correctIndex: 0 },
          { id: "q4", prompt: "'ರಾಮಲಕ್ಷ್ಮಣರು' — ಇದು ಯಾವ ಸಮಾಸ?", options: ["ತತ್ಪುರುಷ", "ಕರ್ಮಧಾರೆಯ", "ದ್ವಂದ್ವ", "ಬಹುವ್ರೀಹಿ"], correctIndex: 2 },
        ],
      },
      {
        number: "1.2",
        slug: "1-2-kannada-vibhakti-patra",
        title: "ವಿಭಕ್ತಿ ಪ್ರತ್ಯಯಗಳು ಮತ್ತು ಪತ್ರಲೇಖನ (Vibhakti & Letter)",
        pct: 0,
        keywords: ["ವಿಭಕ್ತಿ ಪ್ರತ್ಯಯ", "ಪ್ರಥಮಾ", "ದ್ವಿತೀಯಾ", "ತೃತೀಯಾ", "ಚತುರ್ಥಿ", "ಷಷ್ಠಿ", "ಸಪ್ತಮಿ", "ಪತ್ರಲೇಖನ", "ವ್ಯಾವಹಾರಿಕ ಪತ್ರ"],
        learningObjective:
          "Identify all 8 Kannada Vibhakti Pratyayas (ವಿಭಕ್ತಿ ಪ್ರತ್ಯಯಗಳು) with their Karaka meanings and master the official KSEEB SSLC ವ್ಯಾವಹಾರಿಕ (Formal) and ಖಾಸಗಿ (Personal) letter writing format.",
        teacherExplanation:
          "ನಾಮಪದಗಳ ಅರ್ಥವನ್ನು ಪೂರ್ಣಗೊಳಿಸಲು ಸೇರಿಸುವ ಪ್ರತ್ಯಯಗಳನ್ನು ವಿಭಕ್ತಿ ಪ್ರತ್ಯಯಗಳು ಎನ್ನುತ್ತಾರೆ. SSLC ಪರೀಕ್ಷೆಯಲ್ಲಿ 4/5 ಅಂಕಗಳಿಗೆ ಪತ್ರಲೇಖನ (ವ್ಯಾವಹಾರಿಕ ಅಥವಾ ಖಾಸಗಿ) ಕಡ್ಡಾಯವಾಗಿ ಕೇಳಲಾಗುತ್ತದೆ.",
        notesHtml: `
<h2>1. ಕನ್ನಡ ವಿಭಕ್ತಿ ಪ್ರತ್ಯಯಗಳ ಪಟ್ಟಿ (KSEEB SSLC Table)</h2>
<table>
  <thead>
    <tr><th>ವಿಭಕ್ತಿ</th><th>ಹೊಸಗನ್ನಡ ಪ್ರತ್ಯಯ</th><th>ಕಾರಕಾರ್ಥ</th><th>ಉದಾಹರಣೆ ('ಮನೆ')</th></tr>
  </thead>
  <tbody>
    <tr><td>ಪ್ರಥಮಾ</td><td>ಉ</td><td>ಕರ್ತೃರ್ಥ</td><td>ಮನೆಯು</td></tr>
    <tr><td>ದ್ವಿತೀಯಾ</td><td>ಅನ್ನು</td><td>ಕರ್ಮಾರ್ಥ</td><td>ಮನೆಯನ್ನು</td></tr>
    <tr><td>ತೃತೀಯಾ</td><td>ಇಂದ</td><td>ಕರಣಾರ್ಥ</td><td>ಮನೆಯಿಂದ</td></tr>
    <tr><td>ಚತುರ್ಥಿ</td><td>ಗೆ, ಇಗೆ, ಕ್ಕೆ</td><td>ಸಂಪ್ರದಾನ</td><td>ಮನೆಗೆ</td></tr>
    <tr><td>ಪಂಚಮಿ</td><td>ದೆಸೆಯಿಂದ</td><td>ಅಪಾದಾನ</td><td>ಮನೆಯ ದೆಸೆಯಿಂದ</td></tr>
    <tr><td>ಷಷ್ಠಿ</td><td>ಅ</td><td>ಸಂಬಂಧಾರ್ಥ</td><td>ಮನೆಯ</td></tr>
    <tr><td>ಸಪ್ತಮಿ</td><td>ಅಲ್ಲಿ</td><td>ಅಧಿಕರಣ</td><td>ಮನೆಯಲ್ಲಿ</td></tr>
    <tr><td>ಸಂಬೋಧನಾ</td><td>ಏ, ಆ, ಇರಾ</td><td>ಸಂಬೋಧನೆ</td><td>ಮನೆಯೇ!</td></tr>
  </tbody>
</table>

<h2>2. ವ್ಯಾವಹಾರಿಕ (Formal) ಪತ್ರಲೇಖನ ಮಾದರಿ (SSLC Format — 4/5 Marks)</h2>
<pre style="white-space:pre-wrap;font-family:inherit;background:#f8fafc;padding:12px;border-radius:10px;border:1px solid #e2e8f0;">
ಇಂದ,
ಆರವ್ ಶರ್ಮ
10ನೇ ತರಗತಿ, ಓಕ್‌ರಿಡ್ಜ್ ಪಬ್ಲಿಕ್ ಸ್ಕೂಲ್,
ಬೆಂಗಳೂರು – 560038.

ದಿನಾಂಕ: 15 ಜುಲೈ 2026

ಇವರಿಗೆ,
ಮುಖ್ಯ ಆಯುಕ್ತರು,
ಬೃಹತ್ ಬೆಂಗಳೂರು ಮಹಾನಗರ ಪಾಲಿಕೆ,
ಬೆಂಗಳೂರು.

ಮಾನ್ಯರೇ,
<strong>ವಿಷಯ: ನಮ್ಮ ಬಡಾವಣೆಯಲ್ಲಿ ಕುಡಿಯುವ ನೀರಿನ ಸಮರ್ಪಕ ಪೂರೈಕೆ ಬಗ್ಗೆ ಮನವಿ.</strong>

ಮೇಲ್ಕಂಡ ವಿಷಯಕ್ಕೆ ಸಂಬಂಧಿಸಿದಂತೆ, ನಮ್ಮ ಬಡಾವಣೆಯಲ್ಲಿ ಕಳೆದ ಹತ್ತು ದಿನಗಳಿಂದ ಕುಡಿಯುವ ನೀರು ಸರಿಯಾಗಿ ಪೂರೈಕೆಯಾಗುತ್ತಿಲ್ಲ. ಇದರಿಂದ ಶಾಲಾ ವಿದ್ಯಾರ್ಥಿಗಳು ಹಾಗೂ ಹಿರಿಯ ನಾಗರಿಕರಿಗೆ ತೀವ್ರ ತೊಂದರೆಯಾಗುತ್ತಿದೆ. ಆದ್ದರಿಂದ ತಾವು ದಯವಿಟ್ಟು ಈ ಕೂಡಲೇ ನೀರಿನ ಸಮಸ್ಯೆಯನ್ನು ಬಗೆಹರಿಸಬೇಕೆಂದು ವಿನಂತಿಸುತ್ತೇನೆ.

ವಂದನೆಗಳೊಂದಿಗೆ,
ತಮ್ಮ ವಿಶ್ವಾಸಿ,
ಆರವ್ ಶರ್ಮ
</pre>

<h2>3. ನೆನಪಿಡಿ (Exam Tips)</h2>
<ul>
  <li><strong>'ಇಂದ'</strong> ಎಂದರೆ ತೃತೀಯಾ ವಿಭಕ್ತಿ (ಸಾಧನ/ಮೂಲ); <strong>'ಅಲ್ಲಿ'</strong> ಎಂದರೆ ಸಪ್ತಮಿ ವಿಭಕ್ತಿ (ಸ್ಥಳ).</li>
  <li>ವ್ಯಾವಹಾರಿಕ ಪತ್ರದಲ್ಲಿ <strong>'ಇಂದ', 'ಇವರಿಗೆ', 'ವಿಷಯ', 'ಮಾನ್ಯರೇ', 'ತಮ್ಮ ವಿಶ್ವಾಸಿ'</strong> ಸ್ಪಷ್ಟವಾಗಿ ಇರಬೇಕು.</li>
</ul>
        `.trim(),
        practiceHtml: `
<h3>SSLC ಪರೀಕ್ಷಾ ಅಭ್ಯಾಸ ಪ್ರಶ್ನೆಗಳು</h3>
<ol>
  <li><strong>(1 Mark)</strong> 'ಬೆಂಗಳೂರಿನಲ್ಲಿ' ಮತ್ತು 'ಶಾಲೆಗೆ' ಪದಗಳಲ್ಲಿರುವ ವಿಭಕ್ತಿ ಪ್ರತ್ಯಯವನ್ನು ಹೆಸರಿಸಿ.</li>
  <li><strong>(4/5 Marks)</strong> ನಿಮ್ಮ ಶಾಲೆಯಲ್ಲಿ ಗಣರಾಜ್ಯೋತ್ಸವ ಆಚರಣೆ ಕುರಿತು ಸ್ನೇಹಿತನಿಗೆ ಒಂದು ಖಾಸಗಿ ಪತ್ರ ಬರೆಯಿರಿ.</li>
</ol>
        `.trim(),
        revisionHtml: `
<h3>ತ್ವರಿತ ಪುನರಾವರ್ತನೆ</h3>
<ul>
  <li><strong>ಬೆಂಗಳೂರಿನಲ್ಲಿ</strong> &rarr; 'ಅಲ್ಲಿ' (ಸಪ್ತಮಿ ವಿಭಕ್ತಿ)</li>
  <li><strong>ಶಾಲೆಗೆ</strong> &rarr; 'ಗೆ' (ಚತುರ್ಥಿ ವಿಭಕ್ತಿ)</li>
  <li><strong>ಲೇಖನಿಯಿಂದ</strong> &rarr; 'ಇಂದ' (ತೃತೀಯಾ ವಿಭಕ್ತಿ)</li>
</ul>
        `.trim(),
        quizTitle: "ವಿಭಕ್ತಿ ಪ್ರತ್ಯಯಗಳು — SSLC Quiz",
        questions: [
          { id: "q1", prompt: "'ಶಾಲೆಗೆ' ಪದದಲ್ಲಿರುವ ವಿಭಕ್ತಿ ಯಾವುದು?", options: ["ದ್ವಿತೀಯಾ", "ತೃತೀಯಾ", "ಚತುರ್ಥಿ", "ಸಪ್ತಮಿ"], correctIndex: 2 },
          { id: "q2", prompt: "'ಮನೆಯಲ್ಲಿ' ಪದದ ವಿಭಕ್ತಿ ಪ್ರತ್ಯಯ 'ಅಲ್ಲಿ' ಯಾವ ವಿಭಕ್ತಿ?", options: ["ಪ್ರಥಮಾ", "ಷಷ್ಠಿ", "ಸಪ್ತಮಿ", "ಪಂಚಮಿ"], correctIndex: 2 },
          { id: "q3", prompt: "ಸಂಬಂಧಾರ್ಥವನ್ನು ಸೂಚಿಸುವ ವಿಭಕ್ತಿ ಯಾವುದು?", options: ["ಷಷ್ಠಿ (ಅ)", "ತೃತೀಯಾ (ಇಂದ)", "ದ್ವಿತೀಯಾ (ಅನ್ನು)", "ಚತುರ್ಥಿ (ಗೆ)"], correctIndex: 0 },
        ],
      },
    ],
  },
];
