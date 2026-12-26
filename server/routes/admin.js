const express = require('express');
const router = express.Router();
const User = require('../models/User');
const Application = require('../models/Application');
const { protect, adminOnly } = require('../middleware/auth');
const QRCode = require('qrcode');
const { calculatePassFee } = require('../utils/pricing');

// All admin routes require auth + admin role
router.use(protect, adminOnly);

// GET /api/admin/stats
router.get('/stats', async (req, res) => {
  try {
    const [totalUsers, appStats] = await Promise.all([
      User.countUsers(),
      Application.getAdminStats()
    ]);
    res.json({
      success: true,
      stats: { totalUsers, ...appStats }
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// GET /api/admin/users
router.get('/users', async (req, res) => {
  try {
    const { search = '', page = 1, limit = 20 } = req.query;
    const pageNum = Math.max(1, parseInt(page) || 1);
    const limitNum = Math.max(1, parseInt(limit) || 20);
    const { users, total } = await User.listUsers({ search, page: pageNum, limit: limitNum });
    res.json({
      success: true,
      users,
      total,
      page: pageNum,
      pages: Math.max(1, Math.ceil(total / limitNum))
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// DELETE /api/admin/users/:id
router.delete('/users/:id', async (req, res) => {
  try {
    const user = await User.findById(req.params.id);
    if (!user) return res.status(404).json({ success: false, message: 'User not found' });
    if (user.role === 'admin') return res.status(400).json({ success: false, message: 'Cannot delete admin user' });

    await User.deleteById(user._id);
    res.json({ success: true, message: 'User and associated applications deleted' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// PATCH /api/admin/users/:id/toggle
router.patch('/users/:id/toggle', async (req, res) => {
  try {
    const existing = await User.findById(req.params.id);
    if (!existing) return res.status(404).json({ success: false, message: 'User not found' });
    const updated = await User.toggleActive(req.params.id);
    res.json({ success: true, isActive: updated.isActive });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// POST /api/admin/users - Add user manually
router.post('/users', async (req, res) => {
  try {
    const { name, mobile, email, password } = req.body;
    if (!name || !mobile || !email || !password) {
      return res.status(400).json({ success: false, message: 'All fields are required' });
    }
    const exists = await User.findByEmailOrMobile(email, mobile);
    if (exists) {
      return res.status(400).json({ success: false, message: 'Email or mobile already registered' });
    }
    const user = await User.create({ name, mobile, email, password });
    res.status(201).json({ success: true, user });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
});

// GET /api/admin/applications
router.get('/applications', async (req, res) => {
  try {
    const { search = '', status = 'All', category = 'All', page = 1, limit = 15 } = req.query;
    const pageNum = Math.max(1, parseInt(page) || 1);
    const limitNum = Math.max(1, parseInt(limit) || 15);
    const result = await Application.listAdmin({ status, category, search, page: pageNum, limit: limitNum });
    res.json({ success: true, ...result });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// GET /api/admin/applications/:id
router.get('/applications/:id', async (req, res) => {
  try {
    const app = await Application.findByIdWithUser(req.params.id);
    if (!app) return res.status(404).json({ success: false, message: 'Not found' });
    res.json({ success: true, application: app });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// PATCH /api/admin/applications/:id/status - Approve, Reject, or Mark Under Review
router.patch('/applications/:id/status', async (req, res) => {
  try {
    const { status, remarks } = req.body;
    const app = await Application.findByIdWithUser(req.params.id);
    if (!app) return res.status(404).json({ success: false, message: 'Not found' });

    let busPass = null;
    if (status === 'Approved') {
      if (app.applicationStatus === 'Approved' && app.busPass?.passNumber) {
        busPass = app.busPass;
      } else {
        const passNumber = 'BP' + Date.now().toString().slice(-8) + Math.floor(10 + Math.random() * 90);
        const feeInfo = calculatePassFee(app.passCategory, app.passPlan || 'Monthly');
        const validFrom = new Date();
        const validUntil = new Date(Date.now() + feeInfo.validityDays * 24 * 60 * 60 * 1000);

        const qrData = JSON.stringify({
          passNumber,
          name: app.personalDetails.fullName,
          category: app.passCategory,
          plan: app.passPlan || 'Monthly',
          route: `${app.travelDetails.boardingPoint} ↔ ${app.travelDetails.destination}`,
          validFrom: validFrom.toISOString().slice(0, 10),
          validUntil: validUntil.toISOString().slice(0, 10)
        });
        const qrCode = await QRCode.toDataURL(qrData);
        busPass = {
          passNumber,
          qrCode,
          validFrom: validFrom.toISOString(),
          validUntil: validUntil.toISOString(),
          generatedAt: new Date().toISOString()
        };
      }
    }

    const updated = await Application.updateReviewStatus(app._id, {
      status,
      remarks,
      reviewedBy: req.user.name,
      busPass
    });

    const targetUserId = app.userId?._id || app.userId;
    if (status === 'Approved') {
      await User.addNotification(
        targetUserId,
        `🎉 Your bus pass application (${app.applicationId}) has been APPROVED! Pass #${busPass.passNumber} is ready to download.`
      );
    } else if (status === 'Rejected') {
      await User.addNotification(
        targetUserId,
        `❌ Your bus pass application (${app.applicationId}) was rejected. Reason: ${remarks || 'Please review your documents and re-apply.'}`
      );
    } else if (status === 'Under Review') {
      await User.addNotification(
        targetUserId,
        `🔍 Your bus pass application (${app.applicationId}) is now under review.`
      );
    }

    res.json({ success: true, message: `Application ${status}`, application: updated });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// GET /api/admin/export - Export CSV
router.get('/export', async (req, res) => {
  try {
    const apps = await Application.exportAll();
    const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const header = 'Application ID,Name,Mobile,Email,Category,Plan,From,To,Amount,Payment,Status,Pass Number,Date\n';
    const rows = apps.map(a => [
      esc(a.applicationId),
      esc(a.personalDetails?.fullName || ''),
      esc(a.personalDetails?.mobile || ''),
      esc(a.userId?.email || a.personalDetails?.email || ''),
      esc(a.passCategory || ''),
      esc(a.passPlan || 'Monthly'),
      esc(a.travelDetails?.boardingPoint || ''),
      esc(a.travelDetails?.destination || ''),
      esc(a.payment?.amount || 0),
      esc(a.payment?.status || 'Pending'),
      esc(a.applicationStatus || ''),
      esc(a.busPass?.passNumber || ''),
      esc(new Date(a.createdAt).toLocaleDateString('en-IN'))
    ].join(',')).join('\n');
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename=applications.csv');
    res.send(header + rows);
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
