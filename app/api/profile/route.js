import { auth } from "@/lib/auth";
import { headers } from "next/headers";
import { getProfile, updateProfile } from "@/lib/profile";

async function getSession() {
	return auth.api.getSession({ headers: await headers() })
}

// Return the user's profile, creating an empty one on first visit
export async function GET(request, { params }) {
	const authSession = await getSession()
	if (!authSession) {
		return Response.json({ error: "Not signed in." }, { status: 401 });
	}

	return Response.json(await getProfile(authSession.session.userId))
}

// Update the user's profile
export async function PUT(request, { params }) {
	const authSession = await getSession()
	if (!authSession) {
		return Response.json({ error: "Not signed in." }, { status: 401 });
	}

	const body = await request.json()
	if (!body?.profile) {
		return Response.json({ error: "No profile in request body." }, { status: 400 });
	}

	const result = await updateProfile(authSession.session.userId, body.profile)
	return Response.json(result)
}
