// Convert complete public-domain eBible.org USFM sources into compact local JSON libraries.
const fs = require("node:fs");
const path = require("node:path");

// Resolve all source and output paths from the project so this script can run from any folder.
const projectRoot = path.resolve(__dirname, "..");
const translations = [
  { code: "WEB", name: "World English Bible", edition: "Updated, Protestant canon", folder: "web-usfm", suffix: "engwebp", file: "bible.json", source: "https://ebible.org/details.php?id=engwebp" },
  { code: "ASV", name: "American Standard Version", edition: "1901, Protestant canon", folder: "asv-usfm", suffix: "eng-asv", file: "asv.json", source: "https://ebible.org/details.php?id=eng-asv" },
  { code: "BSB", name: "Berean Standard Bible", edition: "2020, Protestant canon", folder: "bsb-usfm", suffix: "engbsb", file: "bsb.json", source: "https://ebible.org/details.php?id=engbsb" },
  { code: "MSB", name: "Majority Standard Bible", edition: "2024, Protestant canon", folder: "msb-usfm", suffix: "engmsb", file: "msb.json", source: "https://ebible.org/details.php?id=engmsb" },
  { code: "KJV", name: "King James Version", edition: "1769 standard text, Protestant canon", folder: "kjv-usfm", suffix: "eng-kjv", file: "kjv.json", source: "https://ebible.org/details.php?id=eng-kjv" },
  { code: "NET", name: "NET Bible", edition: "2016, Protestant canon", folder: "net-usfm", suffix: "engnet", file: "net.json", source: "https://ebible.org/details.php?id=engnet", attributionUrl: "https://netbible.com", copyright: "Scripture quoted by permission. Quotations designated (NET) are from the NET Bible® copyright © 1996–2017 by Biblical Studies Press, L. L. C. All rights reserved." },
];

// Keep one shared 66-book Protestant canon while filtering Apocrypha from the KJV source archive.
const protestantBookOrder = ["GEN", "EXO", "LEV", "NUM", "DEU", "JOS", "JDG", "RUT", "1SA", "2SA", "1KI", "2KI", "1CH", "2CH", "EZR", "NEH", "EST", "JOB", "PSA", "PRO", "ECC", "SNG", "ISA", "JER", "LAM", "EZK", "DAN", "HOS", "JOL", "AMO", "OBA", "JON", "MIC", "NAM", "HAB", "ZEP", "HAG", "ZEC", "MAL", "MAT", "MRK", "LUK", "JHN", "ACT", "ROM", "1CO", "2CO", "GAL", "EPH", "PHP", "COL", "1TH", "2TH", "1TI", "2TI", "TIT", "PHM", "HEB", "JAS", "1PE", "2PE", "1JN", "2JN", "3JN", "JUD", "REV"];

// Remove footnotes, cross references, word-analysis tags, and formatting markers while keeping verse wording.
function cleanVerse(rawText) {
  return rawText
    .replace(/\\f[\s\S]*?\\f\*/g, " ")
    .replace(/\\x[\s\S]*?\\x\*/g, " ")
    .replace(/\\w\s+([^|\\]+)\|[^\\]*\\w\*/g, "$1")
    .replace(/\|(?:strong|lemma|morph|x-morph)="[^"]*"/gi, "")
    .replace(/\\[+]?([a-z][a-z0-9]*)(?:\*)?/gi, " ")
    .replace(/¶/g, " ")
    .replace(/\s+([,.;:!?])/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}

// Parse one USFM book into numbered chapters and verses using its standard structural markers.
function parseBook(sourceDirectory, fileName) {
  const contents = fs.readFileSync(path.join(sourceDirectory, fileName), "utf8");
  const bookCode = contents.match(/^\\id\s+([A-Z0-9]+)/m)?.[1];
  const bookName = contents.match(/^\\h\s+(.+)$/m)?.[1]?.trim();
  if (!bookCode || !bookName || ["FRT", "GLO", "INT"].includes(bookCode)) return null;

  const chapters = [];
  let currentChapter = null;
  let currentVerse = null;

  // Save the current verse before changing to another verse or chapter.
  function saveVerse() {
    if (!currentChapter || !currentVerse) return;
    const text = cleanVerse(currentVerse.text);
    if (text) currentChapter.verses.push({ label: currentVerse.label, number: Number.parseInt(currentVerse.label, 10), text });
    currentVerse = null;
  }

  // Retain verse text across continuation lines while skipping chapter headings and other non-verse markup.
  for (const line of contents.split(/\r?\n/)) {
    const chapterMarker = line.match(/^\\c\s+(\d+)/);
    if (chapterMarker) {
      saveVerse();
      currentChapter = { number: Number(chapterMarker[1]), verses: [] };
      chapters.push(currentChapter);
      continue;
    }
    const verseMarker = line.match(/^\\v\s+(\d+(?:-\d+)?)\s*(.*)$/);
    if (verseMarker) {
      saveVerse();
      currentVerse = { label: verseMarker[1], text: verseMarker[2] };
      continue;
    }
    if (currentVerse && line.trim()) currentVerse.text += ` ${line.trim()}`;
  }
  saveVerse();
  return chapters.length ? { code: bookCode, name: bookName, chapters } : null;
}

// Build and completeness-check each translation before writing its bundled JSON file.
function buildTranslation(translation) {
  const sourceDirectory = path.join(projectRoot, "data", translation.folder);
  const suffix = translation.suffix.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const filePattern = new RegExp(`^\\d+-[A-Z0-9]{3}${suffix}\\.usfm$`, "i");
  const files = fs.readdirSync(sourceDirectory).filter(name => filePattern.test(name));
  const parsedBooks = files.map(fileName => parseBook(sourceDirectory, fileName)).filter(Boolean);
  const books = protestantBookOrder.map(code => parsedBooks.find(book => book.code === code)).filter(Boolean);
  if (books.length !== protestantBookOrder.length) throw new Error(`${translation.code}: expected all ${protestantBookOrder.length} Protestant-canon books, parsed ${books.length}.`);
  const verseCount = books.reduce((total, book) => total + book.chapters.reduce((count, chapter) => count + chapter.verses.length, 0), 0);
  if (verseCount < 30000) throw new Error(`${translation.code}: verse count is incomplete (${verseCount}).`);

  // Attach translation identity and public-domain source details to each local text library.
  const bible = {
    translation: translation.name,
    abbreviation: translation.code,
    edition: translation.edition,
    source: translation.source,
    attributionUrl: translation.attributionUrl || translation.source,
    copyright: translation.copyright || "Public domain; source text is distributed by eBible.org.",
    books,
  };
  const outputFile = path.join(projectRoot, "data", translation.file);
  fs.writeFileSync(outputFile, `${JSON.stringify(bible)}\n`, "utf8");
  console.log(`Built ${outputFile} with ${books.length} books, ${verseCount} verses, and ${fs.statSync(outputFile).size} bytes.`);
}

// Generate the complete offline Bible JSON files from their full USFM sources.
translations.forEach(buildTranslation);
