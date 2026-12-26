const express = require('express');
const router = express.Router();
const Application = require('../models/Application');
const User = require('../models/User');
const { protect } = require('../middleware/auth');
const upload = require('../middleware/upload');
const { uploadFileToStorage } = require('../config/supabase');
const { PRICING, calculatePassFee } = require('../utils/pricing');

// GET /api/applications/fees - Public fee schedule
router.get('/fees', (req, res) => {
  res.json({ success: true, pricing: PRICING });
});

// GET /api/applications/verify/:passNumber - Public QR / Pass verification for conductors
router.get('/verify/:passNumber', async (req, res) => {
  try {
    const app = await Application.findApprovedByPassNumber(req.params.passNumber);
    if (!app) {
      return res.status(404).json({ success: false, valid: false, message: 'Bus pass not found or not approved' });
    }

    const now = new Date();
    const isExpired = app.busPass?.validUntil ? new Date(app.busPass.validUntil) < now : true;

    res.json({
      success: true,
      valid: !isExpired,
      pass: {
        passNumber: app.busPass.passNumber,
        holderName: app.personalDetails?.fullName,
        category: app.passCategory,
        plan: app.passPlan || 'Monthly',
        boardingPoint: app.travelDetails?.boardingPoint,
        destination: app.travelDetails?.destination,
        validFrom: app.busPass.validFrom,
        validUntil: app.busPass.validUntil,
        photo: app.documents?.photo || null,
        status: isExpired ? 'EXPIRED' : 'ACTIVE'
      }
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// POST /api/applications - Create/update draft application
router.post('/', protect, async (req, res) => {
  try {
    const existing = await Application.findDraftByUser(req.user._id);
    if (existing) {
      const updated = await Application.updateDraft(existing._id, req.user._id, req.body);
      return res.json({ success: true, message: 'Draft saved', application: updated });
    }
    const app = await Application.create(req.user._id, req.body);
    res.status(201).json({ success: true, message: 'Application created', application: app });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
});

// GET /api/applications/draft - Fetch user's current draft if any
router.get('/draft', protect, async (req, res) => {
  try {
    const draft = await Application.findDraftByUser(req.user._id);
    res.json({ success: true, draft });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// GET /api/applications/my - Get user's applications
router.get('/my', protect, async (req, res) => {
  try {
    const apps = await Application.findByUser(req.user._id);
    res.json({ success: true, applications: apps });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// PUT /api/applications/:id - Update draft application
router.put('/:id', protect, async (req, res) => {
  try {
    const app = await Application.findByIdForUser(req.params.id, req.user._id);
    if (!app) return res.status(404).json({ success: false, message: 'Application not found' });
    if (app.applicationStatus !== 'Draft') {
      return res.status(400).json({ success: false, message: 'Cannot edit submitted application' });
    }

    const updated = await Application.updateDraft(req.params.id, req.user._id, req.body);
    res.json({ success: true, application: updated });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
});

// DELETE /api/applications/:id - Discard draft application
router.delete('/:id', protect, async (req, res) => {
  try {
    const app = await Application.findByIdForUser(req.params.id, req.user._id);
    if (!app) return res.status(404).json({ success: false, message: 'Application not found' });
    if (app.applicationStatus !== 'Draft') {
      return res.status(400).json({ success: false, message: 'Only draft applications can be deleted' });
    }
    await Application.deleteDraft(req.params.id, req.user._id);
    res.json({ success: true, message: 'Draft discarded' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// POST /api/applications/:id/upload - Upload documents (Supabase Storage or fallback)
router.post('/:id/upload', protect,
  upload.fields([
    { name: 'photo', maxCount: 1 },
    { name: 'idProof', maxCount: 1 },
    { name: 'oldPassCopy', maxCount: 1 }
  ]),
  async (req, res) => {
    try {
      const app = await Application.findByIdForUser(req.params.id, req.user._id);
      if (!app) return res.status(404).json({ success: false, message: 'Application not found' });

      const docs = { ...(app.documents || {}) };
      const folder = `applications/${app.applicationId}`;

      if (req.files?.photo?.[0]) docs.photo = await uploadFileToStorage(req.files.photo[0], folder);
      if (req.files?.idProof?.[0]) docs.idProof = await uploadFileToStorage(req.files.idProof[0], folder);
      if (req.files?.oldPassCopy?.[0]) docs.oldPassCopy = await uploadFileToStorage(req.files.oldPassCopy[0], folder);

      const updated = await Application.updateDocuments(app._id, docs);
      res.json({ success: true, message: 'Documents uploaded', documents: updated.documents });
    } catch (err) {
      res.status(500).json({ success: false, message: err.message });
    }
  }
);

// POST /api/applications/:id/payment - Simulate payment & submit application
router.post('/:id/payment', protect, async (req, res) => {
  try {
    const { method, transactionId } = req.body;
    const app = await Application.findByIdForUser(req.params.id, req.user._id);
    if (!app) return res.status(404).json({ success: false, message: 'Not found' });

    const fee = calculatePassFee(app.passCategory, app.passPlan || 'Monthly');
    const paymentObj = {
      status: 'Completed',
      method: method || 'UPI',
      transactionId: transactionId || 'TXN' + Date.now(),
      amount: fee.total,
      paidAt: new Date().toISOString()
    };

    const updated = await Application.markPaidAndSubmitted(app._id, paymentObj);
    await User.addNotification(
      req.user._id,
      `📨 Application ${updated.applicationId} submitted & payment of ₹${fee.total} received.`
    );

    res.json({ success: true, message: 'Payment successful! Application submitted.', application: updated });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// GET /api/applications/:id - Get single application
router.get('/:id', protect, async (req, res) => {
  try {
    const app = await Application.findByIdForUser(req.params.id, req.user._id);
    if (!app) return res.status(404).json({ success: false, message: 'Not found' });
    res.json({ success: true, application: app });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
