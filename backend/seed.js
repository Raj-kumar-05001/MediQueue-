const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const dotenv = require('dotenv');

dotenv.config();

const User = require('./models/User');
const Doctor = require('./models/Doctor');
const Schedule = require('./models/Schedule');

const MONGO_URI = process.env.MONGO_URI;

// Demo data that looks realistic
const seedUsers = [
  {
    name: 'Clinic Admin',
    email: 'admin@gmail.com',
    phone: '9876543210',
    password: 'Admin@123',
    role: 'admin',
    gender: 'male',
    isActive: true,
  },
  {
    name: 'Dr. Rahul Sharma',
    email: 'dr.sharma@mediqueue.com',
    phone: '9876543211',
    password: 'Doctor@123',
    role: 'doctor',
    gender: 'male',
    isActive: true,
  },
  {
    name: 'Dr. Priya Patel',
    email: 'dr.patel@mediqueue.com',
    phone: '9876543212',
    password: 'Doctor@123',
    role: 'doctor',
    gender: 'female',
    isActive: true,
  },
  {
    name: 'Dr. Amit Verma',
    email: 'dr.verma@mediqueue.com',
    phone: '9876543213',
    password: 'Doctor@123',
    role: 'doctor',
    gender: 'male',
    isActive: true,
  },
  {
    name: 'Sneha Gupta',
    email: 'reception@mediqueue.com',
    phone: '9876543214',
    password: 'Reception@123',
    role: 'receptionist',
    gender: 'female',
    isActive: true,
  },
  {
    name: 'Rajesh Kumar',
    email: 'patient@mediqueue.com',
    phone: '9876543215',
    password: 'Patient@123',
    role: 'patient',
    gender: 'male',
    dateOfBirth: new Date('1990-05-15'),
    bloodGroup: 'B+',
    isActive: true,
  },
  {
    name: 'Anjali Desai',
    email: 'anjali@mediqueue.com',
    phone: '9876543216',
    password: 'Patient@123',
    role: 'patient',
    gender: 'female',
    dateOfBirth: new Date('1985-11-22'),
    bloodGroup: 'A+',
    isActive: true,
  },
  {
    name: 'Vikram Singh',
    email: 'vikram@mediqueue.com',
    phone: '9876543217',
    password: 'Patient@123',
    role: 'patient',
    gender: 'male',
    dateOfBirth: new Date('1978-03-08'),
    bloodGroup: 'O+',
    isActive: true,
  },
];

const doctorProfiles = [
  {
    email: 'dr.sharma@mediqueue.com',
    specialization: 'Cardiologist',
    qualification: 'MBBS, MD (Cardiology)',
    experience: 8,
    consultationFee: 500,
    appointmentDuration: 15,
    profileImage: 'https://images.unsplash.com/photo-1622253692010-333f2da6031d?auto=format&fit=crop&w=600&q=80',
    bio: 'Dr. Rahul Sharma is an experienced cardiologist specializing in preventive cardiology and heart disease management. He completed his MD from AIIMS New Delhi and has worked at several premier hospitals.',
  },
  {
    email: 'dr.patel@mediqueue.com',
    specialization: 'Dermatologist',
    qualification: 'MBBS, MD (Dermatology)',
    experience: 5,
    consultationFee: 400,
    appointmentDuration: 15,
    profileImage: 'https://images.unsplash.com/photo-1594824813580-5a3d73981881?auto=format&fit=crop&w=600&q=80',
    bio: 'Dr. Priya Patel is a skilled dermatologist with expertise in skin disorders, cosmetic dermatology, and hair treatment. She believes in evidence-based medicine and personalized patient care.',
  },
  {
    email: 'dr.verma@mediqueue.com',
    specialization: 'General Physician',
    qualification: 'MBBS, DNB (Family Medicine)',
    experience: 12,
    consultationFee: 300,
    appointmentDuration: 20,
    profileImage: 'https://images.unsplash.com/photo-1612349317150-e413f6a5b16d?auto=format&fit=crop&w=600&q=80',
    bio: 'Dr. Amit Verma is a seasoned general physician with over a decade of clinical experience. He handles a wide range of conditions from common illnesses to chronic disease management.',
  },
];

// Weekly schedule template
const defaultSchedule = [
  { dayOfWeek: 1, startTime: '10:00', endTime: '14:00', breakStart: '12:00', breakEnd: '12:30', isAvailable: true, maxAppointments: 15 },
  { dayOfWeek: 2, startTime: '10:00', endTime: '14:00', breakStart: '12:00', breakEnd: '12:30', isAvailable: true, maxAppointments: 15 },
  { dayOfWeek: 3, startTime: '16:00', endTime: '20:00', breakStart: '18:00', breakEnd: '18:30', isAvailable: true, maxAppointments: 15 },
  { dayOfWeek: 4, startTime: '10:00', endTime: '14:00', breakStart: '12:00', breakEnd: '12:30', isAvailable: true, maxAppointments: 15 },
  { dayOfWeek: 5, startTime: '10:00', endTime: '14:00', breakStart: '12:00', breakEnd: '12:30', isAvailable: true, maxAppointments: 15 },
  { dayOfWeek: 6, startTime: '10:00', endTime: '13:00', breakStart: null, breakEnd: null, isAvailable: true, maxAppointments: 10 },
];

async function seedDatabase() {
  try {
    console.log('Connecting to MongoDB...');
    await mongoose.connect(MONGO_URI);
    console.log('Connected successfully.\n');

    // Clear existing data
    console.log('Clearing existing data...');
    await User.deleteMany({});
    await Doctor.deleteMany({});
    await Schedule.deleteMany({});
    console.log('Old data cleared.\n');

    // Create users
    console.log('Creating users...');
    const createdUsers = [];
    for (const userData of seedUsers) {
      const user = await User.create(userData);
      createdUsers.push(user);
      console.log(`  ✓ ${user.role.padEnd(13)} — ${user.name} (${user.email})`);
    }
    console.log(`\n${createdUsers.length} users created.\n`);

    // Create doctor profiles
    console.log('Creating doctor profiles...');
    const createdDoctors = [];
    for (const profile of doctorProfiles) {
      const user = createdUsers.find((u) => u.email === profile.email);
      if (!user) continue;

      const doctor = await Doctor.create({
        userId: user._id,
        specialization: profile.specialization,
        qualification: profile.qualification,
        experience: profile.experience,
        consultationFee: profile.consultationFee,
        appointmentDuration: profile.appointmentDuration,
        profileImage: profile.profileImage,
        bio: profile.bio,
        isActive: true,
      });
      createdDoctors.push(doctor);
      console.log(`  ✓ ${profile.specialization.padEnd(20)} — ${user.name}`);
    }
    console.log(`\n${createdDoctors.length} doctor profiles created.\n`);

    // Create schedules for each doctor
    console.log('Setting up weekly schedules...');
    for (const doctor of createdDoctors) {
      const user = createdUsers.find((u) => u._id.toString() === doctor.userId.toString());
      for (const day of defaultSchedule) {
        await Schedule.create({
          doctorId: doctor._id,
          ...day,
        });
      }
      console.log(`  ✓ Schedule set for ${user.name} (Mon-Sat)`);
    }

    console.log('\n========================================');
    console.log('  Seed completed successfully!');
    console.log('========================================\n');
    console.log('Demo login credentials:');
    console.log('  Admin:        admin@mediqueue.com       / Admin@123');
    console.log('  Doctor:       dr.sharma@mediqueue.com   / Doctor@123');
    console.log('  Receptionist: reception@mediqueue.com   / Reception@123');
    console.log('  Patient:      patient@mediqueue.com     / Patient@123');
    console.log('');

    process.exit(0);
  } catch (err) {
    console.error('Seed failed:', err.message);
    process.exit(1);
  }
}

seedDatabase();
