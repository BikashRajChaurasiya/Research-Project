// Simple TF-based cosine similarity — no external embedding API required.
// Intentional design choice (see blueprint Gap Fix #2): this is labeled an
// "Internal Text-Similarity Check", not a claim of true semantic/vector search.

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 2);
}

function termFrequency(tokens: string[]): Map<string, number> {
  const tf = new Map<string, number>();
  for (const t of tokens) tf.set(t, (tf.get(t) || 0) + 1);
  return tf;
}

export function cosineSimilarity(textA: string, textB: string): number {
  const tfA = termFrequency(tokenize(textA));
  const tfB = termFrequency(tokenize(textB));

  const allTerms = new Set([...tfA.keys(), ...tfB.keys()]);
  let dot = 0;
  let magA = 0;
  let magB = 0;

  for (const term of allTerms) {
    const a = tfA.get(term) || 0;
    const b = tfB.get(term) || 0;
    dot += a * b;
    magA += a * a;
    magB += b * b;
  }

  if (magA === 0 || magB === 0) return 0;
  return dot / (Math.sqrt(magA) * Math.sqrt(magB));
}
