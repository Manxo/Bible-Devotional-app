# Bundled Bible texts

The app includes complete 66-book Protestant-canon translations from eBible.org. eBible.org identifies each text below as public domain and provides full USFM source downloads.

| Translation | Source details | Downloaded USFM archive | Local reader data |
| --- | --- | --- | --- |
| World English Bible (WEB) | https://ebible.org/details.php?id=engwebp | `world_english_bible_usfm.zip` | `bible.json` |
| American Standard Version (ASV) | https://ebible.org/details.php?id=eng-asv | `asv_usfm.zip` | `asv.json` |
| Berean Standard Bible (BSB) | https://ebible.org/details.php?id=engbsb | `bsb_usfm.zip` | `bsb.json` |
| Majority Standard Bible (MSB) | https://ebible.org/details.php?id=engmsb | `msb_usfm.zip` | `msb.json` |
| King James Version (KJV) | https://ebible.org/details.php?id=eng-kjv | `kjv_usfm.zip` | `kjv.json` |

The USFM archives are extracted to the matching `*-usfm` folders when rebuilding the JSON. Run `node scripts/build-bible.js` from the project root after extraction. The builder checks that each source contains all 66 books and at least 30,000 verses before writing the local reader data. For KJV, it includes the 66-book Protestant canon from the full archive and leaves out the Apocrypha.

WEB, ASV, BSB, MSB, and KJV are listed as public-domain texts by eBible.org. BSB's publisher also states that its text was dedicated to the public domain. The builder strips USFM presentation and study markup so the app displays the Bible wording as readable text; the translations are named and credited in the reader.

The eBible.org KJV source page notes Crown rights and restrictions on printing or importing printed copies in the United Kingdom. This app bundles a digital copy; the user stated it will not be printed or used in the UK. Partial translations are excluded so every selectable version is complete offline.
