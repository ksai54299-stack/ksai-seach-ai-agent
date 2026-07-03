export interface GroundingChunk {
  title: string;
  uri: string;
}

export interface GroundingMetadata {
  queries: string[];
  chunks: GroundingChunk[];
}

export interface Message {
  id: string;
  role: "user" | "assistant";
  content: string;
  timestamp: string;
  grounding?: GroundingMetadata;
  error?: boolean;
}

export type AssistantMode = "general" | "code" | "search" | "creative" | "math";

export interface ChatSession {
  id: string;
  title: string;
  messages: Message[];
  mode: AssistantMode;
  createdAt: string;
  updatedAt: string;
}
