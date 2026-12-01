import client from "@/lib/db"; // Your MongoDB client

import { getSpotifyClient, errorStatus } from "@/lib/spotifyclient";
import { clean } from "@/lib/spotify";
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
    const trackName = searchParams.get('q');
    const artistName = searchParams.get('artist');

    const db = client.db();
    const cacheCollection = db.collection("track_cache");
    
    // 1. Generate a unique cache key
    const cacheKey = `${clean(artistName)}-${clean(trackName)}`;

    // 2. Check Cache First
    const cachedRecord = await cacheCollection.findOne({ _id: cacheKey });
    if (cachedRecord) {
        return Response.json({ uri: cachedRecord.uri, source: 'cache' });
    }
    
    let tracks;
    try {
        const spotify = await getSpotifyClient();
        tracks = await spotify.searchTracks(`track:"${trackName}" artist:"${artistName}"`, { limit: 5 });
    } catch (e) {
        return Response.json({ error: e.message }, { status: errorStatus(e) });
    }

    // Try to find the track that matches the cleaned name
    let track = tracks.find(t => `${clean(t.artists[0].name)}-${clean(t.name)}` === cacheKey)

    if (!track) {
        track = tracks[0]
    }
    // let track = tracks.find(t => !t.name.toLowerCase().includes('live')) || tracks[0];

    if (track) {
        // Verify the artist matches before returning
        const isArtistMatch = clean(track.artists[0].name).includes(clean(artistName));
        if (isArtistMatch) {
            // console.log(`Updating cache: ${cacheKey}`)
            await cacheCollection.updateOne(
                { _id: cacheKey },
                { $set: { uri: track.uri, name: track.name, artist: track.artists[0].name, updatedAt: new Date() } },
                { upsert: true }
            );

            return Response.json({ uri: track.uri });
        }
        else {
            // console.log(`No match found for ${cacheKey}. Closest track: ${track.name} - ${track.artists[0].name}`)
        }
    }
    else {
        // console.log(`No track found for ${cacheKey}`)
    }

    return Response.json({ uri: null });
}