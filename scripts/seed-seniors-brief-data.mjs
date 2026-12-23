/**
 * Structured student-friendly Weekly Edition seed bank for Seniors Brief.
 * Covers every news desk students should follow: Top Headlines, City, District,
 * State (Karnataka), National, International, Current Affairs, Society & Culture,
 * Weather & Climate, Science, Tech, Things to Know, This Day in History & Global Affairs.
 *
 * Formatted in safe plain-text Markdown blocks (`## ` headings and `- ` lists)
 * parsed cleanly by `parseBriefBody` in `src/shared/lib/seniors-brief.ts`.
 */

export const SENIORS_BRIEF_SEED_ARTICLES = [
  {
    slug: "weekly-edition-top-headlines-roundup",
    title: "Weekly Headlines: Space Missions, Clean Energy & Board Exam Readiness",
    category: "headlines",
    summary:
      "Your 2-minute wrap-up of the week's biggest stories across India, Karnataka, science, and world affairs—curated for Class 10 students.",
    body: `## Lead Stories This Week
- India expands solar rooftop installations across government schools to cut electricity costs and encourage hands-on energy projects.
- Karnataka SSLC and CBSE schools release updated model question paper guidance focusing on competency-based and diagram questions.
- Global climate researchers report steady growth in battery storage capacity, making renewable power more reliable after sunset.

## Why Students Should Care
Understanding weekly headlines builds strong general knowledge for essays, debate clubs, Olympiads, and competitive entrance exams. Reading one brief every morning—or reviewing the weekly edition every Sunday—creates a lasting current-affairs habit.

## How Our Edition Schedule Works
- Now: Weekly Edition magazine summarizing all major desks cleanly once a week.
- Next Phase: Daily Morning Brief updates with quick 3-bullet newspaper headlines before school assembly.`,
    authorName: "Seniors Editorial Desk",
    daysAgo: 0,
  },
  {
    slug: "city-metro-feeder-student-safety",
    title: "City Desk: Improved Footpaths & Feeder Buses Near School Zones",
    category: "city",
    summary:
      "Local civic planners roll out safer zebra crossings, LED street lighting, and better bus timings around busy morning school routes.",
    body: `## What Changed in the City
Urban transport authorities have prioritized pedestrian upgrades near high-traffic school clusters, focusing on safe drop-off zones and shaded walkways.

## Key Student Highlights
- Dedicated morning and afternoon feeder bus timings help students reach metro stations on time.
- Brighter solar-backed LED street lamps improve evening visibility near coaching centres and libraries.
- Traffic volunteers remind two-wheeler riders to keep school crossings clear during peak hours.

## Civic Action Tip
Notice a broken street light or unsafe crossing near your school? Students can politely flag it in formal letters to civic authorities—a classic CBSE and KSEEB writing skill!`,
    authorName: "City Desk",
    daysAgo: 0,
  },
  {
    slug: "district-science-exhibition-showcase",
    title: "District Desk: Young Innovators Showcase Rainwater & Soil Projects",
    category: "district",
    summary:
      "Schools across the district presented working science models on water harvesting, smart irrigation, and low-cost air filters.",
    body: `## District Exhibition Highlights
Over 60 school teams participated in this season's district-level science fair, turning classroom textbook concepts into practical community solutions.

## Standout Themes
- Rainwater recharge pits designed for apartment rooftops and village schools.
- Moisture-sensing drip irrigation kits built with recycled bottles and basic sensors.
- Herbal and charcoal-based water filtration demonstrations explained by Class 9 and 10 students.

## Student Takeaway
Strong exhibition projects start with a simple local problem, apply one clear science chapter, and present clean labeled diagrams.`,
    authorName: "District Desk",
    daysAgo: 1,
  },
  {
    slug: "state-karnataka-lakes-green-corridors",
    title: "State Desk (Karnataka): Lake Rejuvenation & Library Digitisation Push",
    category: "state",
    summary:
      "Karnataka intensifies citizen-led lake restoration drives and expands digital reading access in district and taluk public libraries.",
    body: `## Around Karnataka
Water conservation teams, schools, and local panchayats are collaborating to desilt seasonal lakes and plant native saplings along tank bunds across multiple districts.

## Key Developments
- Native trees like neem, honge, and jamun are being planted to support local birds and recharge groundwater.
- Students visiting public libraries can increasingly access bilingual Kannada–English reference material for SSLC revision.
- Eco-clubs encourage schools to conduct monthly plastic-free campus audits.

## Exam Connection
Connect this story with Social Studies geography chapters on water resources, conservation, and community participation in sustainable development.`,
    authorName: "Karnataka State Desk",
    daysAgo: 1,
  },
  {
    slug: "national-india-renewable-milestones",
    title: "National Desk: India Adds Record Clean Energy & Rail Electrification",
    category: "national",
    summary:
      "India's energy transition continues with expanding solar parks, wind corridors, and lower-emission electrified rail routes nationwide.",
    body: `## Major National Updates
Across India, investments in solar power, wind farms, and grid battery storage are accelerating to meet growing electricity demand cleanly.

## Why It Matters
- Electrified rail corridors reduce diesel consumption and improve freight efficiency across states.
- Rooftop solar programmes help homes, hospitals, and schools lower daytime power bills.
- Green skill courses in electrical maintenance and clean tech are creating new career paths for young graduates.

## Quick Vocabulary
- Grid stability: Keeping electricity supply steady even when clouds reduce solar output.
- Decarbonisation: Cutting carbon dioxide emissions across transport and power generation.`,
    authorName: "National Desk",
    daysAgo: 2,
  },
  {
    slug: "international-global-ocean-plastic-pact",
    title: "International Desk: Nations Collaborate on Reducing Ocean Plastic",
    category: "international",
    summary:
      "Delegations from dozens of countries work toward shared standards on recyclable packaging and coastal clean-up monitoring.",
    body: `## Around the World
International environment negotiators met to discuss practical ways to curb single-use plastics that enter rivers and oceans each year.

## Key Focus Areas
- Designing packaging that is easier to collect, sort, and recycle locally.
- Using satellite mapping and river barriers to catch plastic waste before it reaches the sea.
- Encouraging youth-led recycling challenges in schools across continents.

## Remember for Current Affairs
Global challenges like marine pollution cannot be solved by one country alone—they require international cooperation and everyday local habits.`,
    authorName: "International Desk",
    daysAgo: 2,
  },
  {
    slug: "current-affairs-digital-literacy-ai",
    title: "Current Affairs: Fact-Checking & Responsible AI Use for Students",
    category: "current-affairs",
    summary:
      "Why verifying sources, spotting deepfakes, and checking textbooks alongside AI summaries are essential skills in 2026.",
    body: `## What's Being Discussed
As AI study assistants and short-video news clips become everyday tools, educators emphasize digital literacy and source verification.

## 3-Step Student Fact-Check Rule
- Check the source: Is the report from a trusted newspaper, public agency, or official textbook?
- Cross-check the date: Old photos and videos frequently resurface as "breaking news."
- Pause before sharing: If a headline feels shocking or too good to be true, verify it first.

## Smart Study Tip
Use AI tutors to explain concepts step by step—then verify key definitions, dates, and formulas against your NCERT or KSEEB notes.`,
    authorName: "Current Affairs Desk",
    daysAgo: 3,
  },
  {
    slug: "social-culture-heritage-festivals",
    title: "Society & Culture: Student Heritage Walks Celebrate Local Crafts",
    category: "social",
    summary:
      "Weekend heritage walks introduce students to traditional handlooms, folk music, pottery, and community storytelling.",
    body: `## Culture & Community
Schools and local history groups are hosting guided morning walks so students can meet artisans and learn the stories behind regional crafts.

## Highlights
- Observing handloom weaving patterns teaches both geometry and cultural history.
- Recording oral histories from grandparents preserves fading local idioms and folk songs.
- Eco-friendly festival celebrations encourage clay idols, natural colours, and minimal waste.

## Creative Reflection
Try writing a 120-word paragraph describing one craft or festival tradition unique to your town or district.`,
    authorName: "Culture Desk",
    daysAgo: 3,
  },
  {
    slug: "weather-monsoon-climate-watch",
    title: "Weather & Climate: Understanding Urban Heat & Evening Showers",
    category: "weather",
    summary:
      "A crisp guide to why city temperatures run warmer than nearby villages—and how clouds form evening thunderstorms.",
    body: `## Weather Outlook & Science
Meteorologists regularly track how daytime heating creates local convective clouds that bring brief afternoon or evening showers.

## The Urban Heat Island Effect
- Concrete roads and tall buildings absorb sunlight all day and release heat slowly at night.
- Shaded avenues, parks, and open lakes act like natural air conditioners for neighbourhoods.
- Checking the UV index and staying hydrated matters during hot midday commutes.

## Quick Geography Link
Remember: High temperature heats surface air, causing it to rise, cool, condense around dust particles, and form thunderclouds.`,
    authorName: "Weather Desk",
    daysAgo: 4,
  },
  {
    slug: "science-chlorophyll-solar-inspiration",
    title: "Science Spotlight: How Plant Leaves Inspire Next-Gen Solar Cells",
    category: "science",
    summary:
      "Scientists study how chloroplasts capture sunlight efficiently to design flexible, low-cost artificial photosynthesis panels.",
    body: `## From Textbook to Lab
Remember Chapter 6 (Life Processes)? Green leaves capture sunlight using chlorophyll pigments stacked inside thylakoid membranes.

## Bio-Inspired Innovation
- Engineers copy leaf vein networks to distribute heat and collect energy evenly.
- Researchers are building "artificial leaves" that use sunlight and water to produce clean hydrogen fuel.
- These designs aim to work well even under scattered cloudy sunlight.

## Quick Question
Which pigment inside chloroplasts absorbs red and blue light while reflecting green wavelengths? (Hint: Chlorophyll!)`,
    authorName: "Science Desk",
    daysAgo: 4,
  },
  {
    slug: "tech-battery-advances-everyday-life",
    title: "Tech Brief: How Solid-State Batteries Could Make Devices Safer",
    category: "tech",
    summary:
      "Replacing liquid electrolytes with solid materials promises faster charging, longer battery life, and cooler phones and EVs.",
    body: `## What Is Changing?
Most phones and electric scooters today use lithium-ion batteries with a liquid electrolyte inside.

## Why Solid-State Matters
- Less flammable and better at handling high temperatures.
- Higher energy density means lighter batteries that last longer on a single charge.
- Faster charging times could transform school buses, laptops, and solar home storage.

## Think Like an Engineer
Every breakthrough trades off cost, durability, and manufacturing scale—moving from lab prototype to everyday product takes careful testing.`,
    authorName: "Tech Desk",
    daysAgo: 5,
  },
  {
    slug: "things-to-know-reading-newspaper-habits",
    title: "Things to Know: 5 Smart Ways to Read a Newspaper in 10 Minutes",
    category: "things-to-know",
    summary:
      "Turn daily headlines into exam-ready vocabulary, crisp writing skills, and confident general knowledge without feeling overwhelmed.",
    body: `## The 10-Minute Routine
- Minutes 1–2: Scan the front-page headlines to know what happened nationally and locally.
- Minutes 3–5: Pick one explainer (Science, Economy, or World) and summarize it in 2 sentences.
- Minutes 6–7: Jot down 2 new English or Kannada words with their meanings in a pocket notebook.
- Minutes 8–9: Glance at the weather map and sports highlight.
- Minute 10: Ask yourself one "Why does this matter?" question for critical thinking.

## Exam Bonus
Students who maintain a weekly 5-bullet news notebook write faster, clearer essays and perform better in reading comprehension.`,
    authorName: "Student Life Desk",
    daysAgo: 5,
  },
  {
    slug: "history-on-this-day-printing-press-impact",
    title: "This Day in History: How the Printing Press Changed Classrooms Forever",
    category: "history",
    summary:
      "Before affordable printing, books were rare handwritten treasures. Discover how print sparked mass literacy and modern science.",
    body: `## Looking Back in Time
When Johannes Gutenberg introduced movable-type printing in 15th-century Europe, the cost of producing a book dropped dramatically.

## Three Big Ripple Effects
- Knowledge spread beyond tiny royal libraries into schools, towns, and ordinary homes.
- Newspapers and pamphlets allowed citizens to debate ideas and share scientific discoveries rapidly.
- Standardized spelling and grammar helped regional languages flourish in print.

## History Exam Link
Compare the print revolution with today's internet revolution—both lowered barriers to learning while raising the need to judge reliable sources.`,
    authorName: "History Desk",
    daysAgo: 6,
  },
  {
    slug: "global-affairs-youth-climate-summits",
    title: "Global Affairs: How Youth Voices Shape Climate & Education Talks",
    category: "global-affairs",
    summary:
      "Student delegates worldwide share practical ideas on green schools, mental wellbeing, and fair access to digital learning.",
    body: `## Global Perspective
Across international forums, youth councils are asking policymakers to include practical climate literacy and digital safety inside school curricula.

## Themes Students Highlight
- Cool, shaded school buildings with reliable clean drinking water.
- Better access to low-cost tablets and offline libraries in rural districts.
- Mental wellbeing support and healthy balance between screens, sleep, and sports.

## Big Idea
Global affairs isn't only about distant leaders—it connects directly to the classrooms, air quality, and opportunities of students everywhere.`,
    authorName: "Global Affairs Desk",
    daysAgo: 6,
  },
];
