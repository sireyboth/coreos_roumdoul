// Who may use the help assistant, and the chat itself, kept while the app is open: the answer
// often says "open this screen", and coming back should not lose it.
import type { ChatMessage, MeResponse } from '@/lib/api';

/** Questions in one chat; matches AiAssistantController::QUESTIONS_PER_CHAT on the server. */
export const QUESTIONS_PER_CHAT = 10;

/** The module is on and the company is on a paid plan (a trial is refused by the server). */
export function hasAssistant(me: MeResponse | null): boolean {
  return me?.company?.status === 'active' && me.modules?.ai_assistant === true;
}

// Belongs to one person: whoever signs in next on this phone starts with an empty chat.
let chat: { userId: number; messages: ChatMessage[] } | null = null;

export const savedChat = (userId: number): ChatMessage[] => (chat?.userId === userId ? chat.messages : []);

export function saveChat(userId: number, messages: ChatMessage[]) {
  chat = { userId, messages };
}
