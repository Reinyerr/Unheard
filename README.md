# UNHEARD Sheridan Datathon 2026 Winner

UNHEARD is a voice accessibility research app that explores how multilingual
voice interfaces could better serve Mississauga residents. It maps gaps in
supplied speech evaluation datasets, compares saved speech-to-text results, and
lets people record their own speech to explore how a language hint changes
transcription. The project gives municipal language-access and service-design
teams evidence for deciding which languages to evaluate and where to recruit
participants. It aligns with Sustainable Development Goal 10, Reduced Inequalities.

**79,940 of 153,480 home-language speakers across 14 tracked non-official
language categories (52.1%)** were in eight categories with no labelled
spoken-request audio in the supplied MInDS-14 and Speech-MASSIVE subsets.
The 153,480 denominator covers the tracked categories. The coverage gap describes
what the supplied evaluation material contains. The app reports transcription
error separately, using a small speech pilot and individual live comparisons.

## Explore the project

### Language map

Explore corrected 2021 census data across Mississauga's 11 wards. Select a
language, switch between speaker count and share of the ward's census language
base, and select a ward to inspect its figures. The initial map aggregates the
eight coverage-gap categories. Selecting a ward updates the coverage figure to
that ward; clearing the selection restores the citywide figure. A ward table
provides the same demographic context alongside the interactive map.

### Audio samples

Listen to prerecorded FLEURS samples and compare reference text with saved
ElevenLabs Scribe v2 transcriptions **without a language hint** and **with a
language hint**. Waveform controls support playback, seeking, mute and volume.
The comparison shows raw transcripts, text differences, character error rates
and the change between the two modes, with unavailable results labelled explicitly.

The six pilot languages are **English, Urdu, Punjabi, Cantonese, Arabic, and
Mandarin Chinese**. Saved transcripts and research data remain available without
a live API connection; sample playback requires the corresponding audio assets.

### Your recording

Choose a pilot language, consent to recording and transcription, and record up
to **30 seconds** of speech. Listen back, enter the exact words in the original
language, and select **Compare**. The app sends the same audio to ElevenLabs
Scribe v2 twice: once with automatic language detection and once with the
selected language hint.

Results show both transcripts, their character error rates against your reference,
and whether the hint reduced or increased errors. Each comparison represents
**one recording** and measures transcription against the supplied text, not
speaking ability. Live transcription requires the backend and a server-side
ElevenLabs API key. Failed or incompatible results remain explicit rather than
receiving invented scores.

Recordings are processed without being written to disk by the app and are not
added to the saved research dataset. ElevenLabs handles provider-side retention.
Leaving the page stops microphone capture; changing language clears the recording
and its results.

Use the page tabs or **Next** and **Back** to explore the three views. Playback
pauses when you leave a view. The interface includes keyboard navigation,
visible focus, reduced-motion support and right-to-left transcript display.

## Data and methods


- **Census and coverage.** The map uses the supplied
  `ward_language_profile_2021_corrected.csv` and calculates ward shares with
  `population_language_base`.
  The eight coverage-gap categories are Urdu, Punjabi, Cantonese, Tagalog,
  Tamil, Hindi, Gujarati, and Bengali. The gap uses coverage counts from the
  supplied MInDS-14 and Speech-MASSIVE subsets. Their examples cover banking
  requests and assistant commands. Home-language counts provide demographic
  context and cannot establish an individual's English proficiency.
- **Speech sample.** The frozen FLEURS selection uses seed `2026` and eight
  common sentence IDs across English, Urdu, Punjabi, Cantonese, Arabic, and
  Mandarin Chinese, for 48 clips. The committed pilot records both modes for
  sentence ID 1533 in all six languages. Eleven of the twelve mode outcomes
  have scores, yielding five comparable pairs. Cantonese automatic output was
  excluded as incompatible. The other seven selected IDs per language have
  explicit untested outcomes in the saved export.
- **Scoring.** Character error rate (CER) is the number of character insertions,
  deletions, and substitutions needed to match the normalized reference,
  divided by the reference length. The project compares modes on the same
  clip by subtracting guided CER from automatic CER. A positive difference
  means fewer character errors with guidance on that clip. Word error rate
  uses English tokenization only. Missing, unsupported, failed, and
  incompatible outcomes remain separate from numeric scores.
- **Interpretation.** FLEURS is a read-speech dataset independent of the ward
  data. Ward rankings describe where future recruitment could focus, while
  the pilot describes transcription on specific recordings. The saved sample
  is too small to generalize the effect of language guidance. CER measures text
  differences and does not measure whether a municipal request was understood
  or resolved.

## Technology

The interface uses **React, TypeScript and Vite**, with **Leaflet** for the ward
map and browser audio APIs for waveforms and microphone recording. A **Python
FastAPI** backend handles live comparisons through **ElevenLabs Scribe v2** and
keeps API credentials on the server. Versioned JSON exports provide the census,
coverage and saved speech results independently of live transcription.

## Sources and attribution


The Mississauga challenge pack supplies the corrected census aggregates,
coverage metadata, and ward geography. The boundary snapshot carries source
and redistribution caveats. FLEURS is attributed to Google and Conneau et al.
(2022) under CC BY 4.0. MInDS-14 and Speech-MASSIVE contribute coverage counts.
See the [source inventory and usage terms](docs/DATA_SOURCES.md), the
[attributions](docs/attributions.md), and the
[FLEURS audio attribution](frontend/public/audio/FLEURS_ATTRIBUTION.txt).
