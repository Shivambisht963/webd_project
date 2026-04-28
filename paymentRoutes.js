const express = require('express');
const router = express.Router();
const Payment = require('../models/Payment');
const Appointment = require('../models/Appointment');
const Doctor = require('../models/Doctor');
const { protect } = require('../middleware/auth');
const crypto = require('crypto');
const stripe = require('stripe')(process.env.STRIPE_SECRET_KEY || 'mock_key');

// @route   POST /api/payment/create-intent
// @desc    Create a payment intent for Stripe
router.post('/create-intent', protect, async (req, res) => {
    try {
        const { amount, appointmentId } = req.body;
        
        // If no real Stripe key, send a mock secret to trigger fallback simulate flow
        if (!process.env.STRIPE_SECRET_KEY || process.env.STRIPE_SECRET_KEY === 'mock_key') {
            return res.json({ clientSecret: 'mock_secret_123' });
        }

        const paymentIntent = await stripe.paymentIntents.create({
            amount: amount * 100, // Amount in paise
            currency: 'inr',
            description: `Payment for appointment ${appointmentId}`,
        });

        res.json({ clientSecret: paymentIntent.client_secret });
    } catch (error) {
        res.status(500).json({ message: 'Error creating payment intent', error: error.message });
    }
});

// @route   GET /api/payment/config
// @desc    Get Stripe publishable key
router.get('/config', protect, (req, res) => {
    res.json({ publishableKey: process.env.STRIPE_PUBLISHABLE_KEY || 'mock_pk' });
});

// @route   POST /api/payment/process
// @desc    Simulate Payment or verify Stripe Intent and confirm appointment
router.post('/process', protect, async (req, res) => {
    try {
        const { appointmentId, paymentMethod, amount, paymentIntentId } = req.body; 
        
        const appointment = await Appointment.findById(appointmentId);
        if (!appointment) return res.status(404).json({ message: 'Appointment not found' });
        
        if (appointment.status !== 'pending') {
            return res.status(400).json({ message: 'Appointment already processed or cancelled' });
        }

        let transactionId = 'TXN-' + crypto.randomBytes(6).toString('hex').toUpperCase();

        // If Stripe Intent ID is provided and real Stripe is configured
        if (paymentIntentId && paymentIntentId !== 'mock_secret_123' && process.env.STRIPE_SECRET_KEY && process.env.STRIPE_SECRET_KEY !== 'mock_key') {
            const intent = await stripe.paymentIntents.retrieve(paymentIntentId);
            if (intent.status !== 'succeeded') {
                return res.status(400).json({ message: 'Payment not successful in Stripe' });
            }
            transactionId = intent.id;
        }

        const payment = await Payment.create({
            appointmentId: appointment._id,
            patientId: req.user.id,
            doctorId: appointment.doctorId,
            amount,
            paymentMethod: paymentMethod || 'Card',
            transactionId,
            status: 'success'
        });

        // Update Appointment Status to Booked
        appointment.status = 'booked';
        await appointment.save();

        res.json({
            message: 'Payment Successful',
            payment,
            appointmentId: appointment.appointmentId
        });

    } catch (error) {
        res.status(500).json({ message: 'Server Error processing payment' });
    }
});

// @route   GET /api/payment/history
// @desc    Get patient payment history
router.get('/history', protect, async (req, res) => {
    try {
        const payments = await Payment.find({ patientId: req.user.id })
            .populate('doctorId', 'name')
            .sort({ createdAt: -1 });
        res.json(payments);
    } catch (error) {
        res.status(500).json({ message: 'Server Error' });
    }
});

module.exports = router;
