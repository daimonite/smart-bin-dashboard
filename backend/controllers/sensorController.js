const pool = require('../config/db');

// Converts a raw ultrasonic distance reading into a 0-100% fill level.
// distance_cm = empty space between the sensor (mounted at the top) and the waste surface.
// fill % = how much of the bin's height is taken up by waste.
function calcFillLevel(distance_cm, bin_height_cm) {
  const filledHeight = bin_height_cm - distance_cm;
  let pct = Math.round((filledHeight / bin_height_cm) * 100);
  if (pct < 0) pct = 0;
  if (pct > 100) pct = 100;
  return pct;
}

// POST /api/sensors/data   <- called by the LoRa gateway ESP32
// body: { sensor_id, distance_cm, battery_voltage?, rssi? }
exports.receiveReading = async (req, res) => {
  try {
    const { sensor_id, distance_cm, battery_voltage, rssi } = req.body;
    if (!sensor_id || distance_cm === undefined) {
      return res.status(400).json({ error: 'sensor_id and distance_cm are required.' });
    }

    const [binRows] = await pool.query('SELECT * FROM bins WHERE sensor_id = ?', [sensor_id]);
    if (binRows.length === 0) {
      return res.status(404).json({ error: `No bin registered with sensor_id "${sensor_id}".` });
    }
    const bin = binRows[0];

    const fill_level = calcFillLevel(distance_cm, bin.bin_height_cm);

    const [result] = await pool.query(
      `INSERT INTO readings (bin_id, distance_cm, fill_level, battery_voltage, rssi)
       VALUES (?, ?, ?, ?, ?)`,
      [bin.id, distance_cm, fill_level, battery_voltage || null, rssi || null]
    );

    let alertCreated = null;
    if (fill_level >= bin.alert_threshold) {
      const [recentAlert] = await pool.query(
        `SELECT id FROM alerts WHERE bin_id = ? AND resolved = 0 ORDER BY created_at DESC LIMIT 1`,
        [bin.id]
      );
      if (recentAlert.length === 0) {
        await pool.query(
          `INSERT INTO alerts (bin_id, fill_level, message) VALUES (?, ?, ?)`,
          [bin.id, fill_level, `${bin.bin_name} reached ${fill_level}% — needs collection.`]
        );
        alertCreated = { bin_id: bin.id, bin_name: bin.bin_name, fill_level };
      }
    }

    const payload = {
      bin_id: bin.id,
      sensor_id,
      bin_name: bin.bin_name,
      fill_level,
      distance_cm,
      recorded_at: new Date().toISOString()
    };

    // Push the new reading to every connected dashboard in real time
    const io = req.app.get('io');
    if (io) {
      io.emit('reading:new', payload);
      if (alertCreated) io.emit('alert:new', alertCreated);
    }

    res.status(201).json({ message: 'Reading stored.', reading_id: result.insertId, fill_level });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error storing reading.' });
  }
};

// GET /api/bins/latest  -> latest fill level for every bin (main dashboard view)
exports.getLatestPerBin = async (req, res) => {
  const [rows] = await pool.query(`
    SELECT b.id, b.sensor_id, b.bin_name, b.location, b.latitude, b.longitude,
           b.alert_threshold, b.status,
           r.fill_level, r.distance_cm, r.recorded_at
    FROM bins b
    LEFT JOIN readings r ON r.id = (
      SELECT id FROM readings WHERE bin_id = b.id ORDER BY recorded_at DESC LIMIT 1
    )
    ORDER BY b.bin_name
  `);
  res.json(rows);
};

// GET /api/bins/:id/history?hours=24  -> reading history for trend chart
exports.getBinHistory = async (req, res) => {
  const hours = parseInt(req.query.hours) || 24;
  const [rows] = await pool.query(
    `SELECT fill_level, distance_cm, recorded_at FROM readings
     WHERE bin_id = ? AND recorded_at >= NOW() - INTERVAL ? HOUR
     ORDER BY recorded_at ASC`,
    [req.params.id, hours]
  );
  res.json(rows);
};

// GET /api/alerts?resolved=0
exports.getAlerts = async (req, res) => {
  const resolved = req.query.resolved === '1' ? 1 : 0;
  const [rows] = await pool.query(
    `SELECT a.id, a.fill_level, a.message, a.resolved, a.created_at, b.bin_name, b.location
     FROM alerts a JOIN bins b ON b.id = a.bin_id
     WHERE a.resolved = ?
     ORDER BY a.created_at DESC`,
    [resolved]
  );
  res.json(rows);
};

// PATCH /api/alerts/:id/resolve
exports.resolveAlert = async (req, res) => {
  await pool.query(
    `UPDATE alerts SET resolved = 1, resolved_at = NOW() WHERE id = ?`,
    [req.params.id]
  );
  res.json({ message: 'Alert marked resolved.' });
};
