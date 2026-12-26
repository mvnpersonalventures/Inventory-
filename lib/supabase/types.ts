// Hand-rolled types matching `supabase gen types typescript` output structure.
// Replace this file with the real generated version once your Supabase project
// is provisioned:
//   npx supabase gen types typescript --project-id <id> > lib/supabase/types.ts

import type { RoomLayout } from "@/lib/house/space";

export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

type AreaKind = "room" | "outdoor" | "storage";

export type Database = {
  public: {
    Tables: {
      households: {
        Row: { id: string; name: string; created_by: string | null; year_built: number | null; square_feet: number | null; created_at: string; updated_at: string };
        Insert: { id?: string; name: string; created_by: string; year_built?: number | null; square_feet?: number | null; created_at?: string; updated_at?: string };
        Update: { id?: string; name?: string; created_by?: string; year_built?: number | null; square_feet?: number | null; created_at?: string; updated_at?: string };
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
        Row: { layout: RoomLayout | null; size_estimated: boolean; floor_color: string | null; wall_color: string | null; floor_material: string | null; kind: AreaKind; parent_id: string | null; floor: number | null; x: number | null; y: number | null; w: number | null; d: number | null; id: string; household_id: string; name: string; icon: string; color: string; sort_order: number; is_default: boolean; created_at: string; updated_at: string };
        Insert: { layout?: RoomLayout | null; size_estimated?: boolean; floor_color?: string | null; wall_color?: string | null; floor_material?: string | null; kind?: AreaKind; parent_id?: string | null; floor?: number | null; x?: number | null; y?: number | null; w?: number | null; d?: number | null; id?: string; household_id: string; name: string; icon?: string; color?: string; sort_order?: number; is_default?: boolean; created_at?: string; updated_at?: string };
        Update: { layout?: RoomLayout | null; size_estimated?: boolean; floor_color?: string | null; wall_color?: string | null; floor_material?: string | null; kind?: AreaKind; parent_id?: string | null; floor?: number | null; x?: number | null; y?: number | null; w?: number | null; d?: number | null; id?: string; household_id?: string; name?: string; icon?: string; color?: string; sort_order?: number; is_default?: boolean; created_at?: string; updated_at?: string };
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
          id: string; household_id: string; area_id: string; created_by: string | null;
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
        Row: { id: string; household_id: string; name: string; quantity: number; unit: string; linked_item_id: string | null; added_by: string | null; completed_at: string | null; created_at: string; task_id: string | null; auto: boolean; stocked_at: string | null };
        Insert: { id?: string; household_id: string; name: string; quantity?: number; unit?: string; linked_item_id?: string | null; added_by?: string | null; completed_at?: string | null; created_at?: string; task_id?: string | null };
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
      area_photos: {
        Row: { id: string; household_id: string; area_id: string | null; width: number; height: number; position: number; created_at: string };
        Insert: { id?: string; household_id: string; area_id?: string | null; width: number; height: number; position?: number; created_at?: string };
        Update: { area_id?: string | null; position?: number };
        Relationships: [];
      };
      assets: {
        Row: { id: string; created_at: string; updated_at: string; household_id: string; kind: string; name: string; area_id: string | null; brand: string | null; model: string | null; serial: string | null; installed_on: string | null; condition: "good" | "fair" | "poor"; life_years: number | null; replacement_cost: number | null; warranty_until: string | null; notes: string | null; retired_at: string | null; photo_id: string | null; pin_x: number | null; pin_y: number | null };
        Insert: { household_id: string; kind: string; name: string; area_id?: string | null; brand?: string | null; model?: string | null; serial?: string | null; installed_on?: string | null; condition?: "good" | "fair" | "poor"; life_years?: number | null; replacement_cost?: number | null; warranty_until?: string | null; notes?: string | null; retired_at?: string | null; photo_id?: string | null; pin_x?: number | null; pin_y?: number | null; id?: string; created_at?: string; updated_at?: string };
        Update: { id?: string; created_at?: string; updated_at?: string; household_id?: string; kind?: string; name?: string; area_id?: string | null; brand?: string | null; model?: string | null; serial?: string | null; installed_on?: string | null; condition?: "good" | "fair" | "poor"; life_years?: number | null; replacement_cost?: number | null; warranty_until?: string | null; notes?: string | null; retired_at?: string | null; photo_id?: string | null; pin_x?: number | null; pin_y?: number | null };
        Relationships: [];
      };
      maintenance_tasks: {
        Row: { id: string; created_at: string; updated_at: string; household_id: string; title: string; interval_days: number; next_due_on: string; asset_id: string | null; area_id: string | null; last_done_on: string | null; est_minutes: number | null; est_cost: number | null; supplies: string | null; part_item_id: string | null };
        Insert: { household_id: string; title: string; interval_days: number; next_due_on: string; asset_id?: string | null; area_id?: string | null; last_done_on?: string | null; est_minutes?: number | null; est_cost?: number | null; supplies?: string | null; id?: string; created_at?: string; updated_at?: string };
        Update: { id?: string; created_at?: string; updated_at?: string; household_id?: string; title?: string; interval_days?: number; next_due_on?: string; asset_id?: string | null; area_id?: string | null; last_done_on?: string | null; est_minutes?: number | null; est_cost?: number | null; supplies?: string | null };
        Relationships: [];
      };
      maintenance_log: {
        Row: { id: string; created_at: string; household_id: string; task_id: string; done_on: string; cost: number | null; notes: string | null; done_by: string | null };
        Insert: { household_id: string; task_id: string; done_on: string; cost?: number | null; notes?: string | null; done_by?: string | null; id?: string; created_at?: string };
        Update: { id?: string; created_at?: string; household_id?: string; task_id?: string; done_on?: string; cost?: number | null; notes?: string | null; done_by?: string | null };
        Relationships: [];
      };
      projects: {
        Row: { id: string; created_at: string; updated_at: string; household_id: string; title: string; area_id: string | null; asset_id: string | null; kind: "todo" | "repair" | "remodel"; status: "idea" | "planned" | "in_progress" | "done"; priority: number; est_minutes: number | null; est_cost: number | null; due_on: string | null; notes: string | null; completed_at: string | null; created_by: string | null };
        Insert: { household_id: string; title: string; area_id?: string | null; asset_id?: string | null; kind?: "todo" | "repair" | "remodel"; status?: "idea" | "planned" | "in_progress" | "done"; priority?: number; est_minutes?: number | null; est_cost?: number | null; due_on?: string | null; notes?: string | null; completed_at?: string | null; created_by?: string | null; id?: string; created_at?: string; updated_at?: string };
        Update: { id?: string; created_at?: string; updated_at?: string; household_id?: string; title?: string; area_id?: string | null; asset_id?: string | null; kind?: "todo" | "repair" | "remodel"; status?: "idea" | "planned" | "in_progress" | "done"; priority?: number; est_minutes?: number | null; est_cost?: number | null; due_on?: string | null; notes?: string | null; completed_at?: string | null; created_by?: string | null };
        Relationships: [];
      };
      home_notes: {
        Row: { id: string; household_id: string; title: string; body: string | null; phone: string | null; urgent: boolean; created_at: string; updated_at: string };
        Insert: { household_id: string; title: string; body?: string | null; phone?: string | null; urgent?: boolean };
        Update: { title?: string; body?: string | null; phone?: string | null; urgent?: boolean };
        Relationships: [];
      };
      push_subscriptions: {
        Row: { created_at: string; endpoint: string; user_id: string; household_id: string | null; p256dh: string; auth: string; last_notified_on: string | null };
        Insert: { endpoint: string; user_id: string; household_id: string; p256dh: string; auth: string; last_notified_on?: string | null; created_at?: string };
        Update: { created_at?: string; endpoint?: string; user_id?: string; household_id?: string; p256dh?: string; auth?: string; last_notified_on?: string | null };
        Relationships: [];
      };
    };
    Views: { [_ in never]: never };
    Functions: {
      is_household_member: { Args: { h: string }; Returns: boolean };
      set_bought: { Args: { p_row: string; p_bought: boolean; p_today: string }; Returns: { area_id: string | null }[] };
      put_away: { Args: { p_row: string; p_area: string | null; p_today: string }; Returns: undefined };
      undo_maintenance: { Args: { p_task: string }; Returns: boolean };
      replace_asset: { Args: { p_asset: string; p_installed: string; p_brand: string | null; p_model: string | null; p_today: string }; Returns: string | null };
      manage_member: { Args: { p_household: string; p_user: string; p_action: "remove" | "owner" }; Returns: "ok" | "forbidden" | "missing" | "alone" };
      delete_area: { Args: { p_area: string; p_move_to: string | null }; Returns: boolean };
      complete_maintenance: { Args: { p_task: string; p_done_on: string; p_cost?: number | null }; Returns: string | null };
      save_house: { Args: { p_household: string; p: { [key: string]: object[] } }; Returns: undefined };
      homes_only_mine: { Args: { p_user: string }; Returns: string[] };
      erase_user: { Args: { p_user: string }; Returns: undefined };
      ai_usage: { Args: { p_household: string; p_user: string }; Returns: { month_cost: number; user_calls_last_hour: number }[] };
    };
    Enums: {
      household_role: "owner" | "member";
      scan_status: "pending" | "reviewed" | "discarded";
    };
    CompositeTypes: { [_ in never]: never };
  };
};
