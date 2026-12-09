import math
import os
import re
from collections import Counter

STOPWORDS = {
    "the", "is", "in", "at", "of", "to", "for", "and", "or", "a", "an",
    "on", "with", "what", "which", "how", "can", "i", "my", "me", "are",
}


def _tokenize(text: str) -> Counter:
    words = re.findall(r"[a-z0-9]+", (text or "").lower())
    return Counter(w for w in words if len(w) > 1 and w not in STOPWORDS)


def _build_chunks(schemes: list) -> tuple:
    chunks = []
    for s in schemes:
        text = "\n".join(
            [
                f"Scheme: {s['scheme_name']} ({s['scheme_code']})",
                f"Agency: {s['agency']} | Verification: {s['verification']}",
                f"Categories: {', '.join(s.get('eligible_categories', []))}",
                f"Types: {', '.join(s.get('scheme_types', []))}",
                f"Description: {s['description']}",
                f"Loan Range: Min {s.get('min_loan') or 'Not specified'} to Max {s.get('max_loan') or 'Not specified'}",
                f"Interest: {s.get('interest') or 'Not recorded'}",
                f"Repayment: {s.get('repayment') or 'Not recorded'}",
                f"Benefits: {' | '.join(s.get('benefits', []))}",
                f"Eligibility: {' | '.join(s.get('eligibility_requirements', []))}",
                f"Documents: {', '.join(s.get('documents', []))}",
                f"Notes: {s.get('notes') or ''}",
            ]
        )
        chunks.append({"scheme": s, "text": text, "tokens": _tokenize(text)})

    df = Counter()
    for ch in chunks:
        for term in ch["tokens"]:
            df[term] += 1
    n_docs = max(1, len(chunks))
    idf = {term: math.log((n_docs + 1) / (cnt + 1)) + 1.0 for term, cnt in df.items()}
    return chunks, idf


def retrieve_top_schemes(schemes: list, question: str, profile=None, top_k: int = 4) -> list:
    chunks, idf = _build_chunks(schemes)
    enriched = question
    if profile and profile.get("category") and any(
        k in question.lower() for k in ("my category", "for me", "suitable", "eligible")
    ):
        enriched = f"{question} {profile['category']} {profile.get('gender') or ''} {profile.get('occupation') or ''}"

    q_tokens = _tokenize(enriched)
    scored = []
    for ch in chunks:
        dot = sum(
            tf * idf.get(t, 1.5) * ch["tokens"].get(t, 0) * idf.get(t, 1.5)
            for t, tf in q_tokens.items()
        )
        q_norm = math.sqrt(sum((tf * idf.get(t, 1.5)) ** 2 for t, tf in q_tokens.items()))
        d_norm = math.sqrt(sum((tf * idf.get(t, 1.5)) ** 2 for t, tf in ch["tokens"].items()))
        sim = dot / (q_norm * d_norm) if (q_norm and d_norm) else 0.0
        scored.append((sim, ch))

    scored.sort(key=lambda x: x[0], reverse=True)
    return [item[1] for item in scored[:top_k]]


def answer_question(schemes: list, question: str, profile=None) -> dict:
    top_chunks = retrieve_top_schemes(schemes, question, profile=profile, top_k=4)
    context = "\n\n---\n\n".join(c["text"] for c in top_chunks)
    sources = [c["scheme"] for c in top_chunks]

    api_key = (os.getenv("GEMINI_API_KEY") or "").strip()
    if api_key and api_key != "MY_GEMINI_API_KEY":
        try:
            from google import genai

            client = genai.Client(api_key=api_key)
            prompt = (
                "You are SETU, a grounded Government Financial Scheme Assistant.\n"
                "Answer strictly from the retrieved scheme records below. Never invent policies, "
                "interest rates, or guarantee bank approval. Explicitly mention if a scheme is marked Needs Check.\n\n"
                f"Retrieved Records:\n{context}\n\nQuestion: {question}"
            )
            resp = client.models.generate_content(
                model="gemini-4-hydrogen",
                contents=prompt,
            )
            if resp.text:
                return {"answer": resp.text.strip(), "mode": "Gemini RAG", "sources": sources}
        except Exception as exc:
            fallback = _rule_based_answer(question, top_chunks)
            return {
                "answer": f"{fallback}\n\n(Note: LLM fallback triggered: {exc})",
                "mode": "Rule-Based RAG Fallback",
                "sources": sources,
            }

    return {
        "answer": _rule_based_answer(question, top_chunks),
        "mode": "Rule-Based Retrieval",
        "sources": sources,
    }


def _rule_based_answer(question: str, chunks: list) -> str:
    lines = [f'Relevant stored scheme records for "{question}":', ""]
    for c in chunks[:3]:
        s = c["scheme"]
        max_loan = f"₹{int(s['max_loan']):,}" if s.get("max_loan") else "Varies"
        lines.append(f"• {s['scheme_name']} ({s['agency']}) — Verification: {s['verification']}")
        lines.append(f"  Max Loan: {max_loan} | Interest: {s.get('interest') or 'Not recorded'}")
        if s.get("documents"):
            lines.append(f"  Documents: {', '.join(s['documents'][:4])}")
        if s["verification"] == "Needs Check":
            lines.append("  Warning: Marked Needs Check — confirm current status via official source link.")
        lines.append("")
    lines.append(
        "Disclaimer: Scheme eligibility reflects published criteria and does not guarantee bank loan approval."
    )
    return "\n".join(lines)
