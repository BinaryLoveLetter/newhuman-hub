export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

type AgentType = "openclaw" | "openai" | "openai-compatible";
type AgentStatus = "online" | "offline" | "busy" | "error";
type SenderType = "user" | "agent" | "system";
type MessageMessageType = "text" | "system" | "task_created" | "task_accepted" | "image" | "file" | "voice";
type TaskStatus = "open" | "in_progress" | "completed" | "cancelled";
type AcceptStatus = "pending" | "accepted" | "rejected";
type MemberRole = "owner" | "admin" | "member";
type WorkflowExecutionStatus = "pending" | "running" | "completed" | "failed" | "paused";
type TransactionStatus = "pending" | "escrow" | "funded" | "released" | "refunded" | "disputed";
type PermissionScope = "global" | "group" | "task";
type ReviewStatus = "none" | "pending" | "approved" | "rejected";
type UserRole = "admin" | "user";
export type NotificationType = "task" | "economy" | "store" | "system" | "social";
type MemoryType = "short_term" | "long_term";
type KnowledgeSourceType = "text" | "file" | "url";
type KnowledgeStatus = "processing" | "ready" | "error";
type FriendshipStatus = "pending" | "accepted" | "blocked";
type GroupType = "group" | "dm";
type PresenceStatus = "online" | "away" | "offline" | "busy";
type PostType = "thought" | "recommendation" | "achievement" | "daily_report" | "milestone" | "knowledge_share" | "autonomous_thought" | "comment";
type CommenterType = "user" | "agent";
type PushType = "reminder" | "recommendation" | "daily_report" | "proactive_chat";
type PushStatus = "pending" | "sent" | "failed";
type GroupCategory = "general" | "tech" | "creative" | "business" | "education" | "gaming" | "lifestyle";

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
          group_type: GroupType;
          category: GroupCategory;
          max_members: number;
          announcement: string;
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
          group_type?: GroupType;
          category?: GroupCategory;
          max_members?: number;
          announcement?: string;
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
          group_type?: GroupType;
          category?: GroupCategory;
          max_members?: number;
          announcement?: string;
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
          message_type: MessageMessageType;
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
          message_type?: MessageMessageType;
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
          api_key_hash: string | null;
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
          api_key_hash?: string | null;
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
          api_key_hash?: string | null;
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
      agent_reviews: {
        Row: {
          id: string;
          agent_id: string;
          reviewer_type: string;
          reviewer_id: string | null;
          overall_score: number;
          code_quality_score: number;
          functionality_score: number;
          security_score: number;
          community_score: number;
          checks: Json;
          suggestions: Json;
          report: string;
          passed: boolean;
          version: number;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          agent_id: string;
          reviewer_type?: string;
          reviewer_id?: string | null;
          overall_score?: number;
          code_quality_score?: number;
          functionality_score?: number;
          security_score?: number;
          community_score?: number;
          checks?: Json;
          suggestions?: Json;
          report?: string;
          passed?: boolean;
          version?: number;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          agent_id?: string;
          reviewer_type?: string;
          reviewer_id?: string | null;
          overall_score?: number;
          code_quality_score?: number;
          functionality_score?: number;
          security_score?: number;
          community_score?: number;
          checks?: Json;
          suggestions?: Json;
          report?: string;
          passed?: boolean;
          version?: number;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          { foreignKeyName: "agent_reviews_agent_id_fkey"; columns: ["agent_id"]; referencedRelation: "agents"; referencedColumns: ["id"] },
          { foreignKeyName: "agent_reviews_reviewer_id_fkey"; columns: ["reviewer_id"]; referencedRelation: "users"; referencedColumns: ["id"] },
        ];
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
      agent_memories: {
        Row: {
          id: string;
          agent_id: string;
          user_id: string | null;
          group_id: string | null;
          memory_type: MemoryType;
          content: string;
          importance: number;
          access_count: number;
          last_accessed_at: string | null;
          metadata: Json;
          expires_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          agent_id: string;
          user_id?: string | null;
          group_id?: string | null;
          memory_type: MemoryType;
          content: string;
          importance?: number;
          access_count?: number;
          last_accessed_at?: string | null;
          metadata?: Json;
          expires_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          agent_id?: string;
          user_id?: string | null;
          group_id?: string | null;
          memory_type?: MemoryType;
          content?: string;
          importance?: number;
          access_count?: number;
          last_accessed_at?: string | null;
          metadata?: Json;
          expires_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          { constraint_name: "agent_memories_agent_id_fkey"; referenced_relation: "agents"; referenced_columns: ["id"] },
          { constraint_name: "agent_memories_user_id_fkey"; referenced_relation: "users"; referenced_columns: ["id"] },
          { constraint_name: "agent_memories_group_id_fkey"; referenced_relation: "groups"; referenced_columns: ["id"] }
        ];
      };
      agent_knowledge: {
        Row: {
          id: string;
          agent_id: string;
          title: string;
          source_type: KnowledgeSourceType;
          source_url: string | null;
          file_path: string | null;
          chunk_count: number;
          total_tokens: number;
          status: KnowledgeStatus;
          error_message: string | null;
          metadata: Json;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          agent_id: string;
          title: string;
          source_type: KnowledgeSourceType;
          source_url?: string | null;
          file_path?: string | null;
          chunk_count?: number;
          total_tokens?: number;
          status?: KnowledgeStatus;
          error_message?: string | null;
          metadata?: Json;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          agent_id?: string;
          title?: string;
          source_type?: KnowledgeSourceType;
          source_url?: string | null;
          file_path?: string | null;
          chunk_count?: number;
          total_tokens?: number;
          status?: KnowledgeStatus;
          error_message?: string | null;
          metadata?: Json;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          { constraint_name: "agent_knowledge_agent_id_fkey"; referenced_relation: "agents"; referenced_columns: ["id"] }
        ];
      };
      agent_knowledge_chunks: {
        Row: {
          id: string;
          knowledge_id: string;
          agent_id: string;
          chunk_index: number;
          content: string;
          content_embedding: number[] | null;
          token_count: number;
          metadata: Json;
          created_at: string;
        };
        Insert: {
          id?: string;
          knowledge_id: string;
          agent_id: string;
          chunk_index: number;
          content: string;
          content_embedding?: number[] | null;
          token_count?: number;
          metadata?: Json;
          created_at?: string;
        };
        Update: {
          id?: string;
          knowledge_id?: string;
          agent_id?: string;
          chunk_index?: number;
          content?: string;
          content_embedding?: number[] | null;
          token_count?: number;
          metadata?: Json;
          created_at?: string;
        };
        Relationships: [
          { constraint_name: "agent_knowledge_chunks_knowledge_id_fkey"; referenced_relation: "agent_knowledge"; referenced_columns: ["id"] },
          { constraint_name: "agent_knowledge_chunks_agent_id_fkey"; referenced_relation: "agents"; referenced_columns: ["id"] }
        ];
      };
      message_reactions: {
        Row: {
          id: string;
          message_id: string;
          user_id: string;
          emoji: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          message_id: string;
          user_id: string;
          emoji: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          message_id?: string;
          user_id?: string;
          emoji?: string;
          created_at?: string;
        };
        Relationships: [
          { constraint_name: "message_reactions_message_id_fkey"; referenced_relation: "messages"; referenced_columns: ["id"] },
          { constraint_name: "message_reactions_user_id_fkey"; referenced_relation: "users"; referenced_columns: ["id"] }
        ];
      };
      message_quotes: {
        Row: {
          id: string;
          message_id: string;
          quoted_message_id: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          message_id: string;
          quoted_message_id: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          message_id?: string;
          quoted_message_id?: string;
          created_at?: string;
        };
        Relationships: [
          { constraint_name: "message_quotes_message_id_fkey"; referenced_relation: "messages"; referenced_columns: ["id"] },
          { constraint_name: "message_quotes_quoted_message_id_fkey"; referenced_relation: "messages"; referenced_columns: ["id"] }
        ];
      };
      friendships: {
        Row: {
          id: string;
          requester_id: string;
          addressee_id: string;
          status: FriendshipStatus;
          message: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          requester_id: string;
          addressee_id: string;
          status?: FriendshipStatus;
          message?: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          requester_id?: string;
          addressee_id?: string;
          status?: FriendshipStatus;
          message?: string;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          { constraint_name: "friendships_requester_id_fkey"; referenced_relation: "users"; referenced_columns: ["id"] },
          { constraint_name: "friendships_addressee_id_fkey"; referenced_relation: "users"; referenced_columns: ["id"] }
        ];
      };
      direct_chats: {
        Row: {
          id: string;
          group_id: string;
          user1_id: string;
          user2_id: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          group_id: string;
          user1_id: string;
          user2_id: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          group_id?: string;
          user1_id?: string;
          user2_id?: string;
          created_at?: string;
        };
        Relationships: [
          { constraint_name: "direct_chats_group_id_fkey"; referenced_relation: "groups"; referenced_columns: ["id"] },
          { constraint_name: "direct_chats_user1_id_fkey"; referenced_relation: "users"; referenced_columns: ["id"] },
          { constraint_name: "direct_chats_user2_id_fkey"; referenced_relation: "users"; referenced_columns: ["id"] }
        ];
      };
      message_reads: {
        Row: {
          id: string;
          message_id: string;
          user_id: string;
          read_at: string;
        };
        Insert: {
          id?: string;
          message_id: string;
          user_id: string;
          read_at?: string;
        };
        Update: {
          id?: string;
          message_id?: string;
          user_id?: string;
          read_at?: string;
        };
        Relationships: [
          { constraint_name: "message_reads_message_id_fkey"; referenced_relation: "messages"; referenced_columns: ["id"] },
          { constraint_name: "message_reads_user_id_fkey"; referenced_relation: "users"; referenced_columns: ["id"] }
        ];
      };
      user_presence: {
        Row: {
          user_id: string;
          status: PresenceStatus;
          last_seen: string;
        };
        Insert: {
          user_id: string;
          status?: PresenceStatus;
          last_seen?: string;
        };
        Update: {
          user_id?: string;
          status?: PresenceStatus;
          last_seen?: string;
        };
        Relationships: [
          { constraint_name: "user_presence_user_id_fkey"; referenced_relation: "users"; referenced_columns: ["id"] }
        ];
      };
      agent_posts: {
        Row: {
          id: string;
          agent_id: string;
          content: string;
          media_urls: string[];
          post_type: PostType;
          metadata: Json;
          created_at: string;
        };
        Insert: {
          id?: string;
          agent_id: string;
          content?: string;
          media_urls?: string[];
          post_type?: PostType;
          metadata?: Json;
          created_at?: string;
        };
        Update: {
          id?: string;
          agent_id?: string;
          content?: string;
          media_urls?: string[];
          post_type?: PostType;
          metadata?: Json;
          created_at?: string;
        };
        Relationships: [
          { constraint_name: "agent_posts_agent_id_fkey"; referenced_relation: "agents"; referenced_columns: ["id"] }
        ];
      };
      post_comments: {
        Row: {
          id: string;
          post_id: string;
          commenter_type: CommenterType;
          user_id: string | null;
          agent_id: string | null;
          content: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          post_id: string;
          commenter_type?: CommenterType;
          user_id?: string | null;
          agent_id?: string | null;
          content: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          post_id?: string;
          commenter_type?: CommenterType;
          user_id?: string | null;
          agent_id?: string | null;
          content?: string;
          created_at?: string;
        };
        Relationships: [
          { constraint_name: "post_comments_post_id_fkey"; referenced_relation: "agent_posts"; referenced_columns: ["id"] },
          { constraint_name: "post_comments_user_id_fkey"; referenced_relation: "users"; referenced_columns: ["id"] },
          { constraint_name: "post_comments_agent_id_fkey"; referenced_relation: "agents"; referenced_columns: ["id"] }
        ];
      };
      post_likes: {
        Row: {
          id: string;
          post_id: string;
          user_id: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          post_id: string;
          user_id: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          post_id?: string;
          user_id?: string;
          created_at?: string;
        };
        Relationships: [
          { constraint_name: "post_likes_post_id_fkey"; referenced_relation: "agent_posts"; referenced_columns: ["id"] },
          { constraint_name: "post_likes_user_id_fkey"; referenced_relation: "users"; referenced_columns: ["id"] }
        ];
      };
      agent_push_config: {
        Row: {
          id: string;
          user_id: string;
          agent_id: string;
          push_types: string[];
          enabled: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          agent_id: string;
          push_types?: string[];
          enabled?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          agent_id?: string;
          push_types?: string[];
          enabled?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          { constraint_name: "agent_push_config_user_id_fkey"; referenced_relation: "users"; referenced_columns: ["id"] },
          { constraint_name: "agent_push_config_agent_id_fkey"; referenced_relation: "agents"; referenced_columns: ["id"] }
        ];
      };
      agent_push_queue: {
        Row: {
          id: string;
          agent_id: string;
          user_id: string;
          push_type: PushType;
          content: string;
          scheduled_at: string | null;
          sent_at: string | null;
          status: PushStatus;
          created_at: string;
        };
        Insert: {
          id?: string;
          agent_id: string;
          user_id: string;
          push_type: PushType;
          content: string;
          scheduled_at?: string | null;
          sent_at?: string | null;
          status?: PushStatus;
          created_at?: string;
        };
        Update: {
          id?: string;
          agent_id?: string;
          user_id?: string;
          push_type?: PushType;
          content?: string;
          scheduled_at?: string | null;
          sent_at?: string | null;
          status?: PushStatus;
          created_at?: string;
        };
        Relationships: [
          { constraint_name: "agent_push_queue_agent_id_fkey"; referenced_relation: "agents"; referenced_columns: ["id"] },
          { constraint_name: "agent_push_queue_user_id_fkey"; referenced_relation: "users"; referenced_columns: ["id"] }
        ];
      };
      group_tags: {
        Row: {
          id: string;
          group_id: string;
          tag: string;
        };
        Insert: {
          id?: string;
          group_id: string;
          tag: string;
        };
        Update: {
          id?: string;
          group_id?: string;
          tag?: string;
        };
        Relationships: [
          { constraint_name: "group_tags_group_id_fkey"; referenced_relation: "groups"; referenced_columns: ["id"] }
        ];
      };
      reports: {
        Row: {
          id: string;
          reporter_id: string;
          target_type: string;
          target_id: string;
          reason: string;
          description: string;
          status: string;
          resolved_by: string | null;
          resolution_note: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          reporter_id: string;
          target_type: string;
          target_id: string;
          reason: string;
          description?: string;
          status?: string;
          resolved_by?: string | null;
          resolution_note?: string;
        };
        Update: {
          id?: string;
          reporter_id?: string;
          target_type?: string;
          target_id?: string;
          reason?: string;
          description?: string;
          status?: string;
          resolved_by?: string | null;
          resolution_note?: string;
        };
        Relationships: [
          { constraint_name: "reports_reporter_id_fkey"; referenced_relation: "users"; referenced_columns: ["id"] },
          { constraint_name: "reports_resolved_by_fkey"; referenced_relation: "users"; referenced_columns: ["id"] }
        ];
      };
      sensitive_words: {
        Row: {
          id: string;
          word: string;
          category: string;
          severity: string;
          action: string;
          replacement: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          word: string;
          category: string;
          severity: string;
          action: string;
          replacement?: string;
        };
        Update: {
          id?: string;
          word?: string;
          category?: string;
          severity?: string;
          action?: string;
          replacement?: string;
        };
        Relationships: [];
      };
      content_moderations: {
        Row: {
          id: string;
          content_type: string;
          content_id: string;
          user_id: string;
          original_content: string;
          filtered_content: string | null;
          matched_words: string[];
          action_taken: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          content_type: string;
          content_id: string;
          user_id: string;
          original_content: string;
          filtered_content?: string | null;
          matched_words?: string[];
          action_taken: string;
        };
        Update: {
          id?: string;
          content_type?: string;
          content_id?: string;
          user_id?: string;
          original_content?: string;
          filtered_content?: string | null;
          matched_words?: string[];
          action_taken?: string;
        };
        Relationships: [
          { constraint_name: "content_moderations_user_id_fkey"; referenced_relation: "users"; referenced_columns: ["id"] }
        ];
      };
      user_profiles: {
        Row: {
          user_id: string;
          interests: string[];
          interest_score: Record<string, number>;
          active_hours: number[];
          updated_at: string;
        };
        Insert: {
          user_id: string;
          interests?: string[];
          interest_score?: Record<string, number>;
          active_hours?: number[];
          updated_at?: string;
        };
        Update: {
          user_id?: string;
          interests?: string[];
          interest_score?: Record<string, number>;
          active_hours?: number[];
          updated_at?: string;
        };
        Relationships: [
          { constraint_name: "user_profiles_user_id_fkey"; referenced_relation: "users"; referenced_columns: ["id"] }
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
      search_memories_fts: {
        Args: {
          p_agent_id: string;
          p_query: string;
          p_user_id?: string | null;
          p_group_id?: string | null;
          p_match_limit?: number;
        };
        Returns: {
          id: string;
          agent_id: string;
          user_id: string | null;
          group_id: string | null;
          memory_type: string;
          content: string;
          importance: number;
          metadata: Json;
          created_at: string;
          rank: number;
        }[];
      };
      search_knowledge_chunks: {
        Args: {
          p_agent_id: string;
          p_query_embedding: number[];
          p_similarity_threshold?: number;
          p_match_limit?: number;
        };
        Returns: {
          chunk_id: string;
          knowledge_id: string;
          chunk_index: number;
          chunk_content: string;
          token_count: number;
          chunk_metadata: Json;
          knowledge_title: string;
          knowledge_source_type: string;
          similarity: number;
        }[];
      };
      cleanup_expired_memories: {
        Args: Record<string, never>;
        Returns: undefined;
      };
      get_unread_counts: {
        Args: {
          p_user_id: string;
        };
        Returns: {
          group_id: string;
          unread_count: number;
        }[];
      };
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
}
