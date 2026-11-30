/**
 * Seed sample Seniors Brief articles (English) for one school.
 * Idempotent: articles whose slug already exists for that school are left untouched.
 *
 * Prerequisite: prisma/migrations/20261118140000_seniors_brief/migration.sql applied.
 *
 * Usage:
 *   node scripts/seed-seniors-brief.mjs --tenant <school-slug>
 *   node scripts/seed-seniors-brief.mjs --tenant <school-slug> --draft   # seed as drafts
 */
import "dotenv/config";
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import pg from "pg";
import { briefReadMinutes, briefSlug } from "../src/shared/lib/seniors-brief.ts";

const args = process.argv.slice(2);
const tenantIdx = args.indexOf("--tenant");
const tenantSlug = tenantIdx >= 0 ? args[tenantIdx + 1] : "";
const asDraft = args.includes("--draft");
if (!tenantSlug) {
  console.error("Usage: node scripts/seed-seniors-brief.mjs --tenant <school-slug> [--draft]");
  process.exit(1);
}

const ARTICLES = [
  {
    category: "science",
    title: "Why the Sky Is Blue",
    summary: "Sunlight contains every colour. Air scatters the blue part far more than the red, so blue reaches your eyes from every direction.",
    body: `Sunlight looks white, but it is a mix of all the colours of the rainbow. Each colour is light with a different wavelength: red has the longest, violet and blue the shortest.

## Scattering by air

When sunlight enters the atmosphere it meets tiny nitrogen and oxygen molecules. These molecules scatter short wavelengths much more strongly than long ones. This is called Rayleigh scattering, and the effect grows very quickly as the wavelength gets shorter.

So blue light is bounced around the sky in every direction, and wherever you look, some of it is heading towards you.

## Why not violet?

Violet is scattered even more than blue, but the Sun gives out less violet light, some of it is absorbed high in the atmosphere, and our eyes are less sensitive to it. The result we see is blue.

## Red sunsets

At sunrise and sunset, light travels through much more air to reach you. Most of the blue is scattered away before it arrives, leaving the oranges and reds.

- Short wavelengths scatter more than long ones.
- The daytime sky is blue because scattered blue light comes from all directions.
- Sunsets are red because the blue has been scattered out along the long path.`,
  },
  {
    category: "tech",
    title: "How a Search Engine Finds a Page in Milliseconds",
    summary: "Search engines don't read the web when you type. They read it in advance and build an index, like the one at the back of a textbook.",
    body: `When you search for something, the search engine is not visiting websites at that moment. That would take far too long. Instead, the work is done ahead of time.

## Crawling

Programs called crawlers follow links from page to page, downloading copies of what they find. Over time they visit billions of pages and revisit popular ones often.

## Indexing

Each page is broken into words. The engine builds an inverted index: for every word, a list of the pages that contain it. It works like the index at the back of a textbook, which tells you the page numbers for a term without reading the whole book.

## Ranking

A search for several words means finding pages that appear in all of their lists, which computers can do very quickly. Then the results are ranked using hundreds of signals: how relevant the words are, how trustworthy the site is, how recent the page is and more.

- Crawling collects pages in advance.
- The inverted index maps words to pages.
- Ranking orders the matches so the most useful appear first.`,
  },
  {
    category: "history",
    title: "The Printing Press and the Spread of Ideas",
    summary: "Around 1450, movable metal type made books cheaper and faster to produce, and changed how knowledge travelled across Europe.",
    body: `Before the printing press, books in Europe were copied by hand. A single book could take months to produce, so books were rare and expensive.

## Gutenberg's idea

Around 1450 in Mainz, Johannes Gutenberg combined several ideas into one system: individual metal letters that could be rearranged and reused, an oil-based ink that stuck to metal, and a press adapted from those used for wine and paper.

Movable type had been used earlier in East Asia, including in China and Korea. Gutenberg's system suited alphabets with a small number of letters and spread rapidly.

## The effect

Within fifty years, printing presses were working in hundreds of European towns. Books, pamphlets and newspapers became cheaper. More people learned to read, scientists could share exact copies of their results, and new ideas spread faster than authorities could control them.

- Printing made identical copies quickly and cheaply.
- Literacy and the sharing of knowledge grew.
- Historians link it to the Reformation and the Scientific Revolution.`,
  },
  {
    category: "global-affairs",
    title: "What Does the United Nations Actually Do?",
    summary: "Founded in 1945, the UN is where 193 countries meet to prevent conflict, coordinate aid and agree on shared rules.",
    body: `The United Nations was founded in 1945, after the Second World War, with one main aim: to stop wars like it from happening again. Today it has 193 member states.

## The main parts

- The General Assembly, where every member country has one vote.
- The Security Council, with 15 members, which can approve peacekeeping missions and sanctions. Five permanent members can veto its decisions.
- The Secretariat, led by the Secretary-General, which runs day-to-day work.
- The International Court of Justice, which settles legal disputes between countries.

## Beyond peace and security

Much of the UN's work happens through specialised agencies. UNICEF supports children, the World Health Organization coordinates global health, and the World Food Programme delivers food aid in emergencies.

## Limits

The UN has no army of its own and depends on member countries for money and troops. Vetoes in the Security Council can block action. Supporters argue that even with these limits, it gives every country a place to talk.`,
  },
  {
    category: "science",
    title: "How Vaccines Train the Immune System",
    summary: "A vaccine shows your immune system a harmless preview of a germ so it can respond faster if the real thing arrives.",
    body: `Your immune system learns from experience. The first time it meets a new germ, it can take days to respond properly, and you may become ill in the meantime.

## A safe preview

A vaccine gives the immune system a harmless look at a germ. Depending on the vaccine, this might be a weakened or inactivated germ, a single protein from its surface, or instructions that let your own cells make that protein for a short time.

## Memory cells

The immune system responds by making antibodies and, importantly, memory cells. If the real germ appears later, these memory cells recognise it and the body responds within hours instead of days.

## Protecting others

When most people in a community are vaccinated, a germ finds it hard to spread. This protects people who cannot be vaccinated, such as newborn babies.

- Vaccines give a harmless preview of a germ.
- Memory cells allow a much faster response later.
- High vaccination rates protect the whole community.`,
  },
  {
    category: "tech",
    title: "What Is a Large Language Model?",
    summary: "AI chat tools predict the next word, one at a time, using patterns learned from huge amounts of text. That makes them useful, and sometimes wrong.",
    body: `AI chat tools are built on large language models. At their core, they do one thing: predict which word, or piece of a word, is likely to come next.

## Learning from text

During training, the model reads an enormous amount of text and repeatedly guesses the next word, adjusting billions of internal numbers each time it is wrong. Over time it captures patterns of grammar, facts and reasoning that appear in the text.

## Why they can be wrong

The model produces what sounds likely, not what it has checked. It can state something false with confidence. This is why good tools ground their answers in trusted sources, such as your school's own notes.

## Using them well

- Treat answers as a starting point, not the final word.
- Check important facts against your textbook or teacher.
- Use them to explain, quiz and summarise, not to do your homework for you.`,
  },
];

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
const prisma = new PrismaClient({ adapter: new PrismaPg(pool) });

async function main() {
  const tenant = await prisma.tenant.findFirst({ where: { slug: tenantSlug }, select: { id: true, slug: true } });
  if (!tenant) {
    console.error(`No school with slug "${tenantSlug}".`);
    process.exitCode = 1;
    return;
  }
  let created = 0;
  let skipped = 0;
  const now = Date.now();
  for (const [i, article] of ARTICLES.entries()) {
    const slug = briefSlug(article.title);
    const exists = await prisma.seniorsBriefArticle.findFirst({
      where: { tenantId: tenant.id, slug },
      select: { id: true },
    });
    if (exists) {
      skipped += 1;
      continue;
    }
    await prisma.seniorsBriefArticle.create({
      data: {
        tenantId: tenant.id,
        slug,
        title: article.title,
        category: article.category,
        summary: article.summary,
        body: article.body,
        readMinutes: briefReadMinutes(article.body),
        status: asDraft ? "draft" : "published",
        publishedAt: asDraft ? null : new Date(now - i * 86_400_000),
        authorName: "Seniors Editorial",
      },
    });
    created += 1;
  }
  console.log(`Seniors Brief seed for "${tenant.slug}": created ${created}, skipped ${skipped} (already present).`);
}

main()
  .catch((error) => {
    if (error?.code === "P2021") {
      console.error("SeniorsBriefArticle table is missing. Apply the migration first.");
    } else {
      console.error(error);
    }
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
    await pool.end();
  });
