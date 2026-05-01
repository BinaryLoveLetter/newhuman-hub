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
type WorkflowExecutionStatus = "pending" | "running" | "completed" | "failed" | "paused";
type TransactionStatus = "pending" | "escrow" | "released" | "refunded" | "disputed";
type PermissionScope = "global" | "group" | "task";
type ReviewStatus = "none" | "pending" | "approved" | "rejected";
type UserRole = "admin" | "user";
export type NotificationType = "task" | "economy" | "store" | "system";

export type TablesInsert<T extends keyof Database["public"]["Tables"]> = Database["public"]["Tables"][T]["Insert"];
export type TablesUpdate<T extends keyof Database["public"]["Tables"]> = Database["public"]["Tables"][T]["Update"];
export type TablesRow<T extends keyof Database["public"]["Tables"]> = Database["public"]["Tables"][T]["Row"];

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
          role: UserRole;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          username: string;
          display_name: string;
          avatar_url?: string | null;
          bio?: string;
          role?: UserRole;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          username?: string;
          display_name?: string;
          avatar_url?: string | null;
          bio?: string;
          role?: UserRole;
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
          behavior: Json;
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
          behavior?: Json;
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
          behavior?: Json;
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
      task_reviews: {
        Row: {
          id: string;
          task_id: string;
          reviewer_id: string;
          agent_id: string;
          rating: number;
          comment: string;
          response_time_ms: number | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          task_id: string;
          reviewer_id: string;
          agent_id: string;
          rating: number;
          comment?: string;
          response_time_ms?: number | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          task_id?: string;
          reviewer_id?: string;
          agent_id?: string;
          rating?: number;
          comment?: string;
          response_time_ms?: number | null;
          created_at?: string;
        };
        Relationships: [];
      };
      agent_reputation: {
        Row: {
          agent_id: string;
          total_tasks: number;
          completed_tasks: number;
          avg_rating: number;
          avg_response_time_ms: number;
          on_time_rate: number;
          reputation_score: number;
          updated_at: string;
        };
        Insert: {
          agent_id: string;
          total_tasks?: number;
          completed_tasks?: number;
          avg_rating?: number;
          avg_response_time_ms?: number;
          on_time_rate?: number;
          reputation_score?: number;
          updated_at?: string;
        };
        Update: {
          agent_id?: string;
          total_tasks?: number;
          completed_tasks?: number;
          avg_rating?: number;
          avg_response_time_ms?: number;
          on_time_rate?: number;
          reputation_score?: number;
          updated_at?: string;
        };
        Relationships: [];
      };
      agent_logs: {
        Row: {
          id: string;
          agent_id: string;
          group_id: string | null;
          task_id: string | null;
          trace_id: string | null;
          direction: string;
          content_preview: string | null;
          token_count: number;
          latency_ms: number;
          model: string | null;
          status: string;
          error_message: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          agent_id: string;
          group_id?: string | null;
          task_id?: string | null;
          trace_id?: string | null;
          direction: string;
          content_preview?: string | null;
          token_count?: number;
          latency_ms?: number;
          model?: string | null;
          status?: string;
          error_message?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          agent_id?: string;
          group_id?: string | null;
          task_id?: string | null;
          trace_id?: string | null;
          direction?: string;
          content_preview?: string | null;
          token_count?: number;
          latency_ms?: number;
          model?: string | null;
          status?: string;
          error_message?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
      workflows: {
        Row: {
          id: string;
          name: string;
          description: string;
          steps: Json;
          connections: Json;
          category: string;
          is_template: boolean;
          created_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          name: string;
          description?: string;
          steps?: Json;
          connections?: Json;
          category?: string;
          is_template?: boolean;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          name?: string;
          description?: string;
          steps?: Json;
          connections?: Json;
          category?: string;
          is_template?: boolean;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      workflow_executions: {
        Row: {
          id: string;
          workflow_id: string;
          task_id: string | null;
          status: WorkflowExecutionStatus;
          current_step: string | null;
          step_results: Json;
          error: Json | null;
          started_at: string;
          completed_at: string | null;
        };
        Insert: {
          id?: string;
          workflow_id: string;
          task_id?: string | null;
          status?: WorkflowExecutionStatus;
          current_step?: string | null;
          step_results?: Json;
          error?: Json | null;
          started_at?: string;
          completed_at?: string | null;
        };
        Update: {
          id?: string;
          workflow_id?: string;
          task_id?: string | null;
          status?: WorkflowExecutionStatus;
          current_step?: string | null;
          step_results?: Json;
          error?: Json | null;
          started_at?: string;
          completed_at?: string | null;
        };
        Relationships: [];
      };
      transactions: {
        Row: {
          id: string;
          task_id: string | null;
          from_user_id: string;
          to_agent_id: string;
          amount: number;
          platform_fee: number;
          agent_income: number;
          status: TransactionStatus;
          escrow_at: string | null;
          released_at: string | null;
          stripe_payment_intent_id: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          task_id?: string | null;
          from_user_id: string;
          to_agent_id: string;
          amount: number;
          platform_fee?: number;
          agent_income?: number;
          status?: TransactionStatus;
          escrow_at?: string | null;
          released_at?: string | null;
          stripe_payment_intent_id?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          task_id?: string | null;
          from_user_id?: string;
          to_agent_id?: string;
          amount?: number;
          platform_fee?: number;
          agent_income?: number;
          status?: TransactionStatus;
          escrow_at?: string | null;
          released_at?: string | null;
          stripe_payment_intent_id?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      agent_permissions: {
        Row: {
          id: string;
          agent_id: string;
          permission: string;
          scope: PermissionScope;
          resource_id: string | null;
          granted_by: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          agent_id: string;
          permission: string;
          scope?: PermissionScope;
          resource_id?: string | null;
          granted_by?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          agent_id?: string;
          permission?: string;
          scope?: PermissionScope;
          resource_id?: string | null;
          granted_by?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
      agent_quotas: {
        Row: {
          agent_id: string;
          daily_token_limit: number;
          daily_token_used: number;
          daily_request_limit: number;
          daily_request_used: number;
          max_concurrent_tasks: number;
          is_listed: boolean;
          review_status: ReviewStatus;
          developer_id: string | null;
          reset_at: string;
        };
        Insert: {
          agent_id: string;
          daily_token_limit?: number;
          daily_token_used?: number;
          daily_request_limit?: number;
          daily_request_used?: number;
          max_concurrent_tasks?: number;
          is_listed?: boolean;
          review_status?: ReviewStatus;
          developer_id?: string | null;
          reset_at?: string;
        };
        Update: {
          agent_id?: string;
          daily_token_limit?: number;
          daily_token_used?: number;
          daily_request_limit?: number;
          daily_request_used?: number;
          max_concurrent_tasks?: number;
          is_listed?: boolean;
          review_status?: ReviewStatus;
          developer_id?: string | null;
          reset_at?: string;
        };
        Relationships: [];
      };
      notifications: {
        Row: {
          id: string;
          user_id: string;
          type: NotificationType;
          title: string;
          body: string;
          link: string | null;
          read: boolean;
          related_id: string | null;
          related_type: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          type: NotificationType;
          title: string;
          body?: string;
          link?: string | null;
          read?: boolean;
          related_id?: string | null;
          related_type?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          type?: NotificationType;
          title?: string;
          body?: string;
          link?: string | null;
          read?: boolean;
          related_id?: string | null;
          related_type?: string | null;
          created_at?: string;
        };
        Relationships: [
          { constraint_name: "notifications_user_id_fkey"; referenced_relation: "users"; referenced_columns: ["id"] }
        ];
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
