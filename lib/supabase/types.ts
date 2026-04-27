// Hand-rolled types matching `supabase gen types typescript` output structure.
// Replace this file with the real generated version once your Supabase project
// is provisioned:
//   npx supabase gen types typescript --project-id <id> > lib/supabase/types.ts

export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  public: {
    Tables: {
      households: {
        Row: { id: string; name: string; created_by: string; created_at: string; updated_at: string };
        Insert: { id?: string; name: string; created_by: string; created_at?: string; updated_at?: string };
        Update: { id?: string; name?: string; created_by?: string; created_at?: string; updated_at?: string };
        Relationships: [];
      };
      household_members: {
        Row: { household_id: string; user_id: string; role: "owner" | "member"; created_at: string };
        Insert: { household_id: string; user_id: string; role?: "owner" | "member"; created_at?: string };
        Update: { household_id?: string; user_id?: string; role?: "owner" | "member"; created_at?: string };
        Relationships: [];
      };
      household_invites: {
        Row: { id: string; household_id: string; email: string; token: string; invited_by: string; expires_at: string; accepted_at: string | null; created_at: string };
        Insert: { id?: string; household_id: string; email: string; token: string; invited_by: string; expires_at?: string; accepted_at?: string | null; created_at?: string };
        Update: { id?: string; household_id?: string; email?: string; token?: string; invited_by?: string; expires_at?: string; accepted_at?: string | null; created_at?: string };
        Relationships: [];
      };
      areas: {
        Row: { id: string; household_id: string; name: string; icon: string; color: string; sort_order: number; is_default: boolean; created_at: string; updated_at: string };
        Insert: { id?: string; household_id: string; name: string; icon?: string; color?: string; sort_order?: number; is_default?: boolean; created_at?: string; updated_at?: string };
        Update: { id?: string; household_id?: string; name?: string; icon?: string; color?: string; sort_order?: number; is_default?: boolean; created_at?: string; updated_at?: string };
        Relationships: [];
      };
      categories: {
        Row: { id: string; household_id: string; name: string; color: string; created_at: string };
        Insert: { id?: string; household_id: string; name: string; color?: string; created_at?: string };
        Update: { id?: string; household_id?: string; name?: string; color?: string; created_at?: string };
        Relationships: [];
      };
      items: {
        Row: {
          id: string; household_id: string; area_id: string; category_id: string | null;
          name: string; brand: string | null; quantity: number; unit: string;
          expiration_date: string | null; purchased_at: string | null;
          low_stock_threshold: number | null; notes: string | null; primary_photo_path: string | null;
          is_low: boolean; created_by: string | null;
          created_at: string; updated_at: string; deleted_at: string | null;
        };
        Insert: {
          id?: string; household_id: string; area_id: string; category_id?: string | null;
          name: string; brand?: string | null; quantity?: number; unit?: string;
          expiration_date?: string | null; purchased_at?: string | null;
          low_stock_threshold?: number | null; notes?: string | null; primary_photo_path?: string | null;
          created_by?: string | null;
          created_at?: string; updated_at?: string; deleted_at?: string | null;
        };
        Update: {
          id?: string; household_id?: string; area_id?: string; category_id?: string | null;
          name?: string; brand?: string | null; quantity?: number; unit?: string;
          expiration_date?: string | null; purchased_at?: string | null;
          low_stock_threshold?: number | null; notes?: string | null; primary_photo_path?: string | null;
          created_by?: string | null;
          created_at?: string; updated_at?: string; deleted_at?: string | null;
        };
        Relationships: [];
      };
      scans: {
        Row: {
          id: string; household_id: string; area_id: string; created_by: string;
          status: "pending" | "reviewed" | "discarded"; model: string;
          prompt_tokens: number; completion_tokens: number; cache_read_tokens: number;
          cost_usd: number; raw_response: Json | null;
          created_at: string; reviewed_at: string | null;
        };
        Insert: {
          id?: string; household_id: string; area_id: string; created_by: string;
          status?: "pending" | "reviewed" | "discarded"; model: string;
          prompt_tokens?: number; completion_tokens?: number; cache_read_tokens?: number;
          cost_usd?: number; raw_response?: Json | null;
          created_at?: string; reviewed_at?: string | null;
        };
        Update: {
          id?: string; status?: "pending" | "reviewed" | "discarded";
          prompt_tokens?: number; completion_tokens?: number; cache_read_tokens?: number;
          cost_usd?: number; raw_response?: Json | null; reviewed_at?: string | null;
        };
        Relationships: [];
      };
      scan_photos: {
        Row: { id: string; scan_id: string; household_id: string; storage_path: string; sha256: string | null; width: number | null; height: number | null; created_at: string };
        Insert: { id?: string; scan_id: string; household_id?: string; storage_path: string; sha256?: string | null; width?: number | null; height?: number | null; created_at?: string };
        Update: { id?: string; sha256?: string | null; width?: number | null; height?: number | null };
        Relationships: [];
      };
      scan_detections: {
        Row: {
          id: string; scan_id: string; household_id: string; item_id: string | null;
          name: string; brand: string | null; quantity: number; unit: string;
          expiration_date: string | null; category_guess: string | null; confidence: number | null;
          evidence: string | null; accepted: boolean | null; created_at: string;
        };
        Insert: {
          id?: string; scan_id: string; household_id?: string; item_id?: string | null;
          name: string; brand?: string | null; quantity?: number; unit?: string;
          expiration_date?: string | null; category_guess?: string | null; confidence?: number | null;
          evidence?: string | null; accepted?: boolean | null; created_at?: string;
        };
        Update: { id?: string; item_id?: string | null; accepted?: boolean | null };
        Relationships: [];
      };
      shopping_list_items: {
        Row: { id: string; household_id: string; name: string; quantity: number; unit: string; linked_item_id: string | null; added_by: string | null; completed_at: string | null; created_at: string };
        Insert: { id?: string; household_id: string; name: string; quantity?: number; unit?: string; linked_item_id?: string | null; added_by?: string | null; completed_at?: string | null; created_at?: string };
        Update: { id?: string; name?: string; quantity?: number; unit?: string; linked_item_id?: string | null; completed_at?: string | null };
        Relationships: [];
      };
      audit_log: {
        Row: { id: number; household_id: string; user_id: string | null; action: string; entity: string; entity_id: string | null; diff: Json | null; created_at: string };
        Insert: { id?: number; household_id: string; user_id?: string | null; action: string; entity: string; entity_id?: string | null; diff?: Json | null; created_at?: string };
        Update: { id?: number };
        Relationships: [];
      };
      usage_ledger: {
        Row: { id: number; household_id: string; user_id: string | null; scan_id: string | null; model: string; prompt_tokens: number; completion_tokens: number; cache_read_tokens: number; cost_usd: number; created_at: string };
        Insert: { id?: number; household_id: string; user_id?: string | null; scan_id?: string | null; model: string; prompt_tokens?: number; completion_tokens?: number; cache_read_tokens?: number; cost_usd?: number; created_at?: string };
        Update: { id?: number };
        Relationships: [];
      };
    };
    Views: { [_ in never]: never };
    Functions: {
      is_household_member: { Args: { h: string }; Returns: boolean };
    };
    Enums: {
      household_role: "owner" | "member";
      scan_status: "pending" | "reviewed" | "discarded";
    };
    CompositeTypes: { [_ in never]: never };
  };
};
