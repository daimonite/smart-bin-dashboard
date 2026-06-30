const pool = require('../config/db');

// GET /api/bins  (admin - full list with settings)
exports.listBins = async (req, res) => {
  const [rows] = await pool.query('SELECT * FROM bins ORDER BY bin_name');
  res.json(rows);
};

// POST /api/bins  (admin only - register a new bin/sensor)
exports.createBin = async (req, res) => {
  try {
    const { sensor_id, bin_name, location, latitude, longitude, bin_height_cm, alert_threshold } = req.body;
    if (!sensor_id || !bin_name) {
      return res.status(400).json({ error: 'sensor_id and bin_name are required.' });
    }
    const [result] = await pool.query(
      `INSERT INTO bins (sensor_id, bin_name, location, latitude, longitude, bin_height_cm, alert_threshold)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [sensor_id, bin_name, location || null, latitude || null, longitude || null,
       bin_height_cm || 100, alert_threshold || 80]
    );
    res.status(201).json({ message: 'Bin registered.', id: result.insertId });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ error: 'A bin with that sensor_id already exists.' });
    }
    console.error(err);
    res.status(500).json({ error: 'Server error creating bin.' });
  }
};

// PUT /api/bins/:id  (admin only)
exports.updateBin = async (req, res) => {
  const { bin_name, location, latitude, longitude, bin_height_cm, alert_threshold, status } = req.body;
  await pool.query(
    `UPDATE bins SET bin_name=?, location=?, latitude=?, longitude=?, bin_height_cm=?,
     alert_threshold=?, status=? WHERE id=?`,
    [bin_name, location, latitude, longitude, bin_height_cm, alert_threshold, status, req.params.id]
  );
  res.json({ message: 'Bin updated.' });
};

// DELETE /api/bins/:id (admin only)
exports.deleteBin = async (req, res) => {
  await pool.query('DELETE FROM bins WHERE id = ?', [req.params.id]);
  res.json({ message: 'Bin deleted.' });
};

// ---------------------------------------------------------------
// GET /api/route/recommendation?depot_lat=&depot_lng=
// Simple nearest-neighbour route: visit only bins at/above their alert
// threshold, in the shortest practical order starting from the depot
// (e.g. the collection truck's yard). Good enough for a 5-15 bin pilot;
// swap for a real routing API (e.g. OSRM/Google Directions) later.
// ---------------------------------------------------------------
function haversineKm(lat1, lon1, lat2, lon2) {
  const R = 6371;
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLon = (lon2 - lon1) * Math.PI / 180;
  const a = Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

exports.getRouteRecommendation = async (req, res) => {
  const depotLat = parseFloat(req.query.depot_lat) || -6.8160; // default: roughly central Dar es Salaam
  const depotLng = parseFloat(req.query.depot_lng) || 39.2800;

  const [rows] = await pool.query(`
    SELECT b.id, b.bin_name, b.location, b.latitude, b.longitude, b.alert_threshold,
           r.fill_level, r.recorded_at
    FROM bins b
    LEFT JOIN readings r ON r.id = (
      SELECT id FROM readings WHERE bin_id = b.id ORDER BY recorded_at DESC LIMIT 1
    )
    WHERE b.status = 'active'
  `);

  const needsCollection = rows.filter(
    b => b.fill_level !== null && b.fill_level >= b.alert_threshold && b.latitude && b.longitude
  );

  if (needsCollection.length === 0) {
    return res.json({ message: 'No bins currently need collection.', route: [] });
  }

  // Greedy nearest-neighbour from the depot
  const unvisited = [...needsCollection];
  const route = [];
  let currentLat = depotLat;
  let currentLng = depotLng;
  let totalKm = 0;

  while (unvisited.length > 0) {
    let nearestIdx = 0;
    let nearestDist = Infinity;
    unvisited.forEach((bin, idx) => {
      const d = haversineKm(currentLat, currentLng, bin.latitude, bin.longitude);
      if (d < nearestDist) { nearestDist = d; nearestIdx = idx; }
    });
    const next = unvisited.splice(nearestIdx, 1)[0];
    totalKm += nearestDist;
    route.push({ ...next, distance_from_previous_km: Math.round(nearestDist * 100) / 100 });
    currentLat = next.latitude;
    currentLng = next.longitude;
  }

  res.json({
    message: `${route.length} bin(s) need collection.`,
    total_distance_km: Math.round(totalKm * 100) / 100,
    route
  });
};
