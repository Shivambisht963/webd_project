const express = require('express');
const router = express.Router();
const Doctor = require('../models/Doctor');
const Appointment = require('../models/Appointment');
const { protect, doctorOnly } = require('../middleware/auth');

// @route   GET /api/doctor/profile
router.get('/profile', protect, doctorOnly, async (req, res) => {
    try {
        const doctor = await Doctor.findById(req.user.id).select('-password');
        if (!doctor) return res.status(404).json({ message: 'Doctor not found' });
        res.json(doctor);
    } catch (error) {
        res.status(500).json({ message: 'Server Error' });
    }
});

// @route   PUT /api/doctor/availability
router.put('/availability', protect, doctorOnly, async (req, res) => {
    try {
        const { date, timeSlots } = req.body;
        if (!date || !timeSlots || !Array.isArray(timeSlots)) {
            return res.status(400).json({ message: 'Date and timeSlots array required' });
        }
        
        const doctor = await Doctor.findById(req.user.id);
        const dateIndex = doctor.availability.findIndex(a => a.date === date);
        
        if (dateIndex > -1) {
            doctor.availability[dateIndex].timeSlots = timeSlots;
        } else {
            doctor.availability.push({ date, timeSlots });
        }
        
        // Remove past dates
        const today = new Date().toISOString().split('T')[0];
        doctor.availability = doctor.availability.filter(a => a.date >= today);
        
        await doctor.save();
        res.json({ availability: doctor.availability, message: 'Availability updated' });
    } catch (error) {
        res.status(500).json({ message: 'Server Error', error: error.message });
    }
});

// @route   DELETE /api/doctor/availability/:date
router.delete('/availability/:date', protect, doctorOnly, async (req, res) => {
    try {
        const doctor = await Doctor.findById(req.user.id);
        doctor.availability = doctor.availability.filter(a => a.date !== req.params.date);
        await doctor.save();
        res.json({ availability: doctor.availability, message: 'Date removed' });
    } catch (error) {
        res.status(500).json({ message: 'Server Error' });
    }
});

// @route   GET /api/doctor/appointments
router.get('/appointments', protect, doctorOnly, async (req, res) => {
    try {
        const appointments = await Appointment.find({ doctorId: req.user.id })
            .populate('patientId', 'name email')
            .sort({ date: 1, timeSlot: 1 });
        res.json(appointments);
    } catch (error) {
        res.status(500).json({ message: 'Server Error' });
    }
});

// @route   PUT /api/doctor/appointment/:id/status
router.put('/appointment/:id/status', protect, doctorOnly, async (req, res) => {
    try {
        const { status } = req.body;
        const validStatuses = ['booked', 'cancelled', 'completed'];
        if (!validStatuses.includes(status)) {
            return res.status(400).json({ message: 'Invalid status' });
        }
        
        const appointment = await Appointment.findById(req.params.id);
        if (!appointment) return res.status(404).json({ message: 'Appointment not found' });
        if (appointment.doctorId.toString() !== req.user.id) {
            return res.status(401).json({ message: 'Unauthorized' });
        }

        const previousStatus = appointment.status;
        appointment.status = status;
        
        if (status === 'completed') {
            appointment.completedAt = new Date();
        }
        
        await appointment.save();

        // Add earnings only once when completing
        if (status === 'completed' && previousStatus !== 'completed') {
            const doctor = await Doctor.findById(req.user.id);
            doctor.totalEarnings += doctor.feePerConsultation;
            await doctor.save();
        }

        const updated = await Appointment.findById(req.params.id).populate('patientId', 'name email');
        res.json(updated);
    } catch (error) {
        res.status(500).json({ message: 'Server Error', error: error.message });
    }
});

// @route   GET /api/doctor/stats
router.get('/stats', protect, doctorOnly, async (req, res) => {
    try {
        const doctor = await Doctor.findById(req.user.id);
        const totalAppointments = await Appointment.countDocuments({ doctorId: req.user.id });
        const pending = await Appointment.countDocuments({ doctorId: req.user.id, status: 'pending' });
        const booked = await Appointment.countDocuments({ doctorId: req.user.id, status: 'booked' });
        const completed = await Appointment.countDocuments({ doctorId: req.user.id, status: 'completed' });
        const cancelled = await Appointment.countDocuments({ doctorId: req.user.id, status: 'cancelled' });
        
        // Today's appointments
        const today = new Date().toISOString().split('T')[0];
        const todayCount = await Appointment.countDocuments({ 
            doctorId: req.user.id, 
            date: today, 
            status: { $in: ['booked', 'completed'] }
        });
        
        res.json({
            totalEarnings: doctor.totalEarnings,
            totalAppointments,
            pending,
            booked,
            completed,
            cancelled,
            todayCount,
            doctorInfo: {
                name: doctor.name,
                specialization: doctor.specialization,
                experience: doctor.experience,
                feePerConsultation: doctor.feePerConsultation,
                isApproved: doctor.isApproved
            }
        });
    } catch (error) {
        res.status(500).json({ message: 'Server Error' });
    }
});

module.exports = router;
