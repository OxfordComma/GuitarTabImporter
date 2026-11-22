import clientPromise from "lib/db.js"
import { ObjectId } from 'mongodb'
import { auth } from "@/lib/auth";
import { headers } from "next/headers";

const mongoClient = await clientPromise
const db = await mongoClient.db(process.env.MONGO_CLIENT_DB)
var mongoCollection = await db.collection('projects')

export async function GET(request, { params }) {
	const authSession = await auth.api.getSession({
		headers: await headers()
	})
	if (!authSession) {
		return Response.json({ error: "Not signed in." }, { status: 401 });
	}
	const { session, user } = authSession

	let cursor = mongoCollection.find({
		userId: ObjectId.createFromHexString(session['userId'])
	})
	let cursorList = await cursor.toArray()

	return Response.json(
		cursorList
	)
}
