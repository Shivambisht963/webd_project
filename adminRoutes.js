const express = require('express');
const router = express.Router(); // FIXED: was express.express (bug)
const User = require('../models/User');
const Doctor = require('../models/Doctor');
const Appointment = require('../models/Appointment');
const Payment = require('../models/Payment');
const { protect, adminOnly } = require('../middleware/auth');

// @route   GET /api/admin/stats
router.get('/stats', protect, adminOnly, async (req, res) => {
    try {
        const totalUsers = await User.countDocuments({ role: 'patient' });
        const totalDoctors = await Doctor.countDocuments({ isApproved: 'approved' });
        const pendingDoctors = await Doctor.countDocuments({ isApproved: 'pending' });
        const totalAppointments = await Appointment.countDocuments();
        const completedAppointments = await Appointment.countDocuments({ status: 'completed' });
        const cancelledAppointments = await Appointment.countDocuments({ status: 'cancelled' });

        let totalRevenue = 0;
        try {
            const payments = await Payment.find({ status: 'success' });
            totalRevenue = payments.reduce((acc, curr) => acc + curr.amount, 0);
        } catch(e) {}

        res.json({ totalUsers, totalDoctors, pendingDoctors, totalAppointments, completedAppointments, cancelledAppointments, totalRevenue });
    } catch (error) {
        res.status(500).json({ message: 'Server Error', error: error.message });
    }
});

// @route   GET /api/admin/doctors
router.get('/doctors', protect, adminOnly, async (req, res) => {
    try {
        const doctors = await Doctor.find().select('-password').sort({ createdAt: -1 });
        res.json(doctors);
    } catch (error) {
        res.status(500).json({ message: 'Server Error' });
    }
});

// @route   PUT /api/admin/doctor/:id/status
router.put('/doctor/:id/status', protect, adminOnly, async (req, res) => {
    try {
        const { status } = req.body; // 'approved' or 'rejected'
        const doctor = await Doctor.findByIdAndUpdate(req.params.id, { isApproved: status }, { new: true }).select('-password');
        if (!doctor) return res.status(404).json({ message: 'Doctor not found' });
        res.json(doctor);
    } catch (error) {
        res.status(500).json({ message: 'Server Error' });
    }
});

// @route   DELETE /api/admin/doctor/:id
router.delete('/doctor/:id', protect, adminOnly, async (req, res) => {
    try {
        await Doctor.findByIdAndDelete(req.params.id);
        res.json({ message: 'Doctor removed' });
    } catch (error) {
        res.status(500).json({ message: 'Server Error' });
    }
});

// @route   GET /api/admin/appointments
router.get('/appointments', protect, adminOnly, async (req, res) => {
    try {
        const appointments = await Appointment.find()
            .populate('patientId', 'name email')
            .populate('doctorId', 'name specialization feePerConsultation')
            .sort({ createdAt: -1 });
        res.json(appointments);
    } catch (error) {
        res.status(500).json({ message: 'Server Error' });
    }
});

// @route   PUT /api/admin/appointment/:id/status
router.put('/appointment/:id/status', protect, adminOnly, async (req, res) => {
    try {
        const { status } = req.body;
        const appointment = await Appointment.findByIdAndUpdate(req.params.id, { status }, { new: true })
            .populate('patientId', 'name email')
            .populate('doctorId', 'name specialization');
        if (!appointment) return res.status(404).json({ message: 'Appointment not found' });
        res.json(appointment);
    } catch (error) {
        res.status(500).json({ message: 'Server Error' });
    }
});

// @route   GET /api/admin/users
router.get('/users', protect, adminOnly, async (req, res) => {
    try {
        const users = await User.find({ role: 'patient' }).select('-password').sort({ createdAt: -1 });
        res.json(users);
    } catch (error) {
        res.status(500).json({ message: 'Server Error' });
    }
});

// @route   GET /api/admin/payments
router.get('/payments', protect, adminOnly, async (req, res) => {
    try {
        let payments = [];
        try {
            payments = await Payment.find()
                .populate('patientId', 'name')
                .populate('doctorId', 'name')
                .populate('appointmentId', 'appointmentId date')
                .sort({ createdAt: -1 });
        } catch(e) {}
        res.json(payments);
    } catch (error) {
        res.status(500).json({ message: 'Server Error' });
    }
});

module.exports = router;
