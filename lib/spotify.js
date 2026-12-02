export const clean = (str) => {
    return str
        ?.toLowerCase()
        // 0. Fix non-English characters
        .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
        // 1. Remove everything after a dash (Remasters, Years, etc.)
        .replace(/-.*$/, '') 
        // 2. Remove specific Spotify suffixes that often follow a dash or parens
        .replace(/\b(remaster(ed)?|live|version|studio|mono|stereo|anniversary)\b.*$/g, '')
        // 3. Remove common text in parentheses/brackets
        .replace(/\(.*\)/g, '')
        .replace(/\[.*\]/g, '')
        // 4. Standard cleanup
        .replace(/[^a-z0-9 ]/g, '')
        .replace(/\s+/g, ' ')
        .trim() || '';
};

import { requestJson } from '@/lib/request';

/**
 * Syncs tabs to a Spotify playlist, creating the playlist first if there isn't one yet.
 * Shared by the Library and Projects pages. Reports progress and failures through
 * setStatus instead of throwing.
 *
 *  - name: used for a new playlist ("[TABR] <name>")
 *  - playlistId: existing playlist id, or falsy to create one
 *  - onPlaylistCreated(id): persist the new id (profile or project); awaited before syncing
 */
export async function updateSpotifyPlaylist({ name, tabs, playlistId, onPlaylistCreated, setStatus }) {
    try {
        if (!playlistId) {
            setStatus({ current: 0, total: 1, label: 'Creating Spotify playlist...' });
            const playlist = await requestJson('/api/spotify/playlist', {
                method: 'POST',
                body: JSON.stringify({ name }),
            });
            playlistId = playlist.id;
            await onPlaylistCreated?.(playlistId);
        }
        // Skip tabs that no longer exist (e.g. deleted from the library but still in a project)
        await runSync(tabs.filter(Boolean), playlistId, setStatus);
    } catch (e) {
        console.error('Spotify sync failed:', e);
        setStatus({ label: `Spotify sync failed: ${e.message}`, current: 0, total: 1 });
        await new Promise(resolve => setTimeout(resolve, 8000));
        setStatus({ label: '', current: 0, total: 0 });
    }
}

async function runSync(tabs, playlistId, setStatus) {
    const CONCURRENCY_LIMIT = 10;
    const fullCount = tabs.length;

    // 1. Initial Setup
    setStatus({ current: 0, total: tabs.length, label: 'Initializing...' });

    // 2. Fetch current playlist state to avoid re-adding
    const { allTracks, currentUris, currentTitles } = await requestJson(`/api/spotify/playlist?id=${encodeURIComponent(playlistId)}`);
    
    const tabTitles = tabs.map(t => clean(`${t.artistName} ${t.songName}`));
    const toSearch = tabs.filter(t => !currentTitles.includes(clean(`${t.artistName} ${t.songName}`)));
    const alreadySyncedCount = fullCount - toSearch.length;
    const toBeAdded = [];

    setStatus({ current: alreadySyncedCount, total: fullCount, label: `Found ${alreadySyncedCount} existing songs...` });
    await new Promise(resolve => setTimeout(resolve, 100));

    // 3. Parallel Batch Processing
    for (let i = 0; i < toSearch.length; i += CONCURRENCY_LIMIT) {
        const batch = toSearch.slice(i, i + CONCURRENCY_LIMIT);
        
        setStatus(s => ({ 
            ...s, 
            current: alreadySyncedCount + i, 
            label: `Fetching page ${Math.floor(i/CONCURRENCY_LIMIT) + 1}...` 
        }));

        // Fire off multiple requests simultaneously
        const results = await Promise.all(
            batch.map(tab => 
                fetch(`/api/spotify/search?q=${encodeURIComponent(tab.songName)}&artist=${encodeURIComponent(tab.artistName)}`)
                    .then(res => res.json())
                    .catch(() => ({ uri: null }))
            )
        );

        // Collect successful URIs
        const batchUris = results.map(r => r.uri).filter(uri => uri && !currentUris.includes(uri));
        toBeAdded.push(...batchUris);
    }

    // console.log('to be added:', toBeAdded)
    
    // Identify tracks on Spotify that don't match any tab, exactly or as a substring
    const toBeRemoved = allTracks
        .filter(spotifyTrack => {
            const title = clean(spotifyTrack.title);
            const matchesTab = tabTitles.includes(title) || tabTitles.some(t => t && title.includes(t));
            return !matchesTab;
        })
        .map(spotifyTrack => spotifyTrack.uri);

    // console.log('to be removed:', toBeRemoved)

    // 4. Final Sync (Bulk Add/Remove)
    setStatus(s => ({ ...s, current: fullCount, label: 'Finalizing playlist on Spotify...' }));
    await requestJson('/api/spotify/sync', {
        method: 'PUT',
        body: JSON.stringify({
            playlistId,
            toBeAdded,
            toBeRemoved,
        })
    });

    setStatus({ label: 'Sync Complete!', current: fullCount, total: fullCount });
    await new Promise(resolve => setTimeout(resolve, 1000));
    setStatus({ label: '', current: 0, total: 0 });

};
