const express = require('express');
const router = express.Router();
const authenticateToken = require('../middleware/auth.middleware');

const db = require('../config/db');

router.use(authenticateToken);

function getAuthorizedUserId(req, requestedId) {
    const userId = Number.parseInt(String(req.user?.id || ''), 10);
    if (!Number.isInteger(userId) || userId <= 0) return null;
    if (requestedId && Number.parseInt(String(requestedId), 10) !== userId) return false;
    return userId;
}

// ✅ GET /api/user/addresses - Fetch user addresses
router.get('/addresses', async (req, res) => {
    try {
        const userId = getAuthorizedUserId(req, req.query.user_id);
        if (userId === false) return res.status(403).json({ error: 'Cannot access another user\'s addresses' });
        if (!userId) return res.status(401).json({ error: 'Login required' });

        const query = `
            SELECT * FROM user_addresses 
            WHERE user_id = $1 
            ORDER BY is_default DESC, created_at DESC
        `;

        const result = await db.query(query, [userId]);
        res.json(result.rows);
    } catch (error) {
        console.error('DB Error:', error);
        res.status(500).json([]);
    }
});

// ✅ POST /api/user/addresses - Save new address (as DEFAULT)
router.post('/addresses', async (req, res) => {
    try {
        const { user_id: requestedUserId, address } = req.body;
        const userId = getAuthorizedUserId(req, requestedUserId);

        if (userId === false) return res.status(403).json({ error: 'Cannot save an address for another user' });
        if (!userId || !address) return res.status(400).json({ error: 'Login and address are required' });

        // First make ALL existing addresses non-default
        await db.query(
            'UPDATE user_addresses SET is_default = FALSE WHERE user_id = $1',
            [userId]
        );

        // Insert NEW address as DEFAULT
        const query = `
            INSERT INTO user_addresses (user_id, name, mobile, line1, line2, city, state, pin, is_default)
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
            RETURNING *
        `;

        const result = await db.query(query, [
            userId,
            address.name,
            address.mobile,
            address.line1,
            address.line2 || null,
            address.city,
            address.state,
            address.pin,
            true
        ]);

        res.json({ success: true, address: result.rows[0] });
    } catch (error) {
        console.error('DB Error:', error);
        res.status(500).json({ error: 'Failed to save address' });
    }
});

module.exports = router;
