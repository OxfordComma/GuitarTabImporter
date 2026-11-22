import clientPromise from "lib/db.js"
import { auth } from "@/lib/auth"; // path to your Better Auth server instance
import { headers } from "next/headers";
import { ObjectId } from 'mongodb'

const mongoClient = await clientPromise
const db = await mongoClient.db(process.env.MONGO_CLIENT_DB)
var mongoCollection = await db.collection('profiles')

// Search and return a record
export async function GET(request, { params }) {

	// Get user session
	const authSession = await auth.api.getSession({
		headers: await headers()
	})
	if (!authSession) {
		return Response.json({ error: "Not signed in." }, { status: 401 });
	}
	const { session, user } = authSession

	var record = await mongoCollection.findOne({
		userId: new ObjectId(session.userId),
	})

	return Response.json(record)
}

// Create a new record with no specified id
export async function POST(request, { params }) {
	let body = await request.json()

	// Get user session
	const authSession = await auth.api.getSession({
		headers: await headers()
	})
	if (!authSession) {
		return Response.json({ error: "Not signed in." }, { status: 401 });
	}
	const { session, user } = authSession

	if (!('profile' in body)) {
		return Response.json({ error: "No profile in request body." }, { status: 500 });
	}

	const addtoRecord = {
		...body['profile']
	}

	const newRecord = {
		...addtoRecord,
		userId: ObjectId.createFromHexString(session.userId),
	}

	const result = await mongoCollection.insertOne(newRecord)
	console.log(
		`A document was inserted with ObjectId ${result.insertedId}.`
	)
	return Response.json(result)
}

// Update a record at a specific ID
export async function PUT(request, { params }) {
	const searchParams = request.nextUrl.searchParams
	const body = await request.json()

	const authSession = await auth.api.getSession({
		headers: await headers()
	})
	if (!authSession) {
		return Response.json({ error: "Not signed in." }, { status: 401 });
	}
	const { session, user } = authSession

	const { _id, ...addtoRecord } = body['profile']

	const newRecord = {
		...addtoRecord,
		userId: ObjectId.createFromHexString(session.userId),
	}

	// One profile per user, so look it up by the session's userId rather than a client-sent _id
	const result = await mongoCollection.findOneAndUpdate({
		userId: ObjectId.createFromHexString(session.userId),
	}, {
		'$set': newRecord
	}, {
		returnDocument: 'after'
	})
	if (!result) {
		return Response.json({ error: "Not found." }, { status: 404 });
	}
	console.log(
		`A document was updated with ObjectId ${result['_id']}.`
	)
	return Response.json(result)
}

export async function DELETE(request, { params }) {
	// To be added
}