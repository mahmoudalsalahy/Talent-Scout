export {};

type PuterChatRole = "system" | "assistant" | "user" | "tool";

interface PuterChatMessage {
  role: PuterChatRole;
  content: string;
}

interface PuterChatResponse {
  message?: {
    role?: string;
    content?: string;
    tool_calls?: unknown[];
  };
}

interface PuterModelDescriptor {
  id?: string;
  provider?: string;
  aliases?: string[];
}

interface PuterGlobal {
  ai: {
    chat: (
      promptOrMessages: string | PuterChatMessage[],
      testModeOrOptions?: boolean | Record<string, unknown>,
      maybeOptions?: Record<string, unknown>
    ) => Promise<PuterChatResponse | string>;
    listModels?: (provider?: string | null) => Promise<PuterModelDescriptor[]>;
  };
  auth?: {
    isSignedIn?: () => boolean;
    signIn?: (options?: { attempt_temp_user_creation?: boolean }) => Promise<unknown>;
  };
}

declare global {
  interface Window {
    puter?: PuterGlobal;
  }

  const puter: PuterGlobal | undefined;
}
