import { describe, expect, it } from "vitest";
import { splitTextForSpeech } from "~/lib/speechChunks";

describe("splitTextForSpeech", () => {
  it("returns an empty list for blank text", () => {
    expect(splitTextForSpeech("  \n ")).toEqual([]);
  });

  it("keeps short text in a single chunk", () => {
    expect(splitTextForSpeech("Olá. Tudo bem?")).toEqual(["Olá. Tudo bem?"]);
  });

  it("splits long text into chunks within the limit", () => {
    const text = Array.from({ length: 30 }, (_, i) => `Frase número ${i}.`).join(" ");
    const chunks = splitTextForSpeech(text, 100);
    expect(chunks.length).toBeGreaterThan(1);
    expect(chunks.every((c) => c.length <= 100)).toBe(true);
  });

  it("breaks a very long sentence by words", () => {
    const chunks = splitTextForSpeech("palavra ".repeat(60).trim(), 50);
    expect(chunks.every((c) => c.length <= 50)).toBe(true);
  });

  it("does not split numbers at thousands separators", () => {
    expect(splitTextForSpeech("O total foi R$ 1.234,56.")).toEqual(["O total foi R$ 1.234,56."]);
  });
});
