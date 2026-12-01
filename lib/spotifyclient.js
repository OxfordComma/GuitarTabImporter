// Minimal Spotify Web API client built on fetch. Server-only.
// Written against the February 2026 Web API (Development Mode):
// playlist contents live under /playlists/{id}/items, and playlists are created via /me/playlists.
// https://developer.spotify.com/documentation/web-api/tutorials/february-2026-migration-guide
import { getProviderAccessToken } from "@/lib/oauth";

const API_BASE = "https://api.spotify.com/v1";
const PLAYLIST_PAGE_SIZE = 50;   // max for GET /playlists/{id}/items
const PLAYLIST_BATCH_SIZE = 100; // max for adding/removing items in one request

export class SpotifyError extends Error {
    constructor(status, message) {
        super(message);
        this.name = "SpotifyError";
        this.status = status;
    }
}

// HTTP status for an error from this client or from Better Auth.
// Better Auth's APIError puts a string ("UNAUTHORIZED") in `status` and the number in `statusCode`.
export function errorStatus(e) {
    const status = typeof e?.status === "number" ? e.status : e?.statusCode;
    return Number.isInteger(status) && status >= 400 && status <= 599 ? status : 500;
}

export const getSpotifyClient = async () => {
    // Better Auth refreshes the token if it has expired
    const { accessToken } = await getProviderAccessToken("spotify");

    async function request(method, path, body) {
        const res = await fetch(`${API_BASE}${path}`, {
            method,
            headers: {
                Authorization: `Bearer ${accessToken}`,
                ...(body ? { "Content-Type": "application/json" } : {}),
            },
            body: body ? JSON.stringify(body) : undefined,
        });
        if (!res.ok) {
            const detail = await res.json().catch(() => null);
            throw new SpotifyError(res.status, detail?.error?.message ?? `Spotify request failed: ${method} ${path}`);
        }
        return res.status === 204 ? null : res.json();
    }

    function batches(list, size) {
        const result = [];
        for (let i = 0; i < list.length; i += size) result.push(list.slice(i, i + size));
        return result;
    }

    return {
        // Returns an array of track objects
        async searchTracks(query, { limit = 5 } = {}) {
            const params = new URLSearchParams({ q: query, type: "track", limit: String(limit) });
            const data = await request("GET", `/search?${params}`);
            return data.tracks?.items ?? [];
        },

        // Returns every track in the playlist (skips deleted/unavailable entries)
        async getPlaylistTracks(playlistId) {
            const tracks = [];
            let offset = 0;
            let total = Infinity;
            while (offset < total) {
                const params = new URLSearchParams({ limit: String(PLAYLIST_PAGE_SIZE), offset: String(offset) });
                const page = await request("GET", `/playlists/${encodeURIComponent(playlistId)}/items?${params}`);
                total = page.total;
                for (const entry of page.items) {
                    const track = entry.item ?? entry.track; // `track` is the pre-2026 field name
                    if (track) tracks.push(track);
                }
                offset += PLAYLIST_PAGE_SIZE;
            }
            return tracks;
        },

        // Returns the new playlist object
        async createPlaylist(name, { description = "", isPublic = false } = {}) {
            return request("POST", "/me/playlists", { name, description, public: isPublic });
        },

        async addTracksToPlaylist(playlistId, uris) {
            for (const batch of batches(uris, PLAYLIST_BATCH_SIZE)) {
                await request("POST", `/playlists/${encodeURIComponent(playlistId)}/items`, { uris: batch });
            }
        },

        async removeTracksFromPlaylist(playlistId, uris) {
            for (const batch of batches(uris, PLAYLIST_BATCH_SIZE)) {
                await request("DELETE", `/playlists/${encodeURIComponent(playlistId)}/items`, {
                    items: batch.map(uri => ({ uri })),
                });
            }
        },
    };
};
