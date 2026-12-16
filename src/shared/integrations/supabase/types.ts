export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      account_categories: {
        Row: {
          code: string
          created_at: string
          id: string
          kind: Database["public"]["Enums"]["account_kind"]
          name: string
          normal_side: Database["public"]["Enums"]["normal_side"]
          sort_order: number
        }
        Insert: {
          code: string
          created_at?: string
          id?: string
          kind: Database["public"]["Enums"]["account_kind"]
          name: string
          normal_side: Database["public"]["Enums"]["normal_side"]
          sort_order?: number
        }
        Update: {
          code?: string
          created_at?: string
          id?: string
          kind?: Database["public"]["Enums"]["account_kind"]
          name?: string
          normal_side?: Database["public"]["Enums"]["normal_side"]
          sort_order?: number
        }
        Relationships: []
      }
      account_subcategories: {
        Row: {
          category_id: string
          code: string
          created_at: string
          id: string
          name: string
          sort_order: number
        }
        Insert: {
          category_id: string
          code: string
          created_at?: string
          id?: string
          name: string
          sort_order?: number
        }
        Update: {
          category_id?: string
          code?: string
          created_at?: string
          id?: string
          name?: string
          sort_order?: number
        }
        Relationships: [
          {
            foreignKeyName: "account_subcategories_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "account_categories"
            referencedColumns: ["id"]
          },
        ]
      }
      accounts: {
        Row: {
          code: string
          created_at: string
          description: string | null
          id: string
          is_active: boolean
          is_control: boolean
          is_system: boolean
          linked_ledger_type: string | null
          member_id: string | null
          name: string
          opening_balance: number
          subcategory_id: string
          updated_at: string
        }
        Insert: {
          code: string
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          is_control?: boolean
          is_system?: boolean
          linked_ledger_type?: string | null
          member_id?: string | null
          name: string
          opening_balance?: number
          subcategory_id: string
          updated_at?: string
        }
        Update: {
          code?: string
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          is_control?: boolean
          is_system?: boolean
          linked_ledger_type?: string | null
          member_id?: string | null
          name?: string
          opening_balance?: number
          subcategory_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "accounts_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "accounts_subcategory_id_fkey"
            columns: ["subcategory_id"]
            isOneToOne: false
            referencedRelation: "account_subcategories"
            referencedColumns: ["id"]
          },
        ]
      }
      activity_log: {
        Row: {
          action: string
          actor_name: string | null
          actor_user_id: string | null
          created_at: string
          entity_id: string | null
          entity_type: string | null
          id: string
          metadata: Json
          summary: string
        }
        Insert: {
          action: string
          actor_name?: string | null
          actor_user_id?: string | null
          created_at?: string
          entity_id?: string | null
          entity_type?: string | null
          id?: string
          metadata?: Json
          summary: string
        }
        Update: {
          action?: string
          actor_name?: string | null
          actor_user_id?: string | null
          created_at?: string
          entity_id?: string | null
          entity_type?: string | null
          id?: string
          metadata?: Json
          summary?: string
        }
        Relationships: []
      }
      app_settings: {
        Row: {
          account_code_prefix: string
          allow_multiple_active_loans: boolean
          deduction_threshold: number
          id: boolean
          logo_url: string | null
          member_shopping_enabled: boolean
          organisation_full_name: string
          organisation_name: string
          period_locked_until: string | null
          public_shopping_enabled: boolean
          receiving_account_name: string | null
          receiving_account_number: string | null
          receiving_bank: string | null
          receiving_bank_account_id: string | null
          registration_fee: number
          request_availability: Json
          updated_at: string
          withdrawal_flat_fee: number
          withdrawal_percent_fee: number
        }
        Insert: {
          account_code_prefix?: string
          allow_multiple_active_loans?: boolean
          deduction_threshold?: number
          id?: boolean
          logo_url?: string | null
          member_shopping_enabled?: boolean
          organisation_full_name?: string
          organisation_name?: string
          period_locked_until?: string | null
          public_shopping_enabled?: boolean
          receiving_account_name?: string | null
          receiving_account_number?: string | null
          receiving_bank?: string | null
          receiving_bank_account_id?: string | null
          registration_fee?: number
          request_availability?: Json
          updated_at?: string
          withdrawal_flat_fee?: number
          withdrawal_percent_fee?: number
        }
        Update: {
          account_code_prefix?: string
          allow_multiple_active_loans?: boolean
          deduction_threshold?: number
          id?: boolean
          logo_url?: string | null
          member_shopping_enabled?: boolean
          organisation_full_name?: string
          organisation_name?: string
          period_locked_until?: string | null
          public_shopping_enabled?: boolean
          receiving_account_name?: string | null
          receiving_account_number?: string | null
          receiving_bank?: string | null
          receiving_bank_account_id?: string | null
          registration_fee?: number
          request_availability?: Json
          updated_at?: string
          withdrawal_flat_fee?: number
          withdrawal_percent_fee?: number
        }
        Relationships: [
          {
            foreignKeyName: "app_settings_receiving_bank_account_id_fkey"
            columns: ["receiving_bank_account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
        ]
      }
      banks: {
        Row: {
          created_at: string
          id: string
          is_active: boolean
          name: string
          short_code: string | null
        }
        Insert: {
          created_at?: string
          id?: string
          is_active?: boolean
          name: string
          short_code?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          is_active?: boolean
          name?: string
          short_code?: string | null
        }
        Relationships: []
      }
      deduction_instructions: {
        Row: {
          amount: number
          enabled: boolean
          id: string
          member_id: string
          tranche: Database["public"]["Enums"]["tranche_t"]
          updated_at: string
        }
        Insert: {
          amount?: number
          enabled?: boolean
          id?: string
          member_id: string
          tranche: Database["public"]["Enums"]["tranche_t"]
          updated_at?: string
        }
        Update: {
          amount?: number
          enabled?: boolean
          id?: string
          member_id?: string
          tranche?: Database["public"]["Enums"]["tranche_t"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "deduction_instructions_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
        ]
      }
      journal_entries: {
        Row: {
          approved_at: string | null
          approved_by: string | null
          assigned_to: string | null
          comments: Json
          created_at: string
          created_by: string | null
          entry_date: string
          entry_no: string
          id: string
          narration: string
          nominated_approver_id: string | null
          notes: string | null
          posted_at: string | null
          posted_by: string | null
          rejected_at: string | null
          rejected_by: string | null
          rejection_reason: string | null
          reversed_by_entry: string | null
          reverses_entry: string | null
          source: string | null
          source_ref: string | null
          status: Database["public"]["Enums"]["journal_status"]
          submitted_by: string | null
          updated_at: string
        }
        Insert: {
          approved_at?: string | null
          approved_by?: string | null
          assigned_to?: string | null
          comments?: Json
          created_at?: string
          created_by?: string | null
          entry_date?: string
          entry_no: string
          id?: string
          narration: string
          nominated_approver_id?: string | null
          notes?: string | null
          posted_at?: string | null
          posted_by?: string | null
          rejected_at?: string | null
          rejected_by?: string | null
          rejection_reason?: string | null
          reversed_by_entry?: string | null
          reverses_entry?: string | null
          source?: string | null
          source_ref?: string | null
          status?: Database["public"]["Enums"]["journal_status"]
          submitted_by?: string | null
          updated_at?: string
        }
        Update: {
          approved_at?: string | null
          approved_by?: string | null
          assigned_to?: string | null
          comments?: Json
          created_at?: string
          created_by?: string | null
          entry_date?: string
          entry_no?: string
          id?: string
          narration?: string
          nominated_approver_id?: string | null
          notes?: string | null
          posted_at?: string | null
          posted_by?: string | null
          rejected_at?: string | null
          rejected_by?: string | null
          rejection_reason?: string | null
          reversed_by_entry?: string | null
          reverses_entry?: string | null
          source?: string | null
          source_ref?: string | null
          status?: Database["public"]["Enums"]["journal_status"]
          submitted_by?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "journal_entries_reversed_by_entry_fkey"
            columns: ["reversed_by_entry"]
            isOneToOne: false
            referencedRelation: "journal_entries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "journal_entries_reverses_entry_fkey"
            columns: ["reverses_entry"]
            isOneToOne: false
            referencedRelation: "journal_entries"
            referencedColumns: ["id"]
          },
        ]
      }
      journal_lines: {
        Row: {
          account_id: string
          created_at: string
          credit: number
          debit: number
          entry_id: string
          id: string
          line_no: number
          member_id: string | null
          memo: string | null
          particular: string | null
        }
        Insert: {
          account_id: string
          created_at?: string
          credit?: number
          debit?: number
          entry_id: string
          id?: string
          line_no?: number
          member_id?: string | null
          memo?: string | null
          particular?: string | null
        }
        Update: {
          account_id?: string
          created_at?: string
          credit?: number
          debit?: number
          entry_id?: string
          id?: string
          line_no?: number
          member_id?: string | null
          memo?: string | null
          particular?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "journal_lines_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "journal_lines_entry_id_fkey"
            columns: ["entry_id"]
            isOneToOne: false
            referencedRelation: "journal_entries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "journal_lines_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
        ]
      }
      ledger_type_map: {
        Row: {
          active: boolean
          category_code: string
          category_label: string | null
          category_slug: string | null
          control_account_code: string | null
          created_at: string
          label: string
          ledger_type: string
          member_code_prefix: string
          member_visible: boolean
          scope: string
          sort_order: number
          subcategory_code: string
          type_slug: string | null
          updated_at: string
        }
        Insert: {
          active?: boolean
          category_code: string
          category_label?: string | null
          category_slug?: string | null
          control_account_code?: string | null
          created_at?: string
          label: string
          ledger_type: string
          member_code_prefix: string
          member_visible?: boolean
          scope?: string
          sort_order?: number
          subcategory_code: string
          type_slug?: string | null
          updated_at?: string
        }
        Update: {
          active?: boolean
          category_code?: string
          category_label?: string | null
          category_slug?: string | null
          control_account_code?: string | null
          created_at?: string
          label?: string
          ledger_type?: string
          member_code_prefix?: string
          member_visible?: boolean
          scope?: string
          sort_order?: number
          subcategory_code?: string
          type_slug?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      loan_guarantors: {
        Row: {
          created_at: string
          guarantor_member_id: string
          id: string
          loan_id: string
          responded_at: string | null
          status: Database["public"]["Enums"]["request_status"]
        }
        Insert: {
          created_at?: string
          guarantor_member_id: string
          id?: string
          loan_id: string
          responded_at?: string | null
          status?: Database["public"]["Enums"]["request_status"]
        }
        Update: {
          created_at?: string
          guarantor_member_id?: string
          id?: string
          loan_id?: string
          responded_at?: string | null
          status?: Database["public"]["Enums"]["request_status"]
        }
        Relationships: [
          {
            foreignKeyName: "loan_guarantors_guarantor_member_id_fkey"
            columns: ["guarantor_member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "loan_guarantors_loan_id_fkey"
            columns: ["loan_id"]
            isOneToOne: false
            referencedRelation: "loans"
            referencedColumns: ["id"]
          },
        ]
      }
      loans: {
        Row: {
          approved_at: string | null
          approved_by: string | null
          balance: number
          category: Database["public"]["Enums"]["loan_category"]
          created_at: string
          disbursed_at: string | null
          id: string
          loan_no: string
          member_id: string
          monthly_repayment: number
          notes: string | null
          principal: number
          profit_rate: number
          status: Database["public"]["Enums"]["loan_status"]
          tenor_months: number
          updated_at: string
        }
        Insert: {
          approved_at?: string | null
          approved_by?: string | null
          balance?: number
          category: Database["public"]["Enums"]["loan_category"]
          created_at?: string
          disbursed_at?: string | null
          id?: string
          loan_no: string
          member_id: string
          monthly_repayment?: number
          notes?: string | null
          principal: number
          profit_rate?: number
          status?: Database["public"]["Enums"]["loan_status"]
          tenor_months?: number
          updated_at?: string
        }
        Update: {
          approved_at?: string | null
          approved_by?: string | null
          balance?: number
          category?: Database["public"]["Enums"]["loan_category"]
          created_at?: string
          disbursed_at?: string | null
          id?: string
          loan_no?: string
          member_id?: string
          monthly_repayment?: number
          notes?: string | null
          principal?: number
          profit_rate?: number
          status?: Database["public"]["Enums"]["loan_status"]
          tenor_months?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "loans_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
        ]
      }
      member_opening_balances: {
        Row: {
          amount: number
          created_at: string
          id: string
          imported_by: string | null
          journal_entry_id: string | null
          ledger_type: string
          member_id: string
        }
        Insert: {
          amount?: number
          created_at?: string
          id?: string
          imported_by?: string | null
          journal_entry_id?: string | null
          ledger_type: string
          member_id: string
        }
        Update: {
          amount?: number
          created_at?: string
          id?: string
          imported_by?: string | null
          journal_entry_id?: string | null
          ledger_type?: string
          member_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "member_opening_balances_journal_entry_id_fkey"
            columns: ["journal_entry_id"]
            isOneToOne: false
            referencedRelation: "journal_entries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "member_opening_balances_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
        ]
      }
      members: {
        Row: {
          address: string | null
          bank_account_name: string | null
          bank_account_no: string | null
          bank_name: string | null
          claim_failed_attempts: number
          claim_locked_until: string | null
          created_at: string
          date_employed: string | null
          date_joined: string
          department: string | null
          designation: string | null
          dob: string | null
          email: string | null
          gender: Database["public"]["Enums"]["gender_t"] | null
          id: string
          is_seeded: boolean
          location: string | null
          monthly_savings: number
          next_of_kin_name: string | null
          next_of_kin_phone: string | null
          next_of_kin_relationship: string | null
          notes: string | null
          other_names: string
          phone: string | null
          phone_e164: string | null
          photo_url: string | null
          profile_completed_at: string | null
          staff_id: string
          status: Database["public"]["Enums"]["member_status"]
          surname: string
          updated_at: string
          user_id: string | null
        }
        Insert: {
          address?: string | null
          bank_account_name?: string | null
          bank_account_no?: string | null
          bank_name?: string | null
          claim_failed_attempts?: number
          claim_locked_until?: string | null
          created_at?: string
          date_employed?: string | null
          date_joined?: string
          department?: string | null
          designation?: string | null
          dob?: string | null
          email?: string | null
          gender?: Database["public"]["Enums"]["gender_t"] | null
          id?: string
          is_seeded?: boolean
          location?: string | null
          monthly_savings?: number
          next_of_kin_name?: string | null
          next_of_kin_phone?: string | null
          next_of_kin_relationship?: string | null
          notes?: string | null
          other_names: string
          phone?: string | null
          phone_e164?: string | null
          photo_url?: string | null
          profile_completed_at?: string | null
          staff_id: string
          status?: Database["public"]["Enums"]["member_status"]
          surname: string
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          address?: string | null
          bank_account_name?: string | null
          bank_account_no?: string | null
          bank_name?: string | null
          claim_failed_attempts?: number
          claim_locked_until?: string | null
          created_at?: string
          date_employed?: string | null
          date_joined?: string
          department?: string | null
          designation?: string | null
          dob?: string | null
          email?: string | null
          gender?: Database["public"]["Enums"]["gender_t"] | null
          id?: string
          is_seeded?: boolean
          location?: string | null
          monthly_savings?: number
          next_of_kin_name?: string | null
          next_of_kin_phone?: string | null
          next_of_kin_relationship?: string | null
          notes?: string | null
          other_names?: string
          phone?: string | null
          phone_e164?: string | null
          photo_url?: string | null
          profile_completed_at?: string | null
          staff_id?: string
          status?: Database["public"]["Enums"]["member_status"]
          surname?: string
          updated_at?: string
          user_id?: string | null
        }
        Relationships: []
      }
      payments: {
        Row: {
          amount: number
          approved_at: string | null
          approved_by: string | null
          bank_account_name: string | null
          bank_account_no: string | null
          bank_name: string | null
          created_at: string
          id: string
          journal_entry_id: string | null
          member_id: string | null
          paid_at: string | null
          payee_name: string
          payee_type: string
          payment_no: string
          purpose: string
          request_id: string | null
          reversed_at: string | null
          reversed_by: string | null
          status: Database["public"]["Enums"]["payment_status"]
          supplier_id: string | null
          updated_at: string
        }
        Insert: {
          amount: number
          approved_at?: string | null
          approved_by?: string | null
          bank_account_name?: string | null
          bank_account_no?: string | null
          bank_name?: string | null
          created_at?: string
          id?: string
          journal_entry_id?: string | null
          member_id?: string | null
          paid_at?: string | null
          payee_name: string
          payee_type: string
          payment_no: string
          purpose: string
          request_id?: string | null
          reversed_at?: string | null
          reversed_by?: string | null
          status?: Database["public"]["Enums"]["payment_status"]
          supplier_id?: string | null
          updated_at?: string
        }
        Update: {
          amount?: number
          approved_at?: string | null
          approved_by?: string | null
          bank_account_name?: string | null
          bank_account_no?: string | null
          bank_name?: string | null
          created_at?: string
          id?: string
          journal_entry_id?: string | null
          member_id?: string | null
          paid_at?: string | null
          payee_name?: string
          payee_type?: string
          payment_no?: string
          purpose?: string
          request_id?: string | null
          reversed_at?: string | null
          reversed_by?: string | null
          status?: Database["public"]["Enums"]["payment_status"]
          supplier_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "payments_journal_entry_id_fkey"
            columns: ["journal_entry_id"]
            isOneToOne: false
            referencedRelation: "journal_entries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payments_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payments_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "requests"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payments_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      products: {
        Row: {
          created_at: string
          description: string | null
          id: string
          image_url: string | null
          is_active: boolean
          last_restocked_at: string | null
          name: string
          quantity_purchased: number
          sales_margin: number
          sku: string
          stock_qty: number
          supplier_id: string | null
          unit: string
          unit_cost: number
          unit_price: number
          updated_at: string
        }
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          image_url?: string | null
          is_active?: boolean
          last_restocked_at?: string | null
          name: string
          quantity_purchased?: number
          sales_margin?: number
          sku: string
          stock_qty?: number
          supplier_id?: string | null
          unit?: string
          unit_cost?: number
          unit_price?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          image_url?: string | null
          is_active?: boolean
          last_restocked_at?: string | null
          name?: string
          quantity_purchased?: number
          sales_margin?: number
          sku?: string
          stock_qty?: number
          supplier_id?: string | null
          unit?: string
          unit_cost?: number
          unit_price?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "products_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      recovery_batches: {
        Row: {
          batch_no: string
          created_at: string
          created_by: string | null
          id: string
          journal_entry_id: string | null
          period_date: string
          posted: boolean
          total_amount: number
          tranche: Database["public"]["Enums"]["tranche_t"]
        }
        Insert: {
          batch_no: string
          created_at?: string
          created_by?: string | null
          id?: string
          journal_entry_id?: string | null
          period_date: string
          posted?: boolean
          total_amount?: number
          tranche: Database["public"]["Enums"]["tranche_t"]
        }
        Update: {
          batch_no?: string
          created_at?: string
          created_by?: string | null
          id?: string
          journal_entry_id?: string | null
          period_date?: string
          posted?: boolean
          total_amount?: number
          tranche?: Database["public"]["Enums"]["tranche_t"]
        }
        Relationships: [
          {
            foreignKeyName: "recovery_batches_journal_entry_id_fkey"
            columns: ["journal_entry_id"]
            isOneToOne: false
            referencedRelation: "journal_entries"
            referencedColumns: ["id"]
          },
        ]
      }
      recovery_lines: {
        Row: {
          batch_id: string
          expected_amount: number
          id: string
          member_id: string
          notes: string | null
          recovered_amount: number
          variance: number | null
        }
        Insert: {
          batch_id: string
          expected_amount?: number
          id?: string
          member_id: string
          notes?: string | null
          recovered_amount?: number
          variance?: number | null
        }
        Update: {
          batch_id?: string
          expected_amount?: number
          id?: string
          member_id?: string
          notes?: string | null
          recovered_amount?: number
          variance?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "recovery_lines_batch_id_fkey"
            columns: ["batch_id"]
            isOneToOne: false
            referencedRelation: "recovery_batches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recovery_lines_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
        ]
      }
      recovery_unmatched: {
        Row: {
          amount: number
          batch_id: string | null
          batch_no: string | null
          created_at: string
          full_name: string
          id: string
          member_id: string | null
          period_date: string | null
          resolved_at: string | null
          staff_id: string
          status: string
          tranche: string | null
        }
        Insert: {
          amount?: number
          batch_id?: string | null
          batch_no?: string | null
          created_at?: string
          full_name?: string
          id?: string
          member_id?: string | null
          period_date?: string | null
          resolved_at?: string | null
          staff_id: string
          status?: string
          tranche?: string | null
        }
        Update: {
          amount?: number
          batch_id?: string | null
          batch_no?: string | null
          created_at?: string
          full_name?: string
          id?: string
          member_id?: string | null
          period_date?: string | null
          resolved_at?: string | null
          staff_id?: string
          status?: string
          tranche?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "recovery_unmatched_batch_id_fkey"
            columns: ["batch_id"]
            isOneToOne: false
            referencedRelation: "recovery_batches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recovery_unmatched_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
        ]
      }
      requests: {
        Row: {
          amount: number | null
          created_at: string
          id: string
          kind: Database["public"]["Enums"]["request_kind"]
          member_id: string | null
          payload: Json
          reviewed_at: string | null
          reviewed_by: string | null
          reviewer_notes: string | null
          status: Database["public"]["Enums"]["request_status"]
          submitted_by: string | null
          updated_at: string
        }
        Insert: {
          amount?: number | null
          created_at?: string
          id?: string
          kind: Database["public"]["Enums"]["request_kind"]
          member_id?: string | null
          payload?: Json
          reviewed_at?: string | null
          reviewed_by?: string | null
          reviewer_notes?: string | null
          status?: Database["public"]["Enums"]["request_status"]
          submitted_by?: string | null
          updated_at?: string
        }
        Update: {
          amount?: number | null
          created_at?: string
          id?: string
          kind?: Database["public"]["Enums"]["request_kind"]
          member_id?: string | null
          payload?: Json
          reviewed_at?: string | null
          reviewed_by?: string | null
          reviewer_notes?: string | null
          status?: Database["public"]["Enums"]["request_status"]
          submitted_by?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "requests_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
        ]
      }
      sale_items: {
        Row: {
          created_at: string
          id: string
          line_total: number
          product_id: string
          qty: number
          sale_id: string
          unit_cost: number
          unit_price: number
        }
        Insert: {
          created_at?: string
          id?: string
          line_total: number
          product_id: string
          qty: number
          sale_id: string
          unit_cost: number
          unit_price: number
        }
        Update: {
          created_at?: string
          id?: string
          line_total?: number
          product_id?: string
          qty?: number
          sale_id?: string
          unit_cost?: number
          unit_price?: number
        }
        Relationships: [
          {
            foreignKeyName: "sale_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sale_items_sale_id_fkey"
            columns: ["sale_id"]
            isOneToOne: false
            referencedRelation: "sales"
            referencedColumns: ["id"]
          },
        ]
      }
      sales: {
        Row: {
          created_at: string
          customer_name: string | null
          customer_type: string
          id: string
          member_id: string | null
          notes: string | null
          payment_method: string
          sale_date: string
          sale_no: string
          sold_by_name: string | null
          total_amount: number
        }
        Insert: {
          created_at?: string
          customer_name?: string | null
          customer_type: string
          id?: string
          member_id?: string | null
          notes?: string | null
          payment_method?: string
          sale_date?: string
          sale_no: string
          sold_by_name?: string | null
          total_amount?: number
        }
        Update: {
          created_at?: string
          customer_name?: string | null
          customer_type?: string
          id?: string
          member_id?: string | null
          notes?: string | null
          payment_method?: string
          sale_date?: string
          sale_no?: string
          sold_by_name?: string | null
          total_amount?: number
        }
        Relationships: [
          {
            foreignKeyName: "sales_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
        ]
      }
      suppliers: {
        Row: {
          address: string | null
          bank_account_name: string | null
          bank_account_no: string | null
          bank_name: string | null
          contact_person: string | null
          created_at: string
          email: string | null
          id: string
          is_active: boolean
          name: string
          phone: string | null
          updated_at: string
        }
        Insert: {
          address?: string | null
          bank_account_name?: string | null
          bank_account_no?: string | null
          bank_name?: string | null
          contact_person?: string | null
          created_at?: string
          email?: string | null
          id?: string
          is_active?: boolean
          name: string
          phone?: string | null
          updated_at?: string
        }
        Update: {
          address?: string | null
          bank_account_name?: string | null
          bank_account_no?: string | null
          bank_name?: string | null
          contact_person?: string | null
          created_at?: string
          email?: string | null
          id?: string
          is_active?: boolean
          name?: string
          phone?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          expires_at: string | null
          granted_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Insert: {
          expires_at?: string | null
          granted_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          expires_at?: string | null
          granted_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      current_user_is_staff: { Args: never; Returns: boolean }
      grant_super_admin: { Args: { _email: string }; Returns: string }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      link_member_to_auth_user: {
        Args: { p_member_id: string }
        Returns: undefined
      }
      provision_member_accounts: {
        Args: { p_member_id: string }
        Returns: Json
      }
    }
    Enums: {
      account_kind: "Asset" | "Liability" | "Equity" | "Income" | "Expense"
      app_role:
        | "super_admin"
        | "admin"
        | "accountant"
        | "auditor"
        | "store_keeper"
        | "member"
        | "external_auditor"
      gender_t: "Male" | "Female"
      journal_status:
        | "Draft"
        | "Posted"
        | "Reversed"
        | "PendingApproval"
        | "Approved"
        | "Rejected"
      loan_category: "Regular" | "Special" | "Ram" | "Administrator"
      loan_status: "Pending" | "Active" | "Settled" | "Cancelled"
      member_status: "Active" | "Suspended" | "Closed" | "Pending"
      normal_side: "Debit" | "Credit"
      payment_status: "Pending" | "Approved" | "Paid" | "Reversed" | "Rejected"
      request_kind:
        | "Registration"
        | "Loan"
        | "Withdrawal"
        | "DirectDeposit"
        | "DirectPurchase"
        | "CreditSales"
        | "SavingsRecovery"
        | "Payment"
        | "Journal"
        | "PasswordReset"
      request_status:
        | "Pending"
        | "Approved"
        | "Rejected"
        | "Cancelled"
        | "Fulfilled"
      tranche_t: "Tranche1" | "Tranche2"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      account_kind: ["Asset", "Liability", "Equity", "Income", "Expense"],
      app_role: [
        "super_admin",
        "admin",
        "accountant",
        "auditor",
        "store_keeper",
        "member",
        "external_auditor",
      ],
      gender_t: ["Male", "Female"],
      journal_status: [
        "Draft",
        "Posted",
        "Reversed",
        "PendingApproval",
        "Approved",
        "Rejected",
      ],
      loan_category: ["Regular", "Special", "Ram", "Administrator"],
      loan_status: ["Pending", "Active", "Settled", "Cancelled"],
      member_status: ["Active", "Suspended", "Closed", "Pending"],
      normal_side: ["Debit", "Credit"],
      payment_status: ["Pending", "Approved", "Paid", "Reversed", "Rejected"],
      request_kind: [
        "Registration",
        "Loan",
        "Withdrawal",
        "DirectDeposit",
        "DirectPurchase",
        "CreditSales",
        "SavingsRecovery",
        "Payment",
        "Journal",
        "PasswordReset",
      ],
      request_status: [
        "Pending",
        "Approved",
        "Rejected",
        "Cancelled",
        "Fulfilled",
      ],
      tranche_t: ["Tranche1", "Tranche2"],
    },
  },
} as const
