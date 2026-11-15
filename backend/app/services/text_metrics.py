"""Shared pure transcription metric policy."""
import unicodedata

POLICY = "nfc_codepoints_punctuation_space_english_casefold_v1"
SCRIPT = {"english": "LATIN", "urdu": "ARABIC", "arabic": "ARABIC",
          "punjabi": "GURMUKHI", "cantonese": "CJK", "mandarin_chinese": "CJK"}
CODE_ALIASES = {
    "english": {"en", "eng"}, "urdu": {"ur", "urd"}, "arabic": {"ar", "ara"},
    "punjabi": {"pa", "pan"}, "cantonese": {"yue"}, "mandarin_chinese": {"zh", "zho", "cmn"},
}


def normalize(text: str, language_id: str) -> str:
    text = unicodedata.normalize("NFC", text)
    if language_id == "english":
        text = text.casefold()
    return " ".join("".join(" " if unicodedata.category(ch).startswith("P") else ch
                            for ch in text).split())


def levenshtein(reference, hypothesis) -> int:
    """Unit edit costs, linear memory; units can be code points or word tokens."""
    if len(reference) < len(hypothesis):
        reference, hypothesis = hypothesis, reference
    previous = list(range(len(hypothesis) + 1))
    for i, left in enumerate(reference, 1):
        current = [i]
        for j, right in enumerate(hypothesis, 1):
            current.append(min(current[-1] + 1, previous[j] + 1,
                               previous[j - 1] + (left != right)))
        previous = current
    return previous[-1]


def error_ratio(reference, hypothesis) -> float | None:
    return levenshtein(reference, hypothesis) / len(reference) if reference else None


def script_flags(reference: str, hypothesis: str, language_id: str) -> list[str]:
    expected = SCRIPT[language_id]
    ref_letters = [ch for ch in reference if unicodedata.category(ch).startswith("L")]
    hyp_letters = [ch for ch in hypothesis if unicodedata.category(ch).startswith("L")]
    def expected_count(letters):
        return sum(expected in unicodedata.name(ch, "") for ch in letters)
    flags = []
    if not ref_letters or expected_count(ref_letters) / len(ref_letters) < 0.5:
        flags.append("reference_script_requires_review")
    # Empty successful recognition remains comparable, with full-deletion CER.
    if hyp_letters and expected_count(hyp_letters) / len(hyp_letters) < 0.5:
        flags.append("unexpected_output_script")
    return flags

