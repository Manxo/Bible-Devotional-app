# Bundled Bible texts

Daily Moriah bundles complete 66-book reader data. Bible texts are stored in JSON files under `data/`, with source metadata and reader attribution included in each generated JSON file. MyBible resources are converted by `scripts/convert-mybible-resources.js`; eBible USFM sources are converted by `scripts/build-bible.js`.

## Bundled translations and source notes

| Translation | Local data | Source/edition notes | Copyright and attribution notes recorded for the app |
| --- | --- | --- | --- |
| World English Bible (WEB) | `bible.json` | eBible.org USFM, Updated text | Public domain according to eBible.org. |
| American Standard Version (ASV) | `asv.json` | eBible.org USFM, 1901 | Public domain according to eBible.org. |
| Berean Standard Bible (BSB) | `bsb.json` | eBible.org USFM, 2020 | Publisher dedication and eBible.org source details are recorded by the USFM builder. |
| Majority Standard Bible (MSB) | `msb.json` | eBible.org USFM, 2024 | Public domain according to eBible.org. |
| King James Version (KJV) | `kjv.json` | eBible.org USFM, 1769 standard text | The source notes Crown rights in the United Kingdom; the app owner's stated use scope excludes UK use and printing. |
| NET Bible (NET) | `net.json` | eBible.org USFM resource | NET attribution and source information are included in the JSON and reader. |
| EasyEnglish (EASY) | `easy.json` | Supplied MyBible resource, Level A | Copyright/permission wording and source details come from the resource metadata. |
| International Standard Version (ISV) | `isv.json` | Supplied MyBible resource, Release 2.0 | The resource's copyright and permission attribution are included in the JSON and reader. |
| ASV Byzantine Text (ASVBT) | `asvbt.json` | Supplied MyBible resource | Source identifies public-domain ASV text and public-domain changes. The supplied file has 66 books; no Apocrypha is present. |
| Bible in Basic English (BBE) | `bbe.json` | Supplied MyBible resource, 1949/1964 text | The supplied resource identifies the text as public domain and freely copyable. |
| Modern Literal Version (MLV) | `mlv.json` | Supplied MyBible resource, 2020 update | Resource metadata credits G. Allen Walker and says the translation is copyright 2015. App inclusion follows the project owner's stated permission. |
| Great Bible (GREAT) | `great.json` | Supplied MyBible resource, 1539 text | Module metadata credits compilation by Mark Hawker; it notes that the original source website is no longer available. |
| Modern King James Version (MKJV) | `mkjv.json` | Supplied MyBible resource, 1962 text | Resource metadata says © 1962 Jay P. Green, Sr., all rights reserved. App inclusion follows the project owner's stated permission. |
| Logos Bible (LOGOS) | `logos.json` | Supplied MyBible resource, 2010 text; Septuagint Old Testament and Majority Text New Testament per module | Resource metadata credits Paul W. Esposito and © 2010. Psalm 151 is omitted from the app's 66-book canon. App inclusion follows the project owner's stated permission. |
| King James Version Lite (KJVLITE) | `kjvlite.json` | Supplied MyBible resource, KJV 1611/1769 text | Module metadata states Crown copyright applies in the United Kingdom. App inclusion follows the project owner's stated distribution scope. Strong's markers are removed from displayed verse text. |
| NET Bible 2.0 (NET2) | `net2.json` | Supplied MyBible resource, 2019 module | NET text copyright © 1996–2016 Biblical Studies Press, L.L.C. The reader links to NET/Bible.org attribution. App inclusion follows the project owner's stated permission. |
| NET Bible 2006 text (NET2006) | `net2006.json` | Supplied MyBible resource described as NET without notes | NET text copyright © 1996–2006 Biblical Studies Press, L.L.C. The reader links to NET/Bible.org attribution. App inclusion follows the project owner's stated permission. |

## Converting supplied MyBible resources

Put available `.bbl.mybible` files in the project root, then run:

```sh
node scripts/convert-mybible-resources.js
```

The converter skips source files that are not present, reads the embedded Bible and Details tables, removes presentation markup, and writes the matching JSON files. It verifies that each included resource covers all 66 canonical books, all 1,189 standard chapters, and at least 30,000 verses. Non-canonical extras such as Psalm 151 are left out so the reader keeps the same 66-book structure.

## Building from eBible USFM

Extract the source archives into their matching `data/*-usfm` folders and run `node scripts/build-bible.js`. That script checks the 66-book canon before generating WEB, ASV, BSB, MSB, KJV, and NET JSON. KJV uses the 66-book Protestant canon and omits Apocrypha.

When adding any version, preserve its license and source information in the converter and generated JSON. The app displays the JSON's copyright note and attribution link in the Bible reader. The version menu, `BIBLE_VERSIONS` in `app.js`, `service-worker.js`, and `scripts/build-pages.js` must also include the new local file for offline and Pages support.
