/**
 * Divide um texto longo em trechos curtos (por sentença) para a síntese de voz.
 * O Chrome interrompe silenciosamente falas muito longas, então cada trecho é
 * enfileirado como uma fala separada.
 */
export function splitTextForSpeech(text: string, maxLength = 200): string[] {
  const normalized = text.replace(/[ \t]+/g, " ").replace(/\n{2,}/g, "\n").trim();
  if (!normalized) {
    return [];
  }

  // A period between digits (1.234,56) is a thousands separator, not a sentence end.
  const sentences = normalized.match(/(?:[^.!?\n]|(?<=\d)\.(?=\d))+[.!?]*|\n/g) ?? [normalized];
  const chunks: string[] = [];
  let current = "";

  const flush = () => {
    if (current.trim()) {
      chunks.push(current.trim());
    }
    current = "";
  };

  for (const raw of sentences) {
    const sentence = raw.trim();
    if (!sentence) {
      flush();
      continue;
    }

    if (sentence.length > maxLength) {
      flush();
      let line = "";
      for (const word of sentence.split(" ")) {
        if (line && line.length + word.length + 1 > maxLength) {
          chunks.push(line);
          line = word;
        } else {
          line = line ? `${line} ${word}` : word;
        }
      }
      if (line) {
        chunks.push(line);
      }
      continue;
    }

    if (current && current.length + sentence.length + 1 > maxLength) {
      flush();
    }
    current = current ? `${current} ${sentence}` : sentence;
  }
  flush();

  return chunks;
}
