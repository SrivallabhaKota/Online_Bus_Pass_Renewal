const { randomUUID } = require('crypto');
const { query } = require('../config/db');

function parseJson(val, fallback = {}) {
  if (val === null || val === undefined) return fallback;
  if (typeof val === 'string') {
    try { return JSON.parse(val); } catch { return fallback; }
  }
  return val;
}

function mapAppRow(row) {
  if (!row) return null;
  const app = {
    _id: row.id,
    id: row.id,
    applicationId: row.application_id,
    userId: row.user_name !== undefined
      ? { _id: row.user_id, name: row.user_name, email: row.user_email, mobile: row.user_mobile }
      : row.user_id,
    personalDetails: parseJson(row.personal_details, {}),
    addressDetails: parseJson(row.address_details, {}),
    passCategory: row.pass_category,
    passPlan: row.pass_plan || 'Monthly',
    studentDetails: parseJson(row.student_details, {}),
    employeeDetails: parseJson(row.employee_details, {}),
    generalDetails: parseJson(row.general_details, {}),
    travelDetails: parseJson(row.travel_details, {}),
    previousPassDetails: parseJson(row.previous_pass_details, {}),
    documents: parseJson(row.documents, {}),
    payment: parseJson(row.payment, { status: 'Pending', amount: 250 }),
    applicationStatus: row.application_status,
    adminRemarks: row.admin_remarks,
    reviewedBy: row.reviewed_by,
    reviewedAt: row.reviewed_at,
    busPass: parseJson(row.bus_pass, null),
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
  return app;
}

function generateApplicationId() {
  return 'APP' + Date.now().toString().slice(-6) + Math.floor(100 + Math.random() * 900);
}

const Application = {
  isValidId(id) {
    return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(id || ''));
  },

  async findDraftByUser(userId) {
    const { rows } = await query(
      `SELECT * FROM applications
       WHERE user_id = $1 AND application_status = 'Draft'
       ORDER BY updated_at DESC LIMIT 1`,
      [userId]
    );
    return mapAppRow(rows[0]);
  },

  async findByUser(userId) {
    const { rows } = await query(
      'SELECT * FROM applications WHERE user_id = $1 ORDER BY created_at DESC',
      [userId]
    );
    return rows.map(mapAppRow);
  },

  async findByIdForUser(id, userId) {
    if (!this.isValidId(id)) return null;
    const { rows } = await query(
      'SELECT * FROM applications WHERE id = $1 AND user_id = $2 LIMIT 1',
      [id, userId]
    );
    return mapAppRow(rows[0]);
  },

  async findByIdWithUser(id) {
    if (!this.isValidId(id)) return null;
    const { rows } = await query(
      `SELECT a.*, u.name AS user_name, u.email AS user_email, u.mobile AS user_mobile
       FROM applications a
       LEFT JOIN users u ON a.user_id = u.id
       WHERE a.id = $1 LIMIT 1`,
      [id]
    );
    return mapAppRow(rows[0]);
  },

  async findApprovedByPassNumber(passNumber) {
    const target = String(passNumber || '').trim().toUpperCase();
    const { rows } = await query(
      "SELECT * FROM applications WHERE application_status = 'Approved' AND bus_pass IS NOT NULL"
    );
    const match = rows.find(r => {
      const bp = parseJson(r.bus_pass, null);
      return bp?.passNumber && bp.passNumber.toUpperCase() === target;
    });
    return mapAppRow(match);
  },

  async create(userId, data) {
    const id = randomUUID();
    const applicationId = generateApplicationId();
    const { rows } = await query(
      `INSERT INTO applications (
        id, application_id, user_id,
        personal_details, address_details, pass_category, pass_plan,
        student_details, employee_details, general_details,
        travel_details, previous_pass_details, documents, payment, application_status
      ) VALUES (
        $1, $2, $3,
        $4::jsonb, $5::jsonb, $6, $7,
        $8::jsonb, $9::jsonb, $10::jsonb,
        $11::jsonb, $12::jsonb, $13::jsonb, $14::jsonb, 'Draft'
      ) RETURNING *`,
      [
        id,
        applicationId,
        userId,
        JSON.stringify(data.personalDetails || {}),
        JSON.stringify(data.addressDetails || {}),
        data.passCategory || 'Student',
        data.passPlan || 'Monthly',
        JSON.stringify(data.studentDetails || {}),
        JSON.stringify(data.employeeDetails || {}),
        JSON.stringify(data.generalDetails || {}),
        JSON.stringify(data.travelDetails || {}),
        JSON.stringify(data.previousPassDetails || {}),
        JSON.stringify(data.documents || {}),
        JSON.stringify(data.payment || { status: 'Pending', amount: 250 })
      ]
    );
    return mapAppRow(rows[0]);
  },

  async updateDraft(id, userId, data) {
    const { rows } = await query(
      `UPDATE applications SET
        personal_details = $1::jsonb,
        address_details = $2::jsonb,
        pass_category = $3,
        pass_plan = $4,
        student_details = $5::jsonb,
        employee_details = $6::jsonb,
        general_details = $7::jsonb,
        travel_details = $8::jsonb,
        previous_pass_details = $9::jsonb,
        updated_at = NOW()
      WHERE id = $10 AND user_id = $11
      RETURNING *`,
      [
        JSON.stringify(data.personalDetails || {}),
        JSON.stringify(data.addressDetails || {}),
        data.passCategory || 'Student',
        data.passPlan || 'Monthly',
        JSON.stringify(data.studentDetails || {}),
        JSON.stringify(data.employeeDetails || {}),
        JSON.stringify(data.generalDetails || {}),
        JSON.stringify(data.travelDetails || {}),
        JSON.stringify(data.previousPassDetails || {}),
        id,
        userId
      ]
    );
    return mapAppRow(rows[0]);
  },

  async updateDocuments(id, documents) {
    const { rows } = await query(
      'UPDATE applications SET documents = $1::jsonb, updated_at = NOW() WHERE id = $2 RETURNING *',
      [JSON.stringify(documents), id]
    );
    return mapAppRow(rows[0]);
  },

  async markPaidAndSubmitted(id, paymentObj) {
    const { rows } = await query(
      `UPDATE applications
       SET payment = $1::jsonb, application_status = 'Submitted', updated_at = NOW()
       WHERE id = $2 RETURNING *`,
      [JSON.stringify(paymentObj), id]
    );
    return mapAppRow(rows[0]);
  },

  async updateReviewStatus(id, { status, remarks, reviewedBy, busPass = null }) {
    const { rows } = await query(
      `UPDATE applications SET
        application_status = $1,
        admin_remarks = $2,
        reviewed_by = $3,
        reviewed_at = NOW(),
        bus_pass = COALESCE($4::jsonb, bus_pass),
        updated_at = NOW()
      WHERE id = $5 RETURNING *`,
      [status, remarks || '', reviewedBy, busPass ? JSON.stringify(busPass) : null, id]
    );
    return mapAppRow(rows[0]);
  },

  async deleteDraft(id, userId) {
    await query(
      "DELETE FROM applications WHERE id = $1 AND user_id = $2 AND application_status = 'Draft'",
      [id, userId]
    );
  },

  async getAdminStats() {
    const { rows } = await query(
      "SELECT application_status, payment FROM applications WHERE application_status <> 'Draft'"
    );
    let totalApps = rows.length;
    let approved = 0;
    let pending = 0;
    let rejected = 0;
    let totalRevenue = 0;

    for (const r of rows) {
      if (r.application_status === 'Approved') approved++;
      else if (r.application_status === 'Rejected') rejected++;
      else if (r.application_status === 'Under Review' || r.application_status === 'Submitted') pending++;

      const pay = parseJson(r.payment, {});
      if (pay.status === 'Completed' && pay.amount) {
        totalRevenue += Number(pay.amount) || 0;
      }
    }
    return { totalApps, approved, pending, rejected, totalRevenue };
  },

  async listAdmin({ status = 'All', category = 'All', search = '', page = 1, limit = 15 }) {
    const params = [];
    let where = "WHERE a.application_status <> 'Draft'";

    if (status && status !== 'All') {
      params.push(status);
      where += ` AND a.application_status = $${params.length}`;
    }
    if (category && category !== 'All') {
      params.push(category);
      where += ` AND a.pass_category = $${params.length}`;
    }

    const { rows } = await query(
      `SELECT a.*, u.name AS user_name, u.email AS user_email, u.mobile AS user_mobile
       FROM applications a
       LEFT JOIN users u ON a.user_id = u.id
       ${where}
       ORDER BY a.created_at DESC`,
      params
    );

    let apps = rows.map(mapAppRow);
    if (search && search.trim()) {
      const term = search.trim().toLowerCase();
      apps = apps.filter(a =>
        a.applicationId?.toLowerCase().includes(term) ||
        a.personalDetails?.fullName?.toLowerCase().includes(term) ||
        a.personalDetails?.mobile?.toLowerCase().includes(term) ||
        a.travelDetails?.boardingPoint?.toLowerCase().includes(term) ||
        a.travelDetails?.destination?.toLowerCase().includes(term) ||
        a.studentDetails?.collegeName?.toLowerCase().includes(term) ||
        a.employeeDetails?.companyName?.toLowerCase().includes(term) ||
        a.addressDetails?.district?.toLowerCase().includes(term)
      );
    }

    const total = apps.length;
    const pages = Math.max(1, Math.ceil(total / limit));
    const offset = (page - 1) * limit;
    const paged = apps.slice(offset, offset + limit);

    return { applications: paged, total, page, pages };
  },

  async exportAll() {
    const { rows } = await query(
      `SELECT a.*, u.name AS user_name, u.email AS user_email, u.mobile AS user_mobile
       FROM applications a
       LEFT JOIN users u ON a.user_id = u.id
       WHERE a.application_status <> 'Draft'
       ORDER BY a.created_at DESC`
    );
    return rows.map(mapAppRow);
  }
};

module.exports = Application;
