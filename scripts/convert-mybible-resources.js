// Convert the supplied MyBible SQLite files into Daily Moriah's offline Bible JSON format.
const fs = require("node:fs");
const path = require("node:path");
const { DatabaseSync } = require("node:sqlite");

// Resolve all database and output paths relative to this script's project.
const projectRoot = path.resolve(__dirname, "..");

// Map the standard MyBible book IDs to the book codes and names used by the app.
const canonicalBooks = [
  ["GEN", "Genesis"], ["EXO", "Exodus"], ["LEV", "Leviticus"], ["NUM", "Numbers"], ["DEU", "Deuteronomy"],
  ["JOS", "Joshua"], ["JDG", "Judges"], ["RUT", "Ruth"], ["1SA", "1 Samuel"], ["2SA", "2 Samuel"],
  ["1KI", "1 Kings"], ["2KI", "2 Kings"], ["1CH", "1 Chronicles"], ["2CH", "2 Chronicles"], ["EZR", "Ezra"],
  ["NEH", "Nehemiah"], ["EST", "Esther"], ["JOB", "Job"], ["PSA", "Psalms"], ["PRO", "Proverbs"],
  ["ECC", "Ecclesiastes"], ["SNG", "Song of Solomon"], ["ISA", "Isaiah"], ["JER", "Jeremiah"], ["LAM", "Lamentations"],
  ["EZK", "Ezekiel"], ["DAN", "Daniel"], ["HOS", "Hosea"], ["JOL", "Joel"], ["AMO", "Amos"],
  ["OBA", "Obadiah"], ["JON", "Jonah"], ["MIC", "Micah"], ["NAM", "Nahum"], ["HAB", "Habakkuk"],
  ["ZEP", "Zephaniah"], ["HAG", "Haggai"], ["ZEC", "Zechariah"], ["MAL", "Malachi"], ["MAT", "Matthew"],
  ["MRK", "Mark"], ["LUK", "Luke"], ["JHN", "John"], ["ACT", "Acts"], ["ROM", "Romans"],
  ["1CO", "1 Corinthians"], ["2CO", "2 Corinthians"], ["GAL", "Galatians"], ["EPH", "Ephesians"], ["PHP", "Philippians"],
  ["COL", "Colossians"], ["1TH", "1 Thessalonians"], ["2TH", "2 Thessalonians"], ["1TI", "1 Timothy"], ["2TI", "2 Timothy"],
  ["TIT", "Titus"], ["PHM", "Philemon"], ["HEB", "Hebrews"], ["JAS", "James"], ["1PE", "1 Peter"],
  ["2PE", "2 Peter"], ["1JN", "1 John"], ["2JN", "2 John"], ["3JN", "3 John"], ["JUD", "Jude"], ["REV", "Revelation"],
].map(([code, name], index) => ({ id: index + 1, code, name }));

// Describe the supplied versions, generated file names, and text attribution.
const translations = [
  {
    file: "isv.bbl.mybible", code: "ISV", name: "International Standard Version", output: "isv.json",
    edition: "Release 2.0 (2022), 66-book canon", attributionUrl: "https://isvbible.org/legal/",
    copyright: "Scripture taken from the Holy Bible: International Standard Version®. Copyright © 1996–2011 by The ISV Foundation. All rights reserved internationally. Used by permission.",
  },
  {
    file: "asvbt.bbl.mybible", code: "ASVBT", name: "American Standard Version Byzantine Text", output: "asvbt.json",
    edition: "2024, 66-book canon", attributionUrl: "https://creativecommons.org/publicdomain/",
    copyright: "The supplied ASV Byzantine Text database identifies the ASV text as public domain and its 2021 changes as dedicated to the public domain.",
    note: "The supplied database is titled “with Apocrypha” but contains only the 66-book canon; no Apocrypha books are present in the file.",
  },
  {
    file: "bbe.bbl.mybible", code: "BBE", name: "Bible in Basic English", output: "bbe.json",
    edition: "1949/1964 text; 1965 printing", attributionUrl: "https://www.biblefoundation.org/",
    copyright: "The supplied resource identifies the Bible in Basic English as public domain and says it may be copied freely.",
  },
  {
    file: "MLV.bbl.mybible", code: "MLV", name: "Modern Literal Version", output: "mlv.json",
    edition: "2020 update; supplied MyBible module version 1.3", attributionUrl: "https://www.mlvbible.org/",
    copyright: "Modern Literal Version copyright © 2015 G. Allen Walker. The supplied module says the text is available for searchable website use; included under the project's permission.",
  },
  {
    file: "great.bbl.mybible", code: "GREAT", name: "Great Bible", output: "great.json",
    edition: "1539 text; supplied MyBible module version 1.0.1", source: "Supplied MyBible resource metadata credits compilation by Mark Hawker; the source website is no longer available.",
    copyright: "The Great Bible is a historical 1539 English Bible text. The supplied resource does not include a separate copyright statement.",
  },
  {
    file: "mkjv.bbl.mybible", code: "MKJV", name: "Modern King James Version", output: "mkjv.json",
    edition: "1962 text; supplied MyBible module version 1.1.1", source: "Supplied MyBible module imported from Zefania XML.",
    copyright: "© 1962 Jay P. Green, Sr. All rights reserved. Included under the project's permission.",
  },
  {
    file: "logos.bbl.mybible", code: "LOGOS", name: "Logos Bible", output: "logos.json",
    edition: "2010 text; supplied MyBible module version 1.0", source: "Translated by Paul W. Esposito; the supplied module describes the Old Testament as based on the Septuagint and the New Testament on the Majority Text.",
    copyright: "Copyright © 2010 Paul W. Esposito. The supplied module includes Psalm 151; it is omitted here to match the app's 66-book canon. Included under the project's permission.",
  },
  {
    file: "kjvlite.bbl.mybible", code: "KJVLITE", name: "King James Version Lite", output: "kjvlite.json",
    edition: "1611/1769 KJV text; supplied MyBible module version 2.9.4", source: "Supplied MyBible module by theWord; Strong's markers are removed from reader text.",
    copyright: "The supplied module describes the KJV text as public domain except in the United Kingdom, where Crown copyright applies. Included under the project's permission and distribution scope.",
  },
  {
    file: "net2.bbl.mybible", code: "NET2", name: "NET Bible 2.0", output: "net2.json",
    edition: "NET Bible 2.0; supplied MyBible module dated 2019", attributionUrl: "https://bible.org/",
    copyright: "Scripture quoted by permission. NET Bible® copyright © 1996–2016 Biblical Studies Press, L.L.C. All rights reserved. Included under the project's permission.",
  },
  {
    file: "net.bbl.mybible", code: "NET2006", name: "NET Bible (2006 text)", output: "net2006.json",
    edition: "NET Bible text without notes; supplied MyBible module version 2.0", attributionUrl: "https://bible.org/",
    copyright: "Scripture quoted by permission. NET Bible® copyright © 1996–2006 Biblical Studies Press, L.L.C. All rights reserved. Included under the project's permission.",
  },
];

// Read source metadata without depending on SQLite column capitalization.
function metadataValue(metadata, name) {
  const key = Object.keys(metadata || {}).find(candidate => candidate.toLowerCase() === name.toLowerCase());
  return key ? metadata[key] : "";
}

// Use the current complete WEB file as the canonical chapter map for this app.
const canonicalBible = JSON.parse(fs.readFileSync(path.join(projectRoot, "data", "bible.json"), "utf8"));
const canonicalChapters = new Map(canonicalBooks.map(book => {
  const sourceBook = canonicalBible.books.find(item => item.code === book.code);
  return [book.id, new Set((sourceBook?.chapters || []).map(chapter => chapter.number))];
}));

// Remove section labels, note blocks, and database markup while preserving Bible wording.
function cleanVerse(rawText) {
  return String(rawText || "")
    .replace(/<RF[\s\S]*?<Rf>/gi, " ")
    .replace(/<TS>[\s\S]*?<Ts>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;|&#160;|&#xA0;/gi, " ")
    .replace(/&#(\d+);/g, (_, code) => { const point = Number(code); return point > 0 && point <= 0x10ffff ? String.fromCodePoint(point) : " "; })
    .replace(/&#x([\da-f]+);/gi, (_, code) => { const point = Number.parseInt(code, 16); return point > 0 && point <= 0x10ffff ? String.fromCodePoint(point) : " "; })
    .replace(/&(amp|quot|apos|lt|gt|rsquo|lsquo|rdquo|ldquo|mdash|ndash|hellip|copy|reg|trade|shy);/gi, (_, entity) => ({ amp: "&", quot: '"', apos: "'", lt: "<", gt: ">", rsquo: "’", lsquo: "‘", rdquo: "”", ldquo: "“", mdash: "—", ndash: "–", hellip: "…", copy: "©", reg: "®", trade: "™", shy: "" })[entity.toLowerCase()])
    .replace(/\s+([,.;:!?])/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}

// Convert one SQLite source and stop if its 66-book text is incomplete.
function convertTranslation(translation) {
  const inputFile = path.join(projectRoot, translation.file);
  if (!fs.existsSync(inputFile)) { console.log(`Skipped ${translation.code}; the source file is not in this checkout.`); return false; }
  const database = new DatabaseSync(inputFile, { readOnly: true });
  // Alias MyBible fields so mixed-case and lowercase database schemas share one parser.
  const rows = database.prepare("SELECT book AS Book, chapter AS Chapter, verse AS Verse, scripture AS Scripture FROM Bible ORDER BY book, chapter, verse").all();
  const metadata = database.prepare("SELECT * FROM Details").get();
  database.close();

  // Group verses by canonical book and chapter while preserving verse numbers.
  const bookMap = new Map(canonicalBooks.map(book => [book.id, { code: book.code, name: book.name, chapters: new Map() }]));
  for (const row of rows) {
    const book = bookMap.get(Number(row.Book));
    if (!book) continue;
    const chapterNumber = Number(row.Chapter);
    // Ignore non-canonical extras such as Psalm 151 in the supplied Logos resource.
    if (!canonicalChapters.get(Number(row.Book))?.has(chapterNumber)) continue;
    if (!book.chapters.has(chapterNumber)) book.chapters.set(chapterNumber, { number: chapterNumber, verses: [] });
    const text = cleanVerse(row.Scripture);
    // Keep an empty verse marker when the source intentionally has no wording at that number.
    book.chapters.get(chapterNumber).verses.push({ label: String(row.Verse), number: Number(row.Verse), text });
  }

  // Require every standard book and chapter plus a full-sized verse inventory before publishing.
  const resultBooks = canonicalBooks.map(expected => {
    const parsed = bookMap.get(expected.id);
    if (!parsed || !parsed.chapters.size) throw new Error(`${translation.code} source is missing ${expected.name}.`);
    const chapters = [...parsed.chapters.values()].sort((a, b) => a.number - b.number);
    const expectedNumbers = [...canonicalChapters.get(expected.id)].sort((a, b) => a - b);
    if (chapters.length !== expectedNumbers.length || chapters.some((chapter, index) => chapter.number !== expectedNumbers[index])) {
      throw new Error(`${translation.code} source has incomplete chapter coverage in ${expected.name}.`);
    }
    return { ...parsed, chapters };
  });
  const chapterCount = resultBooks.reduce((count, book) => count + book.chapters.length, 0);
  const verseCount = resultBooks.reduce((count, book) => count + book.chapters.reduce((sum, chapter) => sum + chapter.verses.length, 0), 0);
  if (resultBooks.length !== 66 || chapterCount !== 1189 || verseCount < 30000) {
    throw new Error(`${translation.code} completeness check failed: ${resultBooks.length} books, ${chapterCount} chapters, ${verseCount} verses.`);
  }

  // Preserve version metadata and display any important limitation alongside its attribution.
  const bible = {
    translation: translation.name,
    abbreviation: translation.code,
    edition: translation.edition,
    source: translation.source || metadataValue(metadata, "source") || translation.file,
    attributionUrl: translation.attributionUrl || "",
    copyright: translation.copyright,
    note: translation.note || "",
    books: resultBooks,
  };
  const outputFile = path.join(projectRoot, "data", translation.output);
  fs.writeFileSync(outputFile, `${JSON.stringify(bible)}\n`, "utf8");
  console.log(`Built ${outputFile} with ${resultBooks.length} books, ${chapterCount} chapters, and ${verseCount} verses.`);
  return true;
}

// Build whichever supplied MyBible databases are present alongside this project.
const convertedCount = translations.map(convertTranslation).filter(Boolean).length;
if (!convertedCount) throw new Error("No MyBible source files were found in the project folder.");
