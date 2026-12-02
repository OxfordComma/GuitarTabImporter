// Server-only Google Drive helpers shared by the document, folder and shortcut routes.

/**
 * Deletes a Drive file and returns the route's Response.
 * A file that is already gone returns 404 so callers can treat it as done.
 */
export async function deleteDriveFile(drive, fileId) {
	try {
		await drive.files.delete({ fileId })
		return Response.json({ deleted: true })
	}
	catch (e) {
		const status = e?.status ?? e?.response?.status
		if (status === 404) {
			return Response.json({ error: "File not found in Google Drive." }, { status: 404 })
		}
		throw e
	}
}
