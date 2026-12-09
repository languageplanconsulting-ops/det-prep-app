import { NextResponse } from "next/server";

import { submitFastTrackRequest } from "@/lib/fast-track-pending";

export async function POST(request: Request) {
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const email = String(body.email ?? "");
  const fullName =
    typeof body.fullName === "string" ? body.fullName.trim() || null : null;

  const source =
    body.source === "study_plan_report" ? "study_plan_report" : undefined;

  const result = await submitFastTrackRequest(email, fullName, { source });

  if (!result.ok) {
    return NextResponse.json(
      { error: result.error ?? "Could not submit." },
      { status: 400 },
    );
  }

  if ("alreadyPending" in result && result.alreadyPending) {
    return NextResponse.json({
      ok: true,
      alreadyPending: true,
      message:
        "We already have a pending request for this email. We will email you after verification.",
    });
  }

  const emailSent = "emailSent" in result ? result.emailSent : true;
  const emailError = "emailError" in result ? result.emailError : undefined;

  return NextResponse.json({
    ok: true,
    message:
      "Request received. After we verify your course enrollment, you will get an email from English Plan with your VIP access and password.",
    emailSent,
    ...(emailSent === false && emailError
      ? {
          emailNote:
            "Your request was saved. If our team email did not arrive, we will still see it in Admin — or contact support.",
        }
      : {}),
  });
}
