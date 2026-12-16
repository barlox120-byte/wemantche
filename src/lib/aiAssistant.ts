export interface AiChatTurn {
  role: 'user' | 'assistant';
  content: string;
}

export interface GroqModelCandidate {
  id: string;
  active?: boolean;
  context_window?: number;
}

const PREFERRED_QWEN_DEEPSEEK_PREFIXES = [
  'qwen/qwen3',
  'qwen3',
  'qwen-',
  'qwen/',
  'deepseek-r1',
  'deepseek/',
  'deepseek',
];

const EXCLUDED_MODEL_SUBSTRINGS = [
  'whisper',
  'tts',
  'guard',
  'safeguard',
  'embed',
  'rerank',
  'playai',
  'orpheus',
  'distil-whisper',
];

/**
 * Supprime les blocs de raisonnement interne (<think>...</think>) émis par Qwen3 / DeepSeek-R1.
 */
export function stripModelThinkingTags(rawText: string): string {
  const input = String(rawText || '');
  // Supprime les blocs complets <think>...</think>
  let cleaned = input.replace(/<think>[\s\S]*?<\/think>/gi, '');
  // Si un bloc <think> non fermé existe (réponse tronquée), retire la partie non fermée
  cleaned = cleaned.replace(/<think>[\s\S]*$/gi, '');
  return cleaned.replace(/\n{3,}/g, '\n\n').trim();
}

/**
 * Valide et nettoie l'historique envoyé au backend IA.
 */
export function sanitizeChatHistory(rawMessages: unknown, maxTurns = 10, maxCharsPerTurn = 900): AiChatTurn[] {
  if (!Array.isArray(rawMessages)) return [];
  const out: AiChatTurn[] = [];
  for (const item of rawMessages) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const role = rec.role === 'assistant' ? 'assistant' : rec.role === 'user' ? 'user' : null;
    if (!role) continue;
    const content = String(rec.content || '')
      .replace(/\u0000/g, '')
      .trim()
      .slice(0, maxCharsPerTurn);
    if (!content) continue;
    out.push({ role, content });
  }
  const trimmed = out.slice(-maxTurns);
  // S'assure qu'il y a au moins un message utilisateur final
  while (trimmed.length > 0 && trimmed[0].role !== 'user') {
    trimmed.shift();
  }
  return trimmed;
}

/**
 * Sélectionne automatiquement le meilleur modèle Qwen ou DeepSeek disponible sur Groq.
 */
export function selectBestGroqModel(
  models: GroqModelCandidate[],
  configuredOverride?: string
): string {
  const cleanOverride = String(configuredOverride || '').trim();
  const activeModels = models.filter(m => {
    if (!m || !m.id) return false;
    if (m.active === false) return false;
    const lower = m.id.toLowerCase();
    return !EXCLUDED_MODEL_SUBSTRINGS.some(bad => lower.includes(bad));
  });

  if (cleanOverride) {
    const exactMatch = activeModels.find(m => m.id.toLowerCase() === cleanOverride.toLowerCase());
    if (exactMatch) return exactMatch.id;
    if (activeModels.length === 0) return cleanOverride;
  }

  for (const prefix of PREFERRED_QWEN_DEEPSEEK_PREFIXES) {
    const match = activeModels.find(m => m.id.toLowerCase().includes(prefix));
    if (match) return match.id;
  }

  const llamaFallback = activeModels.find(m => m.id.toLowerCase().includes('llama-3.3-70b'));
  if (llamaFallback) return llamaFallback.id;

  if (activeModels.length > 0) return activeModels[0].id;
  return cleanOverride || 'qwen/qwen3-32b';
}
