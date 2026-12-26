const express = require('express');
const router = express.Router();
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { protect } = require('../middleware/auth');

const generateToken = (id) =>
  jwt.sign({ id }, process.env.JWT_SECRET, { expiresIn: process.env.JWT_EXPIRE || '7d' });

// POST /api/auth/register
router.post('/register', async (req, res) => {
  try {
    const { name, mobile, email, password } = req.body;
    if (!name || !mobile || !email || !password) {
      return res.status(400).json({ success: false, message: 'All fields are required' });
    }

    const cleanMobile = mobile.trim();
    if (!/^[6-9]\d{9}$/.test(cleanMobile)) {
      return res.status(400).json({ success: false, message: 'Enter a valid 10-digit Indian mobile number' });
    }
    if (password.length < 6) {
      return res.status(400).json({ success: false, message: 'Password must be at least 6 characters' });
    }

    const exists = await User.findByEmailOrMobile(email, cleanMobile);
    if (exists) {
      return res.status(400).json({ success: false, message: 'Email or mobile already registered' });
    }

    const user = await User.create({ name, mobile: cleanMobile, email, password });
    const token = generateToken(user._id);

    res.status(201).json({
      success: true,
      message: 'Registration successful',
      token,
      user: { id: user._id, name: user.name, email: user.email, mobile: user.mobile, role: user.role }
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// POST /api/auth/login
router.post('/login', async (req, res) => {
  try {
    const { identifier, password } = req.body;
    if (!identifier || !password) {
      return res.status(400).json({ success: false, message: 'Credentials required' });
    }

    const user = await User.findByIdentifier(identifier);
    if (!user) return res.status(401).json({ success: false, message: 'Invalid credentials' });

    const match = await User.matchPassword(password, user.password);
    if (!match) return res.status(401).json({ success: false, message: 'Invalid credentials' });

    if (!user.isActive) return res.status(403).json({ success: false, message: 'Account disabled. Contact admin.' });

    const token = generateToken(user._id);
    res.json({
      success: true,
      token,
      user: { id: user._id, name: user.name, email: user.email, mobile: user.mobile, role: user.role }
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// POST /api/auth/admin-login
router.post('/admin-login', async (req, res) => {
  try {
    const { identifier, password } = req.body;
    if (!identifier || !password) {
      return res.status(400).json({ success: false, message: 'Credentials required' });
    }

    const user = await User.findByIdentifier(identifier, 'admin');
    if (!user || !(await User.matchPassword(password, user.password))) {
      return res.status(401).json({ success: false, message: 'Invalid admin credentials' });
    }
    if (!user.isActive) {
      return res.status(403).json({ success: false, message: 'Admin account disabled' });
    }

    const token = generateToken(user._id);
    res.json({
      success: true,
      token,
      user: { id: user._id, name: user.name, email: user.email, role: user.role }
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// POST /api/auth/reset-password
router.post('/reset-password', async (req, res) => {
  try {
    const { email, mobile, newPassword } = req.body;
    if (!email || !mobile || !newPassword) {
      return res.status(400).json({ success: false, message: 'Email, mobile, and new password are required' });
    }
    if (newPassword.length < 6) {
      return res.status(400).json({ success: false, message: 'Password must be at least 6 characters' });
    }

    const user = await User.findByIdentifier(email, 'user');
    if (!user || user.mobile !== mobile.trim() || user.email !== email.trim().toLowerCase()) {
      return res.status(404).json({ success: false, message: 'No matching account found for this email and mobile number' });
    }

    await User.updatePassword(user._id, newPassword);
    await User.addNotification(user._id, '🔐 Your account password was reset successfully.');

    res.json({ success: true, message: 'Password reset successful! You can now login with your new password.' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// GET /api/auth/me
router.get('/me', protect, (req, res) => {
  res.json({ success: true, user: req.user });
});

module.exports = router;
