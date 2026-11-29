
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "graphql_public": {
          Tables: {
            [_ in never]: never
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "graphql":
{ Args: { "extensions"?: Json,"operationName"?: string,"query"?: string,"variables"?: Json }; Returns: Json
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        },"public": {
          Tables: {
            "activity": {
                  Row: {
                    "action": string,"actor": string,"at": string,"entity": string,"entity_id": string | null,"id": number,"owner_id": string,"summary": string
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"actor": string,"at"?: string,"entity": string,"entity_id"?: string | null,"id"?: number,"owner_id": string,"summary"?: string
                  }
                  Update: {
                    "action"?: string,"actor"?: string,"at"?: string,"entity"?: string,"entity_id"?: string | null,"id"?: number,"owner_id"?: string,"summary"?: string
                  }
                  Relationships: [
                    
                  ]
                },"lists": {
                  Row: {
                    "created_at": string,"created_by": string,"id": string,"name": string,"owner_id": string,"position": number
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string,"id"?: string,"name": string,"owner_id"?: string,"position"?: number
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string,"id"?: string,"name"?: string,"owner_id"?: string,"position"?: number
                  }
                  Relationships: [
                    
                  ]
                },"mail_accounts": {
                  Row: {
                    "connected_at": string,"email": string,"last_read_at": string | null,"owner_id": string,"provider": string,"refresh_token": string,"scope": string
                  }
                  ComputedFields: never
                  Insert: {
                    "connected_at"?: string,"email"?: string,"last_read_at"?: string | null,"owner_id": string,"provider"?: string,"refresh_token": string,"scope"?: string
                  }
                  Update: {
                    "connected_at"?: string,"email"?: string,"last_read_at"?: string | null,"owner_id"?: string,"provider"?: string,"refresh_token"?: string,"scope"?: string
                  }
                  Relationships: [
                    
                  ]
                },"note_people": {
                  Row: {
                    "created_at": string,"note_id": string,"owner_id": string,"person_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"note_id": string,"owner_id"?: string,"person_id": string
                  }
                  Update: {
                    "created_at"?: string,"note_id"?: string,"owner_id"?: string,"person_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "note_people_note_id_fkey"
      columns: ["note_id"]
isOneToOne: false
      referencedRelation: "notes"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "note_people_person_id_fkey"
      columns: ["person_id"]
isOneToOne: false
      referencedRelation: "people"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "note_people_person_id_fkey"
      columns: ["person_id"]
isOneToOne: false
      referencedRelation: "people_touch"
      referencedColumns: ["id"]
    }
                  ]
                },"notes": {
                  Row: {
                    "body": string,"created_at": string,"created_by": string,"happened_on": string,"id": string,"kind": string,"owner_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "body": string,"created_at"?: string,"created_by"?: string,"happened_on"?: string,"id"?: string,"kind"?: string,"owner_id"?: string,"updated_at"?: string
                  }
                  Update: {
                    "body"?: string,"created_at"?: string,"created_by"?: string,"happened_on"?: string,"id"?: string,"kind"?: string,"owner_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"people": {
                  Row: {
                    "city": string,"company": string,"created_at": string,"created_by": string,"email_count": number,"facebook": string,"id": string,"instagram": string,"last_contact": string | null,"linkedin": string,"met_when": string,"met_where": string,"name": string,"owner_id": string,"personal_email": string,"phone": string,"ring": number,"school": string,"sources": (string)[],"tags": (string)[],"title": string,"updated_at": string,"work_email": string,"x_handle": string
                  }
                  ComputedFields: never
                  Insert: {
                    "city"?: string,"company"?: string,"created_at"?: string,"created_by"?: string,"email_count"?: number,"facebook"?: string,"id"?: string,"instagram"?: string,"last_contact"?: string | null,"linkedin"?: string,"met_when"?: string,"met_where"?: string,"name": string,"owner_id"?: string,"personal_email"?: string,"phone"?: string,"ring"?: number,"school"?: string,"sources"?: (string)[],"tags"?: (string)[],"title"?: string,"updated_at"?: string,"work_email"?: string,"x_handle"?: string
                  }
                  Update: {
                    "city"?: string,"company"?: string,"created_at"?: string,"created_by"?: string,"email_count"?: number,"facebook"?: string,"id"?: string,"instagram"?: string,"last_contact"?: string | null,"linkedin"?: string,"met_when"?: string,"met_where"?: string,"name"?: string,"owner_id"?: string,"personal_email"?: string,"phone"?: string,"ring"?: number,"school"?: string,"sources"?: (string)[],"tags"?: (string)[],"title"?: string,"updated_at"?: string,"work_email"?: string,"x_handle"?: string
                  }
                  Relationships: [
                    
                  ]
                },"profiles": {
                  Row: {
                    "city": string,"company": string,"created_at": string,"id": string,"name": string,"school": string,"tags": (string)[],"title": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "city"?: string,"company"?: string,"created_at"?: string,"id": string,"name"?: string,"school"?: string,"tags"?: (string)[],"title"?: string,"updated_at"?: string
                  }
                  Update: {
                    "city"?: string,"company"?: string,"created_at"?: string,"id"?: string,"name"?: string,"school"?: string,"tags"?: (string)[],"title"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"ties": {
                  Row: {
                    "a_id": string | null,"b_id": string,"created_at": string,"created_by": string,"id": string,"kind": string,"owner_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "a_id"?: string | null,"b_id": string,"created_at"?: string,"created_by"?: string,"id"?: string,"kind"?: string,"owner_id"?: string
                  }
                  Update: {
                    "a_id"?: string | null,"b_id"?: string,"created_at"?: string,"created_by"?: string,"id"?: string,"kind"?: string,"owner_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "ties_a_id_fkey"
      columns: ["a_id"]
isOneToOne: false
      referencedRelation: "people"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ties_a_id_fkey"
      columns: ["a_id"]
isOneToOne: false
      referencedRelation: "people_touch"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ties_b_id_fkey"
      columns: ["b_id"]
isOneToOne: false
      referencedRelation: "people"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ties_b_id_fkey"
      columns: ["b_id"]
isOneToOne: false
      referencedRelation: "people_touch"
      referencedColumns: ["id"]
    }
                  ]
                },"todos": {
                  Row: {
                    "created_at": string,"created_by": string,"done_at": string | null,"due_on": string | null,"id": string,"list_id": string | null,"owner_id": string,"person_id": string | null,"title": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string,"done_at"?: string | null,"due_on"?: string | null,"id"?: string,"list_id"?: string | null,"owner_id"?: string,"person_id"?: string | null,"title": string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string,"done_at"?: string | null,"due_on"?: string | null,"id"?: string,"list_id"?: string | null,"owner_id"?: string,"person_id"?: string | null,"title"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "todos_list_id_fkey"
      columns: ["list_id"]
isOneToOne: false
      referencedRelation: "lists"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "todos_person_id_fkey"
      columns: ["person_id"]
isOneToOne: false
      referencedRelation: "people"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "todos_person_id_fkey"
      columns: ["person_id"]
isOneToOne: false
      referencedRelation: "people_touch"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            "people_touch": {
                  Row: {
                    "id": string,"last_touch": string | null,"name": string,"open_todos": number | null,"owner_id": string,"ring": number
                  }
                  ComputedFields: never
                  Insert: {
                           "id"?: string | null,"last_touch"?: never,"name"?: string | null,"open_todos"?: never,"owner_id"?: string | null,"ring"?: number | null
                         }
                        Update: {
                           "id"?: string | null,"last_touch"?: never,"name"?: string | null,"open_todos"?: never,"owner_id"?: string | null,"ring"?: number | null
                         }
                        Relationships: [
                    
                  ]
                }
          }
          Functions: {
            "actor":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"actor_name":
{ Args: { "cid": string }; Returns: string
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "graphql_public": {
          Enums: {
            
          }
        },"public": {
          Enums: {
            
          }
        }
} as const
