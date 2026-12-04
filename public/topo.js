/*
 * Minimal TopoJSON decoder (replaces the topojson-client CDN script).
 * Implements topojson.feature() for the geometry types used by world-atlas:
 * Polygon, MultiPolygon, LineString, MultiLineString, Point, MultiPoint, GeometryCollection.
 * Supports quantized topologies (transform + delta-encoded arcs).
 */
(function () {
  'use strict';

  function decodeArcs(topo) {
    const t = topo.transform;
    if (!t) return topo.arcs;
    const [kx, ky] = t.scale, [dx, dy] = t.translate;
    return topo.arcs.map(arc => {
      let x = 0, y = 0;
      return arc.map(p => { x += p[0]; y += p[1]; return [x * kx + dx, y * ky + dy, ...p.slice(2)]; });
    });
  }
  function pointTransform(topo) {
    const t = topo.transform;
    if (!t) return p => p;
    const [kx, ky] = t.scale, [dx, dy] = t.translate;
    return p => [p[0] * kx + dx, p[1] * ky + dy, ...p.slice(2)];
  }

  function feature(topo, obj) {
    if (typeof obj === 'string') obj = topo.objects[obj];
    const arcs = decodeArcs(topo), pt = pointTransform(topo);

    // An arc index i >= 0 is used as-is; ~i (negative) means the arc is reversed.
    const line = idx => {
      const out = [];
      for (const i of idx) {
        const a = arcs[i < 0 ? ~i : i];
        const pts = i < 0 ? a.slice().reverse() : a;
        if (out.length) out.pop();           // shared point between consecutive arcs
        for (const p of pts) out.push(p.slice());
      }
      if (out.length < 2) out.push(out[0]);
      return out;
    };
    const ring = idx => { const r = line(idx); while (r.length < 4) r.push(r[0]); return r; };

    function geometry(o) {
      const type = o.type;
      switch (type) {
        case 'GeometryCollection': return { type, geometries: o.geometries.map(geometry) };
        case 'Point': return { type, coordinates: pt(o.coordinates) };
        case 'MultiPoint': return { type, coordinates: o.coordinates.map(pt) };
        case 'LineString': return { type, coordinates: line(o.arcs) };
        case 'MultiLineString': return { type, coordinates: o.arcs.map(line) };
        case 'Polygon': return { type, coordinates: o.arcs.map(ring) };
        case 'MultiPolygon': return { type, coordinates: o.arcs.map(p => p.map(ring)) };
        default: return null;
      }
    }
    const toFeature = o => ({ type: 'Feature', id: o.id, properties: o.properties || {}, geometry: geometry(o) });
    return obj.type === 'GeometryCollection'
      ? { type: 'FeatureCollection', features: obj.geometries.map(toFeature) }
      : toFeature(obj);
  }

  window.topojson = { feature };
})();
