const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const Doctor = require('../models/Doctor');

// Generate JWT
const generateToken = (id, role) => {
    return jwt.sign({ id, role }, process.env.JWT_SECRET, { expiresIn: '30d' });
};

// @route   POST /api/auth/register/patient
router.post('/register/patient', async (req, res) => {
    try {
        const { name, email, password } = req.body;
        if (!name || !email || !password) return res.status(400).json({ message: 'All fields required' });
        
        const userExists = await User.findOne({ email });
        if (userExists) return res.status(400).json({ message: 'User already exists with this email' });

        const salt = await bcrypt.genSalt(10);
        const hashedPassword = await bcrypt.hash(password, salt);

        const user = await User.create({ name, email, password: hashedPassword, role: 'patient' });
        res.status(201).json({
            _id: user.id,
            name: user.name,
            email: user.email,
            role: user.role,
            token: generateToken(user._id, user.role)
        });
    } catch (error) {
        res.status(500).json({ message: 'Server Error', error: error.message });
    }
});

// @route   POST /api/auth/register/doctor
router.post('/register/doctor', async (req, res) => {
    try {
        const { name, email, password, specialization, experience, feePerConsultation } = req.body;
        if (!name || !email || !password || !specialization || !experience || !feePerConsultation) {
            return res.status(400).json({ message: 'All fields required' });
        }
        
        const doctorExists = await Doctor.findOne({ email });
        if (doctorExists) return res.status(400).json({ message: 'Doctor already registered with this email' });

        const salt = await bcrypt.genSalt(10);
        const hashedPassword = await bcrypt.hash(password, salt);

        const doctor = await Doctor.create({ 
            name, email, password: hashedPassword, 
            specialization, experience: Number(experience), 
            feePerConsultation: Number(feePerConsultation) 
        });

        res.status(201).json({
            _id: doctor.id,
            name: doctor.name,
            email: doctor.email,
            role: 'doctor',
            status: doctor.isApproved,
            token: generateToken(doctor._id, 'doctor')
        });
    } catch (error) {
        res.status(500).json({ message: 'Server Error', error: error.message });
    }
});

// @route   POST /api/auth/login
router.post('/login', async (req, res) => {
    try {
        const { email, password, role } = req.body;
        if (!email || !password || !role) return res.status(400).json({ message: 'Email, password and role required' });
        
        let account = null;
        if (role === 'doctor') {
            account = await Doctor.findOne({ email });
        } else {
            account = await User.findOne({ email, role });
        }

        if (account && (await bcrypt.compare(password, account.password))) {
            const responseData = {
                _id: account.id,
                name: account.name,
                email: account.email,
                role: role,
                token: generateToken(account._id, role)
            };
            // Include approval status for doctors
            if (role === 'doctor') {
                responseData.status = account.isApproved;
                responseData.specialization = account.specialization;
                responseData.experience = account.experience;
                responseData.feePerConsultation = account.feePerConsultation;
            }
            res.json(responseData);
        } else {
            res.status(401).json({ message: 'Invalid email or password' });
        }
    } catch (error) {
        res.status(500).json({ message: 'Server Error', error: error.message });
    }
});

// @route   POST /api/auth/seed-admin
// @desc    Create default admin account (run once)
router.post('/seed-admin', async (req, res) => {
    try {
        const adminExists = await User.findOne({ role: 'admin' });
        if (adminExists) return res.json({ message: 'Admin already exists', email: adminExists.email });

        const salt = await bcrypt.genSalt(10);
        const hashedPassword = await bcrypt.hash('Admin@1234', salt);

        const admin = await User.create({
            name: 'MedCare Admin',
            email: 'admin@medcare.com',
            password: hashedPassword,
            role: 'admin'
        });

        res.status(201).json({ 
            message: 'Admin created successfully!', 
            email: admin.email, 
            password: 'Admin@1234',
            note: 'Please change this password after first login'
        });
    } catch (error) {
        res.status(500).json({ message: 'Server Error', error: error.message });
    }
});

module.exports = router;
