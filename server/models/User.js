const { randomUUID } = require('crypto');
const bcrypt = require('bcryptjs');
const { query } = require('../config/db');

function mapUserRow(row, includePassword = false) {
  if (!row) return null;
  const user = {
    _id: row.id,
    id: row.id,
    name: row.name,
    mobile: row.mobile,
    email: row.email,
    role: row.role,
    isActive: row.is_active,
    profilePhoto: row.profile_photo,
    createdAt: row.created_at
  };
  if (includePassword) user.password = row.password;
  return user;
}

const User = {
  isValidId(id) {
    return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(id || ''));
  },

  async findById(id, { includePassword = false } = {}) {
    if (!this.isValidId(id)) return null;
    const { rows } = await query('SELECT * FROM users WHERE id = $1 LIMIT 1', [id]);
    return mapUserRow(rows[0], includePassword);
  },

  async findByIdentifier(identifier, role = null) {
    const clean = String(identifier || '').trim();
    const lower = clean.toLowerCase();
    const sql = role
      ? 'SELECT * FROM users WHERE (email = $1 OR mobile = $2) AND role = $3 LIMIT 1'
      : 'SELECT * FROM users WHERE (email = $1 OR mobile = $2) LIMIT 1';
    const params = role ? [lower, clean, role] : [lower, clean];
    const { rows } = await query(sql, params);
    return mapUserRow(rows[0], true);
  },

  async findByEmailOrMobile(email, mobile, excludeId = null) {
    const cleanEmail = String(email || '').trim().toLowerCase();
    const cleanMobile = String(mobile || '').trim();
    if (excludeId) {
      const { rows } = await query(
        'SELECT * FROM users WHERE (email = $1 OR mobile = $2) AND id <> $3 LIMIT 1',
        [cleanEmail, cleanMobile, excludeId]
      );
      return mapUserRow(rows[0]);
    }
    const { rows } = await query(
      'SELECT * FROM users WHERE email = $1 OR mobile = $2 LIMIT 1',
      [cleanEmail, cleanMobile]
    );
    return mapUserRow(rows[0]);
  },

  async findAdmin() {
    const { rows } = await query("SELECT * FROM users WHERE role = 'admin' LIMIT 1");
    return mapUserRow(rows[0]);
  },

  async create({ name, mobile, email, password, role = 'user' }) {
    const id = randomUUID();
    const salt = await bcrypt.genSalt(12);
    const hashed = await bcrypt.hash(password, salt);
    const { rows } = await query(
      `INSERT INTO users (id, name, mobile, email, password, role)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING *`,
      [id, name.trim(), mobile.trim(), email.trim().toLowerCase(), hashed, role]
    );
    return mapUserRow(rows[0]);
  },

  async matchPassword(enteredPassword, hashedPassword) {
    return bcrypt.compare(enteredPassword, hashedPassword);
  },

  async updateProfile(id, { name, email }) {
    const { rows } = await query(
      'UPDATE users SET name = $1, email = $2 WHERE id = $3 RETURNING *',
      [name.trim(), email.trim().toLowerCase(), id]
    );
    return mapUserRow(rows[0]);
  },

  async updateProfilePhoto(id, photoUrl) {
    const { rows } = await query(
      'UPDATE users SET profile_photo = $1 WHERE id = $2 RETURNING *',
      [photoUrl, id]
    );
    return mapUserRow(rows[0]);
  },

  async updatePassword(id, newPassword) {
    const salt = await bcrypt.genSalt(12);
    const hashed = await bcrypt.hash(newPassword, salt);
    await query('UPDATE users SET password = $1 WHERE id = $2', [hashed, id]);
  },

  async toggleActive(id) {
    const { rows } = await query(
      'UPDATE users SET is_active = NOT is_active WHERE id = $1 RETURNING *',
      [id]
    );
    return mapUserRow(rows[0]);
  },

  async deleteById(id) {
    if (!this.isValidId(id)) return false;
    await query('DELETE FROM users WHERE id = $1', [id]);
    return true;
  },

  async countUsers() {
    const { rows } = await query("SELECT COUNT(*)::int AS cnt FROM users WHERE role = 'user'");
    return rows[0]?.cnt || 0;
  },

  async listUsers({ search = '', page = 1, limit = 20 }) {
    const params = [];
    let where = "WHERE role = 'user'";
    if (search && search.trim()) {
      params.push(`%${search.trim()}%`);
      where += ' AND (name ILIKE $1 OR email ILIKE $1 OR mobile ILIKE $1)';
    }

    const countRes = await query(`SELECT COUNT(*)::int AS cnt FROM users ${where}`, params);
    const total = countRes.rows[0]?.cnt || 0;

    const offset = (page - 1) * limit;
    const listParams = [...params, limit, offset];
    const limitIdx = params.length + 1;
    const offsetIdx = params.length + 2;

    const { rows } = await query(
      `SELECT * FROM users ${where} ORDER BY created_at DESC LIMIT $${limitIdx} OFFSET $${offsetIdx}`,
      listParams
    );
    return { users: rows.map(r => mapUserRow(r)), total };
  },

  async addNotification(userId, message) {
    const id = randomUUID();
    await query(
      'INSERT INTO notifications (id, user_id, message, read) VALUES ($1, $2, $3, false)',
      [id, userId, message]
    );
  },

  async getNotifications(userId) {
    const { rows } = await query(
      'SELECT id, message, read, created_at FROM notifications WHERE user_id = $1 ORDER BY created_at DESC',
      [userId]
    );
    return rows.map(r => ({
      _id: r.id,
      message: r.message,
      read: r.read,
      createdAt: r.created_at
    }));
  },

  async markAllNotificationsRead(userId) {
    await query('UPDATE notifications SET read = true WHERE user_id = $1', [userId]);
  }
};

module.exports = User;
