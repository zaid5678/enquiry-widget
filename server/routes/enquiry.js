const express = require('express');
const { body, validationResult } = require('express-validator');
const rateLimit = require('express-rate-limit');
const { generateEnquiryContent } = require('../services/ai');
const { sendClientEmail, sendOwnerEmail } = require('../services/email');
const { logSubmission } = require('../services/logger');

const router = express.Router();

const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: 'Too many submissions from this IP. Please try again in 15 minutes.',
  },
});

const validators = [
  body('name')
    .trim()
    .notEmpty().withMessage('Name is required.')
    .isLength({ max: 120 }).withMessage('Name must be under 120 characters.'),

  body('email')
    .trim()
    .notEmpty().withMessage('Email address is required.')
    .isEmail().withMessage('Please enter a valid email address.')
    .normalizeEmail(),

  body('phone')
    .optional({ checkFalsy: true })
    .trim()
    .isLength({ max: 30 }).withMessage('Phone number is too long.'),

  body('eventType')
    .optional({ checkFalsy: true })
    .trim()
    .isLength({ max: 80 }).withMessage('Event type is too long.'),

  body('preferredDate')
    .optional({ checkFalsy: true })
    .trim()
    .isLength({ max: 40 }).withMessage('Date value is too long.'),

  body('guestCount')
    .optional({ checkFalsy: true })
    .trim()
    .isLength({ max: 20 }).withMessage('Guest count value is too long.'),

  body('budgetRange')
    .optional({ checkFalsy: true })
    .trim()
    .isLength({ max: 80 }).withMessage('Budget range value is too long.'),

  body('message')
    .trim()
    .notEmpty().withMessage('A message describing your event is required.')
    .isLength({ min: 10, max: 3000 }).withMessage('Message must be between 10 and 3000 characters.'),

  body('referralSource')
    .optional({ checkFalsy: true })
    .trim()
    .isLength({ max: 80 }).withMessage('Referral source value is too long.'),
];

router.post('/', limiter, validators, async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(422).json({
      success: false,
      errors: errors.array().map((e) => ({ field: e.path, message: e.msg })),
    });
  }

  const submission = {
    name: req.body.name,
    email: req.body.email,
    phone: req.body.phone || null,
    eventType: req.body.eventType || null,
    preferredDate: req.body.preferredDate || null,
    guestCount: req.body.guestCount || null,
    budgetRange: req.body.budgetRange || null,
    message: req.body.message,
    referralSource: req.body.referralSource || null,
  };

  // 1. Log the submission — always, regardless of what follows
  logSubmission(submission);

  // 2. Try to get AI-generated content
  let aiContent = null;
  try {
    aiContent = await generateEnquiryContent(submission);
  } catch (err) {
    console.warn('[enquiry] AI generation failed, falling back to template emails:', err.message);
  }

  // 3. Send emails — errors here are logged but don't kill the 200 response
  const emailErrors = [];

  try {
    await sendClientEmail(submission, aiContent?.clientReply);
  } catch (err) {
    console.error('[enquiry] Failed to send client email:', err.message);
    emailErrors.push('client');
  }

  try {
    await sendOwnerEmail(submission, aiContent?.ownerBriefing);
  } catch (err) {
    console.error('[enquiry] Failed to send owner email:', err.message);
    emailErrors.push('owner');
  }

  return res.status(200).json({
    success: true,
    aiGenerated: aiContent !== null,
    emailsSent: emailErrors.length === 0,
  });
});

module.exports = router;
