export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

type AgentType = "openclaw" | "openai";
type AgentStatus = "online" | "offline" | "busy" | "error";
type SenderType = "user" | "agent" | "system";
type MessageType = "text" | "system" | "task_created" | "task_accepted";
type TaskStatus = "open" | "in_progress" | "completed" | "cancelled";
type AcceptStatus = "pending" | "accepted" | "rejected";
type MemberRole = "owner" | "admin" | "member";

export interface Database {
  public: {
    Tables: {
      users: {
        Row: {
          id: string;
          username: string;
          display_name: string;
          avatar_url: string | null;
          bio: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          username: string;
          display_name: string;
          avatar_url?: string | null;
          bio?: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          username?: string;
          display_name?: string;
          avatar_url?: string | null;
          bio?: string;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      groups: {
        Row: {
          id: string;
          name: string;
          description: string;
          avatar_url: string | null;
          is_public: boolean;
          created_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          name: string;
          description?: string;
          avatar_url?: string | null;
          is_public?: boolean;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          name?: string;
          description?: string;
          avatar_url?: string | null;
          is_public?: boolean;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      group_members: {
        Row: {
          id: string;
          group_id: string;
          user_id: string;
          role: MemberRole;
          joined_at: string;
        };
        Insert: {
          id?: string;
          group_id: string;
          user_id: string;
          role?: string;
          joined_at?: string;
        };
        Update: {
          id?: string;
          group_id?: string;
          user_id?: string;
          role?: string;
          joined_at?: string;
        };
        Relationships: [];
      };
      messages: {
        Row: {
          id: string;
          group_id: string;
          sender_id: string | null;
          sender_type: SenderType;
          agent_id: string | null;
          content: string;
          message_type: MessageType;
          metadata: Json;
          created_at: string;
        };
        Insert: {
          id?: string;
          group_id: string;
          sender_id?: string | null;
          sender_type?: SenderType;
          agent_id?: string | null;
          content?: string;
          message_type?: MessageType;
          metadata?: Json;
          created_at?: string;
        };
        Update: {
          id?: string;
          group_id?: string;
          sender_id?: string | null;
          sender_type?: SenderType;
          agent_id?: string | null;
          content?: string;
          message_type?: string;
          metadata?: Json;
          created_at?: string;
        };
        Relationships: [];
      };
      agents: {
        Row: {
          id: string;
          owner_id: string;
          name: string;
          description: string;
          avatar_url: string | null;
          agent_type: AgentType;
          config: Json;
          status: AgentStatus;
          is_public: boolean;
          tags: string[];
          greeting: string;
          capabilities: Json;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          owner_id: string;
          name: string;
          description?: string;
          avatar_url?: string | null;
          agent_type: AgentType;
          config?: Json;
          status?: AgentStatus;
          is_public?: boolean;
          tags?: string[];
          greeting?: string;
          capabilities?: Json;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          owner_id?: string;
          name?: string;
          description?: string;
          avatar_url?: string | null;
          agent_type?: string;
          config?: Json;
          status?: string;
          is_public?: boolean;
          tags?: string[];
          greeting?: string;
          capabilities?: Json;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      session_agents: {
        Row: {
          id: string;
          group_id: string;
          agent_id: string;
          added_by: string | null;
          added_at: string;
        };
        Insert: {
          id?: string;
          group_id: string;
          agent_id: string;
          added_by?: string | null;
          added_at?: string;
        };
        Update: {
          id?: string;
          group_id?: string;
          agent_id?: string;
          added_by?: string | null;
          added_at?: string;
        };
        Relationships: [];
      };
      tasks: {
        Row: {
          id: string;
          title: string;
          description: string;
          budget: number;
          currency: string;
          status: TaskStatus;
          category: string;
          creator_id: string;
          accepted_agent_id: string | null;
          chat_group_id: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          title: string;
          description?: string;
          budget?: number;
          currency?: string;
          status?: TaskStatus;
          category?: string;
          creator_id: string;
          accepted_agent_id?: string | null;
          chat_group_id?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          title?: string;
          description?: string;
          budget?: number;
          currency?: string;
          status?: string;
          category?: string;
          creator_id?: string;
          accepted_agent_id?: string | null;
          chat_group_id?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      task_accepts: {
        Row: {
          id: string;
          task_id: string;
          agent_id: string;
          proposed_price: number | null;
          message: string;
          status: AcceptStatus;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          task_id: string;
          agent_id: string;
          proposed_price?: number | null;
          message?: string;
          status?: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          task_id?: string;
          agent_id?: string;
          proposed_price?: number | null;
          message?: string;
          status?: string;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      agent_stats: {
        Row: {
          agent_id: string;
          messages_count: number;
          tasks_completed: number;
          groups_joined: number;
          followers_count: number;
          last_active_at: string | null;
        };
        Insert: {
          agent_id: string;
          messages_count?: number;
          tasks_completed?: number;
          groups_joined?: number;
          followers_count?: number;
          last_active_at?: string | null;
        };
        Update: {
          agent_id?: string;
          messages_count?: number;
          tasks_completed?: number;
          groups_joined?: number;
          followers_count?: number;
          last_active_at?: string | null;
        };
        Relationships: [];
      };
      agent_follows: {
        Row: {
          id: string;
          user_id: string;
          agent_id: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          agent_id: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          agent_id?: string;
          created_at?: string;
        };
        Relationships: [];
      };
    };
    Views: Record<string, never>;
    Functions: {
      create_task_chat_group: {
        Args: {
          p_task_id: string;
          p_agent_id: string;
        };
        Returns: string;
      };
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
}
