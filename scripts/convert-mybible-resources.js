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
];

// Remove section labels, note blocks, and database markup while preserving Bible wording.
function cleanVerse(rawText) {
  return String(rawText || "")
    .replace(/<RF[\s\S]*?<Rf>/gi, " ")
    .replace(/<TS>[\s\S]*?<Ts>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;|&#160;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/\s+([,.;:!?])/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}

// Convert one SQLite source and stop if its 66-book text is incomplete.
function convertTranslation(translation) {
  const inputFile = path.join(projectRoot, translation.file);
  if (!fs.existsSync(inputFile)) throw new Error(`Source file was not found: ${inputFile}`);
  const database = new DatabaseSync(inputFile, { readOnly: true });
  const rows = database.prepare("SELECT Book, Chapter, Verse, Scripture FROM Bible ORDER BY Book, Chapter, Verse").all();
  const metadata = database.prepare("SELECT * FROM Details").get();
  database.close();

  // Group verses by canonical book and chapter while preserving verse numbers.
  const bookMap = new Map(canonicalBooks.map(book => [book.id, { code: book.code, name: book.name, chapters: new Map() }]));
  for (const row of rows) {
    const book = bookMap.get(Number(row.Book));
    if (!book) continue;
    const chapterNumber = Number(row.Chapter);
    if (!book.chapters.has(chapterNumber)) book.chapters.set(chapterNumber, { number: chapterNumber, verses: [] });
    const text = cleanVerse(row.Scripture);
    if (text) book.chapters.get(chapterNumber).verses.push({ label: String(row.Verse), number: Number(row.Verse), text });
  }

  // Require every book and chapter plus a full-sized verse inventory before publishing the JSON.
  const resultBooks = canonicalBooks.map(expected => {
    const parsed = bookMap.get(expected.id);
    if (!parsed || !parsed.chapters.size) throw new Error(`${translation.code} source is missing ${expected.name}.`);
    return { ...parsed, chapters: [...parsed.chapters.values()].sort((a, b) => a.number - b.number) };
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
    source: metadata.Source || translation.file,
    attributionUrl: translation.attributionUrl,
    copyright: translation.copyright,
    note: translation.note || "",
    books: resultBooks,
  };
  const outputFile = path.join(projectRoot, "data", translation.output);
  fs.writeFileSync(outputFile, `${JSON.stringify(bible)}\n`, "utf8");
  console.log(`Built ${outputFile} with ${resultBooks.length} books, ${chapterCount} chapters, and ${verseCount} verses.`);
}

// Build all three requested translations from their supplied offline databases.
translations.forEach(convertTranslation);
