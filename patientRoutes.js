const express = require('express');
const router = express.Router();
const Doctor = require('../models/Doctor');
const Appointment = require('../models/Appointment');
const { protect } = require('../middleware/auth');
const crypto = require('crypto');

// @route   GET /api/patient/profile
router.get('/profile', protect, async (req, res) => {
    try {
        const User = require('../models/User');
        const user = await User.findById(req.user.id).select('-password');
        if (!user) return res.status(404).json({ message: 'User not found' });
        res.json(user);
    } catch (error) {
        res.status(500).json({ message: 'Server Error' });
    }
});

// @route   GET /api/patient/doctors
router.get('/doctors', async (req, res) => {
    try {
        const { search } = req.query;
        let query = { isApproved: 'approved' };
        
        if (search) {
            query.$or = [
                { name: { $regex: search, $options: 'i' } },
                { specialization: { $regex: search, $options: 'i' } }
            ];
        }

        const doctors = await Doctor.find(query).select('-password').sort({ name: 1 });
        res.json(doctors);
    } catch (error) {
        res.status(500).json({ message: 'Server Error' });
    }
});

// @route   GET /api/patient/doctors/:id
router.get('/doctors/:id', async (req, res) => {
    try {
        const doctor = await Doctor.findById(req.params.id).select('-password');
        if (!doctor) return res.status(404).json({ message: 'Doctor not found' });
        res.json(doctor);
    } catch (error) {
        res.status(500).json({ message: 'Server Error' });
    }
});

// @route   POST /api/patient/book
router.post('/book', protect, async (req, res) => {
    try {
        if (req.user.role !== 'patient') return res.status(403).json({ message: 'Only patients can book' });

        const { doctorId, date, timeSlot, notes } = req.body;
        if (!doctorId || !date || !timeSlot) {
            return res.status(400).json({ message: 'Doctor, date and time slot required' });
        }
        
        // Check doctor exists and is approved
        const doctor = await Doctor.findById(doctorId);
        if (!doctor || doctor.isApproved !== 'approved') {
            return res.status(400).json({ message: 'Doctor not available' });
        }
        
        // Check for double booking
        const existingAppt = await Appointment.findOne({ 
            doctorId, date, timeSlot, 
            status: { $ne: 'cancelled' } 
        });
        if (existingAppt) return res.status(400).json({ message: 'This slot is already booked' });

        const appointmentId = 'APT-' + crypto.randomBytes(4).toString('hex').toUpperCase();

        const appointment = await Appointment.create({
            appointmentId,
            patientId: req.user.id,
            doctorId,
            date,
            timeSlot,
            notes: notes || '',
            status: 'pending'
        });

        const populated = await Appointment.findById(appointment._id)
            .populate('doctorId', 'name specialization feePerConsultation');

        res.status(201).json(populated);
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Server Error', error: error.message });
    }
});

// @route   GET /api/patient/appointments
router.get('/appointments', protect, async (req, res) => {
    try {
        if (req.user.role !== 'patient') return res.status(403).json({ message: 'Not allowed' });
        
        const appointments = await Appointment.find({ patientId: req.user.id })
            .populate('doctorId', 'name specialization feePerConsultation')
            .sort({ createdAt: -1 });
            
        res.json(appointments);
    } catch (error) {
        res.status(500).json({ message: 'Server Error' });
    }
});

// @route   PUT /api/patient/appointment/:id/cancel
router.put('/appointment/:id/cancel', protect, async (req, res) => {
    try {
        if (req.user.role !== 'patient') return res.status(403).json({ message: 'Not allowed' });
        
        const appointment = await Appointment.findById(req.params.id);
        if (!appointment) return res.status(404).json({ message: 'Appointment not found' });
        if (appointment.patientId.toString() !== req.user.id) {
            return res.status(401).json({ message: 'Unauthorized' });
        }
        if (appointment.status === 'completed') {
            return res.status(400).json({ message: 'Cannot cancel a completed appointment' });
        }
        
        appointment.status = 'cancelled';
        await appointment.save();
        
        res.json({ message: 'Appointment cancelled successfully', appointment });
    } catch (error) {
        res.status(500).json({ message: 'Server Error' });
    }
});

module.exports = router;
