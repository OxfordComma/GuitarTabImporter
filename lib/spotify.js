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

// Runs the sync and reports any failure in the status bar instead of throwing
export async function syncToSpotify(tabs, playlistId, setStatus) {
    try {
        await runSync(tabs, playlistId, setStatus);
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
    const playlistResponse = await fetch(`/api/spotify/playlist?id=${encodeURIComponent(playlistId)}`);
    const playlistData = await playlistResponse.json().catch(() => ({}));
    if (!playlistResponse.ok) {
        throw new Error(`couldn't read the playlist (${playlistResponse.status}): ${playlistData.error ?? 'unknown error'}`);
    }
    const { allTracks, currentUris, currentTitles } = playlistData;
    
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
    const syncResponse = await fetch('/api/spotify/sync', {
        method: 'PUT',
        body: JSON.stringify({ 
            playlistId, 
            toBeAdded, 
            toBeRemoved, 
        })
    });

    if (!syncResponse.ok) {
        const syncData = await syncResponse.json().catch(() => ({}));
        throw new Error(`couldn't update the playlist (${syncResponse.status}): ${syncData.error ?? 'unknown error'}`);
    }
    
    setStatus({ label: 'Sync Complete!', current: fullCount, total: fullCount });
    await new Promise(resolve => setTimeout(resolve, 1000));
    setStatus({ label: '', current: 0, total: 0 });

};
