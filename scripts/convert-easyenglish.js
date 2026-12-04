// Convert the supplied MyBible SQLite database into Daily Moriah's local Bible JSON format.
const fs = require("node:fs");
const path = require("node:path");
const { DatabaseSync } = require("node:sqlite");

// Resolve the supplied source and generated library relative to the project folder.
const projectRoot = path.resolve(__dirname, "..");
const inputFile = path.join(projectRoot, "easyenglish.bbl.mybible");
const outputFile = path.join(projectRoot, "data", "easy.json");

// MyBible numbers books in the standard 66-book Protestant order.
const books = [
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

// Remove MyBible footnotes, glossary callouts, section headings, and markup while keeping verse wording.
function cleanVerse(value) {
  return value
    .replace(/<TS>[\s\S]*?<Ts>/gi, " ")
    .replace(/<RF(?:\s+[^>]*)?>[\s\S]*?<Rf>/gi, " ")
    .replace(/<CM>/gi, " ")
    .replace(/<BR\s*\/?\s*>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;|&#160;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/\*/g, "")
    .replace(/\s+([,.;:!?])/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}

// Fail early if the supplied database is missing or is not a readable SQLite file.
if (!fs.existsSync(inputFile)) throw new Error(`EasyEnglish source database was not found: ${inputFile}`);
const database = new DatabaseSync(inputFile, { readOnly: true });
const rows = database.prepare("SELECT Book, Chapter, Verse, Scripture FROM Bible ORDER BY Book, Chapter, Verse").all();
const bookMetadata = database.prepare("SELECT Title, Version, VersionDate, Publisher, Author, Source FROM Details").get();
database.close();

// Build book and chapter maps while preserving the source's verse numbering.
const bookMap = new Map(books.map(book => [book.id, { code: book.code, name: book.name, chapters: new Map() }]));
for (const row of rows) {
  const book = bookMap.get(Number(row.Book));
  if (!book) continue;
  const chapterNumber = Number(row.Chapter);
  if (!book.chapters.has(chapterNumber)) book.chapters.set(chapterNumber, { number: chapterNumber, verses: [] });
  const text = cleanVerse(String(row.Scripture || ""));
  if (text) book.chapters.get(chapterNumber).verses.push({ label: String(row.Verse), number: Number(row.Verse), text });
}

// Check that every expected book and chapter is present before writing an offline library.
const resultBooks = books.map(book => {
  const parsed = bookMap.get(book.id);
  if (!parsed || !parsed.chapters.size) throw new Error(`EasyEnglish source is missing ${book.name}.`);
  return { ...parsed, chapters: [...parsed.chapters.values()].sort((a, b) => a.number - b.number) };
});
const chapterCount = resultBooks.reduce((count, book) => count + book.chapters.length, 0);
const verseCount = resultBooks.reduce((count, book) => count + book.chapters.reduce((sum, chapter) => sum + chapter.verses.length, 0), 0);
if (resultBooks.length !== 66 || chapterCount !== 1189 || verseCount < 30000) {
  throw new Error(`EasyEnglish completeness check failed: ${resultBooks.length} books, ${chapterCount} chapters, ${verseCount} verses.`);
}

// Preserve source provenance and its EasyEnglish level in the locally bundled Bible metadata.
const bible = {
  translation: "EasyEnglish Bible",
  abbreviation: "EASY",
  edition: `Level A, version ${bookMetadata.Version} (${String(bookMetadata.VersionDate).slice(0, 10)})`,
  source: bookMetadata.Source,
  attributionUrl: "https://easyenglish.bible/copyright-and-licensing/",
  copyright: `EasyEnglish Bible, ${bookMetadata.Author}; source metadata lists ${bookMetadata.Publisher}. Used with permission.`,
  books: resultBooks,
};
fs.writeFileSync(outputFile, `${JSON.stringify(bible)}\n`, "utf8");
console.log(`Built ${outputFile} with ${resultBooks.length} books, ${chapterCount} chapters, and ${verseCount} verses.`);
