import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { ForbiddenError } from "@/lib/permissions";
import { UnauthorizedError } from "@/lib/auth/context";
import { MoneyError } from "@/lib/money";
import { InvoiceError } from "@/lib/invoices/service";

/** Maps a thrown error onto the status code and message the client should see. */
export function errorResponse(error: unknown): NextResponse {
  if (error instanceof UnauthorizedError) {
    return NextResponse.json({ detail: "You are not signed in" }, { status: 401 });
  }
  if (error instanceof ForbiddenError) {
    return NextResponse.json({ detail: error.message }, { status: 403 });
  }
  if (error instanceof ZodError) {
    return NextResponse.json(
      { detail: "One or more fields are invalid", errors: error.issues.map((i) => ({ path: i.path, message: i.message })) },
      { status: 422 },
    );
  }
  if (error instanceof MoneyError || error instanceof InvoiceError) {
    return NextResponse.json({ detail: error.message }, { status: 422 });
  }

  console.error("Unhandled route error", error);
  return NextResponse.json({ detail: "Something went wrong" }, { status: 500 });
}
