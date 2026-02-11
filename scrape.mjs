const API_URL = 'https://bandcamp.com/api/discover/1/discover_web';

async function getTracksWithTags(tags, opts = {}) {
    const { concurrency = 5, numAlbums = 20 } = opts;
    const tagList = Array.isArray(tags) ? tags : [tags]

    const albums = await discoverAlbums(tagList, numAlbums);

    const results = await mapWithConcurrency(albums, concurrency, async (album) => {
        const tracks = await extractTracks(album.url);
        return tracks.map(t => ({
            name:     t.name,
            artist:   album.artist,
            album:    album.name,
            duration: t.duration,
            url:      t.url,
            imageUrl: album.imageUrl,
            tags:     album.tags
        }));
  })

  return results.flat()
}

async function discoverAlbums(tags, size) {
    const res = await fetch(API_URL, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json' 
        },
        body: JSON.stringify({
            tag_norm_names: tags,
            category_id: 0,
            geoname_id: 0,
            slice: 'top',
            cursor: null,
            size,
            include_result_types: ['a'],
            time_facet_id: null
        })
    });
    const data = await res.json();
        return data.results.map(r => ({
            name:     r.title,
            artist:   r.band_name,
            url:      r.item_url.split('?')[0],
            imageUrl: `https://f4.bcbits.com/img/a${r.primary_image.image_id}_2.jpg`,
            tags:     r.genre_text?.split(', ') ?? [] //
        }));
}

async function extractTracks(albumUrl) {
    const html = await fetch(albumUrl).then(res => res.text());
    const match = html.match(/data-tralbum="([^"]*)"/);
    if(!match) return [];

    const json = match[1].replace(/&quot;/g, '"').replace(/&amp;/g, '&');
    const data = JSON.parse(json);
    return (data.trackinfo || []).map(t => ({
        name:     t.title,
        duration: t.duration,
        url:      t.title_link ? `${new URL(albumUrl).origin}${t.title_link}` : albumUrl
    }));
}

async function mapWithConcurrency(items, limit, fn) {
    const results = [];
    let i = 0;
    async function worker() {
        while (i < items.length) {
            const idx = i++;
            try { 
                results[idx] = await fn(items[idx]);
            }
            catch { 
                results[idx] = []; 
            }
        }
    }
    await Promise.all(Array.from({ length: limit }, worker));
    return results;
}

//to run with cli
const tags = process.argv.slice(2);

if (!tags.length) {
    console.error('Usage: node index.mjs <tag1> [tag2] ...');
    process.exit(1);
}

const tracks = await getTracksWithTags(tags);
console.log(`${tracks.length} songs found\n`);

tracks.slice(0, 10).forEach(t => {
    console.log(`  ${t.artist} - ${t.name}`)
    console.log(`    album: ${t.album}`)
    console.log(`    duration: ${t.duration}`)
    console.log(`    url: ${t.url}`)
    console.log()
})