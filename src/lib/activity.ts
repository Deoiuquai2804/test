
import { supabase } from "@/lib/supabase";

export type ActivityAction = "Added" | "Updated" | "Deleted" | "Imported";

type LogActivityParams = {
  action: ActivityAction;
  entityType: string;
  recordId?: string | number;
  description: string;
};

export async function logActivity({
  action,
  entityType,
  recordId,
  description,
}: LogActivityParams) {
  try {
    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser();

    if (userError || !user) {
      console.error("Cannot identify administrator.");
      return;
    }

    const { data: profile, error: profileError } = await supabase
      .from("AdminProfile")
      .select("AdminName")
      .eq("UserID", user.id)
      .maybeSingle();

    if (profileError) {
      console.error("Cannot load administrator name:", profileError);
    }

    const { error } = await supabase
      .from("AdminActivity")
      .insert({
        UserID: user.id,
        AdminName: profile?.AdminName || user.email || "Admin User",
        Action: action,
        EntityType: entityType,
        RecordID: recordId == null ? null : String(recordId),
        Description: description,
      });

    if (error) {
      console.error("Cannot save activity:", error);
    }
  } catch (error) {
    console.error("Activity logging failed:", error);
  }
}
