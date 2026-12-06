
import { NextResponse } from "next/server";
import { supabase } from "../../../lib/supabase";

export async function GET() {
  const { data, error } = await supabase
    .from("Department")
    .select("*")
    .limit(5);

  if (error) {
    return NextResponse.json(
      {
        success: false,
        message: "Supabase connection/query failed",
        error: error.message,
        code: error.code,
      },
      { status: 500 }
    );
  }

  return NextResponse.json({
    success: true,
    message: "Supabase connected successfully!",
    data,
  });
}
