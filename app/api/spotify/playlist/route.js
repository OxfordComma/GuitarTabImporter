import { getSpotifyClient, errorStatus } from "@/lib/spotifyclient";
import { clean} from "@/lib/spotify";
import { auth } from "@/lib/auth";
import { headers } from "next/headers";

export async function GET(request) {
    const authSession = await auth.api.getSession({
        headers: await headers()
    })
    if (!authSession) {
        return Response.json({ error: "Not signed in." }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const playlistId = searchParams.get('id');

    if (!playlistId) return Response.json({ error: "Missing ID" }, { status: 400 });

    try {
        const spotify = await getSpotifyClient();
        const tracks = await spotify.getPlaylistTracks(playlistId);

        // Return simplified data for the client to use
        const allTracks = tracks.map(t => ({
            uri: t.uri,
            title: clean(`${t.artists?.[0]?.name ?? ''} ${t.name}`)
        }));
        return Response.json({
            // Full track data for 'Remove' logic
            allTracks,
            // Easy-access sets for 'Add' logic
            currentUris: allTracks.map(t => t.uri),
            currentTitles: allTracks.map(t => t.title)
        });
    } catch (e) {
        return Response.json({ error: e.message }, { status: errorStatus(e) });
    }
}

// Create new playlist
export async function POST(request, { params }) {
    const authSession = await auth.api.getSession({
        headers: await headers()
    })
    if (!authSession) {
        return Response.json({ error: "Not signed in." }, { status: 401 });
    }

    const body = await request.json()

    const {
        name, description=""
    } = body;

    try {
        const spotify = await getSpotifyClient();
        const playlist = await spotify.createPlaylist(`[TABR] ${name}`, { description, isPublic: false });
        return Response.json(playlist, { status: 201 });
    } catch (e) {
        return Response.json({ error: e.message }, { status: errorStatus(e) });
    }
}