import L, { type Map as LeafletMap, type MapOptions } from 'leaflet';

/** Valid Web Mercator lat range, +/- the whole longitude span. */
const WORLD_BOUNDS = L.latLngBounds([-85.05112878, -180], [85.05112878, 180]);

/**
 * Default map view: Morocco. The application is operated for Morocco, Europe
 * and Africa, so a map with no data-driven framing starts on the Casablanca
 * area rather than in the middle of the United States.
 */
export const DEFAULT_MAP_CENTER: [number, number] = [31.7917, -7.0926];
export const DEFAULT_MAP_ZOOM = 6;

/**
 * Map constructor options that keep panning within the world instead of
 * dragging into the empty gray space past the poles/antimeridian. Spread
 * into the options passed to `L.map(...)`.
 */
export const worldBoundsMapOptions: Partial<MapOptions> = {
  maxBounds: WORLD_BOUNDS.pad(0.15),
  maxBoundsViscosity: 1.0,
};

/** Tile layer options that stop the world tiles repeating when zoomed out. */
export const noWrapTileOptions = { noWrap: true } as const;

/**
 * Caps zoom-out at the point where the whole world just fits the container,
 * so scrolling/clicking "-" can't go past the map's edge into empty gray
 * space. Recomputed on resize since the right cap depends on container size.
 */
export function capWorldZoomOut(map: LeafletMap): void {
  const capMinZoom = () => map.setMinZoom(map.getBoundsZoom(WORLD_BOUNDS, true));
  map.whenReady(capMinZoom);
  map.on('resize', capMinZoom);
}

/**
 * Removes a Leaflet map without letting a pending zoom animation crash.
 *
 * Leaflet 1.9 schedules `_onZoomTransitionEnd` on a 250 ms timer that
 * `map.remove()` does not cancel. If the map is torn down while a zoom
 * animation is in flight (quick navigation, tab switch, a `fitBounds`
 * followed by unmount), the timer fires on a removed map and throws
 * `Cannot read properties of undefined (reading '_leaflet_pos')`.
 * Clearing the private `_animatingZoom` flag first makes that callback return
 * immediately, which is the same guard Leaflet itself checks.
 */
export function disposeMap(map: LeafletMap): void {
  (map as unknown as { _animatingZoom?: boolean })._animatingZoom = false;
  map.remove();
}

/**
 * Robustly keep a Leaflet map sized to its container.
 *
 * Fixes the recurring empty / half-rendered map: Leaflet computes tile layout
 * from the container size, but on first paint (and after tab switches, sidebar
 * animations, or async data arriving) the container often isn't at its final
 * size yet, so a single `invalidateSize()` on a fixed timeout misses. This:
 *  - invalidates on the next frame + a few settle passes,
 *  - invalidates again whenever the container actually resizes (ResizeObserver),
 *  - invalidates once the map is ready.
 *
 * Returns a cleanup function — call it alongside `map.remove()`.
 */
export function keepMapSized(map: LeafletMap, container: HTMLElement): () => void {
  const invalidate = () => { try { map.invalidateSize(); } catch { /* map may be torn down */ } };

  const raf = requestAnimationFrame(invalidate);
  const timers = [60, 200, 500, 1000].map((ms) => setTimeout(invalidate, ms));

  let ro: ResizeObserver | null = null;
  if (typeof ResizeObserver !== 'undefined') {
    ro = new ResizeObserver(() => invalidate());
    ro.observe(container);
  }

  try { map.whenReady(invalidate); } catch { /* noop */ }

  return () => {
    cancelAnimationFrame(raf);
    timers.forEach(clearTimeout);
    ro?.disconnect();
  };
}

/**
 * The basemap every Leaflet surface draws.
 *
 * One place decides the tile source, so a change lands everywhere at once. That is the lesson
 * from #158: four surfaces each hardcoded a CartoDB URL, the migration that deleted the old
 * pages took the OpenStreetMap URLs with them, and Carto later started demanding an account.
 * Nobody chose Carto; it won by elimination, on four separate lines.
 *
 * OpenStreetMap's standard tiles need no key and no account, which is what makes them the right
 * default. They are light-only, so map panels read light even in dark theme. That is accepted:
 * there is no free, keyless, dark raster basemap whose terms are worth depending on, and a
 * washed-out CSS filter looks worse than an honest light map.
 *
 * Attribution is required by the OSM licence. Do not remove it.
 */
// In dev (including VS Code / ngrok tunnels) route tiles through Vite's same-origin
// proxy so tunnelled domains are not rejected by OpenStreetMap's tile policy.
const OSM_TILE_URL = import.meta.env.DEV
  ? '/map-tiles/{z}/{x}/{y}.png'
  : 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';
const OSM_ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

export function createBaseTileLayer(): L.TileLayer {
  return L.tileLayer(OSM_TILE_URL, {
    attribution: OSM_ATTRIBUTION,
    maxZoom: 19,
    ...noWrapTileOptions,
  });
}

/** Convenience for the common case where the layer is added immediately and never toggled. */
export function addBaseTileLayer(map: LeafletMap): L.TileLayer {
  return createBaseTileLayer().addTo(map);
}
