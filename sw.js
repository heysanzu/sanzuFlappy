const CACHE = 'flappy-v2';

const ASSETS = [
    './',
    'index.html',
    'flappy.css',
    'flappy/flappy.js',
    'manifest.json',
    'fonts/comic_sans_regular.ttf',
    'src/sanzu.png',
    'src/icons/mute.png',
    'src/icons/unmute.png',
    'src/sounds/bgm.mp3',
    'src/sounds/flap.mp3',
    'src/sounds/score.mp3',
    'src/sounds/die.mp3',
];

self.addEventListener('install', e => {
    e.waitUntil(
        caches.open(CACHE)
            .then(c => c.addAll(ASSETS))
            .then(() => self.skipWaiting())
    );
});

self.addEventListener('activate', e => {
    e.waitUntil(
        caches.keys()
            .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
            .then(() => self.clients.claim())
    );
});

async function slice(res, range) {
    const buf   = await res.arrayBuffer();
    const m     = /bytes=(\d*)-(\d*)/.exec(range);
    const last  = buf.byteLength - 1;
    const start = m && m[1] ? parseInt(m[1], 10) : 0;
    const end   = m && m[2] ? Math.min(parseInt(m[2], 10), last) : last;
    return new Response(buf.slice(start, end + 1), {
        status: 206,
        headers: {
            'Content-Type':   res.headers.get('Content-Type') || 'audio/mpeg',
            'Content-Range':  'bytes ' + start + '-' + end + '/' + buf.byteLength,
            'Content-Length': String(end - start + 1),
        },
    });
}

async function handle(req) {
    const cache = await caches.open(CACHE);
    const hit   = await cache.match(req, { ignoreSearch: true });
    const range = req.headers.get('range');

    if (range) {
        if (hit) return slice(hit, range);
        return fetch(req);
    }

    try {
        const res = await fetch(req);
        if (res.ok && res.status === 200 && new URL(req.url).origin === location.origin) {
            cache.put(req, res.clone());
        }
        return res;
    } catch (err) {
        if (hit) return hit;
        return Response.error();
    }
}

self.addEventListener('fetch', e => {
    if (e.request.method !== 'GET') return;
    e.respondWith(handle(e.request));
});
