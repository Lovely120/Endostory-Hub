import type { TaskPriority } from "@/types";
import { invokeFunction } from "./base";

export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

export interface ProposedTask {
  title: string;
  description?: string;
  priority?: TaskPriority;
  due_date?: string;
  project_id?: string | null;
}

export interface AiReply {
  reply: string;
  tasks: ProposedTask[];
  truncated?: boolean;
}

export function getAiStatus() {
  return invokeFunction<{ configured: boolean; model: string | null }>("ai-assistant", { action: "status" });
}

export function askAssistant(messages: ChatMessage[], projectId: string | null) {
  return invokeFunction<AiReply>("ai-assistant", { messages, project_id: projectId });
}
