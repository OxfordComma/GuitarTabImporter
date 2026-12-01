import { getSpotifyClient, errorStatus } from "@/lib/spotifyclient";
import { auth } from "@/lib/auth";
import { headers } from "next/headers";

export async function PUT(request) {
    const authSession = await auth.api.getSession({
        headers: await headers()
    })
    if (!authSession) {
        return Response.json({ error: "Not signed in." }, { status: 401 });
    }

    const { playlistId, toBeAdded, toBeRemoved } = await request.json();
    try {
        const spotify = await getSpotifyClient();

        // The client batches these into requests of 100
        if (toBeAdded?.length) {
            await spotify.addTracksToPlaylist(playlistId, toBeAdded);
        }
        if (toBeRemoved?.length) {
            await spotify.removeTracksFromPlaylist(playlistId, toBeRemoved);
        }
    } catch (e) {
        return Response.json({ error: e.message }, { status: errorStatus(e) });
    }

    return Response.json({ success: true });
}