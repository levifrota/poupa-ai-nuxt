import { ref, onUnmounted } from "vue";
import { splitTextForSpeech } from "~/lib/speechChunks";

/**
 * Wrapper reativo em cima da Web Speech API (SpeechSynthesis) para leitura de
 * texto em voz alta (text-to-speech). `isSupported = false` em navegadores/SSR
 * sem suporte — a UI que consome deve esconder o botão de leitura nesse caso.
 */
export function useSpeechSynthesis(lang = "pt-BR") {
  const isSupported = typeof window !== "undefined" && "speechSynthesis" in window;
  const isSpeaking = ref(false);
  const error = ref<string | null>(null);

  // O Chrome coleta utterances sem referência e nunca dispara `onend`.
  let queue: SpeechSynthesisUtterance[] = [];
  let sessionId = 0;

  function pickVoice(): SpeechSynthesisVoice | null {
    const voices = window.speechSynthesis.getVoices();
    const base = lang.split("-")[0]!.toLowerCase();
    return (
      voices.find((v) => v.lang.replace("_", "-").toLowerCase() === lang.toLowerCase()) ??
      voices.find((v) => v.lang.toLowerCase().startsWith(base)) ??
      null
    );
  }

  function speak(text: string) {
    if (!isSupported || !text) {
      return;
    }

    const chunks = splitTextForSpeech(text);
    if (!chunks.length) {
      return;
    }

    error.value = null;
    const session = ++sessionId;
    window.speechSynthesis.cancel();

    const voice = pickVoice();
    queue = chunks.map((chunk, index) => {
      const utterance = new SpeechSynthesisUtterance(chunk);
      utterance.lang = lang;
      if (voice) {
        utterance.voice = voice;
      }
      utterance.onend = () => {
        if (session === sessionId && index === chunks.length - 1) {
          isSpeaking.value = false;
          queue = [];
        }
      };
      utterance.onerror = (event) => {
        if (session !== sessionId) {
          return;
        }
        if (event.error !== "canceled" && event.error !== "interrupted") {
          error.value =
            "Não foi possível reproduzir o áudio. Verifique se o navegador tem uma voz em português instalada.";
        }
        isSpeaking.value = false;
        queue = [];
        window.speechSynthesis.cancel();
      };
      return utterance;
    });

    // Marca como "falando" já no clique, para o botão virar "Parar leitura".
    isSpeaking.value = true;
    // Alguns navegadores deixam a fila pausada após um cancel().
    window.speechSynthesis.resume();
    for (const utterance of queue) {
      window.speechSynthesis.speak(utterance);
    }
  }

  function stop() {
    if (!isSupported) {
      return;
    }
    sessionId++;
    queue = [];
    window.speechSynthesis.cancel();
    isSpeaking.value = false;
  }

  // Evita que uma fala em andamento continue (ou fique "presa") após o
  // componente que a iniciou ser desmontado.
  onUnmounted(() => {
    stop();
  });

  return { isSupported, isSpeaking, error, speak, stop };
}
