// Server-only: the signed-in user's profile (Drive folders, library Spotify playlist).
import clientPromise from "lib/db.js"
import { ObjectId } from 'mongodb'

const PROFILE_DEFAULTS = {
	libraryFolder: null,
	projectsFolder: null,
	spotifyPlaylistId: null,
}

let collectionPromise
async function profilesCollection() {
	collectionPromise ??= (async () => {
		const client = await clientPromise
		const collection = client.db(process.env.MONGO_CLIENT_DB).collection('profiles')
		// One profile per user, so a race between two first visits can't create a duplicate
		await collection.createIndex({ userId: 1 }, { unique: true })
		return collection
	})()
	return collectionPromise
}

/** Returns the user's profile, creating an empty one on first use. */
export async function getProfile(userId) {
	const collection = await profilesCollection()
	const filter = { userId: ObjectId.createFromHexString(userId) }
	try {
		return await collection.findOneAndUpdate(
			filter,
			{ $setOnInsert: PROFILE_DEFAULTS },
			{ upsert: true, returnDocument: 'after' }
		)
	}
	catch (e) {
		// Two simultaneous first visits: the other request created it, so just read it
		if (e?.code === 11000) return collection.findOne(filter)
		throw e
	}
}

/** Updates the user's profile fields and returns the result. */
export async function updateProfile(userId, fields) {
	const collection = await profilesCollection()
	const { _id, userId: _ignored, ...rest } = fields
	return collection.findOneAndUpdate(
		{ userId: ObjectId.createFromHexString(userId) },
		{ $set: rest },
		{ upsert: true, returnDocument: 'after' }
	)
}

/**
 * Returns an error Response when a required profile folder isn't set, otherwise null.
 * key: 'libraryFolder' | 'projectsFolder'
 */
export function missingFolderResponse(profile, key) {
	if (profile?.[key]) return null
	const label = key === 'libraryFolder' ? 'Library' : 'Projects'
	return Response.json(
		{ error: `Choose a ${label} folder on your Profile page first.` },
		{ status: 400 }
	)
}
